CREATE OR REPLACE FUNCTION public.enforce_product_image_before_activate()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  fallback_image text;
BEGIN
  IF NEW.image IS NOT NULL AND BTRIM(NEW.image) = '' THEN
    NEW.image := NULL;
  END IF;

  IF NEW.status = 'active' AND NEW.image IS NULL THEN
    IF NEW.id IS NOT NULL THEN
      SELECT pi.image_url INTO fallback_image
      FROM public.product_images pi
      WHERE pi.product_id = NEW.id
        AND COALESCE(NULLIF(BTRIM(pi.image_url), ''), '') <> ''
      ORDER BY pi.sort_order ASC, pi.created_at ASC
      LIMIT 1;
    END IF;

    IF fallback_image IS NOT NULL THEN
      NEW.image := fallback_image;
    ELSE
      NEW.status := 'inactive';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_products_require_image_active ON public.products;
CREATE TRIGGER trg_products_require_image_active
BEFORE INSERT OR UPDATE ON public.products
FOR EACH ROW
EXECUTE FUNCTION public.enforce_product_image_before_activate();

UPDATE public.products
SET image = NULL
WHERE image IS NOT NULL AND BTRIM(image) = '';

UPDATE public.products p
SET status = 'inactive'
WHERE p.status = 'active'
  AND p.image IS NULL
  AND NOT EXISTS (
    SELECT 1
    FROM public.product_images pi
    WHERE pi.product_id = p.id
      AND COALESCE(NULLIF(BTRIM(pi.image_url), ''), '') <> ''
  );