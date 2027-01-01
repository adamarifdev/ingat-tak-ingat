# Ingat Tak Ingat

## Privacy boundary

Players sign in with a permanent username and password. Supabase Auth stores credentials and issues sessions. The registration function uses an internal, non-deliverable alias and an administrator-set username. Save your password because email recovery is unavailable. The app sends a bearer token to a same-origin Vercel route. Supabase validates the JWT. A restricted PostgreSQL RPC checks a server-only random capability, the live, approved password session and assigned username. Only the registration Edge Function uses the built-in service credential, after verifying the server capability and redeeming a one-use grant. The only public table contains room revisions, readable by seated players through RLS. Realtime delivers revision notifications. A periodic sync also covers missed messages. Never put cards in broadcast, presence, logs, caches, analytics or local storage.

## Data and concurrency

Private tables store profiles, join limits, rooms (code, revision, state JSON, expiration), membership and heartbeat, and a permanent per-player result ledger. A room has a UUID separate from its reusable four-digit code. Only the server reads raw state. A move carries a room ID and revision. The server validates its kind, actor, phase and parameters, computes a new state, and commits by revision under a row lock. Membership, game results and change notifications commit in the same transaction. Stale plays must refresh. A unique game/player key protects the ledger. Stats derive from that ledger, including the last game per set. The response is a fresh allowlist projection. The client can never submit state, outcomes or scores.

## Lifecycle

Lobby → private two-card selections and independent server deadlines → random start → draw or eligible knock → holding → replace, match, discard or targeted power → next turn. A direct King discard returns to draw without ending the turn. A private peek blocks progression until expiry. A knock marks the seat at which to stop. Zero cards ends play immediately. Results → fresh deal or final set standings → lobby. Server time gates every transition on reads as well as writes. No background worker is required.

## Table rules

All selected cards and the draw are discarded in selection order on a mistake. Append two hidden cards total, or as many as remain. Empty stock ends play after the action. Zero-card bonus requires successful elimination. Equal scores use dense ranks, including shared wins. Powers require a direct discard from the hidden pile. There is no per-turn disconnect timeout. Party creation and joins reclaim abandoned rooms after a week without any active seat. A peek lasts three seconds. There is no turn clock.

## Deployment and verification

Use a dedicated Supabase project. Apply supabase/001_game.sql with a database owner, then insert a single SHA-256 digest of the high-entropy GAME_CAPABILITY server secret into iti.guard, as bytea. Never use the plaintext secret in migration files. Set both public Supabase variables from .env.example and configure GAME_CAPABILITY only in the Vercel production environment. Set the Auth site URL and allowed redirect to the deployed origin with a trailing slash. Apply numbered SQL files 002 through 008 in order. Deploy both files in supabase/functions/register-player with verify_jwt disabled and deploy the matching web release before applying 009 once. That migration preserves current sessions and retires the old login gate. Apply 010_private_tester.sql to isolate the reserved test account from online play, rankings, public profiles and social features. Enable email/password authentication for internal aliases. Keep GAME_CAPABILITY stable and backed up securely, since it determines the aliases. Changing it requires migrating account identifiers. Redeploy after setting public variables.

Run npm ci, npm run check, npm test and npm run build. Tests use temporary PostgreSQL with synthetic identities. Test real password login and Realtime with two player accounts before inviting friends. A client can record information it has already been authorized to see. No server can prevent screenshots or collusion. Custom punishments are filtered for common unsafe phrases and need human judgment.


## Account protection

Create a Managed Turnstile widget for ingat-tak-ingat.vercel.app and set NEXT_PUBLIC_TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY in Vercel Production. Keep the secret server-side. Redeploy the app after changing keys. Without verification, registration and challenged logins fail closed. Normal logins and session refresh do not require the widget. Disable public and anonymous signup in Supabase Auth while retaining the email provider for the internal aliases. The database also checks each new account against a redeemed registration grant.

Supabase Auth remains a public identity service with its own limits. A new JWT alone cannot access the game. The Vercel account route must first approve its session ID. Keep the iti schema outside exposed API schemas and the service credential exclusively inside the Edge Function.

The private iti.security_events table contains hourly counts by event. Only gameplay review signals need a player UUID. Other counters use a zero UUID. Review rapid_wins and repeat_pair_wins against the ledger before drawing conclusions. They never ban players or change results. A request-driven sweep retains roughly 14 days of events and removes expired verification grants, rate limits and obsolete session approvals without a scheduled worker.
