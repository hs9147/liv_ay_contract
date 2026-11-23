// Headless playout: one whole game of any Game Definition, start to finish, with
// no client attached — what a world simulation runs when two of its people sit
// down at a table (first-world remodel §5.2, work item #6). The result is shaped
// to be recorded as a world event, not to be watched.
//
// Nothing here decides a rule. Legality comes from `playableMoves`, the state
// transition from `applyCommand`, the outcome from the state the engine reaches:
// the only thing this module owns is WHICH of the offered moves a seat takes (the
// policy — a runtime bot, exactly where §6.8 put the solo automa) and how the
// ending is said. Same definition + players + seed + policy ⇒ same game (B4).

import {
  activePlayer,
  applyCommand,
  assertDefinition,
  assertSupported,
  createInitialState,
  legalMoves,
  playableMoves,
  type Command,
  type GameDefinition,
  type GameState,
  type LegalMove,
} from "../engine/index";

export type Policy = "random" | "first";

/** A person at the table: a stable id, and the name a world event should use. */
export interface Player {
  id: string;
  name: string;
}

export interface PlayOptions {
  players: Player[];
  /** Seeds the policy and, when the definition declares `rngSeed`, the game's own dice and shuffles. */
  seed?: number;
  policy?: Policy;
  maxSteps?: number;
  /** How many of the last actions to keep in `log_tail`. */
  tail?: number;
}

export interface LoggedAction {
  step: number;
  player: string;
  seat: string;
  command: Command;
}

export interface PlayResult {
  definition_id: string;
  players: string[];
  /** Which definition seat each player sat in. */
  seats: Record<string, string>;
  seed: number;
  policy: Policy;
  steps: number;
  finished: boolean;
  /** terminal: the engine ended the game. max-steps: cut off. stuck: still playing with nothing to offer. */
  ended_by: "terminal" | "max-steps" | "stuck";
  /** The winning player's id; a team name when a team won; null on a draw, a lost solo game, or no finish. */
  winner: string | null;
  /** Every winning player's id — one for a seat win, the members for a team win. */
  winners: string[];
  scores?: Record<string, number>;
  summary: string;
  log_tail: LoggedAction[];
}

export const DEFAULT_MAX_STEPS = 500;

/**
 * The Loader's three stages, in order: schema, references, capability gate.
 * Throws the Loader's own addressed messages — the CLI prints them as they are.
 */
export function loadDefinition(raw: unknown): GameDefinition {
  return assertSupported(assertDefinition(raw));
}

/** `noe` or `noe:노에` → a player. The display name defaults to the id. */
export function parsePlayers(spec: string): Player[] {
  return spec
    .split(",")
    .map((s) => s.trim())
    .filter((s) => s.length > 0)
    .map((s) => {
      const at = s.indexOf(":");
      return at < 0 ? { id: s, name: s } : { id: s.slice(0, at).trim(), name: s.slice(at + 1).trim() || s.slice(0, at).trim() };
    });
}

/**
 * Every payload a Command needs is already on the LegalMove; only the rules that
 * reposition a piece do not share the command's name. The same mapping the
 * playable-moves test pins, plus `trackMove`, whose pawn is the choice it offers.
 */
export function commandFor(m: LegalMove): Command {
  switch (m.rule) {
    case "step":
    case "jump-capture":
    case "slide-adjacent-empty":
      return { type: "move", piece: m.piece!, to: m.to! };
    case "place":
      return { type: "place", to: m.to! };
    case "trackMove":
      return { type: "trackMove", piece: m.piece! };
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

/** mulberry32 — the policy's own stream, kept apart from the game's `rng` so a choice never moves a die. */
function policyRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1) >>> 0;
    t = (t ^ (t + Math.imul(t ^ (t >>> 7), t | 61))) >>> 0;
    return (t ^ (t >>> 14)) >>> 0;
  };
}

/**
 * What may actually be sent now. `playableMoves` is the answer while the active
 * player has a move, and in a simultaneous round (every such move names its
 * voter). When a SEQUENTIAL player is left with nothing — a stratego scout boxed
 * in, a war-of-the-ring pool of faces with no rule — its fallback unions every
 * player's "if it were your turn" list, and the engine refuses each of those
 * (NOT_YOUR_PIECE). The game is then not over but cannot go on: that is `stuck`,
 * not a move to try.
 */
function submittable(def: GameDefinition, state: GameState): LegalMove[] {
  const active = legalMoves(def, state);
  if (active.length > 0) return active;
  return playableMoves(def, state).filter((m) => m.voter !== undefined);
}

/** Who submits this move: the named voter in a simultaneous round, else whoever is to move. */
function actorOf(def: GameDefinition, state: GameState, m: LegalMove): string {
  return m.voter ?? activePlayer(def, state);
}

