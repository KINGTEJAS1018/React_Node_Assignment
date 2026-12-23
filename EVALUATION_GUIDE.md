# ApproveIt — Complete Evaluation & Viva Reference Guide

## 1. Project Completion Status

**Yes — the project is 100% implemented through Milestone 5** within the assignment scope, with no extra third-party libraries beyond the required stack.

### Verification Snapshot
- **Server (`Jest + Supertest`):** 9/9 suites passed, **50 tests passed**
  - Statements: **92.63%** | Branches: **78.34%** | Functions: **97.33%** | Lines: **93.74%** (threshold: `>= 75%`)
- **Client (`Jest + React Testing Library`):** 18/18 suites passed, **39 tests passed**
  - Statements: **88.85%** | Branches: **75.86%** | Functions: **78.46%** | Lines: **91.25%** (threshold: `>= 75%`)
- **Client Production Build (`tsc -b && vite build`):** Passed with exit code `0`
- **Git Reference:** `reference-baseline` tag holds the initial baseline; `feat/assignment-alignment` & `main` hold the final verified code.

---

## 2. System Architecture & Flow Diagrams

### 2.1 Full-Stack Layered Architecture

```mermaid
flowchart LR
  subgraph Client["React 19 + TypeScript (Atomic Design)"]
    Pages["Pages (Smart)"] --> Org["Organisms / Molecules / Atoms"]
    Pages --> Hooks["Custom Hooks (useAuth, useDebounce, useFilters, usePagination)"]
    Pages --> RTK["RTK Query + Redux Slices"]
    RTK --> BaseAPI["baseApi.ts (JWT Header + 401/Toast Handler)"]
    BaseAPI --> Token["tokenHelper.ts (In-Memory Token)"]
  end

  BaseAPI -->|"HTTPS /api/v1 (Bearer JWT)"| Routes

  subgraph Server["Node.js + Express + Mongoose"]
    Routes["Routes (/api/v1/*)"] --> MW["Middleware (authenticate, authorize, validate)"]
    MW --> Ctrl["Controllers (Request/Response Mapping)"]
    Ctrl --> Svc["Services (All Business Rules & Lifecycle)"]
    Svc --> Models["Mongoose Models (MongoDB 8)"]
    Esc["escalation.service.js (Background Scheduler)"] --> Models
  end
```

### 2.2 Request Lifecycle State Machine

```mermaid
stateDiagram-v2
  [*] --> Pending : Employee raises request (Workflow evaluated)
  Pending --> Pending : Current approver approves (More steps remain)
  Pending --> Pending : Step times out (Escalated once to manager/HR)
  Pending --> Approved : Final approver approves (Leave balance deducted)
  Pending --> Rejected : Approver rejects (Comment required) [Final]
  Pending --> SentBack : Approver sends back (Comment required)
  Pending --> Withdrawn : Owner withdraws [Final]
  SentBack --> Pending : Owner edits & resubmits (Restarts at Step 1)
  SentBack --> Withdrawn : Owner withdraws [Final]
  Approved --> Cancelled : Owner cancels Leave before startDate (Balance restored) [Final]
```

### 2.3 Approval Routing, Delegation & Escalation Flow

```mermaid
flowchart TD
  A["New Request Submitted"] --> B{"Has Reporting Manager?"}
  B -- "No" --> ERR1["400 NO_REPORTING_MANAGER"]
  B -- "Yes" --> C{"Leave/WFH Date Overlap?"}
  C -- "Yes" --> ERR2["409 OVERLAPPING_DATES"]
  C -- "No" --> D{"Leave > Available Balance?"}
  D -- "Yes" --> ERR3["400 INSUFFICIENT_LEAVE_BALANCE"]
  D -- "No" --> E["Evaluate Workflow Conditions from DB"]
  E --> F["Resolve Approvers (ReportingManager or Role) & Snapshot Steps"]
  F --> G["Step Pending (stepStartedAt = now)"]
  G --> H{"Who can act?"}
  H --> I["Assigned Approver / Role"]
  H --> J["Active Delegate (Within startDate..endDate)"]
  G --> K{"Elapsed >= escalationTimeoutMinutes?"}
  K -- "Yes & !escalated" --> L["Escalate once to Approver's Manager or HR + Audit + Notify"]
```

### 2.4 Concurrency & Atomic Leave Balance Flow

```mermaid
sequenceDiagram
  participant A1 as Approver Session 1
  participant A2 as Approver Session 2
  participant API as lifecycle.service.js
  participant DB as MongoDB

  A1->>API: POST /requests/:id/actions { action: "approve", version: 0 }
  A2->>API: POST /requests/:id/actions { action: "approve", version: 0 }
  API->>DB: Session 1: User.findOneAndUpdate (leaveBalance >= days, $inc: -days)
  DB-->>API: Session 1: Deducted
  API->>DB: Session 1: Request.findOneAndUpdate (_id, version: 0 -> $inc version: 1)
  DB-->>API: Session 1: Updated (version is now 1)
  API-->>A1: 200 OK (Approved)

  API->>DB: Session 2: User.findOneAndUpdate (leaveBalance >= days, $inc: -days)
  DB-->>API: Session 2: Deducted
  API->>DB: Session 2: Request.findOneAndUpdate (_id, version: 0)
  DB-->>API: Session 2: null (version mismatch!)
  API->>DB: Session 2: Compensating rollback ($inc: +days)
  API-->>A2: 409 CONFLICT (UI shows ConflictNotice & refreshes)
```

