// Coverage report: joins the surveyed popular games (docs/game-survey.json) against
// the element matrix (schema/element-vocabulary.json) and answers the question that
// should drive the roadmap — which unimplemented cell blocks the most real games?
//
// Run: npm run coverage        (add --json for machine-readable output)
//
// This exists so the roadmap is derived, not asserted. A cell's priority is a count
// of surveyed games it blocks, not anyone's opinion about what feels important.

import vocabulary from "../schema/element-vocabulary.json";
import survey from "../docs/game-survey.json";

type Coverage = "supported" | "deferred";
interface Option {
  id: string;
  coverage: Coverage;
}
interface Axis {
  title: string;
  options: Option[];
}
interface SurveyGame {
  rank?: number;
  name: string;
  year: number;
  note: string;
  requires: string[];
}

const axes = vocabulary.axes as unknown as Record<string, Axis>;
const games = survey.games as SurveyGame[];

/** axis:option -> coverage. Unknown ids are reported separately rather than assumed. */
function cellIndex(): Map<string, Coverage> {
  const m = new Map<string, Coverage>();
  for (const [axisKey, axis] of Object.entries(axes)) {
    for (const o of axis.options) m.set(`${axisKey}:${o.id}`, o.coverage);
  }
  return m;
}

export interface Report {
  cells: { total: number; supported: number };
  unknownCells: string[];
  games: { name: string; rank?: number; missing: string[] }[];
  /** Unsupported cells ordered by how many surveyed games they block. */
  blockers: { cell: string; blocks: number; games: string[] }[];
}

export function buildReport(): Report {
  const index = cellIndex();
  const unknown = new Set<string>();
  const blockedBy = new Map<string, string[]>();
  const perGame: Report["games"] = [];

  for (const game of games) {
    const missing: string[] = [];
    for (const cell of game.requires) {
      const coverage = index.get(cell);
      if (coverage === undefined) {
        unknown.add(cell);
        continue;
      }
      if (coverage === "supported") continue;
      missing.push(cell);
      blockedBy.set(cell, [...(blockedBy.get(cell) ?? []), game.name]);
    }
    perGame.push({ name: game.name, rank: game.rank, missing: missing.sort() });
  }

  const blockers = [...blockedBy.entries()]
    .map(([cell, gs]) => ({ cell, blocks: gs.length, games: gs }))
    .sort((a, b) => b.blocks - a.blocks || a.cell.localeCompare(b.cell));

  return {
    cells: { total: index.size, supported: [...index.values()].filter((c) => c === "supported").length },
    unknownCells: [...unknown].sort(),
    games: perGame,
    blockers,
  };
}

function render(r: Report): string {
  const pct = ((r.cells.supported / r.cells.total) * 100).toFixed(0);
  const playable = r.games.filter((g) => g.missing.length === 0);
  const lines: string[] = [];

  lines.push("Element matrix coverage");
  lines.push("=======================");
  lines.push(`Cells implemented : ${r.cells.supported}/${r.cells.total} (${pct}%)`);
  lines.push(`Surveyed games    : ${playable.length}/${r.games.length} expressible today`);
  if (playable.length) lines.push(`  fully covered   : ${playable.map((g) => g.name).join(", ")}`);
  lines.push("");

  lines.push("Blocking cells (by number of surveyed games blocked)");
  lines.push("---------------------------------------------------");
  for (const b of r.blockers) {
    lines.push(`  ${String(b.blocks).padStart(2)}x  ${b.cell.padEnd(34)} ${b.games.join(", ")}`);
  }
  lines.push("");

  lines.push("Per game");
  lines.push("--------");
  for (const g of r.games) {
    const rank = g.rank ? `#${g.rank}` : "  —";
    const status = g.missing.length === 0 ? "COVERED" : `${g.missing.length} missing`;
    lines.push(`  ${rank.padStart(4)} ${g.name.padEnd(34)} ${status}`);
    if (g.missing.length) lines.push(`       ${g.missing.join(", ")}`);
  }

  if (r.unknownCells.length) {
    lines.push("");
    lines.push("UNKNOWN cells referenced by the survey but absent from the vocabulary:");
    for (const c of r.unknownCells) lines.push(`  ${c}`);
    lines.push("Add them to schema/element-vocabulary.json (as deferred) or fix the survey.");
  }

  return lines.join("\n");
}

// Only print when run as a CLI — tests import buildReport() directly.
if (process.argv[1]?.endsWith("coverage.ts")) {
  const report = buildReport();
  if (process.argv.includes("--json")) console.log(JSON.stringify(report, null, 2));
  else console.log(render(report));
}
