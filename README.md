# ApproveIt — Approval Workflow Engine

**ApproveIt** is a full-stack Approval Workflow Engine built with **React 19, TypeScript, Redux Toolkit (RTK Query), Node.js, Express, and MongoDB**. Employees raise **Leave**, **Work From Home**, and **Expense Claim** requests that travel through configurable, database-driven approval chains with role-based access control, delegation, auto-escalation, optimistic concurrency control, and an immutable audit trail.

---

## 1. Architecture & Design

```mermaid
flowchart LR
  UI["React 19 UI (Atomic Design)"] --> RTK["RTK Query (baseApi.ts)"]
  RTK -->|Bearer JWT via tokenHelper| API["Express REST API"]
  API --> MW["Auth, Role, Zod Validation & Error Middleware"]
  MW --> CTRL["Controllers (HTTP Mapping)"]
  CTRL --> SVC["Services (Workflow, Lifecycle, Delegation, Escalation)"]
  SVC --> DB[("MongoDB 8.x (Mongoose)")]
  SCHED["Background Escalation Scheduler"] --> SVC
```

### Frontend (`client/src/`)
- **Atomic Design**: `pages/` (smart) -> `components/organisms/` -> `components/molecules/` -> `components/atoms/` (presentational), using `assets/` (`logo.svg`, `RequestTypeIcon`).
- **Centralised API & State**: `services/baseApi.ts` attaches the JWT via `utils/tokenHelper.ts` (`sessionStorage` with memory fallback), handles `401` by clearing credentials, and dispatches global error toasts via `features/ui/uiSlice.ts`.
- **Feature Co-location**: Each domain (`auth`, `health`, `workflows`, `requests`, `users`, `delegations`, `dashboard`, `audit`, `notifications`) co-locates its RTK Query API and types.

### Backend (`server/src/`)
- **Strict Layering**: `routes -> controllers -> services -> models`. Business logic resides exclusively in `services/`.
- **Security & Validation**:
  - **Bcrypt (`bcryptjs`)** password hashing (`utils/password.js`).
  - **Zod** schema validation (`utils/validation.js` + `middleware/validate.middleware.js`).
  - **JWT** authentication & role authorization (`middleware/auth.middleware.js`).
  - **Explicit Response Mapping**: Password hashes (`select: false`) and internal fields are never returned.
  - **Swagger UI**: Interactive API explorer at `/api-docs`.

---

## 2. Data Model

```mermaid
erDiagram
  User ||--o{ Request : owns
  User ||--o{ Delegation : delegates
  User ||--o{ ManagerChangeRequest : requests
  User ||--o{ Notification : receives
  Workflow ||--o{ Request : configures
  Request ||--o{ AuditEntry : records
```

- **`User`**: `name`, `email` (unique), `passwordHash` (`select: false`), `role` (`Employee | Manager | HR | Admin`), `managerId` (self-ref), `leaveBalance` (default `0`), `isActive`.
- **`Workflow`**: `requestType` (`Leave | Work From Home | Expense Claim`, unique), `steps[]` (`order`, `approverType`, `approverRole`, `escalationTimeoutMinutes`, `condition: { field, operator, value }`).
- **`Request`**: `requestNumber`, `version` (optimistic locking), `ownerId`, `type`, `status` (`Pending | Sent Back | Approved | Rejected | Withdrawn | Cancelled`), type fields (`leaveType`, `startDate`, `endDate`, `days`, `expenseDate`, `category`, `amount`, `reason`), `steps[]`, `currentStepIndex`, `stepStartedAt`.
- **`AuditEntry`**: `entityType`, `entityId`, `action`, `actorId`, `onBehalfOfId`, `comment`, `createdAt`.
- **`Delegation`**: `delegatorId`, `delegateId`, `startDate`, `endDate`, `isActive`.
- **`Notification`**: `userId`, `title`, `message`, `isRead`, `entityType`, `entityId`.
- **`ManagerChangeRequest`**: `employeeId`, `requestedManagerId`, `reason`, `status`, `reviewedBy`, `reviewComment`.

---

## 3. Architectural Decisions & Justifications

