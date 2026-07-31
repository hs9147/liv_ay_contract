import { describe, it, expect } from "vitest";
import { replay, assertDefinition, assertSupported } from "../engine/index";
import type { Command, GameDefinition } from "../engine/index";
import anDef from "../fixtures/ark-nova-mini/definition.json";
import anReplay from "../fixtures/ark-nova-mini/replay.json";

const arkNova = assertDefinition(anDef) as GameDefinition;
const goldenCommands = anReplay.commands as Command[];

const play = (card: string): Command => ({ type: "play", card });
const draw: Command = { type: "draw" };

describe("ark-nova-mini — E.cardDriven (the card says what the action does)", () => {
  it("validates and uses only supported element-matrix options", () => {
    expect(() => assertSupported(arkNova)).not.toThrow();
  });

  it("matches the Golden Replay", () => {
    expect(replay(arkNova, goldenCommands)).toEqual(anReplay.snapshots);
  });

  it("runs one rule and three different actions, chosen by the card", () => {
    // sponsor raises income, keeper takes coin, exhibit takes coin and scores —
    // all through the single `play` rule, with nothing about them in the engine.
    const afterSponsor = replay(arkNova, [play("sponsor")]).at(-1)!;
    expect(afterSponsor.resources!.A).toEqual({ coin: 0, income: 1 });
    expect(afterSponsor.points!.A).toBe(0);

    const afterKeeper = replay(arkNova, [play("sponsor"), play("sponsor"), draw, draw, play("keeper")]).at(-1)!;
    expect(afterKeeper.resources!.A).toEqual({ coin: 4, income: 1 }); // 2 rounds of income + 2 from the card
    expect(afterKeeper.points!.A).toBe(0);

    const afterExhibit = replay(arkNova, [play("exhibit")]).at(-1)!;
    expect(afterExhibit.resources!.A).toEqual({ coin: 1, income: 0 });
    expect(afterExhibit.points!.A).toBe(1); // one play, both effects
  });

  it("feeds production without either side knowing the other", () => {
    // sponsor grants income; production pays income out at the round boundary.
    // Neither the card nor `production` names the other.
    const states = replay(arkNova, [play("sponsor"), play("exhibit")]);
    expect(states[0].resources!.A.coin).toBe(0); // round still open — nothing produced yet
    expect(states[1].resources!.A).toEqual({ coin: 1, income: 1 }); // wrap pays the income the card granted
  });

  it("pays effects to whoever played the card", () => {
    const [, afterB] = replay(arkNova, [play("exhibit"), play("exhibit")]);
    expect(afterB.points).toEqual({ A: 1, B: 1 });
    expect(afterB.resources!.B).toEqual({ coin: 1, income: 0 });
  });

  it("leaves cards without effects to the points shorthand (regression)", () => {
    // aviary has no effects; buying it still scores through the existing card points field.
    const final = replay(arkNova, goldenCommands).at(-1)!;
    expect(final.points).toEqual({ A: 3, B: 1 });
  });
});
