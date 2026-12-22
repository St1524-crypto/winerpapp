CREATE OR REPLACE FUNCTION public.monthly_settlement_summary(_yyyymm text)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path TO 'public', 'private'
AS $fn$
DECLARE
  _period_start date;
  _period_end date;
  _by_type jsonb;
  _active int;
  _released int;
  _pending int;
  _settled_at timestamptz;
BEGIN
  IF _yyyymm !~ '^[0-9]{6}$' THEN
    RAISE EXCEPTION '月份格式錯誤，請使用 YYYYMM';
  END IF;
  PERFORM private.assert_bonus_recalculation_role(false);

  _period_start := make_date(substring(_yyyymm from 1 for 4)::int, substring(_yyyymm from 5 for 2)::int, 1);
  _period_end := (_period_start + interval '1 month' - interval '1 day')::date;

  SELECT
    COALESCE(jsonb_agg(to_jsonb(x) ORDER BY x.bonus_type), '[]'::jsonb),
    COALESCE(SUM(x.active_records), 0)::int,
    COALESCE(SUM(x.released_points), 0)::int,
    COALESCE(SUM(x.pending_points), 0)::int
  INTO _by_type, _active, _released, _pending
  FROM (
    SELECT br.bonus_type,
      COUNT(*)::int AS active_records,
      COUNT(*) FILTER (WHERE br.status = 'released')::int AS released_records,
      COALESCE(SUM(br.bonus_points) FILTER (WHERE br.status IN ('released','clawback')), 0)::int AS released_points,
      COUNT(*) FILTER (WHERE br.status IN ('pending','waiting_release'))::int AS pending_records,
      COALESCE(SUM(br.bonus_points) FILTER (WHERE br.status IN ('pending','waiting_release')), 0)::int AS pending_points,
      COUNT(*) FILTER (WHERE br.status = 'failed')::int AS failed_records
    FROM public.bonus_records br
    WHERE br.settlement_date BETWEEN _period_start AND _period_end
      AND br.bonus_type IN ('monthly_vip','rank_rebate','rank_diff_rebate','national_share')
      AND br.status <> 'cancelled'
    GROUP BY br.bonus_type
  ) x;

  SELECT MAX(b.completed_at) INTO _settled_at
  FROM public.bonus_settlement_batches b
  WHERE b.settlement_type = 'monthly'
    AND b.settlement_period_start = _period_start
    AND b.settlement_period_end = _period_end
    AND b.status = 'completed';

  RETURN jsonb_build_object(
    'ym', _yyyymm,
    'period_start', _period_start,
    'period_end', _period_end,
    'settled', _active > 0,
    'active_records', _active,
    'released_points', _released,
    'pending_points', _pending,
    'settled_at', _settled_at,
    'by_type', _by_type
  );
END;
$fn$;

