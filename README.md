# liv_ay_contract

**Game Definition** — the single contract that links `liv_ay_studio`, `liv_ay_backend`, and `liv_ay_runtime`. A game is defined by data (JSON), not code; the runtime executes the Definition. Studio and Runtime never talk directly — their only shared artifact is this repo's versioned output (repo-operations-final §5).

This is **not a library of specific game rules**. It is a **sandbox that decomposes any board game into orthogonal element categories and reassembles them** — a game is a vector across those axes plus a rule graph over general primitives. The design centre is the **element taxonomy + composition matrix**, not chess or gonu; those are single points in the matrix. See **[docs/boardgame-element-matrix-v1.0.md](./docs/boardgame-element-matrix-v1.0.md)** — grounded in board-game literature (Ludii/ludemes, GGP/GDL, Engelstein's *Building Blocks*, BGG mechanisms, MDA).

## Layout

```
docs/        # Element taxonomy & composition matrix — the design centre
             # + coverage audit: popular games surveyed against the matrix
tools/       # coverage.ts — which unimplemented cell blocks the most real games
             # + conformance.ts — the Golden Replay suite as a portable artifact (B3)
             # + play.ts — one whole game, headless, shaped as a world event (§ 세계 안 놀이)
schema/      # game-definition.schema.json (executable subset) + element-vocabulary.json (the matrix as data)
engine/      # TypeScript reference engine + Loader (schema, references, capability gate) — authoritative semantics (B3)
engine-rs/   # Rust port of engine/ — C ABI (Unity) + WASM (Studio); passes the same fixtures + a TS oracle
fixtures/    # Golden Replay: command sequences + expected state snapshots (§4.1)
codegen/     # TS/C#/Python type + validator generation      — Phase 3b+
migrations/  # Definition migrations across major versions   — added when a v2 major lands
```

`codegen/` and `migrations/` are intentionally absent until needed (avoids speculative scaffolding); they are added when the first consumer package and the first major bump require them.

## Filled matrix cells

Each cell is executable, and each is justified by a real reference game reduced to
the smallest form that exercises it (51 fixtures, all Golden-Replay verified):

| Axis | Cell | Reference game (fixture) |
|------|------|--------------------------|
| A Space | `nodeGraph`, `squareGrid` (adjacency + coordinates), **`hex`** (axial coordinates — `step` vectors slide along hex directions), **modular growth** (`buildBoard` reads the state) | 우물고누 / 틱택토·오목 / **글룸헤이븐 st.(미니)** |
| B Pieces | per-kind movement (typed pieces); card zones (deck/hand/discard); **dice as pieces** (`diceSetup` — a piece whose kind is rolled at setup, after which the ordinary kind filter does everything) | 여우와 사냥개 / 덱 게임 / **사그라다 st.(미니)** |
| C Setup | fixed placement; deal (`initialHandSize`); **campaign** (`initialState` — a session seeded from what the last one left) | 대부분 / 하나비 st.(미니) / **팬데믹 st. 캠페인(미니)** |
| D Flow | sequential (+turn continuation), simultaneous (+multi-round, leader rotation), fixed-length rounds (`def.rounds`), **turn phases** (`phases[]` — a wrap ends a phase, the round ends when the phases run out) | 피그 / 아발론 st.(리더) / 스시고 st.(미니) / **테라포밍 마스 st. 연구(미니)** |
| E Actions | **`bid`** (an auction: the amount is named, not selected — the ladder runs from the standing bid to the bidder's purse, and only the winner pays), …`vote` (open), `questVote` (secret), `propose`, `approve`, `playSequence` (by hand position), card effects (`cards[].effects`, dispatched by `op`), worker placement (`nodeEffects` + `recall`), deck building (`into:"discard"`), screen slide (`screens`), move effects (`moves[].effects` + `when` — promotion transforms the piece's kind, and every kind-filtered rule follows it), **zone restriction** (`withinNodes` — one rule walled into a fixed node set while the board stays whole), castling (`throughSafety` + a `movePiece` effect — one command, two pieces), **forced & chain capture** (`mandatoryCapture` legality policy + the `chained` turn pin), **capture by rank** (`ranks` + `capture:"byRank"` — the one capture decided by comparing the pieces) | **모던 아트 st.(미니)** / …듄: 임페리움 st.(미니) / 장기 포(미니) / 체스 프로모션(미니) / 장기 궁성(미니) / 체스 캐슬링(미니) / **체커 강제 포획(미니)** |
| F Rules | `all` combinator (AND/NOT), royal check, `isThreatened` | 미니 체크메이트 |
| G Information | perfect info; hidden hand; hidden roles; secret ballot; **hidden kind** (`kindVisibility` — the board is fully seen and the identities on it are not); **inverted hand** (`handVisibility:"others"` — you see every hand but your own) | 덱 게임 / 마피아 / 아발론 st. / 하나비 st.(미니) / **스트라테고 st.(미니)** |
| H Randomness | seeded PRNG (dice + deck shuffle + reshuffle), press-your-luck turn continuation, **action dice** (the rolled faces gate which moves exist) | 피그 / 스플렌더 st.(셔플) / **반지전쟁 st.(미니)** |
| I Economy | resources, card market (deck refill), engine-building bonuses; **production** (`from` pays `resource` every round, created rather than drawn); **action cost** (`moves[].cost` — an action you cannot pay for is not offered) | 스플렌더 st.(미니) / **테라포밍 마스 st.(미니)** / **브래스 st.(미니)** |
| J Victory | 14 trigger primitives x 4 resolutions (…`roundLimit`; `mostPointsWins`), plus end-game `objectives[]` that pay points before the final comparison — including **`adjacencyScoring`, which counts pairs rather than holding true** | 23 games / **아크 노바 st. 부지(미니)** |
| K Interaction | competitive; one-vs-many (hidden traitor); cooperative (shared outcome); variable player powers (`moves[].players`); **solo** (one player — the clock is the opponent, and every turn is a round) | 마피아 / 하나비 st. / 스코틀랜드 야드 st.(미니) / **테라포밍 마스 솔로 st.(미니)** |

- **Deterministic reference engine** (`engine/`): move rules dispatch per axis-E option; victory per axis-J primitive or an `all(...)` combination. With a declared `royal`, moves that leave the king in check are filtered out (`pseudoMovesFor` vs `legalMovesFor`). Same command sequence ⇒ same state (B4). **A client asking "what may be submitted now" wants `playableMoves`, not `legalMoves`** — the latter answers for the active player only, which goes empty mid-round in a simultaneous vote while the other voters still owe a command. When the active player has nothing, it offers only the moves that name their own actor (`voter`), never another seat's turn moves; so it can be empty in a game still playing, and what that means (`pass`, a `noLegalMoves` condition, or stuck) is the definition's to declare — see the matrix doc, axis J.
- **Three-stage Loader** (boardgame-runtime-final §3.2): JSON Schema, then **referential integrity** (`checkReferences` — a card id in a deck, a move id in a phase, a node in `withinNodes`, a piece in a `movePiece` effect, a die face no pool can roll, a transform to a kind no rule is written for), then the capability gate. Faults come back as one addressed line per fault — `moves[9].withinNodes[0]: "r9c9" does not name a board node` — because these strings are what an author reads. The schema says a field holds a string; only this pass says the string names something, and the faults it catches otherwise surface at run time as a rule that silently never fires.
- **Primitive library** (`engine/primitives.ts`) — 13 primitives, each general and reused across ≥2 games (§8), never a named per-game rule (§3.1).
- **Portable conformance suite** (decision B3): the fixtures are indexed by [`fixtures/manifest.json`](./fixtures/manifest.json) and the harness contract a second implementation must satisfy is written down in [docs/conformance-suite-v1.0.md](./docs/conformance-suite-v1.0.md) — what to run, what to compare, and what counts as equal. `npm run conformance` sweeps all 45 fixtures (370 commands) and fails on any drift, including fixtures no per-cell test imports.

### Verified games (51 fixtures)

Every fixture below is Golden-Replay verified — the reference engine replays its
command list and lands on the recorded state, command for command. The matrix
above names one game per cell; this is the whole set.

**`st.` marks a trademarked title.** These fixtures are *reduced forms that
exercise a rule*, not the published games — the smallest board and piece set that
makes one matrix cell executable. Traditional games (chess, janggi, go, checkers,
gomoku, tic-tac-toe, well gonu, fox and hounds, pig, mafia) carry no such mark
because no one owns those names.

| Fixture | 이름 | Name | Commands |
|---------|------|------|----------|
| `ark-nova-map-mini` | 아크 노바 st. — 부지 (미니) | Ark Nova st. — map (mini) | 12 |
| `ark-nova-mini` | 아크 노바 st. (미니) | Ark Nova st. (mini) | 5 |
| `avalon-leader-mini` | 아발론 st. (리더 제안 미니) | Avalon st. (leader-proposal mini) | 12 |
| `avalon-mini` | 아발론 st. (미니) | Avalon st. (mini) | 6 |
| `azul-mini` | 아줄 st. (미니) | Azul st. (mini) | 8 |
| `brass-mini` | 브래스: 버밍엄 st. (미니) | Brass: Birmingham st. (mini) | 12 |
| `breakthrough` | 브레이크스루 | Breakthrough | 3 |
| `checkers` | 체커 (완전판) | Checkers (full) | 78 |
| `checkers-forced-mini` | 체커 — 강제 포획 (미니) | Checkers — forced capture (mini) | 4 |
| `checkers-mini` | 체커 (미니) | Checkers (mini) | 1 |
| `checkmate-mini` | 미니 체크메이트 (킹+룩 대 킹) | Mini checkmate (K+R vs K) | 1 |
| `chess` | 체스 (완전판) | Chess (full) | 21 |
| `chess-castling-mini` | 체스 — 캐슬링 (미니) | Chess — castling (mini) | 5 |
| `chess-double-step-mini` | 체스 — 폰 더블스텝 (미니) | Chess — pawn double step (mini) | 5 |
| `chess-en-passant-mini` | 체스 — 앙파상 (미니) | Chess — en passant (mini) | 3 |
| `chess-promotion-mini` | 체스 — 프로모션 (미니) | Chess — promotion (mini) | 7 |
| `dead-of-winter-mini` | 데드 오브 윈터 st. — 개인 목표 (미니) | Dead of Winter st. — personal objective (mini) | 8 |
| `deck-mini` | 덱 게임 (미니) | Deck game (mini) | 3 |
| `dune-imperium-deck-mini` | 듄: 임페리움 st. — 덱 (미니) | Dune: Imperium st. — deck (mini) | 11 |
| `dune-imperium-mini` | 듄: 임페리움 st. (미니) | Dune: Imperium st. (mini) | 8 |
| `fox-and-hounds` | 여우와 사냥개 | Fox and Hounds | 3 |
| `gloomhaven-mini` | 글룸헤이븐 st. (미니) | Gloomhaven st. (mini) | 8 |
| `gloomhaven-scenario-mini` | 글룸헤이븐 st. — 시나리오 (미니) | Gloomhaven st. — scenario (mini) | 8 |
| `go-mini` | 바둑 (미니) | Go (mini) | 7 |
| `gomoku` | 오목 | Gomoku |  |
| `hanabi-mini` | 하나비 st. (미니) | Hanabi st. (mini) | 3 |
| `janggi` | 장기 (완전판) | Janggi (full) | 25 |
| `janggi-cannon-mini` | 장기 — 포 (미니) | Janggi — cannon (mini) | 5 |
| `janggi-palace-mini` | 장기 — 궁성 (미니) | Janggi — palace (mini) | 11 |
| `mafia-mini` | 마피아 (미니) | Mafia (mini) | 3 |
| `modern-art-mini` | 모던 아트 st. — 원어라운드 경매 (미니) | Modern Art st. — once-around auction (mini) | 6 |
| `pandemic-campaign-mini` | 팬데믹 st. — 캠페인 2화 (미니) | Pandemic st. — campaign, session 2 (mini) | 6 |
| `pandemic-mini` | 팬데믹 st. (미니) | Pandemic st. (mini) | 11 |
| `pig` | 피그 | Pig | 4 |
| `sagrada-mini` | 사그라다 st. — 창문 패턴 (미니) | Sagrada st. — window pattern (mini) | 4 |
| `scotland-yard-hidden-mini` | 스코틀랜드 야드 st. — 잠행 (미니) | Scotland Yard st. — hidden (mini) | 5 |
| `scotland-yard-mini` | 스코틀랜드 야드 st. (미니) | Scotland Yard st. (mini) | 5 |
| `splendor-mini` | 스플렌더 st. (미니) | Splendor st. (mini) | 3 |
| `splendor-shuffled` | 스플렌더 st. (셔플) | Splendor st. (shuffled) | 3 |
| `stratego-contact-mini` | 스트라테고 st. — 접촉 판정 (미니) | Stratego st. — contact (mini) | 7 |
| `stratego-mini` | 스트라테고 st. — 은닉 계급 (미니) | Stratego st. — hidden rank (mini) | 3 |
| `sushi-go-mini` | 스시고 st. (미니) | Sushi Go! st. (mini) | 6 |
| `sushi-go-sets-mini` | 스시고 st. — 세트 (미니) | Sushi Go st. — sets (mini) | 8 |
| `terraforming-mars-draft-mini` | 테라포밍 마스 st. — 드래프트 (미니) | Terraforming Mars st. — draft (mini) | 4 |
| `terraforming-mars-mini` | 테라포밍 마스 st. (미니) | Terraforming Mars st. (mini) | 11 |
| `terraforming-mars-research-mini` | 테라포밍 마스 st. — 연구 (미니) | Terraforming Mars st. — research (mini) | 7 |
| `terraforming-mars-solo-mini` | 테라포밍 마스 솔로 st. — 시계와의 경주 (미니) | Terraforming Mars solo st. — beat the clock (mini) | 3 |
| `tic-tac-toe` | 틱택토 | Tic-tac-toe | 5 |
| `twilight-imperium-mini` | 트와일라잇 임페리움 st. (미니) | Twilight Imperium st. (mini) | 3 |
| `war-of-the-ring-mini` | 반지전쟁 st. (미니) | War of the Ring st. (mini) | 9 |
| `well-gonu` | 우물고누 | Well Gonu | 2 |

### The thesis, in three proofs

1. **Same cells, different game, zero engine change.** `tic-tac-toe` ↔ `gomoku` share one cell set and differ only in data (board size, `lineOfN`'s `n`).
2. **Named rules are combinations, not code.** `checkmate-mini` reaches checkmate as `all(isThreatened, noLegalMoves)` — a primitive combination, not a `ChessManager` (B2). Team names in Avalon st. (`questFailTeams`, `questOutcomeTeams`) are likewise data, so no `"good"`/`"evil"` literal appears in engine code.
3. **One visibility model spans opposite games.** Every card game here hides *other* players' hands; `hanabi-mini` hides *your own* instead. Both are one `handVisibility` value through the same `view()` — and the inversion forces `playSequence` to address cards by hand position, since you cannot name a card you cannot see.

### Next cells

Tier 1–3 ability cells are covered (98 of 100 classified cells). Which cell to fill next
is **derived, not asserted**: [`docs/game-survey.json`](./docs/game-survey.json) decomposes
top-ranked published games into matrix cells, and `npm run coverage` reports which
unimplemented cell blocks the most of them. The first audit named `flow:round`
(6 of 8 surveyed ranked games); that cell is now implemented together with
end-of-game scoring (`roundLimit` trigger x `mostPointsWins` resolution), which
removed it from the blocker list and shrank every surveyed game's gap. `variablePlayerPowers` and
`objectivePoints` followed. At that point no cell blocked more than 3 games and
the ranking named no clear next step, so **cell expansion was deferred by
decision** and the system was left measuring rather than directing. Resume
conditions and the deferred/axis-L split are in the matrix doc §6.1; everything
below happened under them. Two deferred cells were resolved rather than built: `area` is not a distinct
topology, since a region-adjacency map is structurally a graph, so area maps are
expressed with `nodeGraph` (§6.2); and `setup:asymmetric` is not one ability but
three existing cells taking different values per player — piece owner/kind,
`moves[].players`, and `playerRoles` (§6.3). Removing those duplicates shrank
several surveyed games' gaps with no code at all, and left War of the Ring st. one
cell short. That cell — `randomness:actionDice` — is now implemented, making
**War of the Ring st. the first surveyed ranked game to become fully expressible**.

Two rulings in a row landing the same way meant the survey itself had a
systematic fault, so every remaining blocking cell was re-examined against the
same test (§6.4). Five more were rulings rather than gaps — a canal network is a
graph, an income track is production, an influence track is a per-player counter,
a fixed-slot tile is `place` with a `kind`, and cooperative victory is
`interaction:cooperative` with any existing trigger, as `hanabi-mini` already
demonstrates. Where a removed name was masking a real capability it was
registered in its place (`winPrimitive:adjacencyScoring`). None of this makes a
game playable: it stops counting non-elements as gaps and names the real ones —
the largest being card effects. The cause was importing marketing vocabulary
("network building", "tile placement", "co-op game") as element names.

That sweep left the deferral's premise — a four-way tie for top blocker, so the
data named nothing — down to a two-way one, and both have since been filled:
`economy:production` (output at every round boundary, hooked to the same wrap
that re-rolls action dice) and `move:cardDriven` (`cards[].effects`, dispatched
by `op`, so no card id appears in engine code). **No cell now blocks more than
two surveyed games, and Brass st. and Ark Nova st. are one cell each from
expressible.** The card cell claims a mechanism, not a vocabulary: two ops today,
and what grows is the op list, never the engine's knowledge of a game — effects
that touch new state belong to the cell that owns that state.

Brass st.'s remaining cell was `move:build`, and no `build` verb was written for it.
The sweep had already re-recorded that cell as a generic `moves[].cost` — the
exchange `buy` makes for a market card, lifted to any action — so building is
`place` with a price: a rule you cannot pay for is not offered, and paying
returns the money to supply. **Brass: Birmingham st., BGG's top-ranked game, is now
expressible** (3 of 9 surveyed). The same field also covers half of what
`workerPlace` and `deckBuild` still need — which is the payoff for naming cells
after the capability they lack rather than after the game that wanted them.

Ark Nova st.'s last cell was the one the sweep had registered in place of
`pieceKind:tile`: `adjacencyScoring`, where a tile is worth what it touches. It
pays per adjacent pair of your own pieces, making it the first objective that
**counts** rather than holds true — and, having no truth value, it is rejected
in `winConditions` by both the types and the schema rather than silently reading
false. **Ark Nova st. is expressible too: 4 of 9 surveyed games** (Brass st. #1, Ark Nova st.
#3, War of the Ring st. #8, Splendor st.).

Dune's two cells came next and neither needed a new verb, which the sweep had
already predicted by recording them as `moves[].cost` plus a remainder. Worker
placement is `place` — occupying already blocks the space — plus `nodeEffects`
for what a space pays and `recall` to bring the workers home each round; without
that recall a player simply runs out of workers, which the tests pin down. Deck
building is `buy` with `into: "discard"`, after which the reshuffle deck games
already had carries the bought card into your deck and back to your hand. **Dune:
Imperium is expressible: 5 of 9 surveyed games.** Writing cells as the capability
they lack rather than the game that wanted them turned out to double as an
estimate of what filling them costs.

Terraforming Mars st. needed turn phases and drafting, and again neither is a verb.
`phases[]` splits a round into steps that each list the moves existing while they
run — with the boundary defined so that a wrap ends a *phase* and only the last
phase ends the *round*, which is what keeps production, recall and the die
re-roll once-per-round. Drafting is `play` plus `passHands`, a one-seat hand
rotation at the round boundary: what makes a draft a draft is that the card you
leave is the card your opponent gets. **6 of 9 surveyed games are expressible**;
the three that remain (Pandemic st. Legacy, Gloomhaven st., Twilight Imperium st.) are four
cells each, and half of those are structural — campaign persistence, a board that
grows during play, turn order decided in play.

Pandemic st. took four: an action-point budget (a turn ends when the budget does —
the same family as action dice, gating by count instead of by face), cubes that
stack on a city with a `pileLimit` primitive reading the tallest pile, the
epidemic that shuffles a discard back on top of a deck, and campaign
persistence as `initialState` — the second session's definition differs from the
first by that one field, and opens two cubes and two research in. The epidemic is
worth noting: it had been filed as an axis-L candidate, and once an effect
vocabulary existed it turned out to be a single `op`. **7 of 9 surveyed games are
expressible.**

Gloomhaven st. added three: hex as axial coordinates — six neighbours, and `step`
vectors read in the same space, so a hex direction slides the way a rook does and
q3r0 to q1r2 is a straight line no square grid has; turn order decided in play,
where the `value` of the card you commit is your initiative for the round, making
a slow card a real cost; and modular boards, which is just `buildBoard(def,
state)` — the map is the definition plus what play has added, so before the door
is opened the next room is not unreachable, it does not exist. **8 of 9 surveyed
games are expressible.**

Twilight Imperium st. closed the list with two: a technology is withheld until its
prerequisite is *owned* — A starts holding more influence than the gravity drive
costs and it still is not in the legal-move list — and trade, where both ledgers
move at once in opposite directions. Trade states its reduction plainly: the
engine expresses that resources cross between players on terms both can cover,
and the definition declares which deals exist; inventing terms at the table stays
outside. **All 9 surveyed games are expressible — the audit's blocking list is
empty**, from 1 of 9 at the first audit.

With nothing left blocking, the same duplicate test was run over the cells no
game had asked for: a track is a path graph, `discard` is a `play` that scores
nothing, `spend` is `moves[].cost`, a setup draft is a phase that drafts, and
"no space" is a definition that omits `board`. Seven more names went away.
Three real cells were then filled from games that define them — Go for passing
(play ends when everyone declines in turn, not on a clock) and majority scoring,
a hidden-runner Scotland Yard st. for a dealt opening position and a piece the table
cannot see but the rules still resolve on, and a set-collection Sushi Go st. where a
card is worth nothing until it has two siblings.

**Every remaining cell now carries a reason** (matrix doc §6.8, superseding §6.6):
real-time play is excluded outright because a wall clock breaks determinism —
if it is ever needed, time must enter as a command, not as state; continuous space
is outside v1; fog of war waits for a real tabletop example (Stratego st.-likes hide
a piece's kind, not its position — a different capability); and auctions,
dice-as-pieces, semi-co-op and solo each carry an updated ruling or trigger.
See
[docs/coverage-audit-v1.0.md](./docs/coverage-audit-v1.0.md) for the findings, the
procedure, and its data-provenance limits. Also remaining: multi-objective cooperative victory and Hanabi st.'s hint action.

Those triggers have since been pulled. The survey now carries a second
population — **probe entries**, marked `probeFor`, which are not ranked games but
the specific real examples §6.8 named as each deferred cell's precondition:
Sagrada st. and Marco Polo for dice-as-pieces, Modern Art st. and Power Grid for
auctions, Dead of Winter st. for semi-co-op, Stratego st. as the evidence that what gets
called fog of war is really hidden *kind*. Registering them turns "someday" into
a measurement, and the measurement is sharp: **each probe blocks on exactly one
cell**, every other cell it needs being already supported — which is both a check
on the mapping's honesty and proof that the one cell is a real gap. The ranked
games all stay covered, and the suite keeps the two populations apart: only
probes may block, and a probe that blocks on more than its own cell fails.

The first of those cells is filled, and the probes proved their worth by going
quiet: `pieceKind:die` is one declaration — `diceSetup` rolls each named piece's
kind from the seeded PRNG at setup — and from there the engine does not know what
a die is, because the rolled kind rides the kind filter that promotion already
built. That is why Sagrada st.'s pattern rule needed no new mechanism: a window cell
demanding a six is `place` carrying `kind` and `withinNodes`. `sagrada-mini`
measures the tension the game is built on — A rolls no six, so the top row is
never *offered*, and when the open cells run out A loses holding a die. Sagrada st.
and Marco Polo both flipped to covered.

`move:bid` was the ruling, and the ruling was that **there is one cell.** Running
the four auction formats (open ascending, sealed simultaneous, once-around,
withdrawal) through the same duplicate test found their differences all living on
axes that already exist — sealed versus open is axis G, one lap versus bidding
until everyone drops is axis D. What all four share, and nothing else in the
engine has, is a payload the player *names*: every other command selects from a
set its rule fixes (a node, a card, a partner, a hand position) while a bid
carries a number. It stays enumerable — the legal bids are the ladder from the
standing bid up to the bidder's purse, exactly as `propose` enumerates teams — so
legal moves remain a list and B4 holds. The other half of an auction is that
losing costs nothing, which is precisely what separates it from `moves[].cost`.
`modern-art-mini` prices the winner's curse: C wins the cheap painting with its
whole purse, and when the valuable one comes up C's ladder is *empty* — the
engine offers a broke player no bid at all — so B takes it for two coins and the
game. Those last two blockers were rulings, not builds, and they went opposite ways.

**Fog of war was not a cell.** What Stratego st.-likes hide is not space — every
piece's position is public all game — but *which piece is which*. So `fog` was
removed and `information:hiddenKind` registered in its place and filled:
`kindVisibility: "own"` puts the deal into state and `view()` masks every kind
the viewer does not own, while rules keep resolving on the truth. `stratego-mini`
stands a scout beside a bomb, indistinguishable from across the table until one
of them runs three squares. Registering the game then sharpened the remaining
gap rather than closing it: real Stratego st. decides contact by comparing ranks,
which no capture here does, so `move:captureByRank` is now the one cell it
blocks on — a better-named gap than the one it was registered for.

**Semi-cooperative was not a cell either — it is a field.** Dead of Winter st.'s
interaction is plain cooperation; what makes it semi-co-op is that each player
also holds a private objective. That is `objectives[].player`, scored for one
player and nobody else. `dead-of-winter-mini` isolates the field rather than
merely using it: the shared defence pays each survivor by how tightly they
barricaded, each collects their own card, and A wins 8–5 — then the companion
test replays the identical board with the two `player` fields stripped, B claims
A's card as well, and the score becomes 8–10 the other way. **The field flips the
winner.** The first attempt at that fixture gave both players the same primitive
and proved nothing, which is how it became clear the field's job is not
"different results per player" but *different goals* per player.

`move:captureByRank` closed the loop the Stratego st. probe opened: the first capture
in the engine decided by COMPARING the two pieces rather than by who moved.
`capture: "byRank"` reads `def.ranks` of both effective kinds and removes the
lower — the attacker advances only by winning, dies in place by losing, and a
tie removes both, leaving the destination empty, which no other capture can do.
Legality never depends on ranks: charging a piece you cannot beat is legal, and
composed with `kindVisibility` it is the game — you attack not knowing what you
attack, and the scout that dies bought its owner exactly one fact. The honest
reduction is recorded: a scalar rank cannot express the cyclic exceptions (the
spy beating only the marshal, the miner alone defusing bombs), so no bomb
appears in the fixture.

**With that, the audit prints an empty blocker list for the first time since it
was introduced at 51/119 cells and 1 of 9 games: all fifteen surveyed games —
nine ranked, six probes — are expressible today.** What remains deferred is
deferred by decision, not by gap: continuous boards (outside v1) and real time
(excluded by determinism).

Solo was the last fill, and it proved §6.8's decomposition by containing no
engine change at all: the beat-the-challenge form's only missing piece was the
schema's own players-minimum of two, now one — triggered by the PreviewPlayer
product hook, which the studio's boardgame editor made real. Everything that
makes a solo game a game was already composition: the clock is `roundLimit`,
the challenge a `threshold`, with one player every turn IS a round (production
pays per move, exactly a solo Terraforming Mars st. generation), and losing to the
record is an ended state with winner null — there is no opponent to award the
game to. `terraforming-mars-solo-mini` wins on the buzzer: the move that ends
the final generation is the move that reaches the threshold, and the threshold
is evaluated first. The automa form stays out of the definition, a runtime bot
policy as §6.8 ruled. **The vocabulary's terminal state for v1: 98 of 100, and
the two still deferred are standing exclusions, not gaps.**
Special rules — castling, en passant, promotion, cannon, forced capture — were
held as a provisional axis L until enough real examples accumulated; they have.
**Axis L is dissolved** (§6.7): a "special" rule is a guard, an effect or a
legality policy on an ordinary move, so its 16 cells re-registered as 8 under
axis E — six of them collapsing into one `moveEffects` cell whose op vocabulary
grows the way card effects already do, and one (a slider's clear path) turning
out to be supported all along. The two measurements that settled it: Pandemic st.'s
epidemic was filed under L and became a single effect op, and the cannon is not
an exception at all but a slide parameter. Full chess and janggi are now an
ordinary cell-filling sequence, not a waiting room. The first of those cells is
already filled: `screenSlide` is one `StepParams` field, and the fixture's middle
is the cannon's whole inverted logic — a general standing in its line with
nothing between is safe, and one step behind a screen is fatal. The second,
`moveEffects`, is the gateway the dissolution compressed six cells into: a move
carries effects behind a `when` gate, and promotion demonstrates the loop —
reaching the far rank overrides the piece's kind in state, and every
kind-filtered rule follows the new kind, so the piece that could only creep
forward takes the king backward two moves later. Castling and en passant are now
op-and-guard vocabulary growth, not new machinery — and the first guard is in:
`unmovedOnly` closes a rule to a piece the first time it moves, demonstrated by
the pawn's double step in a race a side loses by exactly the tempo it declines.
En passant then composes straight out of those parts: `lastMoveThrough` offers
only the square the previous move flew over, `removePiece: lastMoved` takes a
piece that is not on the destination, and the window needs no timer because the
next move — anyone's — overwrites lastMove. The janggi palace closes the guard
trio: `withinNodes` confines one rule's destinations to a fixed node set while
the board stays whole, and the fixture's replay measures what the wall costs —
a lone chariot can never run down a general on an open board, but inside the
six-node palace its row-plus-column net eventually covers every square the
general is allowed to want. Castling then closes the guard family: the king
steps a skipping vector while a `movePiece` effect carries the rook — one
command, two pieces, both histories closed — and `throughSafety` is the
through-check rule, refusing a transit square inside the enemy's capturing
reach. The fixture's replay prices it: covering the transit costs the king
exactly one pawn tempo, and the compound move wins the rook race by exactly
that tempo back. Checkers proper closes the sequence with the two legality
policies: `mandatoryCapture` (when any capture is legal, only captures are —
the royal filter's shape, applied beside it) and `chainCapture` (a capture
the same piece can continue keeps the turn, pinned to that piece — pig's
unconditional turn keep made conditional on the board). The fixture stages
the two-for-one shot they jointly enable: the defender has quiet moves on
the board and no legal way to play them, and obeying the rules is what
loses both men. **With that, the re-registered axis-L roadmap is exhausted:
every rule of chess, janggi and checkers is now engine vocabulary, and
what remains of those games is data entry, not capability.**

That claim was then put on the board: `fixtures/chess` is FULL chess as pure
data — 8x8, all thirty-two pieces, double step, en passant, promotion, all
four castles, check, checkmate and stalemate, with no chess-specific code
anywhere. Its Golden Replay is a real game, Réti–Tartakower (Vienna 1910),
and the engine's legal-move counts measure the classic's forcing sequence:
exactly twenty moves in the opening position, exactly one legal reply after
the queen sacrifice 9.Qd8+ (the king must take), exactly two after the
double check. Queenside castling's b-file square — the one square on the
rook's path but not the king's — is a `requiresEmpty` guard config, the
last remainder the axis-L dissolution had anticipated. The one honest
reduction: promotion is auto-queen, since choosing the piece is a
command-shape question rather than a rule capability.

`fixtures/janggi` did the same for janggi — 9x10, all thirty-two pieces.
The palace's diagonal lines fall out of zoneRestricted applied twice: the
diagonal rules' `withinNodes` is the FIVE points the lines actually touch,
and every one-step diagonal inside that set is a real line. The horse's and
elephant's blocked legs became the one genuinely new cell, `legBlock`
(`params.through` — per-vector leg squares; janggi and xiangqi, two piece
kinds, so it passes the two-game bar), and the cannon's same-kind taboo
(it may neither jump nor take a cannon) is two guard configs. The initial
position measures as real janggi from data alone: the cannons and
elephants open with zero legal moves. The replay is a 25-ply constructed
mate whose punchline the royal filter proves: neither advisor may capture
the mating soldier, because the capturer would become the cannon's new
screen. With both full games on the board, the Phase 3a DoD's
chess-and-janggi condition is closed in data as well as in capability.

`fixtures/checkers` completes the trio — full English draughts — and its
Golden Replay raises the bar on what "verified" means: it is not a
hand-scripted line but **engine self-play**. A deterministic greedy policy
(forced captures first, then furthest advance, then a deterministic
scatter) played both sides until the game actually ended: 78 plies, 21
capture plies, two crownings, black wins by elimination. Mandatory capture
drives the middlegame, the turn is kept and pinned twice by chain
captures the policy found on its own, and the first crowned man moves
backward by nothing more than its new kind matching the king rules. That
an unattended loop over `legalMoves` and `applyCommand` produces a
complete legal game is the fixture's whole claim: the definition is the
game.

## Develop

```bash
npm install
npm run test        # vitest: schema validation + Golden Replay determinism + survey integrity
npm run typecheck   # tsc --noEmit
npm run coverage    # coverage report: cells implemented, and which gaps block popular games
npm run conformance # replay every fixture; report drift (--write regenerates the manifest)
npm run play -- <definition.json> --players noe:노에,jin:진 [--seed N] [--policy random|first] [--max-steps N] [--json]
```

## 세계 안 놀이 — 한 판을 돌려 사건으로 남기기

세계(society)에서 두 사람 이상이 놀이가 놓인 장소에 모이면, 그 판은 LLM 없이
참조 엔진으로 끝까지 돈다(first-world remodel §5.2). `tools/play.ts`가 그 한 판이다.
규칙은 하나도 여기서 정하지 않는다 — 수는 `playableMoves`가 내놓고, 상태는
`applyCommand`가 넘기고, 승패는 엔진이 다다른 상태가 말한다. 이 도구가 정하는
것은 내놓인 수 가운데 **무엇을 고르느냐(정책)** 와 **끝을 한 문장으로 어떻게
말하느냐** 뿐이다.

```bash
npm run -s play -- fixtures/pig/definition.json --players noe:노에,jin:진 --seed 3 --json
```

- 정의는 Loader 세 단계(스키마 → 참조 → 능력 게이트)를 그대로 거친다. 거절되면
  Loader의 줄을 stderr에 찍고 종료 코드 2.
- `--players`는 정의의 `players` 좌석에 **적은 순서대로** 앉는다(`noe:노에`의
  뒤쪽은 문장에 쓸 이름, 생략하면 id). 정의는 좌석 수가 고정이라 인원이 그와
  다르면 거절한다.
- `--seed`는 정책의 난수와, 정의가 `rngSeed`를 선언했다면 게임의 주사위·셔플도
  다시 굴린다. 생략하면 정의의 `rngSeed`(없으면 1). 같은 정의·인원·시드·정책 ⇒ 같은 판.
- `--policy random`(기본)은 시드로 고르고, `first`는 늘 첫 수를 고른다.
- `--max-steps`(기본 500)에 닿으면 `finished:false, ended_by:"max-steps"`. 차례인
  사람이 둘 수가 없는데 판이 끝나지도 않으면(정의가 `pass`도 `noLegalMoves`도
  선언하지 않았으면) `ended_by:"stuck"`.

출력(실제 실행 결과, `log_tail` 줄임):

```json
{
  "definition_id": "pig",
  "players": ["noe", "jin"],
  "seats": { "noe": "A", "jin": "B" },
  "seed": 3, "policy": "random", "steps": 5,
  "finished": true, "ended_by": "terminal",
  "winner": "noe", "winners": ["noe"],
  "scores": { "noe": 6, "jin": 5 },
  "summary": "노에와 진이 피그를 한 판 했고 노에가 이겼다",
  "log_tail": [{ "step": 5, "player": "noe", "seat": "A", "command": { "type": "hold" } }]
}
```

`winner`는 이긴 사람의 id다. 숨은 역할 게임에서 팀이 이기면 팀 이름(`"evil"`)이
오고 `winners`에 그 팀원이 담긴다. 협력 게임의 승리는 자리에 앉은 모두가 `winners`다.
비기거나, 혼자 하는 판에서 지거나, 끝을 못 보면 `null`.

### society에 기록하기 — `record_game`

society의 MCP 도구 `record_game(world, place, game_id, players, result_text, winner?, touches?, intensity?)`
에 위 JSON을 이렇게 옮긴다. 장소와 세계는 판을 연 쪽(society)이 알고 있다.

| `record_game` | CLI JSON |
|---|---|
| `game_id` | `definition_id` |
| `players` | `players` |
| `result_text` | `summary` |
| `winner` | `winners`가 한 명이면 그 id, 아니면 생략 |
| `touches` | 아래 권장값 |
| `intensity` | 끝까지 둔 판은 0.4–0.6, `finished:false`면 0.2 정도 |

```json
{
  "world": "main",
  "place": "편의점",
  "game_id": "pig",
  "players": ["noe", "jin"],
  "result_text": "노에와 진이 피그를 한 판 했고 노에가 이겼다",
  "winner": "noe",
  "touches": { "쾌락": 0.3, "소속": 0.3 },
  "intensity": 0.5
}
```

`touches` 권장: 함께 한 판을 했다는 사실 자체가 모두에게 `{"쾌락":0.3,"소속":0.3}`이고,
이긴 사람에게는 `인정`을 더 얹는다(예: `{"쾌락":0.3,"소속":0.3,"인정":0.4}`). 진 쪽의
`인정`은 낮추지 말고 0 근처로 둔다 — 진 판을 어떻게 받아들이는지는 인물 쪽이
평가할 몫이다(§5.2). society 도구가 사람마다 다른 `touches`를 받지 않는다면, 판
전체 사건은 공통값으로 남기고 이긴 사람의 `인정`은 같은 판의 개인 사건(`act`)으로
따로 남긴다.

## Versioning

Consumers depend on a version coordinate (`contract vX.Y.Z`), never on source or git submodules (repo-operations-final §3.4). Each repo declares its supported range (e.g. `>=1.0 <2.0`).

**v1.1.0** adds, all additively — any v1.0.0 definition is still valid: `diceSetup`,
`auction` + the `bid` rule, `ranks` + `capture: "byRank"`, `kindVisibility`,
`objectives[].player`, `place` honouring `kind`/`withinNodes`, referential-integrity
validation, and a single-player minimum. The coordinate is what consumers pin, so
changing the contract's contents without moving it is the one failure this scheme
cannot survive: a vendored copy stamped with a version that no longer describes it
lints definitions the contract itself accepts.
