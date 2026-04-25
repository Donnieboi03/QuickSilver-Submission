import { Handle, Position, type NodeProps } from "reactflow";
import { blockByKey } from "./blockTypes";
import type { SkillBlockData } from "@/lib/orchestrator";
import { cn } from "@/lib/utils";
import { Loader2, Check, Ban } from "lucide-react";

export function SkillBlockNode({ data, selected }: NodeProps<SkillBlockData>) {
  const meta = blockByKey(data.skillKey);
  const Icon = meta?.icon;
  const status = data.status ?? "idle";
  const isStructural = data.kind === "structural";
  const isSplitter = data.skillKey === "splitter";

  return (
    <div
      className={cn(
        "glass mercury-border px-3 py-2.5 min-w-[180px] transition-all",
        isStructural ? "rounded-md border-dashed" : "rounded-xl",
        selected && "shadow-mercury",
        status === "running" && "animate-mercury-pulse",
        status === "blocked" && "border-destructive/60",
        status === "done" && "border-verified/40",
      )}
    >
      <Handle type="target" position={Position.Left} className="!bg-primary !w-2.5 !h-2.5 !border-background" />

      <div className="flex items-center gap-2">
        {Icon && (
          <div
            className={cn(
              "h-7 w-7 flex items-center justify-center shrink-0",
              isStructural ? "rounded-sm" : "rounded-md",
            )}
            style={{ background: `linear-gradient(135deg, hsl(var(--mercury-700)), hsl(var(--mercury-500)))` }}
          >
            <Icon className="h-3.5 w-3.5 text-primary-foreground" />
          </div>
        )}
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold truncate">{data.label}</p>
        </div>
        <div className="shrink-0">
          {status === "running" && <Loader2 className="h-3.5 w-3.5 animate-spin text-accent" />}
          {status === "done" && <Check className="h-3.5 w-3.5 text-verified" />}
          {status === "blocked" && <Ban className="h-3.5 w-3.5 text-destructive" />}
        </div>
      </div>

      {data.pinnedAgentId && data.hiredAgent && (
        <div className="mt-2 flex items-center justify-between text-[10px] font-mono text-muted-foreground border-t border-border/40 pt-1.5">
          <span>⭐ {data.hiredAgent.rating.toFixed(1)}</span>
          <span className="text-foreground/90">${data.hiredAgent.price.toFixed(4)}</span>
        </div>
      )}

      {/* Splitter exposes match / rest output handles. Other blocks have one. */}
      {isSplitter ? (
        <>
          <Handle
            type="source"
            position={Position.Right}
            id="match"
            style={{ top: "35%" }}
            className="!bg-verified !w-2.5 !h-2.5 !border-background"
          />
          <Handle
            type="source"
            position={Position.Right}
            id="rest"
            style={{ top: "70%" }}
            className="!bg-muted-foreground !w-2.5 !h-2.5 !border-background"
          />
        </>
      ) : (
        <Handle type="source" position={Position.Right} className="!bg-primary !w-2.5 !h-2.5 !border-background" />
      )}
    </div>
  );
}
