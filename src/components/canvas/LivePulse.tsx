import type { ReceiptLine, PipelinePhase, PaymentFailureKind } from "@/lib/orchestrator";
import { cn } from "@/lib/utils";
import { Activity, Check, AlertTriangle, ShieldCheck, Loader2 } from "lucide-react";
import { shortHash, formatCost } from "@/lib/format";

interface Props {
  lines: ReceiptLine[];
  total: number;
  running: boolean;
  onSelect?: (line: ReceiptLine) => void;
}

const PHASES: { key: PipelinePhase; short: string; label: string }[] = [
  { key: "discovery", short: "D", label: "Discovery" },
  { key: "handshake", short: "H", label: "x402 Handshake" },
  { key: "execution", short: "E", label: "Execution" },
  { key: "settlement", short: "S", label: "Settlement" },
];

function PhaseStrip({ done }: { done: PipelinePhase[] | undefined }) {
  const set = new Set(done ?? []);
  return (
    <div className="flex items-center gap-0.5">
      {PHASES.map((p) => (
        <span
          key={p.key}
          title={p.label}
          className={cn(
            "h-1 w-2.5 rounded-full",
            set.has(p.key) ? "bg-gradient-mercury" : "bg-secondary",
          )}
        />
      ))}
    </div>
  );
}

function AuditBadge({ audit }: { audit: ReceiptLine["audit"] }) {
  if (!audit) return <span className="text-[9px] text-muted-foreground/60">auditing…</span>;
  if (audit.verdict === "pass") {
    return (
      <span title={audit.notes} className="inline-flex items-center gap-0.5 text-verified">
        <ShieldCheck className="h-2.5 w-2.5" /> verified
      </span>
    );
  }
  return (
    <span title={audit.notes} className="inline-flex items-center gap-0.5 text-destructive">
      <AlertTriangle className="h-2.5 w-2.5" />
      {audit.verdict === "contract_violation" ? "contract" : "fail"}
    </span>
  );
}

function SettlementChip({ line }: { line: ReceiptLine }) {
  if (line.kind !== "service") return null;
  if (line.paymentStatus === "settled") {
    return (
      <span title={line.paymentTxHash ?? undefined} className="inline-flex items-center gap-0.5 text-verified">
        <Check className="h-2.5 w-2.5" />
        {line.paymentTxHash ? shortHash(line.paymentTxHash, 4, 4) : "settled"}
      </span>
    );
  }
  if (line.paymentStatus === "attempted") {
    return (
      <span className="inline-flex items-center gap-0.5 text-muted-foreground">
        <Loader2 className="h-2.5 w-2.5 animate-spin" /> pending
      </span>
    );
  }
  return null;
}

/**
 * Failure-stage badge replaces the generic "blocked" pill so the user can see
 * exactly which stage of the x402 pipeline broke (Pay · Verify · Deliver).
 * Uses the standardized PaymentFailureKind taxonomy.
 */
function FailureStageBadge({ line }: { line: ReceiptLine }) {
  const kind = line.paymentFailureKind;
  let stage: "pay" | "verify" | "deliver" = "deliver";
  if (kind === "payment_failed") stage = "pay";
  else if (kind === "facilitator_verification_failed") stage = "verify";
  return (
    <div className="flex items-center gap-1 text-[9px] uppercase tracking-wider">
      <span className={cn("px-1 py-0.5 rounded", stage === "pay" ? "bg-destructive/20 text-destructive" : "bg-secondary text-muted-foreground/60")}>pay</span>
      <span className={cn("px-1 py-0.5 rounded", stage === "verify" ? "bg-destructive/20 text-destructive" : "bg-secondary text-muted-foreground/60")}>verify</span>
      <span className={cn("px-1 py-0.5 rounded", stage === "deliver" ? "bg-destructive/20 text-destructive" : "bg-secondary text-muted-foreground/60")}>deliver</span>
    </div>
  );
}

const FAILURE_LABEL: Record<PaymentFailureKind, string> = {
  payment_failed: "Payment rejected",
  facilitator_verification_failed: "Verification failed",
  endpoint_failed: "Endpoint error",
  upstream_failed: "Upstream error",
  settlement_failed: "Settlement failed",
};

