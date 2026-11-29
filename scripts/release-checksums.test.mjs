import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtemp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const scriptPath = path.join(path.dirname(fileURLToPath(import.meta.url)), "release-checksums.mjs");
const monorepoRoot = path.resolve(path.dirname(scriptPath), "..");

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

test("release build writes SHA256SUMS and a minisign signature", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "bc-release-"));
  try {
    const dist = path.join(dir, "dist");
    const nested = path.join(dist, "assets");
    await mkdir(nested, { recursive: true });
    await writeFile(path.join(dist, "index.html"), "<p>wallet</p>\n");
    await writeFile(path.join(nested, "app.js"), "console.log(1)\n");
    const { secret, pub } = await generateKey(path.join(dir, "keys"));

    const result = run([dist], { MINISIGN_SECRET_KEY: secret });
    assert.equal(result.status, 0, result.stderr || result.stdout);

    const sumsPath = path.join(dist, "SHA256SUMS");
    const sums = await readFile(sumsPath, "utf8");
    const lines = sums.trim().split("\n");
    assert.deepEqual(
      lines.map((line) => line.split("  ")[1]),
      ["assets/app.js", "index.html"],
    );
    for (const line of lines) {
      const [hash, relative] = line.split("  ");
      const data = await readFile(path.join(dist, relative));
      assert.equal(createHash("sha256").update(data).digest("hex"), hash);
    }
    assert.equal(sums.includes("SHA256SUMS"), false);

    const checked = spawnSync("shasum", ["-a", "256", "-c", "SHA256SUMS"], {
      cwd: dist,
      encoding: "utf8",
    });
    assert.equal(checked.status, 0, checked.stderr || checked.stdout);

    const verified = spawnSync(
      "minisign",
      ["-Vm", sumsPath, "-p", pub, "-x", path.join(dist, "SHA256SUMS.minisig")],
      { encoding: "utf8" },
    );
    assert.equal(verified.status, 0, verified.stderr || verified.stdout);
    assert.match(verified.stdout, /Bitcoin Computer release checksums/);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("release checksums require a key outside the repository", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "bc-release-missing-"));
  const dist = path.join(dir, "dist");
  await mkdir(dist);
  await writeFile(path.join(dist, "index.html"), "<p>app</p>\n");
  try {
    const missing = run([dist], { MINISIGN_SECRET_KEY: "" });
    assert.notEqual(missing.status, 0);
    assert.match(missing.stderr, /MINISIGN_SECRET_KEY/);

    const secretInRepo = path.join(monorepoRoot, "minisign.key");
    const pub = path.join(dir, "release.pub");
    const generated = spawnSync(
      "minisign",
      ["-G", "-W", "-f", "-s", secretInRepo, "-p", pub],
      { encoding: "utf8" },
    );
    assert.equal(generated.status, 0, generated.stderr || generated.stdout);
    const refused = run([dist], { MINISIGN_SECRET_KEY: secretInRepo });
    assert.notEqual(refused.status, 0);
    assert.match(refused.stderr, /Refusing to sign with a key inside the repository/);
    await rm(secretInRepo, { force: true });
  } finally {
    await rm(dir, { recursive: true, force: true });
    await rm(path.join(monorepoRoot, "minisign.key"), { force: true });
  }
});
