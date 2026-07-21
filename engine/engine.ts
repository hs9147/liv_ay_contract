// Deterministic reference engine (B3/B4): same command sequence => same state.
// No randomness, no wall-clock, stable enumeration order. This TS implementation
// is the authoritative semantics; the Unity C# engine must pass the same fixtures.
//
// The engine knows no game. It interprets element-axis options: move rules
// (axis E) generate/apply commands; win primitives (axis J) are evaluated as
// combinations over general primitives (axis F). Games are pure data.

import type { Command, GameDefinition, GameState, LegalMove } from "./types";
import { buildBoard, facing, ownerMap } from "./board";
import { elimination, lineOfN, noLegalMoves, raceToGoal } from "./primitives";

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
  const owner = ownerMap(def);
  const nodeToPiece = new Map<string, string>();
  for (const [id, node] of Object.entries(state.pieces)) if (node != null) nodeToPiece.set(node, id);
  const occupied = (node: string) => nodeToPiece.has(node);
  const out: LegalMove[] = [];

  for (const mv of def.moves) {
    if (mv.rule === "slide-adjacent-empty") {
      for (const p of def.pieces) {
        if (p.owner !== player) continue;
        const from = state.pieces[p.id];
        if (from == null) continue;
        for (const to of board.adjacent(from)) {
          if (!occupied(to)) out.push({ rule: "slide-adjacent-empty", piece: p.id, to });
        }
      }
    } else if (mv.rule === "place") {
      const hasReserve = def.pieces.some((p) => p.owner === player && state.pieces[p.id] == null);
      if (hasReserve) {
        for (const node of board.nodes) if (!occupied(node)) out.push({ rule: "place", to: node });
      }
    } else if (mv.rule === "step" && mv.params) {
      const { vectors, forward, target, capture } = mv.params;
      const f = forward ? facing(def, player) : 1;
      for (const p of def.pieces) {
        if (p.owner !== player) continue;
        if (mv.kind && p.kind !== mv.kind) continue;
        const from = state.pieces[p.id];
        if (from == null) continue;
        const c = board.coordOf(from);
        if (!c) continue;
        for (const [dx, dy] of vectors) {
          const dest = board.nodeAt(c[0] + dx, c[1] + dy * f);
          if (!dest) continue;
          const occupantId = nodeToPiece.get(dest);
          if (target === "empty") {
            if (occupantId == null) out.push({ rule: "step", piece: p.id, to: dest });
          } else if (occupantId != null && owner[occupantId] !== player) {
            const lm: LegalMove = { rule: "step", piece: p.id, to: dest };
            if (capture === "replace") lm.captures = occupantId;
            out.push(lm);
          }
        }
      }
    }
  }
  out.sort((a, b) => cmp(a.rule, b.rule) || cmp(a.piece ?? "", b.piece ?? "") || cmp(a.to, b.to));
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
  if (primitive === "elimination") return elimination(def, state, player);
  if (primitive === "raceToGoal") return raceToGoal(def, state, player);
  return false;
}

function evaluateWin(def: GameDefinition, state: GameState, lastMoved: string): GameState {
  for (const wc of def.winConditions) {
    const subject =
      wc.subject === "active" ? activePlayer(def, state) : wc.subject === "lastMoved" ? lastMoved : wc.subject;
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
    const chosen = legalMovesFor(def, state, mover).find(
      (m) => m.piece === cmd.piece && m.to === cmd.to,
    );
    if (!chosen) throw new EngineError("ILLEGAL_MOVE");
    pieces = { ...state.pieces, [cmd.piece]: cmd.to };
    if (chosen.captures) pieces[chosen.captures] = null;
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
