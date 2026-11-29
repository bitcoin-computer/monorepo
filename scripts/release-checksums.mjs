#!/usr/bin/env node
/**
 * Write SHA256SUMS and a minisign signature for one release of the wallet
 * and the hosted apps.
 *
 * This repository has no other release-signing method. Checksums are signed
 * with minisign (https://jedisct1.github.io/minisign/).
 *
 * The public key is minisign.pub at the monorepo root. The committed file is
 * a placeholder until Clemens replaces it with the real public key. Each
 * release attaches minisign.pub, SHA256SUMS, and SHA256SUMS.minisig.
 *
 * The release process expects one long-lived unencrypted minisign secret key,
 * created outside the repository and passed by path:
 *
 *   minisign -G -W -s /secure/bc-release.key -p minisign.pub
 *   MINISIGN_SECRET_KEY=/secure/bc-release.key npm run release:checksums
 *
 * Do not commit the secret key. Verifiers run:
 *
 *   minisign -Vm SHA256SUMS -p minisign.pub -x SHA256SUMS.minisig
 *
 * Password-encrypted keys are not used. minisign reads that password from a
 * terminal, and a release build is not interactive. Generate the key with -W
 * and keep the file outside the repo (mode 0600).
 *
 * With no arguments, the script checksums these production builds:
 *   packages/wallet/dist
 *   packages/explorer/dist
 *   ../packages/dex/dist   only when this checkout is the workspace
 *
 * These launch apps are not packages on staging. Add them here when they exist:
 *   market
 *   playground (sandboxed user-content host)
 *
 * Pass dist directories to checksum those instead of the defaults.
 * Build the apps first (`build:prod`). This script does not rebuild them.
 */

import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { readdir, readFile, writeFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const MONOREPO_ROOT = path.resolve(SCRIPT_DIR, "..");
const WORKSPACE_ROOT = path.resolve(MONOREPO_ROOT, "..");
const SKIP_NAMES = new Set(["SHA256SUMS", "SHA256SUMS.minisig"]);
const TRUSTED_COMMENT = "Bitcoin Computer release checksums";

function fail(message) {
  console.error(message);
  process.exit(1);
}

function isInside(child, parent) {
  const relative = path.relative(parent, child);
  return relative === "" || (!relative.startsWith("..") && !path.isAbsolute(relative));
}

function repoRoots() {
  const roots = [MONOREPO_ROOT];
  if (existsSync(path.join(WORKSPACE_ROOT, ".git")) && existsSync(path.join(WORKSPACE_ROOT, "packages"))) {
    roots.push(WORKSPACE_ROOT);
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
  const resolved = path.resolve(fromEnv);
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

function runMinisign(args) {
  const result = spawnSync("minisign", args, { encoding: "utf8" });
  if (result.error) {
    fail(
      "minisign is not on PATH. Install it from https://jedisct1.github.io/minisign/ and re-run the release.",
    );
  }
  if (result.status !== 0) {
    if (result.stdout) process.stdout.write(result.stdout);
    if (result.stderr) process.stderr.write(result.stderr);
    process.exit(result.status || 1);
  }
}

async function listFiles(dir) {
  const files = [];
  async function walk(current) {
    const entries = await readdir(current, { withFileTypes: true });
    for (const entry of entries) {
      if (SKIP_NAMES.has(entry.name)) continue;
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

async function writeChecksums(dir, keyPath) {
  let files;
  try {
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

  let body = "";
  for (const file of files) {
    const data = await readFile(file);
    const hash = createHash("sha256").update(data).digest("hex");
    const relative = path.relative(dir, file).split(path.sep).join("/");
    body += `${hash}  ${relative}\n`;
  }

  const sumsPath = path.join(dir, "SHA256SUMS");
  const sigPath = path.join(dir, "SHA256SUMS.minisig");
  await writeFile(sumsPath, body);
  runMinisign([
    "-S",
    "-W",
    "-s",
    keyPath,
    "-m",
    sumsPath,
    "-x",
    sigPath,
    "-t",
    TRUSTED_COMMENT,
  ]);
  console.log(`wrote ${sumsPath}`);
  console.log(`wrote ${sigPath}`);
}

function defaultDists() {
  const dists = [
    path.join(MONOREPO_ROOT, "packages/wallet/dist"),
    path.join(MONOREPO_ROOT, "packages/explorer/dist"),
  ];
  if (existsSync(path.join(WORKSPACE_ROOT, "packages/dex/package.json"))) {
    dists.push(path.join(WORKSPACE_ROOT, "packages/dex/dist"));
  }
  return dists;
}

const keyPath = secretKeyPath();
const requested = process.argv.slice(2).map((dir) => path.resolve(dir));
const dists = requested.length > 0 ? requested : defaultDists();
for (const dir of dists) {
  await writeChecksums(dir, keyPath);
}
