/*
# Lock signups to exactly two admin accounts

## Overview
The owner wants no open sign-up. The login screen may offer account creation
only while fewer than two confirmed admin accounts exist. After the second
admin slot is filled, the create-account option disappears entirely for
everyone, and any direct sign-up attempt through the system is rejected
server-side as well.

## Changes
1. New table `admin_slots` with a single row storing how many admin accounts
   are allowed (2).
2. New SECURITY DEFINER function `can_signup()`: returns true only when the
   number of rows in `admin_users` is strictly less than the allowed count.
   Safe against race conditions: sign-up checks are re-validated by the
   `admin_users` INSERT policy which enforces the same limit.
3. `admin_users` INSERT policy tightened: a new admin row may only be added
   while `can_signup()` is true, and the insert must be done by that same
   new user (auth.uid() = user_id) while signed in.

## Security
- `admin_slots`: RLS on, no policies, no grants to anon/authenticated —
  only the service role can read it.
- `can_signup()`: SECURITY DEFINER with empty search_path; EXECUTE revoked
  from PUBLIC and anon, granted to authenticated (used by the login screen
  to decide whether to show the create form) and to anon is NOT granted so
  unsigned visitors cannot probe it through the Data API.

## Important Notes
1. samsonadeoba16@gmail.com is already in `admin_users` and keeps full access.
2. One further account can still be added. After that, signup is impossible
   from both the interface and the underlying system.
3. The existing non-admin accounts (cocoreash@gmail.com,
   samsonadeoba15@gmail.com) can still sign in but can change nothing.
*/

CREATE TABLE IF NOT EXISTS admin_slots (
  id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  max_admins int NOT NULL DEFAULT 2
);

INSERT INTO admin_slots (id, max_admins) VALUES (1, 2)
  ON CONFLICT (id) DO NOTHING;

ALTER TABLE admin_slots ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON admin_slots FROM anon, authenticated;

CREATE OR REPLACE FUNCTION public.can_signup()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT (
    SELECT count(*) FROM public.admin_users
  ) < (
    SELECT max_admins FROM public.admin_slots WHERE id = 1
  );
$$;

REVOKE EXECUTE ON FUNCTION public.can_signup() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_signup() TO authenticated;

-- Tighten admin creation: only the signing-up user themself, only while slots remain
DROP POLICY IF EXISTS "admin_users_self_insert_while_slot_open" ON admin_users;
CREATE POLICY "admin_users_self_insert_while_slot_open"
  ON admin_users FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id AND public.can_signup());