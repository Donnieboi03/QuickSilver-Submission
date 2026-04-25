import { useCallback, useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import { Loader2 } from "lucide-react";

interface Props {
  /** Total ms the user must hold to trigger. Default 1500. */
  duration?: number;
  /** Disabled state — pointer events ignored, opacity dropped. */
  disabled?: boolean;
  /** Fired exactly once when progress reaches 100%. */
  onComplete: () => void | Promise<void>;
  /** Visible label, e.g. "Hold to authorize". */
  label?: string;
  /** Tailwind extras for the outer button. */
  className?: string;
  /** Show a spinner overlay while parent does post-complete work. */
  busy?: boolean;
}

/**
 * Press-and-hold confirmation primitive. The bar fills smoothly via
 * requestAnimationFrame; releasing early resets to 0 with no firing.
 * Space/Enter while focused acts the same as pointer-down.
 */
export function HoldButton({
  duration = 1500,
  disabled = false,
  onComplete,
  label = "Hold to confirm",
  className,
  busy = false,
}: Props) {
  const [progress, setProgress] = useState(0);
  const startRef = useRef<number | null>(null);
  const rafRef = useRef<number | null>(null);
  const firedRef = useRef(false);

  const stop = useCallback(() => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    startRef.current = null;
    firedRef.current = false;
    setProgress(0);
  }, []);

  const tick = useCallback(
    (now: number) => {
      if (startRef.current === null) return;
      const elapsed = now - startRef.current;
      const next = Math.min(1, elapsed / duration);
      setProgress(next);
      if (next >= 1) {
        if (!firedRef.current) {
          firedRef.current = true;
          void onComplete();
        }
        return;
      }
      rafRef.current = requestAnimationFrame(tick);
    },
    [duration, onComplete],
  );

  const start = useCallback(() => {
    if (disabled || busy) return;
    if (startRef.current !== null) return; // already holding
    startRef.current = performance.now();
    rafRef.current = requestAnimationFrame(tick);
  }, [disabled, busy, tick]);

  // Cleanup on unmount.
  useEffect(() => () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
  }, []);

  // Cancel hold if window loses focus mid-press (prevents accidental fire).
  useEffect(() => {
    const onBlur = () => stop();
    window.addEventListener("blur", onBlur);
    return () => window.removeEventListener("blur", onBlur);
  }, [stop]);

  const pct = Math.round(progress * 100);
  const filled = progress >= 1;

  return (
    <button
      type="button"
      role="button"
      aria-disabled={disabled || busy}
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      onPointerDown={start}
      onPointerUp={stop}
      onPointerLeave={stop}
      onPointerCancel={stop}
      onKeyDown={(e) => {
        if ((e.key === " " || e.key === "Enter") && !e.repeat) {
          e.preventDefault();
          start();
        }
      }}
      onKeyUp={(e) => {
        if (e.key === " " || e.key === "Enter") {
          e.preventDefault();
          stop();
        }
      }}
      disabled={disabled}
      className={cn(
        "relative w-full overflow-hidden rounded-lg border h-12 select-none touch-none",
        "border-verified/40 bg-verified/5 text-foreground",
        "transition-colors hover:bg-verified/10 active:scale-[0.99]",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-verified/60",
        "disabled:opacity-50 disabled:cursor-not-allowed",
        className,
      )}
    >
      {/* Fill bar */}
      <div
        className={cn(
          "absolute inset-y-0 left-0 bg-verified/30 transition-[width]",
          progress > 0 ? "duration-75" : "duration-300 ease-out",
          filled && "bg-verified/50",
        )}
        style={{ width: `${pct}%` }}
      />
      {/* Centered label */}
      <span className="relative z-10 inline-flex items-center justify-center gap-2 w-full h-full text-sm font-medium">
        {busy ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" /> Authorizing…
          </>
        ) : (
          label
        )}
      </span>
    </button>
  );
}
