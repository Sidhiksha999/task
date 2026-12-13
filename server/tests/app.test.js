import test from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import jwt from "jsonwebtoken";
import { createApp } from "../src/app.js";
import { getAllowedOrigins, validateEnv } from "../src/config/env.js";
import {
  AUTH_COOKIE_NAME,
  createAuthToken,
  extractTokenFromRequest,
  parseCookies
} from "../src/middleware/authMiddleware.js";
import { canAccessProject, canAccessTask, requireRole } from "../src/middleware/authorizeMiddleware.js";
import { isValidObjectId } from "../src/middleware/validateMiddleware.js";
import { errorHandler } from "../src/middleware/errorMiddleware.js";
import { computeDashboardStats } from "../src/routes/dashboardRoutes.js";

process.env.JWT_SECRET = process.env.JWT_SECRET || "test-jwt-secret-for-unit-tests";
process.env.CLIENT_URL = process.env.CLIENT_URL || "http://localhost:5173";

test("validateEnv detects missing required variables and placeholder warnings", () => {
  const missing = validateEnv({});
  assert.equal(missing.valid, false);
  assert.deepEqual(missing.missing, ["MONGO_URI", "JWT_SECRET"]);

  const placeholder = validateEnv({
    MONGO_URI: "mongodb://127.0.0.1:27017/taskflow_training",
    JWT_SECRET: "replace-this-local-training-secret"
  });
  assert.equal(placeholder.valid, true);
  assert.equal(placeholder.warnings.length, 1);

  const valid = validateEnv({
    MONGO_URI: "mongodb://127.0.0.1:27017/taskflow_training",
    JWT_SECRET: "strong-local-secret"
  });
  assert.equal(valid.valid, true);
  assert.equal(valid.warnings.length, 0);
});

test("getAllowedOrigins parses comma-separated CLIENT_URL values", () => {
  assert.deepEqual(getAllowedOrigins("http://localhost:5173, https://app.example.com"), [
    "http://localhost:5173",
    "https://app.example.com"
  ]);
  assert.deepEqual(getAllowedOrigins(""), ["http://localhost:5173"]);
});

test("parseCookies and extractTokenFromRequest read HttpOnly auth cookies", () => {
  const cookies = parseCookies(`${AUTH_COOKIE_NAME}=abc.def.ghi; theme=light`);
  assert.equal(cookies[AUTH_COOKIE_NAME], "abc.def.ghi");
  assert.equal(cookies.theme, "light");

  const token = extractTokenFromRequest({
    headers: { cookie: `${AUTH_COOKIE_NAME}=cookie-jwt` }
  });
  assert.equal(token, "cookie-jwt");

  const undefinedToken = extractTokenFromRequest({
    headers: { authorization: "Bearer undefined" }
  });
  assert.equal(undefinedToken, null);
});

test("computeDashboardStats calculates totals and completion percentage accurately", () => {
  assert.deepEqual(computeDashboardStats([]), {
    total: 0,
    completed: 0,
    inProgress: 0,
    todo: 0,
    completionRate: 0
  });

  const stats = computeDashboardStats([
    { status: "done" },
    { status: "in-progress" },
    { status: "todo" },
    { status: "done" }
  ]);
  assert.deepEqual(stats, {
    total: 4,
    completed: 2,
    inProgress: 1,
    todo: 1,
    completionRate: 50
  });
});

test("canAccessProject and canAccessTask enforce project membership and admin rules", () => {
  const project = { owner: "u1", members: ["u1", "u2"] };
  const task = { project: "p1", assignee: "u3", createdBy: "u1" };

  assert.equal(canAccessProject(project, { _id: "u9", role: "admin" }), true);
  assert.equal(canAccessProject(project, { _id: "u1", role: "member" }), true);
  assert.equal(canAccessProject(project, { _id: "u2", role: "member" }), true);
  assert.equal(canAccessProject(project, { _id: "u3", role: "member" }), false);

  assert.equal(canAccessTask(task, project, { _id: "u3", role: "member" }), true);
  assert.equal(canAccessTask(task, project, { _id: "u4", role: "member" }), false);
});

test("isValidObjectId strictly validates 24-hex ObjectIds and rejects 12-char strings", () => {
  assert.equal(isValidObjectId("507f1f77bcf86cd799439011"), true);
  assert.equal(isValidObjectId("123456789012"), false);
  assert.equal(isValidObjectId("not-an-object-id"), false);
  assert.equal(isValidObjectId(null), false);
});

