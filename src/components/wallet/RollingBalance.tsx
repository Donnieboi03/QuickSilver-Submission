import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";

interface Props {
  value: number | string | null | undefined;
  /** Tween duration in ms. */
  duration?: number;
  className?: string;
  /** Decimal places to render. Default 2. */
  decimals?: number;
  /** Disable the green/red flash on change. */
  noFlash?: boolean;
}

const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);

/**
 * Animates the wallet balance as it changes — "rolls" the digits over a
 * brief tween rather than snapping. Flashes green on increase, red on
 * decrease. Uses tabular-nums for a stable layout.
 */
export function RollingBalance({
  value,
  duration = 600,
  decimals = 2,
  className,
  noFlash = false,
}: Props) {
  const numeric = value == null ? null : (typeof value === "string" ? parseFloat(value) : value);
  const [display, setDisplay] = useState<number>(numeric ?? 0);
  const [flash, setFlash] = useState<"up" | "down" | null>(null);
  const fromRef = useRef(display);
  const startRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const flashTimerRef = useRef<number | null>(null);
  const initialisedRef = useRef(false);

  useEffect(() => {
    if (numeric == null || numeric === display) return;

    // Skip flash on first hydration so we don't flicker on mount.
    if (initialisedRef.current && !noFlash) {
      const dir: "up" | "down" = numeric > display ? "up" : "down";
      setFlash(dir);
      if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
      flashTimerRef.current = window.setTimeout(() => setFlash(null), 900);
    }
    initialisedRef.current = true;

    fromRef.current = display;
    startRef.current = performance.now();

    const step = (now: number) => {
      const t = Math.min(1, (now - (startRef.current ?? now)) / duration);
      const next = fromRef.current + (numeric - fromRef.current) * easeOutCubic(t);
      setDisplay(next);
      if (t < 1) rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);

    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [numeric, duration]);

  useEffect(() => () => {
    if (flashTimerRef.current) window.clearTimeout(flashTimerRef.current);
  }, []);

  if (numeric == null) {
    return <span className={cn("tabular-nums", className)}>—</span>;
  }

  return (
    <span
      className={cn(
        "tabular-nums transition-colors duration-300",
        flash === "up" && "text-verified",
        flash === "down" && "text-destructive",
        className,
      )}
    >
      ${display.toFixed(decimals)}
    </span>
  );
}
