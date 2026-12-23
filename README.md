# ApproveIt — Approval Workflow Engine

Full-stack Approval Workflow Engine built with React 19, TypeScript, Redux Toolkit (RTK Query), Node.js, Express, and MongoDB.

## Architecture & Structure

- **Frontend (`client/`)**: Atomic Design (`pages` -> `organisms` / `molecules` / `atoms`), centralized RTK Query API layer (`src/services/baseApi.ts`), single token module (`src/utils/tokenHelper.ts`, backed by `sessionStorage`), SCSS styling with light/dark themes (`src/styles/`, toggle in the NavBar), global toast error handler (`src/components/molecules/Toast.tsx`), and reusable `Pagination` and `FilterBar` molecules.
- **Backend (`server/`)**: Layered Express architecture (`routes` -> `controllers` -> `services` -> `models`), centralized JWT auth & role middleware, pure Express request validation middleware (zero third-party validation libraries), Node `crypto.scrypt` password hashing (`src/utils/password.js`), global error handler, and Swagger UI at `/api-docs`.

```text
ApproveIt/
├── client/
│   ├── src/
│   │   ├── app/{hooks,store}.ts
│   │   ├── components/{atoms,molecules,organisms}/
│   │   ├── config/env.ts
│   │   ├── features/{audit,auth,dashboard,delegations,health,notifications,requests,ui,users,workflows}/
│   │   ├── hooks/{useAuth,useDebounce,useFilters,usePagination}.ts
│   │   ├── pages/
│   │   ├── services/baseApi.ts
│   │   ├── types/
│   │   └── utils/{tokenHelper,validation}.ts
│   └── ...
└── server/
    ├── src/
    │   ├── config/{db,env,swagger}.js
    │   ├── controllers/
    │   ├── middleware/{auth,error,validate}.middleware.js
    │   ├── models/
    │   ├── routes/
    │   ├── services/
    │   └── utils/{ApiError,password,response,seed,validation}.js
    └── tests/
```

## Environment Configuration

Copy the `.env.example` files and fill in your values (never commit `.env` files):

- `server/.env`:
  ```env
  PORT=5000
  NODE_ENV=development
  MONGO_URI=mongodb://localhost:27017/approveit
  JWT_SECRET=change_this_to_a_secure_secret
  JWT_EXPIRES_IN=1d
  CLIENT_URL=http://localhost:5173
  ```
- `client/.env`:
  ```env
  VITE_API_BASE_URL=http://localhost:5000/api/v1
  ```

## Run Steps

### 1. Start MongoDB
Choose one of the following:
- **Docker (recommended):**
  ```bash
  docker run -d -p 27017:27017 --name approveit-mongo mongo:8
  ```
- **Local MongoDB service:** `sudo systemctl start mongod`
- **MongoDB Atlas:** Set `MONGO_URI` in `server/.env` to your Atlas connection string.

### 2. Create Environment Files
```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```

### 3. Start Backend & Seed Demo Data (Terminal 1)
```bash
cd server
npm install
npm run seed   # Seeds 17 accounts (1 Admin, 3 HRs, 3 Managers, 10 Employees; password: Test@1234) and 3 workflows
npm run dev
```
Wait for `Server listening on port 5000`. Swagger API documentation is available at `http://localhost:5000/api-docs`.

### 4. Start Frontend (Terminal 2)
```bash
cd client
npm install
npm run dev
```

### 5. Open, Register & Login
1. Open **`http://localhost:5173`** in your browser.
2. Visit **`http://localhost:5173/health`** (or click **Health**) to confirm Server and Database both show **UP**.
3. Click **Register** (`/register`) to create an Employee account (e.g., password `Test@1234`), or sign in with a seeded demo account at **`http://localhost:5173/login`**.
4. The session is kept in `sessionStorage` via `src/utils/tokenHelper.ts`; refreshing the page restores the signed-in user, and logging out or closing the tab clears it.

## Data Model & Design Decisions

- **Password Hashing:** `crypto.scrypt` with per-user 16-byte random salt and `crypto.timingSafeEqual` verification (`server/src/utils/password.js`).
- **Validation:** Pure Express request validators (`server/src/utils/validation.js` + `validate.middleware.js`) returning `400 VALIDATION_ERROR` with per-field details.
- **Concurrency & Atomic Leave Balance:** Optimistic `version` field on `Request` (`409 CONFLICT` on stale concurrent actions) paired with atomic `User.findOneAndUpdate` leave deduction and compensating rollback if a concurrent update wins.
- **Escalation:** Background scheduler (`server/src/services/escalation.service.js`) escalates overdue pending steps once per step to the approver's manager (or HR fallback).

### Core Entities
- `User`: `name`, `email`, `passwordHash` (`select: false`, `crypto.scrypt`), `role` (`Employee | Manager | HR | Admin`), `managerId`, `leaveBalance`, `isActive`
- `Workflow`: `requestType` (`Leave | Work From Home | Expense Claim`, unique), `steps[]` (`order`, `approverType`, `approverRole`, `escalationTimeoutMinutes`, `condition`)
- `Request`: `requestNumber`, `version`, `ownerId`, `type`, `status`, type-specific fields, `steps[]`, `currentStepIndex`, `stepStartedAt`
- `AuditEntry`: immutable record (`entityType`, `entityId`, `action`, `actorId`, `onBehalfOfId`, `comment`, `createdAt`)
- `Notification`: `userId`, `title`, `message`, `isRead`, `entityType`, `entityId`
- `ManagerChangeRequest`: `employeeId`, `requestedManagerId`, `reason`, `status`, `reviewedBy`, `reviewComment`
- `Delegation`: `delegatorId`, `delegateId`, `startDate`, `endDate`, `isActive`

