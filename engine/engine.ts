// Deterministic reference engine (B3/B4): same command sequence => same state.
// No randomness, no wall-clock, stable enumeration order. This TS implementation
// is the authoritative semantics; the Unity C# engine must pass the same fixtures.
//
// The engine knows no game. It interprets element-axis options: move rules
// (axis E) generate/apply commands; win primitives (axis J) are evaluated as
// combinations over general primitives (axis F). Games are pure data.

import type { Command, GameDefinition, GameState, LegalMove } from "./types";
import { buildBoard } from "./board";
import { lineOfN, noLegalMoves } from "./primitives";

export class EngineError extends Error {
  constructor(public code: string, message?: string) {
    super(message ?? code);
    this.name = "EngineError";
  }
}

export function activePlayer(def: GameDefinition, state: GameState): string {
  return def.turn.order[state.turnIndex];
}

export function createInitialState(def: GameDefinition): GameState {
  const pieces: Record<string, string | null> = {};
  for (const p of def.pieces) pieces[p.id] = p.node ?? null;
  return { status: "playing", winner: null, turnIndex: 0, pieces };
}

export function legalMoves(def: GameDefinition, state: GameState): LegalMove[] {
  return legalMovesFor(def, state, activePlayer(def, state));
}

export function legalMovesFor(def: GameDefinition, state: GameState, player: string): LegalMove[] {
  if (state.status !== "playing") return [];
  const board = buildBoard(def);
  const occupied = new Set(Object.values(state.pieces).filter((n): n is string => n !== null));
  const out: LegalMove[] = [];
  for (const mv of def.moves) {
    if (mv.rule === "slide-adjacent-empty") {
      for (const p of def.pieces) {
        if (p.owner !== player) continue;
        const from = state.pieces[p.id];
        if (from == null) continue;
        for (const to of board.adjacent(from)) {
          if (!occupied.has(to)) out.push({ rule: "slide-adjacent-empty", piece: p.id, to });
        }
      }
    } else if (mv.rule === "place") {
      const hasReserve = def.pieces.some((p) => p.owner === player && state.pieces[p.id] == null);
      if (hasReserve) {
        for (const node of board.nodes) {
          if (!occupied.has(node)) out.push({ rule: "place", to: node });
        }
      }
    }
  }
  out.sort(
    (a, b) =>
      cmp(a.rule, b.rule) || cmp(a.piece ?? "", b.piece ?? "") || cmp(a.to, b.to),
  );
  return out;
}

function cmp(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function lowestReserve(def: GameDefinition, state: GameState, player: string): string | undefined {
  return def.pieces
    .filter((p) => p.owner === player && state.pieces[p.id] == null)
    .map((p) => p.id)
    .sort(cmp)[0];
}

function primitiveHolds(
  def: GameDefinition,
  state: GameState,
  primitive: string,
  player: string,
  params?: { n?: number },
): boolean {
  if (primitive === "noLegalMoves") return noLegalMoves(def, state, player);
  if (primitive === "lineOfN") return lineOfN(def, state, player, params?.n ?? 0);
  return false;
}

function evaluateWin(def: GameDefinition, state: GameState, lastMoved: string): GameState {
  for (const wc of def.winConditions) {
    const subject = wc.subject === "active" ? activePlayer(def, state) : lastMoved;
    if (!primitiveHolds(def, state, wc.primitive, subject, wc.params)) continue;
    if (wc.outcome === "subjectWins") return { ...state, status: "ended", winner: subject };
    if (wc.outcome === "draw") return { ...state, status: "ended", winner: null };
    // activeLoses
    const winner = def.turn.order.find((p) => p !== subject) ?? null;
    return { ...state, status: "ended", winner };
  }
  return state;
}

export function applyCommand(def: GameDefinition, state: GameState, cmd: Command): GameState {
  if (state.status !== "playing") throw new EngineError("GAME_ENDED");
  const mover = activePlayer(def, state);
  let pieces: Record<string, string | null>;

  if (cmd.type === "move") {
    const piece = def.pieces.find((p) => p.id === cmd.piece);
    if (!piece) throw new EngineError("UNKNOWN_PIECE");
    if (piece.owner !== mover) throw new EngineError("NOT_YOUR_PIECE");
    if (state.pieces[cmd.piece] == null) throw new EngineError("PIECE_IN_RESERVE");
    const legal = legalMovesFor(def, state, mover).some(
      (m) => m.rule === "slide-adjacent-empty" && m.piece === cmd.piece && m.to === cmd.to,
    );
    if (!legal) throw new EngineError("ILLEGAL_MOVE");
    pieces = { ...state.pieces, [cmd.piece]: cmd.to };
  } else if (cmd.type === "place") {
    const legal = legalMovesFor(def, state, mover).some((m) => m.rule === "place" && m.to === cmd.to);
    if (!legal) throw new EngineError("ILLEGAL_MOVE");
    const reserve = lowestReserve(def, state, mover);
    if (!reserve) throw new EngineError("NO_RESERVE");
    pieces = { ...state.pieces, [reserve]: cmd.to };
  } else {
    throw new EngineError("UNKNOWN_COMMAND");
  }

  const next: GameState = {
    status: "playing",
    winner: null,
    turnIndex: (state.turnIndex + 1) % def.turn.order.length,
    pieces,
  };
  return evaluateWin(def, next, mover);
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
