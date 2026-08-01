import { describe, it, expect } from "vitest";
import { replay, createInitialState, legalMovesFor, assertDefinition, assertSupported } from "../engine/index";
import type { Command, GameDefinition, GameState } from "../engine/index";
import jpDef from "../fixtures/janggi-palace-mini/definition.json";
import jpReplay from "../fixtures/janggi-palace-mini/replay.json";

const janggi = assertDefinition(jpDef) as GameDefinition;
const after = (n: number) => replay(janggi, (jpReplay.commands as Command[]).slice(0, n)).at(-1)! as GameState;
const generalMoves = (def: GameDefinition, state: GameState) =>
  legalMovesFor(def, state, "B")
    .filter((m) => m.piece === "general")
    .map((m) => m.to);

describe("janggi-palace-mini — E.zoneRestricted (the palace, not the chariot, cuts off the road out)", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(janggi)).not.toThrow();
  });

  it("matches the Golden Replay", () => {
    expect(replay(janggi, jpReplay.commands as Command[])).toEqual(jpReplay.snapshots);
  });

  it("never offers a square outside the palace", () => {
    // After command 5 the chariot stands inside the palace at r3c1. The square
    // r2c0 is empty, adjacent to the general at r3c0 and attacked by nothing —
    // and it is not on offer. The only legal move is into the corner.
    expect(generalMoves(janggi, after(5))).toEqual(["r4c0"]);
  });

  it("is trapped only because of the wall — the same position without withinNodes has a road out", () => {
    const open = {
      ...janggi,
      moves: janggi.moves.map(({ withinNodes: _drop, ...m }) => m),
    } as GameDefinition;
    expect(generalMoves(open, after(5))).toEqual(["r2c0", "r4c0"]);
  });

  it("ends with every reachable square inside the chariot's net", () => {
    // After command 9 the chariot at r4c1 covers r3c1 (column) and r4c0 (row) —
    // the general's entire remaining legal set. One step outside, r2c0 is still
    // empty and unattacked; the box is what loses the game.
    expect(generalMoves(janggi, after(9))).toEqual(["r3c1", "r4c0"]);
    const final = replay(janggi, jpReplay.commands as Command[]).at(-1)!;
    expect(final.pieces.general).toBeNull();
    expect(final.winner).toBe("A");
  });

  it("does not restrict the other player's rule", () => {
    // The chariot's slide carries no withinNodes: from its start it may leave
    // its own half and drive straight down the file toward the palace.
    const chariotTos = legalMovesFor(janggi, createInitialState(janggi), "A")
      .filter((m) => m.piece === "chariot")
      .map((m) => m.to);
    expect(chariotTos).toContain("r4c0");
  });
});
