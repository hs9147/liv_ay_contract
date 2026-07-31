import { describe, it, expect } from "vitest";
import { replay, assertDefinition, assertSupported } from "../engine/index";
import type { Command, GameDefinition } from "../engine/index";
import deckDef from "../fixtures/dune-imperium-deck-mini/definition.json";
import deckReplay from "../fixtures/dune-imperium-deck-mini/replay.json";

const dune = assertDefinition(deckDef) as GameDefinition;
const goldenCommands = deckReplay.commands as Command[];
const play = (card: string): Command => ({ type: "play", card });
const buy = (card: string): Command => ({ type: "buy", card });
const draw: Command = { type: "draw" };

/** Four starter plays: both players reach 2 solari, enough to buy. */
const openingFour: Command[] = [play("convoy"), play("convoy"), play("convoy"), play("convoy")];

describe("dune-imperium-deck-mini — E.deckBuild (buy with a destination)", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(dune)).not.toThrow();
  });

  it("matches the Golden Replay", () => {
    expect(replay(dune, goldenCommands)).toEqual(deckReplay.snapshots);
  });

  it("sends the bought card to the buyer's discard, not to the table", () => {
    const bought = replay(dune, [...openingFour, buy("harvester")]).at(-1)!;
    expect(bought.discard).toEqual({ A: ["convoy", "convoy", "harvester"], B: ["convoy", "convoy"] });
    expect(bought.hand!.A).toEqual([]); // not playable this turn
    expect(bought.market).toEqual(["carryall", "ornithopter"]); // and the market refills as always
  });

  it("cycles it back through the existing reshuffle", () => {
    const states = replay(dune, [...openingFour, buy("harvester"), buy("carryall"), draw, draw, draw, draw]);
    // A's deck was empty, so the discard (with the harvester in it) was reshuffled into it.
    expect(states[6].deckZone!.A).toEqual(["harvester", "convoy"]);
    expect(states[6].discard!.A).toEqual([]);
    // Two draws later it is in hand — the card A bought is now a card A holds.
    expect(states.at(-1)!.hand!.A).toEqual(["convoy", "harvester"]);
  });

  it("makes the deck stronger, which is the point of building it", () => {
    const final = replay(dune, goldenCommands).at(-1)!;
    // The harvester pays 2 solari where the starter convoy it displaced pays 1,
    // and scores the point that ends the game.
    expect(final.resources!.A).toEqual({ solari: 2 });
    expect(final.points).toEqual({ A: 2, B: 1 });
    expect(final.winner).toBe("A");
  });

  it("leaves a market without a destination alone (regression)", () => {
    // Without `into`, buying is Splendor's purchase: it scores and never touches the deck.
    const noInto = { ...dune, moves: dune.moves.map((m) => ({ ...m, into: undefined })) } as GameDefinition;
    const bought = replay(noInto, [...openingFour, buy("harvester")]).at(-1)!;
    expect(bought.discard!.A).toEqual(["convoy", "convoy"]);
    expect(bought.points).toEqual({ A: 1, B: 0 });
  });
});
