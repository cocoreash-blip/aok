/*
# Admin slots fixup: no self-service admin grants

## Overview
Closes a hole: with the previous policy, any signed-up user could add
themselves to `admin_users` while a slot was open. Admin grants must only
ever happen with the owner's explicit request, done through the service
role (never through the website).

## Changes
1. Drop the `admin_users` INSERT policy entirely — no client role can add
   admins. Only the service role (used by the owner's assistant) can.
2. Grant EXECUTE on `can_signup()` to anon so the login screen can decide
   whether to show the create-account option for visitors who are not
   signed in. This leaks nothing beyond "is a slot open".
*/

DROP POLICY IF EXISTS "admin_users_self_insert_while_slot_open" ON admin_users;

REVOKE EXECUTE ON FUNCTION public.can_signup() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_signup() TO anon, authenticated;