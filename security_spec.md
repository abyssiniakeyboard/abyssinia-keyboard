# Security Specification — Abyssinia Keyboard

## Data Invariants
1. `/site/release`, `/site/content`, and `/site/shots` are publicly readable via single-document `get`, with collection listing disabled.
2. Only an authenticated, email-verified user (`request.auth.token.email_verified == true`) whose email is in `['abyssiniakeyboard@gmail.com', 'natanimplus@gmail.com']` can create or update `/site/*`. Document deletion is blocked (`allow delete: if false;`).
3. All external URLs (`apkUrl`, `heroImage`, `images[*]`, `themes[*].previewImage`) must be valid `https://` URLs up to 600 characters (empty string allowed only for optional fields). All theme color fields must match `#RRGGBB`.
4. `/stats/downloads` is readable only by verified admins. Public visitors may only create with `count == 1` or update by `count == existing().count + 1` with no extra fields.
5. Any undefined collections or document paths are denied by default (`match /{document=**} { allow read, write: if false; }`).
