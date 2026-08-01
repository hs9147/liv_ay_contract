import { describe, it, expect } from "vitest";
import { replay, createInitialState, legalMovesFor, applyCommand, assertDefinition, assertSupported } from "../engine/index";
import type { Command, GameDefinition, GameState } from "../engine/index";
import ckDef from "../fixtures/checkers/definition.json";
import ckReplay from "../fixtures/checkers/replay.json";

const checkers = assertDefinition(ckDef) as GameDefinition;
const after = (n: number) => replay(checkers, (ckReplay.commands as Command[]).slice(0, n)).at(-1)! as GameState;

describe("checkers — full game as data, Golden Replay by self-play", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(checkers)).not.toThrow();
  });

  it("replays the 78-ply self-play game to black's win", () => {
    const snaps = replay(checkers, ckReplay.commands as Command[]);
    expect(snaps).toEqual(ckReplay.snapshots);
    expect(snaps.at(-1)!.winner).toBe("black");
    expect(snaps.at(-1)!.status).toBe("ended");
  });

  it("offers exactly the seven opening moves", () => {
    // Only the four front-row men can move; the corner man has one diagonal. 7 — the known number.
    expect(legalMovesFor(checkers, createInitialState(checkers), "white")).toHaveLength(7);
  });

  it("keeps and pins the turn at the game's two chain plies", () => {
    // Plies 17 and 51: the snapshot's turnIndex does not change and the chained
    // ledger names the piece — multi-jumps found by the policy, not scripted.
    for (const ply of [17, 51]) {
      const mid = after(ply) as GameState;
      expect(mid.turnIndex).toBe((after(ply - 1) as GameState).turnIndex);
      expect(mid.chained).not.toBeNull();
    }
  });

  it("forces captures once contact is made", () => {
    // The move before the first chain: every legal move is a capture.
    const forced = after(16);
    const legal = legalMovesFor(checkers, forced, forced.turnIndex === 0 ? "white" : "black");
    expect(legal.length).toBeGreaterThan(0);
    expect(legal.every((m) => m.captures !== undefined)).toBe(true);
  });

  it("crowns on the far rank and moves backward as a king", () => {
    const init = createInitialState(checkers);
    // Clear a landing lane and pose a man one step from the crown.
    const posed = {
      ...init,
      pieces: { ...init.pieces, wM9: "r6c2", bM5: null, bM9: null, bM10: null },
    };
    const crowned = applyCommand(checkers, posed, { type: "move", piece: "wM9", to: "r7c1" });
    expect(crowned.kinds?.wM9).toBe("king");
    // Backward — impossible for a man — is now on offer by kind alone.
    expect(
      legalMovesFor(checkers, crowned, "white")
        .filter((m) => m.piece === "wM9")
        .map((m) => m.to),
    ).toContain("r6c0");
  });

  it("crowned twice in the wild game", () => {
    const final = replay(checkers, ckReplay.commands as Command[]).at(-1)! as GameState;
    expect(Object.keys(final.kinds ?? {})).toHaveLength(2);
  });
});
