import { Star, ShieldCheck, AlertTriangle } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  rating: number;
  success: number;
  ratingCount: number;
  refunds: number;
  stake?: number;
}

export function HealthBar({ rating, success, ratingCount, refunds, stake = 0 }: Props) {
  const tier =
    rating >= 4.5 && success >= 97 ? "good"
    : rating >= 3.5 && success >= 90 ? "warn"
    : "bad";

  const pct = Math.min(100, Math.max(0, (rating / 5) * 100));

  return (
    <div className="grid gap-3 md:grid-cols-2">
      <div className="glass mercury-border rounded-xl p-5">
        <div className="flex items-center justify-between mb-3">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Health Bar</p>
          {tier === "good" && (
            <span className="text-[10px] inline-flex items-center gap-1 text-verified">
              <ShieldCheck className="h-3 w-3" /> Top tier
            </span>
          )}
          {tier === "warn" && (
            <span className="text-[10px] inline-flex items-center gap-1 text-warning">
              <AlertTriangle className="h-3 w-3" /> Approaching de-rank
            </span>
          )}
          {tier === "bad" && (
            <span className="text-[10px] inline-flex items-center gap-1 text-destructive">
              <AlertTriangle className="h-3 w-3" /> De-ranking risk
            </span>
          )}
        </div>

        <div className="flex items-baseline gap-3">
          <Star className="h-5 w-5 fill-warning text-warning" />
          <span className="font-mono text-2xl font-semibold">{rating.toFixed(1)}</span>
          <span className="text-xs text-muted-foreground">{ratingCount} reviews</span>
          <span className="text-muted-foreground/40">·</span>
          <span className="font-mono text-sm text-verified">{success.toFixed(1)}% success</span>
        </div>

        <div className="mt-3 h-2 rounded-full bg-secondary overflow-hidden">
          <div
            className={cn(
              "h-full rounded-full transition-all",
              tier === "good" && "bg-verified",
              tier === "warn" && "bg-warning",
              tier === "bad" && "bg-destructive",
            )}
            style={{ width: `${pct}%` }}
          />
        </div>
        {tier === "warn" && (
          <p className="text-[11px] text-warning mt-2">
            Check server latency — agents below 4.5★ lose discovery boost.
          </p>
        )}
      </div>

      <div className="glass mercury-border rounded-xl p-5">
        <p className="text-[10px] uppercase tracking-wider text-muted-foreground mb-3">Escrow & Stake</p>
        <div className="space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">Locked stake</span>
            <span className="font-mono text-lg">${stake.toFixed(2)}</span>
          </div>
          <p className="text-[10px] text-muted-foreground/70 -mt-1.5">
            $5 per verified listing — slashed on audit failure.
          </p>
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">Auto-refunds issued</span>
            <span className="font-mono text-sm">{refunds}</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-xs text-muted-foreground">Verified badge</span>
            <span className={cn(
              "text-xs inline-flex items-center gap-1",
              stake > 0 ? "text-verified" : "text-muted-foreground",
            )}>
              <ShieldCheck className="h-3 w-3" /> {stake > 0 ? "Protected" : "Not yet staked"}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
