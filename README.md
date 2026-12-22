# ApproveIt — Approval Workflow Engine

Full-stack Approval Workflow Engine built with React 19, TypeScript, Redux Toolkit (RTK Query), Node.js, Express, and MongoDB.

## Architecture & Structure

- **Frontend (`client/`)**: Atomic Design (`pages` -> `organisms` / `molecules` / `atoms`), centralized RTK Query API layer (`src/services/baseApi.ts`), single token storage module (`src/utils/tokenHelper.ts`), global toast error handler (`src/components/molecules/Toast.tsx`), and reusable `Pagination` molecule.
- **Backend (`server/`)**: Layered Express architecture (`routes` -> `controllers` -> `services` -> `models`), centralized JWT auth & role middleware, Zod request validation, global error handler, and Swagger UI at `/api-docs`.

```text
Approvelt/
├── client/
│   ├── src/
│   │   ├── app/store.ts
│   │   ├── components/{atoms,molecules,organisms}/
│   │   ├── config/env.ts
│   │   ├── features/{auth,ui}/
│   │   ├── pages/
│   │   ├── services/{baseApi,authApi,healthApi}.ts
│   │   ├── types/
│   │   └── utils/tokenHelper.ts
│   └── ...
└── server/
    ├── src/
    │   ├── config/{db,env,swagger}.js
    │   ├── controllers/
    │   ├── middleware/{auth,error,validate}.middleware.js
    │   ├── models/user.model.js
    │   ├── routes/
    │   ├── services/
    │   └── utils/{ApiError,response,validation}.js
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
  VITE_API_BASE_URL=http://localhost:5000/api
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

### 3. Start Backend (Terminal 1)
```bash
cd server
npm install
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
3. Click **Register** (`/register`) to create an Employee account (e.g., password `Test@1234`), which signs you in automatically.
4. Use **Logout** in the top-right bar and sign back in at **`http://localhost:5173/login`**.

## Data Model

### Milestone 1: `User`
| Field | Type | Notes |
| --- | --- | --- |
| `_id` | ObjectId | Primary key |
| `name` | String | Required, trimmed |
| `email` | String | Required, unique, lowercase |
| `passwordHash` | String | Required, `select: false`, bcrypt hashed |
| `role` | Enum | `'Employee' \| 'Manager' \| 'HR' \| 'Admin'` (registration always sets `'Employee'`) |
| `managerId` | ObjectId | Ref `User`, `null` on registration |
| `isActive` | Boolean | Default `true` |
| `createdAt` / `updatedAt` | Date | Mongoose timestamps |

### Milestone 2 Entities
- `Workflow`: `requestType` (`Leave | Work From Home | Expense Claim`, unique), `steps[]` (`order`, `approverType`, `approverRole`, `escalationTimeoutMinutes`, `condition`)
- `Request`: `requestNumber`, `ownerId`, `type`, `status`, type-specific fields (`leaveType`, `startDate`, `endDate`, `days`, `expenseDate`, `category`, `amount`, `reason`), `steps[]`, `currentStepIndex`, `stepStartedAt`
- `AuditEntry`: immutable record of actions (`entityType`, `entityId`, `action`, `actorId`, `comment`, `createdAt`)
- `Notification`: `userId`, `title`, `message`, `isRead`, `entityType`, `entityId`
- `ManagerChangeRequest`: `employeeId`, `requestedManagerId`, `reason`, `status`, `reviewedBy`, `reviewComment`

## API Documentation (Milestone 1)

All responses follow a consistent envelope:
- Success: `{ "success": true, "data": ... }`
- Paginated: `{ "success": true, "data": [...], "pagination": { "page", "limit", "total", "totalPages" } }`
- Error: `{ "success": false, "error": { "code": "...", "message": "...", "details": [...] } }`

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/health` | Public | Returns server & MongoDB status (`UP` / `DOWN`) |
| `POST` | `/api/auth/register` | Public | Registers a new `Employee` (ignores any `role`/`managerId`) |
| `POST` | `/api/auth/login` | Public | Authenticates user and returns `{ token, user }` |
| `POST` | `/api/auth/logout` | Bearer JWT | Logs out authenticated user |
| `GET` | `/api/auth/me` | Bearer JWT | Returns current authenticated user profile |
| `GET` | `/api/auth/admin-check` | Bearer JWT (`Admin`) | Verifies Admin role access (returns `403` for other roles) |
| `GET` | `/api/workflows` | Bearer JWT (`Admin`) | Lists workflows for all request types |
| `PUT` | `/api/workflows/:requestType` | Bearer JWT (`Admin`) | Creates or updates approval workflow steps |
| `GET` | `/api/requests/my` | Bearer JWT | Paginated, sortable, filterable list of user's requests |
| `GET` | `/api/requests/balance` | Bearer JWT | Returns user's total, pending, and available leave balance |
| `POST` | `/api/requests` | Bearer JWT | Raises a Leave, Work From Home, or Expense Claim request |
| `GET` | `/api/requests/:id` | Bearer JWT | Returns request details and audit trail |
| `POST` | `/api/requests/:id/withdraw` | Bearer JWT | Withdraws a Pending or Sent Back request |
| `GET` | `/api/users` | Bearer JWT (`Admin`) | Paginated list of users |
| `GET` | `/api/users/managers` | Bearer JWT | Lists active users with Manager role |
| `PATCH` | `/api/users/:id` | Bearer JWT (`Admin`) | Updates role, reporting manager (loop-checked), or leave balance |
| `POST` | `/api/manager-requests` | Bearer JWT | Raises a reporting-manager change request |
| `GET` | `/api/manager-requests` | Bearer JWT (`Admin`) | Lists manager-change requests |
| `POST` | `/api/manager-requests/:id/decide` | Bearer JWT (`Admin`) | Approves or rejects a manager-change request and notifies both users |

## Test Coverage

Run tests with coverage:
```bash
cd server && npm run test:coverage
cd client && npm run test:coverage
```

### Server (`Jest + Supertest`)
- **Suites**: 6 passed, 6 total (`34` tests)
- **Coverage**: Statements `93.57%` | Branches `75.07%` | Functions `97.43%` | Lines `93.93%`

### Client (`Jest + React Testing Library`)
- **Suites**: 12 passed, 12 total (`27` tests)
- **Coverage**: Passed all `>= 75%` global coverage thresholds (`npm run test:coverage` exited 0)