test("requireRole enforces authenticated role checks", () => {
  const adminOnly = requireRole("admin");
  let statusCode = 0;
  let body = null;
  const res = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(payload) {
      body = payload;
      return this;
    }
  };

  let nextCalled = false;
  adminOnly({}, res, () => {
    nextCalled = true;
  });
  assert.equal(statusCode, 401);
  assert.equal(nextCalled, false);

  adminOnly({ user: { role: "member" } }, res, () => {
    nextCalled = true;
  });
  assert.equal(statusCode, 403);
  assert.equal(body.message, "Insufficient permissions");
  assert.equal(nextCalled, false);

  adminOnly({ user: { role: "admin" } }, res, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, true);
});

test("errorHandler maps ValidationError, CastError, and duplicate key 11000 to JSON status codes", () => {
  function runError(err) {
    let statusCode = 0;
    let payload = null;
    const res = {
      status(code) {
        statusCode = code;
        return this;
      },
      json(data) {
        payload = data;
        return this;
      }
    };
    errorHandler(err, {}, res, () => {});
    return { statusCode, payload };
  }

  const valErr = runError({ name: "ValidationError", errors: { title: { message: "Title too short" } } });
  assert.equal(valErr.statusCode, 400);
  assert.equal(valErr.payload.message, "Title too short");

  const castErr = runError({ name: "CastError" });
  assert.equal(castErr.statusCode, 400);

  const dupErr = runError({ code: 11000 });
  assert.equal(dupErr.statusCode, 409);
});

test("HTTP app handles health, CORS allowlist, 401 protection, expired JWT, malformed JSON, and 404", async () => {
  const app = createApp();
  const server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    assert.equal(healthRes.status, 200);
    assert.deepEqual(await healthRes.json(), { status: "ok" });

    const allowedCors = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: "http://localhost:5173" }
    });
    assert.equal(allowedCors.status, 200);
    assert.equal(allowedCors.headers.get("access-control-allow-origin"), "http://localhost:5173");

    const blockedCors = await fetch(`${baseUrl}/api/health`, {
      headers: { Origin: "https://evil.example" }
    });
    assert.equal(blockedCors.status, 403);

    const csrfBlocked = await fetch(`${baseUrl}/api/auth/logout`, {
      method: "POST",
      headers: { Origin: "https://evil.example" }
    });
    assert.equal(csrfBlocked.status, 403);

    for (const path of ["/api/auth/me", "/api/projects", "/api/tasks", "/api/dashboard"]) {
      const unauthRes = await fetch(`${baseUrl}${path}`);
      assert.equal(unauthRes.status, 401);
    }

    const expiredToken = jwt.sign(
      { id: "507f1f77bcf86cd799439011", role: "member" },
      process.env.JWT_SECRET,
      { expiresIn: -10 }
    );
    const expiredRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Cookie: `${AUTH_COOKIE_NAME}=${expiredToken}` }
    });
    assert.equal(expiredRes.status, 401);
    assert.match(expiredRes.headers.get("set-cookie") || "", /taskflow_token=;/);

    const validToken = createAuthToken({ _id: "507f1f77bcf86cd799439011", role: "member" });
    assert.ok(typeof validToken === "string" && validToken.length > 10);

    const badJsonRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{bad-json"
    });
    assert.equal(badJsonRes.status, 400);

    const badRegisterRes = await fetch(`${baseUrl}/api/auth/register`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name: "A", email: "invalid-email", password: "      " })
    });
    assert.equal(badRegisterRes.status, 400);

    const badLoginRes = await fetch(`${baseUrl}/api/auth/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "", password: "" })
    });
    assert.equal(badLoginRes.status, 400);

    const refererBlocked = await fetch(`${baseUrl}/api/auth/logout`, {
      method: "POST",
      headers: { Referer: "https://evil.example/attack" }
    });
    assert.equal(refererBlocked.status, 403);

    const logoutRes = await fetch(`${baseUrl}/api/auth/logout`, {
      method: "POST",
      headers: { Origin: "http://localhost:5173" }
    });
    assert.equal(logoutRes.status, 200);
    assert.match(logoutRes.headers.get("set-cookie") || "", /taskflow_token=;/);

    const notFoundRes = await fetch(`${baseUrl}/api/non-existent-route`);
    assert.equal(notFoundRes.status, 404);
    assert.deepEqual(await notFoundRes.json(), { message: "API endpoint not found" });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});
