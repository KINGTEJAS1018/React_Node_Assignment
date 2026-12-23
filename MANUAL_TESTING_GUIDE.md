# ApproveIt — End-to-End Manual Testing & Edge-Case Verification Guide

This guide provides step-by-step manual test cases, boundary/edge cases, expected results, and troubleshooting notes ("What Went Wrong") for every feature across Milestones 1–5.

> **Environment Note:** Before running manual tests, ensure MongoDB is running (e.g., Docker `mongo:8` or local `mongod`), `server/.env` and `client/.env` are configured, and the demo data is seeded.

---

## 0. Setup & Pre-Flight Checklist

1. **Create `.env` files** (if not already present):
   - `server/.env` (copy from `server/.env.example`):
     ```env
     PORT=5000
     NODE_ENV=development
     MONGO_URI=mongodb://localhost:27017/approveit
     JWT_SECRET=change_this_to_a_secure_secret
     JWT_EXPIRES_IN=1d
     CLIENT_URL=http://localhost:5173
     ```
   - `client/.env` (copy from `client/.env.example`):
     ```env
     VITE_API_BASE_URL=http://localhost:5000/api/v1
     ```
2. **Populate the Database (Seed Script) & Start Apps:**
   ```bash
   # Step 1: Ensure MongoDB is running (e.g. Docker: docker run -d -p 27017:27017 --name approveit-mongo mongo:8)
   # Step 2: Run the seed script from server/ (idempotent — safe to re-run anytime)
   cd server
   npm install
   npm run seed
   npm run dev

   # Terminal 2 (Frontend)
   cd client
   npm install
   npm run dev
   ```
   When `npm run seed` succeeds, it prints:
   `Seeded 17 accounts (1 Admin, 3 HRs, 3 Managers, 10 Employees; password: Test@1234) and 3 default workflows.`

3. **Seeded Accounts (Password for all: `Test@1234`):**
   - **1 Admin:** `admin@approveit.test`
   - **3 HRs:** `hr@approveit.test`, `hr2@approveit.test`, `hr3@approveit.test` (20 days balance)
   - **3 Managers:**
     - `manager1@approveit.test` (reports to `hr@approveit.test`, 20 days balance)
     - `manager2@approveit.test` (reports to `hr2@approveit.test`, 20 days balance)
     - `manager3@approveit.test` (reports to `hr3@approveit.test`, 20 days balance)
   - **10 Employees (20 days balance each):**
     - Reporting to `manager1`: `employee1@approveit.test` .. `employee4@approveit.test`
     - Reporting to `manager2`: `employee5@approveit.test` .. `employee7@approveit.test`
     - Reporting to `manager3`: `employee8@approveit.test` .. `employee10@approveit.test`

---

## 1. Milestone 1 — Health, Authentication, Session & RBAC

### TC-01: Health Check (`UP` / `DOWN`)
- **Steps:**
  1. Open `http://localhost:5173/health`.
  2. Stop MongoDB briefly and refresh `/health`, then restart MongoDB.
- **Expected:** When MongoDB is running, Server and Database badges show **UP** (`200`). When MongoDB is stopped, Database badge shows **DOWN** (`503`).
- **If it fails (What Went Wrong):**
  - *Server badge DOWN / Network Error:* Backend is not running on port `5000` or `VITE_API_BASE_URL` in `client/.env` does not point to `http://localhost:5000/api/v1`.
  - *CORS error in browser console:* `CLIENT_URL` in `server/.env` does not match `http://localhost:5173`.

### TC-02: Registration & Form Validation Edge Cases
- **Steps:**
  1. Go to `/register`. Observe **Create Account** button is disabled.
  2. Blur **Full Name** while empty → check inline error.
  3. Enter an already-registered email (`employee1@approveit.test`) and blur → observe `"Checking email availability..."` indicator followed by `"Email is already registered"`.
  4. Enter password `123` and blur → `"Password must be at least 6 characters"`.
  5. Enter valid password `Test@1234`, enter mismatched **Confirm Password** `Test@9999`, and blur → `"Passwords do not match"`.
  6. Toggle show/hide password icons on both password fields.
  7. Register a fresh user (e.g., `newuser@approveit.test`).
  8. *API Edge Case:* Send `POST /api/v1/auth/register` via Swagger/Postman with `"role": "Admin"` in the body.
