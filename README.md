# QA POC Demo App

A small browser app with a Node.js backend for evaluating UI and API test tools. It uses only Node.js built-ins; there are no external packages or real user records. Task data is stored by the server in `qa-poc-data.json`.

## Run it

1. Install Node.js if needed.
2. Open a terminal in this folder.
3. Run `npm start`.
4. Open http://localhost:8000 in your browser.
5. Keep the terminal open while testing.

## Demo login

- Email: `qa@example.test`
- Password: `Demo123!`

These are fake demo credentials. Do not reuse them for real systems.

## Suggested UI test flow

1. Sign in with the demo account.
2. Add a task named `POC check 001`, owner `QA Tester`, priority `High`.
3. Confirm it appears with status `Open`.
4. Search for `POC check 001` and confirm it is the only matching task.
5. Change its status to `Done` and confirm the change.
6. Edit its title, then delete it and confirm it is no longer listed.

## API endpoints

All task endpoints require a successful login session cookie.

- `GET /api/health` — service status; no login required.
- `POST /api/login` — JSON `{ "email": "qa@example.test", "password": "Demo123!" }`.
- `POST /api/logout` — end the demo session.
- `GET /api/tasks` — read tasks.
- `POST /api/tasks` — create a task with `title`, `owner`, and `priority`.
- `PATCH /api/tasks/{id}` — update `title` or `status`.
- `DELETE /api/tasks/{id}` — delete a task.
- `POST /api/reset` — restore the two seeded tasks.

The API returns JSON and validates login, required fields, title length, priority, and status. The task JSON file survives server restarts; demo login sessions do not.

## Limits and safe use

This is a learning and tool-evaluation demo, not a production backend. Authentication uses one hard-coded demo account, and tasks are kept in a local JSON file rather than a database. Do not put patient, customer, or other sensitive information in this app. If you expose it with a temporary public tunnel, stop the tunnel after the test run.