| Decision | Choice & Justification |
| --- | --- |
| **Token Storage & Refresh Persistence** | `utils/tokenHelper.ts` encapsulates `sessionStorage` (with memory fallback). Refreshing the browser preserves the token; `App.tsx` restores the user via `GET /api/auth/me` with a `cancelled` guard so React StrictMode's double-mount abort does not wipe the session. |
| **Password Hashing** | `bcryptjs` (cost factor 10) provides salted adaptive hashing resistant to brute-force attacks. |
| **Request Validation** | **Zod** schemas in `utils/validation.js` validate and transform request bodies consistently, returning field-level `{ field, message }` details that map directly to client form fields. |
| **Workflow Runtime Evaluation** | Workflows live in MongoDB and are evaluated dynamically when a request is raised or resubmitted (`workflow.service.js`), allowing Admins to change rules without code changes. |
| **Concurrency Control** | `Request.version` + conditional `findOneAndUpdate({ _id, version })` prevents race conditions (`409 CONFLICT` on stale version). Leave balance deduction uses an atomic `$gte` + `$inc` update with compensating rollback on conflict so it works on standalone MongoDB without requiring a replica set. |
| **Auto-Escalation** | `escalation.service.js` runs on a background `setInterval` in `server.js` and atomically flips `steps[idx].escalated: false -> true` so each step escalates at most once. |

---

## 4. Milestone-by-Milestone Summary

### Milestone 1 — Foundation, Auth & RBAC
- **What it does**: App shell, `/health` status check, registration (always `Employee`, no manager), login, logout, session restoration on refresh, and role-based route/API protection (`ProtectedRoute`, `RoleRoute`, `/unauthorized`, `authorize(...roles)`).
- **How it works**: JWT signed on login/register, attached automatically by `baseApi.ts`, verified by `authenticate` middleware. `401` responses clear credentials and redirect to `/login`; unauthorized roles redirect to `/unauthorized`.

### Milestone 2 — Workflows, Users & Requests
- **What it does**: Admin configures approval chains (`WorkflowBuilder`); Employees raise Leave, WFH, and Expense requests (`RequestForm`), view `My Requests`, and withdraw pending items; Admins manage roles, reporting lines (loop-checked), leave balances, and employee manager-change requests.
- **Business Rules**: Rejects requests without a reporting manager, overlapping Leave/WFH dates, or insufficient leave balance.

### Milestone 3 — Lifecycle, Inbox, Delegation & Concurrency
- **What it does**: Approvers act from `/inbox` or `/requests/:id` (`Approve`, `Reject`, `Send Back` with mandatory comments); owners edit & resubmit `Sent Back` requests or cancel `Approved` leave before `startDate`; Managers/HR delegate authority (`DelegationsPage`) with `"on behalf of"` audit logging; overdue steps auto-escalate once per step.

### Milestone 4 — Dashboard, Audit Explorer & Notifications
- **What it does**: Role-adapted `DashboardPage`, HR/Admin `AuditExplorerPage` (`/audit`) for all requests and audit logs, stacked auto-dismissing toasts (5s), and `NotificationBell` with unread count and mark-read actions.

### Milestone 5 — Common Filtering, UI States, Responsiveness & Form Hardening
- **What it does**: Shared `useFilters` + `FilterBar` across all list views; `SkeletonLoader`, `EmptyState`, and `ErrorState` with retry; mobile-first responsive navbar hamburger, `44px` tap targets, table-to-card layout, full-screen mobile modals; `PasswordField` show/hide toggle, disabled submit until valid, and async `/api/auth/check-email` availability check.

---

## 5. Setup & Run Steps

### 1. Start MongoDB
```bash
docker run -d -p 27017:27017 --name approveit-mongo mongo:8
```
*(Or start your local `mongod` service / set a MongoDB Atlas URI in `server/.env`.)*

### 2. Configure Environment Files
```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```

### 3. Install, Seed & Start Backend
```bash
cd server
npm install
npm run seed      # Optional: seeds Admin, 3 HRs, 3 Managers, 10 Employees (password: Test@1234)
npm run dev       # Starts API on http://localhost:5000 (Swagger at /api-docs)
```

### 4. Install & Start Frontend
```bash
cd client
npm install
npm run dev       # Starts Vite app on http://localhost:5173
```

---

## 6. Test Coverage

```bash
cd server && npm run test:coverage
cd client && npm run test:coverage
```

- **Server (`Jest + Supertest`)**: 9 suites, 51 tests passed — Statements `93.03%`, Branches `77.24%`, Functions `97.85%`, Lines `94.22%`.
- **Client (`Jest + React Testing Library`)**: 18 suites, 39 tests passed — passed all `>= 75%` global coverage thresholds, and `tsc -b && vite build` passed with 0 errors.
