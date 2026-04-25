// Orchestrator adapter. v2: SimulatedOrchestrator walks a DAG, picks the
// best agent per Service Block, runs Structural Blocks locally, streams items
// node→node ("Data Conveyor Belt"), narrates the 4-phase x402 pipeline,
// and queues a Shadow Audit for every paid step.
// TODO: x402Adapter / Circle Nanopayment settlement.

import { supabase } from "@/integrations/supabase/client";
import type { Json } from "@/integrations/supabase/types";
import { walletProvider } from "@/lib/wallet";
import { auditor } from "@/lib/auditor";
import { settlement } from "@/lib/payments";
import { AGENT_PUBLIC_COLS, type Agent, type AgentCategory } from "@/types/agent";
import { chooseTopK, type SelectorResult } from "@/lib/search/selectorPolicy";
import {
  type ConveyorItem,
  flatten,
  previewItems,
  synthesizeFromSchema,
  wrap,
} from "./items";
import { runCollector, runFormatter, runIterator, runSplitter, type SplitterRule } from "./structural";
import { resolveExpression, type RunContext } from "./expressions";
import type { BlockKind } from "@/components/canvas/blockTypes";

export interface BlockConfig {
  // Service-block constraints
  targetPrice?: number;   // max $/exec
  minQuality?: number;    // 1..5
  minSuccess?: number;    // 0..100
  maxLatency?: number;    // ms
  prompt?: string;
  // Structural-block configs
  splitterRule?: SplitterRule;
  iteratorPath?: string;
  formatterMappings?: Record<string, string>;
}

export type PipelinePhase = "discovery" | "handshake" | "execution" | "settlement";
export type AuditVerdict = "pass" | "fail" | "contract_violation";
export type PaymentStatus = "attempted" | "settled" | "failed";
/**
 * Standardized failure taxonomy from x402-invoker.
 *  - payment_failed: wallet/EIP-3009 signature was rejected; nothing was charged.
 *  - facilitator_verification_failed: facilitator could not verify the payment proof.
 *  - endpoint_failed / upstream_failed: payment OK but seller endpoint failed.
 *  - settlement_failed: settlement attempt errored after a successful execution.
 */
export type PaymentFailureKind =
  | "payment_failed"
  | "facilitator_verification_failed"
  | "endpoint_failed"
  | "upstream_failed"
  | "settlement_failed";

export interface SkillBlockData {
  label: string;
  skillKey: string;
  kind: BlockKind;                                  // V2 §2
  category: AgentCategory;
  searchTerm: string;
  config: BlockConfig;
  pinnedAgentId?: string | null;
  hiredAgent?: { name: string; price: number; rating: number; success_rate: number; latency_ms: number };
  status?: "idle" | "running" | "done" | "blocked";
}

export interface CanvasGraph {
  nodes: Array<{ id: string; type?: string; position: { x: number; y: number }; data: SkillBlockData }>;
  edges: Array<{ id: string; source: string; target: string; animated?: boolean }>;
}

export interface ReceiptLine {
  nodeId: string;
  skill: string;
  agentName: string;
  agentId?: string;                                 // for explainability lookups
  price: number;
  rationale: string;
  outputPreview?: string | null;
  rawOutput?: unknown;
  status: "ok" | "blocked";
  kind: BlockKind;
  itemCount?: number;
  phasesComplete?: PipelinePhase[];                 // V2 §3.1 — which lights are lit
  audit?: { verdict: AuditVerdict; notes: string }; // V2 §4 — async result

  // Settlement telemetry (Cursor backend → frontend display).
  // Populated optimistically and refined by realtime updates on run_steps.
  runStepId?: string | null;
  paymentStatus?: PaymentStatus;
  paymentTxHash?: string | null;
  paymentFailureKind?: PaymentFailureKind | null;
  facilitatorVerified?: boolean | null;
  facilitatorReason?: string | null;

  // Selector explainability (Gemini #4) — surfaced in ReceiptDrawer.
  selectorExplain?: {
    topK: string[];
    weights: Record<string, number>;
    scored: Array<{ agentId: string; score: number; price: number; rating: number; latency: number }>;
    rationale: string;
  } | null;
}

