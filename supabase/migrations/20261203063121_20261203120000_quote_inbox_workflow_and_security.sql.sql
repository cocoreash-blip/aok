/*
# Add quote inbox workflow and private admin controls

## Overview
Adds practical lead-management fields to quote requests so the owner can
track what still needs attention without losing any submitted message.

## Modified Table: `quote_requests`
- `status` (text, defaults to `new`) — one of `new`, `contacted`, or `closed`.
- `internal_note` (text, optional) — private notes visible only in the admin inbox.
- `updated_at` (timestamptz, defaults to now()) — records the latest admin change.
- Adds an index for sorting and filtering by status and date.

## Security
- Public visitors can INSERT only the customer-submitted fields.
- Only authenticated admins can SELECT, UPDATE, or DELETE quote requests.
- Admin-only fields (`status`, `internal_note`, and `updated_at`) are not
  writable by anonymous users or regular authenticated users.
- Service role access remains available for the email function to save requests.
- Replaces broad existing grants with least-privilege column grants.

## Important Notes
1. Existing quote requests keep their data and receive status `new`.
2. The admin panel controls the workflow; no public page exposes private notes.
3. Status changes are restricted to the three supported values at the database level.
*/

ALTER TABLE quote_requests
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'new',
  ADD COLUMN IF NOT EXISTS internal_note text,
  ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'quote_requests_status_check'
      AND conrelid = 'public.quote_requests'::regclass
  ) THEN
    ALTER TABLE quote_requests
      ADD CONSTRAINT quote_requests_status_check
      CHECK (status IN ('new', 'contacted', 'closed'));
  END IF;
END $$;

CREATE INDEX IF NOT EXISTS quote_requests_status_created_at_idx
  ON quote_requests (status, created_at DESC);

DROP TRIGGER IF EXISTS quote_requests_set_updated_at ON quote_requests;
CREATE TRIGGER quote_requests_set_updated_at
  BEFORE UPDATE ON quote_requests
  FOR EACH ROW
  EXECUTE FUNCTION public.set_updated_at();

REVOKE ALL ON quote_requests FROM anon, authenticated;
GRANT INSERT (name, email, company, message) ON quote_requests TO anon, authenticated;
GRANT SELECT ON quote_requests TO authenticated;
GRANT UPDATE (status, internal_note) ON quote_requests TO authenticated;
GRANT DELETE ON quote_requests TO authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON quote_requests TO service_role;

DROP POLICY IF EXISTS "public_submit_quote_requests" ON quote_requests;
CREATE POLICY "public_submit_quote_requests"
  ON quote_requests FOR INSERT
  TO anon, authenticated
  WITH CHECK (status = 'new' AND internal_note IS NULL);

DROP POLICY IF EXISTS "admin_read_quote_requests" ON quote_requests;
CREATE POLICY "admin_read_quote_requests"
  ON quote_requests FOR SELECT
  TO authenticated
  USING (public.is_admin());

DROP POLICY IF EXISTS "admin_update_quote_requests" ON quote_requests;
CREATE POLICY "admin_update_quote_requests"
  ON quote_requests FOR UPDATE
  TO authenticated
  USING (public.is_admin())
  WITH CHECK (status IN ('new', 'contacted', 'closed'));

DROP POLICY IF EXISTS "admin_delete_quote_requests" ON quote_requests;
CREATE POLICY "admin_delete_quote_requests"
  ON quote_requests FOR DELETE
  TO authenticated
  USING (public.is_admin());