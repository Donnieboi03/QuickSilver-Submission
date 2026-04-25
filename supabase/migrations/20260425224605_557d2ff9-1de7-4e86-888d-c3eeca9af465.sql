UPDATE public.agents
SET
  is_demo_fixture = true,
  verification = 'unverified'
WHERE
  (invoke_template->>'aisa_x402') IS DISTINCT FROM 'true'
  AND endpoint_url IS NOT NULL
  AND (
    endpoint_url ILIKE 'https://x402.%'
    OR endpoint_url ILIKE 'https://%/x402%'
    OR endpoint_url ILIKE 'https://%/v1/x402%'
    OR endpoint_url ILIKE 'https://x402.org/%'
    OR endpoint_url ILIKE 'https://api.aisa.one/%' = false  -- belt & suspenders
    AND endpoint_url NOT ILIKE 'https://api.aisa.one/%'
  )
  AND endpoint_url NOT ILIKE 'https://api.aisa.one/%';