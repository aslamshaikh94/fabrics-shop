ALTER TABLE public.customers
ADD COLUMN IF NOT EXISTS is_permanent boolean NOT NULL DEFAULT false;

CREATE OR REPLACE FUNCTION public.promote_guest_customer(
  p_customer_id uuid,
  p_customer_name text
)
RETURNS uuid
LANGUAGE plpgsql
AS $$
DECLARE
  v_name text := NULLIF(BTRIM(p_customer_name), '');
  v_customer_id uuid;
BEGIN
  IF v_name IS NULL THEN
    RAISE EXCEPTION 'A guest customer name is required';
  END IF;

  IF p_customer_id IS NOT NULL THEN
    SELECT id, BTRIM(name)
    INTO v_customer_id, v_name
    FROM public.customers
    WHERE id = p_customer_id
      AND NOT is_permanent
    FOR UPDATE;

    IF v_customer_id IS NULL THEN
      RAISE EXCEPTION 'Guest customer no longer exists';
    END IF;

    UPDATE public.customers
    SET is_permanent = true, updated_at = now()
    WHERE id = v_customer_id;
  ELSE
    SELECT id, BTRIM(name)
    INTO v_customer_id, v_name
    FROM public.customers
    WHERE NOT is_permanent
      AND LOWER(BTRIM(name)) = LOWER(v_name)
    ORDER BY created_at ASC
    LIMIT 1
    FOR UPDATE;

    IF v_customer_id IS NOT NULL THEN
      UPDATE public.customers
      SET is_permanent = true, updated_at = now()
      WHERE id = v_customer_id;
    ELSE
      IF EXISTS (
        SELECT 1
        FROM public.customers
        WHERE is_permanent
          AND LOWER(BTRIM(name)) = LOWER(v_name)
      ) THEN
        RAISE EXCEPTION 'A permanent customer already has this name';
      END IF;

      INSERT INTO public.customers (name, is_permanent)
      VALUES (v_name, true)
      RETURNING id INTO v_customer_id;
    END IF;
  END IF;

  UPDATE public.sales
  SET customer_id = v_customer_id,
      customer_name = ''
  WHERE customer_id IS NULL
    AND LOWER(BTRIM(customer_name)) = LOWER(v_name);

  UPDATE public.customers
  SET current_balance = (
        SELECT COALESCE(SUM(remaining_amount), 0)
        FROM public.sales
        WHERE customer_id = v_customer_id
      ),
      updated_at = now()
  WHERE id = v_customer_id;

  RETURN v_customer_id;
END;
$$;

GRANT EXECUTE ON FUNCTION public.promote_guest_customer(uuid, text)
TO anon, authenticated;
