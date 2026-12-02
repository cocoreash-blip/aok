/*
# Fix function search_path

Set a safe search_path on the trigger function created earlier so it
always resolves the `now()` function correctly regardless of caller.
*/

CREATE OR REPLACE FUNCTION set_updated_at()
RETURNS trigger AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SET search_path = '';