- **Expected:** Submit stays disabled until all fields are valid and email is available. Registered user is created with `role: "Employee"` and `managerId: null` (injected role/manager is ignored).
- **If it fails (What Went Wrong):**
  - *Async email check never resolves:* Backend `/api/v1/auth/check-email` is unreachable or MongoDB is down.
  - *User created as Admin:* `auth.service.js` `register()` must hardcode `role: 'Employee'` and `managerId: null`.

### TC-03: Login Edge Cases (`401` / `403`)
- **Steps:**
  1. Go to `/login`. Try empty/invalid email blur → inline error; button disabled.
  2. Submit valid email with wrong password → `401 INVALID_CREDENTIALS` toast.
  3. Log in with `employee1@approveit.test` / `Test@1234` → redirects to `/` Dashboard.
- **If it fails (What Went Wrong):**
  - *Valid seeded user gets `401`:* `npm run seed` was not run against the current `MONGO_URI`, or database was wiped.

### TC-04: Page Refresh Behavior (In-Memory Token)
- **Steps:**
  1. While logged in on `/`, press **F5** (Browser Refresh).
- **Expected:** Because `tokenHelper.ts` stores the JWT in memory (`let authToken: string | null = null`), refreshing clears the in-memory session and `ProtectedRoute` redirects immediately to `/login`.
- **If it fails (What Went Wrong):**
  - *User stays logged in after F5:* `tokenHelper.ts` was reverted to `sessionStorage` or `localStorage`, or stale cached bundle is served by Vite.

### TC-05: Logout (`204 No Content`)
- **Steps:**
  1. Log in, then click **Logout** in the top bar.
- **Expected:** `POST /api/v1/auth/logout` returns `204`, token is cleared, RTK Query cache resets, and user is redirected to `/login`.

### TC-06: Protected Routes & RBAC Guards (`403`)
- **Steps:**
  1. Log in as `employee1@approveit.test` and manually navigate to `/workflows`, `/users`, `/inbox`, `/audit`, `/delegations`.
  2. Log in as `admin@approveit.test` and verify NavBar shows only `Dashboard`, `Workflows`, `Users`, `Audit`, `Admin`, `Health` (no `Inbox` or `My Requests`). Navigate manually to `/inbox`.
  3. In Swagger UI (`/api-docs`), authorize with an Employee JWT and call `GET /api/v1/users`.
- **Expected:** UI redirects to `/unauthorized` (`403 — Unauthorized`). API returns `403 FORBIDDEN`.
- **If it fails (What Went Wrong):**
  - *Blank screen instead of `/unauthorized`:* `RoleRoute` or `ProtectedRoute` wrapper missing on that `<Route>` in `App.tsx`.

---

## 2. Milestone 2 — Workflows, Users, Reporting Lines & Manager Requests

### TC-07: Admin Workflow Configuration
- **Steps:**
  1. Log in as `admin@approveit.test` → **Workflows**.
  2. Select **Leave**, set timeout to `0` or `-5` → verify inline error `"Escalation timeout must be at least 1 minute."` and **Save Workflow** button is disabled.
  3. Add a step, set Approver to `Role` (`HR`), Condition `days > 3`, Timeout `1` minute (for escalation demo), reorder with **Up/Down**, and save.
- **Expected:** `PUT /api/v1/workflows/Leave` returns `200`, toast `"Leave workflow saved"`, and card summary updates.
- **If it fails (What Went Wrong):**
  - *`400 VALIDATION_ERROR`:* Ensure every `Role` step has `approverRole` selected and every condition has operator + non-negative value.

### TC-08: Users, Roles & Circular Reporting Line Prevention
- **Steps:**
  1. As Admin, open **Users** → click **Edit** on `employee1@approveit.test`.
  2. *Edge Case (Loop):* Try setting `manager1`'s reporting manager to `employee1` (who already reports to `manager1`).
  3. *Edge Case (Negative balance):* Try `PUT /api/v1/users/:id` with `leaveBalance: -5` via Swagger.
- **Expected:** Circular loop returns `400 INVALID_REPORTING_LINE` (`"Reporting line cannot form a circular loop"`). Negative balance returns `400 VALIDATION_ERROR`.
- **If it fails (What Went Wrong):**
  - *Loop saved without error:* `validateReportingLine()` in `user.service.js` was bypassed.

