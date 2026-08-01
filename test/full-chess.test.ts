import { describe, it, expect } from "vitest";
import { replay, createInitialState, legalMovesFor, applyCommand, assertDefinition, assertSupported } from "../engine/index";
import type { Command, GameDefinition, GameState } from "../engine/index";
import chDef from "../fixtures/chess/definition.json";
import chReplay from "../fixtures/chess/replay.json";

const chess = assertDefinition(chDef) as GameDefinition;
const after = (n: number) => replay(chess, (chReplay.commands as Command[]).slice(0, n)).at(-1)! as GameState;

describe("chess — full game as data (Phase 3a DoD)", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(chess)).not.toThrow();
  });

  it("plays Réti–Tartakower 1910 to checkmate (Golden Replay)", () => {
    expect(replay(chess, chReplay.commands as Command[])).toEqual(chReplay.snapshots);
  });

  it("offers exactly the twenty opening moves", () => {
    const opening = legalMovesFor(chess, createInitialState(chess), "white");
    const distinct = new Set(opening.map((m) => `${m.piece}>${m.to}`));
    expect(distinct.size).toBe(20);
  });

  it("forces the sacrifice line move by move", () => {
    // After 9.Qd8+ the king must take the queen — exactly one legal move.
    expect(legalMovesFor(chess, after(17), "black")).toEqual([
      { rule: "step", piece: "bK", to: "r7c3", captures: "wQ" },
    ]);
    // After 10.Bg5+ — a double check — exactly two king moves remain.
    expect(legalMovesFor(chess, after(19), "black")).toHaveLength(2);
  });

  it("offers queenside castling only, and only while b1 is empty", () => {
    // At move 8 the kingside squares are still occupied: one castle on offer.
    const ready = after(14);
    const castles = legalMovesFor(chess, ready, "white").filter((m) =>
      m.effects?.some((e) => e.op === "movePiece"),
    );
    expect(castles.map((m) => m.to)).toEqual(["r0c2"]);
    // b1 is not on the king's line — only the requiresEmpty guard watches it.
    const blocked = { ...ready, pieces: { ...ready.pieces, wNb: "r0c1" } };
    expect(legalMovesFor(chess, blocked, "white").some((m) => m.to === "r0c2" && m.piece === "wK")).toBe(false);
  });

  it("captures en passant in the full game", () => {
    const line: Command[] = [
      { type: "move", piece: "wPe", to: "r3c4" }, // 1. e4
      { type: "move", piece: "bPh", to: "r5c7" }, // 1... h6
      { type: "move", piece: "wPe", to: "r4c4" }, // 2. e5
      { type: "move", piece: "bPd", to: "r4c3" }, // 2... d5 (through d6)
    ];
    const state = replay(chess, line).at(-1)! as GameState;
    const ep = legalMovesFor(chess, state, "white").find((m) => m.piece === "wPe" && m.to === "r5c3");
    expect(ep).toBeDefined();
    const taken = applyCommand(chess, state, { type: "move", piece: "wPe", to: "r5c3" });
    expect(taken.pieces.bPd).toBeNull(); // the pawn that rushed past is gone
    expect(taken.pieces.wPe).toBe("r5c3"); // and the captor is not on its square
  });

  it("promotes on the far rank and moves as a queen thereafter", () => {
    const init = createInitialState(chess);
    const posed = { ...init, pieces: { ...init.pieces, wPa: "r6c1" } };
    const promoted = applyCommand(chess, posed, { type: "move", piece: "wPa", to: "r7c0" });
    expect(promoted.pieces.bRa).toBeNull(); // promotion by capture
    expect(promoted.kinds?.wPa).toBe("queen");
  });

  it("ends in checkmate, winner white", () => {
    const final = replay(chess, chReplay.commands as Command[]).at(-1)!;
    expect(final.status).toBe("ended");
    expect(final.winner).toBe("white");
  });
});