/**
 * Inline reason block shown under any blocked step. Surfaces:
 *  - a short, human-friendly failure label (when we have a PaymentFailureKind),
 *  - the orchestrator's rationale (e.g. wallet cap, "no matching agent"),
 *  - the facilitator's reason if x402 verification was the culprit.
 */
function FailureReason({ line }: { line: ReceiptLine }) {
  const label = line.paymentFailureKind ? FAILURE_LABEL[line.paymentFailureKind] : null;
  return (
    <div className="text-[10px] leading-snug text-destructive/90 space-y-0.5">
      {label && (
        <div className="flex items-center gap-1 font-semibold uppercase tracking-wider">
          <AlertTriangle className="h-2.5 w-2.5" />
          <span>{label}</span>
        </div>
      )}
      {line.rationale && (
        <p className="text-destructive/80 break-words whitespace-normal font-sans normal-case tracking-normal">
          {line.rationale}
        </p>
      )}
      {line.facilitatorReason && (
        <p className="text-muted-foreground break-words whitespace-normal font-sans normal-case tracking-normal">
          Facilitator: {line.facilitatorReason}
        </p>
      )}
    </div>
  );
}

export function LivePulse({ lines, total, running, onSelect }: Props) {
  return (
    <aside className="glass mercury-border rounded-xl p-3 w-64">
      <div className="flex items-center justify-between mb-2">
        <p className="text-[10px] uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
          <Activity className={cn("h-3 w-3", running ? "text-accent animate-mercury-pulse" : "text-muted-foreground")} />
          Live Pulse
        </p>
        <span className="text-[10px] font-mono text-muted-foreground">{lines.length} step{lines.length === 1 ? "" : "s"}</span>
      </div>

      <div className="space-y-1.5 max-h-64 overflow-y-auto">
        {lines.length === 0 ? (
          <p className="text-[11px] text-muted-foreground/70 italic py-2">
            Run a simulation to see receipts stream in.
          </p>
        ) : (
          lines.map((l, i) => {
            const clickable = !!onSelect && (l.kind === "service" || l.audit != null);
            return (
              <button
                key={`${l.nodeId}-${i}`}
                type="button"
                disabled={!clickable}
                onClick={() => clickable && onSelect?.(l)}
                className={cn(
                  "w-full text-left text-[11px] font-mono px-2 py-1.5 rounded animate-fade-in space-y-1 transition-colors",
                  clickable && "hover:ring-1 hover:ring-mercury-500/40 cursor-pointer",
                  l.status === "blocked"
                    ? "bg-destructive/10 text-destructive"
                    : l.kind === "structural"
                      ? "bg-muted/40 text-foreground/80"
                      : "bg-secondary/40 text-foreground/90",
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate">
                    {i + 1}. {l.skill}{" "}
                    <span className="text-muted-foreground">→ {l.agentName}</span>
                  </span>
                  <span className="shrink-0">
                    {l.status === "blocked"
                      ? "blocked"
                      : l.kind === "structural"
                        ? <Check className="h-2.5 w-2.5 text-verified inline" />
                        : formatCost(l.price)}
                  </span>
                </div>
                {l.status === "ok" && (
                  <div className="flex items-center justify-between gap-2 text-[9px]">
                    <PhaseStrip done={l.phasesComplete} />
                    <span className="flex items-center gap-1.5">
                      {l.itemCount != null && (
                        <span className="text-muted-foreground">{l.itemCount} item{l.itemCount === 1 ? "" : "s"}</span>
                      )}
                      {l.kind === "service" && <SettlementChip line={l} />}
                      {l.kind === "service" && <AuditBadge audit={l.audit} />}
                    </span>
                  </div>
                )}
                {l.status === "blocked" && (
                  <div className="space-y-1 pt-0.5">
                    {l.kind === "service" && l.paymentFailureKind && (
                      <FailureStageBadge line={l} />
                    )}
                    <FailureReason line={l} />
                  </div>
                )}
              </button>
            );
          })
        )}
      </div>

      <div className="border-t border-border/40 pt-2 mt-2 flex items-center justify-between">
        <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Total</span>
        <span className="font-mono text-sm mercury-text font-semibold">{formatCost(total)}</span>
      </div>
    </aside>
  );
}
