// Mechanics primitive library (boardgame-runtime-final §3.1). Win conditions and
// rules are expressed as combinations of these general primitives — never as
// named per-game rules. v1 ships one primitive; the library grows per game
// through this repo's PR process, always as a general primitive, not a game.

import type { GameDefinition, GameState } from "./types";
import { legalMoves } from "./engine";

export function noLegalMoves(def: GameDefinition, state: GameState): boolean {
  return legalMoves(def, state).length === 0;
}
