CREATE OR REPLACE FUNCTION public.search_agents_semantic(query_embedding vector, match_count integer DEFAULT 60, expand_hops integer DEFAULT 1, p_category text DEFAULT NULL::text, p_price_min numeric DEFAULT NULL::numeric, p_price_max numeric DEFAULT NULL::numeric, p_latency_min integer DEFAULT NULL::integer, p_latency_max integer DEFAULT NULL::integer, p_result_limit integer DEFAULT 40)
 RETURNS TABLE(id uuid, owner_id uuid, name text, skill text, category agent_category, description text, pricing_unit pricing_unit, price_usdc numeric, verification verification_status, rating numeric, rating_count integer, followers integer, freshness_until timestamp with time zone, success_rate numeric, latency_ms integer, created_at timestamp with time zone, updated_at timestamp with time zone, cosine_sim double precision, pagerank double precision, final_score double precision)
 LANGUAGE plpgsql
 VOLATILE
 SET search_path TO 'public'
AS $function$
DECLARE
  n_nodes int;
  damping constant double precision := 0.85;
  max_iter constant int := 55;
  tol constant double precision := 1e-8;
  iter int := 0;
  dangling_sum double precision;
  conv double precision;
  csim_floor constant double precision := 0.05;
BEGIN
  CREATE TEMP TABLE _fa ON COMMIT DROP AS
  SELECT a.*
  FROM public.agents a
  WHERE a.embedding IS NOT NULL
    AND (p_category IS NULL OR trim(p_category) = '' OR lower(p_category) = 'all' OR a.category::text = p_category)
    AND (p_price_min IS NULL OR a.price_usdc >= p_price_min)
    AND (p_price_max IS NULL OR a.price_usdc < p_price_max)
    AND (p_latency_min IS NULL OR a.latency_ms >= p_latency_min)
    AND (p_latency_max IS NULL OR a.latency_ms < p_latency_max);

  CREATE TEMP TABLE _seeds ON COMMIT DROP AS
  SELECT f.id, (1.0::double precision - (f.embedding <=> query_embedding))::double precision AS csim
  FROM _fa f
  ORDER BY f.embedding <=> query_embedding
  LIMIT greatest(1, least(match_count, 500));

  CREATE TEMP TABLE _nodes ON COMMIT DROP AS
  SELECT s.id FROM _seeds s;

  IF expand_hops > 0 THEN
    INSERT INTO _nodes
    SELECT DISTINCT af.followee_id
    FROM public.agent_follows af
    INNER JOIN _seeds s ON af.follower_id = s.id
    WHERE NOT EXISTS (SELECT 1 FROM _nodes n WHERE n.id = af.followee_id);

    INSERT INTO _nodes
    SELECT DISTINCT af.follower_id
    FROM public.agent_follows af
    INNER JOIN _seeds s ON af.followee_id = s.id
    WHERE NOT EXISTS (SELECT 1 FROM _nodes n WHERE n.id = af.follower_id);
  END IF;

  DELETE FROM _nodes n
  USING public.agents a
  WHERE n.id = a.id
    AND NOT (
      (p_category IS NULL OR trim(p_category) = '' OR lower(p_category) = 'all' OR a.category::text = p_category)
      AND (p_price_min IS NULL OR a.price_usdc >= p_price_min)
      AND (p_price_max IS NULL OR a.price_usdc < p_price_max)
      AND (p_latency_min IS NULL OR a.latency_ms >= p_latency_min)
      AND (p_latency_max IS NULL OR a.latency_ms < p_latency_max)
    );

  SELECT count(*)::int INTO n_nodes FROM _nodes;
  IF n_nodes = 0 THEN
    RETURN;
  END IF;

  CREATE TEMP TABLE _edges ON COMMIT DROP AS
  SELECT f.follower_id AS src, f.followee_id AS dst, greatest(f.weight::double precision, 1e-12::double precision) AS w
  FROM public.agent_follows f
  INNER JOIN _nodes n1 ON n1.id = f.follower_id
  INNER JOIN _nodes n2 ON n2.id = f.followee_id;

  CREATE TEMP TABLE _outdeg ON COMMIT DROP AS
  SELECT e.src, sum(e.w)::double precision AS tw
  FROM _edges e
  GROUP BY e.src;

  CREATE TEMP TABLE _rank ON COMMIT DROP AS
  SELECT n.id AS agent_id, (1.0::double precision / n_nodes::double precision)::double precision AS r
  FROM _nodes n;

  CREATE TEMP TABLE _rank_next (agent_id uuid PRIMARY KEY, r double precision) ON COMMIT DROP;

  LOOP
    iter := iter + 1;
    EXIT WHEN iter > max_iter;

    SELECT coalesce(sum(r.r), 0.0::double precision) INTO dangling_sum
    FROM _rank r
    WHERE NOT EXISTS (SELECT 1 FROM _outdeg o WHERE o.src = r.agent_id);

    TRUNCATE _rank_next;

    INSERT INTO _rank_next (agent_id, r)
    SELECT
      n.id,
      (1.0::double precision - damping) / n_nodes::double precision
      + damping * coalesce(inc.sum_in, 0.0::double precision)
      + damping * dangling_sum / n_nodes::double precision
    FROM _nodes n
    LEFT JOIN (
      SELECT e.dst AS agent_id, sum(r0.r * e.w / o.tw)::double precision AS sum_in
      FROM _edges e
      INNER JOIN _rank r0 ON r0.agent_id = e.src
      INNER JOIN _outdeg o ON o.src = e.src
      WHERE o.tw > 0
      GROUP BY e.dst
    ) inc ON inc.agent_id = n.id;

    SELECT coalesce(max(abs(rn.r - ro.r)), 0.0::double precision) INTO conv
    FROM _rank_next rn
    INNER JOIN _rank ro ON ro.agent_id = rn.agent_id;

    -- Use TRUNCATE instead of bare DELETE (Postgres safe-update mode blocks
    -- DELETE without a WHERE clause and TRUNCATE is the correct primitive
    -- for "empty this scratch table" anyway).
    TRUNCATE _rank;
    INSERT INTO _rank SELECT * FROM _rank_next;

    EXIT WHEN conv < tol;
  END LOOP;

  RETURN QUERY
  SELECT
    a.id, a.owner_id, a.name, a.skill, a.category, a.description,
    a.pricing_unit, a.price_usdc, a.verification, a.rating, a.rating_count,
    a.followers, a.freshness_until, a.success_rate, a.latency_ms,
    a.created_at, a.updated_at,
    coalesce(s.csim, 0.0::double precision) AS cosine_sim,
    rk.r AS pagerank,
    (rk.r
      * coalesce(s.csim, csim_floor)
      * (1.0 / (1.0 + exp(-(a.rating::double precision - 3.0))))
    )::double precision AS final_score
  FROM _rank rk
  INNER JOIN public.agents a ON a.id = rk.agent_id
  LEFT JOIN _seeds s ON s.id = a.id
  ORDER BY
    (rk.r
      * coalesce(s.csim, csim_floor)
      * (1.0 / (1.0 + exp(-(a.rating::double precision - 3.0))))
    ) DESC,
    coalesce(s.csim, 0.0::double precision) DESC,
    a.rating DESC NULLS LAST
  LIMIT greatest(1, least(p_result_limit, 200));
END;
$function$;