import { describe, expect, it } from "vitest";
import { pageRankScores, sigmoidRatingMinus3 } from "./graphRank";
import { successToStars } from "@/lib/format";

describe("sigmoidRatingMinus3", () => {
  it("is 0.5 at rating 3", () => {
    expect(sigmoidRatingMinus3(3)).toBeCloseTo(0.5, 5);
  });

  it("increases above 3 and decreases below 3", () => {
    expect(sigmoidRatingMinus3(5)).toBeGreaterThan(sigmoidRatingMinus3(4));
    expect(sigmoidRatingMinus3(2)).toBeLessThan(sigmoidRatingMinus3(3));
  });
});

describe("pageRankScores", () => {
  it("sums to ~1 for a small graph", () => {
    const edges = new Map<number, [number, number][]>([
      [0, [[1, 1]]],
      [1, [[2, 1]]],
      [2, []],
    ]);
    const r = pageRankScores(3, edges, 80, 0.85);
    const s = r.reduce((a, b) => a + b, 0);
    expect(s).toBeCloseTo(1, 5);
  });
});

describe("successToStars (spec §2.2: ★ = σ·10 − 5)", () => {
  it("maps the four spec rows exactly", () => {
    expect(successToStars(100)).toBeCloseTo(5.0, 5);
    expect(successToStars(90)).toBeCloseTo(4.0, 5);
    expect(successToStars(80)).toBeCloseTo(3.0, 5);
    expect(successToStars(70)).toBeCloseTo(2.0, 5);
  });

  it("clamps below 50% to 0 and above 100% to 5", () => {
    expect(successToStars(40)).toBe(0);
    expect(successToStars(120)).toBe(5);
  });

  it("accepts string input", () => {
    expect(successToStars("85")).toBeCloseTo(3.5, 5);
  });
});
