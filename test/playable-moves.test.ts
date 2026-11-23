// playableMoves — what a client may offer right now.
//
// Two consumers (the studio's playout analysis, the Unity readout) each arrived at
// this rule separately, and each got it wrong once on the way. Both wrong answers
// are pinned here, because they are the two ways the obvious implementations fail:
// the active list alone calls a vote game stuck, and every player's list hands out
// moves the engine refuses.

import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
  applyCommand,
  assertDefinition,
  createInitialState,
  legalMoves,
  legalMovesFor,
  playableMoves,
  type GameDefinition,
  type GameState,
} from "../engine/index";
import { commandFor } from "../tools/play";
import manifest from "../fixtures/manifest.json";

const FIX = join(import.meta.dirname, "..", "fixtures");

function load(id: string): GameDefinition {
  return assertDefinition(JSON.parse(readFileSync(join(FIX, id, "definition.json"), "utf8")));
}

describe("playableMoves", () => {
  it("is exactly legalMoves while somebody is to move", () => {
    for (const id of ["chess", "janggi", "checkers", "tic-tac-toe", "splendor-mini"]) {
      const def = load(id);
      const state = createInitialState(def);
      expect(playableMoves(def, state)).toEqual(legalMoves(def, state));
    }
  });

  it("finds the votes a simultaneous round is still waiting for", () => {
    // The failure this exists for: after the first voter votes, legalMoves goes empty
    // while the round is still open.
    const def = load("avalon-mini");
    let state = createInitialState(def);
    const first = playableMoves(def, state)[0];
    state = applyCommand(def, state, commandFor(first));

    expect(state.status).toBe("playing");
    expect(legalMoves(def, state)).toEqual([]);          // the wrong answer
    expect(playableMoves(def, state).length).toBeGreaterThan(0);
  });

  it("drives a vote game to its end from the offered moves alone", () => {
    for (const id of ["avalon-mini", "avalon-leader-mini", "mafia-mini"]) {
      const def = load(id);
      let state = createInitialState(def);
      let guard = 0;

      while (state.status === "playing" && guard++ < 200) {
        const offered = playableMoves(def, state);
        expect(offered.length, `${id}: nothing to offer while still playing`).toBeGreaterThan(0);
        state = applyCommand(def, state, commandFor(offered[0]));
      }

      expect(state.status, id).toBe("ended");
    }
  });

  it("never offers a move the engine then refuses, in any fixture", () => {
    // The other wrong answer: legalMovesFor(p) means "if it were p's turn", so a
    // union over all players hands out the opponent's moves on your turn.
    const refused: string[] = [];

    for (const entry of manifest.fixtures) {
      const def = assertDefinition(JSON.parse(readFileSync(join(FIX, entry.definition), "utf8")));
      const state: GameState = createInitialState(def);

      for (const move of playableMoves(def, state)) {
        try {
          applyCommand(def, state, commandFor(move));
        } catch (e) {
          refused.push(`${entry.id} ${move.rule}: ${(e as Error).message}`);
        }
      }
    }

    expect(refused).toEqual([]);
  });

  it("offers no other seat's move when a sequential player is boxed in", () => {
    // stratego-mini: B's scout is walled in by A's scout and B's own bomb, and a
    // bomb never moves. B is to move and has nothing. Falling back to A's moves
    // here hands out moves applyCommand refuses (NOT_YOUR_PIECE) — the bug the
    // `npm run play` sweep found. What an empty list means is the definition's to
    // say (a `pass` move, a `noLegalMoves` condition); the engine offers nothing.
    const def = load("stratego-mini");
    const start = createInitialState(def);
    const state: GameState = { ...start, turnIndex: 1, pieces: { ...start.pieces, aScout: "r3c2" } };

    expect(state.status).toBe("playing");
    expect(legalMoves(def, state)).toEqual([]);
    expect(playableMoves(def, state)).toEqual([]);
  });

  it("never offers a move the engine then refuses, anywhere along a seeded playout", () => {
    // The opening-state check above misses every state a game only reaches later —
    // a boxed-in piece, a die pool with no face for the player to move. Walk each
    // fixture with a seeded random policy and try every offered move at every step.
    let s = 7;
    const rand = () => {
      s = (s + 0x6d2b79f5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1) >>> 0;
      t = (t ^ (t + Math.imul(t ^ (t >>> 7), t | 61))) >>> 0;
      return (t ^ (t >>> 14)) >>> 0;
    };
    const refused: string[] = [];

    for (const entry of manifest.fixtures) {
      const def = assertDefinition(JSON.parse(readFileSync(join(FIX, entry.definition), "utf8")));
      let state: GameState = createInitialState(def);

      for (let step = 0; step < 60 && state.status === "playing"; step++) {
        const offered = playableMoves(def, state);
        if (offered.length === 0) break;
        for (const move of offered) {
          try {
            applyCommand(def, state, commandFor(move));
          } catch (e) {
            refused.push(`${entry.id} step ${step} ${move.rule}: ${(e as Error).message}`);
          }
        }
        state = applyCommand(def, state, commandFor(offered[rand() % offered.length]));
      }
    }

    expect(refused).toEqual([]);
  });
});
