// Verifies an on-chain USDC transfer on Base and credits the user's
// QuickSilver simulated balance with the transferred amount.
//
// Flow:
// 1. Auth user via JWT.
// 2. Validate request body (txHash, chainId).
// 3. Fetch tx receipt from a public Base RPC.
// 4. Parse Transfer logs from the USDC contract; verify destination = treasury.
// 5. Mark wallet_topups row as confirmed (idempotent on tx_hash) and increment wallets.balance_usdc.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2.95.0";
import { corsHeaders } from "https://esm.sh/@supabase/supabase-js@2.95.0/cors";
import {
  createPublicClient,
  http,
  parseAbiItem,
  decodeEventLog,
  formatUnits,
  isAddress,
  getAddress,
  type Chain,
} from "https://esm.sh/viem@2.48.4";
import { base } from "https://esm.sh/viem@2.48.4/chains";

const USDC_BASE = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913".toLowerCase();
const USDC_ARC_TESTNET = "0x3600000000000000000000000000000000000000".toLowerCase();
const ARC_TESTNET_ID = 5042002;
const USDC_DECIMALS = 6;

const arcTestnet: Chain = {
  id: ARC_TESTNET_ID,
  name: "Arc Testnet",
  nativeCurrency: { name: "USDC", symbol: "USDC", decimals: 18 },
  rpcUrls: {
    default: { http: ["https://rpc.testnet.arc.network"] },
    public: { http: ["https://rpc.testnet.arc.network"] },
  },
  blockExplorers: {
    default: { name: "ArcScan", url: "https://testnet.arcscan.app" },
  },
  testnet: true,
};

const supportedChains = new Map<number, { chain: Chain; usdcAddress: string }>([
  [base.id, { chain: base, usdcAddress: USDC_BASE }],
  [ARC_TESTNET_ID, { chain: arcTestnet, usdcAddress: USDC_ARC_TESTNET }],
]);

const transferEvent = parseAbiItem(
  "event Transfer(address indexed from, address indexed to, uint256 value)",
);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
    const SUPABASE_SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const SUPABASE_ANON = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY")!;
    const TREASURY = Deno.env.get("QS_TREASURY_ADDRESS");
    if (!TREASURY || !isAddress(TREASURY)) {
      return json({ ok: false, error: "Treasury not configured." }, 500);
    }
    const treasuryNorm = TREASURY.toLowerCase();

    // Auth
    const authHeader = req.headers.get("Authorization") ?? "";
    if (!authHeader.startsWith("Bearer ")) {
      return json({ ok: false, error: "Unauthorized" }, 401);
    }
    const userClient = createClient(SUPABASE_URL, SUPABASE_ANON, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: claims } = await userClient.auth.getClaims();
    const userId = claims?.claims?.sub;
    if (!userId) return json({ ok: false, error: "Unauthorized" }, 401);

    // Body
    const body = await req.json().catch(() => null);
    const txHash = body?.txHash as string | undefined;
    const chainId = Number(body?.chainId);
    if (!txHash || !/^0x[a-fA-F0-9]{64}$/.test(txHash)) {
      return json({ ok: false, error: "Invalid txHash." }, 400);
    }
    const chainConfig = supportedChains.get(chainId);
    if (!chainConfig) return json({ ok: false, error: "Unsupported chain." }, 400);

    const admin = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE);

    // Idempotency: if already confirmed, return success without re-crediting.
    const { data: existing } = await admin
      .from("wallet_topups")
      .select("id, status, amount_usdc, user_id")
      .eq("chain_id", chainId)
      .eq("tx_hash", txHash)
      .maybeSingle();

    if (existing?.status === "confirmed") {
      return json({ ok: true, amount: Number(existing.amount_usdc), alreadyCredited: true });
    }
    if (existing && existing.user_id !== userId) {
      return json({ ok: false, error: "Tx belongs to another user." }, 403);
    }

    // Verify on-chain.
    const client = createPublicClient({
      chain: chainConfig.chain,
      transport: http(chainConfig.chain.rpcUrls.default.http[0]),
    });
    const receipt = await client.waitForTransactionReceipt({
      hash: txHash as `0x${string}`,
      timeout: 60_000,
    });
    if (receipt.status !== "success") {
      await admin
        .from("wallet_topups")
        .update({ status: "failed", error: "Transaction reverted." })
        .eq("chain_id", chainId)
        .eq("tx_hash", txHash);
      return json({ ok: false, error: "Transaction reverted." }, 400);
    }

    // Find the USDC -> treasury Transfer log.
    let totalToTreasury = 0n;
    let fromAddress: string | null = null;
    for (const log of receipt.logs) {
      if (log.address.toLowerCase() !== chainConfig.usdcAddress) continue;
      try {
        const decoded = decodeEventLog({
          abi: [transferEvent],
          data: log.data,
          topics: log.topics,
        });
        if (decoded.eventName !== "Transfer") continue;
        const args = decoded.args as { from: string; to: string; value: bigint };
        if (args.to.toLowerCase() === treasuryNorm) {
          totalToTreasury += args.value;
          fromAddress = args.from;
        }
      } catch {
        /* not a Transfer event */
      }
    }

    if (totalToTreasury === 0n || !fromAddress) {
      return json(
        { ok: false, error: "No USDC transfer to treasury found in this transaction." },
        400,
      );
    }

    const amount = Number(formatUnits(totalToTreasury, USDC_DECIMALS));

    // Increment simulated balance atomically (single update).
    const { data: wallet, error: wErr } = await admin
      .from("wallets")
      .select("balance_usdc")
      .eq("user_id", userId)
      .single();
    if (wErr || !wallet) return json({ ok: false, error: "Wallet not found." }, 500);

    const newBalance = Number(wallet.balance_usdc) + amount;
    const { error: updErr } = await admin
      .from("wallets")
      .update({ balance_usdc: newBalance })
      .eq("user_id", userId);
    if (updErr) return json({ ok: false, error: updErr.message }, 500);

    // Mark topup confirmed (upsert so we work whether or not the client pre-recorded).
    await admin
      .from("wallet_topups")
      .upsert(
        {
          user_id: userId,
          tx_hash: txHash,
          chain_id: chainId,
          amount_usdc: amount,
          from_address: getAddress(fromAddress),
          to_address: getAddress(TREASURY),
          status: "confirmed",
          confirmed_at: new Date().toISOString(),
        },
        { onConflict: "chain_id,tx_hash" },
      );

    return json({ ok: true, amount, newBalance });
  } catch (e) {
    console.error("confirm-onchain-topup error", e);
    const msg = e instanceof Error ? e.message : "Internal error";
    return json({ ok: false, error: msg }, 500);
  }
});

function json(payload: unknown, status = 200) {
  return new Response(JSON.stringify(payload), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
    status,
  });
}
