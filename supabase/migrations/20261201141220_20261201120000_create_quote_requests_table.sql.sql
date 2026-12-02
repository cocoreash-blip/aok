/*
# Create quote_requests table

## Overview
Quote requests submitted through the public contact form are saved here so they
are never lost, even if email delivery is unavailable. The admin panel shows
them as an inbox.

## New Tables
- `quote_requests`
  - `id` (uuid, primary key)
  - `name` (text, required)
  - `email` (text, required — reply-to address)
  - `company` (text, optional)
  - `message` (text, required)
  - `created_at` (timestamptz, defaults now())

## Security
- RLS enabled.
- Anyone (anon + authenticated) can INSERT a request (the public quote form).
- Only the admin can SELECT or DELETE (inbox view in the admin panel).
- The email-sending edge function uses the service role to insert and read.
*/

CREATE TABLE IF NOT EXISTS quote_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text NOT NULL,
  company text,
  message text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE quote_requests ENABLE ROW LEVEL SECURITY;

GRANT INSERT (name, email, company, message) ON quote_requests TO anon, authenticated;
GRANT SELECT, DELETE ON quote_requests TO authenticated;
GRANT SELECT, INSERT, DELETE ON quote_requests TO service_role;

DROP POLICY IF EXISTS "public_submit_quote_requests" ON quote_requests;
CREATE POLICY "public_submit_quote_requests"
  ON quote_requests FOR INSERT
  TO anon, authenticated
  WITH CHECK (true);

DROP POLICY IF EXISTS "admin_read_quote_requests" ON quote_requests;
CREATE POLICY "admin_read_quote_requests"
  ON quote_requests FOR SELECT
  TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "admin_delete_quote_requests" ON quote_requests;
CREATE POLICY "admin_delete_quote_requests"
  ON quote_requests FOR DELETE
  TO authenticated
  USING (public.is_admin());