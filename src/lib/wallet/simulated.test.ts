import { describe, expect, it, vi, beforeEach } from "vitest";

const mockFrom = vi.fn();

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: (...args: unknown[]) => mockFrom(...args) },
}));

const walletRow = {
  balance_usdc: 100,
  max_daily_spend: 5,
  max_per_task: 0.5,
  kill_switch: false,
  provider: "sim",
};

function mockSelectThenUpdate() {
  const selectChain = {
    select: () => selectChain,
    eq: () => ({
      maybeSingle: () => Promise.resolve({ data: { ...walletRow } }),
    }),
  };
  const updateChain = {
    update: () => updateChain,
    eq: () => Promise.resolve({ error: null }),
  };
  mockFrom.mockReturnValueOnce(selectChain as never).mockReturnValueOnce(updateChain as never);
}

describe("SimulatedWalletProvider.debit", () => {
  beforeEach(() => {
    mockFrom.mockReset();
  });

  it("allows amount above maxPerTask when bypassPerTaskCap is true", async () => {
    mockSelectThenUpdate();
    const { SimulatedWalletProvider } = await import("./simulated");
    const r = await SimulatedWalletProvider.debit("u1", 5, "audit", { bypassPerTaskCap: true });
    expect(r.ok).toBe(true);
    expect(r.newBalance).toBe(95);
  });

  it("rejects amount above maxPerTask when bypass is false", async () => {
    const selectChain = {
      select: () => selectChain,
      eq: () => ({
        maybeSingle: () => Promise.resolve({ data: { ...walletRow } }),
      }),
    };
    mockFrom.mockReturnValueOnce(selectChain as never);
    const { SimulatedWalletProvider } = await import("./simulated");
    const r = await SimulatedWalletProvider.debit("u1", 5, "hire");
    expect(r.ok).toBe(false);
    expect(r.reason).toBe("exceeds per-task cap");
  });
});
