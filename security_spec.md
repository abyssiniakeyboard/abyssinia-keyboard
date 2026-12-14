# Security Specification — Abyssinia Keyboard

## Data Invariants
1. `/site/release`, `/site/content`, and `/site/shots` are publicly readable via single-document `get`, with collection listing disabled.
2. Only a verified admin whose email is `abyssiniakeyboard@gmail.com` or `natanimplus@gmail.com` (`request.auth.token.email_verified == true`) can write to `/site/*`.
3. `/stats/downloads` is readable only by verified admins. Public visitors may only create with `count == 1` or update by `count == existing().count + 1` with no extra fields.
