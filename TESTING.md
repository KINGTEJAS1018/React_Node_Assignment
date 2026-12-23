# ApproveIt — Manual Testing Guide (`TESTING.md`)

This guide provides step-by-step instructions for an evaluator to manually verify all frontend screens, backend REST endpoints, authentication, session persistence, role-based access control, validation, and concurrency rules.

---

## Prerequisites

1. MongoDB running on `mongodb://localhost:27017/approveit`.
2. Backend running on `http://localhost:5000` (`cd server && npm run dev`).
3. Seeded demo data (`cd server && npm run seed`) — all seeded accounts use password **`Test@1234`**:
   - **Admin**: `admin@approveit.test`
   - **HR**: `hr@approveit.test`
   - **Manager**: `manager1@approveit.test` (Priya Nair)
   - **Employee**: `emp1@approveit.test`
4. Frontend running on `http://localhost:5173` (`cd client && npm run dev`).
5. Interactive API docs available at **`http://localhost:5000/api-docs`**.

---

## Milestone 1: Foundation, Authentication, Session Persistence & RBAC

### 1.1 Health Check
- **UI**: Visit `http://localhost:5173/health`.
  - **Expected**: Overall Status, Server, and Database badges all show **`UP`**.
- **API**:
  ```bash
  curl -s http://localhost:5000/api/health
  ```
  - **Expected (`200 OK`)**: `{ "success": true, "data": { "status": "UP", "server": "UP", "database": "UP" } }`

### 1.2 Registration & Async Email Check
- **UI**: Visit `/register`.
  1. Leave fields empty or blur out of **Full Name** / **Email** / **Password**.
     - **Expected**: Inline error messages appear on blur; **Create Account** button stays disabled.
  2. Enter `admin@approveit.test` in Email and blur.
     - **Expected**: Brief `"Checking email availability..."` status, then `"Email is already registered"`.
  3. Toggle **Show/Hide** on the Password field.
     - **Expected**: Password switches between masked and plain text.
  4. Register a new account (e.g. `newuser@approveit.test` / `Test@1234`).
     - **Expected**: Redirects to `/`, signed in as `Employee` with `0` leave balance and no reporting manager.
- **API (Role/Manager Ignore Check)**:
  ```bash
  curl -X POST http://localhost:5000/api/auth/register \
    -H "Content-Type: application/json" \
    -d '{"name":"Test User","email":"rolecheck@approveit.test","password":"Test@1234","role":"Admin"}'
  ```
  - **Expected (`201 Created`)**: Returned `user.role` is `"Employee"` and `user.managerId` is `null`.

### 1.3 Session Persistence on Browser Refresh
1. Log in on `/login` as `emp1@approveit.test` (`Test@1234`).
2. Press **F5 / Refresh** on `/`, `/requests`, or `/inbox` (for Manager).
   - **Expected**: Brief `"Restoring session..."` spinner, then the user remains signed in on the **same page** (no redirect to `/login`).

### 1.4 Session Expiration / Invalid Token (`401`)
1. Open DevTools -> Application -> Session Storage -> edit `approveit_token` to `invalid.token`.
2. Navigate or refresh a protected page (e.g. `/requests`).
   - **Expected**: Toast `"Invalid or expired authentication token"` appears, token is cleared, and user is redirected to `/login`.
- **API**:
  ```bash
  curl -s http://localhost:5000/api/auth/me
  ```
  - **Expected (`401 Unauthorized`)**: `{ "success": false, "error": { "code": "UNAUTHORIZED", ... } }`

### 1.5 Role-Based Access Control (`/unauthorized` & `403`)
1. While logged in as `emp1@approveit.test` (Employee), manually visit `http://localhost:5173/workflows` or `/users` or `/audit`.
   - **Expected**: Redirected to **`/unauthorized`** (`403 — Unauthorized`).
2. Check NavBar links as Employee vs Manager vs HR vs Admin.
   - **Expected**: Only links permitted for that role are displayed.
- **API**:
  ```bash
  # Replace <EMP_TOKEN> with Employee JWT
  curl -s http://localhost:5000/api/workflows -H "Authorization: Bearer <EMP_TOKEN>"
  ```
  - **Expected (`403 Forbidden`)**: `{ "success": false, "error": { "code": "FORBIDDEN", ... } }`

---

## Milestone 2: Workflows, Users & Requests

### 2.1 Approval Workflow Configuration (Admin)
1. Log in as `admin@approveit.test` and open **Workflows** (`/workflows`).
2. Select **Leave**, add Step 1 (`ReportingManager`, `720` min) and Step 2 (`Role: HR`, condition `days > 3`, `720` min), and click **Save Workflow**.
   - **Expected**: Success toast; reloading `/workflows` shows saved steps from MongoDB.