CREATE OR REPLACE FUNCTION public.preview_monthly_bonus_diff(_yyyymm text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public', 'private'
AS $fn$
DECLARE
  _period_start date;
  _period_end date;
  _types text[] := ARRAY['monthly_vip','rank_rebate','rank_diff_rebate','national_share'];
  _existing jsonb := '[]'::jsonb;
  _recalculated jsonb := '[]'::jsonb;
  _sim jsonb;
  _rows jsonb;
  _by_type jsonb;
  _totals jsonb;
BEGIN
  IF _yyyymm !~ '^[0-9]{6}$' THEN
    RAISE EXCEPTION '月份格式錯誤，請使用 YYYYMM';
  END IF;
  PERFORM private.assert_bonus_recalculation_role(false);

  _period_start := make_date(substring(_yyyymm from 1 for 4)::int, substring(_yyyymm from 5 for 2)::int, 1);
  _period_end := (_period_start + interval '1 month' - interval '1 day')::date;

  SELECT COALESCE(jsonb_agg(to_jsonb(x)), '[]'::jsonb) INTO _existing
  FROM (
    SELECT br.member_id, br.bonus_type,
      COALESCE(SUM(br.bonus_points) FILTER (WHERE br.status IN ('released','clawback')), 0)::int AS released_points,
      COALESCE(SUM(br.bonus_points) FILTER (WHERE br.status IN ('pending','waiting_release')), 0)::int AS pending_points
    FROM public.bonus_records br
    WHERE br.settlement_date BETWEEN _period_start AND _period_end
      AND br.bonus_type = ANY(_types)
      AND br.status NOT IN ('cancelled','failed')
    GROUP BY br.member_id, br.bonus_type
  ) x;

  -- 試算：在子交易內重跑正式月結算法，取得結果後一律還原，不留下任何紀錄。
  BEGIN
    UPDATE public.bonus_records
      SET status = 'cancelled'
      WHERE settlement_date BETWEEN _period_start AND _period_end
        AND bonus_type = ANY(_types)
        AND status <> 'cancelled';

    _sim := public.settle_monthly_bonus(_yyyymm, NULL::uuid, 'recalculation_preview');

    SELECT COALESCE(jsonb_agg(to_jsonb(x)), '[]'::jsonb) INTO _recalculated
    FROM (
      SELECT br.member_id, br.bonus_type, COALESCE(SUM(br.bonus_points), 0)::int AS recalculated_points
      FROM public.bonus_records br
      WHERE br.settlement_batch_id = (_sim->>'batch_id')::uuid
        AND br.bonus_type = ANY(_types)
        AND br.status <> 'cancelled'
      GROUP BY br.member_id, br.bonus_type
    ) x;

    RAISE EXCEPTION 'preview rollback' USING ERRCODE = 'WR001';
  EXCEPTION WHEN SQLSTATE 'WR001' THEN
    NULL;
  END;

  WITH e AS (
    SELECT (v->>'member_id')::uuid AS member_id, v->>'bonus_type' AS bonus_type,
           (v->>'released_points')::int AS released_points, (v->>'pending_points')::int AS pending_points
    FROM jsonb_array_elements(_existing) v
  ), r AS (
    SELECT (v->>'member_id')::uuid AS member_id, v->>'bonus_type' AS bonus_type,
           (v->>'recalculated_points')::int AS recalculated_points
    FROM jsonb_array_elements(_recalculated) v
  ), j AS (
    SELECT COALESCE(e.member_id, r.member_id) AS member_id,
           COALESCE(e.bonus_type, r.bonus_type) AS bonus_type,
           COALESCE(e.released_points, 0) AS released_points,
           COALESCE(e.pending_points, 0) AS pending_points,
           COALESCE(r.recalculated_points, 0) AS recalculated_points
    FROM e FULL JOIN r ON r.member_id = e.member_id AND r.bonus_type = e.bonus_type
  ), d AS (
    SELECT j.*, p.member_no, p.name,
           j.recalculated_points - j.released_points - j.pending_points AS difference
    FROM j LEFT JOIN public.profiles p ON p.id = j.member_id
  )
  SELECT
    COALESCE((SELECT jsonb_agg(jsonb_build_object(
        'member_id', d.member_id, 'member_no', d.member_no, 'name', d.name,
        'bonus_type', d.bonus_type, 'released_points', d.released_points,
        'pending_points', d.pending_points, 'recalculated_points', d.recalculated_points,
        'difference', d.difference) ORDER BY d.member_no NULLS LAST, d.bonus_type) FROM d), '[]'::jsonb),
    COALESCE((SELECT jsonb_agg(to_jsonb(t) ORDER BY t.bonus_type) FROM (
        SELECT d.bonus_type, COUNT(*)::int AS records,
               SUM(d.released_points)::int AS released_points,
               SUM(d.pending_points)::int AS pending_points,
               SUM(d.recalculated_points)::int AS recalculated_points,
               SUM(d.difference)::int AS difference
        FROM d GROUP BY d.bonus_type) t), '[]'::jsonb),
    (SELECT jsonb_build_object(
        'records', COUNT(*)::int,
        'released_points', COALESCE(SUM(d.released_points), 0)::int,
        'pending_points', COALESCE(SUM(d.pending_points), 0)::int,
        'recalculated_points', COALESCE(SUM(d.recalculated_points), 0)::int,
        'difference', COALESCE(SUM(d.difference), 0)::int,
        'changed_records', (COUNT(*) FILTER (WHERE d.difference <> 0))::int) FROM d)
  INTO _rows, _by_type, _totals;

  RETURN jsonb_build_object(
    'ok', true,
    'read_only', true,
    'ym', _yyyymm,
    'period_start', _period_start,
    'period_end', _period_end,
    'rows', _rows,
    'by_type', _by_type,
    'totals', _totals
  );
END;
$fn$;

REVOKE ALL ON FUNCTION public.monthly_settlement_summary(text) FROM PUBLIC, anon, authenticated;
REVOKE ALL ON FUNCTION public.preview_monthly_bonus_diff(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.monthly_settlement_summary(text) TO service_role;
GRANT EXECUTE ON FUNCTION public.preview_monthly_bonus_diff(text) TO service_role;