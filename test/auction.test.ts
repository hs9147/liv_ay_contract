import { describe, it, expect } from "vitest";
import { replay, createInitialState, legalMovesFor, assertDefinition, assertSupported } from "../engine/index";
import type { Command, GameDefinition, GameState } from "../engine/index";
import maDef from "../fixtures/modern-art-mini/definition.json";
import maReplay from "../fixtures/modern-art-mini/replay.json";

const art = assertDefinition(maDef) as GameDefinition;
const after = (n: number) => replay(art, (maReplay.commands as Command[]).slice(0, n)).at(-1)! as GameState;
const bids = (state: GameState, player: string) =>
  legalMovesFor(art, state, player)
    .filter((m) => m.rule === "bid")
    .map((m) => m.amount);

describe("modern-art-mini — E.bid (the one payload a player names)", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(art)).not.toThrow();
  });

  it("matches the Golden Replay", () => {
    expect(replay(art, maReplay.commands as Command[])).toEqual(maReplay.snapshots);
  });

  it("offers the ladder from the standing bid up to the bidder's purse", () => {
    // Enumerable, so legal moves stay a list and determinism holds (B4).
    expect(bids(createInitialState(art), "A")).toEqual([1, 2, 3, 4, 5, 6]);
    expect(bids(createInitialState(art), "B")).toEqual([1, 2, 3, 4]);
  });

  it("raises the floor: after a bid of 3, only 4 and up are legal", () => {
    expect(bids(after(1), "B")).toEqual([4]);
    expect(bids(after(2), "C")).toEqual([5]);
  });

  it("charges only the winner — losing bids cost nothing", () => {
    // A bid 3 and B bid 4 on the first lot; neither paid a coin.
    const closed = after(3);
    expect(closed.resources).toEqual({ A: { coin: 6 }, B: { coin: 4 }, C: { coin: 0 } });
    expect(closed.points).toEqual({ A: 0, B: 0, C: 3 });
  });

  it("awards the lot when the turn order has come around once", () => {
    // Before the wrap the lot is still up; after it the next painting is on the block.
    expect(after(2).market).toEqual(["lite-metal"]);
    expect(after(2).highBidder).toBe("B");
    expect(after(3).market).toEqual(["yoko"]);
    expect(after(3).highBid).toBe(0);
    expect(after(3).highBidder).toBeNull();
  });

  it("offers a broke player no bid at all", () => {
    // C spent its whole purse winning the cheap painting; the ladder is empty and
    // the forced pass is the only move left — the winner's curse, as legal moves.
    expect(bids(after(5), "C")).toEqual([]);
    expect(legalMovesFor(art, after(5), "C")).toEqual([{ rule: "pass" }]);
  });

  it("ends on the round limit with the most points, not the most spent", () => {
    const final = replay(art, maReplay.commands as Command[]).at(-1)!;
    expect(final.status).toBe("ended");
    expect(final.points).toEqual({ A: 0, B: 5, C: 3 });
    expect(final.winner).toBe("B"); // 5 points for 2 coins, against C's 3 for 5
  });
});
