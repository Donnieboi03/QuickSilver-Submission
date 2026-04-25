import { useEffect, useState } from "react";
import { ArrowUp } from "lucide-react";
import type { Window } from "@/hooks/useSellerStats";
import { cn } from "@/lib/utils";

interface Props {
  earnings: number;
  window: Window;
  onWindow: (w: Window) => void;
}

export function RevenueStream({ earnings, window, onWindow }: Props) {
  const [flash, setFlash] = useState(false);
  const [delta, setDelta] = useState(0);
  const [prev, setPrev] = useState(earnings);

  useEffect(() => {
    if (earnings > prev) {
      setDelta(earnings - prev);
      setFlash(true);
      const t = setTimeout(() => setFlash(false), 1400);
      return () => clearTimeout(t);
    }
    setPrev(earnings);
  }, [earnings, prev]);

  const windows: Array<{ k: Window; l: string }> = [
    { k: "today", l: "Today" }, { k: "7d", l: "7d" }, { k: "all", l: "All" },
  ];

  return (
    <div className="glass mercury-border rounded-xl p-6">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground">Revenue Stream</p>
          <div className="flex items-baseline gap-3 mt-2">
            <p className={cn("text-4xl font-mono font-semibold mercury-text transition-all", flash && "scale-105")}>
              ${earnings.toFixed(4)}
            </p>
            {delta > 0 && flash && (
              <span className="inline-flex items-center gap-1 text-xs text-verified animate-fade-in">
                <ArrowUp className="h-3 w-3" /> +${delta.toFixed(4)}
              </span>
            )}
          </div>
          <p className="text-xs text-muted-foreground mt-1.5 flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-verified animate-mercury-pulse" />
            Settled instantly · simulated USDC
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-secondary/40">
          {windows.map((w) => (
            <button
              key={w.k}
              onClick={() => onWindow(w.k)}
              className={cn(
                "px-2.5 py-1 rounded-md text-xs font-medium transition-colors",
                window === w.k ? "bg-card text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {w.l}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
