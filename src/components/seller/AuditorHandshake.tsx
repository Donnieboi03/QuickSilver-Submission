import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { ShieldCheck, Loader2, AlertCircle } from "lucide-react";
import type { Agent } from "@/types/agent";
import { walletProvider } from "@/lib/wallet";
import { auditor } from "@/lib/auditor";
import { useAuth } from "@/contexts/AuthContext";
import { useWallet } from "@/hooks/useWallet";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface Props {
  agent: Agent | null;
  onClose: () => void;
  onComplete: () => void;
}

const FEE = 5.0;

export function AuditorHandshake({ agent, onClose, onComplete }: Props) {
  const { user } = useAuth();
  const { refresh: refreshWallet } = useWallet();
  const [phase, setPhase] = useState<"idle" | "running" | "passed" | "failed">("idle");
  const [notes, setNotes] = useState<string>("");

  const reset = () => { setPhase("idle"); setNotes(""); };

  const run = async () => {
    if (!agent || !user) return;
    setPhase("running");

    // Audit fee is a one-time verification charge. Preflight against the live
    // Circle balance via the wallet provider (no longer the simulated ledger).
    const snap = await walletProvider.getSnapshot(user.id);
    if (!snap) {
      toast.error("Audit blocked", { description: "Wallet not found" });
      setPhase("idle");
      return;
    }
    if (snap.killSwitch) {
      toast.error("Audit blocked", { description: "Kill switch is on" });
      setPhase("idle");
      return;
    }
    if (snap.balanceUsdc < FEE) {
      toast.error("Audit blocked", { description: "Insufficient balance" });
      setPhase("idle");
      return;
    }
    refreshWallet();

    const result = await auditor.audit(agent.id);
    await supabase.from("audits").insert({
      agent_id: agent.id, status: result.status, notes: result.notes,
    });

    if (result.status === "verified") {
      // Baseline 4.0 rating if first audit
      if (Number(agent.rating) === 0) {
        await supabase.from("agents").update({ rating: 4.0, rating_count: 1 }).eq("id", agent.id);
      }
      setPhase("passed");
      setNotes(result.notes);
      toast.success("Verified ✓", { description: "Your agent is now in the discovery pool." });
      onComplete();
    } else {
      setPhase("failed");
      setNotes(result.notes);
      toast.error("Audit failed", { description: result.notes });
    }
  };

  return (
    <Dialog open={!!agent} onOpenChange={(o) => { if (!o) { reset(); onClose(); } }}>
      <DialogContent className="glass mercury-border max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-verified" />
            Auditor Handshake
          </DialogTitle>
          <DialogDescription>
            Pay a one-time ${FEE.toFixed(2)} verification fee. The Auditor pings your endpoint with a test prompt and grants the Verified badge if it passes.
          </DialogDescription>
        </DialogHeader>

        {agent && (
          <div className="rounded-lg bg-secondary/40 p-3 text-sm">
            <p className="font-medium">{agent.name}</p>
            <p className="text-xs text-muted-foreground mt-0.5 font-mono truncate">
              quicksilver://agent/{agent.id.slice(0, 8)}
            </p>
          </div>
        )}

        {phase === "running" && (
          <div className="flex items-center gap-3 text-sm text-muted-foreground py-3">
            <Loader2 className="h-4 w-4 animate-spin" />
            Running quality check…
          </div>
        )}

        {phase === "passed" && (
          <div className="rounded-lg bg-verified/10 border border-verified/30 p-3 text-sm text-verified">
            <p className="font-medium flex items-center gap-2">
              <ShieldCheck className="h-4 w-4" /> Verified
            </p>
            <p className="text-xs mt-1 text-foreground/80">{notes}</p>
          </div>
        )}

        {phase === "failed" && (
          <div className="rounded-lg bg-destructive/10 border border-destructive/30 p-3 text-sm text-destructive">
            <p className="font-medium flex items-center gap-2">
              <AlertCircle className="h-4 w-4" /> Failed
            </p>
            <p className="text-xs mt-1 text-foreground/80">{notes}</p>
          </div>
        )}

        <DialogFooter>
          {phase === "idle" && (
            <Button onClick={run} className="bg-gradient-mercury text-primary-foreground hover:opacity-90">
              Run Quality Check (${FEE.toFixed(2)})
            </Button>
          )}
          {phase === "failed" && (
            <Button onClick={() => setPhase("idle")} variant="outline">Try again</Button>
          )}
          {(phase === "passed" || phase === "failed") && (
            <Button onClick={() => { reset(); onClose(); }} variant="ghost">Close</Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
