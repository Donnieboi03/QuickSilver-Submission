import { useEffect, useState } from "react";
import { walletProvider, type WalletSnapshot } from "@/lib/wallet";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";

export function useWallet() {
  const { user } = useAuth();
  const [snapshot, setSnapshot] = useState<WalletSnapshot | null>(null);
  const [loading, setLoading] = useState(false);

  const refresh = async () => {
    if (!user) { setSnapshot(null); return; }
    setLoading(true);
    const s = await walletProvider.getSnapshot(user.id);
    setSnapshot(s);
    setLoading(false);
  };

  useEffect(() => { refresh(); }, [user?.id]);

  // Realtime updates on wallet changes.
  // Unique channel name per mount avoids StrictMode double-mount reusing
  // a channel that's already been .subscribe()'d (which throws on .on()).
  useEffect(() => {
    if (!user) return;
    const ch = supabase.channel(`wallet-${user.id}-${Math.random().toString(36).slice(2)}`);
    ch.on(
      "postgres_changes",
      { event: "*", schema: "public", table: "wallets", filter: `user_id=eq.${user.id}` },
      () => { refresh(); },
    ).subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [user?.id]);

  return { snapshot, loading, refresh };
}