### TC-09: No Reporting Manager Block & Manager Change Request
- **Steps:**
  1. Log in as the newly registered user from TC-02 (`newuser@approveit.test`, who has `managerId: null`) → **My Requests**.
  2. Verify the request form is replaced by `"You do not have a reporting manager assigned yet..."` with a **Request Reporting Manager** button.
  3. Submit a manager request for `Priya Nair` (`manager1@approveit.test`).
  4. Verify the form now says `"You already have a pending manager-change request awaiting Admin approval."` (duplicate `409 PENDING_MANAGER_REQUEST_EXISTS` prevented).
  5. Log in as `admin@approveit.test` → **Users** → **Pending Manager Change Requests**.
  6. Click **Reject** without entering a comment → toast `"Comment is required to reject"`.
  7. Click **Approve** → verify `newuser` now has `Priya Nair` as reporting manager, and both `newuser` and `manager1` receive a notification in their bell.

---

## 3. Milestone 3 — Request Lifecycle, Delegation, Escalation & Concurrency

### TC-10: Raising Requests & Validation Edge Cases
- **Steps:**
  1. Log in as `employee1@approveit.test` → **My Requests**.
  2. Switch between **Leave**, **Work From Home**, and **Expense Claim** → verify fields adapt dynamically.
  3. *Edge Case (End < Start):* Set Start Date `2026-12-28`, End Date `2026-12-25` → blur → `"End date cannot be before start date"`, Submit disabled.
  4. *Edge Case (Expense <= 0):* Switch to Expense Claim, enter `0` or `-10` → `"Amount must be greater than 0"`, Submit disabled.
  5. Raise a valid Leave for `2026-12-25` to `2026-12-26` (2 days).
  6. *Edge Case (Overlap):* Raise another Leave or WFH for `2026-12-26` to `2026-12-27`.
  7. *Edge Case (Insufficient Balance):* Raise a Leave for 25 days (exceeds 20 available).
- **Expected:** Step 6 returns `409 OVERLAPPING_DATES`; Step 7 returns `400 INSUFFICIENT_LEAVE_BALANCE`.
- **If it fails (What Went Wrong):**
  - *Overlap allowed:* Check `status: { $in: ['Pending', 'Approved'] }` overlap query in `request.service.js`.

### TC-11: Multi-Step Approval & Atomic Balance Deduction
- **Steps:**
  1. Ensure Leave workflow has Step 1 `ReportingManager` and Step 2 `Role: HR` when `days > 3`.
  2. As `employee1@approveit.test`, raise a **5-day Leave** (`2026-12-28` to `2027-01-01`).
  3. Check Leave Balance card: `total: 20`, `pending: 5`, `available: 15`.
  4. Log in as `manager1@approveit.test` → **Inbox** → **Review** → **Approve**.
  5. Verify status stays `Pending` (now at Step 2 `HR`), and `employee1` balance is still `total: 20, pending: 5`.
  6. Log in as `hr@approveit.test` → **Inbox** → **Review** → **Approve**.
  7. Verify status becomes `Approved` and `employee1` balance is now `total: 15, pending: 0, available: 15`.

### TC-12: Reject, Send Back, Edit & Resubmit, Withdraw
- **Steps:**
  1. As `employee1@approveit.test`, raise an Expense Claim (`₹5400`, Travel).
  2. As `manager1@approveit.test`, open it → click **Reject** → verify **Confirm** is disabled until a comment is typed; test **Send Back** with comment `"Attach hotel invoice"`.
  3. Log in as `employee1@approveit.test` → open the `Sent Back` request → click **Edit & Resubmit** → change amount to `₹4200` and reason → **Resubmit**.
  4. Verify status returns to `Pending` at Step 1 (and if Expense workflow has `amount > 5000` for HR, Step 2 HR is no longer required!).
  5. Raise another request and click **Withdraw** → status becomes `Withdrawn` (no further actions possible).

### TC-13: Cancel Approved Leave Before Start Date
- **Steps:**
  1. Log in as `employee1@approveit.test` and open the approved future Leave from TC-11.
  2. Click **Cancel Leave**.
- **Expected:** Status becomes `Cancelled`, `leaveBalance` is restored from `15` back to `20`, and `AuditTimeline` logs `Cancelled`.
- **Edge Case:** An approved leave whose `startDate` is today or in the past will NOT show Cancel Leave (and server rejects `POST /cancel` with `400 LEAVE_ALREADY_STARTED`).

