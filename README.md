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

*Planned Milestone 2+ entities*: `LeaveBalance`, `Request`, `Workflow`, `Delegation`, `AuditEntry`, `Notification`, `ManagerChangeRequest`.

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

## Test Coverage

Run tests with coverage:
```bash
cd server && npm run test:coverage
cd client && npm run test:coverage
```

### Server (`Jest + Supertest`)
- **Suites**: 3 passed, 3 total (`17` tests)
- **Coverage**: Statements `96.75%` | Branches `85.45%` | Functions `100%` | Lines `97.35%`

### Client (`Jest + React Testing Library`)
- **Suites**: 8 passed, 8 total (`18` tests)
- **Coverage**: Statements `97.74%` | Branches `82.53%` | Functions `92.64%` | Lines `97.84%`
