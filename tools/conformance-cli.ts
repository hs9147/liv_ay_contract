// CLI for the conformance suite. `--write` regenerates fixtures/manifest.json;
// bare, it reports drift and exits non-zero if any fixture no longer replays to
// what it recorded. Split from conformance.ts for the same reason coverage is.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { buildManifest, findDrift } from "./conformance";

const manifest = buildManifest();
const withReplay = manifest.fixtures.filter((f) => f.replay);
const drift = findDrift();

if (process.argv.includes("--write")) {
  writeFileSync(
    join(import.meta.dirname, "..", "fixtures", "manifest.json"),
    JSON.stringify(manifest, null, 2) + "\n",
  );
  console.log(`wrote fixtures/manifest.json — ${manifest.fixtures.length} fixtures`);
}

console.log(
  `Conformance suite v${manifest.protocolVersion}: ${manifest.fixtures.length} fixtures, ` +
    `${withReplay.length} with replays, ` +
    `${withReplay.reduce((n, f) => n + (f.commands ?? 0), 0)} commands total`,
);
if (drift.length > 0) {
  console.error("DRIFT — these fixtures no longer replay to their recorded snapshots:");
  for (const d of drift) console.error(`  ${d.id}: ${d.detail}`);
  process.exit(1);
}
console.log("No drift: every replay reproduces its recorded snapshots.");
