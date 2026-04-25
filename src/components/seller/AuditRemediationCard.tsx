import { Card } from "@/components/ui/card";
import { Lightbulb, AlertTriangle } from "lucide-react";

interface Remediation {
  summary?: string;
  actions?: string[];
}

interface Props {
  remediation: Remediation | null;
  agentName?: string;
  reason?: string;
}

export function AuditRemediationCard({ remediation, agentName, reason }: Props) {
  if (!remediation) return null;
  return (
    <Card className="glass p-4 border-warning/40">
      <div className="flex items-start gap-3">
        <div className="h-8 w-8 rounded-lg bg-warning/10 flex items-center justify-center shrink-0">
          <Lightbulb className="h-4 w-4 text-warning" />
        </div>
        <div className="flex-1 space-y-2">
          <div>
            <p className="text-sm font-medium">
              {agentName ? `${agentName} — Audit hint` : "Audit hint"}
            </p>
            {reason && (
              <p className="text-xs text-destructive/80 flex items-center gap-1 mt-0.5">
                <AlertTriangle className="h-3 w-3" /> {reason}
              </p>
            )}
          </div>
          <p className="text-xs text-foreground/80">{remediation.summary}</p>
          {remediation.actions && remediation.actions.length > 0 && (
            <ul className="space-y-1 text-xs text-muted-foreground list-disc pl-4">
              {remediation.actions.map((a, i) => (
                <li key={i}>{a}</li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </Card>
  );
}
