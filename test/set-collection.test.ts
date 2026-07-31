import { describe, it, expect } from "vitest";
import { replay, assertDefinition, assertSupported } from "../engine/index";
import type { Command, GameDefinition } from "../engine/index";
import sgDef from "../fixtures/sushi-go-sets-mini/definition.json";
import sgReplay from "../fixtures/sushi-go-sets-mini/replay.json";

const sushi = assertDefinition(sgDef) as GameDefinition;
const lay = (card: string): Command => ({ type: "play", card });

describe("sushi-go-sets-mini — J.setCollection (value lives in the group)", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(sushi)).not.toThrow();
  });

  it("matches the Golden Replay", () => {
    expect(replay(sushi, sgReplay.commands as Command[])).toEqual(sgReplay.snapshots);
  });

  it("pays nothing for an incomplete set", () => {
    const states = replay(sushi, sgReplay.commands as Command[]);
    for (const s of states.slice(0, -1)) expect(s.points).toEqual({ A: 0, B: 0 });
    // B laid two of each and scores nothing at all; one short in both directions.
    expect(states.at(-1)!.points).toEqual({ A: 5, B: 0 });
  });

  it("pays per complete group, not per card", () => {
    // Six identical cards would be two sets; here A can only reach one, so 5 and not 10.
    const final = replay(sushi, sgReplay.commands as Command[]).at(-1)!;
    expect(final.discard!.A.filter((c) => c === "sashimi")).toHaveLength(3);
    expect(final.points!.A).toBe(5);
  });

  it("counts the pile laid down, not the hand still held", () => {
    // A stops after two sashimi; the third is still in hand when the rounds run out.
    const shortRounds = { ...sushi, rounds: 2, winConditions: [{ ...sushi.winConditions[0], params: { n: 2 } }] } as GameDefinition;
    const final = replay(shortRounds, [lay("sashimi"), lay("sashimi"), lay("sashimi"), lay("sashimi")]).at(-1)!;
    expect(final.hand!.A).toEqual(["sashimi", "tempura"]);
    expect(final.points).toEqual({ A: 0, B: 0 });
  });
});
