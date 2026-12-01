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
 * Do not commit the secret key. The secret path is resolved with realpath
 * before the inside-repo check. Verifiers run:
 *
 *   minisign -Vm wallet-0.28.0-beta.0-SHA256SUMS -p minisign.pub -x wallet-0.28.0-beta.0-SHA256SUMS.minisig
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
 * Build the apps first (`build:prod`). This script does not rebuild them.
 * MINISIGN_PUBLIC_KEY overrides the public key used to verify. A release leaves
 * it unset and verifies with minisign.pub.
 */

import { createHash } from "node:crypto";
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { readdir, readFile, rm, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const MONOREPO_ROOT = realpathSync(path.resolve(SCRIPT_DIR, ".."));
const WORKSPACE_ROOT = path.resolve(MONOREPO_ROOT, "..");

export const DEX_SKIP_WARNING =
  "WARNING: SKIPPING DEX. packages/dex/package.json is not in this checkout, so no DEX checksum or signature will be written.";

function fail(message) {
  console.error(message);
  process.exit(1);
}

function canonicalPath(filePath) {
  const resolved = path.resolve(filePath);
  try {
    return realpathSync(resolved);
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    try {
      return path.join(realpathSync(path.dirname(resolved)), path.basename(resolved));
    } catch (parentError) {
      if (parentError.code !== "ENOENT") throw parentError;
      return resolved;
    }
  }
}

function isInside(child, parent) {
  const relative = path.relative(parent, child);
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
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
  if (!/^untrusted comment: minisign public key:? [0-9A-Fa-f]+$/.test(lines[0])) return false;
  return /^RW[A-Za-z0-9+/]+={0,2}$/.test(lines[1]);
}

function publicKeyPath() {
  const chosen = process.env.MINISIGN_PUBLIC_KEY
    ? canonicalPath(process.env.MINISIGN_PUBLIC_KEY)
    : path.join(MONOREPO_ROOT, "minisign.pub");
  if (!existsSync(chosen)) {
    fail(`minisign public key does not exist: ${chosen}`);
  }
  const text = readFileSync(chosen, "utf8");
  if (isPlaceholderPublicKey(text)) {
    fail(
      `Refusing to sign: ${chosen} is still a placeholder, not a minisign public key. Replace it with the real public key.`,
    );
  }
  if (!isMinisignPublicKey(text)) {
    fail(`Refusing to sign: ${chosen} is not a minisign public key.`);
  }
  return chosen;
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

async function writeChecksums(dir, keyPath, pubPath) {
  const { app, version } = await releaseIdentity(dir);
  const { sums, sig } = artifactNames(app, version);
  const comment = `Bitcoin Computer ${app} ${version} release checksums`;
  const sumsPath = path.join(dir, sums);
  const sigPath = path.join(dir, sig);

  let files;
  try {
    await deleteOldSignatures(dir);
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
    return realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}

if (isMainModule()) {
  const keyPath = secretKeyPath();
  const pubPath = publicKeyPath();
  const requested = process.argv.slice(2).map((dir) => path.resolve(dir));
  const dists = requested.length > 0 ? requested : defaultDists();
  for (const dir of dists) {
    await writeChecksums(dir, keyPath, pubPath);
  }
}