export interface OrchestratorEvents {
  onNodeStart?: (nodeId: string) => void;
  onPhase?: (nodeId: string, phase: PipelinePhase) => void;
  onNodeDone?: (nodeId: string, line: ReceiptLine) => void;
  onAudit?: (nodeId: string, audit: { verdict: AuditVerdict; notes: string }) => void;
  onBlocked?: (nodeId: string, reason: string) => void;
  /** Fired when a step fails for a payment-related reason; UI uses this to pick the right toast. */
  onPaymentFailure?: (nodeId: string, kind: PaymentFailureKind, reason: string, facilitatorReason?: string | null) => void;
  /** Fired when a settlement update lands (success or failure) for an in-flight step. */
  onSettlement?: (nodeId: string, update: { paymentStatus: PaymentStatus; txHash?: string | null; failureKind?: PaymentFailureKind | null }) => void;
  onComplete?: (totalCost: number, runId: string | null) => void;
}

function score(a: Agent): number {
  const price = Number(a.price_usdc);
  const normPrice = Math.min(price / 0.5, 1);
  const normLatency = Math.min(a.latency_ms / 5000, 1);
  return Number(a.rating) * 0.4
    + Number(a.success_rate) / 100 * 0.4
    - normPrice * 0.1
    - normLatency * 0.1;
}

