# Les Spurs 2027 · Shared operations calendar

The calendar is now a shared application: everyone with the normal URL can read it, while staff with the shared admin username and password can create, edit, and delete events and manage streams. Server-side checks protect every write. The role selector and automatic fictional schedule are removed.

## Vercel setup before going live

Keep the existing Vercel project connected to this repository. Deploy this change to a preview first, using a separate preview database.

1. Connect a PostgreSQL database and obtain its pooled connection URL. Put it in the **server** environment variable `DATABASE_URL`; use your provider's TLS configuration with certificate verification enabled. Do not use Vercel's ephemeral filesystem as a database.
2. Choose your admin username. Generate a password hash locally with `npm run password:hash`. Password entry is hidden; use at least 14 characters, preferably a password-manager-generated passphrase. The tool prints a hash, not the password.
3. Set these Vercel environment variables, then redeploy:

| Variable              | Value                                                                                  |
| --------------------- | -------------------------------------------------------------------------------------- |
| `DATABASE_URL`        | PostgreSQL pooled URL                                                                  |
| `APP_ORIGIN`          | Exact HTTPS origin users will open, currently `https://2627-paris-calendar.vercel.app` |
| `ADMIN_USERNAME`      | The shared administrator username you chose                                            |
| `ADMIN_PASSWORD_HASH` | Full `scrypt:...` output from the hash helper                                          |

Use independent credentials and database URLs for Preview and Production. `APP_ORIGIN` must match the preview's exact origin to sign in there. None of these values belong in `VITE_*` variables, source control, issue comments, or pull requests. Missing configuration fails closed with a setup message; there is no default password.

4. The first API request creates the four application tables and the default streams. The database role needs permission to create tables initially and to read/write those tables thereafter. Initial events are **empty**. The Emergency tab reads its contacts from `src/components/EmergencyNumbers.tsx`.
5. Verify a read-only browser, admin sign-in, creating an event, viewing it from a second browser, editing, logout, stream management, and the Emergency tab’s phone links without dialing on the preview. Use the backup and restore features of your PostgreSQL provider before operational use.
6. Promote only after the preview is verified and Production environment variables are set. The GitHub pull request does not itself configure your database, choose a production password, or merge/deploy to production.

A future **redirect** from a Spurs.com URL can point to the Vercel URL. Since a redirect leaves the app running on the Vercel origin, `APP_ORIGIN` remains the Vercel origin. If the app is later served under a custom domain instead, change `APP_ORIGIN` to that origin and redeploy. No Spurs.com DNS or routing changes are included here.

## Local setup

Requires Node.js 22.12+ and npm.

```sh
npm ci
npm run setup:local
npm run dev
```

Open http://127.0.0.1:5174. The setup script creates an ignored `.env.local` and private `.local/admin-access.txt` file containing a generated **local** admin username/password and hash. It never overwrites existing setup files or prints credentials into logs. You may instead copy `.env.example` to `.env.local`, choose your credentials, and generate a hash yourself.

Without `DATABASE_URL`, local development uses persistent embedded PostgreSQL in `.local/calendar`. This embedded database is development-only. Production requires external PostgreSQL. The API binds to 127.0.0.1:3001 and Vite proxies requests to it. Port 5174 avoids colliding with the earlier prototype on port 5173. Local setup credentials do not automatically configure Vercel.

```sh
npm run typecheck
npm test
npx playwright install chromium
npm run test:browser
npm run build
```

Browser tests start an isolated in-memory PostgreSQL database and disposable test credentials. They do not use `.env.local` credentials or a live database. CI runs these checks on pull requests. No automatic production deployment workflow is added.

## Behavior and access

- Normal URL: publicly readable calendar. This is intentionally not a private staff-only viewing portal. Do not add private medical, passport, personal, or other restricted information to a public calendar.
- Admin access: one shared account as requested. Passwords use salted scrypt (N=32768, r=8, p=3), and sessions expire after eight hours. Session tokens are hashed in the database and sent in HttpOnly, Secure, SameSite=Strict cookies in production.
- Changing the username or password hash invalidates existing sessions after the new configuration is deployed. Logout invalidates that browser's session. No password is stored in localStorage. A shared account does not identify which individual staff member made a change.
- Every write requires an admin session, an exact allowed Origin, and a CSRF token. Login attempts are throttled in PostgreSQL across server instances (20 attempts / 15 minutes; a valid login resets the counter). There is no public account registration or password-recovery email flow. Reset the configured credential hash through Vercel if needed.
- Database revisions reject stale writes with a conflict message instead of silently overwriting someone else's update. The editor stays open when a save fails. Reload the latest shared state and reapply changes after a conflict.
- Browsers refresh shared changes every 30 seconds and on returning to the tab, while event/stream/admin panels are closed. Edits appear immediately after the server confirms a save. The shared audit table records sign-ins and successful calendar revisions without storing passwords or session cookies.
- Today uses the live clock and Paris date. Dates and months are no longer hard-coded to the fictional January week. Event time zones and secondary Central Time remain supported.
- The Emergency tab shows public emergency services, U.S. embassy numbers and Spurs Security. Legacy emergency sections remain in stored calendar data for compatibility and are no longer displayed. Offline access is not implemented.
- Existing browser-only demo data is not imported automatically. Fictional fixtures remain in test/source history but are not loaded into the operational calendar or client entrypoint.

