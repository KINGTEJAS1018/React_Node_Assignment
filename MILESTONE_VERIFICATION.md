# ApproveIt — Verifying Each Milestone Through the UI

Step-by-step UI checks for Milestones 1–5 of `ASSIGNMENT_EXTRACTED.txt`. Each step says what to do and what you should see. The API-level edge cases live in `MANUAL_TESTING_GUIDE.md`.

## 0. Start the app

```bash
# MongoDB (any local instance on :27017 works)
docker run -d --name approveit-mongo -p 27017:27017 mongo:7

cd server && npm install && npm run seed && npm start      # http://localhost:5000
cd client && npm install && npm run dev                    # http://localhost:5173
```

Open the app at **`http://localhost:5173`**. Use `localhost`, not `127.0.0.1`, because the server's CORS allows only `localhost:5173`. Swagger is at `http://localhost:5000/api-docs`.

Seeded accounts (all use password `Test@1234`):

| Role | Emails |
|---|---|
| Admin | `admin@approveit.test` |
| HR | `hr@approveit.test`, `hr2@…`, `hr3@…` |
| Manager | `manager1@approveit.test`, `manager2@…`, `manager3@…` |
| Employee | `employee1@approveit.test` … `employee10@…` (1–4 → manager1, 5–7 → manager2, 8–10 → manager3), 20 days leave each |

Seeded workflows (editable in the UI):

| Type | Step 1 | Step 2 |
|---|---|---|
| Leave | Reporting manager (timeout 1 min) | HR, only when days > 3 (timeout 1440 min) |
| Work From Home | Reporting manager (timeout 1 min) | none |
| Expense Claim | Reporting manager (timeout 1 min) | HR, only when amount > 5000 |

The 1-minute step-1 timeout is intentional so that escalation (M3.3) can be seen quickly. The scheduler runs every 60 s. Raise requests and act on them promptly, or raise the timeout in **Workflows** first when you don't want escalation to interfere.

Use two browser profiles (or one normal and one private window) to hold two users at once, e.g. employee and manager. The session is stored in `sessionStorage`, so each tab keeps its own login.

---

## Milestone 1 — Foundation & Authentication

**1.1 App shell and health**
1. Open `/health`. A badge shows an overall badge plus Server and Database badges, all **UP**.
2. The top bar shows the logo, nav links and a dark-mode toggle (moon/sun). Toggle it: the whole UI switches theme. Reload: the choice is kept.
3. Stop MongoDB (`docker stop approveit-mongo`) and reload `/health`. The database shows **DOWN**. Start it again (`docker start approveit-mongo`).

**1.2 HTTP layer and error handling**
1. Log in, open DevTools → Network, and open My Requests. Requests to `/api/v1/...` carry `Authorization: Bearer …`.
2. Stop the server and click around. A red error toast ("Network error") appears.
3. Paginated lists all return `pagination: { page, limit, total, totalPages }`. Failed calls return `error: { code, message, details }`.

**1.3 Register, login, logout**
1. `/register`: type an invalid email and tab away. An inline error appears. Type a weak password and the strength bar shows weak/fair/strong. The **Create account** button stays disabled until the form is valid.
2. While typing a taken email (e.g. `employee1@approveit.test`) and leaving the field, "Checking email availability…" shows, then an "already registered" error.
3. Register a new user. You land on the Dashboard as **Employee** with a leave balance of **0** and no manager.
4. To confirm the server ignores roles, run:
   `curl -X POST localhost:5000/api/v1/auth/register -H 'Content-Type: application/json' -d '{"name":"Eve","email":"eve@x.test","password":"Test@1234","role":"Admin"}'`
   The response has `role: "Employee"`.
5. Refresh the page. You stay signed in (session restoration). Click **Logout**. You are redirected to `/login`, and the back button does not return you to a protected page.
6. Login with a wrong password shows an inline "Invalid email or password"-style error. Show/Hide on the password field works.

**1.4 Protected pages and RBAC**
1. Logged out, open `/requests`. You are redirected to `/login`.
2. Log in as `employee1`. The nav shows only Dashboard, My Requests, Health.
3. Open `/users` or `/workflows` directly. You see the **403 — Unauthorized** page.
4. Call an admin API with the employee token (copy it from the Network tab):
   `curl -H "Authorization: Bearer <token>" localhost:5000/api/v1/users` returns **403**.
