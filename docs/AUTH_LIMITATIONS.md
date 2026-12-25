# Sign-in: known limits and future work

## Before the next deployment: `PROXY_SHARED_SECRET`

Sign-in, registration and session renewal reach the backend through the website's server. Set the same long random value as `PROXY_SHARED_SECRET` on Vercel and on Render, then deploy both. The backend then counts attempts per visitor.

- Until it is set on both sides, visitors share the limits: 10 sign-ins and 30 renewals per 15 minutes, 5 registrations per hour.
- Never give it a `NEXT_PUBLIC_` prefix. Such values are visible in the browser.
- Counters live in the memory of one backend process and start again when it restarts.

The public demo assistant's limit does not use this setting. On Render its visitor address comes from `X-Forwarded-For`, which a direct caller may be able to choose.

## Registration can still show that an address has an account

The answer no longer says so, but a used address is refused and a new one is signed in at once. Only email confirmation can hide the difference: the answer would always be "Check your email". The limit on registrations slows guessing down.

## Password reset (not built)

There is no reset, and no page offers one. It needs a real email provider. It should have:

1. `POST /auth/password-reset`, which always gives the same answer and has its own limit.
2. A random token, of which only the hash is stored. It works once, for about 30 minutes, and is carried after `#` in the link, as invitations do.
3. A page for the new password, with the same rules as registration. Saving it ends every session of the account.
4. "Forgot password?" on the sign-in page, only once all of this works.
