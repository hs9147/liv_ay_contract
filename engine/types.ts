// Game Definition + runtime state types (schemaVersion 1.x).
// The engine (engine.ts) is game-agnostic; every game is expressed purely as a
// GameDefinition. Runtime state is minimal and deterministic (B4).

export type LocalizedText = Record<string, string>;

export interface BoardDef {
  type: "nodeGraph";
  nodes: string[];
  edges: [string, string][];
}

export interface PieceDef {
  id: string;
  owner: string;
  node: string;
  kind?: string;
}

export interface MoveDef {
  id: string;
  rule: "slide-adjacent-empty";
}

export interface WinConditionDef {
  primitive: "noLegalMoves";
  subject: "active";
  outcome: "activeLoses";
}

export interface TurnDef {
  order: string[];
  mode: "sequential";
}

export interface GameDefinition {
  schemaVersion: string;
  id: string;
  metadata: { name: LocalizedText } & Record<string, unknown>;
  board: BoardDef;
  players: string[];
  turn: TurnDef;
  pieces: PieceDef[];
  moves: MoveDef[];
  winConditions: WinConditionDef[];
}

export interface GameState {
  status: "playing" | "ended";
  winner: string | null;
  /** Index into turn.order of the player to move. */
  turnIndex: number;
  /** pieceId -> current board node. */
  pieces: Record<string, string>;
}

export interface MoveCommand {
  type: "move";
  piece: string;
  to: string;
}

export type Command = MoveCommand;

export interface LegalMove {
  piece: string;
  to: string;
}
