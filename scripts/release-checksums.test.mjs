import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, realpathSync } from "node:fs";
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  dexSkipWarning,
  isMinisignPublicKey,
  moduleScriptSrc,
  resolvePublicKey,
  writeChecksums,
  writeEntryIntegrity,
} from "./release-checksums.mjs";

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

test("entry integrity is written only for a local module script", async () => {
  assert.equal(moduleScriptSrc("<p>wallet</p>\n"), undefined);
  assert.equal(
    moduleScriptSrc('<script type="module" src="/assets/index-abc.js"></script>'),
    "assets/index-abc.js",
  );
  assert.equal(
    moduleScriptSrc('<script type="module" src="https://cdn.example/app.js"></script>'),
    undefined,
  );
  const dir = await mkdtemp(path.join(tmpdir(), "bc-entry-"));
  try {
    await writeFile(path.join(dir, "index.html"), '<script type="module" src="/assets/app.js"></script>\n');
    await mkdir(path.join(dir, "assets"));
    const source = "console.log(1)\n";
    await writeFile(path.join(dir, "assets/app.js"), source);
    await writeEntryIntegrity(dir);
    const entry = await readFile(path.join(dir, "entry.txt"), "utf8");
    const sri = createHash("sha256").update(source).digest("base64");
    assert.equal(entry, `assets/app.js\nsha256-${sri}\n`);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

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
    await writeChecksums(dist, secret, pub);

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

    const child = path.join(monorepoRoot, "..foo", "release.key");
    const insideFoo = run([dist], { MINISIGN_SECRET_KEY: child });
    assert.notEqual(insideFoo.status, 0);
    assert.match(insideFoo.stderr, /inside the repository/);
    assert.equal(existsSync(child), false);

    const outsideDir = path.join(dir, "..foo");
    await mkdir(outsideDir);
    const { secret } = await generateKey(outsideDir);
    const outsideFoo = run([dist], { MINISIGN_SECRET_KEY: secret });
    assert.doesNotMatch(outsideFoo.stderr, /inside the repository/);
    assert.equal(existsSync(secret), true);

    if (process.platform === "darwin") {
      const letter = monorepoRoot.search(/[A-Za-z]/);
      const flipped =
        monorepoRoot.slice(0, letter) +
        (monorepoRoot[letter] === monorepoRoot[letter].toLowerCase()
          ? monorepoRoot[letter].toUpperCase()
          : monorepoRoot[letter].toLowerCase()) +
        monorepoRoot.slice(letter + 1);
      const cased = path.join(flipped, "not-a-release-key");
      const casedResult = run([dist], { MINISIGN_SECRET_KEY: cased });
      assert.match(casedResult.stderr, /inside the repository/);
      assert.match(casedResult.stderr, new RegExp(monorepoRoot.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
      assert.equal(existsSync(path.join(monorepoRoot, "not-a-release-key")), false);
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("a placeholder public key is refused before a signature is written", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "bc-release-pub-"));
  try {
    assert.equal(/placeholder/i.test(dir), false);
    const fixture = path.join(dir, "repo.pub");
    await writeFile(fixture, "Placeholder. This is not a minisign public key.\n");
    const dist = path.join(dir, "dist");
    await mkdir(dist);
    const sig = path.join(dist, "explorer-9.9.9-SHA256SUMS.minisig");
    await writeFile(sig, "stale\n");
    let thrown;
    try {
      resolvePublicKey(fixture, "");
    } catch (error) {
      thrown = error;
    }
    assert.ok(thrown);
    assert.match(thrown.message.replaceAll(dir, ""), /placeholder/);
    assert.equal(await readFile(sig, "utf8"), "stale\n");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("MINISIGN_PUBLIC_KEY must be the repository public key", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "bc-release-pub-"));
  try {
    const dist = path.join(dir, "dist");
    await mkdir(dist);
    await writeFile(
      path.join(dir, "package.json"),
      JSON.stringify({ name: "@bitcoin-computer/wallet", version: "9.9.9" }),
    );
    await writeFile(path.join(dist, "index.html"), "<p>app</p>\n");
    const { secret, pub } = await generateKey(path.join(dir, "keys"));
    const { secret: otherSecret, pub: otherPub } = await generateKey(path.join(dir, "other"));
    const repoPub = path.join(dir, "minisign.pub");
    await writeFile(repoPub, await readFile(pub));
    const link = path.join(dir, "same.pub");
    await symlink(repoPub, link);

    assert.throws(() => resolvePublicKey(repoPub, otherPub), /differs from the repository public key/);
    assert.equal(resolvePublicKey(repoPub, link), realpathSync.native(repoPub));

    const sig = path.join(dist, "wallet-9.9.9-SHA256SUMS.minisig");
    await writeFile(sig, "stale\n");
    const refused = run([dist], { MINISIGN_SECRET_KEY: secret, MINISIGN_PUBLIC_KEY: otherPub });
    assert.notEqual(refused.status, 0);
    assert.match(refused.stderr, /differs from the repository public key/);
    assert.equal(await readFile(sig, "utf8"), "stale\n");

    await assert.rejects(() => writeChecksums(dist, otherSecret, repoPub), /signature verification failed/);
    assert.equal(existsSync(sig), false);
    await writeChecksums(dist, secret, repoPub);
    const verified = spawnSync(
      "minisign",
      ["-Vm", path.join(dist, "wallet-9.9.9-SHA256SUMS"), "-p", repoPub, "-x", sig],
      { encoding: "utf8" },
    );
    assert.equal(verified.status, 0, verified.stderr || verified.stdout);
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
    await assert.rejects(() => writeChecksums(dist, bogus, pub), /minisign failed to sign/);
    assert.equal(existsSync(path.join(dist, "wallet-9.9.9-SHA256SUMS.minisig")), false);
    assert.equal(existsSync(path.join(dist, "SHA256SUMS.minisig")), false);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test("skipping the DEX is a loud warning", async () => {
  const message = dexSkipWarning(path.join(tmpdir(), "no-such-checkout"));
  assert.match(message, /SKIPPING DEX/);
  assert.match(message, /packages\/dex\/package.json/);
  const withDex = await mkdtemp(path.join(tmpdir(), "bc-release-dex-"));
  try {
    await mkdir(path.join(withDex, "packages", "dex"), { recursive: true });
    await writeFile(path.join(withDex, "packages", "dex", "package.json"), "{}");
    assert.equal(dexSkipWarning(withDex), "");
  } finally {
    await rm(withDex, { recursive: true, force: true });
  }
});
