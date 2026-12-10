# Three-tier access rollout

Administrator remains the only management role. Guest Master and Guest Junior must remain read-only except manual diary creation when authorized. Preserve protected accounts and current users.

## Implementation requirements

- Keep user_roles as the authoritative write authorization source. Store guest tier and explicit screen allowlist in protected server-managed account settings, never user metadata.
- Migrate existing guests to Master with their current operational access preserved; new Junior accounts default to no access until approved. Master permissions remain customizable.
- Attach the tier and allowlist to single-use invitation records; consume atomically with the existing signup trigger. Do not allow invite metadata to choose permissions.
- Replace existing role-only account management with an atomic admin-authorized update of tier and screen grants. Preserve protected-account guards.
- Filter desktop/mobile menus, guard all routes before mounting screens, handle unauthorized direct URLs and refresh permissions on session changes.
- Map each screen to actual table, view, storage and RPC dependencies. A screen allowlist alone cannot enforce confidentiality: shared tables can expose salary or attendance columns via other screens. For overlapping data use restricted projections or server-side endpoints and revoke unrestricted direct grants for restricted accounts. Enforce the diary exception in RLS.
- Verify all security-definer RPCs, views and storage paths; fail closed on unknown permissions.
- Test each profile, invitation consumption, revoked access, direct REST queries, cross-screen data leakage, protected account, and existing admin login against a staging database before enabling.

This document is a rollout specification only, not an active permissions implementation. Do not enable partial UI-only restrictions in production.