---

## 3. Core Business Logic Reference

| Area | Implemented Rules & Locations |
| --- | --- |
| **Authentication & Passwords** | `POST /api/v1/auth/register` always creates `role: 'Employee'` and `managerId: null` (ignores client-sent role/manager). Passwords hashed with `crypto.scrypt` + 16-byte random salt and verified with `crypto.timingSafeEqual` (`server/src/utils/password.js`). `POST /api/v1/auth/logout` returns `204`. |
| **In-Memory Session** | `client/src/utils/tokenHelper.ts` stores JWT in a module-scoped variable (`let authToken: string \| null = null`). Refreshing the browser clears memory, so `ProtectedRoute` redirects to `/login`. |
| **RBAC Enforcement** | UI: `ProtectedRoute` + `RoleRoute` + role-filtered `NavBar`. Server: `authenticate` (401) + `authorize(...roles)` (403). `Admin` cannot raise requests (`POST /requests` allows `Employee`, `Manager`, `HR`). |
| **Workflow Engine** | `server/src/services/workflow.service.js`: One workflow per request type (`Leave`, `Work From Home`, `Expense Claim`) stored in MongoDB. Steps support `ReportingManager` or `Role` (`Manager`/`HR`/`Admin`), `escalationTimeoutMinutes >= 1`, and runtime conditions (`days` or `amount` with `gt`, `gte`, `lt`, `lte`). |
| **Request Raising** | `server/src/services/request.service.js`: Blocks if user has no `managerId`. Rejects overlapping `Leave`/`Work From Home` dates against `Pending`/`Approved` requests (`409 OVERLAPPING_DATES`). Leave balance check uses `available = total - pending` (where `pending` sums `Pending` + `Sent Back` leaves). |
| **Approval Lifecycle** | `server/src/services/lifecycle.service.js`: Only current step's approver (or active delegate) can act. `reject` and `send-back` require a non-empty `comment`. `PUT /requests/:id` resets a `Sent Back` request to Step 1 (`currentStepIndex: 0`) and re-evaluates workflow conditions. `POST /requests/:id/cancel` only works for `Approved` Leave before `startDate` and restores `leaveBalance`. |
| **Delegation** | `server/src/services/delegation.service.js`: `Manager` and `HR` can delegate for a date range. Blocks self-delegation (`400 SELF_DELEGATION`) and circular delegation chains via BFS (`400 CIRCULAR_DELEGATION`). Actions taken by a delegate record `onBehalfOfId` in `AuditEntry`. `DELETE /delegations/:id` revokes and returns `204`. |
| **Auto-Escalation** | `server/src/services/escalation.service.js`: Runs via `setInterval` (every 60s, `.unref()`). Checks `now - stepStartedAt >= escalationTimeoutMinutes * 60000` where `step.escalated === false`. Atomically sets `escalated: true`, reassigns `approverId` to the approver's `managerId` (or active `HR` fallback), resets `stepStartedAt`, and logs `AuditEntry` + `Notification`. |
| **Reporting Lines & Manager Requests** | `server/src/services/user.service.js` & `managerRequest.service.js`: Only `Admin` can change roles/managers/balances (`PUT /users/:id`). Circular reporting lines and self-reporting are blocked (`400 INVALID_REPORTING_LINE`). Employees can have at most one `Pending` manager-change request; Admin approval/rejection notifies both employee and requested manager. |
| **Pagination & Error Envelope** | `server/src/utils/response.js` & `error.middleware.js`: All list endpoints support `page`, `size` (or `limit`), and `sort`. Consistent responses: `{ success: true, data, pagination? }` and `{ success: false, error: { code, message, details? } }`. |

---

## 4. Architectural Decisions & Viva Q&A

1. **Why store the JWT in memory (`tokenHelper.ts`) instead of `localStorage` or `sessionStorage`?**
   - Storing JWTs in `localStorage` exposes them to XSS across tabs/sessions. Keeping storage behind a single `tokenHelper.ts` module (`getToken`, `setToken`, `clearToken`) isolates the choice to one file; using an in-memory variable ensures tokens never touch browser disk storage and a page refresh cleanly resets the session back to `/login`.

2. **Why use Node's built-in `crypto.scrypt` instead of `bcryptjs`?**
   - `crypto.scrypt` is native to Node.js (zero external dependency), memory-hard against brute-force/GPU attacks, paired with a unique 16-byte random salt per user (`crypto.randomBytes`) and constant-time comparison (`crypto.timingSafeEqual`) to prevent timing attacks.

