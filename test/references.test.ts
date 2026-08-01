import { describe, it, expect } from "vitest";
import { checkReferences, validateDefinition, describeIssues, assertDefinition } from "../engine/index";
import type { GameDefinition } from "../engine/index";
import chessDef from "../fixtures/chess/definition.json";
import splendorDef from "../fixtures/splendor-mini/definition.json";
import hanabiDef from "../fixtures/hanabi-mini/definition.json";

const chess = chessDef as unknown as GameDefinition;
const splendor = splendorDef as unknown as GameDefinition;

/** Deep-clone so each case mutates its own copy of a real definition. */
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x)) as T;

describe("referential integrity (boardgame-runtime-final §3.2)", () => {
  it("passes every shipped fixture", () => {
    // The fixtures are the corpus: a checker that fires on a working game is wrong.
    for (const def of [chess, splendor, hanabiDef as unknown as GameDefinition]) {
      expect(checkReferences(def)).toEqual([]);
    }
  });

  it("catches a card id that names nothing", () => {
    const broken = clone(splendor);
    broken.market!.deck[0] = "sapphire-mine-9";
    expect(checkReferences(broken)).toEqual([
      { path: "market.deck[0]", value: "sapphire-mine-9", expected: "a declared card" },
    ]);
  });

  it("catches a phase listing a move that does not exist", () => {
    const broken = clone(chess);
    broken.phases = [{ id: "main", moves: ["kingMove", "castleTypo"] }];
    expect(checkReferences(broken)).toEqual([
      { path: "phases[0].moves[1]", value: "castleTypo", expected: "a declared move id" },
    ]);
  });

  it("catches a node that is not on the board", () => {
    const broken = clone(chess);
    broken.moves[9].withinNodes = ["r0c4", "r9c9"];
    expect(checkReferences(broken)).toEqual([
      { path: "moves[9].withinNodes[1]", value: "r9c9", expected: "a board node" },
    ]);
  });

  it("catches a movePiece effect naming a piece that is not there", () => {
    const broken = clone(chess);
    const castle = broken.moves.find((m) => m.id === "castleKingsideWhite")!;
    castle.effects = [{ op: "movePiece", piece: "wRook8", to: "r0c5" }];
    expect(checkReferences(broken).map((i) => i.value)).toEqual(["wRook8"]);
  });

  it("catches a transform to a kind no rule is written for", () => {
    // The silent failure this exists for: promotion "works", and the promoted
    // piece then has no moves at all because nothing matches its new kind.
    const broken = clone(chess);
    broken.moves[0].effects = [{ op: "transformKind", kind: "amazon" }];
    expect(checkReferences(broken)).toEqual([
      { path: "moves[0].effects[0].kind", value: "amazon", expected: "a kind some move rule is written for" },
    ]);
  });

  it("catches a die face the dice pool can never roll", () => {
    const broken = clone(chess);
    broken.moves[0].requiresDie = "eye";
    expect(checkReferences(broken)).toEqual([
      { path: "moves[0].requiresDie", value: "eye", expected: "a face of actionDice.faces" },
    ]);
  });

  it("catches a resource that was never declared", () => {
    const broken = clone(splendor);
    broken.moves[1].cost = { platinum: 2 };
    expect(checkReferences(broken)).toEqual([
      { path: "moves[1].cost.platinum", value: "platinum", expected: "a declared resourceType" },
    ]);
  });

  it("catches a player who is in the seating but not the roster", () => {
    const broken = clone(chess);
    broken.turn.order = ["white", "grey"];
    expect(checkReferences(broken)).toEqual([
      { path: "turn.order[1]", value: "grey", expected: "a declared player" },
      { path: "players", value: "black", expected: "a player present in turn.order" },
    ]);
  });

  it("accepts a promoted-only kind, which no starting piece has", () => {
    // chess's queen exists on the board, so pose the harder case: strip the queens
    // and keep promotion. The kind is real because a transform creates it.
    const posed = clone(chess);
    posed.pieces = posed.pieces!.filter((p) => p.kind !== "queen");
    expect(checkReferences(posed)).toEqual([]);
  });

  it("reports faults as lines an author can read", () => {
    const broken = clone(chess);
    broken.moves[9].withinNodes = ["r9c9"];
    const { valid, errors, references } = validateDefinition(broken);
    expect(valid).toBe(false);
    expect(describeIssues(errors, references)).toEqual([
      'moves[9].withinNodes[0]: "r9c9" does not name a board node',
    ]);
    // and assertDefinition refuses it rather than running a broken game
    expect(() => assertDefinition(broken)).toThrow(/does not name a board node/);
  });

  it("does not double-report a malformed definition in two vocabularies", () => {
    const { errors, references } = validateDefinition({ id: "x" });
    expect(errors.length).toBeGreaterThan(0);
    expect(references).toEqual([]);
  });
});
