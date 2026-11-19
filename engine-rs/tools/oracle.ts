// Oracle for the Rust port: what the TS reference engine answers at every state of
// every fixture replay — beyond the snapshots the conformance suite already pins.
// Snapshots prove the reached states match; they say nothing about the move LIST a
// client is offered (its order, its tags) or about the per-viewer projection. Those
// are recorded here and compared by engine-rs/tests/oracle.rs.
//
// Regenerate (from the repo root) whenever the TS engine changes:
//   npx vite-node engine-rs/tools/oracle.ts
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import {
  activePlayer,
  applyCommand,
  assertDefinition,
  createInitialState,
  EngineError,
  legalMovesFor,
  playableMoves,
  view,
  type Command,
  type GameState,
} from "../../engine/index";

const ROOT = join(import.meta.dirname, "..", "..");
const manifest = JSON.parse(readFileSync(join(ROOT, "fixtures", "manifest.json"), "utf8"));

/** Commands a client could plausibly send that the engine must refuse — error codes are part of the contract. */
function probes(state: GameState): Command[] {
  return [
    { type: "move", piece: "__nope__", to: "r0c0" },
    { type: "place", to: "__nowhere__" },
    { type: "buy", card: "__nope__" },
    { type: "bid", amount: 1_000_000 },
    { type: "playSequence", index: 99 },
    ...Object.keys(state.pieces).slice(0, 2).map((piece) => ({ type: "move" as const, piece, to: "__nowhere__" })),
  ];
}

const out: Record<string, unknown[]> = {};
for (const f of manifest.fixtures) {
  if (!f.replay) continue;
  const def = assertDefinition(JSON.parse(readFileSync(join(ROOT, "fixtures", f.definition), "utf8")));
  const { commands } = JSON.parse(readFileSync(join(ROOT, "fixtures", f.replay), "utf8")) as { commands: Command[] };
  let state = createInitialState(def);
  const steps: unknown[] = [];
  for (let i = 0; i <= commands.length; i++) {
    const legal: Record<string, unknown> = {};
    const views: Record<string, unknown> = {};
    for (const p of def.players) {
      legal[p] = legalMovesFor(def, state, p);
      views[p] = view(def, state, p);
    }
    const errors = probes(state).map((cmd) => {
      try {
        applyCommand(def, state, cmd);
        return { cmd, code: null };
      } catch (e) {
        return { cmd, code: e instanceof EngineError ? e.code : "THROWN" };
      }
    });
    steps.push({ state, active: activePlayer(def, state), legal, playable: playableMoves(def, state), views, errors });
    if (i < commands.length) state = applyCommand(def, state, commands[i]);
  }
  out[f.id] = steps;
}
writeFileSync(join(ROOT, "engine-rs", "tests", "oracle.json"), JSON.stringify(out) + "\n");
console.log(`oracle: ${Object.keys(out).length} fixtures, ${Object.values(out).reduce((n, s) => n + s.length, 0)} states`);
