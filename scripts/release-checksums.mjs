#!/usr/bin/env node
/**
 * Write a minisign signature for one release of the wallet and the hosted apps.
 *
 * This repository has no other release-signing method. Checksums are signed
 * with minisign (https://jedisct1.github.io/minisign/).
 *
 * The public key is minisign.pub at the monorepo root. The committed file is
 * a placeholder until Clemens replaces it with the real public key. A release
 * refuses to sign while that file is still the placeholder. Each release
 * attaches minisign.pub and, per app, <app>-<version>-SHA256SUMS and
 * <app>-<version>-SHA256SUMS.minisig. The checksum file and the trusted
 * comment both name the app and the release version.
 *
 * The release process expects one long-lived unencrypted minisign secret key,
 * created outside the repository and passed by path:
 *
 *   minisign -G -W -s /secure/bc-release.key -p minisign.pub
 *   MINISIGN_SECRET_KEY=/secure/bc-release.key npm run release:checksums
 *
 * minisign 2.0 creates an SLH-DSA key by default. Its public-key comment says
 * `minisign2`. This script accepts that key and an Ed25519 key (`minisign -G -E`).
 * Verifying an SLH-DSA signature needs minisign 2.0.
 *
 * Do not commit the secret key. The secret path is resolved with
 * realpathSync.native before the inside-repo check. Verifiers run both
 * commands. The signature alone does not show that the app files still match
 * the checksums:
 *
 *   minisign -Vm wallet-0.28.0-beta.0-SHA256SUMS -p minisign.pub -x wallet-0.28.0-beta.0-SHA256SUMS.minisig
 *   shasum -a 256 -c wallet-0.28.0-beta.0-SHA256SUMS
 *
 * Password-encrypted keys are not used. minisign reads that password from a
 * terminal, and a release build is not interactive. Generate the key with -W
 * and keep the file outside the repo (mode 0600).
 *
 * With no arguments, the script checksums these production builds:
 *   packages/wallet/dist
 *   packages/explorer/dist
 *   ../packages/dex/dist   when this checkout is the workspace
 *
 * A checkout without packages/dex prints a warning. It does not skip the DEX quietly.
 *
 * These launch apps are not packages on staging. Add them here when they exist:
 *   market
 *   playground (sandboxed user-content host)
 *
 * Pass dist directories to checksum those instead of the defaults.
 * Build each app with its own production build first. The repository root has
 * no `build:prod` script. This script does not rebuild the apps, and no build
 * runs it. Run the command above by hand before attaching the release files.
 * MINISIGN_PUBLIC_KEY must be unset, or it must be the same file as
 * minisign.pub. A different path is refused. The signature is verified
 * against the repository minisign.pub.
 */

