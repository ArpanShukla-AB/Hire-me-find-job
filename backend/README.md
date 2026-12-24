# JobPilot AI API

FastAPI service foundation. The health route confirms the API process is responding; it does not claim that PostgreSQL, Redis, Gmail, or AI providers are connected.

## Local development

Use Python 3.11 or newer, create and activate a virtual environment from the repository root, then install dependencies:

```bash
python -m venv .venv
source .venv/bin/activate
pip install -r backend/requirements.txt
cp .env.example .env
uvicorn app.main:app --reload --app-dir backend
```

The health endpoint is `http://localhost:8000/api/v1/health`; interactive API docs are at `http://localhost:8000/docs`.

The default mode is `demo`. Google OAuth can establish a signed session and store one encrypted Gmail connection. The dashboard starts a sync after the first successful connection and checks for updates on later visits. The first sync searches up to the configured maximum of 60 recent days; later requests use Gmail history. Matching message metadata is stored with extracted company, role, and status fields; message bodies and unrelated mail are not stored. Classification uses message headers and Gmail snippets and can leave a role or company unidentified when the message does not say clearly.

## Google OAuth connection

Set `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REDIRECT_URI`, `FRONTEND_APP_URL`, `GEMINI_API_KEY`, and a high-entropy `APP_SECRET_KEY` in `.env`. Register the exact redirect URI with Google. The requested scopes are `openid`, `email`, and `gmail.readonly`; Gmail passwords are never collected. Google may require adding the account as a test user while the OAuth app is in testing. The browser can check the connection at `/api/v1/auth/google/status` and disconnect it at `/api/v1/auth/google/disconnect`.

Apply the Gmail connection table migration before connecting an account:

```bash
alembic -c backend/alembic.ini upgrade head
```

The connection stores the Google subject, verified email, granted scopes, and an encrypted refresh token. Keep `APP_SECRET_KEY` stable and secret: changing it makes existing refresh tokens unreadable and invalidates signed sessions. `GEMINI_API_KEY` is used only on the backend to generate the reply body.

## User-triggered Gmail sync

Apply all migrations before syncing. `GET /api/v1/gmail/sync/status` returns the user's imported message count and last sync time. `POST /api/v1/gmail/sync` starts the initial 60-day search or an incremental Gmail history sync. `GET /api/v1/gmail/applications` returns deduplicated company/role records derived from relevant mail. `PATCH /api/v1/gmail/messages/{message_id}/correction` saves user overrides for company, role, and status; `POST /api/v1/gmail/messages/{message_id}/exclude` hides a message from email and application tracking. Apply migration `20261207_0004` before using these controls. Google history cursors can expire; when that happens, the endpoint safely performs a new bounded 60-day search. Bodies are fetched transiently only when displayed or when a user submits an AI follow-up; bodies and résumé contents are not stored. The follow-up endpoint `POST /api/v1/gmail/messages/{message_id}/follow-up` accepts JSON with `prompt` and explicit `consent: true`. It returns an editable draft for review without sending or creating a Gmail draft. Set `GEMINI_API_KEY` to enable generation with Gemini (default `GEMINI_MODEL=gemini-3.1-flash-lite`). Use a paid project approved for processing email. After consent, the prompt, subject and up to 18,000 characters of the selected email body are sent to Google through its OpenAI-compatible endpoint. Follow-ups are restricted to the latest tracked message in eligible conversations.