5. Nav per role: Manager has Inbox, Delegations, Manager. HR has Inbox, Delegations, Audit, HR. Admin has Workflows, Users, Audit, Admin.

---

## Milestone 2 — Workflows, Users & Requests

**2.1 Workflow configuration** (login as `admin`, open **Workflows**)
1. Three cards (Leave, Work From Home, Expense Claim) show each chain, e.g. `Manager → HR`.
2. Click **Configure** on Leave. Add a step, reorder it, set the approver (reporting manager or a role), the condition (field, operator, value) and the timeout with the minutes/hours selector. Save.
3. Remove every step and save. An inline validation error says at least one step is required.
4. Check that the change is data-driven: set Work From Home to two steps (Manager → HR), log in as an employee, raise a WFH request, and open its detail. The chain has two steps. No code change was needed.

**2.2 Raising and tracking requests** (login as `employee1`, open **My Requests**)
1. The form fields change by type. Leave has leave type and start/end dates. WFH has dates. Expense has category, amount and expense date.
2. Submit empty or invalid values (end before start, amount 0, past date). Inline errors appear on blur and on submit.
3. Raise a 2-day Leave. It appears in the list with a **Pending** badge.
4. Raise another Leave with overlapping dates. It is rejected with an overlap error.
5. Raise a Leave longer than the 20-day balance. It is rejected with an insufficient-balance error.
6. **Withdraw** the pending request. Its status becomes **Withdrawn**, and the list refreshes without a reload.
7. Log in as your newly registered user (no manager). The form is blocked with a message and a way to **request a manager**.

**2.3 Users, roles, manager requests**
1. As `admin`, open **Users**. The table shows role, manager and balance columns, plus search, a role filter and sort.
2. Edit `employee4`: change the manager to `manager2` and the balance to 25. Save. The row updates.
3. Try a circular reporting line (make manager1 report to an employee under manager1). It is rejected.
4. Only Admin can change roles. As a Manager, `/users` shows the Unauthorized page, and `PATCH /users/:id` with a Manager token returns 403.
5. As the no-manager user, use the **Request Reporting Manager Change** form (on My Requests): pick a Manager and a reason. A second pending request is refused. As `admin`, open **Users → Pending Manager Change Requests**: reject without a comment (a comment is required), then approve. The employee and the chosen manager both get a notification (check the bell), and the audit trail records the decision.

**2.4 RTK Query and hooks**
1. Type quickly in any search box. Only one request fires after a short pause (Network tab).
2. Create, update or withdraw something. The affected list refreshes without a reload.
3. Navigate between pages with the console open. No React warnings appear.

---

## Milestone 3 — Approval Engine & Inbox

Use `employee1` (manager1) to raise, `manager1` to approve, `hr` for step 2.

**3.1 Lifecycle**
1. As `employee1`, raise a Leave of **2 days** (single step). As `manager1`, open **Inbox**, then **Review**. The action bar shows Approve, Send Back and Reject. Click **Approve**. The status becomes **Approved** and the employee's balance drops by 2 (check the Dashboard).
2. Raise a Leave of **5 days** (needs the HR step). After manager1 approves, the request stays Pending on Step 2 and the chain shows HR as current. Balance is not yet deducted. As `hr`, approve it. Now it is Approved and the balance is deducted.
3. Reject and Send Back both open a **comment dialog** (full screen on mobile) that cannot be submitted empty.
4. Send a request back. As the employee, open it and click **Edit & Resubmit**, change the values and resubmit. The workflow restarts at Step 1.
5. **Cancel Leave** on an Approved leave that starts in the future. The status becomes Cancelled and the balance is restored. A leave that has already started cannot be cancelled.
6. As `employee1`, try acting on your own request via the API (`POST /requests/:id/approve`). It returns 403, because only the current approver may act.
7. Illegal transitions are rejected: approving an already Approved request returns 409.

**3.2 Inbox and detail**
1. The Inbox lists pending items for the logged-in approver with filters, search, sort and pagination.
2. Open the same request as three users:
   - the **employee** sees Withdraw (while Pending),
   - the **current approver** sees Approve / Send Back / Reject,
   - **HR** (not the approver) sees a read-only message.