3. **Why replace `zod` with pure Express validation middleware (`validate.middleware.js` + `validation.js`)?**
   - Keeps the backend dependency footprint minimal with zero third-party validation libraries, while enforcing identical field normalization (trim/lowercase) and returning the standardized `{ success: false, error: { code: 'VALIDATION_ERROR', message, details: [{ field, message }] } }` envelope for inline client field mapping.

4. **How do you prevent race conditions on concurrent approvals without MongoDB replica-set transactions?**
   - Each `Request` document carries an integer `version` field. `atomicUpdateRequest` uses `findOneAndUpdate({ _id, version: expectedVersion }, { $set: ..., $inc: { version: 1 } })`. If two approvers act simultaneously, the second query matches zero documents and throws `409 CONFLICT`. For final Leave approval, leave balance is deducted atomically with `leaveBalance: { $gte: days }`, and if the subsequent request version update fails with `409`, a compensating `$inc: { leaveBalance: days }` rollback executes immediately. This works on standalone MongoDB instances without requiring a replica set.

5. **Why snapshot resolved workflow steps onto the `Request` document when it is raised?**
   - Admins can edit `Workflow` rules at any time. Snapshotting the evaluated steps onto `Request.steps` guarantees in-flight requests finish under the exact rules active when they were submitted, while newly raised or resubmitted requests pick up the latest workflow configuration.

6. **How is escalation guaranteed without requiring the approver to open the app?**
   - `server.js` starts `startEscalationScheduler()` on boot, which periodically runs `processEscalations()`. Using an atomic `findOneAndUpdate` guard (`steps.${idx}.escalated: false`) ensures each step escalates at most once even under overlapping runs.

7. **Why centralize all API calls in RTK Query (`baseApi.ts`) with Atomic Design?**
   - Components never call `fetch` directly; `baseApi.ts` injects the `Authorization: Bearer <token>` header automatically, handles `401` by clearing credentials, and dispatches global error toasts in one place. Tag-based invalidation (`Requests`, `Inbox`, `Workflows`, `Users`, `Delegations`, `Notifications`, `Dashboard`, `Audit`) keeps lists automatically synchronized after mutations.

---

## 5. Evaluation & Live Demo Checklist

### Startup Commands
```bash
# Terminal 1 — Backend & Demo Seed
cd server
npm install
npm run seed
npm run dev      # http://localhost:5000 | Swagger: http://localhost:5000/api-docs

# Terminal 2 — Frontend
cd client
npm install
npm run dev      # http://localhost:5173
```

### Seeded Demo Accounts (`npm run seed`, Password: `Test@1234`)

| Role | Email | Reports To | Leave Balance |
| --- | --- | --- | --- |
| Admin | `admin@approveit.test` | — | 0 |
| HR | `hr@approveit.test` | — | 0 |
| Manager | `manager1@approveit.test` | `hr@approveit.test` | 20 |
| Manager | `manager2@approveit.test` | `hr@approveit.test` | 20 |
| Employee | `employee1@approveit.test` | `manager1@approveit.test` | 20 |
| Employee | `employee2@approveit.test` | `manager1@approveit.test` | 20 |
| Employee | `employee3@approveit.test` | `manager2@approveit.test` | 20 |
| Employee | `employee4@approveit.test` | `manager2@approveit.test` | 20 |

### Recommended Live Demo Flow
1. **Health & Swagger:** Open `/health` (Server & DB `UP`) and `http://localhost:5000/api-docs`.
2. **Auth & Guards:** Register a new user (confirm async email check, Confirm Password, `Employee` role, no manager). Refresh page to show in-memory session clears back to `/login`. Log in as Employee and try `/workflows` → `403` / `/unauthorized`.
3. **Workflow Config:** Log in as `admin@approveit.test` → Workflows → inspect/edit conditional `days > 3` or `amount > 5000` HR step.
4. **Raise & Lifecycle:** Log in as `employee1@approveit.test` → raise a 5-day Leave (triggers Manager → HR). Log in as `manager1@approveit.test` → Inbox → Send Back with comment → Employee edits & resubmits → Manager approves → `hr@approveit.test` approves (balance deducted) → Employee cancels before start date (balance restored).
5. **Delegation & Escalation:** Delegate from `manager1` to `manager2`, verify `on behalf of` in `AuditTimeline`. Wait 1 minute on a seeded pending request (timeout = 1 min) to demonstrate automatic escalation to `hr@approveit.test`.
6. **Concurrency:** Open the same pending request in two browser tabs as the approver and click **Approve** in both — one succeeds, the other shows `ConflictNotice` (`409`).
7. **Oversight & Tests:** Log in as `hr@approveit.test` → Audit Explorer & All Requests filters. Run `npm run test:coverage` in both `server/` and `client/`.
