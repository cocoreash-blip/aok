/*
# Expose Resend key to the email function only

## Overview
The Resend API key is stored encrypted in the project's secret vault. The
email-sending server function needs to read it at runtime. This adds a
lookup function that ONLY the server function's privileged role may call.

## Security
- `get_resend_api_key()`: SECURITY DEFINER, empty search_path, returns the
  decrypted key from the vault.
- EXECUTE revoked from PUBLIC, anon and authenticated; granted to
  service_role only (the role the email function uses internally).
- Website visitors can never call this or see the key.
*/

CREATE OR REPLACE FUNCTION public.get_resend_api_key()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT decrypted_secret
  FROM vault.decrypted_secrets
  WHERE name = 'RESEND_API_KEY'
  LIMIT 1;
$$;

REVOKE EXECUTE ON FUNCTION public.get_resend_api_key() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_resend_api_key() TO service_role;