export function play(def: GameDefinition, opts: PlayOptions): PlayResult {
  const players = opts.players;
  const seatsWanted = def.players.length;
  if (players.length !== seatsWanted) {
    throw new Error(
      `"${def.id}" seats exactly ${seatsWanted} player${seatsWanted === 1 ? "" : "s"} ` +
        `(${def.players.join(", ")}); got ${players.length}`,
    );
  }
  const ids = players.map((p) => p.id);
  const dup = ids.find((id, i) => ids.indexOf(id) !== i);
  if (dup !== undefined) throw new Error(`player "${dup}" is seated twice`);

  const policy: Policy = opts.policy ?? "random";
  const maxSteps = opts.maxSteps ?? DEFAULT_MAX_STEPS;
  const seed = opts.seed ?? def.rngSeed ?? 1;
  // Randomness is declared by the definition; the seed only re-rolls what it declares.
  const game: GameDefinition = def.rngSeed !== undefined ? { ...def, rngSeed: seed } : def;

  // Players take the definition's seats in the order given: the first named sits first.
  const seatOf: Record<string, string> = {};
  const playerAt: Record<string, Player> = {};
  def.players.forEach((seat, i) => {
    seatOf[players[i].id] = seat;
    playerAt[seat] = players[i];
  });

  const next = policyRng(seed);
  const log: LoggedAction[] = [];
  let state = createInitialState(game);
  let steps = 0;
  let endedBy: PlayResult["ended_by"] = "terminal";

  while (state.status === "playing") {
    if (steps >= maxSteps) {
      endedBy = "max-steps";
      break;
    }
    const offered = submittable(game, state);
    if (offered.length === 0) {
      endedBy = "stuck";
      break;
    }
    const move = policy === "first" ? offered[0] : offered[next() % offered.length];
    const seat = actorOf(game, state, move);
    const command = commandFor(move);
    state = applyCommand(game, state, command);
    steps++;
    log.push({ step: steps, player: playerAt[seat]?.id ?? seat, seat, command });
  }

  const finished = state.status === "ended";
  const { winner, winners } = finished ? resolveWinners(game, state, playerAt) : { winner: null, winners: [] };
  const scores = scoresOf(game, state, playerAt);

  return {
    definition_id: def.id,
    players: ids,
    seats: seatOf,
    seed,
    policy,
    steps,
    finished,
    ended_by: endedBy,
    winner,
    winners,
    ...(scores ? { scores } : {}),
    summary: summarize(def, players, finished, winners.map((id) => players.find((p) => p.id === id)!.name)),
    log_tail: log.slice(-(opts.tail ?? 5)),
  };
}

/**
 * A seat win names the player in it. A team win (hidden roles) is the team name,
 * with the members who were on it — read from the roles the engine dealt, so a
 * shuffled deal is honoured.
 */
function resolveWinners(
  def: GameDefinition,
  state: GameState,
  playerAt: Record<string, Player>,
): { winner: string | null; winners: string[] } {
  if (state.winner === null) return { winner: null, winners: [] };
  const seated = playerAt[state.winner];
  if (seated) return { winner: seated.id, winners: [seated.id] };
  const roles = state.roles ?? def.playerRoles ?? {};
  const team = (seat: string) => def.roleTeams?.[roles[seat]] ?? roles[seat];
  const members = def.players.filter((seat) => team(seat) === state.winner).map((seat) => playerAt[seat].id);
  // A subject that is neither a seat nor a dealt team is the table itself — the
  // cooperative form (hanabi's "team"): everyone sitting there won together.
  return { winner: state.winner, winners: members.length > 0 ? members : def.players.map((seat) => playerAt[seat].id) };
}

function scoresOf(
  def: GameDefinition,
  state: GameState,
  playerAt: Record<string, Player>,
): Record<string, number> | undefined {
  if (state.points) {
    const out: Record<string, number> = {};
    for (const seat of def.players) out[playerAt[seat].id] = state.points[seat] ?? 0;
    return out;
  }
  // Team-keyed ledgers (quest successes) stay keyed by team: no player owns them.
  if (state.teamScore) return { ...state.teamScore };
  return undefined;
}

// ---- the one Korean sentence -------------------------------------------------

/** Whether a name's last syllable closes on a consonant — what picks 이/가, 와/과, 을/를. */
function hasFinal(word: string): boolean {
  const ch = word.trim().at(-1) ?? "";
  const code = ch.charCodeAt(0);
  if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28 !== 0;
  if (/[0-9]/.test(ch)) return "013678".includes(ch); // 영 일 삼 육 칠 팔
  return /[b-df-hj-np-tv-xz]/i.test(ch);
}
const subj = (w: string) => w + (hasFinal(w) ? "이" : "가");
const obj = (w: string) => w + (hasFinal(w) ? "을" : "를");
const and = (w: string) => w + (hasFinal(w) ? "과" : "와");

/** "노에", "노에와 진", "노에, 하루와 진". */
function listNames(names: string[]): string {
  if (names.length <= 1) return names.join("");
  return names.slice(0, -2).map((n) => n + ", ").join("") + and(names.at(-2)!) + " " + names.at(-1)!;
}

/**
 * The game's everyday name: the Korean title without the fixture's reduction
 * markers — "체스 — 캐슬링 (미니)" is, to the people at the table, chess.
 */
export function gameName(def: GameDefinition): string {
  const name = def.metadata.name;
  const full = name.ko ?? name.en ?? Object.values(name)[0] ?? def.id;
  const plain = full
    .split(" — ")[0]
    .replace(/\s*\([^)]*\)/g, "")
    .replace(/\s+st\./g, "")
    .trim();
  return plain || def.id;
}

export function summarize(def: GameDefinition, players: Player[], finished: boolean, winnerNames: string[]): string {
  const game = gameName(def);
  const names = players.map((p) => p.name);
  const solo = names.length === 1;
  const who = subj(listNames(names));
  const played = solo ? `${who} ${obj(game)} 혼자 한 판` : `${who} ${obj(game)} 한 판`;
  if (!finished) return `${played} 하다가 끝을 보지 못하고 그만뒀다`;
  if (solo) return winnerNames.length > 0 ? `${played} 했고 이겼다` : `${played} 했고 졌다`;
  if (winnerNames.length === 0) return `${played} 했고 비겼다`;
  if (winnerNames.length === names.length) return `${played} 했고 다 함께 이겼다`;
  return `${played} 했고 ${subj(listNames(winnerNames))} 이겼다`;
}