import { createHash } from "node:crypto";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { readdir, readFile, rm, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const MONOREPO_ROOT = realpathSync.native(path.resolve(SCRIPT_DIR, ".."));
const WORKSPACE_ROOT = path.resolve(MONOREPO_ROOT, "..");

export const DEX_SKIP_WARNING =
  "WARNING: SKIPPING DEX. packages/dex/package.json is not in this checkout, so no DEX checksum or signature will be written.";

class ReleaseError extends Error {
  constructor(message) {
    super(message);
    this.name = "ReleaseError";
  }
}

function fail(message) {
  throw new ReleaseError(message);
}

function canonicalPath(filePath) {
  const resolved = path.resolve(filePath);
  try {
    return realpathSync.native(resolved);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    try {
      return path.join(realpathSync.native(path.dirname(resolved)), path.basename(resolved));
    } catch (parentError) {
      if (parentError.code !== "ENOENT") throw parentError;
      return resolved;
    }
  }
}

function isInside(child, parent) {
  const rel = path.relative(parent, child);
  const outside = rel === ".." || rel.startsWith(".." + path.sep) || path.isAbsolute(rel);
  return rel === "" || !outside;
}

function repoRoots() {
  const roots = [MONOREPO_ROOT];
  const workspace = canonicalPath(WORKSPACE_ROOT);
  if (existsSync(path.join(workspace, ".git")) && existsSync(path.join(workspace, "packages"))) {
    roots.push(workspace);
  }
  return roots;
}

function secretKeyPath() {
  const fromEnv = process.env.MINISIGN_SECRET_KEY;
  if (!fromEnv) {
    fail(
      "MINISIGN_SECRET_KEY is not set. The release process expects the path of an unencrypted minisign secret key created outside the repo (minisign -G -W). The secret key is not stored in this repository.",
    );
  }
  const resolved = canonicalPath(fromEnv);
  for (const root of repoRoots()) {
    if (isInside(resolved, root)) {
      fail(
        `Refusing to sign with a key inside the repository (${resolved}). MINISIGN_SECRET_KEY must be a path outside the repo. The secret key is not committed.`,
      );
    }
  }
  if (!existsSync(resolved)) {
    fail(`MINISIGN_SECRET_KEY does not exist: ${resolved}`);
  }
  return resolved;
}

export function isPlaceholderPublicKey(text) {
  return /placeholder/i.test(text) || /not a minisign public key/i.test(text);
}

export function isMinisignPublicKey(text) {
  const lines = text.trim().split(/\r?\n/);
  if (lines.length !== 2) return false;
  // minisign 2.0's default key is SLH-DSA. The comment says minisign2, and the
  // key line does not start with the Ed25519 "RW" prefix.
  if (!/^untrusted comment: minisign2? public key:? [0-9A-Fa-f]+$/.test(lines[0])) return false;
  return /^[A-Za-z0-9+/]{40,}={0,2}$/.test(lines[1]);
}

export function resolvePublicKey(repoPubPath, envPubPath) {
  const repo = canonicalPath(repoPubPath);
  if (envPubPath) {
    const chosen = canonicalPath(envPubPath);
    if (chosen !== repo) {
      fail(
        `Refusing to sign: MINISIGN_PUBLIC_KEY (${chosen}) differs from the repository public key (${repo}). The signature must verify against the repository public key.`,
      );
    }
  }
  if (!existsSync(repo)) {
    fail(`minisign public key does not exist: ${repo}`);
  }
  const text = readFileSync(repo, "utf8");
  if (isPlaceholderPublicKey(text)) {
    fail(
      `Refusing to sign: ${repo} is still a placeholder, not a minisign public key. Replace it with the real public key.`,
    );
  }
  if (!isMinisignPublicKey(text)) {
    fail(`Refusing to sign: ${repo} is not a minisign public key.`);
  }
  return repo;
}

function publicKeyPath() {
  return resolvePublicKey(path.join(MONOREPO_ROOT, "minisign.pub"), process.env.MINISIGN_PUBLIC_KEY);
}

function safeToken(value, label) {
  if (!/^[A-Za-z0-9._+-]+$/.test(value)) {
    fail(`${label} ${value} cannot be used in a release filename`);
  }
  return value;
}

async function releaseIdentity(dir) {
  const pkgDir = path.basename(dir) === "dist" ? path.dirname(dir) : dir;
  const pkgPath = path.join(pkgDir, "package.json");
  if (!existsSync(pkgPath)) {
    fail(`no package.json next to ${dir}. The signed file must name the app and its release version.`);
  }
  const pkg = JSON.parse(await readFile(pkgPath, "utf8"));
  const app = safeToken(String(pkg.name || "").split("/").pop(), "package name");
  const version = safeToken(String(pkg.version || ""), "package version");
  return { app, version };
}

function artifactNames(app, version) {
  const sums = `${app}-${version}-SHA256SUMS`;
  return { sums, sig: `${sums}.minisig` };
}

function isReleaseArtifact(name) {
  return (
    name === "SHA256SUMS" ||
    name === "SHA256SUMS.minisig" ||
    name.endsWith("-SHA256SUMS") ||
    name.endsWith("-SHA256SUMS.minisig")
  );
}

export function dexSkipWarning(workspaceRoot) {
  if (existsSync(path.join(workspaceRoot, "packages", "dex", "package.json"))) return "";
  return DEX_SKIP_WARNING;
}

function runMinisign(args) {
  const result = spawnSync("minisign", args, { encoding: "utf8" });
  if (result.error) {
    fail(
      "minisign is not on PATH. Install it from https://jedisct1.github.io/minisign/ and re-run the release.",
    );
  }
  return result;
}

async function listFiles(dir) {
  const files = [];
  async function walk(current) {
    const entries = await readdir(current, { withFileTypes: true });
    for (const entry of entries) {
      if (isReleaseArtifact(entry.name)) continue;
      const full = path.join(current, entry.name);
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) await walk(full);
      else if (entry.isFile()) files.push(full);
    }
  }
  await walk(dir);
  files.sort((left, right) => {
    const a = path.relative(dir, left).split(path.sep).join("/");
    const b = path.relative(dir, right).split(path.sep).join("/");
    if (a < b) return -1;
    if (a > b) return 1;
    return 0;
  });
  return files;
}

async function deleteOldSignatures(dir) {
  const entries = await readdir(dir);
  for (const name of entries) {
    if (isReleaseArtifact(name)) await rm(path.join(dir, name), { force: true });
  }
}