### TC-14: Delegation & Circular Delegation Blocking
- **Steps:**
  1. Log in as `manager1@approveit.test` → **Delegations**.
  2. Try submitting empty form → Submit disabled; blur fields → inline errors.
  3. Delegate to `manager2@approveit.test` for today through next week.
  4. Log in as `manager2@approveit.test` → **Delegations** → try delegating back to `manager1@approveit.test` → blocked with `400 CIRCULAR_DELEGATION`.
  5. As `manager2@approveit.test`, open **Inbox** → see `employee1`'s pending request → **Approve**.
  6. Open request details → `AuditTimeline` shows `Approved by Rahul Menon (Acted on behalf of Priya Nair)`.
  7. As `manager1`, click **Revoke** (`DELETE /api/v1/delegations/:id` → `204`) → `manager2` immediately loses delegated access.

### TC-15: Auto-Escalation (Background Scheduler)
- **Steps:**
  1. Ensure Leave workflow Step 1 has `escalationTimeoutMinutes: 1` (seeded default).
  2. As `employee1@approveit.test`, raise a Leave request. Do **not** approve it.
  3. Wait ~65 seconds (scheduler runs every 60s on server).
  4. Log in as `hr@approveit.test` (who is `manager1`'s reporting manager / HR fallback).
- **Expected:** Request now appears in `hr@approveit.test`'s Inbox, `AuditTimeline` shows `Escalated` (`Step 1 timed out after 1 minutes`), and `hr` has an unread notification. It escalates **only once** per step.
- **If it fails (What Went Wrong):**
  - *Did not escalate after 60s:* Server was restarted mid-minute (wait another 60s) or `escalationTimeoutMinutes` on the workflow step is `> 1`.

### TC-16: Concurrency (`409 Conflict`)
- **Steps:**
  1. Have a `Pending` request waiting on `manager1@approveit.test`.
  2. Open two separate browser windows (e.g., normal + Incognito), log in as `manager1@approveit.test` in both, and open the **same** `/requests/:id` page.
  3. Click **Approve** in Window 1, then immediately click **Approve** in Window 2.
- **Expected:** Window 1 succeeds (`200`). Window 2 receives `409 CONFLICT`, displays the yellow `ConflictNotice` banner (`"This request was updated by another user. Refreshing latest state."`), and refreshes the latest state. Leave balance is deducted **exactly once**.

---

## 4. Milestone 4 & 5 — Dashboard, Oversight, Filters, Global States & Responsive UI

### TC-17: Role-Adapted Dashboard & Notification Bell
- **Steps:**
  1. Log in as Employee, Manager, HR, and Admin and compare `/` Dashboard KPI cards & Quick Actions.
  2. Click the Bell icon in the header → verify unread count badge, click **Mark read** on one item and **Mark all read** on remaining items.

### TC-18: All Requests & Audit Explorer (HR / Admin)
- **Steps:**
  1. Log in as `hr@approveit.test` or `admin@approveit.test` → **Audit**.
  2. Filter **All Organisation Requests** by Status, Type, Date Range (`From`/`To`), and debounced Search.
  3. Filter **System Audit Explorer** by Action (`Escalated`, `Approved`, etc.) and click **Open Request** to jump to `/requests/:id`.

### TC-19: Global States & Responsive Breakpoints
- **Steps:**
  1. *Error + Retry:* Stop the backend server while on `/requests`, trigger a refresh → `ErrorState` with **Try Again** appears. Restart backend and click **Try Again** → data loads.
  2. *Empty State:* Filter requests with a non-matching search term → `EmptyState` (`"No requests found"`) appears.
  3. *Responsive (Chrome DevTools):*
     - **375 px (Mobile):** Hamburger menu appears, tables render as stacked cards, modals expand full-screen, buttons/inputs meet `44x44px` minimum tap target, zero horizontal overflow.
     - **768 px (Tablet):** Clean 2-column grids, no overflow.
     - **1280 px (Desktop):** Full top NavBar, 3-column KPI grids, split layouts.

### TC-20: Swagger API Documentation
- **Steps:**
  1. Open `http://localhost:5000/api-docs`.
  2. Click **Authorize**, paste a JWT from `/api/v1/auth/login`, and test `GET /api/v1/dashboard/summary` and `GET /api/v1/leave-balance`.
- **Expected:** All `/api/v1` endpoints are documented and executable directly from the browser.
