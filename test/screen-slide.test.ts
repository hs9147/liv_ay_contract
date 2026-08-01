import { describe, it, expect } from "vitest";
import { replay, createInitialState, legalMoves, assertDefinition, assertSupported } from "../engine/index";
import type { Command, GameDefinition, GameState } from "../engine/index";
import jcDef from "../fixtures/janggi-cannon-mini/definition.json";
import jcReplay from "../fixtures/janggi-cannon-mini/replay.json";

const janggi = assertDefinition(jcDef) as GameDefinition;
const init = () => createInitialState(janggi);
const cannonMoves = (state: GameState) => legalMoves(janggi, state).filter((m) => m.piece === "cannon");

describe("janggi-cannon-mini — E.screenSlide (the screen, not the distance, makes the threat)", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(janggi)).not.toThrow();
  });

  it("matches the Golden Replay", () => {
    expect(replay(janggi, jcReplay.commands as Command[])).toEqual(jcReplay.snapshots);
  });

  it("offers only landings beyond exactly one screen", () => {
    // Up the file: r1c0 (no screen crossed) is not offered; everything past the
    // screen at r2c0 is. Sideways there is no screen, so nothing is offered at all.
    expect(cannonMoves(init()).map((m) => m.to)).toEqual(["r3c0", "r4c0", "r5c0"]);
  });

  it("cannot move at all without a screen to jump", () => {
    const bare = { ...init(), pieces: { ...init().pieces, screen: null } };
    expect(cannonMoves(bare)).toEqual([]);
  });

  it("cannot land beyond a second piece", () => {
    // The general moves into the file at r3c0: capturable (one screen between),
    // but the squares beyond it now have two pieces in the way and vanish.
    const blocked = { ...init(), pieces: { ...init().pieces, general: "r3c0" } };
    expect(cannonMoves(blocked)).toEqual([{ rule: "step", piece: "cannon", to: "r3c0", captures: "general" }]);
  });

  it("leaves an unscreened enemy in line untouchable", () => {
    // After two commands the general is at r5c0, straight up the cannon's file
    // with nothing between — and the cannon can only retreat back over its screen.
    const midway = replay(janggi, (jcReplay.commands as Command[]).slice(0, 2)).at(-1)!;
    expect(cannonMoves(midway).map((m) => m.to)).toEqual(["r0c0", "r1c0"]);
  });

  it("captures through the screen and wins by elimination", () => {
    const final = replay(janggi, jcReplay.commands as Command[]).at(-1)!;
    expect(final.pieces.general).toBeNull();
    expect(final.winner).toBe("A");
  });
});
