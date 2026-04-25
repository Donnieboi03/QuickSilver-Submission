import { useWallet } from "@/hooks/useWallet";
import { useWalletTransactions } from "@/hooks/useWalletTransactions";
import { useFeatureFlag } from "@/hooks/useFeatureFlag";
import { useCircleArcUsdc } from "@/hooks/useCircleArcUsdc";
import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Button } from "@/components/ui/button";
import { useMemo, useState } from "react";
import {
  Wallet as WalletIcon,
  ShieldAlert,
  TrendingDown,
  Activity,
  Receipt,
  ArrowDownRight,
  ArrowLeftRight,
  Sparkles,
} from "lucide-react";
import { ScrollArea } from "@/components/ui/scroll-area";
import { RollingBalance } from "@/components/wallet/RollingBalance";
import { CircleWalletCard } from "@/components/wallet/CircleWalletCard";
import { BridgeTopUpModal } from "@/components/wallet/BridgeTopUpModal";

function formatRelative(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const s = Math.floor(diff / 1000);
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return `${d}d ago`;
}

function formatTxAmount(n: number): string {
  if (n < 0.01) return `$${n.toFixed(6).replace(/0+$/, "").replace(/\.$/, "")}`;
  return `$${n.toFixed(4).replace(/0+$/, "").replace(/\.$/, "")}`;
}

