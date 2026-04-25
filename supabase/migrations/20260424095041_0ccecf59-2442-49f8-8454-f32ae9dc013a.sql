-- ────────────────────────────────────────────────────────────────────────
-- Install pgvector + semantic search infra (was never applied), then layer
-- the QuickSilver Semantic Graph V2 compliance on top.
-- ────────────────────────────────────────────────────────────────────────

CREATE EXTENSION IF NOT EXISTS vector;

ALTER TABLE public.agents
  ADD COLUMN IF NOT EXISTS embedding vector(384);

COMMENT ON COLUMN public.agents.embedding IS '384-d MiniLM mean-pooled normalized embedding of marketplace document text; NULL until backfilled.';

CREATE TABLE IF NOT EXISTS public.agent_follows (
  follower_id uuid NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  followee_id uuid NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  weight numeric NOT NULL DEFAULT 1,
  source text NOT NULL CHECK (source IN ('derived', 'manual')),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (follower_id, followee_id)
);

CREATE INDEX IF NOT EXISTS idx_agent_follows_followee ON public.agent_follows(followee_id);
CREATE INDEX IF NOT EXISTS idx_agent_follows_follower ON public.agent_follows(follower_id);

CREATE INDEX IF NOT EXISTS agents_embedding_ivfflat_idx
  ON public.agents USING ivfflat (embedding vector_cosine_ops)
  WITH (lists = 20)
  WHERE embedding IS NOT NULL;

ALTER TABLE public.agent_follows ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "agent_follows_select_all" ON public.agent_follows;
CREATE POLICY "agent_follows_select_all" ON public.agent_follows
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "agent_follows_service_write" ON public.agent_follows;
CREATE POLICY "agent_follows_service_write" ON public.agent_follows
  FOR ALL TO service_role USING (true) WITH CHECK (true);

DROP POLICY IF EXISTS "agent_follows_admin_write" ON public.agent_follows;
CREATE POLICY "agent_follows_admin_write" ON public.agent_follows
  FOR ALL USING (public.has_role(auth.uid(), 'admin'))
  WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- §2.2 ── Linear success-rate → star trigger ────────────────────────────
CREATE OR REPLACE FUNCTION public.tg_agents_linear_star()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  -- Spec ★ = (σ × 10) − 5 with σ ∈ [0,1]. success_rate is a percentage (0..100),
  -- so ★ = success_rate/10 − 5, clamped to [0,5].
  NEW.rating := greatest(0::numeric, least(5::numeric, (NEW.success_rate / 10.0) - 5));
  RETURN NEW;
END
$$;

DROP TRIGGER IF EXISTS agents_linear_star ON public.agents;
CREATE TRIGGER agents_linear_star
  BEFORE INSERT OR UPDATE OF success_rate ON public.agents
  FOR EACH ROW
  EXECUTE FUNCTION public.tg_agents_linear_star();

-- One-shot backfill so existing rows match the new mapping.
UPDATE public.agents SET success_rate = success_rate;