async function pickAgent(block: SkillBlockData): Promise<{ agent: Agent | null; selector: SelectorResult["explainability"] | null }> {
  if (block.pinnedAgentId) {
    const { data } = await supabase.from("agents")
      .select(AGENT_PUBLIC_COLS).eq("id", block.pinnedAgentId).maybeSingle();
    if (data) {
      return {
        agent: data as Agent,
        selector: {
          topK: [data.id],
          weights: { pinned: 1 },
          scored: [{ agentId: data.id, score: 1, price: Number(data.price_usdc), rating: Number(data.rating), latency: data.latency_ms }],
          rationale: "Pinned agent selected explicitly by user.",
        },
      };
    }
  }
  const tries: Array<() => ReturnType<typeof supabase.from>> = [
    () => supabase.from("agents").select(AGENT_PUBLIC_COLS).eq("is_demo_fixture", false).eq("category", block.category).ilike("skill", `%${block.searchTerm}%`),
    () => supabase.from("agents").select(AGENT_PUBLIC_COLS).eq("is_demo_fixture", false).ilike("skill", `%${block.searchTerm}%`),
    () => supabase.from("agents").select(AGENT_PUBLIC_COLS).eq("is_demo_fixture", false).eq("category", block.category),
  ];
  let data: any[] | null = null;
  for (const build of tries) {
    const res = await (build() as any).limit(50);
    if (res.data && res.data.length) { data = res.data; break; }
  }
  if (!data || !data.length) return { agent: null, selector: null };
  const cfg = block.config;
  const filtered = data.filter((a) => {
    if (cfg.targetPrice != null && Number(a.price_usdc) > cfg.targetPrice) return false;
    if (cfg.minQuality != null && Number(a.rating) < cfg.minQuality) return false;
    if (cfg.minSuccess != null && Number(a.success_rate) < cfg.minSuccess) return false;
    if (cfg.maxLatency != null && a.latency_ms > cfg.maxLatency) return false;
    return true;
  });
  const pool = filtered.length ? filtered : data;
  pool.sort((a, b) => score(b as Agent) - score(a as Agent));
  const seeded = pool as Agent[];
  const chosen = chooseTopK(seeded, Math.min(8, seeded.length));
  if (!chosen) return { agent: (seeded[0] as Agent) ?? null, selector: null };
  return { agent: chosen.chosen, selector: chosen.explainability };
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface SimulateRunOptions {
  /**
   * Optional per-node seed payload. For nodes with NO incoming edges, the
   * provided items replace the default `[{ trigger: "start" }]` stub. Used by
   * the marketplace Hire dialog to feed user input into a one-node ad-hoc run.
   */
  seedInputs?: Record<string, ConveyorItem[]>;
}

export interface SimulatedOrchestrator {
  readonly name: string;
  simulateRun(
    graph: CanvasGraph,
    userId: string,
    workflowId: string | null,
    events?: OrchestratorEvents,
    options?: SimulateRunOptions,
  ): Promise<{ runId: string | null; totalCost: number; lines: ReceiptLine[] }>;
}

export const orchestrator: SimulatedOrchestrator = {
  name: "simulated",

  async simulateRun(graph, userId, workflowId, events, options) {
    const lines: ReceiptLine[] = [];
    let totalCost = 0;

    // V2 — write a graph snapshot at run start so the Vault can replay
    // exact node positions/configs even if the workflow is later edited.
    const { data: run } = await supabase
      .from("runs")
      .insert({
        user_id: userId,
        workflow_id: workflowId,
        status: "running",
        total_cost: 0,
        graph_snapshot: graph as unknown as Json,
      })
      .select()
      .single();
    const runId = run?.id ?? null;

    // Item streams flowing along the conveyor belt (V2 §1).
    const outputs = new Map<string, ConveyorItem[]>();
    const ctx: RunContext = new Map();
    const incoming = new Map<string, string[]>();
    for (const e of graph.edges) {
      const list = incoming.get(e.target) ?? [];
      list.push(e.source);
      incoming.set(e.target, list);
    }

    // Simple ordering — UI builds linear chains; cycles are rejected at connect time.
    for (let i = 0; i < graph.nodes.length; i++) {
      const node = graph.nodes[i];
      const data = node.data;
      events?.onNodeStart?.(node.id);

      const upstreamItems = (incoming.get(node.id) ?? [])
        .map((src) => outputs.get(src) ?? []);
      const seed = options?.seedInputs?.[node.id];
      const inputItems = upstreamItems.length
        ? flatten(upstreamItems)
        : (seed && seed.length ? seed : [wrap({ trigger: "start" })]);

      // ── Structural blocks: free, local, deterministic ────────────────
      if (data.kind === "structural") {
        await sleep(150);
        let out: ConveyorItem[] = inputItems;
        try {
          if (data.skillKey === "splitter" && data.config.splitterRule) {
            out = runSplitter(inputItems, data.config.splitterRule).match;
          } else if (data.skillKey === "collector") {
            out = runCollector(upstreamItems);
          } else if (data.skillKey === "iterator") {
            out = runIterator(inputItems, data.config.iteratorPath ?? "");
          } else if (data.skillKey === "formatter") {
            out = runFormatter(inputItems, data.config.formatterMappings ?? {});
          }
        } catch (err) {
          events?.onBlocked?.(node.id, (err as Error).message);
          lines.push({
            nodeId: node.id, skill: data.label, agentName: "Local Runtime",
            price: 0, rationale: (err as Error).message, status: "blocked", kind: "structural",
          });
          continue;
        }
        outputs.set(node.id, out);
        ctx.set(data.label, out);
        const line: ReceiptLine = {
          nodeId: node.id, skill: data.label, agentName: "Local Runtime",
          price: 0, rationale: `${data.label} · ${out.length} item${out.length === 1 ? "" : "s"}`,
          status: "ok", kind: "structural", itemCount: out.length,
          phasesComplete: ["discovery", "handshake", "execution", "settlement"],
        };
        lines.push(line);
        events?.onNodeDone?.(node.id, line);
        continue;
      }

      // ── Service blocks: 4-phase x402 pipeline (V2 §3.1) ──────────────
      // Phase 1 — Discovery (Eigen-rank pick)
      events?.onPhase?.(node.id, "discovery");
      await sleep(150);
      const picked = await pickAgent(data);
      const agent = picked.agent;
      if (!agent) {
        const reason = "No matching agent for skill";
        events?.onBlocked?.(node.id, reason);
        lines.push({
          nodeId: node.id, skill: data.label, agentName: "—",
          price: 0, rationale: reason, status: "blocked", kind: "service",
        });
        continue;
      }

      // Phase 2 — Handshake (x402 EIP-3009 Auth)
      events?.onPhase?.(node.id, "handshake");
      await sleep(200);
      const authToken = `x402_${Math.random().toString(36).slice(2, 10)}`;

      // Resolve any {{ $node[...] }} expressions in the prompt against the live ctx
      const _resolvedPrompt = resolveExpression(data.config.prompt ?? "", ctx);

      // Phase 3 — Execution (Pub/Sub delivery + work)
      events?.onPhase?.(node.id, "execution");
      const price = Number(agent.price_usdc);
      const debit = await walletProvider.debit(userId, price, `${data.label} via ${agent.name}`);
      if (!debit.ok) {
        const reason = debit.reason ?? "Wallet blocked";
        events?.onBlocked?.(node.id, reason);
        lines.push({
          nodeId: node.id, skill: data.label, agentName: agent.name,
          price: 0, rationale: reason, status: "blocked", kind: "service",
        });
        continue;
      }
      const execMs = Math.min(Math.max(agent.latency_ms, 200), 1500);
      const timeoutMs = Math.max(execMs * 4, 5000);
      const invokeBody = {
        agentId: agent.id,
        authToken,
        input: inputItems.map((it) => it.json),
        timeoutMs,
      };

      type CallPayload =
        | { ok: true; output: unknown; agentName: string }
        | {
          ok: false;
          reason: string;
          code: string;
          agentName?: string;
          failureKind?: string;
          facilitatorVerified?: boolean;
          facilitatorReason?: string;
        };

      let callPayload: CallPayload | null = null;
      let invokeError: string | null = null;

      const invokerBase = (import.meta.env.VITE_X402_INVOKER_URL as string | undefined)?.trim();
      if (invokerBase) {
        const { data: { session } } = await supabase.auth.getSession();
        const token = session?.access_token;
        if (!token) {
          invokeError = "Not signed in — cannot call x402 invoker";
        } else {
          const url = `${invokerBase.replace(/\/$/, "")}/invoke`;
          try {
            const r = await fetch(url, {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${token}`,
              },
              body: JSON.stringify(invokeBody),
            });
            try {
              callPayload = (await r.json()) as CallPayload;
            } catch {
              invokeError = "Invoker returned non-JSON";
            }
            if (!invokeError && !r.ok) invokeError = `Invoker HTTP ${r.status}`;
          } catch (e) {
            invokeError = (e as Error).message ?? "Invoker fetch failed";
          }
        }
      } else {
        // Route to aisa-x402-invoke for the 104 verified AIsa endpoints,
        // x402-call for everything else (legacy + public-API seeds).
        const tpl = (agent as unknown as { invoke_template?: { aisa_x402?: boolean } }).invoke_template;
        const fnName = tpl?.aisa_x402 === true ? "aisa-x402-invoke" : "x402-call";
        const callRes = await supabase.functions.invoke(fnName, { body: invokeBody });
        callPayload = callRes.data as CallPayload | null;
        if (callRes.error) invokeError = callRes.error.message ?? "Edge invoke failed";
      }

      if (invokeError || !callPayload || callPayload.ok === false) {
        const failureKind: PaymentFailureKind =
          (callPayload && callPayload.ok === false && "failureKind" in callPayload
            ? ((callPayload as { failureKind?: string }).failureKind as PaymentFailureKind | undefined)
            : undefined) ?? "upstream_failed";
        const reason = callPayload && callPayload.ok === false
          ? callPayload.reason
          : (invokeError ?? "Endpoint call failed");
        const facilitatorVerified =
          callPayload && callPayload.ok === false && "facilitatorVerified" in callPayload
            ? Boolean((callPayload as { facilitatorVerified?: boolean }).facilitatorVerified)
            : null;
        const facilitatorReason =
          callPayload && callPayload.ok === false && "facilitatorReason" in callPayload
            ? ((callPayload as { facilitatorReason?: string }).facilitatorReason ?? null)
            : null;
        if (runId) {
          await (supabase as any).from("run_steps").insert({
            run_id: runId,
            step_index: i,
            skill: data.skillKey,
            agent_id: agent.id,
            price,
            rationale: reason,
            output_preview: null,
            payment_status: "failed",
            payment_failure_kind: failureKind,
            facilitator_verified: facilitatorVerified,
            facilitator_reason: facilitatorReason,
          });
        }
        // Refund — buyer should not pay for a step that never delivered.
        await walletProvider.credit(userId, price, `Refund · ${data.label} via ${agent.name}`);
        events?.onPaymentFailure?.(node.id, failureKind, reason, facilitatorReason);
        events?.onBlocked?.(node.id, reason);
        lines.push({
          nodeId: node.id, skill: data.label, agentName: agent.name, agentId: agent.id,
          price: 0, rationale: reason, status: "blocked", kind: "service",
          paymentStatus: "failed",
          paymentFailureKind: failureKind,
          facilitatorVerified,
          facilitatorReason,
        });
        continue;
      }

      // Successful real response. Wrap into conveyor items.
      const raw = callPayload.output;
      const toRecord = (v: unknown): Record<string, unknown> =>
        v && typeof v === "object" && !Array.isArray(v)
          ? (v as Record<string, unknown>)
          : { value: v };
      const outItems: ConveyorItem[] = Array.isArray(raw)
        ? raw.map((p) => wrap(toRecord(p)))
        : [wrap(toRecord(raw))];
      outputs.set(node.id, outItems);
      ctx.set(data.label, outItems);

      const rationale = `Verified ✓ · ⭐ ${Number(agent.rating).toFixed(1)} · ${Number(agent.success_rate).toFixed(1)}% · ${agent.latency_ms}ms · auth ${authToken}`;

      let stepId: string | null = null;
      if (runId) {
        const { data: step } = await (supabase as any).from("run_steps").insert({
          run_id: runId, step_index: i,
          skill: data.skillKey, agent_id: agent.id,
          price, rationale, output_preview: previewItems(outItems),
          payment_status: "attempted",
          selector_explainability: picked.selector as unknown as Json,
        }).select().single();
        stepId = step?.id ?? null;
      }

      totalCost += price;
      const line: ReceiptLine = {
        nodeId: node.id, skill: data.label, agentName: agent.name, agentId: agent.id,
        price, rationale, status: "ok", kind: "service",
        outputPreview: previewItems(outItems),
        rawOutput: raw,
        itemCount: outItems.length,
        phasesComplete: ["discovery", "handshake", "execution"],
        runStepId: stepId,
        paymentStatus: "attempted",
        selectorExplain: picked.selector ?? null,
      };
      lines.push(line);
      events?.onNodeDone?.(node.id, line);

      // Phase 4 — Settlement (Circle Nanopayment finality, async)
      void (async () => {
        await sleep(500 + Math.random() * 500);
        events?.onPhase?.(node.id, "settlement");

        if (stepId) {
          const settleResult = await settlement.settle({
            from: userId,
            to: agent.owner_id ?? "platform",
            amount: price,
            memo: `${data.label} via ${agent.name}`,
            runStepId: stepId,
            idempotencyKey: `${runId ?? "norun"}:${stepId}`,
          });
          await (supabase as any)
            .from("run_steps")
            .update({
              payment_status: settleResult.ok ? "settled" : "failed",
              payment_failure_kind: settleResult.ok ? null : "settlement_failed",
              payment_tx_hash: settleResult.txHash ?? null,
              payment_receipt: (settleResult.raw ?? null) as Json | null,
            })
            .eq("id", stepId);
          events?.onSettlement?.(node.id, {
            paymentStatus: settleResult.ok ? "settled" : "failed",
            txHash: settleResult.txHash ?? null,
            failureKind: settleResult.ok ? null : "settlement_failed",
          });
          if (!settleResult.ok) {
            events?.onPaymentFailure?.(node.id, "settlement_failed", settleResult.reason ?? "Settlement failed");
          }
        }

        // V2 §4 — Shadow Audit. Optimistic delivery already happened.
        const verdict = await auditor.auditStep({
          stepId, agentId: agent.id, userId,
          items: outItems,
          schema: (agent as unknown as { output_schema?: unknown }).output_schema ?? null,
        });
        events?.onAudit?.(node.id, verdict);
      })();
    }

    if (runId) {
      await supabase.from("runs").update({ status: "complete", total_cost: totalCost }).eq("id", runId);
    }
    events?.onComplete?.(totalCost, runId);
    return { runId, totalCost, lines };
  },
};
