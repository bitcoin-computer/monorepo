// Copies the root LEGAL.md to every package LEGAL.md and to the docs legal pages.
// The root LEGAL.md is the only canonical text. Run with: npm run sync:legal
//
// - packages/commodity/LEGAL.md keeps a one-line license and security header
//   above the root text (the workspace release-hygiene test requires it).
// - packages/docs/legal.md and packages/docs-2/docs/legal.md keep their own
//   front matter; only the body is replaced.
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const canonical = readFileSync(path.join(root, "LEGAL.md"), "utf8");

const COMMODITY_HEADER =
  "MIT License, Copyright (c) 2025-2026 BCDB Inc. See [LICENSE.md](./LICENSE.md). " +
  "Security contact: clemens@bitcoincomputer.io or https://github.com/bitcoin-computer/monorepo/security. " +
  "This software is not an offer of securities.";

const packagesDir = path.join(root, "packages");
const targets = [];
for (const name of readdirSync(packagesDir)) {
  const dir = path.join(packagesDir, name);
  if (!statSync(dir).isDirectory()) continue;
  try {
    statSync(path.join(dir, "LEGAL.md"));
    targets.push({ file: path.join(dir, "LEGAL.md"), prefix: name === "commodity" ? COMMODITY_HEADER + "\n\n" : "" });
  } catch {
    // Package has no LEGAL.md.
  }
}
// Docs pages keep their front matter (everything up to the closing ---).
for (const file of ["packages/docs/legal.md", "packages/docs-2/docs/legal.md"]) {
  const abs = path.join(root, file);
  const current = readFileSync(abs, "utf8");
  const match = current.match(/^---\n[\s\S]*?\n---\n\n/);
  targets.push({ file: abs, prefix: match ? match[0] : "" });
}

for (const { file, prefix } of targets) {
  const next = prefix + canonical;
  if (readFileSync(file, "utf8") !== next) {
    writeFileSync(file, next);
    console.log("updated", path.relative(root, file));
  }
}
console.log("LEGAL.md synced to", targets.length, "files");
