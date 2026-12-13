# TaskFlow — Codebase Detective Challenge

**Student project | MERN | Intermediate | 3 days**

TaskFlow is a deliberately imperfect project/task management application. Your assignment is to investigate the existing code, identify bugs, incomplete functionality, security weaknesses, and performance problems, then implement and verify appropriate fixes.

## Important safety notice
- This repository is intentionally vulnerable and is for **local training only**.
- Never deploy it publicly or connect it to a production database.
- Use dummy data and a local MongoDB database.
- Do not add real credentials, API keys, or personal data.
- Work on your own copy and commit before making changes.

## Tech stack
- Frontend: React + Vite + Axios
- Backend: Node.js + Express + Mongoose
- Database: MongoDB

## Prerequisites
- Node.js 18+
- npm
- MongoDB Community Server running locally (or a disposable local MongoDB instance)

## Setup

### 1. Backend
```bash
cd server
cp .env.example .env
npm install
npm run seed
npm run dev
```

The backend runs at `http://localhost:5000`.

### 2. Frontend
Open a second terminal:
```bash
cd client
npm install
npm run dev
```

Open the URL printed by Vite (normally `http://localhost:5173`).

## Demo accounts
The seed script creates the following dummy accounts:

| Role | Email | Password |
|---|---|---|
| Admin | admin@taskflow.local | Admin123! |
| Member | member@taskflow.local | Member123! |
| Member | member2@taskflow.local | Member123! |

These are training-only credentials. Do not reuse them elsewhere.

## Available functionality
- Register and log in
- View dashboard
- Create and list projects
- Create, list, update and delete tasks
- Assign tasks to users
- Add comments to tasks

Some functionality is incomplete or behaves incorrectly by design. Discover the issues; do not assume this README lists them.

## Student workflow
1. Map the repository and explain the application architecture.
2. Run the application and establish a baseline.
3. Investigate bugs, missing features, security and performance.
4. Record each finding with evidence, severity, affected file and reproduction steps.
5. Explain root causes before changing code.
6. Implement fixes in small, reviewable commits.
7. Add tests and run regression checks.
8. Submit the required reports and demonstrate selected fixes.

## Useful commands
Backend:
```bash
npm run dev
npm run seed
npm test
```
Frontend:
```bash
npm run dev
npm run build
```

## Submission reminder
Submit your updated source code, architecture report, issue register, missing-feature report, security report, performance report, implementation summary, test evidence and AI interaction log.

**Do not simply ask an AI agent to "fix the whole project." Investigate first, verify findings, and understand every important change.**

---

## Bug Fixes & Project Quality

TaskFlow underwent a systematic 15-step bug audit, remediation, and verification process covering the 10 originally identified issues (`BUG-01`–`BUG-10`, including the historical Dashboard refresh optimization `BUG-06`) plus 3 newly discovered defects (`BUG-11`–`BUG-13`).

### Summary Counts (13 Total Issues)

- **By Severity:** Critical: 3 · High: 3 · Medium: 6 · Low: 1
- **By Status:** Fixed: 7 (`BUG-02`, `BUG-03`, `BUG-04`, `BUG-05`, `BUG-06`, `BUG-08`, `BUG-12`) · Partially Fixed: 6 (`BUG-01`, `BUG-07`, `BUG-09`, `BUG-10`, `BUG-11`, `BUG-13`, awaiting interactive write E2E checks) · Not Fixed: 0 · Blocked: 0

### Compact Bug Summary

| ID | Summary | Severity | Status |
|---|---|---|---|
| `BUG-01` | Missing backend models, auth middleware & route modules | Critical | Partially Fixed |
| `BUG-02` | Broken Vite React plugin config (`plugins: [react]`) | Critical | Fixed |
| `BUG-03` | Missing startup env validation & `.env` / `node_modules` setup | High | Fixed |
| `BUG-04` | Insecure JWT storage in `localStorage` | Critical | Fixed |
| `BUG-05` | Overly permissive CORS (`origin: true`, `credentials: true`) | High | Fixed |
| `BUG-06` | Inefficient Dashboard data refresh & async race conditions *(Historical)* | Medium | Fixed |
| `BUG-07` | Missing Dashboard loading state & duplicate-submit guards | Medium | Partially Fixed |
| `BUG-08` | `Login.submit` missing error reset & response validation | Medium | Fixed |
| `BUG-09` | `restoreSession()` missing `StrictMode` unmount cancellation guard | Low | Partially Fixed |
| `BUG-10` | Missing documented features (register, project create, task assign, comments) | High | Partially Fixed |
| `BUG-11` | Hardcoded API base URL & missing `401` session-expiry interceptor | Medium | Partially Fixed |
| `BUG-12` | Missing `/api` 404 JSON handler & structured validation error status mapping | Medium | Fixed |
| `BUG-13` | Missing task edit/status/priority/filter UI, middleware split & Mongoose 8 hook cleanup | Medium | Partially Fixed |

### Key Improvements

- **Security:** Migrated JWT sessions from `localStorage` to `HttpOnly`, `SameSite=Lax` cookies with `POST /api/auth/logout`, restricted CORS to allowlisted `CLIENT_URL` origins, added `Origin`/`Referer` cross-origin mutating-request checks, forced `member` role on registration, and enforced project/task membership authorization (`401`/`403`).
- **Backend:** Rebuilt `User`, `Project`, `Task`, and `Comment` Mongoose models, modularized `authMiddleware`, `authorizeMiddleware`, `validateMiddleware`, and `errorMiddleware`, implemented all 4 Express routers (`auth`, `projects`, `tasks` with query filters & comments, `dashboard`), decoupled `app.js` from `server.js`, and added `/api` 404 + `SyntaxError`/`ValidationError`/`CastError` HTTP status mapping.
- **Frontend:** Fixed `client/vite.config.js` (`react()`), configured `VITE_API_URL` + `withCredentials: true` + `401` expiry logout in `client/src/api.js`, preserved the `BUG-06` `refreshDashboard` optimization, added loading/duplicate-submit/cancellation guards, and implemented registration, project creation/deletion, task editing, status/priority updates, multi-criteria filtering, task assignment, and task comments.
- **Configuration:** Added fail-fast startup environment validation (`server/src/config/env.js`), clean `seed.js` disconnect handling, `server/.env`, and `client/.env.example`.

### Implementation & Testing Summary

Across **19 created files** and **7 modified files** (0 deleted), verified local runs from `C:\dev\taskflow` confirmed: `npm test` (`node --test`) **9/9 passing**, `npm run seed` **passing**, Express + MongoDB startup **passing**, `vite build` **passing (94 modules, 1.04s)**, and live browser registration + `HttpOnly` cookie session + Dashboard load at `http://localhost:5173`. Remaining interactive write E2E flows (project creation, task edit/assign/delete, comments) await manual testing. *(Windows note: install dependencies in a short path such as `C:\dev\taskflow` to avoid `MAX_PATH` issues with `esbuild.exe`.)*

[View Detailed Bug Fix Report](docs/BUG_FIX_REPORT.md)

---

## Development Prompt History

A chronological archive of the prompts, terminal troubleshooting logs, and development instructions used across investigation, repair, debugging, testing, and documentation—with exact wording preserved where available and bug/file traceability—is maintained in `docs/PROMPT_HISTORY.md`.

[View Complete Development Prompt History](docs/PROMPT_HISTORY.md)