## API Documentation (`/api/v1`)

All responses follow a consistent envelope:
- Success: `{ "success": true, "data": ... }`
- Paginated (`page`, `size`/`limit`, `sort`): `{ "success": true, "data": [...], "pagination": { "page", "limit", "total", "totalPages" } }`
- Error: `{ "success": false, "error": { "code": "...", "message": "...", "details": [...] } }`

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/v1/health` | Public | Returns server & MongoDB status (`UP` / `DOWN`) |
| `POST` | `/api/v1/auth/register` | Public | Registers a new `Employee` (ignores any `role`/`managerId`) |
| `POST` | `/api/v1/auth/login` | Public | Authenticates user and returns `{ token, user }` |
| `POST` | `/api/v1/auth/logout` | Bearer JWT | Signs out authenticated user (`204` No Content) |
| `GET` | `/api/v1/auth/me` | Bearer JWT | Returns current authenticated user profile |
| `GET` | `/api/v1/auth/check-email` | Public | Checks email availability during registration |
| `GET` | `/api/v1/users` | Bearer JWT (`Admin`/`HR`) | Paginated list of users |
| `GET` | `/api/v1/users/managers` | Bearer JWT | Lists active users with `Manager` role |
| `GET` | `/api/v1/users/delegates` | Bearer JWT (`Manager`/`HR`) | Lists active candidate users for delegation |
| `PUT` | `/api/v1/users/:id` | Bearer JWT (`Admin`) | Updates role, reporting manager (loop-checked), or leave balance |
| `POST` | `/api/v1/manager-change-requests` | Bearer JWT | Raises a reporting-manager change request |
| `GET` | `/api/v1/manager-change-requests` | Bearer JWT | Lists own (Employee) or all (Admin) manager-change requests |
| `POST` | `/api/v1/manager-change-requests/:id/decision` | Bearer JWT (`Admin`) | Approves or rejects a manager-change request and notifies both users |
| `GET` | `/api/v1/leave-balance` | Bearer JWT | Returns user's total, pending, and available leave balance |
| `GET` | `/api/v1/workflows` | Bearer JWT (`Admin`) | Lists workflows for all request types |
| `GET` | `/api/v1/workflows/:id` | Bearer JWT (`Admin`) | Gets workflow detail by ID or request type |
| `POST` | `/api/v1/workflows` | Bearer JWT (`Admin`) | Creates workflow for a request type |
| `PUT` | `/api/v1/workflows/:id` | Bearer JWT (`Admin`) | Updates workflow steps by ID or request type |
| `POST` | `/api/v1/requests` | Bearer JWT (`Employee`/`Manager`/`HR`) | Raises a Leave, Work From Home, or Expense Claim request |
| `GET` | `/api/v1/requests` | Bearer JWT | Paginated, sortable, filterable list of user's requests |
| `GET` | `/api/v1/requests/inbox` | Bearer JWT (`Manager`/`HR`) | Paginated pending requests awaiting approver (including delegated) |
| `GET` | `/api/v1/requests/all` | Bearer JWT (`HR`/`Admin`) | Paginated organisation-wide requests with filters |
| `GET` | `/api/v1/requests/:id` | Bearer JWT | Returns request details, audit trail, and role-aware permissions |
| `PUT` | `/api/v1/requests/:id` | Bearer JWT | Edits and resubmits a Sent Back request from step 1 |
| `POST` | `/api/v1/requests/:id/withdraw` | Bearer JWT | Withdraws a Pending or Sent Back request |
| `POST` | `/api/v1/requests/:id/cancel` | Bearer JWT | Cancels approved leave before start date and restores balance |
| `POST` | `/api/v1/requests/:id/actions` | Bearer JWT | Performs `approve`, `reject`, or `send-back` on current step |
| `GET` | `/api/v1/requests/:id/history` | Bearer JWT | Returns immutable audit timeline for a request |
| `GET` | `/api/v1/audit` | Bearer JWT (`HR`/`Admin`) | Paginated system-wide audit explorer |
| `GET` | `/api/v1/delegations` | Bearer JWT (`Manager`/`HR`) | Lists delegations involving current user |
| `POST` | `/api/v1/delegations` | Bearer JWT (`Manager`/`HR`) | Creates delegation (blocks self/circular delegation) |
| `DELETE` | `/api/v1/delegations/:id` | Bearer JWT (`Manager`/`HR`) | Revokes an active delegation (`204` No Content) |
| `GET` | `/api/v1/notifications` | Bearer JWT | Lists user's notifications and unread count |
| `POST` | `/api/v1/notifications/:id/read` | Bearer JWT | Marks a notification as read |
| `POST` | `/api/v1/notifications/read-all` | Bearer JWT | Marks all notifications as read |
| `GET` | `/api/v1/dashboard/summary` | Bearer JWT | Returns role-adapted dashboard metrics and recent requests |

## Test Coverage

Run tests with coverage:
```bash
cd server && npm run test:coverage
cd client && npm run test:coverage
```

### Server (`Jest + Supertest`)
- **Suites**: 15 passed, 15 total (`88` tests)
- **Coverage**: Statements `99.59%`, Branches `95.66%`, Functions `100%`, Lines `99.74%`

### Client (`Jest + React Testing Library`)
- **Suites**: 28 passed, 28 total (`248` tests)
- **Coverage**: Statements `99.59%`, Branches `97.81%`, Functions `99.78%`, Lines `99.77%`
