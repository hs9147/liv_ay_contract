// Mechanics primitive library (boardgame-runtime-final §3.1). Win conditions and
// rules are expressed as combinations of these general primitives — never as
// named per-game rules. Each primitive must be reusable across >=2 games (§8);
// they are the executable "cells" of the element matrix (axes F/J).

import type { GameDefinition, GameState } from "./types";
import { legalMovesFor } from "./engine";
import { buildBoard, ownerMap } from "./board";

/** True when `player` has no legal action. Powers stalemate/trap victory (gonu, chess draw). */
export function noLegalMoves(def: GameDefinition, state: GameState, player: string): boolean {
  return legalMovesFor(def, state, player).length === 0;
}

const LINE_DIRECTIONS: [number, number][] = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
];

/**
 * True when `player` has n of their pieces in an unbroken straight line on a
 * coordinate board. Powers alignment victory (tic-tac-toe n=3, gomoku n=5,
 * connect-style games). Requires a coordinate topology (squareGrid); on a
 * coordinate-less board it is vacuously false.
 */
export function lineOfN(def: GameDefinition, state: GameState, player: string, n: number): boolean {
  if (n <= 0) return false;
  const board = buildBoard(def);
  const owner = ownerMap(def);
  const own = new Set<string>();
  for (const [pieceId, node] of Object.entries(state.pieces)) {
    if (node == null || owner[pieceId] !== player) continue;
    const c = board.coordOf(node);
    if (c) own.add(key(c[0], c[1]));
  }
  if (own.size < n) return false;
  for (const cell of own) {
    const [x, y] = cell.split(",").map(Number);
    for (const [dx, dy] of LINE_DIRECTIONS) {
      let count = 1;
      let nx = x + dx;
      let ny = y + dy;
      while (own.has(key(nx, ny))) {
        count++;
        if (count >= n) return true;
        nx += dx;
        ny += dy;
      }
    }
  }
  return false;
}

function key(x: number, y: number): string {
  return `${x},${y}`;
}
