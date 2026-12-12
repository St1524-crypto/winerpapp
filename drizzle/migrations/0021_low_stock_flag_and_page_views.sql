ALTER TABLE public.products ADD COLUMN IF NOT EXISTS is_low_stock boolean GENERATED ALWAYS AS (stock < safe_stock) STORED;
CREATE INDEX IF NOT EXISTS products_company_low_stock_idx ON public.products (company_id, is_low_stock);

CREATE TABLE public.page_views (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  path text NOT NULL CHECK (char_length(path) BETWEEN 1 AND 500),
  session_id text CHECK (session_id IS NULL OR char_length(session_id) <= 100),
  user_id uuid,
  device text CHECK (device IS NULL OR device IN ('mobile','desktop')),
  referrer text CHECK (referrer IS NULL OR char_length(referrer) <= 300),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT INSERT ON public.page_views TO anon, authenticated;
GRANT SELECT ON public.page_views TO authenticated;
GRANT ALL ON public.page_views TO service_role;
ALTER TABLE public.page_views ENABLE ROW LEVEL SECURITY;
CREATE INDEX page_views_created_at_idx ON public.page_views (created_at desc);
CREATE POLICY "Anyone records page views" ON public.page_views FOR INSERT TO anon
  WITH CHECK (user_id IS NULL);
CREATE POLICY "Signed-in records own page views" ON public.page_views FOR INSERT TO authenticated
  WITH CHECK (user_id IS NULL OR user_id = (select auth.uid()));
CREATE POLICY "Admins read page views" ON public.page_views FOR SELECT TO authenticated
  USING ((select private.has_role((select auth.uid()), 'super_admin'::app_role)) OR (select private.has_role((select auth.uid()), 'admin'::app_role)));