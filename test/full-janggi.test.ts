import { describe, it, expect } from "vitest";
import { replay, createInitialState, legalMovesFor, assertDefinition, assertSupported } from "../engine/index";
import type { Command, GameDefinition, GameState } from "../engine/index";
import jgDef from "../fixtures/janggi/definition.json";
import jgReplay from "../fixtures/janggi/replay.json";

const janggi = assertDefinition(jgDef) as GameDefinition;
const init = () => createInitialState(janggi);
const after = (n: number) => replay(janggi, (jgReplay.commands as Command[]).slice(0, n)).at(-1)! as GameState;
const movesOf = (piece: string, state: GameState, player: string) =>
  legalMovesFor(janggi, state, player)
    .filter((m) => m.piece === piece)
    .map((m) => m.to);

describe("janggi — full game as data (Phase 3a DoD)", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(janggi)).not.toThrow();
  });

  it("plays the miniature to checkmate (Golden Replay)", () => {
    expect(replay(janggi, jgReplay.commands as Command[])).toEqual(jgReplay.snapshots);
  });

  it("offers exactly thirty-one opening moves — and none for the cannons", () => {
    const opening = legalMovesFor(janggi, init(), "white");
    expect(opening).toHaveLength(31);
    // A cannon cannot move at all until a screen exists. Real janggi, from data.
    expect(opening.filter((m) => m.piece === "wC1" || m.piece === "wC2")).toEqual([]);
  });

  it("blocks the horse's leg and the elephant's two", () => {
    // wH1 at b1: the outward jump over the elephant's square is blocked; two jumps remain.
    expect(movesOf("wH1", init(), "white")).toEqual(["r2c0", "r2c2"]);
    // wE1 at c1: every route is leg-blocked or lands on its own soldiers. No moves — real janggi.
    expect(movesOf("wE1", init(), "white")).toEqual([]);
  });

  it("lets the cannon jump a horse or a soldier but never a cannon — nor take one", () => {
    // After W9 two screens serve the b-cannon: the horse on rank 3 and the side-stepped
    // soldier up the b-file. Along the rank the line ends one square short of the OWN
    // cannon at h3 (not a landing, not a screen); up the file it ends one square short
    // of the enemy cannon — a cannon may neither jump nor capture a cannon.
    const ready = after(18);
    expect(movesOf("wC1", ready, "white")).toEqual(["r2c3", "r2c4", "r2c5", "r2c6", "r4c1", "r5c1", "r6c1"]);
  });

  it("walls the palace diagonals to the five line points", () => {
    // A soldier on the enemy palace corner may step diagonally to the center;
    // one file over, on the palace's mid column, no diagonal exists at all.
    const corner = { ...init(), pieces: { ...init().pieces, wS3: "r7c3" } };
    expect(movesOf("wS3", corner, "white")).toContain("r8c4");
    const mid = { ...init(), pieces: { ...init().pieces, wS3: "r7c4" } };
    expect(movesOf("wS3", mid, "white")).toEqual(["r7c3", "r7c5", "r8c4"]);
  });

  it("confines the stepped-down general to its one empty neighbour", () => {
    // After B2 the general sits on r9c4, advisors on both corners: r8c4 is the
    // only square its palace rules reach — the geometry the mate will exploit.
    expect(movesOf("bK", after(5), "black")).toEqual(["r8c4"]);
  });

  it("mates because the battery heals through any capture", () => {
    const final = replay(janggi, jgReplay.commands as Command[]).at(-1)! as GameState;
    expect(final.status).toBe("ended");
    expect(final.winner).toBe("white");
    // Reopen the final position: black has no legal move — in particular neither
    // advisor may take the mating soldier, since the capturer would land on the
    // palace file and become the cannon's new screen, leaving its general in check.
    expect(legalMovesFor(janggi, { ...final, status: "playing" }, "black")).toEqual([]);
  });
});