3. The History timeline lists every action in order, with actor, role, time and comment. Comments appear as bubbles.

**3.3 Delegation and escalation**
1. As `manager1`, open **Delegations** and delegate to `manager2` for today → tomorrow. Delegating to yourself or creating a circular delegation (manager2 → manager1 while the first is active) is rejected with an inline error.
2. Raise a request as `employee1`. As `manager2`, open Inbox. It shows manager1's item. Approve it. The timeline says "Acted on behalf of Manager One".
3. Escalation: raise a request as `employee2`, and do nothing for about 2 minutes. The step moves to manager1's manager (or HR when there is none), the timeline shows an **Escalated** entry, the owner gets a notification, and the escalation happens only once per step.

**3.4 Concurrency**
1. Open the same Pending request in two windows as the same approver (or manager1 and a delegate).
2. Approve in window A. In window B (not refreshed), click **Approve** or **Reject**. A **"This request was just updated"** conflict notice appears and the request refreshes to the latest state.
3. Balance check: approve the 2-day leave once and confirm the balance dropped by exactly 2, never twice.

---

## Milestone 4 — Dashboard, Oversight, State, Notifications

**4.1 Dashboard**
- `employee1`: stat cards (Pending, Leave balance with bar, Approved), quick actions and recent requests.
- `manager1`: Pending approvals, Direct reports, balance, and recent team requests.
- `hr` / `admin`: organisation totals (Total, Pending, Active users). Admin also has a Workflows & Users quick action.
- Click each quick-action card. It leads to the right page. Values are live: raise a request and reload to see the counts change.

**4.2 All requests and audit** (login as `hr` or `admin`, open **Audit**)
1. **All Organisation Requests** is paginated. Filter by type, status, employee and date range, and use search and sort.
2. Click a row to open the full request history.
3. **System Audit Explorer** lists all actions across the system. Filter by action, employee and search the comment text.

**4.3 Centralised state**
1. Install the Redux DevTools browser extension. Actions such as `auth/setCredentials` and `ui/showToast` are visible.
2. Refresh. The signed-in user is restored (rehydration).

**4.4 Toasts and bell**
1. Trigger errors (e.g. submit an overlapping leave). An error toast appears automatically, stacks with others, and dismisses after 5 s.
2. As `employee1`, raise a request. The bell for `manager1` shows an unread count (it polls). Have manager1 approve it. `employee1`'s bell shows the decision. Mark as read and the count drops.

---

## Milestone 5 — UI Polish, Error States, Hardening

**5.1 Filtering**: My Requests, Inbox, Users, Workflows and Audit all use the same filter bar (debounced search, dropdowns, Reset). Filter, leave the page, come back. The filters are reset.

**5.2 Global states**
- Loading: throttle the network to Slow 3G in DevTools. Skeleton rows appear.
- Empty: filter by something with no matches. An empty state shows with a message.
- Error: stop the server and open Dashboard. An error state appears with **Try Again**. Start the server and click it. Data loads.
- Unknown URL → **404** page. Forbidden → **403** page.

**5.3 Responsive** (DevTools device toolbar at 375, 768 and 1280 px)
- ≥ 1024 px: full top navigation.
- < 1024 px: hamburger drawer. < 768 px: a bottom tab bar as well.
- Tables turn into card lists below 768 px. Dialogs (reject / send back) are full screen.
- Every button, input and link has a tap target of at least 44 × 44 px. No horizontal overflow at any width.

**5.4 Form validation**
- Required fields show an error on blur and on submit. Submit buttons stay disabled until the form is valid.
- Password fields everywhere (login, register, confirm) have Show/Hide.
- Registration shows "Checking email availability…" while checking.
- Server-side field errors appear against the matching field (e.g. register with a taken email in a race, or an overlapping leave on the date fields).

---

## Dark mode and visual check
Toggle the moon/sun button in the top bar on Login, Register, Dashboard, My Requests, a Request Detail page and the 403/404 pages. All surfaces, badges and inputs should stay readable. The initial theme follows the OS setting until you choose one.

## Automated checks
```bash
cd server && npx jest --runInBand --coverage
cd client && npx jest --coverage
```
