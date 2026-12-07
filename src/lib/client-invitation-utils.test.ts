import assert from "node:assert/strict";
import { test } from "node:test";
import { createInvitationToken, hashInvitationToken, isValidInvitationToken } from "./client-invitation-utils.ts";

test("invitation tokens are high-entropy URL-safe values", () => {
  const token = createInvitationToken();
  assert.equal(token.length, 43);
  assert.equal(isValidInvitationToken(token), true);
  assert.notEqual(token, createInvitationToken());
});

test("invitation tokens are stored as one-way deterministic hashes", () => {
  const token = createInvitationToken();
  assert.equal(hashInvitationToken(token), hashInvitationToken(token));
  assert.notEqual(hashInvitationToken(token), token);
  assert.equal(hashInvitationToken(token).length, 64);
});

test("invalid invitation token shapes are rejected", () => {
  for (const token of ["", "abc", "a".repeat(42), "a".repeat(44), "x".repeat(42) + "!"]) {
    assert.equal(isValidInvitationToken(token), false);
  }
});
