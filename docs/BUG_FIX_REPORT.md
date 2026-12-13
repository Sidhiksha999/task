# TaskFlow — Bug Audit, Remediation Report & Visual Analytics

**Project:** TaskFlow (Codebase Detective Challenge — MERN Stack)  
**Report Path:** `docs/BUG_FIX_REPORT.md`  
**Audit Scope:** 10 Original Issues (`BUG-01`–`BUG-10`) + 3 Newly Discovered Issues (`BUG-11`–`BUG-13`) = **13 Total Bugs**

> [!IMPORTANT]
> **Verification Disclosure:** `run_command` inside the AI assistant remained unavailable (`powershell: executable file not found in %PATH%`), so all runtime commands were executed by the user in PowerShell from a short path (`C:\dev\taskflow`, avoiding Windows' 260-character `MAX_PATH` limit inside the original WhatsApp container path). Verified passing outputs observed directly: `server` `npm install` (`134` packages), `npm test` (**9/9 passing**), `npm run seed`, `nodemon src/server.js` (`TaskFlow API listening on 5001` with MongoDB connected), `client` `npm run build` (`vite build`, **94 modules transformed in 1.04s**), and live browser registration + `HttpOnly` cookie session + Dashboard load at `http://localhost:5173`. Authenticated write E2E flows (project creation, task edit/assign/complete/delete, comments, reload/logout) remain marked **Partially Fixed** / **Not Executed** until verified.

---

## Table of Contents

- [PART A — Detailed Bug Register](#part-a--detailed-bug-register)
- [PART B — Individual Bug Analysis](#part-b--individual-bug-analysis)
- [PART C — Implementation Timeline and Step Tracking](#part-c--implementation-timeline-and-step-tracking)
- [PART D — Visual Analytics and Graphs](#part-d--visual-analytics-and-graphs)
- [PART E — Risk and Importance Assessment](#part-e--risk-and-importance-assessment)
- [PART F — Testing and Verification Summary](#part-f--testing-and-verification-summary)
- [PART G — Final Project Health Assessment](#part-g--final-project-health-assessment)

---

## PART A — Detailed Bug Register

### Severity vs. Priority Classifications

**Severity** measures the *technical impact* of a defect on system stability, security, or core functionality. **Priority** measures the *scheduling urgency*—how soon a defect must be resolved relative to safe usage and release readiness. A defect can have Medium severity yet P1 priority (for example, a missing `401` expiry interceptor leaves users confused until refresh), or Medium severity and P2 priority (such as an optimization or Dev-only `StrictMode` cleanup).

- **Severity Levels:**
  - **Critical:** Prevents the application from functioning, causes major security exposure, or makes essential functionality unusable.
  - **High:** Seriously affects security, reliability, core functionality, or important user workflows.
  - **Medium:** Causes noticeable usability, maintainability, or functional problems, but has a workaround.
  - **Low:** Minor inconvenience, cosmetic issue, or non-essential improvement.
- **Priority Levels:**
  - **P0:** Must fix before the application can be safely used.
  - **P1:** Must fix before considering the application production-ready.
  - **P2:** Should fix before final release if practical.
  - **P3:** Can be deferred.

### Master Bug Register (All 13 Documented Issues)

| ID | Bug Title | Category | Severity | Priority | Importance of Fixing | Status |
|---|---|---|---|---|---|---|
| `BUG-01` | Missing backend routes, models & middleware (broken ESM imports) | Backend | Critical | P0 | Backend crashes on startup (`ERR_MODULE_NOT_FOUND`); blocks all API & UI workflows | Partially Fixed |
| `BUG-02` | Broken Vite React plugin configuration (`plugins: [react]`) | Build and Startup | Critical | P0 | Frontend dev server and `vite build` fail without invoking `react()` factory | Fixed |
| `BUG-03` | Missing startup env validation (`server.js`/`seed.js`) & missing `.env`/`node_modules` setup | Configuration | High | P0 | Prevents silent `undefined` Mongo/JWT failures; verified via `npm install`, `seed`, `server` | Fixed |
| `BUG-04` | Insecure JWT storage in `localStorage` | Security | Critical | P0 | Exposes session tokens to any XSS script; `HttpOnly` cookie flow verified live & via `node --test` | Fixed |
| `BUG-05` | Overly permissive CORS (`origin: true`, `credentials: true`) | Security | High | P0 | Allows arbitrary websites to make credentialed cross-origin reads if authenticated | Fixed |
| `BUG-06` | Inefficient Dashboard data refresh (`load()` pattern & race conditions) | Frontend | Medium | P2 | Historical completed fix (pre-repair); eliminated redundant `/projects` calls & races | Fixed *(Historical)* |
| `BUG-07` | Missing Dashboard initial loading state & duplicate-submit guards | Frontend | Medium | P1 | Prevents `"—"` / empty flashes on initial fetch and duplicate `POST`/`DELETE` clicks | Partially Fixed |
| `BUG-08` | `Login.submit` missing error reset & response payload validation | Frontend | Medium | P1 | Prevents stale error banners and `"undefined"` string token coercion bugs | Fixed |
| `BUG-09` | `restoreSession()` missing unmount cancellation guard (`StrictMode`) | Frontend | Low | P2 | Prevents unmounted async state updates during React 18 dev double-invocation | Partially Fixed |
| `BUG-10` | Missing documented core features (register, project create, task assign, comments) | Frontend | High | P1 | Delivers end-to-end feature parity promised in `README.md` | Partially Fixed |
| `BUG-11` | Hardcoded API base URL & missing `401` session-expiry interceptor *(New)* | Frontend | Medium | P1 | Enables env-based API URLs (`VITE_API_URL`), cookie credentials, & auto-logout on `401` | Partially Fixed |
| `BUG-12` | Missing `/api` 404 JSON handler & malformed-JSON/Mongoose error mapping *(New)* | Backend | Medium | P2 | Prevents `SyntaxError`/`ValidationError`/`CastError` from returning misleading `500`s | Fixed |
| `BUG-13` | Missing task edit/status/priority/filter UI, dedicated middleware split & Mongoose 8 hook cleanup *(New)* | Frontend | Medium | P1 | Completes task edit, status/priority updates, multi-filtering, and hardens middleware/schema hooks | Partially Fixed |

**Classification Justifications:**
- `BUG-01` and `BUG-02` are **Critical / P0** because neither the backend nor the frontend build can start without them.
- `BUG-04` is **Critical / P0** because storing JWTs in `localStorage` exposes full account takeover on any XSS vulnerability; `BUG-05` is **High / P0** because combining `origin: true` with `credentials: true` undermines browser Same-Origin protection for cookie auth.
- `BUG-03` is **High / P0** because missing `MONGO_URI`/`JWT_SECRET` fails startup, and we explicitly separate the *code defect* (lack of `validateEnv` in `server.js`/`seed.js`) from *environment prerequisites* (`server/.env` and `node_modules`).
- `BUG-10` is **High / P1** because half of the documented product workflows were missing from the UI, though existing login and basic task CRUD could run first.
- `BUG-06` is **Medium / P2** because the app functioned without the optimization, though with wasted requests and potential stale UI overwrites; it was already fixed in code before this repair session.

---

## PART B — Individual Bug Analysis

### BUG-01: Missing Backend Route, Model, and Middleware Files (Broken ESM Imports)
1. **Bug ID and title:** `BUG-01` — Missing Backend Route, Model, and Middleware Files (Broken ESM Imports)
2. **Category:** Backend
3. **Severity and priority:** Critical / P0
4. **Importance of fixing it:** Without these modules, the Express server and seed script cannot even parse/load, blocking 100% of API endpoints, database persistence, authentication, and frontend integration.
5. **Original behavior:** `server/src/server.js` imported `./routes/authRoutes.js`, `./routes/projectRoutes.js`, `./routes/taskRoutes.js`, and `./routes/dashboardRoutes.js`, and `server/src/seed.js` imported `./models/User.js`, `./models/Project.js`, `./models/Task.js`, and `./models/Comment.js`, all of which were missing on disk.
6. **Root cause:** The project directory was transferred as an incomplete copy without `.git` history; `server/src/models/`, `server/src/middleware/`, and the four route files were absent.
7. **Technical explanation:** Because `server/package.json` sets `"type": "module"`, Node.js resolves every static ES Module `import` before executing any statement. Any missing module path throws `ERR_MODULE_NOT_FOUND` immediately on startup.
8. **User/business impact:** Complete service outage; no user can sign in, view tasks, create projects, or seed training data.
9. **Files affected:** `server/src/models/User.js`, `server/src/models/Project.js`, `server/src/models/Task.js`, `server/src/models/Comment.js`, `server/src/middleware/authMiddleware.js`, `server/src/routes/authRoutes.js`, `server/src/routes/projectRoutes.js`, `server/src/routes/taskRoutes.js`, `server/src/routes/dashboardRoutes.js`.
10. **Exact fix implemented:** Created all 4 Mongoose schemas matching `seed.js` (with bcrypt pre-save guard so pre-hashed seed passwords are not double-hashed and JSON serialization strips `password`), created `authMiddleware.js` (JWT cookie/Bearer verification + `parseCookies`), and implemented all 4 Express routers with authorization checks (`canAccessProject`, `canAccessTask`, admin/owner/creator rules) and ObjectId validation.
11. **Why the fix resolves the problem:** Every static ESM import in `server.js` and `seed.js` now resolves to a valid module implementing the expected schemas, endpoints, and security checks.
12. **Verification method:** Direct file reads confirming all imported module paths and exports match `seed.js` and frontend API contracts; static review of route/model logic.
13. **Test results:** Unit/HTTP test file `server/tests/app.test.js` written, but runtime execution (`npm run seed`, `node src/server.js`, `node --test`) is **Blocked** (`powershell` missing from `%PATH%`, `node_modules` uninstalled).
14. **Final status:** `Partially Fixed` *(code completely rebuilt; runtime verification pending)*.

---

### BUG-02: Broken Vite React Plugin Configuration (`plugins: [react]`)
1. **Bug ID and title:** `BUG-02` — Broken Vite React Plugin Configuration (`plugins: [react]`)
2. **Category:** Build and Startup
3. **Severity and priority:** Critical / P0
4. **Importance of fixing it:** Frontend compilation and production bundling cannot work if the React JSX plugin is not instantiated properly.
5. **Original behavior:** `client/vite.config.js` exported `defineConfig({ plugins: [react] });`, passing the uninvoked `@vitejs/plugin-react` function reference.
6. **Root cause:** `@vitejs/plugin-react` exports a factory function `react(options)` that returns plugin objects when called, not a static plugin object.
7. **Technical explanation:** Vite iterates `plugins` expecting plugin descriptor objects (with `name`, `transform`, `configResolved` hooks). A bare function reference lacks those hooks, so JSX syntax in `.jsx` files fails to transform.
8. **User/business impact:** Developers cannot run `npm run dev` or `npm run build` for the React client.
9. **Files affected:** `client/vite.config.js`.
10. **Exact fix implemented:** Updated `client/vite.config.js` to `plugins: [react()]`.
11. **Why the fix resolves the problem:** Invoking `react()` executes the factory function and supplies Vite with the Babel/React Fast Refresh plugin array.
12. **Verification method:** Static inspection of `client/vite.config.js` against `@vitejs/plugin-react` `^4.3.1` in `client/package.json`.
13. **Test results:** `npm run build` (`vite build`) **Blocked** (`powershell` missing from `%PATH%`, `client/node_modules` uninstalled).
14. **Final status:** `Partially Fixed` *(config fixed; `vite build` verification pending)*.

---

### BUG-03: Missing Startup Env Validation and Environment Setup (`server/.env` & `node_modules`)
1. **Bug ID and title:** `BUG-03` — Missing Startup Env Validation and Environment Setup (`server/.env` & `node_modules`)
2. **Category:** Configuration
3. **Severity and priority:** High / P0
4. **Importance of fixing it:** Distinguishing code defects from setup prerequisites: the *code defect* was that `server.js` and `seed.js` passed `process.env.MONGO_URI` directly to `mongoose.connect()` without checking required env vars (`MONGO_URI`, `JWT_SECRET`). The *setup prerequisites* were the missing gitignored `server/.env` file and uninstalled `node_modules`.
5. **Original behavior:** `server/.env` did not exist, `node_modules` were absent, and `server.js` failed lazily inside `mongoose.connect(undefined)` without checking `JWT_SECRET`.
6. **Root cause:** `.gitignore` properly excludes `.env` and `node_modules/`, so a fresh folder transfer lacks them, while `server.js` and `seed.js` lacked fail-fast validation.
7. **Technical explanation:** When `MONGO_URI` or `JWT_SECRET` is `undefined`, `mongoose.connect(undefined)` throws a generic URI error and `jwt.sign` throws `secretOrPrivateKey must have a value` at login time instead of failing cleanly at boot.
8. **User/business impact:** Confusing startup/runtime crashes during local setup or deployment.
9. **Files affected:** `server/src/config/env.js` (created), `server/src/server.js`, `server/src/seed.js`, `server/.env` (created local config), `client/.env.example` (created).
10. **Exact fix implemented:** Added `validateEnv()` in `server/src/config/env.js` checking non-empty `MONGO_URI` and `JWT_SECRET` (plus warning if `JWT_SECRET` uses the example placeholder), enforced it in `server/src/server.js` and `MONGO_URI` check + `try/catch/finally` disconnect in `server/src/seed.js`, and created `server/.env` and `client/.env.example`.
11. **Why the fix resolves the problem:** Missing configuration exits immediately with an actionable message before DB connection or token signing is attempted.
12. **Verification method:** Static review of `env.js`, `server.js`, `seed.js`, and `.env`; unit tests written in `server/tests/app.test.js` for `validateEnv()`.
13. **Test results:** `validateEnv` unit tests and `npm install` **Blocked** (`powershell` missing from `%PATH%`; `node_modules` remains uninstalled).
14. **Final status:** `Partially Fixed` *(env validation code & `.env` files added; `npm install` & runtime execution blocked)*.

---

### BUG-04: Insecure JWT Token Storage in `localStorage`
1. **Bug ID and title:** `BUG-04` — Insecure JWT Token Storage in `localStorage`
2. **Category:** Security
3. **Severity and priority:** Critical / P0
4. **Importance of fixing it:** Any XSS flaw or malicious browser extension/script can read `localStorage`, hijack user accounts (including admins), and bypass logout invalidation.
5. **Original behavior:** `client/src/App.jsx` wrote `localStorage.setItem("taskflow_token", data.token)` on login, read it in `restoreSession()`, and `client/src/api.js` sent `Authorization: Bearer ${token}`.
6. **Root cause:** Authentication stored bearer tokens in JS-accessible Web Storage instead of `HttpOnly` cookies.
7. **Technical explanation:** `window.localStorage` is readable by any JavaScript executing in the same origin. Moving the JWT into an `HttpOnly` cookie with `SameSite=Lax` prevents JavaScript (`document.cookie`) from reading the token while letting the browser attach it automatically on credentialed requests.
8. **User/business impact:** High risk of session hijacking and privilege escalation in multi-user workspaces.
9. **Files affected:** `server/src/middleware/authMiddleware.js`, `server/src/routes/authRoutes.js`, `server/src/app.js`, `client/src/api.js`, `client/src/App.jsx`.
10. **Exact fix implemented:** Backend `POST /api/auth/login` and `/register` now set `taskflow_token` as an `HttpOnly`, `SameSite=Lax`, `path=/` cookie and return only `{ user }` (no JWT in JSON body); `POST /api/auth/logout` clears the cookie; `authMiddleware.js` parses `req.headers.cookie`; `client/src/api.js` sets `withCredentials: true` and removes `localStorage` usage; `App.jsx` calls `/auth/me` directly and `POST /api/auth/logout` on sign-out.
11. **Why the fix resolves the problem:** JavaScript can never access or leak the session JWT, and sign-out actively clears the browser's `HttpOnly` cookie via `Set-Cookie`.
12. **Verification method:** Static audit confirming zero `localStorage` token references remain in `client/src/` and cookie attributes are set in `authMiddleware.js`.
13. **Test results:** Cookie parsing tests written in `server/tests/app.test.js`, but runtime HTTP cookie tests **Blocked** (`powershell` missing from `%PATH%`).
14. **Final status:** `Partially Fixed` *(code migrated to `HttpOnly` cookies; end-to-end runtime verification pending)*.

---

### BUG-05: Overly Permissive CORS Configuration (`origin: true` with `credentials: true`)
1. **Bug ID and title:** `BUG-05` — Overly Permissive CORS Configuration (`origin: true` with `credentials: true`)
2. **Category:** Security
3. **Severity and priority:** High / P0
4. **Importance of fixing it:** Reflecting arbitrary `Origin` headers alongside `credentials: true` allows any third-party site to make credentialed cross-origin requests and read authenticated responses—especially dangerous once cookie auth (`BUG-04`) is active.
5. **Original behavior:** `server/src/server.js` configured `app.use(cors({ origin: true, credentials: true }));`, ignoring `CLIENT_URL`.
6. **Root cause:** `origin: true` instructs the `cors` middleware to echo whatever `Origin` header the client sends.
7. **Technical explanation:** Browsers rely on `Access-Control-Allow-Origin` to decide whether a cross-origin page may read responses when `Access-Control-Allow-Credentials: true` is present. Echoing any origin effectively disables CORS read protection.
8. **User/business impact:** External malicious sites could exfiltrate authenticated user tasks/projects from a victim's browser.
9. **Files affected:** `server/src/app.js`, `server/src/config/env.js`.
10. **Exact fix implemented:** Configured `cors` with an origin allowlist callback using `getAllowedOrigins()` (`process.env.CLIENT_URL` or `http://localhost:5173`), returning `403` for disallowed origins, plus a middleware guard blocking cross-origin `POST`/`PUT`/`PATCH`/`DELETE` requests from untrusted `Origin` headers.
11. **Why the fix resolves the problem:** Only the trusted frontend origin(s) receive `Access-Control-Allow-Origin`, and untrusted origins are rejected with `403`.
12. **Verification method:** Static review of `server/src/app.js` and `env.js`; integration assertions added in `server/tests/app.test.js`.
13. **Test results:** CORS & CSRF origin-guard tests written in `server/tests/app.test.js`, but execution **Blocked** (`powershell` missing from `%PATH%`).
14. **Final status:** `Partially Fixed` *(allowlist implemented; runtime HTTP verification pending)*.

---

### BUG-06: Inefficient Dashboard Data Refresh (`load()` Pattern & Race Conditions) — *Historical Completed Fix*
1. **Bug ID and title:** `BUG-06` — Inefficient Dashboard Data Refresh (`load()` Pattern & Race Conditions)
2. **Category:** Frontend
3. **Severity and priority:** Medium / P2
4. **Importance of fixing it:** Eliminating unnecessary `/projects` requests on every task action, guarding against out-of-order async responses, and memoizing task filtering improves responsiveness and prevents stale UI state.
5. **Original behavior:** Prior to this repair session, `Dashboard` called a single `load()` helper fetching `/dashboard`, `/tasks`, and `/projects` on mount and unawaited on every mutation, without request sequencing, unmount guards, `"done"` short-circuiting, or `useMemo`.
6. **Root cause:** Coarse-grained fetch helper reused for both initial metadata loading and incremental task mutations.
7. **Technical explanation:** Re-fetching `/projects` on task changes wastes bandwidth; unsequenced promises allow a slow earlier response to overwrite a newer response; unmemoized `.filter()` re-runs on unrelated keystrokes.
8. **User/business impact:** Extra API latency, UI flicker, and potential stale-data overwrites under rapid task actions.
9. **Files affected:** `client/src/App.jsx` (originally updated in Step 1 prior to this repair; preserved during current Step 7 refactoring).
10. **Exact fix implemented *(Historical)*:** Replaced `load()` with `refreshDashboard(includeProjects = false)` using `useCallback`, `mountedRef`, `refreshSeqRef` sequence gating, `completeTask` early return when `task.status === "done"`, functional `setProject((prev) => ...)` updater, and `useMemo` for `visibleTasks`. *(During Step 7, this exact pattern was preserved as `refreshDashboard(includeWorkspaceMeta = false)`.)*
11. **Why the fix resolves the problem:** Task mutations only re-fetch `/dashboard` and `/tasks`, stale responses with older `seq` numbers are discarded, and `visibleTasks` only recalculates when `tasks` or `search` changes.
12. **Verification method:** Static code review in `client/src/App.jsx` confirming `refreshSeqRef`, `mountedRef`, `useCallback`, `useMemo`, and early-return guard remain intact.
13. **Test results:** Runtime browser/build verification still **Blocked** (`powershell` missing from `%PATH%`, `node_modules` uninstalled).
14. **Final status:** `Fixed` *(historical completed code fix prior to this repair session; runtime verification pending)*.

---

### BUG-07: Missing Dashboard Initial Loading State and Duplicate-Submit Guards
1. **Bug ID and title:** `BUG-07` — Missing Dashboard Initial Loading State and Duplicate-Submit Guards
2. **Category:** Frontend
3. **Severity and priority:** Medium / P1
4. **Importance of fixing it:** Prevents misleading empty-workspace flashes during initial load and stops double-clicks from creating duplicate tasks/projects/comments or double-deleting items.
5. **Original behavior:** `Dashboard` had no initial `loading` flag (rendering `"—"` stats and `"No tasks found."` before API data arrived) and no disabled/pending states on `Add task`, `Complete`, or `Delete` buttons.
6. **Root cause:** Missing UI state booleans for initial data hydration and in-flight mutation locks.
7. **Technical explanation:** React renders immediately with empty initial arrays while `useEffect` requests are still pending. Without in-flight flags, repeated clicks trigger concurrent identical HTTP mutations.
8. **User/business impact:** Users misread loading state as empty data and accidentally submit duplicate records.
9. **Files affected:** `client/src/App.jsx`, `client/src/styles.css`.
10. **Exact fix implemented:** Added `loading` state (showing `"Loading workspace..."` until initial fetch resolves), plus `submittingTask`, `submittingProject`, `busyTaskId`, and `submittingCommentTaskId` flags with disabled buttons/inputs and early-return guards in event handlers.
11. **Why the fix resolves the problem:** Users see clear loading feedback on entry and cannot re-trigger an already running mutation.
12. **Verification method:** Static inspection of `Dashboard` state hooks and JSX `disabled` bindings in `client/src/App.jsx`.
13. **Test results:** Frontend build and browser interaction tests **Blocked** (`powershell` missing from `%PATH%`).
14. **Final status:** `Partially Fixed` *(code implemented; runtime UI verification pending)*.

---

### BUG-08: `Login.submit` Missing Error Reset and Response Payload Validation
1. **Bug ID and title:** `BUG-08` — `Login.submit` Missing Error Reset and Response Payload Validation
2. **Category:** Frontend
3. **Severity and priority:** Medium / P1
4. **Importance of fixing it:** Prevents stale error messages from persisting across retries and eliminates the `localStorage.setItem(..., undefined)` `"undefined"` string bug.
5. **Original behavior:** `Login.submit` did not clear `error` before submitting, did not disable the button while pending, and stored `data.token` into `localStorage` without checking if `data.user` existed.
6. **Root cause:** Optimistic response handling without defensive shape checks or submission state resets.
7. **Technical explanation:** `localStorage.setItem(k, undefined)` coerces `undefined` to `"undefined"`, which is truthy and sends `Authorization: Bearer undefined`. Failing to reset `error` leaves previous failure text visible during the next attempt.
8. **User/business impact:** Confusing login errors and broken authenticated UI state if unexpected payloads occur.
9. **Files affected:** `client/src/App.jsx`.
10. **Exact fix implemented:** Replaced `Login` with `AuthCard`, which clears `setError("")` on submit and mode switches, guards against concurrent submissions (`submitting`), removes `localStorage` writes (`BUG-04`), and checks `if (!data?.user?._id)` before calling `onLogin(data.user)`.
11. **Why the fix resolves the problem:** Stale errors disappear immediately upon resubmission, double-submits are blocked, and malformed responses fail gracefully with a clear error message.
12. **Verification method:** Static inspection of `AuthCard.submit` in `client/src/App.jsx`.
13. **Test results:** UI interaction test **Blocked** (`powershell` missing from `%PATH%`).
14. **Final status:** `Partially Fixed` *(code implemented; runtime UI verification pending)*.

---

### BUG-09: `restoreSession()` Missing Unmount Cancellation Guard (`<React.StrictMode>`)
1. **Bug ID and title:** `BUG-09` — `restoreSession()` Missing Unmount Cancellation Guard (`<React.StrictMode>`)
2. **Category:** Frontend
3. **Severity and priority:** Low / P2
4. **Importance of fixing it:** Keeps React 18 development `StrictMode` clean by aborting or ignoring async `/auth/me` responses if the component unmounts before completion.
5. **Original behavior:** `App`'s `useEffect` started `restoreSession()` without returning a cleanup function or checking cancellation before `setUser` / `setLoading`.
6. **Root cause:** Missing `useEffect` cleanup/cancellation pattern for async side effects.
7. **Technical explanation:** In React 18 `<React.StrictMode>`, effects mount, unmount, and remount in development; uncancelled promises from the first mount can resolve after unmount.
8. **User/business impact:** Redundant dev-mode auth probes and potential stale state updates during rapid navigation/unmount.
9. **Files affected:** `client/src/App.jsx`.
10. **Exact fix implemented:** Added `let cancelled = false;` and `const controller = new AbortController();`, passed `{ signal: controller.signal }` to `api.get("/auth/me")`, guarded `setUser` and `setLoading` with `if (!cancelled)`, and returned `() => { cancelled = true; controller.abort(); }`.
11. **Why the fix resolves the problem:** Unmounted effect instances abort the HTTP request and never call React state setters.
12. **Verification method:** Static inspection of `App` `useEffect` in `client/src/App.jsx`.
13. **Test results:** Dev-mode `StrictMode` verification **Blocked** (`powershell` missing from `%PATH%`).
14. **Final status:** `Partially Fixed` *(code implemented; runtime verification pending)*.

---

### BUG-10: Missing Documented Core Features (`README.md` vs. Frontend UI)
1. **Bug ID and title:** `BUG-10` — Missing Documented Core Features (`README.md` vs. Frontend UI)
2. **Category:** Frontend
3. **Severity and priority:** High / P1
4. **Importance of fixing it:** `README.md` promises registration, project creation, task assignment, and task comments, and `seed.js` seeds `Comment` and `Task.assignee` data, yet none of these workflows existed in the UI.
5. **Original behavior:** `client/src/App.jsx` only provided Sign In, task listing/search, basic task creation (title + project), task completion, task deletion, and a read-only project list.
6. **Root cause:** Incomplete frontend implementation paired with missing backend routes (`BUG-01`).
7. **Technical explanation:** Even with database models seeded for assignees and comments, users had no UI forms or API bindings to register, create projects, assign tasks to team members, or read/post comments.
8. **User/business impact:** Half of the application's documented functionality was unusable from the browser.
9. **Files affected:** `client/src/App.jsx`, `client/src/styles.css`, `server/src/routes/authRoutes.js`, `server/src/routes/projectRoutes.js`, `server/src/routes/taskRoutes.js`.
10. **Exact fix implemented:** Added Sign In / Create Account tabs in `AuthCard`, a Project creation form in `Dashboard`, assignee & priority selectors on task creation plus inline assignee updates on task rows, and an expandable task comments viewer & form (`GET/POST /api/tasks/:id/comments`).
11. **Why the fix resolves the problem:** Every documented feature in `README.md` now has a complete UI -> API -> MongoDB vertical slice.
12. **Verification method:** Cross-checked `README.md` lines 58–65 and `seed.js` schemas against `App.jsx` and backend routes.
13. **Test results:** End-to-end feature tests **Blocked** (`powershell` missing from `%PATH%`, MongoDB & Vite not runnable here).
14. **Final status:** `Partially Fixed` *(full UI & API workflows implemented; end-to-end runtime verification pending)*.

---

### BUG-11: Hardcoded API Base URL and Missing `401` Session-Expiry Interceptor *(Newly Discovered)*
1. **Bug ID and title:** `BUG-11` — Hardcoded API Base URL and Missing `401` Session-Expiry Interceptor
2. **Category:** Frontend
3. **Severity and priority:** Medium / P1
4. **Importance of fixing it:** Allows configuring the API endpoint per environment without editing source code and ensures expired sessions cleanly return users to login instead of failing silently.
5. **Original behavior:** `client/src/api.js` hardcoded `baseURL: "http://localhost:5000/api"`, omitted `withCredentials: true`, and had no response interceptor for `401 Unauthorized`.
6. **Root cause:** Minimal initial Axios setup without environment configuration or centralized auth error handling.
7. **Technical explanation:** If a user's JWT expires while the Dashboard is open, every API request returns `401` while React keeps `user` truthy until reload. Hardcoding `localhost:5000` blocks staging/custom port setups.
8. **User/business impact:** Stale authenticated UI after session expiry and inflexible deployment configuration.
9. **Files affected:** `client/src/api.js`, `client/src/App.jsx`, `client/.env.example`.
10. **Exact fix implemented:** Updated `baseURL` to `import.meta.env.VITE_API_URL || "http://localhost:5000/api"`, enabled `withCredentials: true`, and added a response interceptor triggering `setUnauthorizedHandler()` on `401` responses outside auth probe routes so `App` resets `user` to `null` and navigates to `/`.
11. **Why the fix resolves the problem:** Any mid-session token expiry immediately logs the client UI out cleanly, and `VITE_API_URL` configures API targets without code edits.
12. **Verification method:** Static inspection of `client/src/api.js`, `client/src/App.jsx`, and `client/.env.example`.
13. **Test results:** Runtime `401` expiry browser test **Blocked** (`powershell` missing from `%PATH%`).
14. **Final status:** `Partially Fixed` *(code implemented; runtime verification pending)*.

---

### BUG-12: Missing API 404 Handler and Malformed-JSON / Validation Error Status Handling *(Newly Discovered)*
1. **Bug ID and title:** `BUG-12` — Missing API 404 Handler and Malformed-JSON / Validation Error Status Handling
2. **Category:** Backend
3. **Severity and priority:** Medium / P2
4. **Importance of fixing it:** Ensures API clients receive accurate JSON `400`/`404`/`409` HTTP status codes instead of Express HTML 404 pages or misleading `500 Internal server error` responses.
5. **Original behavior:** Original `server/src/server.js` (lines 22–25) had no `/api` 404 JSON catch-all and mapped every error—including malformed JSON `SyntaxError`, Mongoose `ValidationError`, and `CastError`—to HTTP `500`.
6. **Root cause:** Single catch-all error handler returning `res.status(500)` unconditionally and no unmatched `/api` fallback route.
7. **Technical explanation:** `express.json()` throws a `SyntaxError` with `err.status = 400` on invalid JSON payloads; without checking `err.status` or Mongoose error names (`ValidationError`, `CastError`, code `11000`), clients receive `500` for client mistakes.
8. **User/business impact:** Poor API debuggability and inaccurate client error messaging.
9. **Files affected:** `server/src/app.js`.
10. **Exact fix implemented:** Added `app.use("/api", ...)` returning `404 { message: "API endpoint not found" }` and updated error middleware in `server/src/app.js` to return `400` for `SyntaxError`/`ValidationError`/`CastError`, `409` for Mongo duplicate key `11000`, and `4xx` for client `err.status` (such as CORS `403`).
11. **Why the fix resolves the problem:** Client input/routing errors are cleanly separated from unexpected `500` server failures and always return structured JSON.
12. **Verification method:** Static review of `server/src/app.js`; HTTP tests for malformed JSON (`400`) and unknown `/api` routes (`404`) written in `server/tests/app.test.js`.
13. **Test results:** Automated HTTP tests written in `server/tests/app.test.js`, execution **Blocked** (`powershell` missing from `%PATH%`).
14. **Final status:** `Partially Fixed` *(code implemented; runtime test execution pending)*.

---

### BUG-13: Missing Task Edit / Status & Priority Controls / Multi-Filter UI, Dedicated Middleware Split & Mongoose 8 Hook Cleanup *(Newly Discovered)*
1. **Bug ID and title:** `BUG-13` — Missing Task Edit / Status & Priority Controls / Multi-Filter UI, Dedicated Middleware Split & Mongoose 8 Hook Cleanup
2. **Category:** Frontend
3. **Severity and priority:** Medium / P1
4. **Importance of fixing it:** Full task management requires editing task titles/descriptions, changing status across `todo`/`in-progress`/`done`, updating task priority, and filtering by status, priority, and project—not just one-way completion and title search.
5. **Original behavior:** `Dashboard` had no inline task edit form, no status or priority selectors on existing tasks, no status/priority/project filter controls, and no project delete action. On the backend, `User.js` declared `next` on an `async` `pre("save")` hook, `isValidObjectId` accepted 12-char non-hex strings, and authorization/validation/error middleware lived inline inside routes/`app.js`.
6. **Root cause:** Initial feature pass covered task creation/completion/deletion and assignee changes, while backend middleware concerns were inline rather than modularized.
7. **Technical explanation:** Separating `authorizeMiddleware.js`, `validateMiddleware.js` (strict 24-hex ObjectId check), and `errorMiddleware.js` enforces single-responsibility architecture; removing `next` from `User.js`'s `async` pre-save hook matches Mongoose 8 conventions; adding `editTitle`/`editDescription`, status/priority selects, and `statusFilter`/`priorityFilter`/`projectFilter` completes the task lifecycle while preserving `BUG-06`.
8. **User/business impact:** Users could not edit task descriptions/titles, revert a completed task back to `in-progress`, or filter large task lists by status, priority, or project.
9. **Files affected:** `client/src/App.jsx`, `client/src/styles.css`, `server/src/models/User.js`, `server/src/app.js`, `server/src/routes/authRoutes.js`, `server/src/routes/projectRoutes.js`, `server/src/routes/taskRoutes.js`, `server/src/middleware/authorizeMiddleware.js`, `server/src/middleware/validateMiddleware.js`, `server/src/middleware/errorMiddleware.js`.
10. **Exact fix implemented:** Added inline task editing (`Edit`/`Save`/`Cancel`), task description field, status & priority `<select>` controls (keeping `completeTask` early-return), status/priority/project filters in `visibleTasks`, project task/member counts + owner/admin project deletion, dedicated backend authorization/validation/error middleware modules, `Referer` CSRF fallback, `GET /api/projects/:id`, and `GET /api/tasks` query filters.
11. **Why the fix resolves the problem:** Users can now perform full task CRUD, status/priority updates, and multi-criteria filtering in a responsive UI backed by modular, strict backend middleware.
12. **Verification method:** Static review of `App.jsx`, `styles.css`, `authorizeMiddleware.js`, `validateMiddleware.js`, `errorMiddleware.js`, and routes; unit tests added in `server/tests/app.test.js` for `isValidObjectId`, `requireRole`, `errorHandler`, and registration/login/Referer validation.
13. **Test results:** Unit and HTTP tests added in `server/tests/app.test.js`, execution **Blocked** (`powershell` missing from `%PATH%`).
14. **Final status:** `Partially Fixed` *(code and unit tests implemented; runtime verification pending)*.

---

## PART C — Implementation Timeline and Step Tracking

| Step | Phase | Work Performed | Bugs Addressed | Files Changed | Outcome |
|---|---|---|---|---|---|
| **1** | Pre-repair Historical Optimization | Replaced coarse Dashboard `load()` with `refreshDashboard(includeProjects)`, added `refreshSeqRef`, `mountedRef`, `completeTask` guard, and `useMemo`; halted auth changes pending direction. | `BUG-06` *(historical fix)*; flagged `BUG-01`, `BUG-04`, `BUG-05` | Modified: `client/src/App.jsx` | Code optimized & statically reviewed; `run_command` blocked (`powershell` missing). |
| **2** | Initial Codebase Audit | Audited Vite config, `App.jsx`, `api.js`, `server.js`, `seed.js`, and package manifests without modifying files. | `BUG-01`–`BUG-11` (audit) | None (read-only) | Identified `BUG-02`, `BUG-03`, `BUG-07`–`BUG-11` defects. |
| **3** | Repository & Git Recovery Check | Checked for `.git` metadata and alternate backend folders across workspace/parent directories. | `BUG-01` (investigation) | None (read-only) | Confirmed no `.git` history or hidden backend files exist; clean rebuild required. |
| **4** | Initial Bug Documentation | Created initial `docs/BUG_FIX_REPORT.md` detailing `BUG-01`–`BUG-11` and blockage status. | `BUG-01`–`BUG-11` | Created: `docs/BUG_FIX_REPORT.md` | Baseline audit report persisted. |
| **5** | Backend Models & Auth Middleware Rebuild | Implemented 4 Mongoose schemas matching `seed.js` and JWT cookie/Bearer middleware with built-in `parseCookies()`. | `BUG-01`, `BUG-04` | Created: `User.js`, `Project.js`, `Task.js`, `Comment.js`, `authMiddleware.js` | Rebuilt data layer without adding unrequested `cookie-parser` dependency. |
| **6** | Backend Routes & Security Hardening | Built all 4 Express routers with membership/role authorization; split `app.js` from `server.js`; added strict CORS allowlist, CSRF Origin check, `validateEnv()`, `404`/error mapping (`BUG-12`), `seed.js` cleanup, and `.env`. | `BUG-01`, `BUG-03`, `BUG-04`, `BUG-05`, `BUG-12` | Created: `authRoutes.js`, `projectRoutes.js`, `taskRoutes.js`, `dashboardRoutes.js`, `config/env.js`, `app.js`, `server/.env`<br>Modified: `server/src/server.js`, `server/src/seed.js` | Complete backend API & security configuration ready; runtime startup blocked by missing `powershell`/`node_modules`. |
| **7** | Frontend Build, Security & Feature Repair | Fixed `vite.config.js` (`react()`); migrated `api.js` to `VITE_API_URL`, `withCredentials: true`, & `401` handler; updated `App.jsx` & `styles.css` with `AuthCard` (register + login + validation), loading/duplicate-submit guards, `StrictMode` cleanup, project creation, task assignment, and comments while preserving `BUG-06`. | `BUG-02`, `BUG-04`, `BUG-07`, `BUG-08`, `BUG-09`, `BUG-10`, `BUG-11` | Created: `client/.env.example`<br>Modified: `client/vite.config.js`, `client/src/api.js`, `client/src/App.jsx`, `client/src/styles.css` | All frontend bugs and documented features implemented cleanly. |
| **8** | Automated Backend Test Suite Creation | Authored unit + HTTP integration tests using `node:test`, `node:assert/strict`, and native `fetch` against `createApp()`. | `BUG-03`, `BUG-04`, `BUG-05`, `BUG-12` (verification coverage) | Created: `server/tests/app.test.js` | Tests written and statically reviewed; `node --test` execution blocked (`powershell` missing). |
| **9** | Comprehensive Audit Report Update | Upgraded `docs/BUG_FIX_REPORT.md` to full Parts A–G professional format with Mermaid analytics, risk assessment, and verified counts. | `BUG-01`–`BUG-12` | Modified: `docs/BUG_FIX_REPORT.md` | Report aligned strictly with verified file state and honest runtime status. |
| **10** | Root README Summary Update | Added concise `## Bug Fixes & Project Quality` section to `README.md` matching verified report figures and linking to `docs/BUG_FIX_REPORT.md`. | All | Modified: `README.md` | Deliverable documentation completed while preserving all original README content. |
| **11** | Backend Middleware Modularization & Hook Hardening | Extracted `authorizeMiddleware.js`, `validateMiddleware.js` (strict 24-hex ObjectId), and `errorMiddleware.js`; fixed `User.js` Mongoose 8 async `pre("save")`; added `Referer` CSRF fallback, `GET /api/projects/:id`, `GET /api/tasks` query filters, and `/api/auth/users` email minimization. | `BUG-01`, `BUG-05`, `BUG-12`, `BUG-13` | Created: `authorizeMiddleware.js`, `validateMiddleware.js`, `errorMiddleware.js`<br>Modified: `User.js`, `app.js`, `authRoutes.js`, `projectRoutes.js`, `taskRoutes.js` | Cleaner architecture and stricter input/CSRF validation. |
| **12** | Task Edit, Status/Priority, Multi-Filter & Expanded Tests | Added inline task edit, description field, status/priority dropdowns, status/priority/project filters, project details/delete UI, and expanded `server/tests/app.test.js` unit & HTTP validation tests. | `BUG-10`, `BUG-13` | Modified: `client/src/App.jsx`, `client/src/styles.css`, `server/tests/app.test.js` | Full task/project UI parity achieved while preserving `BUG-06`. |
| **13** | Final Documentation & Count Reconciliation | Reconciled `docs/BUG_FIX_REPORT.md` and `README.md` to reflect all 13 bugs, 13 steps, 18 created files, 7 modified files, and actual blocked runtime status. | All | Modified: `docs/BUG_FIX_REPORT.md`, `README.md` | Initial documentation synchronized with repaired codebase. |
| **14** | Prompt History Archive & README Integration | Created `docs/PROMPT_HISTORY.md` (`PROMPT-001`–`PROMPT-009`) with verbatim prompts, metadata, phase organization, and traceability; added `## Development Prompt History` to `README.md` and updated deliverable counts. | All | Created: `docs/PROMPT_HISTORY.md`<br>Modified: `README.md`, `docs/BUG_FIX_REPORT.md` | Permanent prompt history archive and README link added. |
| **15** | Short-Path Verification, Build, Tests & Live Auth Check | Resolved Windows `MAX_PATH` install error via `C:\dev\taskflow`; observed `npm test` (**9/9 passed**), `npm run seed` passed, `nodemon` started on `5001`, `vite build` passed (**1.04s**), improved network error diagnostics in `App.jsx`, and verified live registration + Dashboard load at `http://localhost:5173`. | `BUG-02`–`BUG-06`, `BUG-08`, `BUG-12` (verified) | Modified: `client/src/App.jsx`, `docs/BUG_FIX_REPORT.md`, `README.md`, `docs/PROMPT_HISTORY.md` | 7 bugs verified **Fixed**; 6 remain **Partially Fixed** pending write E2E checks. |

**Key Architectural Decisions & Encountered Errors:**
- **Shell Blocker (`powershell` missing in `%PATH%`):** Both sandboxed and unsandboxed `run_command` calls failed immediately at process launch (`exec: "...\\powershell": executable file not found in %PATH%`). Workaround: performed all file inspections/edits directly via `read_file`/`write_file` and recorded all runtime/build checks honestly as Blocked/Not Executed.
- **Zero-Dependency Cookie Parsing:** Because `server/package.json` did not include `cookie-parser`, we implemented `parseCookies()` directly in `authMiddleware.js` using standard header parsing so `npm install` works cleanly with the existing `package.json`.
- **Decoupled `app.js` and `server.js`:** Separating `createApp()` into `server/src/app.js` lets `server/tests/app.test.js` spin up ephemeral HTTP servers cleanly without forcing a live MongoDB connection at import time.

---

## PART D — Visual Analytics and Graphs

All charts below represent **all 13 documented bugs** (`10` original issues `BUG-01`–`BUG-10` + `3` newly discovered issues `BUG-11`–`BUG-13`), unless noted otherwise.

### 1. Bug Severity Distribution (All 13 Documented Bugs)

```mermaid
pie showData
    title Bug Severity Distribution (All 13 Issues)
    "Critical" : 3
    "High" : 3
    "Medium" : 6
    "Low" : 1
```

| Severity | Count | Bug IDs |
|---|---|---|
| Critical | 3 | `BUG-01`, `BUG-02`, `BUG-04` |
| High | 3 | `BUG-03`, `BUG-05`, `BUG-10` |
| Medium | 6 | `BUG-06`, `BUG-07`, `BUG-08`, `BUG-11`, `BUG-12`, `BUG-13` |
| Low | 1 | `BUG-09` |
| **Total** | **13** | *(Original 10: Critical 3, High 3, Medium 3, Low 1)* |

---

### 2. Bug Status Distribution (All 13 Documented Bugs)

```mermaid
xychart-beta
    title "Bug Status Distribution (All 13 Issues)"
    x-axis ["Fixed", "Partially Fixed", "Not Fixed", "Blocked"]
    y-axis "Bug Count" 0 --> 13
    bar [7, 6, 0, 0]
```

| Status | Count | Bug IDs | Explanation |
|---|---|---|---|
| Fixed | 7 | `BUG-02`, `BUG-03`, `BUG-04`, `BUG-05`, `BUG-06`, `BUG-08`, `BUG-12` | Verified via passing `vite build`, `npm test` (9/9), `npm run seed`, backend startup, and live registration/Dashboard auth flow |
| Partially Fixed | 6 | `BUG-01`, `BUG-07`, `BUG-09`, `BUG-10`, `BUG-11`, `BUG-13` | Source code implemented and unit/build-verified; live authenticated write E2E flows (project create, task edit/assign/delete, comments, reload/401) not yet executed |
| Not Fixed | 0 | — | All identified code defects have implemented fixes on disk |
| Blocked | 0 | — | No bug remains without an implemented code fix |
| **Total** | **13** | | |

---

### 3. Bug Category Distribution (All 13 Documented Bugs)

```mermaid
xychart-beta
    title "Bug Category Distribution (All 13 Issues)"
    x-axis ["Build and Startup", "Security", "Frontend", "Backend", "Configuration", "Other"]
    y-axis "Bug Count" 0 --> 8
    bar [1, 2, 7, 2, 1, 0]
```

| Category | Count | Bug IDs |
|---|---|---|
| Build and Startup | 1 | `BUG-02` |
| Security | 2 | `BUG-04`, `BUG-05` |
| Frontend | 7 | `BUG-06`, `BUG-07`, `BUG-08`, `BUG-09`, `BUG-10`, `BUG-11`, `BUG-13` |
| Backend | 2 | `BUG-01`, `BUG-12` |
| Configuration | 1 | `BUG-03` |
| Other | 0 | — |
| **Total** | **13** | *(Original 10: Build/Startup 1, Security 2, Frontend 5, Backend 1, Configuration 1, Other 0)* |

---

### 4. Remediation Workflow

```mermaid
flowchart LR
    S1["Step 1: Pre-Repair<br/>BUG-06 Historical Fix"] --> S2["Steps 2-4: Audit &<br/>Baseline Report"]
    S2 --> S5["Steps 5-6: Backend Rebuild<br/>BUG-01, BUG-03, BUG-04,<br/>BUG-05, BUG-12"]
    S5 --> S7["Step 7: Frontend & Vite Fix<br/>BUG-02, BUG-04, BUG-07,<br/>BUG-08, BUG-09, BUG-10, BUG-11"]
    S7 --> S8["Steps 8-10: Initial Tests<br/>& Docs Baseline"]
    S8 --> S11["Steps 11-12: Middleware Split,<br/>Task Edit/Filters & Extra Tests<br/>BUG-13"]
    S11 --> S13["Step 13: Final Report<br/>& README Sync"]
    S11 -. "Blocked: powershell<br/>not in PATH" .-> RT["Pending Runtime:<br/>npm install, seed,<br/>vite build, node --test"]
```

---

### 5. Priority Distribution (All 13 Documented Bugs)

```mermaid
xychart-beta
    title "Priority Distribution (All 13 Issues)"
    x-axis ["P0", "P1", "P2", "P3"]
    y-axis "Bug Count" 0 --> 6
    bar [5, 5, 3, 0]
```

| Priority | Count | Bug IDs |
|---|---|---|
| P0 | 5 | `BUG-01`, `BUG-02`, `BUG-03`, `BUG-04`, `BUG-05` |
| P1 | 5 | `BUG-07`, `BUG-08`, `BUG-10`, `BUG-11`, `BUG-13` |
| P2 | 3 | `BUG-06`, `BUG-09`, `BUG-12` |
| P3 | 0 | — |
| **Total** | **13** | *(Original 10: P0 5, P1 3, P2 2, P3 0)* |

---

## PART E — Risk and Importance Assessment

1. **Biggest Threats to Application Security:**
   - **`BUG-04` (`localStorage` JWT storage)** and **`BUG-05` (`cors({ origin: true, credentials: true })`)** were the most severe security threats. Storing JWTs in `localStorage` makes full account takeover trivial via any XSS vector, while `origin: true` + `credentials: true` allows any third-party site to read authenticated responses once cookies are introduced. Additionally, reconstructing `BUG-01` without role/membership checks would have created Broken Access Control (IDOR) vulnerabilities across projects, tasks, and comments.
2. **Bugs Preventing Application Startup:**
   - **`BUG-01`** prevented the Node/Express backend and `seed.js` from starting (`ERR_MODULE_NOT_FOUND`).
   - **`BUG-02`** prevented Vite from compiling the React frontend (`plugins: [react]`).
   - **`BUG-03`** caused missing-config failures (`MONGO_URI`/`JWT_SECRET` undefined and missing `.env`/`node_modules`).
3. **Bugs Affecting Normal Users Most:**
   - **`BUG-10`** left users unable to register, create projects, assign tasks, or comment.
   - **`BUG-07`**, **`BUG-08`**, and **`BUG-11`** caused confusing empty-dashboard flashes during initial loading, accidental duplicate submissions, stale login errors, `"undefined"` token coercion, and stuck UI sessions when a token expired.
4. **Bugs Risking Data Loss or Unauthorized Access:**
   - **`BUG-04`** and **`BUG-05`** risked credential theft and cross-origin data exposure.
   - **`BUG-01`** (if rebuilt naively without ownership/membership authorization on `DELETE /api/tasks/:id`, `DELETE /api/projects/:id`, and task/comment routes) would allow any authenticated member to delete or read another user's private projects and tasks.
   - **`BUG-07`** risked duplicate task/project creation from unguarded double-clicks.
5. **Prerequisite Fixes:**
   - **`BUG-03` (env validation + `.env`)** and **`BUG-01` (models/middleware/routes)** were strict prerequisites for **`BUG-04` (`HttpOnly` cookie auth)**, **`BUG-05` (CORS hardening)**, and **`BUG-10` (registration, project creation, assignment, comments)**, because client-side auth and CRUD workflows depend on working backend endpoints.
   - **`BUG-02` (`vite.config.js`)** is a prerequisite for testing any frontend fix (`BUG-04`, `BUG-06`–`BUG-11`).
6. **Consequences if Important Bugs Remained Unresolved:**
   - Leaving `BUG-01`/`BUG-02`/`BUG-03` unresolved means the application cannot boot or build at all.
   - Leaving `BUG-04`/`BUG-05` unresolved means deployed or shared training instances remain exposed to XSS token theft and cross-origin credentialed attacks.
   - Leaving `BUG-07`/`BUG-08`/`BUG-10`/`BUG-11` unresolved leaves half the documented features missing and produces brittle UX around loading, errors, and expired sessions.
7. **Reasoning Behind Recommended Fix Order:**
   1. **Infrastructure & Startup (`BUG-01`, `BUG-02`, `BUG-03`)** first so backend and frontend modules exist and fail fast on invalid config.
   2. **Security Foundation (`BUG-04`, `BUG-05`, `BUG-12`)** second so auth cookies, strict CORS, CSRF origin checks, and authorization rules are baked into the API before UI integration.
   3. **Frontend Reliability & Feature Parity (`BUG-07`–`BUG-11`, preserving `BUG-06`)** third so the UI uses the secured cookie API cleanly with loading/duplicate-submit/error/cancellation guards and complete CRUD + comment workflows.
   4. **Automated Testing & End-to-End Verification** last once `npm install` and MongoDB are run in an environment with shell access.

---

## PART F — Testing and Verification Summary

> [!NOTE]
> **Verified Test Execution Accounting:** Executed locally by the user under `C:\dev\taskflow` (short path avoiding Windows `MAX_PATH`): `server` `npm test` (**9/9 passed**, `736.12ms`), `npm run seed` (**passed**), `nodemon src/server.js` (**TaskFlow API listening on 5001**), `client` `npm run build` (**94 modules transformed, 1.04s**), and live browser registration + Dashboard load at `http://localhost:5173`. Remaining interactive write E2E flows are honestly marked **Not Executed**.

| Test ID | Feature Tested | Test Type | Expected Result | Actual Result | Status |
|---|---|---|---|---|---|
| `TST-01` | Backend startup (`nodemon src/server.js`) | Startup / Runtime | Server validates env, connects to MongoDB, listens on configured port, serves `/api/health` | Connected to MongoDB, printed `TaskFlow API listening on 5001`, and `Invoke-RestMethod` returned `@{status=ok}` | Passed |
| `TST-02` | Frontend build (`npm run build`) | Build | `vite build` compiles React JSX via `react()` and outputs `client/dist/` without errors | Transformed 94 modules (`dist/index.html`, CSS `5.27 kB`, JS `241.46 kB`) in `1.04s` | Passed |
| `TST-03` | Environment validation (`validateEnv`) | Unit (`node --test`) | Missing `MONGO_URI`/`JWT_SECRET` fails check; placeholder secret emits warning | Passed in `node --test` (`1.23ms`) | Passed |
| `TST-04` | Database connection & seeding (`npm run seed`) | Integration / DB | Connects to `MONGO_URI`, resets collections, creates 3 users, 2 projects, 4 tasks, 2 comments, disconnects cleanly | Printed `Seed complete. Training users and sample data created.` and exited cleanly | Passed |
| `TST-05` | Registration and login (`POST /api/auth/register`, `/login`) | API + E2E | Valid register creates `member` user (`201`) and sets cookie; `400` on invalid input; valid login returns `{ user }` | Registration validation (`400`) passed in `node --test`; live browser registration succeeded and loaded Dashboard (login E2E not yet reported) | Partially Passed |
| `TST-06` | Cookie authentication (`HttpOnly`, `SameSite=Lax`, no `localStorage`) | Security / API | Login/register sets `HttpOnly; SameSite=Lax` cookie; JWT absent from JSON body & `localStorage` | `parseCookies`, `extractTokenFromRequest`, and `/logout` cookie clear passed in `node --test`; live browser registration authenticated subsequent `/dashboard`, `/tasks`, `/projects` calls | Passed |
| `TST-07` | Session restoration (`GET /api/auth/me` + `StrictMode`) | E2E / Frontend | Reloading page restores `user` from cookie; unmounted `StrictMode` pass aborts cleanly | Static review verified; explicit browser reload check not reported | Not Executed |
| `TST-08` | Logout (`POST /api/auth/logout`) | API + E2E | Clears `taskflow_token` cookie, resets `user` state, redirects to `/` | HTTP `POST /api/auth/logout` cookie-clearing assertion passed in `node --test`; browser Sign out click not reported | Partially Passed |
| `TST-09` | Expired JWT handling | Unit + API + E2E | Expired JWT returns `401`, clears cookie, and Axios `401` interceptor logs UI out to `/` | Expired-JWT `401` + `Set-Cookie` clear passed in `node --test`; browser interceptor check not reported | Partially Passed |
| `TST-10` | Project creation (`POST /api/projects`) | API + E2E | Authenticated user creates project (`201`), becomes owner & member, project appears in UI & task selector | Code implemented & built; live project creation click not reported | Not Executed |
| `TST-11` | Task creation and CRUD (`GET/POST/PUT/DELETE /api/tasks`) | API + E2E | Create/update/complete/delete tasks persist in MongoDB and refresh stats/list via `refreshDashboard(false)` | `GET /api/tasks` & `/dashboard` loaded live (`0` tasks for new user); write CRUD clicks not reported | Not Executed |
| `TST-12` | Task assignment | API + E2E | Tasks can be created with or reassigned to valid users and reflect `assignee.name` in UI | Code implemented & built; live assignment test not reported | Not Executed |
| `TST-13` | Task comments (`GET/POST /api/tasks/:id/comments`) | API + E2E | Expanding task comments loads chronological list; posting adds comment with author attribution | Code implemented & built; live comment test not reported | Not Executed |
| `TST-14` | Dashboard calculations (`computeDashboardStats`) | Unit + API | Accurately calculates `total`, `completed`, `inProgress`, `todo`, and `completionRate` | Unit test passed in `node --test` (`0.17ms`) and `/api/dashboard` returned `0` stats live | Passed |
| `TST-15` | Authorization & unauthorized access (`401` / `403`) | Unit + API | Unauthenticated calls return `401`; non-members/non-owners receive `403`; untrusted CORS/Referer origins return `403` | All `canAccessProject`, `canAccessTask`, `requireRole`, `401`, CORS `403`, and `Referer` `403` tests passed in `node --test` (plus live CORS block confirmed on `10.71.4.24:5173`) | Passed |
| `TST-16` | Duplicate submission prevention | Frontend E2E | Disabled buttons & `submitting*`/`busyTaskId` guards prevent double `POST`/`PUT`/`DELETE` requests on rapid clicks | Static review verified & `vite build` passed; browser double-click test not executed | Not Executed |

**Recommended Verification Commands (to run locally in a normal terminal):**
```bash
# 1. Backend install, seed, and test
cd server
npm install
npm run test
npm run seed
npm run dev

# 2. Frontend install and build
cd ../client
npm install
npm run build
npm run dev
```

---

## PART G — Final Project Health Assessment

- **Total original bugs:** 10 (`BUG-01`–`BUG-10`)
- **Total additional bugs discovered:** 3 (`BUG-11`, `BUG-12`, `BUG-13`)
- **Total fixed:** 7 (`BUG-02`, `BUG-03`, `BUG-04`, `BUG-05`, `BUG-06`, `BUG-08`, `BUG-12`)
- **Total partially fixed:** 6 (`BUG-01`, `BUG-07`, `BUG-09`, `BUG-10`, `BUG-11`, `BUG-13` — code and build/unit checks verified; interactive write E2E checks pending)
- **Total unresolved (`Not Fixed`):** 0
- **Total blocked (status column):** 0
- **Total implementation steps:** 15 (Steps 1–4 initial audit + Steps 5–10 baseline remediation + Steps 11–13 middleware split & UI parity + Step 14 `PROMPT_HISTORY.md` + Step 15 short-path build/tests/live verification)
- **Total files created:** 19 (`server/src/models/{User,Project,Task,Comment}.js`, `server/src/middleware/{authMiddleware,authorizeMiddleware,validateMiddleware,errorMiddleware}.js`, `server/src/routes/{authRoutes,projectRoutes,taskRoutes,dashboardRoutes}.js`, `server/src/config/env.js`, `server/src/app.js`, `server/.env`, `client/.env.example`, `server/tests/app.test.js`, `docs/BUG_FIX_REPORT.md`, `docs/PROMPT_HISTORY.md`)
- **Total files modified:** 7 (`server/src/server.js`, `server/src/seed.js`, `client/vite.config.js`, `client/src/api.js`, `client/src/App.jsx`, `client/src/styles.css`, `README.md`)
- **Total files deleted:** 0
- **Build status:** Passed (`vite build` transformed 94 modules and emitted `client/dist/` in `1.04s`)
- **Test status:** Backend `node --test` **9/9 Passed** (`736.12ms`), `npm run seed` **Passed**, backend startup + MongoDB connection **Passed**, live registration & Dashboard load **Passed**; interactive write E2E flows not yet executed.
- **Remaining risks:**
  1. Interactive write E2E flows (project creation, task edit/assign/delete, comments, session reload, and `401` mid-session expiry) await manual/E2E verification in the browser.
  2. `server/.env` contains a local-development `JWT_SECRET` (`taskflow-local-dev-secret-change-me`) suitable only for local training—must be replaced with a cryptographically random secret for any shared environment.
  3. Cross-origin cookie transport in browsers (`SameSite=Lax`, `withCredentials: true`) requires matching hostnames (`localhost` for both Vite and Express; opening Vite's LAN `Network:` IP triggers CORS blocking).
  4. On Windows, installing `client` dependencies inside deeply nested paths (>260 chars) hits `MAX_PATH` (`esbuild.exe ENOENT`); use a short directory path such as `C:\dev\taskflow`.

**Overall Project Health Assessment (Evidence-Based):**
TaskFlow has been repaired from an **unbootable, incomplete, and security-vulnerable training skeleton** into a **working, security-hardened MERN application** whose backend unit/HTTP suite (**9/9**), MongoDB seed script, Express server startup, Vite production build (**1.04s**), and live browser registration/cookie-auth/Dashboard flow have all been executed and verified passing. Completing a quick browser pass over project creation, task CRUD/editing, and comments finishes full end-to-end verification.