export default function Wallet() {
  const { snapshot } = useWallet();
  const { transactions, loading: txLoading } = useWalletTransactions(50);
  const { balance: arcBalance, address: circleAddress } = useCircleArcUsdc();
  const bridgeFlag = useFeatureFlag("bridge_enabled");
  const [bridgeOpen, setBridgeOpen] = useState(false);

  // Stats derived from transaction history.
  const stats = useMemo(() => {
    const now = Date.now();
    const dayMs = 24 * 60 * 60 * 1000;
    const today = transactions.filter((t) => now - new Date(t.createdAt).getTime() < dayMs);
    const todaySpend = today.reduce((sum, t) => sum + t.price, 0);
    const totalSpend = transactions.reduce((sum, t) => sum + t.price, 0);
    return {
      todaySpend,
      todayCount: today.length,
      totalSpend,
      totalCount: transactions.length,
    };
  }, [transactions]);

  const dailyPct = snapshot ? Math.min(100, (stats.todaySpend / snapshot.maxDailySpend) * 100) : 0;

  return (
    <div className="container py-10 max-w-5xl space-y-6">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-display font-semibold">Wallet</h1>
          <p className="text-sm text-muted-foreground mt-1">
            Your QuickSilver wallet is a Circle programmable wallet on Arc. Top it up via the Circle Faucet to start hiring agents.
          </p>
        </div>
        {bridgeFlag.enabled && (
          <Button variant="outline" onClick={() => setBridgeOpen(true)} className="gap-1.5">
            <ArrowLeftRight className="h-4 w-4" /> Bridge from another chain
          </Button>
        )}
      </div>

      {/* Circle programmable wallet (source of truth for settlement). */}
      <CircleWalletCard />

      {/* In-app balance hero — Spendable === Circle wallet's on-chain USDC balance. */}
      {circleAddress && (
        <Card className="glass mercury-border p-8 relative overflow-hidden">
          <div
            className="absolute inset-0 opacity-30 pointer-events-none"
            style={{ background: "var(--gradient-shimmer)" }}
          />
          <div className="relative flex flex-col md:flex-row md:items-center gap-8">
            <div className="flex items-center gap-5">
              <div className="h-16 w-16 rounded-2xl bg-gradient-mercury shadow-mercury flex items-center justify-center shrink-0">
                <Sparkles className="h-7 w-7 text-primary-foreground" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-xs text-muted-foreground uppercase tracking-wider">Spendable (Circle wallet · Arc)</p>
                </div>
                <p className="text-4xl font-mono font-semibold mercury-text leading-tight">
                  <RollingBalance value={arcBalance} />
                </p>
                <div className="flex items-center gap-1.5 mt-1 text-xs text-muted-foreground">
                  <WalletIcon className="h-3 w-3" />
                  <span>Live USDC at <span className="font-mono">{circleAddress.slice(0, 6)}…{circleAddress.slice(-4)}</span></span>
                </div>
              </div>
            </div>

            <Separator orientation="vertical" className="hidden md:block h-16" />

            <div className="grid grid-cols-3 gap-6 flex-1">
              <div>
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground uppercase tracking-wider">
                  <TrendingDown className="h-3 w-3" /> Today
                </div>
                <p className="font-mono text-lg font-medium mt-1">{formatTxAmount(stats.todaySpend)}</p>
                <p className="text-[11px] text-muted-foreground">{stats.todayCount} txns</p>
              </div>
              <div>
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground uppercase tracking-wider">
                  <Activity className="h-3 w-3" /> Lifetime
                </div>
                <p className="font-mono text-lg font-medium mt-1">{formatTxAmount(stats.totalSpend)}</p>
                <p className="text-[11px] text-muted-foreground">{stats.totalCount} txns</p>
              </div>
              <div>
                <div className="flex items-center gap-1.5 text-xs text-muted-foreground uppercase tracking-wider">
                  <ShieldAlert className="h-3 w-3" /> Daily cap
                </div>
                <p className="font-mono text-lg font-medium mt-1">
                  {dailyPct.toFixed(0)}<span className="text-sm text-muted-foreground">%</span>
                </p>
                <div className="mt-1.5 h-1.5 rounded-full bg-secondary overflow-hidden">
                  <div
                    className="h-full bg-gradient-mercury transition-all"
                    style={{ width: `${dailyPct}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        </Card>
      )}

      <div className="grid grid-cols-1 gap-6">
        {/* Transaction log */}
        <Card className="glass p-6">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-sm font-medium flex items-center gap-2">
                <Receipt className="h-4 w-4 text-muted-foreground" /> Transaction history
              </h2>
            </div>
            <Badge variant="secondary" className="font-mono">
              {transactions.length}
            </Badge>
          </div>

          <ScrollArea className="h-[420px] pr-3 -mr-3">
            {txLoading ? (
              <div className="space-y-2">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div key={i} className="h-14 rounded-lg bg-secondary/40 animate-pulse" />
                ))}
              </div>
            ) : transactions.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-[380px] text-center px-6">
                <div className="h-12 w-12 rounded-full bg-secondary flex items-center justify-center mb-3">
                  <Receipt className="h-5 w-5 text-muted-foreground" />
                </div>
                <p className="text-sm font-medium">No transactions yet</p>
                <p className="text-xs text-muted-foreground mt-1 max-w-xs">
                  Run a workflow on the Canvas to start hiring agents. Each step you run shows up here.
                </p>
              </div>
            ) : (
              <ul className="space-y-1.5">
                {transactions.map((tx) => (
                  <li
                    key={tx.id}
                    className="group flex items-start gap-3 p-3 rounded-lg border border-transparent hover:border-border hover:bg-secondary/40 transition-colors"
                  >
                    <div className="h-8 w-8 rounded-lg bg-destructive/10 flex items-center justify-center shrink-0 mt-0.5">
                      <ArrowDownRight className="h-4 w-4 text-destructive" />
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-sm font-medium truncate">
                          {tx.agentName ?? "Auto-selected agent"}
                        </p>
                        <p className="font-mono text-sm font-semibold text-destructive shrink-0">
                          −{formatTxAmount(tx.price)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 mt-0.5 text-xs text-muted-foreground">
                        <Badge variant="outline" className="font-mono text-[10px] px-1.5 py-0 h-4">
                          {tx.skill}
                        </Badge>
                        <span>·</span>
                        <span>{formatRelative(tx.createdAt)}</span>
                        {tx.runStatus === "complete" && (
                          <>
                            <span>·</span>
                            <span className="text-verified">complete</span>
                          </>
                        )}
                      </div>
                      {tx.rationale && (
                        <p className="text-[11px] text-muted-foreground/80 mt-1 truncate">
                          {tx.rationale}
                        </p>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </ScrollArea>
        </Card>
      </div>

      <BridgeTopUpModal open={bridgeOpen} onOpenChange={setBridgeOpen} />
    </div>
  );
}
