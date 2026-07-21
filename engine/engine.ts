// Deterministic reference engine (B3/B4): same command sequence => same state.
// No randomness, no wall-clock, stable enumeration order. This TS implementation
// is the authoritative semantics; the Unity C# engine must pass the same fixtures.

import type { Command, GameDefinition, GameState, LegalMove } from "./types";
import { noLegalMoves } from "./primitives";

export class EngineError extends Error {
  constructor(public code: string, message?: string) {
    super(message ?? code);
    this.name = "EngineError";
  }
}

export function activePlayer(def: GameDefinition, state: GameState): string {
  return def.turn.order[state.turnIndex];
}

function adjacency(def: GameDefinition): Map<string, string[]> {
  const adj = new Map<string, string[]>();
  for (const n of def.board.nodes) adj.set(n, []);
  for (const [a, b] of def.board.edges) {
    adj.get(a)?.push(b);
    adj.get(b)?.push(a);
  }
  return adj;
}

export function createInitialState(def: GameDefinition): GameState {
  const pieces: Record<string, string> = {};
  for (const p of def.pieces) pieces[p.id] = p.node;
  return { status: "playing", winner: null, turnIndex: 0, pieces };
}

export function legalMoves(def: GameDefinition, state: GameState): LegalMove[] {
  if (state.status !== "playing") return [];
  const player = activePlayer(def, state);
  const adj = adjacency(def);
  const occupied = new Set(Object.values(state.pieces));
  const moves: LegalMove[] = [];
  // Definition order over pieces, then adjacency order over edges: deterministic.
  for (const p of def.pieces) {
    if (p.owner !== player) continue;
    const from = state.pieces[p.id];
    for (const to of adj.get(from) ?? []) {
      if (!occupied.has(to)) moves.push({ piece: p.id, to });
    }
  }
  moves.sort((a, b) => (a.piece === b.piece ? cmp(a.to, b.to) : cmp(a.piece, b.piece)));
  return moves;
}

function cmp(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function evaluateWin(def: GameDefinition, state: GameState): GameState {
  for (const wc of def.winConditions) {
    if (wc.primitive === "noLegalMoves" && wc.subject === "active" && noLegalMoves(def, state)) {
      const active = def.turn.order[state.turnIndex];
      const winner = def.turn.order.find((p) => p !== active) ?? null;
      return { ...state, status: "ended", winner };
    }
  }
  return state;
}

export function applyCommand(def: GameDefinition, state: GameState, cmd: Command): GameState {
  if (state.status !== "playing") throw new EngineError("GAME_ENDED");
  if (cmd.type !== "move") throw new EngineError("UNKNOWN_COMMAND");
  const player = activePlayer(def, state);
  const piece = def.pieces.find((p) => p.id === cmd.piece);
  if (!piece) throw new EngineError("UNKNOWN_PIECE");
  if (piece.owner !== player) throw new EngineError("NOT_YOUR_PIECE");
  const legal = legalMoves(def, state).some((m) => m.piece === cmd.piece && m.to === cmd.to);
  if (!legal) throw new EngineError("ILLEGAL_MOVE");

  const next: GameState = {
    status: "playing",
    winner: null,
    turnIndex: (state.turnIndex + 1) % def.turn.order.length,
    pieces: { ...state.pieces, [cmd.piece]: cmd.to },
  };
  return evaluateWin(def, next);
}

/** Replay a command sequence from the initial state — the basis of Golden Replay. */
export function replay(def: GameDefinition, commands: Command[]): GameState[] {
  const snapshots: GameState[] = [];
  let state = createInitialState(def);
  for (const cmd of commands) {
    state = applyCommand(def, state, cmd);
    snapshots.push(state);
  }
  return snapshots;
}
