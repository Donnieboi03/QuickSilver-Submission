import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

/**
 * Reads a row from `system_feature_flags` and subscribes to realtime
 * updates. Default = false until the row arrives.
 */
export function useFeatureFlag(key: string) {
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const { data } = await supabase
        .from("system_feature_flags")
        .select("enabled")
        .eq("key", key)
        .maybeSingle();
      if (!mounted) return;
      setEnabled(Boolean(data?.enabled));
      setLoading(false);
    })();

    const ch = supabase
      .channel(`flag-${key}-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "system_feature_flags", filter: `key=eq.${key}` },
        (payload) => {
          const row = payload.new as { enabled?: boolean } | undefined;
          if (row && typeof row.enabled === "boolean") setEnabled(row.enabled);
        },
      )
      .subscribe();

    return () => {
      mounted = false;
      supabase.removeChannel(ch);
    };
  }, [key]);

  return { enabled, loading };
}
