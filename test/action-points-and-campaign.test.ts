import { describe, it, expect } from "vitest";
import { replay, createInitialState, legalMoves, applyCommand, assertDefinition, assertSupported } from "../engine/index";
import type { Command, GameDefinition } from "../engine/index";
import panDef from "../fixtures/pandemic-mini/definition.json";
import panReplay from "../fixtures/pandemic-mini/replay.json";
import campaignDef from "../fixtures/pandemic-campaign-mini/definition.json";
import campaignReplay from "../fixtures/pandemic-campaign-mini/replay.json";

const pandemic = assertDefinition(panDef) as GameDefinition;
const campaign = assertDefinition(campaignDef) as GameDefinition;
const put = (to: string): Command => ({ type: "place", to });
const play = (card: string): Command => ({ type: "play", card });
const draw: Command = { type: "draw" };

describe("pandemic-mini — D.actionPoint, B.stacking cubes, H.deckInsert", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(pandemic)).not.toThrow();
  });

  it("matches the Golden Replay", () => {
    expect(replay(pandemic, panReplay.commands as Command[])).toEqual(panReplay.snapshots);
  });

  it("keeps the turn until the budget is spent", () => {
    const states = replay(pandemic, [put("c1"), put("c2"), put("c3")]);
    expect(states.map((s) => s.apLeft)).toEqual([1, 2, 1]);
    // A acts twice before B acts at all.
    expect(states.map((s) => s.turnIndex)).toEqual([0, 1, 1]);
  });

  it("lets cubes share a city, unlike every other placement", () => {
    const afterTwo = replay(pandemic, [put("c1"), put("c1")]).at(-1)!;
    expect(afterTwo.pieces.a1).toBe("c1");
    expect(afterTwo.pieces.a2).toBe("c1");
    // c1 is still on offer — a stacking placement does not claim the node.
    expect(legalMoves(pandemic, afterTwo).map((m) => m.to)).toContain("c1");
  });

  it("ends the game for everyone at the third cube on one city", () => {
    const final = replay(pandemic, panReplay.commands as Command[]).at(-1)!;
    expect(final.status).toBe("ended");
    expect(final.winner).toBeNull(); // shared loss, not a win for the other side
    expect(final.points).toEqual({ A: 2, B: 2 }); // the cure was never finished
  });

  it("counts the tallest pile, not pieces in total", () => {
    // Four cubes spread across four cities never reaches the limit of three.
    const spread = replay(pandemic, [put("c1"), put("c2"), put("c3"), put("c4")]).at(-1)!;
    expect(spread.status).toBe("playing");
  });

  it("puts the discard back on top of the deck when the epidemic is played", () => {
    // A spends a cure and draws the epidemic, spends another cure, then plays it.
    const states = replay(pandemic, [
      put("c1"), put("c2"), put("c3"), put("c4"),
      play("cure"), draw, play("cure"), play("cure"),
      put("c1"), put("c2"), put("c3"), put("c4"),
      play("cure"), play("epidemic"),
    ]);
    const beforeEpidemic = states.at(-2)!;
    const afterEpidemic = states.at(-1)!;
    expect(beforeEpidemic.hand!.A).toEqual(["epidemic"]);
    expect(beforeEpidemic.discard!.A).toEqual(["cure", "cure"]);
    // Both spent cures are back on top of the deck, and the epidemic itself lands in the
    // now-empty discard rather than being swept up by its own effect.
    expect(afterEpidemic.deckZone!.A).toEqual(["cure", "cure", "cure"]);
    expect(afterEpidemic.discard!.A).toEqual(["epidemic"]);
    expect(afterEpidemic.rng).not.toBe(beforeEpidemic.rng); // shuffled from the seeded PRNG
  });
});

describe("pandemic-campaign-mini — C.campaign (the session starts where the last one stopped)", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(campaign)).not.toThrow();
  });

  it("matches the Golden Replay", () => {
    expect(replay(campaign, campaignReplay.commands as Command[])).toEqual(campaignReplay.snapshots);
  });

  it("opens on the carried state, not on a fresh setup", () => {
    const init = createInitialState(campaign);
    expect(init.pieces.a1).toBe("c1");
    expect(init.pieces.a2).toBe("c1"); // two cubes already down
    expect(init.points).toEqual({ A: 2, B: 2 }); // and the research already banked
    // Everything the definition did not carry is still built by the ordinary setup.
    expect(init.hand).toEqual({ A: ["cure", "cure"], B: ["cure", "cure"] });
    expect(init.apLeft).toBe(2);
  });

  it("carries the danger too: one more cube on that city ends it", () => {
    const init = createInitialState(campaign);
    const outbreak = applyCommand(campaign, init, put("c1"));
    expect(outbreak.status).toBe("ended");
    expect(outbreak.winner).toBeNull();
  });

  it("is the same game otherwise (regression)", () => {
    const { initialState, id, metadata, ...rest } = campaign as GameDefinition & { initialState: unknown };
    const { initialState: _, id: _id, metadata: _m, ...base } = pandemic as GameDefinition & { initialState: unknown };
    expect(rest).toEqual(base);
  });
});
