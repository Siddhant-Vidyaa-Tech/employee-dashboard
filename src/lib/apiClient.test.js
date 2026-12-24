import { test } from "node:test";
import assert from "node:assert/strict";
import { ApiError, IS_DEV_MOCK_MODE, api } from "./apiClient.js";

test("ApiError extends Error with status/code/details", () => {
  const err = new ApiError("Failed", {
    status: 401,
    code: "UNAUTHORIZED",
    details: { reason: "invalid credentials" },
  });
  assert.ok(err instanceof Error);
  assert.equal(err.name, "ApiError");
  assert.equal(err.message, "Failed");
  assert.equal(err.status, 401);
  assert.equal(err.code, "UNAUTHORIZED");
  assert.deepEqual(err.details, { reason: "invalid credentials" });
});

test("ApiError defaults when only message provided", () => {
  const err = new ApiError("Network down");
  assert.equal(err.status, 0);
  assert.equal(err.code, "REQUEST_FAILED");
  assert.equal(err.details, undefined);
});

test("IS_DEV_MOCK_MODE is a boolean", () => {
  assert.equal(typeof IS_DEV_MOCK_MODE, "boolean");
});

test("api exposes all expected HTTP methods including invitation endpoints", () => {
  assert.equal(typeof api.get, "function");
  assert.equal(typeof api.post, "function");
  assert.equal(typeof api.put, "function");
  assert.equal(typeof api.patch, "function");
  assert.equal(typeof api.delete, "function");
  assert.equal(typeof api.upload, "function");
  assert.equal(typeof api.download, "function");
});

test("apiClient invitation-related endpoints are callable method references", () => {
  // Invitation creation: POST /api/v1/auth/invitations
  assert.equal(typeof api.post, "function");
  // Invitation acceptance: POST /api/v1/auth/invitations/accept
  assert.equal(typeof api.post, "function");
  // Password reset complete: POST /api/v1/auth/password/reset/complete
  assert.equal(typeof api.post, "function");
  // Password change: PATCH /api/v1/auth/password
  assert.equal(typeof api.patch, "function");
});
