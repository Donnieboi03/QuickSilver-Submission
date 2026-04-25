import { describe, expect, it } from "vitest";
import { effectiveSpendableUsdc } from "./effectiveBalance";

describe("effectiveSpendableUsdc", () => {
  it("uses wallet only when gateway not ok", () => {
    expect(
      effectiveSpendableUsdc({ ok: false, spendableUsdc: 100, source: "gateway" }, 12),
    ).toBe(12);
  });

  it("uses wallet only when spendable null", () => {
    expect(effectiveSpendableUsdc({ ok: true, spendableUsdc: null, source: "gateway" }, 7)).toBe(7);
  });

  it("trusts gateway value (Circle is source of truth) even with fallback_wallet source", () => {
    expect(
      effectiveSpendableUsdc({ ok: true, spendableUsdc: 999, source: "fallback_wallet" }, 3),
    ).toBe(999);
  });

  it("returns gateway value (not capped by wallet ledger)", () => {
    expect(
      effectiveSpendableUsdc({ ok: true, spendableUsdc: 50, source: "gateway" }, 0),
    ).toBe(50);
    expect(
      effectiveSpendableUsdc({ ok: true, spendableUsdc: 80, source: "circle" }, 10),
    ).toBe(80);
  });

  it("clamps negatives to zero", () => {
    expect(
      effectiveSpendableUsdc({ ok: true, spendableUsdc: -5, source: "gateway" }, 4),
    ).toBe(0);
  });
});
