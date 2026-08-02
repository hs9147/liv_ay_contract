import { describe, it, expect } from "vitest";
import { replay, createInitialState, legalMovesFor, activePlayer, assertDefinition, assertSupported } from "../engine/index";
import type { Command, GameDefinition, GameState } from "../engine/index";
import tmDef from "../fixtures/terraforming-mars-solo-mini/definition.json";
import tmReplay from "../fixtures/terraforming-mars-solo-mini/replay.json";

const solo = assertDefinition(tmDef) as GameDefinition;

describe("terraforming-mars-solo-mini — interaction:solo (the schema half, nothing else)", () => {
  it("validates with a single player — the constraint that WAS the cell", () => {
    expect(() => assertSupported(solo)).not.toThrow();
    expect(solo.players).toEqual(["solo"]);
  });

  it("matches the Golden Replay", () => {
    expect(replay(solo, tmReplay.commands as Command[])).toEqual(tmReplay.snapshots);
  });

  it("makes every turn a round, so production pays per move", () => {
    // (turnIndex + 1) % 1 wraps after every command — a solo turn is a generation.
    const first = replay(solo, [{ type: "pass" } as Command]).at(-1)! as GameState;
    expect(first.round).toBe(1);
    expect(first.resources!.solo.credit).toBe(2);
    expect(activePlayer(solo, first)).toBe("solo");
  });

  it("wins on the buzzer: the move that ends the clock beats it", () => {
    const final = replay(solo, tmReplay.commands as Command[]).at(-1)! as GameState;
    expect(final.round).toBe(3); // the roundLimit generation
    expect(final.status).toBe("ended");
    expect(final.winner).toBe("solo"); // threshold is listed first and fires first
  });

  it("loses to the record as an ended state with no winner", () => {
    const idle = replay(solo, [{ type: "pass" }, { type: "pass" }, { type: "pass" }] as Command[]).at(-1)!;
    expect(idle.status).toBe("ended");
    expect(idle.winner).toBeNull(); // there is no opponent to award the game to
  });

  it("offers a full legal-move list to a lone player", () => {
    const opening = legalMovesFor(solo, createInitialState(solo), "solo");
    expect(opening.some((m) => m.rule === "pass")).toBe(true);
    // Both projects are on the market but neither is affordable before income pays.
    expect(opening.some((m) => m.rule === "buy")).toBe(false);
  });
});
