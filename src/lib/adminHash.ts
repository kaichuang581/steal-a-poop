/**
 * SHA-256 of the admin password. Never write the password itself into the repo (not in tests either; they set their own
 * hash). No imports, so the game server can read it too (server/adminProof.ts). The password is under 200 characters
 * (the server's limit for a proof).
 *
 * History: an early password was written into the repo and could be read from git history, which let anyone wear the
 * admin avatars in rooms; on 2026-11-28 it became a long random one. On 2026-12-03 Brian chose a new password himself
 * ("change the admin password to ..."), a short phrase he can remember. This hash ships in the page, so a short
 * password can be guessed against it; he was told, and what it guards is cosmetic (the admin panel on a device and
 * the admin avatars in rooms). A device unlocked before the change stays unlocked, but the server refuses its admin
 * avatar until it is locked and unlocked once with the new password (the stored proof is the old one).
 */
export const ADMIN_HASH = '4303a4957aae4dbf0d0c392f5e0bb4690b8b8be1f032f07d5692b960c8248f90';
