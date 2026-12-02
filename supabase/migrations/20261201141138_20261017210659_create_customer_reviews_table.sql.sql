/*
# Create customer_reviews table

1. New Tables
- `customer_reviews`
  - `id` (uuid, primary key, auto-generated)
  - `name` (text, required — reviewer's name)
  - `email` (text, optional — reviewer's email, not shown publicly)
  - `location` (text, optional — reviewer's city/region shown on public card)
  - `rating` (int, required 1–5, defaults to 5)
  - `text` (text, required — the review message)
  - `is_approved` (boolean, defaults false — admin must approve for it to appear publicly)
  - `created_at` (timestamptz, defaults now())
  - `admin_note` (text, optional — internal note for the admin)

2. Security
- Enable RLS on `customer_reviews`.
- Anyone (anon + authenticated) can INSERT a new review (the public review form needs this).
- Public reads see approved reviews only; the admin sees all.
- Only the admin can update or delete reviews.

3. Important Notes
- The `is_approved` flag is the "star/pick" mechanism: reviews default to `false`
  and only appear on the public website when the admin sets them to `true`.
- Policies referencing `public.is_admin()` are created in the later admin migration.
*/

CREATE TABLE IF NOT EXISTS customer_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text,
  location text,
  rating int NOT NULL DEFAULT 5 CHECK (rating >= 1 AND rating <= 5),
  text text NOT NULL,
  is_approved boolean NOT NULL DEFAULT false,
  admin_note text,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE customer_reviews ENABLE ROW LEVEL SECURITY;

GRANT SELECT (name, location, rating, text, is_approved, created_at) ON customer_reviews TO anon, authenticated;
GRANT INSERT (name, email, location, rating, text, is_approved) ON customer_reviews TO anon, authenticated;
GRANT UPDATE, DELETE ON customer_reviews TO authenticated;

ALTER PUBLICATION supabase_realtime ADD TABLE customer_reviews;