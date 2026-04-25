import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

interface Props {
  value: number;
  /** Format hook — defaults to integer-with-thousands. */
  format?: (n: number) => string;
  /** Tween duration in ms. */
  duration?: number;
  className?: string;
}

const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

/**
 * Tweens between successive numeric values. Used for the HUD "rolling digit"
 * effect on totals like Tasks Completed and Volume Tracker.
 */
export function RollingNumber({
  value,
  format = (n) => Math.round(n).toLocaleString(),
  duration = 700,
  className,
}: Props) {
  const [display, setDisplay] = useState(value);
  const fromRef = useRef(value);
  const startRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (value === display) return;
    fromRef.current = display;
    startRef.current = performance.now();

    const step = (now: number) => {
      const t = Math.min(1, (now - (startRef.current ?? now)) / duration);
      const next = fromRef.current + (value - fromRef.current) * easeOutCubic(t);
      setDisplay(next);
      if (t < 1) rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);

    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, duration]);

  return (
    <span className={cn("tabular-nums", className)}>{format(display)}</span>
  );
}
