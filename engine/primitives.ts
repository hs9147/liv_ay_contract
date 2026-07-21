// Mechanics primitive library (boardgame-runtime-final §3.1). Win conditions and
// rules are expressed as combinations of these general primitives — never as
// named per-game rules. Each primitive must be reusable across >=2 games (§8);
// they are the executable "cells" of the element matrix (axes F/J).

import type { GameDefinition, GameState } from "./types";
import { legalMovesFor, pseudoMovesFor } from "./engine";
import { buildBoard, facing, ownerMap } from "./board";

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
  if (n <= 0 || !def.board) return false;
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

/** True when every piece not owned by `player` is off-board. Powers last-standing victory (breakthrough, chess loss-of-all). */
export function elimination(def: GameDefinition, state: GameState, player: string): boolean {
  return (def.pieces ?? []).filter((p) => p.owner !== player).every((p) => state.pieces[p.id] == null);
}

/**
 * True when any enemy pseudo-move would capture `player`'s royal piece — i.e. the
 * royal is in check. Uses pseudo-moves (unfiltered) for attack detection to avoid
 * recursion. Powers check/checkmate: checkmate = all(isThreatened, noLegalMoves).
 */
export function isThreatened(def: GameDefinition, state: GameState, player: string): boolean {
  if (!def.royal) return false;
  const royalIds = new Set(
    (def.pieces ?? []).filter((p) => p.owner === player && p.kind === def.royal!.kind).map((p) => p.id),
  );
  if (royalIds.size === 0) return false;
  for (const enemy of def.turn.order) {
    if (enemy === player) continue;
    for (const m of pseudoMovesFor(def, state, enemy)) {
      if (m.captures && royalIds.has(m.captures)) return true;
    }
  }
  return false;
}

/**
 * True when `player` has an on-board piece on the opponent's back rank (the far
 * edge relative to the player's facing). Powers reach-the-goal victory
 * (breakthrough, and race games generally). Requires a squareGrid.
 */
export function raceToGoal(def: GameDefinition, state: GameState, player: string): boolean {
  if (!def.board || def.board.type !== "squareGrid") return false;
  const goalY = facing(def, player) > 0 ? def.board.height - 1 : 0;
  const board = buildBoard(def);
  const owner = ownerMap(def);
  for (const [pieceId, node] of Object.entries(state.pieces)) {
    if (node == null || owner[pieceId] !== player) continue;
    const c = board.coordOf(node);
    if (c && c[1] === goalY) return true;
  }
  return false;
}
