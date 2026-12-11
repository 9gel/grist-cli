"use strict";

const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const path = require("node:path");
const test = require("node:test");

const root = path.join(__dirname, "..");
const cli = path.join(root, "cli.js");
const secret = "sekret-token";

function run(args, env, input) {
  return spawnSync(process.execPath, [cli, ...args], {
    cwd: root,
    input,
    encoding: "utf8",
    env: { PATH: process.env.PATH, ...env },
  });
}

test("help does not need a key or server", () => {
  const result = run(["--help"]);
  assert.equal(result.status, 0);
  assert.match(result.stdout, /GRIST_API_KEY/);
  assert.match(result.stdout, /GRIST_SERVER/);
  assert.equal(result.stderr, "");
});

test("help does not print a set key", () => {
  const result = run(["--help"], { GRIST_API_KEY: secret });
  assert.equal(result.status, 0);
  assert.equal(result.stdout.includes(secret), false);
  assert.equal(result.stderr.includes(secret), false);
});

test("unknown command redacts the key", () => {
  const leaked = run([secret], {});
  assert.equal(leaked.status, 1);
  assert.match(leaked.stderr, /unknown command sekret-token/);

  const result = run([secret], { GRIST_API_KEY: secret });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /unknown command \[redacted\]/);
  assert.equal(result.stderr.includes(secret), false);
});

test("docs requires GRIST_SERVER before the key", () => {
  const result = run(["docs"], { GRIST_API_KEY: secret });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /GRIST_SERVER is empty/);
  assert.equal(result.stderr.includes(secret), false);
});

test("docs requires GRIST_API_KEY", () => {
  const result = run(["docs"], {
    GRIST_SERVER: "https://example.test",
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /GRIST_API_KEY is empty/);
});

test("fetch requires doc and table before any request", () => {
  const result = run(["fetch"], {
    GRIST_SERVER: "https://example.test",
    GRIST_API_KEY: secret,
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /usage: grist-cli fetch/);
  assert.equal(result.stderr.includes(secret), false);
});

