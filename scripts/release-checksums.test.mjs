import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { dexSkipWarning, isMinisignPublicKey } from "./release-checksums.mjs";

const scriptPath = path.join(path.dirname(fileURLToPath(import.meta.url)), "release-checksums.mjs");
const monorepoRoot = path.resolve(path.dirname(scriptPath), "..");
const workspaceRoot = path.resolve(monorepoRoot, "..");

function run(args, env) {
  return spawnSync(process.execPath, [scriptPath, ...args], {
    encoding: "utf8",
    env: { ...process.env, ...env },
  });
}

async function generateKey(dir) {
  const secret = path.join(dir, "release.key");
  const pub = path.join(dir, "release.pub");
  const generated = spawnSync("minisign", ["-G", "-W", "-f", "-s", secret, "-p", pub], {
    encoding: "utf8",
  });
  assert.equal(generated.status, 0, generated.stderr || generated.stdout);
  return { secret, pub };
}

test("release build writes an app-version checksum and a verified signature", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "bc-release-"));
  try {
    const dist = path.join(dir, "dist");
    const nested = path.join(dist, "assets");
    await mkdir(nested, { recursive: true });
    await writeFile(
      path.join(dir, "package.json"),
      JSON.stringify({ name: "@bitcoin-computer/wallet", version: "9.9.9" }),
    );
    await writeFile(path.join(dist, "index.html"), "<p>wallet</p>\n");
    await writeFile(path.join(nested, "app.js"), "console.log(1)\n");
    await writeFile(path.join(dist, "SHA256SUMS"), "stale-checksum\n");
    await writeFile(path.join(dist, "SHA256SUMS.minisig"), "stale-unprefixed\n");
    await writeFile(path.join(dist, "wallet-0.0.1-SHA256SUMS"), "stale-old-checksum\n");
    await writeFile(path.join(dist, "wallet-0.0.1-SHA256SUMS.minisig"), "stale-old-version\n");
    const { secret, pub } = await generateKey(path.join(dir, "keys"));
    assert.equal(isMinisignPublicKey(await readFile(pub, "utf8")), true);

    const sumsName = "wallet-9.9.9-SHA256SUMS";
    const result = run([dist], { MINISIGN_SECRET_KEY: secret, MINISIGN_PUBLIC_KEY: pub });
    assert.equal(result.status, 0, result.stderr || result.stdout);

    const sumsPath = path.join(dist, sumsName);
    const sums = await readFile(sumsPath, "utf8");
    assert.match(sums, /^# Bitcoin Computer wallet 9\.9\.9 release checksums\n/);
    const lines = sums.trim().split("\n").slice(1);
    assert.deepEqual(
      lines.map((line) => line.split("  ")[1]),
      ["assets/app.js", "index.html"],
    );
    for (const line of lines) {
      const [hash, relative] = line.split("  ");
      const data = await readFile(path.join(dist, relative));
      assert.equal(createHash("sha256").update(data).digest("hex"), hash);
    }
    assert.equal(sums.includes(sumsName), false);
    assert.equal(existsSync(path.join(dist, "SHA256SUMS")), false);
    assert.equal(existsSync(path.join(dist, "SHA256SUMS.minisig")), false);
    assert.equal(existsSync(path.join(dist, "wallet-0.0.1-SHA256SUMS")), false);
    assert.equal(existsSync(path.join(dist, "wallet-0.0.1-SHA256SUMS.minisig")), false);

    const checked = spawnSync("shasum", ["-a", "256", "-c", sumsName], {
      cwd: dist,
      encoding: "utf8",
    });
    assert.equal(checked.status, 0, checked.stderr || checked.stdout);

    const sigPath = path.join(dist, `${sumsName}.minisig`);
    const verified = spawnSync("minisign", ["-Vm", sumsPath, "-p", pub, "-x", sigPath], {
      encoding: "utf8",
    });
    assert.equal(verified.status, 0, verified.stderr || verified.stdout);
    assert.match(verified.stdout, /Trusted comment: Bitcoin Computer wallet 9\.9\.9 release checksums/);

    const swapped = sums.replace("wallet 9.9.9", "explorer 1.2.3");
    const swappedPath = path.join(dir, "explorer-1.2.3-SHA256SUMS");
    await writeFile(swappedPath, swapped);
    const reused = spawnSync("minisign", ["-Vm", swappedPath, "-p", pub, "-x", sigPath], {
      encoding: "utf8",
    });
    assert.notEqual(reused.status, 0);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("release checksums require a temporary key outside the repository", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "bc-release-missing-"));
  const dist = path.join(dir, "dist");
  await mkdir(dist);
  await writeFile(
    path.join(dir, "package.json"),
    JSON.stringify({ name: "@bitcoin-computer/wallet", version: "9.9.9" }),
  );
  await writeFile(path.join(dist, "index.html"), "<p>app</p>\n");
  try {
    const missing = run([dist], { MINISIGN_SECRET_KEY: "" });
    assert.notEqual(missing.status, 0);
    assert.match(missing.stderr, /MINISIGN_SECRET_KEY/);

    const inside = path.join(monorepoRoot, "not-a-release-key");
    const refused = run([dist], { MINISIGN_SECRET_KEY: inside });
    assert.notEqual(refused.status, 0);
    assert.match(refused.stderr, /Refusing to sign with a key inside the repository/);
    assert.equal(existsSync(inside), false);

    const link = path.join(dir, "repo-link");
    await symlink(monorepoRoot, link, "dir");
    const viaLink = path.join(link, "temp-release.key");
    const linked = run([dist], { MINISIGN_SECRET_KEY: viaLink });
    assert.notEqual(linked.status, 0);
    assert.match(linked.stderr, /Refusing to sign with a key inside the repository/);
    assert.match(linked.stderr, new RegExp(monorepoRoot.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
    assert.equal(existsSync(path.join(monorepoRoot, "temp-release.key")), false);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("a placeholder public key is refused before a signature is written", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "bc-release-placeholder-"));
  try {
    const dist = path.join(dir, "dist");
    await mkdir(dist);
    await writeFile(
      path.join(dir, "package.json"),
      JSON.stringify({ name: "@bitcoin-computer/explorer", version: "9.9.9" }),
    );
    await writeFile(path.join(dist, "index.html"), "<p>app</p>\n");
    await writeFile(path.join(dist, "explorer-9.9.9-SHA256SUMS.minisig"), "stale\n");
    const { secret } = await generateKey(path.join(dir, "keys"));
    const result = run([dist], { MINISIGN_SECRET_KEY: secret, MINISIGN_PUBLIC_KEY: "" });
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /placeholder/);
    assert.equal(existsSync(path.join(dist, "explorer-9.9.9-SHA256SUMS.minisig")), true);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("a failed sign deletes the old signature and does not leave a new one", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "bc-release-fail-"));
  try {
    const dist = path.join(dir, "dist");
    await mkdir(dist);
    await writeFile(
      path.join(dir, "package.json"),
      JSON.stringify({ name: "@bitcoin-computer/wallet", version: "9.9.9" }),
    );
    await writeFile(path.join(dist, "index.html"), "<p>app</p>\n");
    await writeFile(path.join(dist, "wallet-9.9.9-SHA256SUMS.minisig"), "stale\n");
    const { pub } = await generateKey(path.join(dir, "keys"));
    const bogus = path.join(dir, "keys", "empty.key");
    await writeFile(bogus, "");
    const result = run([dist], { MINISIGN_SECRET_KEY: bogus, MINISIGN_PUBLIC_KEY: pub });
    assert.notEqual(result.status, 0);
    assert.equal(existsSync(path.join(dist, "wallet-9.9.9-SHA256SUMS.minisig")), false);
    assert.equal(existsSync(path.join(dist, "SHA256SUMS.minisig")), false);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("skipping the DEX is a loud warning", () => {
  const message = dexSkipWarning(path.join(tmpdir(), "no-such-checkout"));
  assert.match(message, /SKIPPING DEX/);
  assert.match(message, /packages\/dex\/package.json/);
  assert.equal(dexSkipWarning(workspaceRoot), "");
});
