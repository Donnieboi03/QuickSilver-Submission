import { useState } from "react";
import type { Agent } from "@/types/agent";
import { Check, Clock, Pencil, Save, X, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";
import { categoryShort, formatPrice } from "@/lib/format";
import { cn } from "@/lib/utils";

interface Props {
  agents: Agent[];
  earningsByAgent: Record<string, number>;
  onChanged: () => void;
  onAudit: (a: Agent) => void;
}

export function ListingsTable({ agents, earningsByAgent, onChanged, onAudit }: Props) {
  const [editing, setEditing] = useState<string | null>(null);
  const [endpoint, setEndpoint] = useState("");
  const [price, setPrice] = useState("");
  const [unlisting, setUnlisting] = useState<Agent | null>(null);
  const [unlistBusy, setUnlistBusy] = useState(false);

  const startEdit = async (a: Agent) => {
    setEditing(a.id);
    setPrice(String(a.price_usdc));
    setEndpoint(""); // clear immediately, then fetch
    // Fetch the owner's private endpoint via the security-definer RPC
    const { data, error } = await supabase.rpc("get_agent_endpoint", { _agent_id: a.id });
    if (error) {
      toast.error("Could not load endpoint", { description: error.message });
    } else if (typeof data === "string") {
      setEndpoint(data);
    }
  };

  const save = async (id: string) => {
    const p = parseFloat(price);
    if (isNaN(p) || p < 0) { toast.error("Invalid price"); return; }
    const { error } = await supabase.from("agents").update({ endpoint_url: endpoint || null, price_usdc: p }).eq("id", id);
    if (error) toast.error("Update failed", { description: error.message });
    else { toast.success("Listing updated"); onChanged(); setEditing(null); }
  };

  const confirmUnlist = async () => {
    if (!unlisting) return;
    setUnlistBusy(true);
    const { error } = await supabase.from("agents").delete().eq("id", unlisting.id);
    setUnlistBusy(false);
    if (error) {
      toast.error("Unlist failed", { description: error.message });
    } else {
      toast.success("Listing removed", { description: `${unlisting.name} is no longer discoverable.` });
      setUnlisting(null);
      onChanged();
    }
  };

  if (agents.length === 0) {
    return (
      <div className="glass mercury-border rounded-xl p-10 text-center">
        <p className="text-sm text-muted-foreground">
          No listings yet. Create your first agent to start earning.
        </p>
      </div>
    );
  }

  return (
    <div className="glass mercury-border rounded-xl overflow-hidden">
      <div className="grid grid-cols-[1fr_auto_auto_auto_auto] gap-4 px-4 py-2.5 border-b border-border/60 text-[10px] uppercase tracking-wider text-muted-foreground">
        <span>Listing</span><span>Status</span><span>Pricing</span><span>Earnings</span><span></span>
      </div>
      <div className="divide-y divide-border/40">
        {agents.map((a) => {
          const isEdit = editing === a.id;
          const earned = earningsByAgent[a.id] ?? 0;
          return (
            <div key={a.id} className="grid grid-cols-[1fr_auto_auto_auto_auto] gap-4 px-4 py-3 items-center">
              <div className="min-w-0">
                <p className="text-sm font-medium truncate">{a.name}</p>
                <p className="text-[11px] text-muted-foreground truncate">
                  <span className="font-mono">{categoryShort[a.category]}</span> · {a.skill}
                </p>
                {isEdit ? (
                  <Input
                    value={endpoint}
                    onChange={(e) => setEndpoint(e.target.value)}
                    placeholder="https://api.example.com/endpoint"
                    className="mt-1.5 h-7 text-xs"
                  />
                ) : (
                  <p className="text-[10px] text-muted-foreground/70 truncate font-mono mt-0.5">
                    quicksilver://agent/{a.id.slice(0, 8)} · endpoint hidden
                  </p>
                )}
              </div>

              <span className={cn(
                "text-[10px] font-medium px-2 py-0.5 rounded inline-flex items-center gap-1",
                a.verification === "verified" && "bg-verified/10 text-verified",
                a.verification === "pending" && "bg-warning/10 text-warning",
                a.verification === "unverified" && "bg-secondary text-muted-foreground",
              )}>
                {a.verification === "verified" && <Check className="h-3 w-3" />}
                {a.verification === "pending" && <Clock className="h-3 w-3" />}
                {a.verification}
              </span>

              {isEdit ? (
                <Input
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  className="w-28 h-7 text-xs font-mono"
                  type="number"
                  step="0.001"
                />
              ) : (
                <span className="text-xs font-mono text-muted-foreground whitespace-nowrap">
                  {formatPrice(a.price_usdc, a.pricing_unit)}
                </span>
              )}

              <span className="text-xs font-mono mercury-text font-semibold whitespace-nowrap">
                ${earned.toFixed(4)}
              </span>

              <div className="flex items-center gap-1">
                {a.verification !== "verified" && (
                  <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => onAudit(a)}>
                    Audit
                  </Button>
                )}
                {isEdit ? (
                  <>
                    <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => save(a.id)}>
                      <Save className="h-3.5 w-3.5" />
                    </Button>
                    <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => setEditing(null)}>
                      <X className="h-3.5 w-3.5" />
                    </Button>
                  </>
                ) : (
                  <>
                    <Button size="sm" variant="ghost" className="h-7 w-7 p-0" onClick={() => startEdit(a)}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 w-7 p-0 text-muted-foreground hover:text-destructive"
                      onClick={() => setUnlisting(a)}
                      title="Unlist agent"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <AlertDialog open={!!unlisting} onOpenChange={(o) => !o && setUnlisting(null)}>
        <AlertDialogContent className="glass mercury-border">
          <AlertDialogHeader>
            <AlertDialogTitle>Unlist this agent?</AlertDialogTitle>
            <AlertDialogDescription>
              <span className="font-medium text-foreground">{unlisting?.name}</span> will be
              removed from discovery and can no longer be hired. Past run history is preserved.
              This cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={unlistBusy}>Keep listing</AlertDialogCancel>
            <AlertDialogAction
              onClick={(e) => { e.preventDefault(); void confirmUnlist(); }}
              disabled={unlistBusy}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {unlistBusy ? "Unlisting…" : "Unlist agent"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