### 2.2 Raising Requests & Validation (Employee)
1. Log in as `emp1@approveit.test` and open **My Requests** (`/requests`).
2. Verify **Leave Balance Card** displays live `total`, `pending`, and `available` days.
3. Try submitting a Leave with `endDate < startDate`, or days exceeding `available` balance, or overlapping existing dates.
   - **Expected**: Client inline validation blocks invalid dates; server rejects overlapping dates (`409 OVERLAPPING_DATES`) or insufficient balance (`400 INSUFFICIENT_LEAVE_BALANCE`) with an error toast.
4. Submit a valid **Casual Leave** (2 days), **Work From Home**, and **Expense Claim**.
   - **Expected**: Each appears in **Request History** as `Pending`.
5. Click **Withdraw** on a `Pending` request.
   - **Expected**: Status changes to `Withdrawn`.

### 2.3 Users, Reporting Lines & Manager Change Requests
1. Log in as `admin@approveit.test` -> **Users** (`/users`).
2. Edit a user and try setting them as their own manager or creating a circular manager loop.
   - **Expected**: Rejected with `400 INVALID_REPORTING_LINE` error toast.
3. Log in as the newly registered `Employee` (who has no manager) -> `/requests`.
   - **Expected**: Sees prompt to request a reporting manager; submit **Manager Request Form**.
4. Log in as Admin -> `/users` -> **Approve** or **Reject** (comment required for Reject).
   - **Expected**: Both Employee and Manager receive notifications.

---

## Milestone 3: Lifecycle, Inbox, Delegation, Escalation & Concurrency

### 3.1 Multi-Step Approval, Reject & Send Back
1. Log in as `emp1@approveit.test` and raise a 5-day Leave (triggers `Manager -> HR` workflow).
2. Log in as `manager1@approveit.test` -> **Inbox** (`/inbox`) -> **Review** (`/requests/:id`).
3. Click **Approve**.
   - **Expected**: Request stays `Pending` and advances to Step 2 (`HR`).
4. Log in as `hr@approveit.test` -> **Inbox** -> **Review** -> test **Reject** with empty comment (blocked) -> test **Send Back** with a comment.
   - **Expected**: Status becomes `Sent Back`.
5. Log in as `emp1@approveit.test` -> open the request -> click **Edit & Resubmit** -> submit.
   - **Expected**: Request restarts at Step 1 (`Pending`).
6. Once fully `Approved`, verify Employee's leave balance is deducted; click **Cancel Leave** (before `startDate`) and verify balance is restored.

### 3.2 Delegation & Auto-Escalation
1. Log in as `manager1@approveit.test` -> **Delegations** (`/delegations`).
2. Try delegating to self -> blocked (`400 SELF_DELEGATION`).
3. Delegate to `manager2@approveit.test` for today's date range.
4. Log in as `manager2@approveit.test` -> **Inbox** -> approve `manager1`'s pending item.
   - **Expected**: Audit timeline records `"Acted on behalf of Priya Nair"`.
5. For auto-escalation: set a workflow step timeout to `1` minute, raise a request, wait ~60s for `escalation.service.js` to run, and refresh the request detail page.
   - **Expected**: Step is marked `Escalated` and reassigned to the approver's manager (or HR).

### 3.3 Optimistic Concurrency (`409 CONFLICT`)
1. Open the same `Pending` request in two browser tabs.
2. Approve in Tab 1 -> succeeds.
3. Click Approve in Tab 2 (stale `version`) -> **ConflictNotice** banner appears and refreshes latest state; leave balance is deducted strictly once.

---

## Milestone 4 & 5: Dashboard, Audit Explorer, Notifications & Responsive UX

1. **Dashboard (`/`)**: Log in as Employee, Manager, HR, and Admin to verify role-adapted KPI cards, recent requests, and quick-action links.
2. **Audit Explorer (`/audit`)**: Log in as HR/Admin, filter all requests by type/status/date range, filter audit logs by action, and click **View History** / **Open Request**.
3. **Notification Bell & Toasts**: Click the bell icon in the NavBar, verify unread badge count, mark single/all notifications as read, and verify error/success toasts auto-dismiss after 5 seconds.
4. **Responsiveness**: Test in Chrome DevTools at `375px` (hamburger menu, stacked card tables, full-screen modals, `44px` tap targets), `768px`, and `1280px` with zero horizontal overflow.