## Files to review

- `server/handler.ts`: read access, login/logout, session/CSRF checks, validation, revision control, persistence.
- `server/database.ts`: PostgreSQL schema and initial empty calendar.
- `src/shared.ts`: shared server/client input validation.
- `api/calendar.ts`, `vercel.json`: Vercel API entrypoint and response headers.
- `src/App.tsx`, `src/api.ts`: shared loading/saving, read-only visitor state, admin session UI.
- `server/handler.test.ts`, `tests/shared-calendar.spec.ts`: authorization, persistence, conflicts, and browser regression checks.

The existing supplied Les Spurs artwork and Fixture/Karu fonts are retained. Their rights remain with their respective owners; this repository grants no reuse rights.

## Remaining operational work

Configure Vercel/PostgreSQL and your chosen credentials, enter approved events and verify emergency contacts, verify the preview against your actual hosted database, and set up database backups. The Spurs.com redirect requires whoever manages that site. Physical iPhone/VoiceOver testing, individual staff accounts/MFA, individual audit attribution, offline availability, and full recurrence-series editing are not implemented by this change. No production-readiness certification is implied by the test suite.

## Calendar usability and Home Screen access

Operational text uses the device’s system font; Fixture is retained in the brand header. New phone visitors open Agenda, while desktop visitors open Week. Date, view (with Month reopening as Week), search, selected categories, Central Time preference, and week spacing are remembered on the current browser/device. Clear filters removes both category and text filters. Opening an event retains the underlying calendar state.

Week uses a fixed time gutter, sticky day headers, selected-day highlighting, and Comfortable/Compact spacing. Short events reserve room for start time and title; visible minimum heights are included in overlap lanes to keep adjacent short events clickable. The grid expands for early/late events and includes all-day events. All views label non-confirmed statuses in text. Event times include their zone; optional Central Time includes its own date when it differs from the event-local date.

Staff can select **Save to Home Screen** (or **Save app** on phones) for iPhone instructions. In Safari, use Share → Add to Home Screen → Add, keeping Open as Web App enabled when offered. `public/manifest.webmanifest` supplies the standalone app name and launch URL, and `public/apple-touch-icon.png` supplies the iPhone tile using the existing Les Spurs primary logo on an opaque dark background. The 192px/512px icons and favicon derive from that same supplied artwork. Installation is a browser action; the website cannot add itself to an iPhone Home Screen. No offline cache or notifications are added. Real-device icon appearance and standalone behavior still need an iPhone check after deployment.

Browser regression checks use isolated ports 5185 (frontend) and 3002 (test API), leaving the ordinary local server at 5174/3001 available. The suite includes automated accessibility and contrast checks using axe. `CALENDAR_PORT` and `API_PORT` can override development ports.

Event details keep their Close control and Back to calendar button outside the scrolling content, with iPhone Home Screen safe-area padding. The mobile navigation regression also runs in WebKit with `npx playwright install webkit` followed by `npm run test:browser -- --browser=webkit tests/event-navigation.spec.ts`.

Home Screen installs use **GG Calendar** as both the full and compact suggested name. Selecting Week opens January 10–16. Week browsing and date selection use complete Sunday–Saturday weeks; adjacent December/February dates are shown at month boundaries, with out-of-trip day buttons disabled. The other views keep their January bounds.

Opening or selecting Agenda defaults to January 10 before the trip and the current Paris date from January 10 onward (capped at January 31). Explicit date selection and day navigation still allow browsing other dates, and opening an event preserves that selection. Reopening Agenda resets its date while retaining filters and display preferences.

The phone Calendar tab opens Week at January 10–16. Fresh desktop visits default to Week; a saved Month view also reopens as Week so the calendar starts with the trip schedule. Month remains available in the view selector.

## Notifications

Open the bell for the public inbox. On iPhone, open GG Calendar from the Home Screen before enabling push. Push is optional. The bell tracks unread messages on this device. The calendar is public, so leave private travel details out of announcements and lock screen text.

Admins can open Manage notifications in settings or use the bell. Compose sends to all subscribed devices regardless of filters and posts to the inbox. Select Daily briefing to schedule one message per chosen date, defaulting to tomorrow at 7 AM Paris time. Scheduled messages can be canceled. Use Test this device to send a private test after opting in. Accepted counts indicate acceptance by a push provider, not receipt or acknowledgment. Keep established emergency channels in service.

Event alerts and 15, 30 or 60 minute reminders are opt-in. A reminder is removed if the event is canceled, deleted, converted to all-day or moved. Choose another reminder when changing the time. A new reminder replaces the pending one.

The first notification request creates the application’s Web Push keys in PostgreSQL. Keep that database private and backed up. A new key pair requires devices to subscribe again. Vercel Queues runs the delivery worker even with no viewers connected. Each deployment checks the queue using a silent probe. The notices API returns queueReady once the callback succeeds. The local dev server processes due messages when the inbox refreshes. Use the isolated Playwright test database for test broadcasts. Never point a preview or browser test at production data.
