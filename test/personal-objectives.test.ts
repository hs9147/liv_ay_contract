import { describe, it, expect } from "vitest";
import { replay, assertDefinition, assertSupported } from "../engine/index";
import type { Command, GameDefinition } from "../engine/index";
import dowDef from "../fixtures/dead-of-winter-mini/definition.json";
import dowReplay from "../fixtures/dead-of-winter-mini/replay.json";
import vocabulary from "../schema/element-vocabulary.json";

const dow = assertDefinition(dowDef) as GameDefinition;

describe("dead-of-winter-mini — semi-co-op is a field, not a mode", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(dow)).not.toThrow();
  });

  it("matches the Golden Replay", () => {
    expect(replay(dow, dowReplay.commands as Command[])).toEqual(dowReplay.snapshots);
  });

  it("pays a shared objective to every player and a personal one to nobody else", () => {
    const final = replay(dow, dowReplay.commands as Command[]).at(-1)!;
    // Shared defence pays each by how tightly they barricaded (A 3, B 2); then each
    // collects their own card and only their own (A +5 line, B +3 highway).
    expect(final.points).toEqual({ A: 8, B: 5 });
    expect(final.winner).toBe("A");
  });

  it("flips the winner when the same cards are public goals instead", () => {
    // The isolation this fixture exists for: replay the identical board with the two
    // `player` fields stripped, so anyone may claim either card. B now collects A's
    // line as well and wins 10 to 8 — the field, not the play, decided the game.
    const shared = {
      ...dow,
      objectives: dow.objectives!.map(({ player: _p, ...rest }) => rest),
    } as GameDefinition;
    const final = replay(shared, dowReplay.commands as Command[]).at(-1)!;
    expect(final.points).toEqual({ A: 8, B: 10 });
    expect(final.winner).toBe("B");
  });

  it("removed the cell it dissolves, so nothing can claim it again", () => {
    const ids = vocabulary.axes.interaction.options.map((o) => o.id);
    expect(ids).not.toContain("semiCoop");
    expect(ids).toContain("cooperative");
  });
});