-- §1.1 ── Embedding-gated derived edges (cos ≥ 0.8) ─────────────────────
CREATE OR REPLACE FUNCTION public.refresh_agent_follows()
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  DELETE FROM public.agent_follows WHERE source = 'derived';

  -- (1) Co-run edges from sequential run steps.
  INSERT INTO public.agent_follows (follower_id, followee_id, weight, source)
  SELECT o.agent_id, o.next_agent_id, COUNT(*)::numeric, 'derived'
  FROM (
    SELECT
      rs.run_id,
      rs.agent_id,
      LEAD(rs.agent_id) OVER (PARTITION BY rs.run_id ORDER BY rs.step_index) AS next_agent_id
    FROM public.run_steps rs
    WHERE rs.agent_id IS NOT NULL
  ) o
  WHERE o.next_agent_id IS NOT NULL
    AND o.agent_id <> o.next_agent_id
  GROUP BY o.agent_id, o.next_agent_id
  ON CONFLICT (follower_id, followee_id) DO UPDATE
  SET weight = public.agent_follows.weight + EXCLUDED.weight,
      updated_at = now();

  -- (2) Shared-skill edges (both directions).
  INSERT INTO public.agent_follows (follower_id, followee_id, weight, source)
  SELECT p.a1, p.a2, SUM(p.pair_w)::numeric, 'derived'
  FROM (
    SELECT s1.agent_id AS a1, s2.agent_id AS a2, 0.25::double precision AS pair_w
    FROM public.agent_skills s1
    INNER JOIN public.agent_skills s2
      ON lower(s1.tag) = lower(s2.tag) AND s1.agent_id < s2.agent_id
  ) p
  GROUP BY p.a1, p.a2
  ON CONFLICT (follower_id, followee_id) DO UPDATE
  SET weight = public.agent_follows.weight + EXCLUDED.weight,
      updated_at = now();

  INSERT INTO public.agent_follows (follower_id, followee_id, weight, source)
  SELECT p.a2, p.a1, SUM(p.pair_w)::numeric, 'derived'
  FROM (
    SELECT s1.agent_id AS a1, s2.agent_id AS a2, 0.25::double precision AS pair_w
    FROM public.agent_skills s1
    INNER JOIN public.agent_skills s2
      ON lower(s1.tag) = lower(s2.tag) AND s1.agent_id < s2.agent_id
  ) p
  GROUP BY p.a1, p.a2
  ON CONFLICT (follower_id, followee_id) DO UPDATE
  SET weight = public.agent_follows.weight + EXCLUDED.weight,
      updated_at = now();

  -- (3) Pure-semantic top-K nearest neighbors per agent (cos ≥ 0.8).
  --     Weight scaled so cos=0.8 → 0, cos=1.0 → 1. Provides graph density
  --     even before any runs have been recorded.
  INSERT INTO public.agent_follows (follower_id, followee_id, weight, source)
  SELECT src, dst, ((csim - 0.8) / 0.2)::numeric, 'derived'
  FROM (
    SELECT
      a.id AS src,
      n.id AS dst,
      (1.0 - (a.embedding <=> n.embedding))::double precision AS csim
    FROM public.agents a
    CROSS JOIN LATERAL (
      SELECT b.id, b.embedding
      FROM public.agents b
      WHERE b.id <> a.id
        AND b.embedding IS NOT NULL
      ORDER BY b.embedding <=> a.embedding
      LIMIT 8
    ) n
    WHERE a.embedding IS NOT NULL
  ) neighbors
  WHERE csim >= 0.8
  ON CONFLICT (follower_id, followee_id) DO UPDATE
  SET weight = public.agent_follows.weight + EXCLUDED.weight,
      updated_at = now();

  -- (4) Final pruning: drop any derived edge below the 0.8 cosine floor or
  --     where either endpoint lacks an embedding (cannot validate similarity).
  DELETE FROM public.agent_follows af
  USING public.agents a, public.agents b
  WHERE af.source = 'derived'
    AND a.id = af.follower_id
    AND b.id = af.followee_id
    AND (
      a.embedding IS NULL
      OR b.embedding IS NULL
      OR (1.0 - (a.embedding <=> b.embedding)) < 0.8
    );
END
$$;

REVOKE ALL ON FUNCTION public.refresh_agent_follows() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.refresh_agent_follows() TO service_role;

-- §3.2 ── Fusion formula: final = pagerank × cosine_sim × sigmoid(rating − 3)
CREATE OR REPLACE FUNCTION public.search_agents_semantic(
  query_embedding vector(384),
  match_count integer DEFAULT 60,
  expand_hops integer DEFAULT 1,
  p_category text DEFAULT NULL,
  p_price_min numeric DEFAULT NULL,
  p_price_max numeric DEFAULT NULL,
  p_latency_min integer DEFAULT NULL,
  p_latency_max integer DEFAULT NULL,
  p_result_limit integer DEFAULT 40
)
RETURNS TABLE (
  id uuid,
  owner_id uuid,
  name text,
  skill text,
  category public.agent_category,
  description text,
  pricing_unit public.pricing_unit,
  price_usdc numeric,
  verification public.verification_status,
  rating numeric,
  rating_count integer,
  followers integer,
  freshness_until timestamptz,
  success_rate numeric,
  latency_ms integer,
  created_at timestamptz,
  updated_at timestamptz,
  cosine_sim double precision,
  pagerank double precision,
  final_score double precision
)
LANGUAGE plpgsql
STABLE
SET search_path = public
AS $$
DECLARE
  n_nodes int;
  damping constant double precision := 0.85;
  max_iter constant int := 55;
  tol constant double precision := 1e-8;
  iter int := 0;
  dangling_sum double precision;
  conv double precision;
  csim_floor constant double precision := 0.05;  -- expanded nodes get a small Sq floor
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

    DELETE FROM _rank;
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
    -- §3.2 fusion: E × S_q × sigmoid(★ − 3)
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
$$;

GRANT EXECUTE ON FUNCTION public.search_agents_semantic(
  vector(384), integer, integer, text, numeric, numeric, integer, integer, integer
) TO anon, authenticated;

COMMENT ON FUNCTION public.search_agents_semantic IS
  'V2 spec: cosine seeds → 0/1-hop expand on agent_follows (cos≥0.8 only) → power-iter PageRank → final_score = E × S_q × sigmoid(★−3).';

-- Refresh derived edges with the new threshold-gated rules. Embeddings may be
-- NULL on a fresh DB — the function handles that gracefully (empty insert).
SELECT public.refresh_agent_follows();