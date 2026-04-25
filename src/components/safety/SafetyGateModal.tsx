import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ArrowRight, Coins, Bot, Loader2 } from "lucide-react";
import { formatBalance, formatCost } from "@/lib/format";
import type { ReactNode } from "react";

export type SafetyGateMode = "deposit" | "run";

interface AgentSummary {
  name: string;
  price: number;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  mode: SafetyGateMode;
  /** Current balance before this action. */
  currentBalance: number;
  /** For deposit: amount to add (positive). For run: total estimated cost. */
  amount: number;
  /** Run mode only — list of distinct agents being hired. */
  agents?: AgentSummary[];
  /** Network/protocol fee. Defaults to $0.0001 (deposit) / $0 (run). */
  fee?: number;
  /** Per-task safety cap from the wallet, used to warn if any agent exceeds it. */
  perTaskCap?: number;
  /** Daily spend cap and today's actual spend, used to surface a warning. */
  dailyCap?: number;
  todaySpend?: number;
  /** Fired after the user holds to 100%. */
  onConfirm: () => void | Promise<void>;
  /** Optional spinner control while the parent is settling. */
  busy?: boolean;
}

export function SafetyGateModal({
  open,
  onOpenChange,
  mode,
  currentBalance,
  amount,
  agents = [],
  fee,
  perTaskCap,
  dailyCap,
  todaySpend = 0,
  onConfirm,
  busy = false,
}: Props) {
  const effectiveFee = fee ?? (mode === "deposit" ? 0.0001 : 0);
  const isDeposit = mode === "deposit";
  const projected = isDeposit
    ? currentBalance + amount - effectiveFee
    : currentBalance - amount;

  const overPerTask = !isDeposit && perTaskCap != null
    && agents.some((a) => a.price > perTaskCap);
  const overDaily = !isDeposit && dailyCap != null
    && (todaySpend + amount) > dailyCap;
  const insufficient = !isDeposit && projected < 0;
  const blocking = insufficient;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="glass mercury-border sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display flex items-center gap-2">
            {isDeposit ? <Coins className="h-4 w-4 text-verified" /> : <Bot className="h-4 w-4 text-accent" />}
            {isDeposit ? "Confirm deposit" : "Authorize run"}
          </DialogTitle>
          <DialogDescription>
            {isDeposit
              ? "Review the financial impact, then hold to authorize."
              : "Optimistic settlement — funds are reserved up front, audits follow."}
          </DialogDescription>
        </DialogHeader>

        {/* Stage 1 — Financial impact */}
        <div className="rounded-lg border border-border/60 bg-secondary/30 divide-y divide-border/40 text-sm">
          <Row label={isDeposit ? "Incoming USDC" : "Estimated cost"}>
            <span className="font-mono text-foreground">
              {isDeposit ? "+" : "−"}{isDeposit ? formatBalance(amount) : formatCost(amount)}
            </span>
          </Row>
          {effectiveFee > 0 && (
            <Row label="Network fee">
              <span className="font-mono text-muted-foreground">−${effectiveFee.toFixed(4)}</span>
            </Row>
          )}
          <Row label={isDeposit ? "Current balance" : "Circle balance"}>
            <span className="font-mono text-muted-foreground">{formatBalance(currentBalance)}</span>
          </Row>
          <Row label={isDeposit ? "New balance" : "Projected Circle balance"} emphasis>
            <span className="inline-flex items-center gap-1.5 font-mono">
              <span className="text-muted-foreground">{formatBalance(currentBalance)}</span>
              <ArrowRight className="h-3 w-3 text-muted-foreground" />
              <span className={blocking ? "text-destructive" : "text-foreground"}>
                {formatBalance(projected)}
              </span>
            </span>
          </Row>
        </div>

        {/* Run-mode agent tally */}
        {!isDeposit && agents.length > 0 && (
          <div className="rounded-lg border border-border/60 p-3 text-sm space-y-2">
            <p className="text-xs uppercase tracking-wider text-muted-foreground">
              Hiring {agents.length} agent{agents.length === 1 ? "" : "s"}
            </p>
            <ul className="space-y-1 max-h-40 overflow-y-auto">
              {agents.map((a, i) => (
                <li key={`${a.name}-${i}`} className="flex items-center justify-between text-xs">
                  <span className="truncate flex-1 mr-2">{a.name}</span>
                  <span className="font-mono text-muted-foreground shrink-0">
                    {formatCost(a.price)}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Warnings */}

        {(insufficient || overPerTask || overDaily) && (
          <div className="rounded-lg bg-destructive/10 border border-destructive/30 p-3 text-xs space-y-1">
            {insufficient && <p className="text-destructive">Insufficient balance.</p>}
            {overPerTask && (
              <p className="text-destructive">
                One or more agents exceed your per-task cap (${perTaskCap?.toFixed(3)}).
                Adjust caps in Safety Desk or unpin those agents.
              </p>
            )}
            {overDaily && (
              <p className="text-destructive">
                This would exceed today's daily spend cap (${dailyCap?.toFixed(2)}).
              </p>
            )}
          </div>
        )}

        {/* Stage 2 — Confirm */}
        <Button
          disabled={blocking || busy}
          onClick={() => void onConfirm()}
          className="w-full h-11"
          variant={isDeposit ? "default" : "default"}
        >
          {busy ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin mr-2" /> Authorizing…
            </>
          ) : (
            isDeposit ? "Confirm deposit" : "Authorize run"
          )}
        </Button>
      </DialogContent>
    </Dialog>
  );
}

function Row({ label, children, emphasis }: { label: string; children: ReactNode; emphasis?: boolean }) {
  return (
    <div className="flex items-center justify-between px-3 py-2">
      <span className={emphasis ? "text-foreground font-medium" : "text-muted-foreground text-xs uppercase tracking-wider"}>
        {label}
      </span>
      {children}
    </div>
  );
}
