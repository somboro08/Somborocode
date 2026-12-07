import assert from "node:assert/strict";
import { test } from "node:test";
import { applicationUrl, retryDelayMinutes } from "./notification-email-utils.ts";

test("applicationUrl keeps only a valid HTTPS origin", () => {
  assert.equal(applicationUrl("https://app.example.com/path/"), "https://app.example.com");
});

test("applicationUrl accepts local HTTP only for development hosts", () => {
  assert.equal(applicationUrl("http://localhost:8080"), "http://localhost:8080");
  assert.equal(applicationUrl("http://127.0.0.1:8080/path"), "http://127.0.0.1:8080");
  assert.equal(applicationUrl("http://[::1]:8080"), "http://[::1]:8080");
});

test("applicationUrl rejects unsafe or malformed origins", () => {
  for (const value of [
    undefined,
    "",
    "not a url",
    "javascript:alert(1)",
    "http://app.example.com",
    "https://user:password@app.example.com",
  ]) {
    assert.equal(applicationUrl(value), null, String(value));
  }
});

test("email retry backoff grows exponentially and is capped at six hours", () => {
  assert.deepEqual([1, 2, 3, 4].map(retryDelayMinutes), [5, 10, 20, 40]);
  assert.equal(retryDelayMinutes(100), 360);
  assert.equal(retryDelayMinutes(0), 5);
});
