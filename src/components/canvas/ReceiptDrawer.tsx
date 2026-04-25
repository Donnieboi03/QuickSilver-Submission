import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Copy, ExternalLink, ShieldCheck, AlertTriangle, Check, Loader2 } from "lucide-react";
import type { ReceiptLine } from "@/lib/orchestrator";
import { shortHash } from "@/lib/format";
import { SUPPORTED_CHAIN } from "@/lib/wallet/wagmi";
import { toast } from "sonner";
import { SelectorExplainability } from "@/components/canvas/SelectorExplainability";
import { useCircleArcUsdc } from "@/hooks/useCircleArcUsdc";

interface Props {
  line: ReceiptLine | null;
  onClose: () => void;
}

function PaymentStatusChip({ line }: { line: ReceiptLine }) {
  const status = line.paymentStatus;
  if (line.status === "blocked" || status === "failed") {
    return (
      <Badge variant="outline" className="bg-destructive/10 text-destructive border-destructive/40">
        <AlertTriangle className="h-3 w-3 mr-1" />
        {line.paymentFailureKind?.split("_").join(" ") ?? "failed"}
      </Badge>
    );
  }
  if (status === "settled") {
    return (
      <Badge variant="outline" className="bg-verified/10 text-verified border-verified/40">
        <Check className="h-3 w-3 mr-1" /> Settled
      </Badge>
    );
  }
  if (status === "attempted") {
    return (
      <Badge variant="outline" className="bg-secondary text-muted-foreground">
        <Loader2 className="h-3 w-3 mr-1 animate-spin" /> Pending settlement
      </Badge>
    );
  }
  return null;
}

export function ReceiptDrawer({ line, onClose }: Props) {
  if (!line) return null;
  const { address: circleAddress } = useCircleArcUsdc();
  const open = !!line;
  const txExplorer = line.paymentTxHash
    ? `${SUPPORTED_CHAIN.blockExplorers.default.url}/tx/${line.paymentTxHash}`
    : null;

  const copy = (value: string, label: string) => {
    void navigator.clipboard.writeText(value);
    toast.success(`${label} copied`);
  };

  return (
    <Sheet open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <SheetContent className="glass mercury-border w-full sm:max-w-md overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="font-display flex items-center gap-2">
            Receipt — {line.skill}
          </SheetTitle>
          <SheetDescription>
            {line.kind === "service" ? `Hired ${line.agentName}` : "Local runtime step"}
          </SheetDescription>
        </SheetHeader>

        <div className="mt-5 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase tracking-wider text-muted-foreground">Amount</span>
            <span className="font-mono text-lg font-semibold">${line.price.toFixed(6).replace(/0+$/, "0")}</span>
          </div>

          {line.kind === "service" && circleAddress && (
            <div className="flex items-center justify-between rounded-lg bg-secondary/30 px-3 py-2">
              <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Paid from · Circle (Arc)</span>
              <button
                onClick={() => copy(circleAddress, "Wallet address")}
                className="font-mono text-xs hover:text-primary inline-flex items-center gap-1.5"
                title={circleAddress}
              >
                {shortHash(circleAddress, 6, 4)}
                <Copy className="h-3 w-3" />
              </button>
            </div>
          )}
          {(() => {
            const pricing = (line as unknown as { pricing?: { upstream_usd?: number; qs_fee_usd?: number } }).pricing;
            if (!pricing || pricing.upstream_usd == null || pricing.qs_fee_usd == null) return null;
            return (
              <div className="rounded-lg bg-secondary/30 p-3 text-xs space-y-1.5">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Pricing breakdown</p>
                <div className="flex justify-between font-mono">
                  <span className="text-muted-foreground">AIsa upstream</span>
                  <span>${pricing.upstream_usd.toFixed(6).replace(/0+$/, "0")}</span>
                </div>
                <div className="flex justify-between font-mono">
                  <span className="text-muted-foreground">QuickSilver fee (10%)</span>
                  <span>${pricing.qs_fee_usd.toFixed(6).replace(/0+$/, "0")}</span>
                </div>
              </div>
            );
          })()}

          {line.kind === "service" && (
            <>
              <div className="flex items-center justify-between">
                <span className="text-xs uppercase tracking-wider text-muted-foreground">Status</span>
                <PaymentStatusChip line={line} />
              </div>

              {line.paymentTxHash && (
                <div className="space-y-1.5 rounded-lg bg-secondary/40 p-3">
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Transaction</p>
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs flex-1 truncate">
                      {shortHash(line.paymentTxHash, 10, 8)}
                    </span>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 w-7 p-0"
                      onClick={() => copy(line.paymentTxHash!, "Tx hash")}
                    >
                      <Copy className="h-3 w-3" />
                    </Button>
                    {txExplorer && (
                      <a
                        href={txExplorer}
                        target="_blank"
                        rel="noreferrer"
                        className="h-7 w-7 inline-flex items-center justify-center rounded-md hover:bg-secondary/60"
                      >
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>
              )}

              {line.paymentFailureKind && line.facilitatorReason && (
                <div className="rounded-lg bg-destructive/5 border border-destructive/30 p-3 text-xs text-destructive">
                  <p className="font-medium mb-0.5">Facilitator response</p>
                  <p className="text-foreground/80">{line.facilitatorReason}</p>
                </div>
              )}

              {line.audit && (
                <div className="space-y-1.5 rounded-lg bg-secondary/40 p-3">
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground flex items-center gap-1.5">
                    {line.audit.verdict === "pass" ? (
                      <><ShieldCheck className="h-3 w-3 text-verified" /> Audit verified</>
                    ) : (
                      <><AlertTriangle className="h-3 w-3 text-destructive" /> Audit {line.audit.verdict.split("_").join(" ")}</>
                    )}
                  </p>
                  <p className="text-xs text-foreground/80">{line.audit.notes}</p>
                </div>
              )}
            </>
          )}

          {line.kind === "service" && line.selectorExplain && (
            <div className="flex items-center justify-between rounded-lg bg-secondary/30 p-2 pl-3">
              <span className="text-[10px] uppercase tracking-wider text-muted-foreground">Selector</span>
              <SelectorExplainability explain={line.selectorExplain} chosenAgentId={line.agentId} />
            </div>
          )}

          <div className="space-y-1.5">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Rationale</p>
            <p className="text-xs font-mono text-foreground/80 whitespace-pre-wrap">{line.rationale}</p>
          </div>

          {line.outputPreview && (
            <div className="space-y-1.5">
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Output</p>
              <p className="text-xs font-mono text-foreground/80 whitespace-pre-wrap break-words">{line.outputPreview}</p>
            </div>
          )}

          {line.runStepId && (
            <div className="text-[10px] text-muted-foreground/70 font-mono pt-2 border-t border-border/40">
              step · {line.runStepId.slice(0, 8)}
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  );
}
