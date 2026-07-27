# liv_ay_contract

**Game Definition** — the single contract that links `liv_ay_studio`, `liv_ay_backend`, and `liv_ay_runtime`. A game is defined by data (JSON), not code; the runtime executes the Definition. Studio and Runtime never talk directly — their only shared artifact is this repo's versioned output (repo-operations-final §5).

This is **not a library of specific game rules**. It is a **sandbox that decomposes any board game into orthogonal element categories and reassembles them** — a game is a vector across those axes plus a rule graph over general primitives. The design centre is the **element taxonomy + composition matrix**, not chess or gonu; those are single points in the matrix. See **[docs/boardgame-element-matrix-v1.0.md](./docs/boardgame-element-matrix-v1.0.md)** — grounded in board-game literature (Ludii/ludemes, GGP/GDL, Engelstein's *Building Blocks*, BGG mechanisms, MDA).

## Layout

```
docs/        # Element taxonomy & composition matrix — the design centre
schema/      # game-definition.schema.json (executable subset) + element-vocabulary.json (the matrix as data)
engine/      # TypeScript reference engine + Loader capability gate — authoritative semantics (B3)
fixtures/    # Golden Replay: command sequences + expected state snapshots (§4.1)
codegen/     # TS/C#/Python type + validator generation      — Phase 3b+
migrations/  # Definition migrations across major versions   — added when a v2 major lands
```

`codegen/` and `migrations/` are intentionally absent until needed (avoids speculative scaffolding); they are added when the first consumer package and the first major bump require them.

## What this increment ships (Phase 3a foundation)

Filled matrix cells (each executable, each justified by a real reference game):

| Axis | Cell | Reference game (fixture) |
|------|------|--------------------------|
| A Space | `nodeGraph`, `squareGrid` (adjacency + coordinates) | 우물고누 / 틱택토·오목 |
| B Pieces | per-kind movement (typed pieces); card zones (deck/hand/discard) | 여우와 사냥개 / 덱 게임 |
| D Flow | sequential (+turn continuation), simultaneous (round resolves once all living players act; multi-round accumulation; **leader rotation**) | 피그 / 마피아 / 아발론 / **아발론(리더)** |
| E Actions | …`draw`, `play`, `vote` (open), `questVote` (secret), **`propose`** (leader picks a subset), **`approve`** (open majority on the proposal) | …마피아 / 아발론 / **아발론(리더)** |
| F Rules | `all` combinator (AND/NOT), royal check, `isThreatened` | 미니 체크메이트 |
| G Information | perfect info; hidden hand; hidden roles via `view()`; secret ballot (in-progress votes redacted, unlike Mafia's open vote) | 덱 게임 / 마피아 / 아발론 |
| H Randomness | seeded PRNG (dice + deck shuffle + reshuffle), press-your-luck turn continuation | 피그 / 스플렌더(셔플) / 덱 게임 |
| I Economy | resources, card market (deck refill), engine-building bonuses | 스플렌더(미니) |
| J Victory | `noLegalMoves`, `lineOfN`, `elimination`, `raceToGoal`, checkmate, stalemate, threshold, teamElimination, teamParity, teamThreshold (asymmetric per-team n), **rejectionLimit** | 14 games |
| K Interaction | competitive; one-vs-many (hidden traitor) | 마피아 / 아발론 / 아발론(리더) |

- **Deterministic reference engine** (`engine/`): move rules dispatch per axis-E option; victory per axis-J primitive or an `all(...)` combination. With a declared `royal`, moves that leave the king in check are filtered out (`pseudoMovesFor` vs `legalMovesFor`). Same command sequence ⇒ same state (B4).
- **Primitive library** (`engine/primitives.ts`): `noLegalMoves`, `lineOfN`, `elimination`, `raceToGoal`, `isThreatened` — general, reusable across ≥2 games (§8), never named per-game rules (§3.1).
- **The thesis, proven:** `tic-tac-toe` ↔ `gomoku` share one cell set, differing only in data (board size, `lineOfN` `n`) — engine byte-identical. `breakthrough` adds capture-by-replacement; `checkmate-mini` reaches the landmark **checkmate = `all(isThreatened, noLegalMoves)`** — a primitive combination, not a `ChessManager` (B2).

### Next cells

Tier 1–3 ability cells covered. Tier 3: Mafia (mini) — hidden roles, simultaneous *open* voting, team victory by elimination/parity; Avalon (mini) — the same hidden-role + simultaneous infrastructure but with a *secret* ballot (`questVote`, redacted per-viewer by `view()`) and multi-round accumulation toward an asymmetric per-team threshold; Avalon (leader-proposal mini) — adds the real leader/`propose`/`approve` flow (every C(n,k) team combination, majority approval, leadership rotation, `rejectionLimit` auto-loss on repeated rejection), so a player can be excluded from a quest entirely (avalon-mini's every-player-quests reduction can't express that). Team names (`questFailTeams`/`questOutcomeTeams`) are declared as data, not hardcoded into the engine (B2). Remaining Tier 3: cooperative victory. Special rules stay a provisional axis L. Each new cell is a general primitive, not a game. Special rules (castling, en passant, promotion, cannon, forced capture) are held as a **provisional axis L** — decomposed into general sub-mechanisms in the matrix doc, definition deferred until more real examples are studied. Each new cell is a general primitive, not a game.

## Develop

```bash
npm install
npm run test        # vitest: schema validation + Golden Replay determinism
npm run typecheck   # tsc --noEmit
```

## Versioning

Consumers depend on a version coordinate (`contract vX.Y.Z`), never on source or git submodules (repo-operations-final §3.4). Each repo declares its supported range (e.g. `>=1.0 <2.0`).
