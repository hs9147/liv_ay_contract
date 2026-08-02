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

  it("keeps every ranked game covered — probes are the only entries allowed to block", () => {
    // Two populations live in this file. The ranked games measure whether the matrix
    // can express what people actually play, and all of them are covered; the probe
    // entries were registered precisely BECAUSE they block, to turn a deferred cell's
    // priority into a number. Mixing them up would let a real regression hide.
    const probes = new Set(
      survey.games.filter((g) => "probeFor" in g).map((g) => g.name),
    );
    expect(probes.size).toBeGreaterThan(0);
    for (const game of report.games) {
      if (probes.has(game.name)) continue;
      expect(game.missing, `${game.name} regressed: it no longer maps onto supported cells`).toEqual([]);
    }
  });

  it("has every probe blocked by exactly the one cell it was registered for, until that cell lands", () => {
    // A probe that blocks on more than its own cell is a mapping error, not evidence:
    // the game would then be arguing for a cell it never isolated. Once the cell it
    // argued for is implemented the probe goes quiet and stays as an ordinary covered
    // game — evidence that the fill actually reached the example that motivated it.
    for (const game of survey.games) {
      if (!("probeFor" in game)) continue;
      const measured = report.games.find((g) => g.name === game.name)!;
      expect(measured.missing.length, `${game.name} must isolate one cell (or be covered)`).toBeLessThanOrEqual(1);
      if (measured.missing.length === 1) {
        expect(game.probeFor, `${game.name}'s probeFor must name what it blocks on`).toContain(measured.missing[0]);
      }
    }
  });

  it("ranks blockers by how many surveyed games they block", () => {
    const counts = report.blockers.map((b) => b.blocks);
    expect(counts).toEqual([...counts].sort((a, b) => b - a));
    for (const b of report.blockers) expect(b.games.length).toBe(b.blocks);
  });
});
