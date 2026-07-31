import { describe, it, expect } from "vitest";
import { replay, adjacentPairs, createInitialState, assertDefinition, assertSupported } from "../engine/index";
import type { Command, GameDefinition, GameState } from "../engine/index";
import mapDef from "../fixtures/ark-nova-map-mini/definition.json";
import mapReplay from "../fixtures/ark-nova-map-mini/replay.json";

const zoo = assertDefinition(mapDef) as GameDefinition;
const goldenCommands = mapReplay.commands as Command[];

/** A board position built directly, so pair counting can be probed without playing it out. */
const withPieces = (pieces: Record<string, string | null>): GameState => ({
  ...createInitialState(zoo),
  pieces: { a1: null, a2: null, a3: null, b1: null, b2: null, b3: null, ...pieces },
});

describe("ark-nova-map-mini — J.adjacencyScoring (a tile is worth what it touches)", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(zoo)).not.toThrow();
  });

  it("matches the Golden Replay", () => {
    expect(replay(zoo, goldenCommands)).toEqual(mapReplay.snapshots);
  });

  it("pays per pair, not once — the first counting objective", () => {
    // Same three tiles, three shapes: a row holds two pairs, an L two, a scatter none.
    expect(adjacentPairs(zoo, withPieces({ a1: "r0c0", a2: "r0c1", a3: "r0c2" }), "A")).toBe(2);
    expect(adjacentPairs(zoo, withPieces({ a1: "r0c0", a2: "r0c1", a3: "r1c1" }), "A")).toBe(2);
    expect(adjacentPairs(zoo, withPieces({ a1: "r0c0", a2: "r0c2", a3: "r1c3" }), "A")).toBe(0);
  });

  it("counts each pair once, not once per side", () => {
    expect(adjacentPairs(zoo, withPieces({ a1: "r0c0", a2: "r0c1" }), "A")).toBe(1);
    // A square of four tiles has four orthogonal pairs, not eight.
    expect(adjacentPairs(zoo, withPieces({ a1: "r0c0", a2: "r0c1", a3: "r1c0", b1: "r1c1" }), "A")).toBe(2);
  });

  it("pays nothing for touching an opponent", () => {
    const facing = withPieces({ a1: "r0c0", b1: "r1c0", b2: "r0c1" });
    expect(adjacentPairs(zoo, facing, "A")).toBe(0);
    expect(adjacentPairs(zoo, facing, "B")).toBe(0); // b1 and b2 are diagonal, not adjacent
  });

  it("scores only at the end, and in proportion", () => {
    const states = replay(zoo, goldenCommands);
    for (const s of states.slice(0, -1)) expect(s.points).toEqual({ A: 0, B: 0 });
    // A: two pairs x 2 points. B: one pair x 2. Identical spending, different shape.
    expect(states.at(-1)!.points).toEqual({ A: 4, B: 2 });
    expect(states.at(-1)!.winner).toBe("A");
  });

  it("ignores reserve pieces (regression)", () => {
    // Nothing is adjacent to a piece that is not on the board yet.
    expect(adjacentPairs(zoo, createInitialState(zoo), "A")).toBe(0);
  });
});
