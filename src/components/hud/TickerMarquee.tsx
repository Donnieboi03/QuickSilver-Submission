import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

interface Props {
  items: string[];
  /** Pixels per second — slower = more readable, faster = more "alive". */
  speed?: number;
  className?: string;
}

/**
 * Auto-scrolling marquee for the transaction ticker. Duplicates the content
 * once so the loop is seamless. Pauses on hover.
 */
export function TickerMarquee({ items, speed = 60, className }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const [duration, setDuration] = useState(20);

  useEffect(() => {
    if (!trackRef.current) return;
    // Half because we render the items twice for a seamless loop.
    const trackWidth = trackRef.current.scrollWidth / 2;
    setDuration(Math.max(10, trackWidth / speed));
  }, [items, speed]);

  if (items.length === 0) {
    return (
      <div className={cn("text-xs text-muted-foreground/70 italic", className)}>
        Awaiting first settlement…
      </div>
    );
  }

  const doubled = [...items, ...items];

  return (
    <div
      ref={containerRef}
      className={cn("relative overflow-hidden whitespace-nowrap", className)}
      style={{ maskImage: "linear-gradient(90deg, transparent, #000 8%, #000 92%, transparent)" }}
    >
      <div
        ref={trackRef}
        className="inline-flex gap-8 animate-[ticker_var(--dur)_linear_infinite] hover:[animation-play-state:paused]"
        style={{ "--dur": `${duration}s` } as React.CSSProperties}
      >
        {doubled.map((line, i) => (
          <span key={i} className="text-xs font-mono text-muted-foreground">
            {line}
          </span>
        ))}
      </div>
    </div>
  );
}
