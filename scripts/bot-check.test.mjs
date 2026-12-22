// Run: node --experimental-strip-types --test scripts/bot-check.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";

import { base64Ascii, botCheckHeader, findNumber } from "../lib/bot-check-solve.ts";

const salt = "a1b2c3d4e5f6?expires=1797940000";
const challenge = createHash("sha256").update(salt + 4321).digest("hex");

test("finds the number behind a challenge", async () => {
  assert.equal(await findNumber({ challenge, salt, maxnumber: 10000 }), 4321);
});

test("gives up past maxnumber", async () => {
  assert.equal(await findNumber({ challenge, salt, maxnumber: 4320 }), null);
});

test("base64 matches Node for every padding length", () => {
  for (const text of ["", "a", "ab", "abc", "abcd", '{"n":1}?&~']) {
    assert.equal(base64Ascii(text), Buffer.from(text).toString("base64"));
  }
});

test("header carries the fields the server verifies", () => {
  const c = { algorithm: "SHA-256", challenge, salt, maxnumber: 10000, signature: "sig" };
  const sent = JSON.parse(Buffer.from(botCheckHeader(c, 4321), "base64").toString());
  assert.deepEqual(sent, { algorithm: "SHA-256", challenge, number: 4321, salt, signature: "sig" });
});
