import { Card } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Copy, ExternalLink, Loader2, RefreshCw, ShieldCheck, Wallet as WalletIcon } from "lucide-react";
import { useCircleWallet } from "@/hooks/useCircleWallet";
import { SUPPORTED_CHAIN } from "@/lib/wallet/wagmi";
import { toast } from "sonner";
import { useState } from "react";

const CHECKLIST = [
  "Creating Circle wallet",
  "Linking to your account",
  "Funding sandbox balance",
  "Activating",
];

export function CircleWalletCard() {
  const { wallet, loading, provision } = useCircleWallet();
  const [provisioning, setProvisioning] = useState(false);

  const handleProvision = async () => {
    setProvisioning(true);
    const r = await provision();
    setProvisioning(false);
    if (!r.ok) {
      toast.error("Could not provision Circle wallet", { description: r.reason });
    } else {
      toast.success("Circle wallet ready");
    }
  };

  const copyAddr = () => {
    if (!wallet?.address) return;
    void navigator.clipboard.writeText(wallet.address);
    toast.success("Address copied");
  };

  const explorer = wallet?.address
    ? `${SUPPORTED_CHAIN.blockExplorers.default.url}/address/${wallet.address}`
    : null;

  return (
    <Card className="glass mercury-border p-6 relative overflow-hidden">
      <div
        className="absolute inset-0 opacity-20 pointer-events-none"
        style={{ background: "var(--gradient-shimmer)" }}
      />
      <div className="relative flex flex-col gap-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-11 w-11 rounded-xl bg-gradient-mercury shadow-mercury flex items-center justify-center shrink-0">
              <WalletIcon className="h-5 w-5 text-primary-foreground" />
            </div>
            <div>
              <p className="text-xs text-muted-foreground uppercase tracking-wider">
                QuickSilver wallet
              </p>
              <p className="text-sm font-medium">
                {wallet?.status === "active"
                  ? "Circle programmable wallet"
                  : wallet?.status === "pending"
                    ? "Provisioning…"
                    : "Not provisioned"}
              </p>
            </div>
          </div>
          {wallet?.status === "active" && (
            <Badge variant="outline" className="bg-verified/10 text-verified border-verified/40">
              <ShieldCheck className="h-3 w-3 mr-1" />
              Active
            </Badge>
          )}
        </div>

        {loading && !wallet && (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Loading wallet…
          </div>
        )}

        {!loading && !wallet && (
          <div className="space-y-3">
            <p className="text-sm text-muted-foreground">
              Create a Circle programmable wallet to receive payouts and settle on-chain via x402.
            </p>
            <Button
              onClick={handleProvision}
              disabled={provisioning}
              className="bg-gradient-mercury text-primary-foreground hover:opacity-90"
            >
              {provisioning ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
              Provision wallet
            </Button>
          </div>
        )}

        {wallet && wallet.status !== "active" && (
          <div className="space-y-2.5">
            {CHECKLIST.map((label, idx) => {
              const done = idx < (wallet.address ? 2 : 1);
              const active = idx === (wallet.address ? 2 : 1);
              return (
                <div key={label} className="flex items-center gap-2.5 text-sm">
                  <div className="h-4 w-4 flex items-center justify-center">
                    {done ? (
                      <ShieldCheck className="h-4 w-4 text-verified" />
                    ) : active ? (
                      <Loader2 className="h-4 w-4 animate-spin text-primary" />
                    ) : (
                      <div className="h-1.5 w-1.5 rounded-full bg-muted-foreground/30" />
                    )}
                  </div>
                  <span className={done || active ? "text-foreground" : "text-muted-foreground"}>
                    {label}
                  </span>
                </div>
              );
            })}
            <Button
              variant="outline"
              size="sm"
              onClick={handleProvision}
              disabled={provisioning}
              className="mt-1"
            >
              <RefreshCw className="h-3 w-3" /> Retry provisioning
            </Button>
          </div>
        )}

        {wallet?.status === "active" && wallet.address && (
          <>
            <div className="rounded-lg bg-secondary/40 p-3 space-y-1.5">
              <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Address</p>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs flex-1 truncate">{wallet.address}</span>
                <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={copyAddr}>
                  <Copy className="h-3 w-3" />
                </Button>
                {explorer && (
                  <a
                    href={explorer}
                    target="_blank"
                    rel="noreferrer"
                    className="h-7 w-7 inline-flex items-center justify-center rounded-md hover:bg-secondary/60"
                  >
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>
            <div className="flex items-center justify-between text-[11px] text-muted-foreground">
              <span>Chain: {wallet.chain.toUpperCase()}</span>
              {wallet.walletId && <span className="font-mono">{wallet.walletId}</span>}
            </div>
          </>
        )}
      </div>
    </Card>
  );
}
