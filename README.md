# CampusFix: Campus Service Request Hub

CSE362c / CSE5531, Fall 2026. Students and staff use CampusFix to report broken equipment and facilities on campus (air conditioning, projectors, lab computers, Wi-Fi, lighting). Facilities staff then move each request through **Open → In Progress → Resolved** and add a resolution note.

## Stack

| Layer | Technology |
|---|---|
| Front end | Semantic HTML, responsive CSS, vanilla JS modules (`state`, `api`, `render`, `events`) |
| Server/API | Node.js + Express 5, JSON REST, central error handler |
| Data | SQLite via `better-sqlite3`, with a schema file and seed data. Stored in `data/campusfix.db` |
| Tests | Node test runner (unit + API), Playwright (end-to-end) |

## Getting started

Requires Node.js 20 or newer.

```powershell
npm install
```

```powershell
npm start
```

Then open http://localhost:3000. The first start creates and seeds the database. To reset it to the sample data at any time:

```powershell
npm run seed
```

### Demo accounts

There is no university SSO (it is out of scope), so the login page offers two demo accounts:

| Role | Email | Password |
|---|---|---|
| Student | student@campus.test | student123 |
| Staff | staff@campus.test | staff123 |

Anyone can browse requests. You must be signed in to submit one, and only staff can change a status or delete a request.

## API

| Method | Route | Who | Responses |
|---|---|---|---|
| GET | `/api/meta` | anyone | 200: allowed categories, buildings, priorities, statuses, transitions |
| GET | `/api/requests?q=&status=&category=&building=` | anyone | 200 `{count, items}`; 400 unknown filter value |
| GET | `/api/requests/:id` | anyone | 200; 404 |
| POST | `/api/requests` | signed in | 201 (+ `Location`); 400 with field `errors`; 401 |
| PATCH | `/api/requests/:id/status` `{status, note}` | staff | 200; 400; 401; 403 student; 404; 409 invalid transition / resolved |
| DELETE | `/api/requests/:id` | staff | 204; 401; 403; 404 |
| POST | `/api/auth/login` `{email, password}` | anyone | 200 + session cookie; 400; 401; 429 too many attempts |
| POST | `/api/auth/logout` | anyone | 204 |
| GET | `/api/auth/me` | anyone | 200 `{user}` (null when signed out) |

### Validation rules (server side, checked before anything is written)

- **title**: 5–100 characters, after trimming
- **description**: 10–1000 characters
- **category / building / priority**: must come from the allowed lists in `src/constants.js`
- **room**: required, at most 20 characters, letters/numbers/space/`.`/`-`/`/` only
- Text containing HTML or script tags is rejected
- Invalid input gets a **400** with field-level messages: `{ "error": "...", "errors": { "title": "..." } }`

### Business rules (J3)

- Status only moves forward one step: Open → In Progress → Resolved. Jumping from Open to Resolved is a **409**.
- Resolving requires a resolution note of 5–1000 characters.
- A Resolved request cannot be changed again (**409**).
- The role check happens on the server, so a student calling the API directly still gets a **403**.

## Security controls

- Parameterised SQL everywhere. LIKE wildcards in searches are escaped.
- Passwords are hashed with scrypt and a per-user salt. Session tokens are random, and only their SHA-256 hash is stored.
- The session cookie is `HttpOnly` and `SameSite=Strict`. Mutating calls must be `application/json`, which a cross-site form cannot send (CSRF).
- Helmet security headers, including a strict Content-Security-Policy (`script-src 'self'`, no inline scripts).
- Output is rendered with `textContent` only, never `innerHTML` (XSS).
- Request bodies are limited to 10 KB. Login attempts are rate-limited per IP.
- Errors are returned as JSON without stack traces.

## Tests

```powershell
npm test
```

This runs 45 unit and API tests. They cover the J1 filters against a direct DB query, J2 valid and invalid inputs (empty title, bad category, overlong description, script tag), the J3 status codes 200/400/401/403/404/409, staff-only delete, auth and security headers, and persistence across a restart.

```powershell
npm run test:e2e
```

This runs the Playwright end-to-end journey (J1 → J2 → J3 in a real browser), the responsive layout check and an XSS check. It uses the installed Microsoft Edge by default. To use another browser, set `PW_CHANNEL`, for example `$env:PW_CHANNEL='chrome'`.

## Collecting evidence

- **Client state (J1):** in the browser console, `window.campusfix.state` shows the current filters and items. Compare `state.items.length` with `document.querySelectorAll('#requests-body tr').length`.
- **Direct database queries:**
  ```powershell
  npm run db -- --status Open --q projector
  ```
  ```powershell
  npm run db -- 11
  ```
- **Persistence:** submit a request, stop the server (Ctrl+C), run `npm start` again, and reload. The request is still there.
- **HTTP:** use the browser DevTools Network tab, or for example:
  ```powershell
  curl.exe -i "http://localhost:3000/api/requests?status=Open&q=projector"
  ```

## Project layout

```
db/schema.sql          database schema
db/seed-data.js        demo users and sample requests
src/server.js          entry point (PORT, DB_FILE env vars)
src/app.js             Express app, security headers, routing
src/auth.js            sessions, login/logout, role checks
src/routes/requests.js J1/J2/J3 REST routes
src/validation.js      server-side validation
src/constants.js       allowed values and status transitions
src/errors.js          HttpError + central error handler
public/                front end (index.html, css/, js/)
scripts/               seed + DB inspection scripts
tests/unit, tests/api  Node test runner tests
tests/e2e              Playwright tests
```
