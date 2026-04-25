import { useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { useSellerStats, type Window } from "@/hooks/useSellerStats";
import { useSellerAuditFeed } from "@/hooks/useSellerAuditFeed";
import { RevenueStream } from "@/components/seller/RevenueStream";
import { Observability } from "@/components/seller/Observability";
import { HealthBar } from "@/components/seller/HealthBar";
import { ListingsTable } from "@/components/seller/ListingsTable";
import { ListAgentSheet } from "@/components/seller/ListAgentSheet";
import { AuditorHandshake } from "@/components/seller/AuditorHandshake";
import { AuditRemediationCard } from "@/components/seller/AuditRemediationCard";
import { Button } from "@/components/ui/button";
import { Plus, Store, Loader2 } from "lucide-react";
import type { Agent } from "@/types/agent";

export default function Seller() {
  const { roles, becomeSeller } = useAuth();
  const isSeller = roles.includes("seller");

  const [window, setWindow] = useState<Window>("7d");
  const { stats, refresh } = useSellerStats(window);
  const { items: auditHints } = useSellerAuditFeed(6);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [auditing, setAuditing] = useState<Agent | null>(null);
  const [becoming, setBecoming] = useState(false);

  if (!isSeller) {
    return (
      <div className="container py-16">
        <div className="max-w-md mx-auto glass mercury-border rounded-2xl p-10 text-center">
          <div className="h-12 w-12 rounded-xl bg-gradient-mercury shadow-mercury mx-auto mb-4 flex items-center justify-center">
            <Store className="h-5 w-5 text-primary-foreground" />
          </div>
          <h1 className="text-2xl font-display font-semibold">Become a seller</h1>
          <p className="text-sm text-muted-foreground mt-2">
            List agents, run the Auditor handshake, and earn USDC instantly when buyers hire your work.
          </p>
          <Button
            className="mt-6 bg-gradient-mercury text-primary-foreground hover:opacity-90"
            disabled={becoming}
            onClick={async () => { setBecoming(true); await becomeSeller(); setBecoming(false); }}
          >
            {becoming ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
            Activate seller mode
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="container py-6 md:py-10 space-y-6">
      <div className="flex items-end justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl md:text-3xl font-display font-semibold tracking-tight">
            <span className="mercury-text">Seller</span> Dashboard
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Manage listings, watch earnings settle in real time, and keep your Verified badge.
          </p>
        </div>
        <Button onClick={() => setSheetOpen(true)} className="bg-gradient-mercury text-primary-foreground hover:opacity-90">
          <Plus className="h-4 w-4" /> List an agent
        </Button>
      </div>

      <RevenueStream earnings={stats.earnings} window={window} onWindow={setWindow} />

      <Observability
        series={stats.series}
        totalRequests={stats.totalRequests}
        earnings={stats.earnings}
        avgLatency={
          stats.agents.length
            ? stats.agents.reduce((s, a) => s + a.latency_ms, 0) / stats.agents.length
            : 0
        }
        successRate={stats.avgSuccess}
        agents={stats.agents}
        requestsByAgent={stats.requestsByAgent}
        window={window}
      />

      <HealthBar
        rating={stats.avgRating}
        success={stats.avgSuccess}
        ratingCount={stats.totalRatingCount}
        refunds={stats.refunds}
        stake={stats.agents.filter((a) => a.verification === "verified").length * 5}
      />

      <section className="space-y-2">
        <h2 className="text-sm uppercase tracking-wider text-muted-foreground">My Listings</h2>
        <ListingsTable
          agents={stats.agents}
          earningsByAgent={stats.earningsByAgent}
          onChanged={refresh}
          onAudit={(a) => setAuditing(a)}
        />
      </section>

      {auditHints.length > 0 && (
        <section className="space-y-2">
          <h2 className="text-sm uppercase tracking-wider text-muted-foreground">Audit Hints</h2>
          <div className="grid gap-2 md:grid-cols-2">
            {auditHints.map((item) => (
              <AuditRemediationCard
                key={item.id}
                agentName={item.agentName}
                reason={item.notes ?? item.kind.replace(/_/g, " ")}
                remediation={item.remediation ?? { summary: "Awaiting Gemini remediation hint…", actions: [] }}
              />
            ))}
          </div>
        </section>
      )}

      <ListAgentSheet open={sheetOpen} onOpenChange={setSheetOpen} onCreated={() => refresh()} />
      <AuditorHandshake
        agent={auditing}
        onClose={() => setAuditing(null)}
        onComplete={refresh}
      />
    </div>
  );
}
