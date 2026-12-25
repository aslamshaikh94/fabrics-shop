CREATE OR REPLACE FUNCTION calculate_sale_amounts()
RETURNS TRIGGER AS $$
BEGIN
  NEW.total_amount := NEW.meters * NEW.price_per_meter;
  NEW.margin := GREATEST(
    NEW.meters * (NEW.price_per_meter - NEW.cost_price_per_meter)
      - COALESCE(NEW.discount_amount, 0),
    0
  );
  NEW.remaining_amount := GREATEST(
    NEW.total_amount
      - COALESCE(NEW.discount_amount, 0)
      - COALESCE(NEW.paid_amount, 0),
    0
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS trigger_calculate_sale_amounts ON sales;
CREATE TRIGGER trigger_calculate_sale_amounts
BEFORE INSERT ON sales
FOR EACH ROW
EXECUTE FUNCTION calculate_sale_amounts();

CREATE OR REPLACE FUNCTION update_fabric_stock()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    IF NEW.fabric_id IS NOT NULL
       AND NEW.fabric_id != '00000000-0000-0000-0000-000000000000'::uuid THEN
      UPDATE fabrics
      SET available_meters = GREATEST(0, available_meters - NEW.meters),
          updated_at = now()
      WHERE id = NEW.fabric_id;
    END IF;
  ELSIF TG_OP = 'UPDATE' THEN
    IF OLD.fabric_id IS NOT DISTINCT FROM NEW.fabric_id
       AND OLD.meters IS NOT DISTINCT FROM NEW.meters THEN
      RETURN NEW;
    END IF;

    IF OLD.fabric_id IS NOT NULL
       AND OLD.fabric_id != '00000000-0000-0000-0000-000000000000'::uuid THEN
      UPDATE fabrics
      SET available_meters = LEAST(total_meters, available_meters + OLD.meters),
          updated_at = now()
      WHERE id = OLD.fabric_id;
    END IF;
    IF NEW.fabric_id IS NOT NULL
       AND NEW.fabric_id != '00000000-0000-0000-0000-000000000000'::uuid THEN
      UPDATE fabrics
      SET available_meters = GREATEST(0, available_meters - NEW.meters),
          updated_at = now()
      WHERE id = NEW.fabric_id;
    END IF;
  ELSIF TG_OP = 'DELETE' THEN
    IF OLD.fabric_id IS NOT NULL
       AND OLD.fabric_id != '00000000-0000-0000-0000-000000000000'::uuid THEN
      UPDATE fabrics
      SET available_meters = LEAST(total_meters, available_meters + OLD.meters),
          updated_at = now()
      WHERE id = OLD.fabric_id;
    END IF;
  END IF;
  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

DO $$
DECLARE
  v_group_ids uuid[];
BEGIN
  SELECT array_agg(DISTINCT COALESCE(s.sale_group_id, s.id))
  INTO v_group_ids
  FROM sales s
  WHERE COALESCE(s.discount_amount, 0) > 0
    AND s.total_amount IS DISTINCT FROM s.meters * s.price_per_meter
    AND s.total_amount = GREATEST(
      s.meters * s.price_per_meter - s.discount_amount,
      0
    );

  IF COALESCE(array_length(v_group_ids, 1), 0) = 0 THEN
    RETURN;
  END IF;

  UPDATE sales s
  SET total_amount = s.meters * s.price_per_meter
  WHERE COALESCE(s.sale_group_id, s.id) = ANY(v_group_ids);

  WITH group_totals AS (
    SELECT
      COALESCE(sale_group_id, id) AS group_id,
      SUM(meters * price_per_meter) AS gross_total,
      SUM(COALESCE(discount_amount, 0)) AS discount_total
    FROM sales
    WHERE COALESCE(sale_group_id, id) = ANY(v_group_ids)
    GROUP BY COALESCE(sale_group_id, id)
  ),
  corrected_items AS (
    SELECT
      s.id,
      CASE
        WHEN gt.gross_total > 0 THEN GREATEST(
          (s.meters * s.price_per_meter)
            * GREATEST(gt.gross_total - gt.discount_total, 0)
            / gt.gross_total,
          0
        )
        ELSE GREATEST(
          s.meters * s.price_per_meter - COALESCE(s.discount_amount, 0),
          0
        )
      END AS net_total
    FROM sales s
    JOIN group_totals gt
      ON gt.group_id = COALESCE(s.sale_group_id, s.id)
  )
  UPDATE sales s
  SET remaining_amount = GREATEST(ci.net_total - s.paid_amount, 0),
      status = CASE
        WHEN s.paid_amount <= 0 THEN 'pending'
        WHEN s.paid_amount >= ci.net_total THEN 'completed'
        ELSE 'partial'
      END
  FROM corrected_items ci
  WHERE s.id = ci.id;

  UPDATE customers c
  SET current_balance = (
    SELECT COALESCE(SUM(s.remaining_amount), 0)
    FROM sales s
    WHERE s.customer_id = c.id
  ),
  updated_at = now()
  WHERE c.id IN (
    SELECT DISTINCT s.customer_id
    FROM sales s
    WHERE COALESCE(s.sale_group_id, s.id) = ANY(v_group_ids)
      AND s.customer_id IS NOT NULL
  );
END;
$$ LANGUAGE plpgsql;
