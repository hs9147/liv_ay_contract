// CLI for the headless playout. Split from play.ts for the same reason coverage
// and conformance are: the module stays side-effect free and importable by tests.
//
//   npm run play -- <definition.json> --players noe:노에,jin:진 [--seed N]
//                   [--policy random|first] [--max-steps N] [--json]
//
// Exit 0 with a result (finished or not); exit 2 when the definition or the
// seating is refused — the Loader's own lines go to stderr.
import { readFileSync } from "node:fs";
import { DEFAULT_MAX_STEPS, loadDefinition, parsePlayers, play, type Policy } from "./play";

const USAGE =
  "usage: play <definition.json> --players a[:이름],b[:이름] [--seed N] [--policy random|first] [--max-steps N] [--json]";

function fail(message: string): never {
  console.error(message);
  process.exit(2);
}

const args = process.argv.slice(2);
const flag = (name: string): string | undefined => {
  const at = args.indexOf(name);
  if (at < 0) return undefined;
  const value = args[at + 1];
  if (value === undefined || value.startsWith("--")) fail(`${name} needs a value\n${USAGE}`);
  return value;
};
const int = (name: string): number | undefined => {
  const v = flag(name);
  if (v === undefined) return undefined;
  if (!/^-?\d+$/.test(v)) fail(`${name} must be an integer, got "${v}"`);
  return Number(v);
};

const valued = new Set(["--players", "--seed", "--policy", "--max-steps"]);
const path = args.find((a, i) => !a.startsWith("--") && !valued.has(args[i - 1]));
if (!path) fail(USAGE);
const playersSpec = flag("--players");
if (!playersSpec) fail(`--players is required\n${USAGE}`);
const policy = (flag("--policy") ?? "random") as Policy;
if (policy !== "random" && policy !== "first") fail(`--policy must be random or first, got "${policy}"`);
const maxSteps = int("--max-steps") ?? DEFAULT_MAX_STEPS;
if (maxSteps < 0) fail("--max-steps must not be negative");

let raw: unknown;
try {
  raw = JSON.parse(readFileSync(path, "utf8"));
} catch (e) {
  fail(`cannot read ${path}: ${(e as Error).message}`);
}

let result;
try {
  result = play(loadDefinition(raw), { players: parsePlayers(playersSpec), seed: int("--seed"), policy, maxSteps });
} catch (e) {
  fail((e as Error).message);
}

if (args.includes("--json")) {
  console.log(JSON.stringify(result, null, 2));
} else {
  console.log(result.summary);
  console.log(
    `${result.definition_id} · ${result.steps} steps · ${result.ended_by}` +
      (result.scores ? ` · ${Object.entries(result.scores).map(([k, v]) => `${k} ${v}`).join(", ")}` : ""),
  );
}
