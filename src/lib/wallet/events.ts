// Wallet transaction event adapter.
// v1: forwards Supabase realtime postgres_changes on `wallets`.
// TODO: WagmiAdapter — listen for Arc L1 transaction events via useBalance/watchAsset.

import { supabase } from "@/integrations/supabase/client";

export interface WalletTxEvent {
  /** Previous balance, when known. */
  prev: number | null;
  /** New balance after the change. */
  next: number;
  /** "credit" if balance went up, "debit" if it went down. */
  direction: "credit" | "debit" | "noop";
  /** Source row id (wallets.user_id). */
  userId: string;
}

export interface WalletEvents {
  readonly name: string;
  /** Subscribe; returns an unsubscribe fn. */
  onTransaction(userId: string, cb: (e: WalletTxEvent) => void): () => void;
}

export const SupabaseWalletEvents: WalletEvents = {
  name: "supabase-realtime",
  onTransaction(userId, cb) {
    let prev: number | null = null;
    const ch = supabase
      .channel(`wallet-events-${userId}-${Math.random().toString(36).slice(2)}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "wallets", filter: `user_id=eq.${userId}` },
        (payload) => {
          const next = Number((payload.new as { balance_usdc?: number }).balance_usdc ?? 0);
          const direction: WalletTxEvent["direction"] =
            prev == null || next === prev ? "noop" : next > prev ? "credit" : "debit";
          cb({ prev, next, direction, userId });
          prev = next;
        },
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(ch);
    };
  },
};

export const walletEvents: WalletEvents = SupabaseWalletEvents;