/** Local module script in index.html, relative to dist. Remote URLs are ignored. */
export function moduleScriptSrc(html) {
  const tags = html.match(/<script\b[^>]*>/gi) || [];
  for (const tag of tags) {
    if (!/\btype\s*=\s*["']module["']/i.test(tag)) continue;
    const src = tag.match(/\bsrc\s*=\s*["']([^"']+)["']/i);
    if (!src) continue;
    if (/^[a-z][a-z0-9+.-]*:/i.test(src[1])) continue;
    return src[1].replace(/^\//, "");
  }
  return undefined;
}

/**
 * Per-release integrity for the wallet (or app) entry script.
 * Written before the checksum list so the signed sums cover entry.txt.
 * Skipped when index.html has no local module script.
 */
export async function writeEntryIntegrity(dir) {
  const indexPath = path.join(dir, "index.html");
  if (!existsSync(indexPath)) return;
  const html = await readFile(indexPath, "utf8");
  const relative = moduleScriptSrc(html);
  if (!relative) return;
  const target = path.join(dir, relative);
  if (!existsSync(target)) return;
  const data = await readFile(target);
  const sri = `sha256-${createHash("sha256").update(data).digest("base64")}`;
  await writeFile(path.join(dir, "entry.txt"), `${relative}\n${sri}\n`);
}

export async function writeChecksums(dir, keyPath, pubPath) {
  const { app, version } = await releaseIdentity(dir);
  const { sums, sig } = artifactNames(app, version);
  const comment = `Bitcoin Computer ${app} ${version} release checksums`;
  const sumsPath = path.join(dir, sums);
  const sigPath = path.join(dir, sig);

  let files;
  try {
    await deleteOldSignatures(dir);
    await writeEntryIntegrity(dir);
    files = await listFiles(dir);
  } catch (error) {
    if (error && error.code === "ENOENT") {
      fail(
        `dist directory does not exist: ${dir}\nRun that app's production build before release:checksums.`,
      );
    }
    throw error;
  }
  if (files.length === 0) {
    fail(`no files to checksum in ${dir}`);
  }

  let body = `# ${comment}\n`;
  for (const file of files) {
    const data = await readFile(file);
    const hash = createHash("sha256").update(data).digest("hex");
    const relative = path.relative(dir, file).split(path.sep).join("/");
    body += `${hash}  ${relative}\n`;
  }

  await writeFile(sumsPath, body);
  const signed = runMinisign(["-S", "-W", "-s", keyPath, "-m", sumsPath, "-x", sigPath, "-t", comment]);
  if (signed.status !== 0) {
    await rm(sigPath, { force: true });
    if (signed.stdout) process.stdout.write(signed.stdout);
    if (signed.stderr) process.stderr.write(signed.stderr);
    fail(`minisign failed to sign ${sumsPath}`);
  }
  const verified = runMinisign(["-Vm", sumsPath, "-p", pubPath, "-x", sigPath]);
  const commentOk = verified.stdout.includes(`Trusted comment: ${comment}`);
  if (verified.status !== 0 || !commentOk) {
    await rm(sigPath, { force: true });
    if (verified.stdout) process.stdout.write(verified.stdout);
    if (verified.stderr) process.stderr.write(verified.stderr);
    fail(
      `signature verification failed for ${sigPath}. The signature must match ${pubPath} and name ${app} ${version}.`,
    );
  }
  console.log(`wrote ${sumsPath}`);
  console.log(`wrote ${sigPath}`);
}

function defaultDists() {
  const dists = [
    path.join(MONOREPO_ROOT, "packages/wallet/dist"),
    path.join(MONOREPO_ROOT, "packages/explorer/dist"),
  ];
  const warning = dexSkipWarning(WORKSPACE_ROOT);
  if (warning) console.error(warning);
  else dists.push(path.join(WORKSPACE_ROOT, "packages/dex/dist"));
  return dists;
}

function isMainModule() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync.native(process.argv[1]) === realpathSync.native(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isMainModule()) {
  try {
    const keyPath = secretKeyPath();
    const pubPath = publicKeyPath();
    const requested = process.argv.slice(2).map((dir) => path.resolve(dir));
    const dists = requested.length > 0 ? requested : defaultDists();
    for (const dir of dists) {
      await writeChecksums(dir, keyPath, pubPath);
    }
  } catch (error) {
    if (error instanceof ReleaseError) {
      console.error(error.message);
      process.exit(1);
    }
    throw error;
  }
}
