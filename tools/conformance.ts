// The Golden Replay suite as a language-neutral artifact (§3.2 decision B3).
//
// Two engines will exist — this TypeScript reference and Unity's C# — and B3 makes
// the fixture suite the only thing keeping them from drifting. Until now the suite
// was only runnable as vitest: a second implementation had nothing to enumerate.
// This builds the manifest that any implementation can walk, and the expectations
// it must reproduce, derived here by actually running the reference engine.

import { readdirSync, readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { assertDefinition, replay, type Command, type GameState } from "../engine/index";

const FIXTURES = join(import.meta.dirname, "..", "fixtures");

export interface FixtureEntry {
  id: string;
  definition: string;
  /** Absent for definition-only fixtures, which only assert that a definition loads. */
  replay?: string;
  commands?: number;
  snapshots?: number;
  /** Terminal state the replay must reach — the one-line summary a harness reports. */
  outcome?: { status: string; winner: string | null };
}

export interface Manifest {
  /** Bumped when the harness protocol changes, not when fixtures are added. */
  protocolVersion: string;
  fixtures: FixtureEntry[];
}

export const PROTOCOL_VERSION = "1.0.0";

export function buildManifest(): Manifest {
  const ids = readdirSync(FIXTURES, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort();
  const fixtures: FixtureEntry[] = ids.map((id) => {
    const entry: FixtureEntry = { id, definition: `${id}/definition.json` };
    const replayPath = join(FIXTURES, id, "replay.json");
    if (!existsSync(replayPath)) return entry;
    const def = assertDefinition(JSON.parse(readFileSync(join(FIXTURES, id, "definition.json"), "utf8")));
    const file = JSON.parse(readFileSync(replayPath, "utf8")) as { commands: Command[] };
    const states = replay(def, file.commands) as GameState[];
    const last = states.at(-1)!;
    return {
      ...entry,
      replay: `${id}/replay.json`,
      commands: file.commands.length,
      snapshots: states.length,
      outcome: { status: last.status, winner: last.winner },
    };
  });
  return { protocolVersion: PROTOCOL_VERSION, fixtures };
}

/**
 * Structural equality, ignoring object key order — the comparison rule the protocol
 * mandates. A second implementation in another language cannot be expected to
 * reproduce JavaScript's key insertion order, and three fixtures already record
 * `rng` in a position the engine no longer emits it in, with every value identical.
 * ARRAY order is content and is compared strictly: a hand's order is a rule.
 */
export function structurallyEqual(a: unknown, b: unknown): boolean {
  if (a === b) return true;
  if (typeof a !== "object" || typeof b !== "object" || a === null || b === null) return false;
  if (Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((x, i) => structurallyEqual(x, b[i]));
  }
  const ka = Object.keys(a as object);
  const kb = Object.keys(b as object);
  if (ka.length !== kb.length) return false;
  return ka.every(
    (k) =>
      Object.prototype.hasOwnProperty.call(b, k) &&
      structurallyEqual((a as Record<string, unknown>)[k], (b as Record<string, unknown>)[k]),
  );
}

/** Fixtures whose recorded snapshots do not match what the engine derives now. */
export function findDrift(): { id: string; detail: string }[] {
  const drift: { id: string; detail: string }[] = [];
  for (const entry of buildManifest().fixtures) {
    if (!entry.replay) continue;
    const def = assertDefinition(JSON.parse(readFileSync(join(FIXTURES, entry.definition), "utf8")));
    const file = JSON.parse(readFileSync(join(FIXTURES, entry.replay), "utf8")) as {
      commands: Command[];
      snapshots: unknown[];
    };
    const derived = replay(def, file.commands);
    if (derived.length !== file.snapshots.length) {
      drift.push({ id: entry.id, detail: `${file.snapshots.length} snapshots recorded, ${derived.length} derived` });
      continue;
    }
    const at = derived.findIndex((state, i) => !structurallyEqual(state, file.snapshots[i]));
    if (at >= 0) drift.push({ id: entry.id, detail: `snapshot ${at} differs from the recorded state` });
  }
  return drift;
}
