import { describe, it, expect } from "vitest";
import { buildReport } from "../tools/coverage";
import survey from "../docs/game-survey.json";

// Guards the update system itself (docs/coverage-audit-v1.0.md). The survey and the
// vocabulary drift apart silently otherwise: a renamed cell would quietly stop counting
// and the roadmap it feeds would be wrong without anything failing.
describe("game survey ↔ element vocabulary integrity", () => {
  const report = buildReport();

  it("references only cells that exist in the vocabulary", () => {
    // A non-empty list here means the survey names a cell the matrix has never
    // classified — add it as deferred, or fix the typo.
    expect(report.unknownCells).toEqual([]);
  });

  it("keeps the calibration control fully covered", () => {
    // Splendor is implemented (fixtures/splendor-mini, splendor-shuffled). If the survey's
    // methodology is sound it must come out COVERED; if this fails, either a cell regressed
    // to deferred or the survey is mapping cells inconsistently.
    const control = report.games.find((g) => g.name === "Splendor");
    expect(control).toBeDefined();
    expect(control!.missing).toEqual([]);
  });

  it("gives every surveyed game a rationale and required cells", () => {
    for (const game of survey.games) {
      expect(game.note.length, `${game.name} needs a note explaining its mechanics`).toBeGreaterThan(20);
      expect(game.requires.length, `${game.name} needs required cells`).toBeGreaterThan(0);
      expect(new Set(game.requires).size, `${game.name} has duplicate cells`).toBe(game.requires.length);
    }
  });

  it("ranks blockers by how many surveyed games they block", () => {
    const counts = report.blockers.map((b) => b.blocks);
    expect(counts).toEqual([...counts].sort((a, b) => b - a));
    for (const b of report.blockers) expect(b.games.length).toBe(b.blocks);
  });
});
