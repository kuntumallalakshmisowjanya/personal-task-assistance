# TaskPilot AI — Your Personal Assistant for Smarter Planning

TaskPilot AI is a responsive Flask + SQLite task and calendar planner. It includes a working dashboard, task management, calendar views, an assistant, account registration and login, and optional Gemini and Google Calendar integrations.

**Every task or event create, edit, completion, reopening, or deletion is first saved as a short-lived proposal.** The app changes local data only after the signed-in user confirms that proposal. Cancelling or closing the confirmation discards it. Confirmed calendar events are synced to Google Calendar when an account is connected.

## Requirements

- Python 3.10 or later
- pip
- Optional: Google Gemini API key
- Optional: Google OAuth 2.0 web application credentials with the Calendar API enabled

## Run locally

From the project directory:

```powershell
py -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
Copy-Item .env.example .env
```

Set a private `SECRET_KEY` in `.env`. Gemini and Google credentials can be left blank; the core application works without either service. Then start the app:

```powershell
python app.py
```

Open [http://127.0.0.1:5000](http://127.0.0.1:5000).

On first run the SQLite database is created automatically at `instance/tasks.db`, and a small demonstration workspace is seeded:

- Email: `demo@example.com`
- Password: `demo1234`

Use the demo account for a local walkthrough only. For a real workspace, create an account from the sign-in page. The demo credentials are not intended for deployment.

For a production-like local WSGI server, install the declared dependencies and use:

```powershell
waitress-serve --listen=127.0.0.1:5000 app:app
```

## Features

- Dashboard totals, completion percentage, overdue tasks, upcoming schedule, and productivity progress.
- Create, edit, search, filter, complete, reopen, and delete tasks with priority, category, description, and due date.
- Calendar month, week, and day modes; create, edit, and delete events with time and reminder options.
- Automatic overlap detection for proposed events, shown before confirmation.
- Assistant requests for task lookups, priority sorting, and natural-language task/event proposals.
- An optional Gemini-powered assistant. The model can suggest a proposal but cannot bypass confirmation or call any mutation endpoint. Without a Gemini key, local commands can list and prioritize tasks, draft task/event proposals, and find open workday slots.
- Optional Google Calendar OAuth. Calendar insert/update/delete calls are made only after the corresponding local proposal is confirmed.
- Light/dark theme, responsive layout, and browser-local assistant conversation history.

## Gemini setup (optional)

Set `GEMINI_API_KEY` in `.env`; optionally adjust `GEMINI_MODEL`. The key stays on the server and is never sent to the browser. The assistant uses a local parser for basic task/event commands when the key is absent. If the Gemini service fails, the UI reports an error instead of silently treating the request as successful.

The assistant’s proposal is validated by the Flask server and inserted into `pending_actions`; it does not directly write tasks or events.

## Google Calendar setup (optional)

1. In Google Cloud Console, create or select a project, enable the Google Calendar API, and configure the OAuth consent screen.
2. Create an OAuth client ID of type **Web application**.
3. Add `http://127.0.0.1:5000/api/calendar/google/callback` as an authorized redirect URI for local development.
4. Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_REDIRECT_URI` in `.env`.
5. Restart the app, sign in, and use **Settings → Connect Google Calendar**.

Use HTTPS and an HTTPS redirect URI in deployed environments. Store secrets in the hosting platform’s secret manager, set `COOKIE_SECURE=true`, and use a strong, stable `SECRET_KEY` (Google credentials are encrypted at rest using this key). Protect the database and backups accordingly; rotating the secret key requires users to reconnect Google Calendar.

## API overview

All JSON mutation endpoints require the session’s `X-CSRF-Token` header. The browser obtains the token from `/api/me`.

| Endpoint | Purpose |
|---|---|
| `POST /api/auth/register` | Create an account |
| `POST /api/auth/login` / `POST /api/auth/logout` | Start/end a session |
| `GET /api/me` | User, dashboard, tasks, events, pending proposals, CSRF token |
| `POST /api/actions` | Validate and stage a create/update/delete proposal |
| `POST /api/actions/<id>/confirm` | Execute a pending proposal |
| `POST /api/actions/<id>/cancel` | Discard a pending proposal |
| `POST /api/assistant` | Get a response and optionally stage a proposal |
| `/api/calendar/google/*` | OAuth connection, status, and disconnect |

Pending actions expire after 30 minutes. Records and actions are scoped to the authenticated user. Passwords are stored as Werkzeug password hashes; sessions use HTTP-only, SameSite cookies.

## Project layout

```text
app.py                 Flask routes, validation, assistant, OAuth and confirmation workflow
db.py                  SQLite schema, connection helper and demo seed data
index.html             Standalone GitHub Pages browser-only app
pages.css              Styles for the GitHub Pages app
pages.js               Browser-only interactions and local storage
app.html               Flask application shell and sign-in view
app.js                 Browser UI and API interactions
styles.css             Responsive light/dark visual system
deploy/aws/            AWS Lightsail Ubuntu provisioning script
render.yaml            Render Blueprint for GitHub-connected deployment
.github/workflows/     GitHub Pages deployment workflow
docs/                  GitHub Pages browser-only demo
requirements.txt       Runtime dependencies
.env.example           Environment variable template
```

### Deploy from GitHub with Render

GitHub stores the source code; Render runs the Flask backend and database-backed app. To deploy:

1. Sign in to [Render](https://render.com/) and connect your GitHub account if prompted.
2. Select **New → Blueprint**, then choose `kuntumallalakshmisowjanya/personal-task-assistance`.
3. Review the services and charges before confirming. The Blueprint uses a Starter web service plus a 1 GB persistent disk because SQLite data must survive restarts and deployments.
4. Deploy the Blueprint. Render builds from `requirements.txt`, generates a private `SECRET_KEY`, disables demo data, and provides an HTTPS URL when the service is ready.
5. To enable Gemini, add `GEMINI_API_KEY` under the service’s Environment settings in Render. For Google Calendar, add `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, and `GOOGLE_REDIRECT_URI=https://YOUR-SERVICE.onrender.com/api/calendar/google/callback`, then register that exact callback URL in Google Cloud Console.

The SQLite database is stored on the persistent disk at `/var/data/tasks.db`. Keep the disk attached when updating or redeploying the service. Back it up before changing plans, disk settings, or deleting the Render service. Review Render’s current plan and disk pricing before deployment.

### GitHub Pages static demo

GitHub Pages hosts only static files. This project’s Flask backend, SQLite database, user accounts, Gemini assistant, and Google Calendar integrations cannot run on Pages. Browser-only demos are provided in the repository root and `docs/`; their sample tasks, events, and conversations are saved only in the visitor’s browser. The Pages landing screen is a visual sign-in preview only: sign-in does not authenticate users, and submitted form values are not sent or saved. Choose **Continue to browser demo** to use the static demo.

To publish the `docs/` demo through the workflow, open the repository’s **Settings → Pages** and choose **GitHub Actions** as the deployment source. The root files also include the same visual-only sign-in preview for repositories publishing from the root branch. GitHub displays the published URL in **Settings → Pages** and in the workflow deployment environment. The expected project URL is `https://kuntumallalakshmisowjanya.github.io/personal-task-assistance/`.

## Deployment notes

The app is WSGI-compatible (`app:app`) and can be deployed behind an AWS load balancer with a production WSGI server. For multiple instances, use shared durable storage for SQLite only if the deployment topology supports SQLite locking; otherwise migrate the database to a managed relational service before scaling horizontally. Configure TLS, a stable secret key, secure cookies, a durable database path, backups, and OAuth redirect URLs for the deployed hostname. Do not commit `.env` or database files.

### AWS Lightsail single-instance deployment

The supplied setup script deploys the current public `main` branch to an Ubuntu Lightsail instance. It uses Nginx and Waitress, keeps SQLite data in `/var/lib/taskpilot/tasks.db`, and disables the public demo account. It is intended for a small, single-instance deployment; make Lightsail snapshots and do not scale this SQLite setup horizontally.

1. Create an Ubuntu 24.04 Lightsail instance and choose a plan after reviewing current AWS pricing for your region. Add a Lightsail static IP and attach it to the instance. Register a domain and point its DNS A record at that static IP.
2. In the Lightsail networking tab, allow inbound TCP ports 22 (SSH, restrict the source to your IP if possible), 80 (HTTP), and 443 (HTTPS).
3. Connect to the instance over SSH, then run:

   ```bash
   sudo apt-get update
   sudo apt-get install -y git
   git clone --branch main https://github.com/kuntumallalakshmisowjanya/personal-task-assistance.git
   cd personal-task-assistance
   sudo bash deploy/aws/setup-lightsail-ubuntu.sh your-domain.example
   ```

4. After DNS has propagated, enable TLS: `sudo certbot --nginx --redirect -d your-domain.example`. The setup enables secure cookies, so sign-in is intended to be used over HTTPS; do not create or use accounts over plain HTTP. The deployment sets `SEED_DEMO_DATA=false`, so it will not create the shared demo login.
5. To enable Gemini, edit `/etc/taskpilot/taskpilot.env` on the instance, set `GEMINI_API_KEY`, then run `sudo systemctl restart taskpilot`. Never commit API keys.
6. For Google Calendar, set `GOOGLE_REDIRECT_URI=https://your-domain.example/api/calendar/google/callback` in `/etc/taskpilot/taskpilot.env`, restart TaskPilot, and register that exact HTTPS redirect URI in Google Cloud Console.

To deploy an update, SSH into the instance and run:

```bash
cd /opt/taskpilot
sudo -u taskpilot git pull --ff-only
sudo -u taskpilot .venv/bin/pip install -r requirements.txt
sudo systemctl restart taskpilot
sudo systemctl status taskpilot --no-pager
```

The database and application secrets are outside the Git checkout and survive code updates. Back up `/var/lib/taskpilot` and `/etc/taskpilot/taskpilot.env` securely. The instance and any snapshots incur AWS charges; check current pricing and set a budget alert in AWS before provisioning.

## Tests

Run the standard-library tests with:

```powershell
python -m unittest discover -s tests -v
```
