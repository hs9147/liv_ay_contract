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
  type Command,
  type GameDefinition,
  type GameState,
} from "../engine/index";
import manifest from "../fixtures/manifest.json";

const FIX = join(import.meta.dirname, "..", "fixtures");

function load(id: string): GameDefinition {
  return assertDefinition(JSON.parse(readFileSync(join(FIX, id, "definition.json"), "utf8")));
}

/** Every payload a Command needs is already on the LegalMove — the rules that
 *  reposition a piece are the ones that do not share the command's name. */
function commandFor(m: ReturnType<typeof playableMoves>[number]): Command {
  switch (m.rule) {
    case "step":
    case "jump-capture":
    case "slide-adjacent-empty":
      return { type: "move", piece: m.piece!, to: m.to! };
    case "place":
      return { type: "place", to: m.to! };
    case "gain":
      return { type: "gain", resource: m.resource! };
    case "buy":
      return { type: "buy", card: m.card! };
    case "play":
      return { type: "play", card: m.card! };
    case "playSequence":
      return { type: "playSequence", index: m.index! };
    case "bid":
      return { type: "bid", amount: m.amount! };
    case "trade":
      return { type: "trade", with: m.with! };
    case "questVote":
      return { type: "questVote", voter: m.voter!, choice: m.to as "succeed" | "fail" };
    case "approve":
      return { type: "approve", voter: m.voter!, choice: m.to as "approve" | "reject" };
    case "vote":
      return { type: "vote", voter: m.voter!, target: m.to! };
    case "propose":
      return { type: "propose", leader: m.voter!, team: m.team! };
    default:
      // roll, hold, draw, pass — the payload-free ones.
      return { type: m.rule } as Command;
  }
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
});
