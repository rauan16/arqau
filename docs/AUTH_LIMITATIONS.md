# Sign-in: known limits and future work

## Before the next deployment: `PROXY_SHARED_SECRET`

Sign-in, registration and session renewal reach the backend through the website's server. Set the same long random value as `PROXY_SHARED_SECRET` on Vercel and on Render, then deploy both. The backend then counts attempts per visitor.

- Until it is set on both sides, visitors share the limits: 10 sign-ins and 30 renewals per 15 minutes, 5 registrations, 20 waitlist requests and 30 new demos per hour.
- Never give it a `NEXT_PUBLIC_` prefix. Such values are visible in the browser.
- Counters live in the memory of one backend process and start again when it restarts.

## The public demo

Each visitor of `/demo` gets a private sample company with ordinary accounts and ordinary rights (`backend/app/services/demo_service.py`). It is switched on by `DEMO_ENABLED`, which is off in production unless set; `render.yaml` sets it.

- A copy lasts 24 hours and is deleted when a later visitor opens a demo. There is no global reset.
- At most 300 copies run at a time. A running copy is never ended to make room: when all places are taken, a new visitor is asked to come back later. Without `PROXY_SHARED_SECRET` a single caller may be able to take every place for a day, so set it before the demo is public.
- 30 new copies per visitor and hour, 120 role changes per copy and hour.
- Model answers: the accounts of a copy share the hourly budget of one person, and all demos together get 200 calls an hour. After that, answers are calculated.
- A person signed in to a real account must sign out to open the demo. Demo addresses end in `@demo.invalid`, have no password and cannot be invited.

## Early access: registration by invitation only

`/signup` collects an email for the waitlist (`waitlist_entries`). An account can be created only at `/invite/register`, with a valid open invitation and its own email. The backend checks this; `REGISTRATION_OPEN=true` lifts it.

- The API can only add an address. Nothing reads the list, so look at the table in the database.
- A repeated address gets the same answer as a new one and adds no row.
- No email is sent, neither to the visitor nor to the team.

## Registration can still show that an address has an account

The answer no longer says so, but a used address is refused and a new one is signed in at once. Only email confirmation can hide the difference: the answer would always be "Check your email". The limit on registrations slows guessing down.

## Password reset (not built)

There is no reset, and no page offers one. It needs a real email provider. It should have:

1. `POST /auth/password-reset`, which always gives the same answer and has its own limit.
2. A random token, of which only the hash is stored. It works once, for about 30 minutes, and is carried after `#` in the link, as invitations do.
3. A page for the new password, with the same rules as registration. Saving it ends every session of the account.
4. "Forgot password?" on the sign-in page, only once all of this works.
