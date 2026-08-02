import { describe, it, expect } from "vitest";
import { replay, createInitialState, legalMovesFor, view, assertDefinition, assertSupported } from "../engine/index";
import type { Command, GameDefinition } from "../engine/index";
import stDef from "../fixtures/stratego-mini/definition.json";
import stReplay from "../fixtures/stratego-mini/replay.json";

const stratego = assertDefinition(stDef) as GameDefinition;
const init = () => createInitialState(stratego);

describe("stratego-mini — G.hiddenKind (the board is seen; the identities on it are not)", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(stratego)).not.toThrow();
  });

  it("matches the Golden Replay", () => {
    expect(replay(stratego, stReplay.commands as Command[])).toEqual(stReplay.snapshots);
  });

  it("shows each player their own kinds and nobody else's", () => {
    expect(view(stratego, init(), "A").kinds).toEqual({
      aScout: "scout",
      aBomb: "bomb",
      bScout: "hidden",
      bBomb: "hidden",
    });
    expect(view(stratego, init(), "B").kinds).toEqual({
      aScout: "hidden",
      aBomb: "hidden",
      bScout: "scout",
      bBomb: "bomb",
    });
  });

  it("hides no position — this is not fog of war", () => {
    // The ruling that produced this cell: every piece's location is public all game.
    for (const viewer of ["A", "B"]) {
      expect(view(stratego, init(), viewer).pieces).toEqual(init().pieces);
    }
  });

  it("resolves rules on the true kind, never on the masked one", () => {
    // The scout runs; the bomb has no rule at all. A viewer's redaction changes
    // nothing about what is legal, because legality reads state, not the view.
    expect(legalMovesFor(stratego, init(), "A").map((m) => m.piece)).toEqual([
      "aScout",
      "aScout",
      "aScout",
      "aScout",
    ]);
    expect(legalMovesFor(stratego, init(), "A").some((m) => m.piece === "aBomb")).toBe(false);
  });

  it("keeps the truth in the state the replay records", () => {
    const final = replay(stratego, stReplay.commands as Command[]).at(-1)!;
    expect(final.kinds).toEqual({ aScout: "scout", aBomb: "bomb", bScout: "scout", bBomb: "bomb" });
    expect(final.winner).toBe("A");
  });
});
