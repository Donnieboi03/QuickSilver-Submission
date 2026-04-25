// Public treasury address endpoint.
// Returns the QuickSilver treasury address for on-chain top-ups.
// No auth required - the address is public on-chain anyway.

import { corsHeaders } from "https://esm.sh/@supabase/supabase-js@2.95.0/cors";

Deno.serve((req) => {
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: corsHeaders });
  }

  const treasury = Deno.env.get("QS_TREASURY_ADDRESS") ?? null;
  return new Response(JSON.stringify({ treasury }), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
    status: 200,
  });
});
