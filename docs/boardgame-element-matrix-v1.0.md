# 보드게임 요소 분류 · 조립 매트릭스 (v1.0)

> **문서 지위:** `liv_ay_contract`(Game Definition의 소유 저장소)의 설계 근간. 스키마·엔진·프리미티브 라이브러리가 무엇을 표현해야 하는지를 규정한다.
> **상위 문맥:** [boardgame-runtime-final-v1.1](../../liv_ay_studio/docs/boardgame-runtime-final-v1.1.md)(3-Tier·프리미티브 원칙·결정론)와 [unity-runtime-impl-final-v1.1](../../liv_ay_studio/docs/unity-runtime-impl-final-v1.1.md)(실행·표현)을 요소 축으로 재정리한다. 충돌 시 프리미티브 원칙(B2)·결정론(B4)·스키마 권위(B7)가 우선.
> **핵심 전환:** 우물고누·체스는 *예시*일 뿐이다. 이 시스템은 **특정 게임의 룰을 구현하는 라이브러리가 아니라, 모든 보드게임을 직교 요소(element)로 분해하고 다시 조립하는 샌드박스**다. 따라서 본 문서의 산출물은 "체스 엔진"이 아니라 **요소의 카테고리 분류와 옵션 매트릭스**다.

---

## 0. 왜 매트릭스인가 — 참조 자료

"모든 보드게임을 데이터로"라는 목표는 **게임을 요소로 분해할 수 있다**는 전제에 선다. 이 전제는 학술·업계에 축적된 자료가 뒷받침한다. 본 매트릭스는 아래를 종합·재구성한 것이다:

| 자료 | 기여 | 본 매트릭스에의 반영 |
|------|------|----------------------|
| **Ludii / Digital Ludeme Project** (Browne et al.) — 게임을 재사용 단위 **ludeme**(게임 정보의 최소 단위)로 기술하는 범용 게임 시스템 | "게임 = 요소의 조합"의 실증. 요소를 데이터로 두고 엔진이 해석 | 축(axis)·옵션(option) = ludeme에 대응. §1 축 정의의 뼈대 |
| **General Game Playing (GGP) / GDL** (Stanford) — 임의 게임을 논리로 기술 | 게임 규칙을 선언적 조건/효과로 환원 | §F 해결(Resolution) = Trigger→Condition→Action + 프리미티브 조합(B2) |
| **G. Engelstein & I. Shalev, _Building Blocks of Tabletop Game Design_ (2019/2022)** — ~200 메커니즘의 계열 분류 | 액션·경제·정보·득점 메커니즘의 표준 분류 | §E 액션·§I 경제·§J 득점 옵션 셀의 출처 |
| **BoardGameGeek Mechanisms** (~180+) | 산업 통용 메커니즘 어휘 | 옵션 명명·태그(Game DNA) 정합 |
| **MDA Framework** (Hunicke·LeBlanc·Zubek) | Mechanics→Dynamics→Aesthetics 계층 | 본 시스템은 **Mechanics 층만** 데이터화(Dynamics/Aesthetics는 창발) — 범위 경계 근거 |
| **Elias·Garfield·Gutschera, _Characteristics of Games_ (2012)** | 플레이어 수·정보·운(luck) 축의 형식화 | §G 정보·§H 무작위·§K 플레이어 축 |

> 결론: 요소 분해는 임의 발명이 아니라 **기존 게임학의 합의된 축**을 플랫폼 스키마로 옮기는 작업이다. 새 축·옵션 추가의 심사 기준도 여기서 나온다(§4 거버넌스).

---

## 1. 요소 축(Axis) — 게임의 "주기율표"

한 게임은 **아래 축에서 각각 옵션을 고르고, 그 위에 프리미티브 규칙 그래프를 얹은 벡터**다. 축은 서로 독립적으로 조합된다(체스의 보드축을 Track으로 바꿔도 나머지는 유지). 각 축은 런타임 엔진 모듈 하나에 대응한다(관심사 분리).

| # | 축 (Element Category) | 질문 | 대응 엔진 모듈 | 스키마 슬롯 | v1(3a) |
|---|----------------------|------|----------------|-------------|:------:|
| **A** | **Space / Board** (공간) | 말이 놓이는 위상은? | Board Engine | `board` | ✅ 부분 |
| **B** | **Components / Pieces** (구성물) | 무엇을 움직이나? 속성은? | Piece Engine | `pieces` | ✅ 부분 |
| **C** | **Setup** (초기 배치) | 시작 상태는 어떻게 만들어지나? | Loader | `pieces[].node`·`initialHandSize` | ✅ 고정배치·**딜(초기 손패)** |
| **D** | **Turn / Flow** (진행) | 누가 언제 행동하나? | Turn Engine | `turn.mode`·`rounds` | ✅ sequential(+연장)·simultaneous·**고정 라운드** |
| **E** | **Actions / Moves** (행동) | 어떤 동사를 쓸 수 있나? | Action Engine | `moves` | ✅ 15종(…·propose·approve·**playSequence**) |
| **F** | **Resolution / Rules** (해결) | 행동의 효과·합법성·연쇄는? | Rule Engine | `moves[].rule`·`winConditions[].of`·`royal` | ✅ 조합기(all)·check·isThreatened |
| **G** | **Information** (정보) | 무엇이 누구에게 보이나? | State + `view()` | `playerDecks`·`playerRoles`·`handVisibility` | ✅ 완전정보·비공개 손패·비공개 역할·**역전 손패** |
| **H** | **Randomness** (무작위) | 운은 어디서 개입하나? | Seeded RNG | `rngSeed`·상태 `rng` | ✅ 없음·시드 주사위·시드 셔플 |
| **I** | **Economy / Resources** (경제) | 축적·소모·전환되는 자원은? | Resource Engine | `resourceTypes`·`supply`·`cards`·`market` | ✅ 자원·카드시장·엔진빌딩 |
| **J** | **Scoring / Victory** (종료) | 언제 누가 이기나? | Rule Engine(트리거 × 해결) | `winConditions` | ✅ 14 프리미티브 × 4 해결(…·**roundLimit** × **mostPointsWins**) |
| **K** | **Players / Interaction** (플레이어) | 몇 명이 어떻게 얽히나? | Session | `players`·`roleTeams`·`moves[].players` | ✅ 경쟁·팀/배신·협력·**비대칭 능력** |
| ~~L~~ | ~~Exceptions / Special Rules~~ | **축 아님 — 해체 판정(§6.7).** 특수 규칙 = 기존 축 위의 가드·효과·정책이며, 16셀 전부 축 E/F에 재등재됨 | — | — | 판정 완료 |

> **직교성 주의:** 완벽한 직교는 이상이다. 실제로 E(액션)와 F(해결), I(경제)와 J(득점)는 결합이 잦다. 축은 *설계·에디터·커버리지 관리의 단위*이지 물리적 독립성 주장이 아니다.

---

## 2. 축별 옵션 매트릭스

**커버리지 범례:** ✅ v1(3a 실행 가능) · 🔶 3b · 🟣 3c · ⏸ later(범위 외, 프리미티브 추가 시). 각 셀은 "구현 여부"가 아니라 **엔진이 데이터로 해석 가능한가**를 뜻한다.

### A. Space / Board — 공간 위상
| 옵션 | 설명 | 레퍼런스 | 커버리지 |
|------|------|----------|:------:|
| `nodeGraph` | 점 + 인접 간선(임의 그래프) | 고누, 나인멘스모리스 | ✅ |
| `squareGrid` | N×M 격자(직교/대각 인접 + 좌표) | 틱택토, 오목, 체스, 장기 | ✅ |
| `track` | 선형/원형 경로(루프) | 주사위 경주류 | 🔶 |
| `hex` | **축(axial) 좌표계** — 이웃 6개, `step` 벡터가 같은 좌표계에서 읽혀 육각 방향으로 슬라이딩한다 | 글룸헤이븐 | ✅ |
| ~~`area/region`~~ | **별개 옵션 아님 — `nodeGraph`로 표현**(§6.2 판정). 영역 지도는 구조적으로 그래프다 | 팬데믹·반지전쟁 | ✅ (`nodeGraph`) |
| `free/continuous` | 연속 좌표(자·거리 측정) | 미니어처 | ⏸ |
| `none` | 공간 없음(순수 카드/자원 게임) | 도미니언 | 🔶 |

> `squareGrid`는 인접만 보면 `nodeGraph`로 접을 수 있으나 **좌표**를 별도로 노출한다 — `lineOfN`(정렬 승리) 같은 기하 프리미티브가 인접 그래프만으로는 불가능하기 때문이다. 그래서 v1 엔진은 두 위상을 동일 인터페이스(인접+좌표)로 구현하되 별개 타입으로 둔다. `track`은 아직 `nodeGraph`로 전개 가능.

### B. Components / Pieces — 구성물
| 옵션 | 설명 | 커버리지 |
|------|------|:------:|
| 속성 = **key-value `Stats` + `Tags`** | HP/공격 등 고정필드 금지. 게임마다 다른 속성을 데이터로 | ✅(모델), 🔶(Stats 소비) |
| 종류: Pawn/Token/Meeple/Unit | 보드 위 말 | ✅ |
| **이동 = 기물 종류(kind)별 규칙** | 종류마다 다른 이동(여우≠사냥개, 폰≠룩). step 규칙을 kind에 키잉 | ✅ |
| 종류: Card + 존(zone) | 덱→손→버림더미 이동, 카드 타입(중복 허용) | ✅ |
| ~~종류: Tile~~ | **별개 종류 아님 — 고정 슬롯 타일은 `place` + `kind`**(§6.4 판정). 위상을 바꾸는 타일만 `setup:modular`의 문제 | ✅ (`place`+`kind`) |
| 종류: Die/Marker/**Cube** | 큐브는 **한 칸에 쌓인다** — `moves[].stack`이 점유 검사를 면제하고, `pileLimit` 프리미티브가 가장 높은 더미를 본다(팬데믹 아웃브레이크) | ✅(cube), 🔶(die/marker) |
| 소유: owned / neutral / shared | 소유자 축(플레이어별·중립·공용) | ✅(owned), 🔶(neutral/shared) |

### C. Setup — 초기 배치
| 옵션 | 커버리지 |
|------|:------:|
| 고정 배치(정적 시작 좌표) | ✅ |
| 딜(초기 손패 분배 — `initialHandSize`) | ✅ |
| 모듈러/가변 보드 | **플레이 중 보드가 자란다**(`modules` + `{op:"addModule"}`) — `buildBoard(def, state)`가 정의 + 플레이가 추가한 것을 합쳐 만든다 | ✅ |
| **캠페인(세션 간 상태 영속)** — `initialState`가 이전 세션이 남긴 상태를 이번 셋업 위에 덮는다. 캠페인은 새 메커니즘이 아니라 **정의의 연쇄** | ✅ |
| 드래프트 셋업 | 🟣 |
| ~~비대칭 팩션(플레이어별 상이 시작)~~ — **별개 옵션 아님, 기존 셀 조합으로 표현**(§6.3 판정) | ✅ |

### D. Turn / Flow — 진행 구조
| 옵션 | 설명 | 커버리지 |
|------|------|:------:|
| `sequential` | 순차 1인 1턴 | ✅ |
| turn continuation(연장) | 특정 행동 후 같은 플레이어 유지(프레스-럭 roll) | ✅ |
| `round` | 고정 길이 라운드 — 턴 순서가 한 바퀴 돌면 라운드 완료(`def.rounds`) | ✅ |
| `phase` | 라운드가 페이즈 순서대로 돌고, 각 페이즈가 **그때 존재하는 move**를 나열한다(`phases[]`). 마지막 페이즈가 감길 때 라운드 완료 | ✅ |
| `actionPoint` | 한 턴이 곧 **예산**(`actionPoints`) — 다 쓸 때까지 턴이 넘어가지 않는다. `actionDice`(면으로 게이팅)와 같은 계열의 무형 버전 | ✅ |
| `priority/pass` | **전원이 연달아 패스할 때까지** 진행 — 턴 수 제한이 아니라 합의로 끝난다(`allPassed`) | ✅ |
| `simultaneous` | 동시 행동 선택 후 공개(전원 행동 시 라운드 해결) | ✅ (마피아 투표) |
| `variableOrder` | **턴 순서를 플레이가 정한다**(`turn.orderBy:"initiative"`) — 이번 라운드에 낸 카드의 `value`가 곧 순서 | ✅ |
| `realTime/timer` | 실시간 | ⏸ |

> **의미론 소유권(U2):** `phase`·`allowedActions`의 의미는 **본 저장소가 정의**하고 TS·Unity 엔진은 해석만 한다.

### E. Actions / Moves — 행동 동사(메커니즘)
| 옵션 | 설명 | 계열(Engelstein) | 커버리지 |
|------|------|------------------|:------:|
| `slide-adjacent-empty` | 인접 빈 칸으로 이동 | Movement | ✅ |
| `place` | 빈 칸에 예비 말 배치 | Placement | ✅ |
| `step` | 소유자 상대 방향 벡터 이동(+치환 포획) | Movement/Capture | ✅ |
| capture(치환) | 적 칸으로 이동해 제거(체스·장기형) | Capture | ✅(step `capture:replace`) |
| `step` 슬라이딩(range>1) | 방향으로 미끄러져 이동, 첫 장애물서 정지(룩·비숍·차·포) | Movement | ✅ |
| `jump-capture`(점프) | 인접 적을 뛰어넘어 제거(체커형) | Capture | ✅ |
| **`screenSlide`(포)** | 사잇 기물을 **정확히 N개** 넘어야 착지하는 슬라이드(`StepParams.screens`). 스크린 없는 일직선 적은 안전하고, 스크린 뒤는 치명적 | Movement/Capture | ✅ |
| **`moveEffects`(이동 효과)** | 기물 이동이 **조건부 효과**를 싣는다(`moves[].effects` + `when`). 프로모션 = `transformKind` when `farRank`; 변신은 `state.kinds`가 인쇄된 kind를 덮어써 **모든 kind 필터 규칙이 새 kind를 따른다** | Special Rules | ✅ |
| **`unmovedOnly`(첫 수 전용)** | **움직인 적 없는 기물에만 열리는 규칙**(`moves[].unmovedOnly`). moved 원장은 능력에 딸린 상태. 폰 더블스텝; 캐슬링의 절반 | Special Rules | ✅ |
| **`lastMoveGuard`(직전 수 가드)** | **직전 수가 날아 넘은 칸만** 목적지로 여는 규칙(`moves[].lastMoveThrough`). 다음 수가 lastMove를 덮어써 **창이 저절로 닫힌다**. 앙파상 = 이 가드 + `removePiece: lastMoved` 효과 | Special Rules | ✅ |
| `gain` | 공급처에서 자원 토큰 획득 | Economy | ✅ |
| `buy` | 시장 카드 구매(비용−보너스 지불) | Economy | ✅ |
| `roll` / `hold` | 시드 주사위 굴림(프레스-럭) / 뱅킹 | Dice/Press-luck | ✅ |
| `trackMove` | 굴린 값만큼 **트랙을 따라** 말을 전진 | Roll-and-move | ✅ |
| `hitReturn` | 도착 칸의 상대 말을 **출발 자리로** 돌려보낸다 | Ludo/Backgammon | ✅ |
| `draw` / `play` | 덱→손 뽑기(빈 덱은 버림더미 리셔플) / 손패→버림더미 효과 | Hand Mgmt | ✅ |
| **card-driven(카드 효과)** | 카드가 자기 효과를 **데이터로** 싣고(`cards[].effects`), 엔진은 `op`로만 분기한다(`gain`·`score`). 카드 id는 엔진에 등장하지 않는다(B2) | Card-driven | ✅ |
| `vote` | 동시 투표(공개), 전원 투표 시 최다 득표 제거(동률은 결정론 타이브레이크) | Social | ✅ |
| `questVote` | 동시 투표(비밀), 실패 1표라도 있으면 라운드 실패·팀 점수 누적 | Social | ✅ |
| `propose` | 현 리더가 팀 부분집합(C(n,k)) 선택 | Social | ✅ |
| `approve` | 전원 공개 과반 투표로 제안 팀 승인/거부 | Social | ✅ |
| **action cost(행동 비용)** | `moves[].cost` — 지불할 수 없는 규칙은 **합법수로 아예 나타나지 않고**, 지불한 자원은 공급처로 돌아간다. `buy`가 시장 카드에 하던 교환을 **임의 행동으로 일반화**(배치·이동·카드 플레이) | Economy | ✅ |
| **worker placement(일꾼 배치)** | `place`가 곧 일꾼 배치다 — 놓는 순간 그 칸이 남에게 막히고, `nodeEffects`가 **칸이 주는 보상**을, `recall`이 **라운드 경계의 일괄 회수**를 맡는다. 새 동사 없음 | Worker Placement | ✅ |
| **deck building(덱 빌딩)** | `moves[].into:"discard"` — 구매한 카드가 **구매자의 버림더미**로 가서 기존 재셔플을 타고 손패로 돌아온다. `buy` + 목적지 | Deck Building | ✅ |
| `spend/convert` | 자원 소모·전환 | Economy | 🔶 |
| **`draft/pick`** | 손패에서 내는 것 + `passHands`(라운드 경계에서 손패가 한 자리씩 이동). **드래프트는 동사가 아니다** | Drafting | ✅ |
| `bid/auction` | 경매 | Auction | 🟣 |
| **`trade`** | 정의가 선언한 교환을 상대와 체결 — **양쪽 원장이 동시에 반대로 움직인다**. 협상(조건을 그 자리에서 발명하는 것)은 엔진 밖이고, 플레이어가 정하는 것은 **누구와 할지·할지 말지** | Negotiation | ✅ |
| **`pass`** | 행동하지 않는 선택. **연속 패스만 세며**(`passStreak`), 실제 수를 두면 0으로 돌아간다. 전원이 연달아 패스하면 `allPassed`가 성립한다(바둑의 종료) | — | ✅ |

### F. Resolution / Rules — 해결 구조 (시스템의 심장)
| 요소 | 규칙 | 커버리지 |
|------|------|:------:|
| 구조 = **Trigger → Condition → Action** | 이벤트 구동 규칙 | 🔶 |
| **프리미티브 조합**(AND `all`, NOT `not`) | 명명된 게임 규칙 금지(B2). 체크메이트 = `all(isThreatened, noLegalMoves)`, 스테일메이트 = `all(not isThreatened, noLegalMoves)→무` | ✅ |
| **왕 안전(check)** | `royal` 선언 시 자기 왕이 잡히는 수 금지 → 합법수 필터. `isThreatened` = 적 의사수가 왕을 잡는가 | ✅ |
| 프리미티브 라이브러리 | `NoLegalMoves`·`LineOfN`·`Elimination`·`RaceToGoal`·`IsThreatened`·`Threshold`·`TeamElimination`·`TeamParity`·`TeamThreshold`·`RejectionLimit`·`SequenceComplete`·`StrikeLimit`·`RoundLimit`(✅ 13종) → `PieceCanReach`·`ResourceCount`(🔶) | 점진 |
| 규칙 실행 순서 | 선언 순서 + `priority` 필드로 결정론 보장(B4) | 🔶 |
| 참조 무결성 | 존재하지 않는 id 참조 등 Loader 검증(B7) | 🔶 |

> 매트릭스에 *분류*만 되고 아직 엔진 미탑재인 셀이 남아 있다 — 셀이 채워지는 순서가 곧 로드맵이다(§6).

### G. Information — 정보 가시성
| 옵션 | 레퍼런스 | 커버리지 |
|------|----------|:------:|
| perfect(완전 정보) | 체스·고누 | ✅ |
| hidden hand(비공개 손패) | 카드게임 | ✅ (`view()`가 상대 손패·덱 순서 은닉) |
| **역전 은닉 손패(자기 손패만 못 봄)** | 하나비 | ✅ (`handVisibility:"others"` — 합법수는 카드 id 아닌 **위치**로만 표현) |
| face-down state(비공개 보드) | 정보 은닉 | 🟣 |
| simultaneous reveal(비밀 투표) | 동시 공개(라운드 중 개별 표는 `view()`로 은닉, 해결 시 집계만 반영) | ✅ (아발론 미니) |
| hidden roles/traitor | 아발론·마피아 | ✅ (`view()`가 본인 외 역할 은닉, `def.playerRoles`) |
| fog/partial | 부분 관측 | ⏸ |

### H. Randomness — 무작위 (전부 시드 RNG, B4)
| 옵션 | 커버리지 |
|------|:------:|
| none | ✅ |
| seeded dice | ✅ |
| seeded shuffle | ✅ (덱 셋업 셔플, 동일 PRNG 재사용) |
| action dice(행동 주사위 풀 — 굴린 면이 *가능한 행동*을 정함) | ✅ (`actionDice` + `moves[].requiresDie`) |
| seeded draw | 🔶 |
| **deck insert(에피데믹)** | `{op:"deckInsert"}` — 버림더미를 시드 셔플해 덱 **위에** 얹는다. 이미 겪은 것이 곧 다시 온다 | ✅ |
| random setup | ⏸ |

> **부동소수점 금지·시드 RNG 경유**는 v1부터 불변 제약(사후 도입 불가, B4).

### I. Economy / Resources — 경제
| 옵션 | 레퍼런스 | 커버리지 |
|------|----------|:------:|
| none | 추상 전략 | ✅ |
| resource tracks | 자원 토큰 축적(gain) | ✅ |
| currency / market | 카드 시장 구매(buy, 덱 리필) | ✅ |
| engine-building | 구매 카드의 영구 보너스가 이후 비용 할인 | ✅ |
| conversion chains | 생산 사슬 | 🟣 |
| market/stock | 시장 변동 | ⏸ |
| production(자동 산출) | 행동 없이 **라운드 경계에서 상태로부터 파생되는 산출**(`production: [{resource, from}]` — 보유한 `from`만큼 매 라운드 `resource` 획득). 수입 트랙(income)도 산출물만 다른 같은 계열(§6.4) | ✅ |
| ~~influence track~~ | **별개 셀 아님 — 플레이어별 명명 카운터 = `resource tracks`**(§6.4 판정) | ✅ |

### J. Scoring / Victory — 종료 조건 (승리 = 프리미티브 조합)
| 옵션 | 프리미티브 예 | 커버리지 |
|------|---------------|:------:|
| no-legal-moves(교착) | `NoLegalMoves(subject)` → 패 또는 무 | ✅ |
| line-of-N(정렬) | `LineOfN(subject, n)` → 승 (틱택토 n=3, 오목 n=5) | ✅ |
| elimination/last-standing | `Elimination(subject)` → 상대 말 전멸 시 승 | ✅ |
| race-to-goal | `RaceToGoal(subject)` → 상대 진영 끝단 도달 시 승 (브레이크스루) | ✅ |
| objective/set-collection | `HasSet(p, ...)` | 🟣 |
| territory/majority | `majority(p)` — 보드 위 자기 기물이 **엄격히 더 많을 때** 성립. 동수면 아무도 받지 않는다 | ✅ |
| checkmate(장군+외통) | `all(isThreatened(king), noLegalMoves)` → 패 (체스·장기) | ✅ |
| stalemate(교착 무승부) | `all(not isThreatened, noLegalMoves)` → 무 | ✅ |
| threshold(점수/자원) | `Threshold(subject, n)` → 점수 n 도달 시 승 (스플렌더) | ✅ |
| team-elimination(팀 전멸) | `TeamElimination(team)` → 상대 팀 전원 제거 시 승 (마피아 선인 승) | ✅ |
| team-parity(팀 균형) | `TeamParity(team)` → 생존 인원이 다른 팀 이상 시 승 (마피아 늑대 승) | ✅ |
| **종료 트리거 × 최종 집계** | `roundLimit(n)` 등 트리거로 게임을 멈추고 **그 뒤에** 점수를 비교(`outcome:"mostPointsWins"`, 동점은 승자 없음). 현대 유로게임의 지배적 종료 방식 | ✅ |
| **목표 점수(end-game objectives)** | 종료 시 `objectives[]`의 각 조건을 평가해 충족한 **모든** 플레이어에게 점수 지급 후 비교. 조건은 기존 프리미티브 재사용 | ✅ |
| sequence-complete(협력 목표 달성) | `SequenceComplete()` → 전원 승 (하나비 스택 완성) | ✅ |
| strike-limit(협력 패배) | `StrikeLimit(n)` → 전원 패(`outcome:"draw"` = 승자 없음) | ✅ |
| ~~cooperative(다중 목표)~~ | **별개 프리미티브 아님 — `interaction:cooperative` + 기존 트리거 + `outcome:"draw"`로 표현**(§6.4 판정). 복수 목표 동시 달성은 `all(...)` 조합 | ✅ |
| **adjacency scoring(인접 채점)** | `adjacentPairs(player)` — 자기 기물끼리 인접한 **쌍의 수만큼** 점수를 지급한다. **holds가 아니라 counts인 첫 목표 프리미티브**(다른 전부는 참일 때 1회 지급) | ✅ |

**둘 수가 없을 때 — 엔진은 정하지 않는다.** 차례인 플레이어에게 합법 수가 없는데 판이 끝나지 않은 상태에서, 엔진은 그 차례를 넘기지도, 그 플레이어를 지게 하지도, 판을 무승부로 끝내지도 않는다. 셋 다 실제 게임마다 다른 **규칙**이고(체스는 스테일메이트 무승부, 체커는 패배, 바둑·리버시는 패스), 규칙은 정의가 선언한다: 차례를 넘기려면 E축 `pass`를, 판을 끝내려면 이 축의 `noLegalMoves`(단독 → 패 또는 무, `all(not isThreatened, noLegalMoves)` → 스테일메이트)를 둔다. 둘 다 선언하지 않은 정의는 그 자리에서 **진행할 수 없다** — 정의의 빈틈이지 엔진이 메울 일이 아니다.

그래서 `playableMoves`("지금 누가 무엇을 낼 수 있나")는 차례인 플레이어의 수가 있으면 그것, 없으면 **차례와 무관하게 낼 수 있는 수만** — 행위자를 스스로 명명하는 수(`voter`: `vote`·`questVote`·`approve`·`propose`, 동시 라운드에서 아직 표를 내지 않은 사람들) — 돌려준다. 그 밖의 명령은 모두 차례인 플레이어가 두는 것이라, 다른 좌석의 `step`·`gain`을 내놓으면 `applyCommand`가 `NOT_YOUR_PIECE`로 거절한다. 따라서 **진행 중인데 빈 목록**이 가능하며, 그것이 위의 "진행할 수 없다"이다(`tools/play.ts`의 `ended_by:"stuck"`). 불변식: `playableMoves`가 내놓는 수는 그 상태에서 `applyCommand`가 하나도 거절하지 않는다.

### K. Players / Interaction — 플레이어
| 옵션 | 커버리지 |
|------|:------:|
| count(min/max/exact) | ✅(2인), 🔶(3인 이상 — 마피아 미니 3인), 🔶(임의 N) |
| competitive | ✅ |
| cooperative | ✅ (하나비 — 전원이 한 팀, 승패를 공유) |
| **variable player powers(비대칭 능력)** | ✅ (스코틀랜드 야드 — `moves[].players`로 규칙을 특정 플레이어에 한정) |
| semi-coop | 🟣 |
| solo | 🟣 |
| one-vs-many(팀/배신) | ✅ (마피아 — 1 늑대 vs 2 마을주민, 은닉 배신자) |
| hotseat / AI(휴리스틱) / network | ✅(hotseat), 🟣(AI), ⏸(network) |

### L. Exceptions / Special Rules — 특수 규칙 (조합으로 분해)

> **지위: 판정 완료 — 축이 아니다 (총괄 승인 2026-08, §6.7).** 유보 기간에 쌓인 실례(에피데믹이 효과 `op` 하나로 흡수, 포가 이동 파라미터로 판명)가 결론을 줬다: "특수 규칙"은 기존 축 위의 **가드·효과·정책**이며, 별도 축으로 세우면 대상의 축(A~K)이 아니라 규칙의 *느낌*으로 분할하게 된다. 16셀은 축 E에 8셀로 재등재됐고(§6.7의 매핑표), 아래 5분해는 **축 F의 설계 어휘**로 존치한다 — 생각의 틀로는 유효했고, 분해표는 여전히 각 특수 규칙이 어느 셀의 조합인지 보여준다.

**핵심 명제: "특수 규칙"은 특수하지 않다.** 캐슬링·앙파상·프로모션·킹 승격·포(cannon)·강제 포획·연속 점프는 통짜 규칙이 아니라 **소수의 범용 하위 메커니즘의 조합**이다. 이들을 게임별 규칙으로 엔진에 넣으면 곧 위장된 `ChessManager`(B2 위반)다. 그래서 이 축은 *옵션 목록*이 아니라 **하위 차원(sub-dimension)의 매트릭스**로 잡는다. 이는 boardgame-runtime-final §3.1의 **Trigger→Condition→Action** 규칙 엔진을 예외 케이스에 적용한 것 + **기물 상태(State/History)** 를 명시화한 것 — 즉 **축 L = 축 F의 완전 실현**이지 새 마법이 아니다.

**하위 차원:**
1. **State/History (상태·이력)** — 규칙이 읽는 지속 상태: 기물별 플래그(`hasMoved`), 직전 수(마지막 2칸 전진), 턴 카운트. 결정론(B4) 위해 반드시 상태로 명시.
2. **Guard (수 조건)** — 한 수의 사전조건: `history`(hasMoved) · `path-clear`(경로 비어있음) · `screen-count`(사잇 기물 수 = 포) · `zone`(궁·강) · `through-safety`(경유 칸 안전 = 캐슬링).
3. **Trigger (계기)** — 이벤트: `reach-zone`(끝열 도달) · `on-capture` · `on-move-complete` · `on-turn-end`.
4. **Effect (효과)** — 발동 결과: `transform-kind`(프로모션·킹 승격) · `compound-move`(2기물 동시 = 캐슬링) · `extra-capture`(앙파상: 지나친 폰 제거) · `continue-turn`(연속 점프) · `set-flag`.
5. **Constraint (행동 제약)** — 수 선택 필터: `mandatory-capture`(강제 포획) · `must-continue`(연속 점프 강제).

**분해표 (실례 → 하위 메커니즘):** 특수 규칙마다 어느 하위 셀을 켜는지의 벡터로 남김없이 표현된다.

| 특수 규칙 | 게임 | State | Guard | Trigger | Effect | Constraint |
|-----------|------|-------|-------|---------|--------|-----------|
| 프로모션 | 체스 | — | reach-far-rank | on-move-complete | transform-kind(폰→퀸) | — |
| 킹 승격 | 체커 | — | reach-far-rank | on-move-complete | transform-kind(맨→킹) | — |
| 캐슬링 | 체스 | king/rook `hasMoved` | history·path-clear·through-safety | (수) | compound-move(K+R) | — |
| 앙파상 | 체스 | last-double-step | history(직전 상대 2칸 전진 인접) | (수) | extra-capture(지나친 폰) | — |
| 포(cannon) | 장기·샹치 | — | screen-count==1 | (수) | (screen 너머 이동/포획) | — |
| 강제 포획 | 체커 | — | capture-available | (필터) | — | mandatory-capture |
| 연속 점프 | 체커 | — | another-jump-exists | on-capture | continue-turn(같은 기물) | must-continue |
| 궁/강 | 장기·샹치 | zone map | in-zone | (guard) | zone-restricted move | — |

> **관찰:** 열의 재사용 패턴이 곧 §8 심사(2게임 이상 범용) 통과 여부다. `transform-kind`=프로모션+킹승격(2+), `history-guard`=캐슬링+앙파상(2+), `screen-count`는 포 계열(장기·샹치) — 모두 **범용 프리미티브로 성립**. 게임 전용은 없다.

**로드맵은 재등재된 셀 기준(§6.7):** ~~① `screenSlide`~~(**완료** — `janggi-cannon-mini`) → ~~② `moveEffects`~~(**완료** — `chess-promotion-mini`) → ~~③ `unmovedOnly`·`lastMoveGuard`~~(**완료** — `chess-double-step-mini`·`chess-en-passant-mini`) → ~~④ `zoneRestricted`~~(**완료** — `janggi-palace-mini`) → ~~⑤ `throughSafety`+`movePiece` op~~(**완료** — `chess-castling-mini`) → ~~⑥ `mandatoryCapture`·`chainCapture`~~(**완료** — `checkers-forced-mini`). **로드맵 소진(2026-08-01): 재등재 8셀 전부 채워짐.** **원칙 유지: "캐슬링을 구현한다"가 아니라 "가드·효과 셀을 채우면 캐슬링은 데이터로 성립".**

---

## 3. 조립 모델 — 게임 = 축 벡터 + 규칙 그래프

```
Game = ⟨ A:board, B:pieces, C:setup, D:flow, E:actionSet,
         F:ruleGraph(primitives), G:visibility, H:rng,
         I:economy, J:victory, K:players ⟩
```

엔진은 게임을 모른다. 각 축의 옵션을 **해석**하고, F(규칙 그래프)를 프리미티브 조합으로 **평가**할 뿐이다. 같은 축 집합에 값만 바꾸면 다른 게임이 된다.

**매트릭스 위의 좌표 예시** (구현이 아니라 *분류* — 각 게임이 어느 셀을 고르는지):

| 게임 | A | D | E(주요) | G | H | I | J |
|------|---|---|---------|---|---|---|---|
| **우물고누** (v1 ✅) | nodeGraph | sequential | slide | perfect | none | none | no-legal-moves |
| **틱택토** (v1 ✅) | squareGrid | sequential | place | perfect | none | none | line-of-N(3) |
| **오목** (v1 ✅) | squareGrid | sequential | place | perfect | none | none | line-of-N(5) |
| **브레이크스루** (v1 ✅) | squareGrid | sequential | step·capture(치환) | perfect | none | none | raceToGoal / elimination |
| **여우와 사냥개** (v1 ✅) | squareGrid | sequential | step(기물별) | perfect | none | none | raceToGoal / noLegalMoves |
| **체커(미니)** (v1 ✅) | squareGrid | sequential | step·jump-capture | perfect | none | none | elimination / noLegalMoves |
| **미니 체크메이트** (v1 ✅) | squareGrid | sequential | step(슬라이딩·기물별)·capture | perfect | none | none | **checkmate = all(isThreatened, noLegalMoves)** |
| 체스(정식) | squareGrid | sequential | +캐슬링·앙파상·프로모션 | perfect | none | none | checkmate |
| **스플렌더(미니)** (v1 ✅) | none | sequential | gain·buy | perfect | none | resource·market·engine-building | threshold(n pts) |
| **피그** (v1 ✅) | none | 연장 | roll·hold | perfect | seeded dice | 점수 뱅킹 | threshold(n pts) |
| **덱 게임(미니)** (v1 ✅) | none | sequential | draw·play | **hidden hand** | seeded shuffle(리셔플) | 덱/손/버림 | threshold(n pts) |
| **마피아(미니)** (v1 ✅) | none | **simultaneous** | vote | **hidden roles**(공개 투표) | none | none(팀) | **team-elimination / team-parity** |
| **아발론(미니)** (v1 ✅) | none | **simultaneous**(다회 라운드) | **questVote** | hidden roles**(비밀 투표)** | none | 팀별 누적 점수 | **team-threshold**(비대칭 n) |
| **아발론(리더 제안 미니)** (v1 ✅) | none | simultaneous(다회+**리더 순환**) | **propose·approve**·questVote | hidden roles(비밀 투표+공개 승인) | none | 팀별 누적 점수+**거부 스트릭** | team-threshold / **rejection-limit** |
| **하나비(미니)** (v1 ✅) | none | sequential | **playSequence**(위치 지정) | **역전 손패**(자기 것만 못 봄) | none | 공유 스택+스트라이크 | **sequence-complete / strike-limit**(전원 공동 승패) |
| **스시고(미니)** (v1 ✅) | none | **고정 3라운드** | play | hidden hand | none | 카드 점수 누적 | **roundLimit → mostPointsWins**(종료 후 집계) |
| **스코틀랜드 야드(미니)** (v1 ✅) | squareGrid | 고정 3라운드 | **step(플레이어별 상이)** | perfect | none | none | elimination(탐정) / roundLimit(X) |
| **아줄(미니)** (v1 ✅) | squareGrid | 고정 4라운드 | place | perfect | none | none | **objectives(종료 시 lineOfN → +5) → mostPointsWins** |
| 아발론 | none | round·vote | vote | hidden roles | none | none | objective(팀) |

> **틱택토 ↔ 오목이 이 표의 핵심 증명이다:** 둘의 차이는 `A.width/height`와 `J.line-of-N`의 `n`이라는 **데이터 두 값**뿐 — 엔진은 한 줄도 다르지 않다(`fixtures/tic-tac-toe`·`fixtures/gomoku`, 실제 픽스처로 검증됨). 게임의 차이는 **축의 선택 벡터**로 남김없이 표현되고, 엔진 로드맵은 "체스를 만든다"가 아니라 **이 표의 셀(capture·threshold …)을 프리미티브로 채운다**로 재정의된다. 셀이 채워지면 그 셀을 쓰는 모든 게임이 *데이터로 저절로* 가능해진다.

---

## 4. 거버넌스 — 셀을 채우는 규칙

새 게임 요구가 오면 **게임을 구현하지 않는다.** 대신:

1. 그 게임이 요구하는 **축·옵션(매트릭스 셀)** 을 식별한다.
2. 셀이 이미 ✅면 → **JSON만으로** 게임 성립(런타임 무수정, 목표 달성).
3. 셀이 비었으면 → **범용 프리미티브/옵션**을 추가한다(런타임 작업임을 숨기지 않음, B2-4).
4. 추가 심사 기준(§8 리스크): **"2개 이상 게임에서 쓰이는 범용 요소인가?"** 특정 게임 전용이면 반려. 분기별 중복·통폐합 리뷰.
5. 절차: 매트릭스 셀 정의 → JSON Schema 반영 → **TS 참조 엔진 구현** → Golden Replay 픽스처 → Unity C# 구현(U3). 순서 불변.

이로써 프리미티브 팽창은 **게임 수가 아니라 축·옵션 수**에 비례해 수렴한다 — 샌드박스가 성립하는 이유.

### 4.1 어느 셀부터 채울 것인가 — 커버리지 감사로 판정

위 규칙은 "게임이 아니라 셀을 채운다"까지는 정하지만 *순서*를 정해주지 않는다. 그 순서는 **실제 인기 게임을 조사해 데이터로 도출**한다:

- [`game-survey.json`](./game-survey.json) — 대표 순위(BGG 등) 상위 게임을 `axis:option` 집합으로 분해한 조사 데이터.
- `npm run coverage` — 조사×어휘를 조인해 **"어느 미구현 셀이 인기 게임을 가장 많이 막는가"** 를 산출. 셀의 우선순위 = 차단 게임 수.
- `test/survey.test.ts` — 조사와 어휘의 드리프트 차단 + **교정 대조군**(이미 구현된 Splendor는 반드시 `COVERED`)으로 분해 기준의 일관성 검증.

절차·주기·현재 감사 결과는 **[커버리지 감사 문서](./coverage-audit-v1.0.md)** 참조. 조사 중 어휘에 없는 메커니즘이 나오면 **`deferred`로 등재**하는 것이 정상 경로다 — "분류됐으나 미구현"이 갭의 표현이기 때문.

---

## 5. 산출물과 스키마의 관계 (정직한 경계)

- **매트릭스(본 문서 + `schema/element-vocabulary.json`)** = 전체 요소 공간. 축·옵션·커버리지를 **데이터로** 버전 관리한다.
- **실행 스키마(`schema/game-definition.schema.json`) + 엔진** = 매트릭스의 **✅ 부분집합만** 실행. 셀이 채워질수록 스키마가 자란다.
- **Loader 커버리지 게이트(`engine/capabilities.ts`)** = Definition이 선언한 축 값이 **`supported`(✅) 집합 안인지** 검사하고, `deferred` 셀을 쓰면 사람이 읽을 오류를 반환(B7·§3.2). → 매트릭스가 *소비되는* 실제 코드.

> **의도적 미확장:** 아직 실행 못 하는 축 슬롯(`resources`·`visibility`·`rng` …)을 스키마에 빈 채로 넣지 않는다(추측 배제, 단순성 우선). 매트릭스는 *어휘*로 존재하고, 스키마는 *실행 가능한 것*만 담는다. 셀이 프리미티브로 채워지는 증분마다 스키마에 슬롯이 추가된다.

---

## 6. 채워진 셀 · 다음 증분 (매트릭스 기준 로드맵)

**채워진 셀(✅, 실행 검증됨):** `A.nodeGraph`·`A.squareGrid` / `B.기물 종류별 이동` / `E.slide-adjacent-empty`·`E.place`·`E.step`(+치환 포획, +사거리>1 슬라이딩)·`E.jump-capture`(점프 포획) / `F.조합기 all`·`F.왕 안전(check)`·`isThreatened` / `J.noLegalMoves`·`J.lineOfN`·`J.elimination`·`J.raceToGoal`·`J.checkmate`·`J.stalemate`. 근거 게임(픽스처 7종): 우물고누·틱택토·오목·브레이크스루·여우와 사냥개·**체커(미니)**·**미니 체크메이트(K+R 대 K)**.

**Tier 1 능력 셀은 사실상 소진.** 다음은 두 갈래다:
- **축 L(특수 규칙) 하위 메커니즘** — 정식 체스/장기·체커 정제는 §2.L의 로드맵대로 `transform-kind`→`history/flags`→`compound-move`→`screen/zone`→`mandatory/continue` 순으로 채운다. **게임이 아니라 하위 메커니즘을 구현**하고 특수 규칙은 데이터로 조립.
- **Tier 2 능력 셀 소진**: 자원·시장·엔진빌딩(스플렌더) / 시드 주사위·프레스-럭(피그) / 시드 셔플(스플렌더 셔플판) / 덱·손·버림 존·draw·play·비공개 손패(덱 게임). 잔여 정제 = `D.round/phase`(턴 페이즈)·카드 효과.
- **Tier 3 능력 셀 소진**:
  - `G.은닉역할`(`view()`가 본인 외 역할 은닉) + `D.simultaneous`(동시 투표, 전원 행동 시 라운드 해결·결정론 타이브레이크) + `J.teamElimination`/`teamParity`(팀 승리) + `K.oneVsMany`(1 늑대 vs 다수) = **마피아(미니)**. 근거: 실제 은닉 역할 소셜 추리 게임을 최소 "낮 투표"(공개 처형 투표) 메커니즘으로 축소(밤 페이즈·늑대 킬 액션은 후속).
  - `E.questVote`(비밀 성공/실패 투표) + `G.비밀 투표`(`view()`가 라운드 중 개별 표를 은닉 — 마피아의 공개 투표와 대비) + `D.simultaneous`(다회 라운드 누적, `state.round`) + `J.teamThreshold`(팀별 누적 점수 임계, 비대칭 n) = **아발론(미니)**. 근거: 실제 아발론의 퀘스트 투표 핵심(선 다수 성공 필요·악 소수 실패로 충분)을 리더 제안 단계 없이(전원 퀘스트 참가) 축소. `questFailTeams`/`questOutcomeTeams`로 팀명을 데이터화해 엔진에 게임별 문자열("evil"/"good") 하드코딩 없음(B2).
  - `E.propose`(리더가 팀 부분집합 선택, C(n,k) 조합 전부 열거) + `E.approve`(전원 공개 과반 승인/거부 투표) + `D.리더 순환`(매 라운드 다음 리더로) + `J.rejectionLimit`(연속 거부 한도 도달 시 악 자동 승리) = **아발론(리더 제안 미니)**. 근거: 실제 아발론의 리더-제안→승인→퀘스트 흐름을 팀 크기 2·거부 한도 3의 3인 게임으로 축소. **미니어스코트(M)가 팀에 선택되지 않으면 그 라운드 퀘스트 투표에 아예 참여 못 함**(전원 참가하는 아발론-미니는 표현 불가한 능력).
  - 마피아·아발론·아발론(리더)이 **같은 vote/simultaneous 인프라 위에서 공개 vs 비밀 투표, 단발 vs 다회 누적, 전원 참가 vs 부분집합 제안**이라는 서로 다른 셀 조합을 이룸을 실증.
  - `K.cooperative`(전원 한 팀, 승패 공유) + `G.역전 은닉 손패`(`handVisibility:"others"` — 자기 손패만 못 봄) + `C.deal`(`initialHandSize`) + `J.sequenceComplete`/`strikeLimit` = **하나비(미니)**. 근거: 실제 협력 카드게임을 "공유 스택 1..3 쌓기"로 축소(힌트 액션·공유 덱은 후속 셀). **가시성 모델의 일반성 실증** — 지금까지 모든 카드게임이 *타인* 손패를 가렸다면 하나비는 정확히 그 반대이고, 같은 `view()` 한 함수가 `handVisibility` 한 값으로 둘 다 표현한다. 필연적 귀결로 `playSequence`의 합법수는 **카드 id가 아닌 손패 위치**로만 표현된다 — 볼 수 없는 카드를 지목할 수 없기 때문. 협력 패배는 기존 `outcome:"draw"`(승자 없음)를 재사용해 새 결과 타입 없이 표현.
  - `D.round`(고정 길이 라운드 — 턴 순서 wrap 시 라운드 완료) + `J.roundLimit`(종료 트리거) + **`outcome:"mostPointsWins"`**(최종 집계 해결) = **스시고(미니)**. 근거: 실제 카드게임을 "고정 라운드 → 종료 → 총점 비교" 골격으로 축소(드래프팅·세트 컬렉션 점수는 제외). **커버리지 감사(§4.1)가 1순위로 지목한 셀** — 조사 대상 랭킹 게임 8개 중 6개를 막고 있었다.
    - **설계 요점:** *트리거*(어떤 프리미티브가 게임을 끝내는가)와 *해결*(끝난 뒤 누가 이기는가)을 **직교 분해**했다. `outcome`을 승리 프리미티브에서 분리했으므로 임의의 종료 트리거를 임의의 해결 방식과 조합할 수 있다. 동점은 임의로 승자를 정하지 않고 `winner: null`.
    - **효과(측정됨):** `npm run coverage` 기준 구현 셀 51→55, 조사 대상 전 게임의 갭이 감소(Brass 8→6, Ark Nova 6→4, Terraforming Mars 11→8). `flow:round`·`mostAtEnd`가 차단 목록에서 제거됨.
  - `K.variablePlayerPowers`(플레이어별 상이 능력) = **스코틀랜드 야드(미니)**. `moves[].players` 필터 하나로 규칙을 특정 플레이어에 한정 — **기존 `kind`(기물 종류) 필터를 행위자 층위로 올린 것**이라 새 개념이 아니다. 근거: 실제 비대칭 추격 게임에서 Mr. X는 탐정이 갖지 못한 이동 수단을 쓴다(축소: 실제 교통망·은닉 이동·5인 탐정은 제외). 두 진영이 *목표*나 *기물*이 아니라 **쓸 수 있는 동사 자체가 다르다**는 것이 이 셀의 핵심. 감사 기준 5게임 차단 셀이었다.
  - `J.objectivePoints`(종료 시 목표 점수) = **아줄(미니)**. `objectives[]`의 조건은 **기존 프리미티브 라이브러리를 그대로 재사용**한다 — 종료 집계는 승리 판정과 *같은 질문*을 던지되, 게임을 끝내는 대신 점수를 지불할 뿐이다. 근거: 실제 아줄이 종료 시 완성 줄·열·색 세트에 보너스를 준다(축소: 개인 보드 대신 공유 격자, 팩토리 드래프트·바닥줄 페널티 제외). 충족한 **모든** 플레이어가 받으며, 플레이 중에는 점수판이 움직이지 않는다.
  - `H.actionDice`(행동 주사위) = **반지전쟁(미니)**. 라운드마다 시드 PRNG로 주사위 풀을 굴리고, **규칙은 자기 면이 풀에 있을 때만 합법수로 나타나며 실행하면 그 주사위를 소모한다**(`actionDice` + `moves[].requiresDie`). 근거: 실제 반지전쟁 2판이 매 라운드 행동 주사위를 굴려 *그 라운드에 무엇을 할 수 있는지*를 정한다(축소: 중간계 지도·군대와 전투·타락 트랙·이벤트 카드, 실제 5~6개 주사위와 다면 구성 제외). **무작위가 결과가 아니라 선택지를 흔든다** — 지금까지의 `seededDice`(피그의 굴림 결과)와 직교하는 성격이며, 승패 판정도 자원 소모도 아닌 **합법수 열거 자체를 무작위가 게이팅**하는 첫 셀이다.
    - **효과(측정됨):** 구현 셀 57→58, **반지전쟁이 `COVERED`** — 조사 대상 BGG 랭킹 게임 중 최초로 전부 표현 가능해졌다(대조군 Splendor 포함 2/9).
  - `I.production`(자동 산출) = **테라포밍 마스(미니)**. `production: [{resource, from}]` — 라운드 경계마다 각 플레이어가 보유한 `from`만큼 `resource`를 얻는다. **행동 없이 상태에서 산출이 나오는 첫 셀**이다(지금까지 모든 자원 획득은 플레이어의 행동이었다). 근거: 실제 테라포밍 마스가 매 세대 생산 트랙만큼 자원을 지급한다(축소: 화성 지도·타일·카드 효과·지구력 지표·자원 종류 다수 제외 — 한 종류의 자원과 그 생산 트랙만 남겼다). 픽스처가 실증하는 것은 셀의 존재가 아니라 **셀이 만드는 긴장**이다: A는 첫 3턴을 전부 생산에 투자하고 식물을 한 번도 직접 가져가지 않는데, 같은 턴 수를 쓴 B보다 식물을 두 배 보유한다.
    - **설계 요점:** 산출은 **공급처에서 빼오지 않고 생성**된다(픽스처의 `supply.plant`가 시작값 12를 넘어 증가하는 것이 그 증거). 생산 트랙이 "자원을 한 번 가져가기"보다 가치 있는 이유가 바로 이것이며, 실제 게임의 일반 공급도 사실상 무한하다. 라운드 경계 훅은 행동 주사위 재굴림과 **같은 지점**을 쓴다 — `flow:round`가 열어둔 자리에 두 번째 소비자가 붙은 것으로, 새 개념이 아니다.
  - `E.cardDriven`(카드 효과) = **아크 노바(미니)**. `cards[].effects`에 `{op, ...}` 목록을 싣고 엔진은 `op`로만 분기한다(`gain`·`score`). 하나의 `play` 규칙으로 세 카드가 서로 다른 일을 한다 — 수입 증가·자금 획득·자금+점수. 근거: 실제 아크 노바에서 카드가 곧 행동이다(축소: 동물원 지도·인클로저 배치·보호 프로젝트·어필/보호 트랙 경주·슬라이딩 액션 카드 열 제외). 픽스처는 양측이 **같은 카드를 같은 순서로** 내도록 짜서, 보여주는 것이 승패가 아니라 **각 카드가 하는 일**임을 분명히 한다.
    - **셀이 주장하는 것과 주장하지 않는 것:** 이 셀은 **"효과가 데이터이고 엔진은 `op`로 분기한다"는 메커니즘**을 주장한다. `op` 어휘는 현재 2종이며 필요에 따라 늘어난다 — 늘어나는 것은 **어휘**지 엔진의 게임 지식이 아니다. 새 상태를 건드리는 효과(기물 배치·보드 변형)는 그 상태를 가진 별개 셀의 문제다.
    - **직교 조합의 실증:** `sponsor`는 수입을 올리고, `production`(§I)이 라운드 경계에서 그것을 지급한다. **카드와 생산 규칙은 서로를 전혀 참조하지 않는다** — 두 셀이 데이터 위에서만 만난다.
  - `E.build` = **브래스: 버밍엄(미니)**, 그러나 **`build`라는 동사를 만들지 않았다.** §6.4가 예고한 대로 범용 **`moves[].cost`** 하나로 채웠다 — 지불할 수 없는 규칙은 합법수 열거에서 빠지고, 지불한 자원은 공급처로 돌아간다. 건설 = `place` + 가격. 근거: 실제 브래스에서 산업 건설은 비용을 치르는 배치이고, 연결된 산업이 종료 시 점수가 된다(축소: 운하·철도 시대의 미들랜즈 지도, 건설 위치를 지정하는 카드 손패, 석탄·철 시장, 수입과 대출 이자, 타일 레벨 제외). 픽스처는 **양측이 같은 횟수로 대출하고 같은 수를 건설**하게 하고 위치만 다르게 해서, 승부를 가르는 것이 비용이 아니라 배치임을 분리해 보여준다.
    - **일반화가 곧 절약이다:** `buy`에만 있던 "비용 지불" 개념을 행동 층위로 올린 것이라 새 동사·새 상태가 없다. 같은 필드가 `move:workerPlace`(비용 있는 배치)·`move:deckBuild`(비용 있는 구매)의 잔여분에도 그대로 쓰인다 — 셀 하나를 채우며 다음 두 셀의 절반을 미리 채웠다.
    - **효과(측정됨):** 구현 셀 60→61, **브래스가 `COVERED`** — BGG 1위 게임이 표현 가능해졌다(조사 대상 3/9).
  - `J.adjacencyScoring`(인접 채점) = **아크 노바 — 부지(미니)**. 목표가 **조건의 참/거짓이 아니라 개수**를 센다 — 자기 기물끼리 인접한 쌍마다 점수를 지급한다. 근거: 실제 아크 노바의 부지에서 인클로저의 가치는 **무엇에 붙어 있는가**로 정해진다(축소: 실제 지형과 건설 비용·인클로저 크기·키오스크·동물 카드 제외 — 카드 쪽은 `ark-nova-mini`가 담당한다). §2.7 재심사가 `pieceKind:tile`을 지우며 **그 자리에 등재한 바로 그 능력**이며, 이제 실제로 구현됐다.
    - **설계 요점:** 목표 집계가 **불리언 전용이 아니게 되었다.** `scoreObjectives`는 `adjacencyScoring`이면 개수×점수를, 그 외에는 기존대로 참일 때 1회를 지급한다. 반대로 이 프리미티브는 진리값이 없으므로 **`winConditions`에는 쓸 수 없고**, 타입(`WinPrimitive | "adjacencyScoring"`)과 스키마가 그 구분을 강제한다 — 조용히 항상 거짓이 되는 함정을 남기지 않기 위해서다.
    - **효과(측정됨):** 구현 셀 61→62, **아크 노바가 `COVERED`**(BGG 3위). 조사 대상 **4/9 표현 가능** — 브래스·아크 노바·반지전쟁·스플렌더.
  - `E.workerPlace`·`E.deckBuild` = **듄: 임페리움(미니)** 2종. 두 셀 모두 **새 동사를 만들지 않고** 기존 동사에 조각을 얹어 채웠다 — §6.4가 "이름이 아니라 결여된 능력으로 다시 적어" 둔 대로다.
    - **일꾼 배치** = `place` + `nodeEffects`(칸이 주는 보상) + `recall`(라운드 경계 회수). 점유가 곧 차단이라는 것은 `place`가 이미 하던 일이고, 실제로 필요한 결여분은 두 조각뿐이었다. 픽스처는 A가 선턴으로 매 라운드 의회를 차지하고 B가 매번 차선책으로 밀리는 장면 — 장르의 긴장 그 자체 — 을 8수로 보여준다. **회수가 없으면 게임이 멈춘다**는 것도 테스트로 못 박았다(일꾼이 돌아오지 않으면 놓을 것이 없다).
    - **덱 빌딩** = `buy` + `into:"discard"`. 산 카드가 버림더미로 들어가고, **덱 게임이 이미 갖고 있던 재셔플**이 그것을 덱→손으로 옮긴다. 픽스처는 산 하베스터가 4수 뒤 손에 돌아와 스타터의 두 배를 지불하며 게임을 끝내는 순환을 그대로 따라간다.
    - **효과(측정됨):** 구현 셀 62→64, **듄이 `COVERED`**. 조사 대상 **5/9**.
  - `D.phase`·`E.draft` = **테라포밍 마스(미니)** 2종(연구·드래프트). 여기서도 새 동사는 없다.
    - **페이즈** = 라운드를 페이즈 열로 나누고, 각 페이즈가 **그때 존재하는 move 목록**을 갖는다. 연구 단계에서는 구매만, 행동 단계에서는 플레이만 존재한다 — 게임별 검사가 아니라 열거 자체가 달라진다. 중요한 경계 규칙: **한 번 감기면 페이즈가 넘어가고, 페이즈가 다 돌아야 라운드가 끝난다** — 그래야 생산·회수·주사위 재굴림이 페이즈마다가 아니라 라운드마다 일어난다(테스트로 고정).
    - **드래프트** = `play`(손패에서 냄) + `passHands`(라운드 경계에서 손패가 한 자리 이동). **내가 안 가져간 카드가 상대의 선택지가 된다**는 것이 드래프트의 전부이며, 그것은 회전 한 줄이다. 손패 키 순서는 턴 순서로 고정해 스냅샷 결정성을 지켰다(B4).
    - **효과(측정됨):** 구현 셀 64→66, **테라포밍 마스가 `COVERED`**. 조사 대상 **6/9**.
  - `D.actionPoint`·`B.resourceCube`(+`J.pileLimit`)·`H.deckWithInsert`·`C.campaign` = **팬데믹(미니)** 2종. 한 증분에 네 셀이지만 각각은 작다.
    - **행동점** = 턴이 예산이다. 다 쓸 때까지 턴이 넘어가지 않는다 — `actionDice`가 "면으로 게이팅"이라면 이쪽은 "횟수로 게이팅"인 같은 계열이다.
    - **쌓이는 큐브** = `moves[].stack`(점유 검사 면제) + `pileLimit`(가장 높은 더미). §6.4에서 "`pieceKind:resourceCube`의 진짜 능력은 기물 종류가 아니라 **노드별 수량 누적**"이라고 적어둔 대로 구현했다.
    - **에피데믹** = `{op:"deckInsert"}` 이펙트 하나. 축 L 후보로 분류돼 있었으나(§6.1), 효과 DSL이 생긴 뒤에는 **`op` 하나**로 끝나는 일이었다 — 축 L이 필요한 것과 효과 어휘로 충분한 것의 경계를 보여주는 사례.
    - **캠페인** = `initialState`. 이전 세션이 남긴 상태를 이번 셋업 위에 덮는다. 두 픽스처의 차이는 그 필드 하나뿐이며, 2화는 **c1에 큐브 2개와 연구 2점을 안고 시작한다** — 위험도 성과도 함께 이월된다.
    - **효과(측정됨):** 구현 셀 66→71(신설 `pileLimit` 포함 114셀), **팬데믹 레거시가 `COVERED`**. 조사 대상 **7/9**.
  - `A.hex`·`D.variableOrder`·`C.modular` = **글룸헤이븐(미니)** 2종.
    - **육각**은 축 좌표 (q, r)로 구현했다. 이웃 6개뿐 아니라 **`step` 벡터가 같은 좌표계에서 읽힌다** — `[-1,1]`을 사거리 2로 밀면 q3r0 → q1r2로 육각 직선을 그린다. 격자에는 없는 선이며, §6.4가 "인접만 쓰면 `nodeGraph`로 충분하고 `hex`는 좌표 기하 때문에만 별개"라고 적어둔 그 구분을 픽스처가 실제로 실증한다.
    - **가변 순서**는 라운드마다 낸 카드의 `value`(이니셔티브)로 좌석 순서를 다시 정한다. 카드 페이즈가 끝나는 순간 적용되므로 **느린 카드를 고르는 것이 곧 나중에 움직이는 대가**가 된다. 비대칭 두 영웅(3딜/후공 vs 1딜/선공)이 그 교환을 그대로 보여준다.
    - **모듈러**는 `buildBoard(def, state)`로 바꾼 것이 전부다 — 보드는 이제 **정의 + 플레이가 추가한 것**이다. 문을 열기 전에는 r2a가 갈 수 없는 곳이 아니라 **존재하지 않는 곳**이다.
    - **효과(측정됨):** 구현 셀 71→74, **글룸헤이븐이 `COVERED`**. 조사 대상 **8/9**.
  - `I.techTree`·`E.trade` = **트와일라잇 임페리움(미니)**. 조사 대상의 **마지막 두 셀**이다.
    - **기술 트리** = `cards[].requires`. 보유 카드(덱·손·연구더미 전부)에 선행 기술이 없으면 **살 돈이 있어도 합법수에 나타나지 않는다.** 픽스처의 A는 영향력 5를 들고 시작하는데 중력 드라이브는 목록에 없다 — 못 사는 게 아니라 **없다**.
    - **교역** = 양쪽 원장이 동시에 반대로 움직인다. **정직한 축소를 명시한다**: 엔진이 표현하는 것은 "양측이 감당 가능한 교환으로 자원이 오간다"이고, 조건을 그 자리에서 발명하는 **협상 자체는 엔진 밖**이다. 플레이어가 정하는 것은 *누구와 할지, 할지 말지*이며 성립 가능한 거래는 정의가 선언한다.
    - **효과(측정됨):** 구현 셀 74→76, **TI4가 `COVERED`** — **조사 대상 9/9 전부 표현 가능.**
  - `E.pass`·`D.priorityPass`·`J.majority` = **바둑(미니)**. 조사 대상이 요구하지 않는 롱테일이지만, **패스는 "안 두는 선택"이라는 별개 능력**이고 바둑은 그것을 정의하는 게임이다. 연속 패스만 세고(`passStreak`) 실제 수를 두면 0으로 돌아가며, 전원이 연달아 패스하면 `allPassed`가 종료를 부른다 — **턴 수 제한이 아니라 합의로 끝나는 첫 게임**이다. 종료 시 `majority`가 돌을 더 많이 놓은 쪽에 점수를 준다(동수면 아무도 못 받는다). 축소: 따냄·활로·패·집 계산 전부 제외했고 **종료의 형태**만 남겼다.
  - `E.screenSlide`(포) = **장기 — 포(미니)**. 축 L 해체(§6.7) 후 첫 채움이며, 판정을 실증한다 — "특수 규칙"이라던 것이 `StepParams.screens` **파라미터 하나**였다. 포는 사잇 기물을 정확히 1개 넘어야만 이동·포획한다: **거리가 아니라 스크린이 위협을 만든다.** 픽스처의 가운데 장면이 그 역전이다 — 장군이 포의 일직선상(스크린 없음)에 서면 안전하고, 스크린 뒤로 한 칸 다가오는 순간 잡힌다. 샹치의 포(이동은 일반 슬라이드·포획만 스크린)는 두 규칙의 조합으로 성립함을 노트에 기록. 축소: 실제 장기판·군대·궁성, 그리고 포가 포를 넘거나 잡지 못하는 실제 제약 제외.
  - `E.moveEffects`(이동 효과) = **체스 — 프로모션(미니)**. §6.7이 6셀을 압축해 넣은 관문 셀이다. 폰의 전진 규칙이 `when: {farRank}` 게이트가 달린 `transformKind` 효과를 싣고, 끝행에 닿는 순간 `state.kinds`가 인쇄된 kind를 덮어쓴다. **핵심은 효과가 규칙 필터링으로 되먹임되는 것** — 같은 기물 id가 한 수 전에는 한 칸 전진밖에 못 했는데, 다음 수에는 후진·측면·대각으로 미끄러지며 킹을 잡는다. 기물이 추가·제거되지 않았고 상태의 kind 덮어쓰기 하나가 모든 kind 필터 규칙을 방향 전환시켰다. royal 판정도 유효 kind를 읽으므로 "폰이 승격해 장군을 부르는" 고전 조합이 성립할 준비가 됐다. 축소: 전체 군대·언더프로모션(효과의 kind가 고정)·폰 더블스텝·대각 포획·체크 규칙.
    - **다음 op·when은 게임과 함께**: 캐슬링(`movePiece` op + `unmovedOnly`·`throughSafety` 가드), 앙파상(`removePiece` op + `lastMoveGuard`)이 §2.9 범위 판정대로 **어휘 성장**으로 들어온다.
  - `E.unmovedOnly`(첫 수 전용) = **체스 — 폰 더블스텝(미니)**. 2칸 전진을 `unmovedOnly: true` 규칙으로 분리하고, 엔진은 moved 원장을 유지한다 — 기물이 처음 움직이는 순간 그 규칙은 그 기물에게 영원히 닫힌다. 픽스처는 반대편 끝행으로의 경주다: 더블스텝이면 3수, 없으면 4수 거리라 **첫 수에서 더블스텝을 포기하면 정확히 그 템포 차로 진다**(대안 라인이 테스트로 실증). 캐슬링의 절반이 이 플래그이고, 나머지 절반(`movePiece` op·`throughSafety`)이 남았다. 축소: 군대·포획·앙파상(더블스텝의 반대편 시점 — `lastMoveGuard`와 함께 온다)·프로모션.
  - `E.lastMoveGuard`(직전 수 가드) = **체스 — 앙파상(미니)**. 직전 두 증분의 조합 실증이다: 흑의 돌진은 `unmovedOnly` 더블스텝이고, 백의 응수는 **빈 칸으로의 대각 이동**인데 그 칸이 직전 수가 날아 넘은 칸일 때만 목록에 나타나며(`lastMoveThrough`), `removePiece: lastMoved` 효과가 **목적지에 없는 기물**을 제거한다. 창은 별도 타이머 없이 닫힌다 — 누구의 다음 수든 lastMove를 덮어쓰기 때문이다. 판돈도 실재한다: 흑의 더블스텝은 끝행 한 칸 앞까지의 돌진이라, 백은 지금 지나가며 잡거나 다음 수에 경주를 진다(대안 라인이 테스트로 실증). 축소: 군대·일반 대각 포획·프로모션·직전 수 주체의 피아 판정(2인 교대라 항상 적).
- **잔여(감사 기준):** 5게임 차단 셀이 모두 소진되어 **최대 차단 수가 3으로 하락** — 롱테일 구간 진입. `economy:production`·`move:cardDriven`·`move:build`(=`moves[].cost`)·`winPrimitive:adjacencyScoring`까지 채운 뒤 **조사 대상 4/9가 표현 가능**하다(브래스 #1·아크 노바 #3·반지전쟁 #8·스플렌더). 이어서 듄 2셀(`workerPlace`·`deckBuild`)과 테라포밍 마스 2셀(`flow:phase`·`move:draft`)까지 채워 **조사 대상 6/9가 표현 가능**하다(브래스 #1·아크 노바 #3·듄 #6·반지전쟁 #8·테라포밍 마스 #9·스플렌더). 이어서 팬데믹의 네 셀까지 채워 **7/9**가 되었고, 마지막으로 TI4 2셀까지 채워 **조사 대상 9/9가 전부 표현 가능**해졌다. 감사가 지목한 차단 셀은 모두 소진됐다.

### 6.1 롱테일 확장 보류 (총괄 결정 2026-07)

**결정: 여기서 셀 확장을 멈춘다.** 근거는 데이터 자체에 있다 — 차단 수가 3으로 평준화되면서 **감사가 더 이상 단일 1순위를 지목하지 못한다**(3게임 차단 4개 동률). 우선순위가 데이터에서 나오지 않는 구간에서는 계속 채우는 것이 곧 추측이 된다. 재개 조건은 §8 게이트.

**보류 항목의 분류 — "축 L에서 관리"가 어디까지 맞는가.** 총괄 지시는 *보류 또는 축 L 관리*였으나, 검토 결과 **롱테일 대부분은 축 L 대상이 아니다.** 두 축의 성격이 다르기 때문이다:

| | 매트릭스 셀 | 축 L(특수 규칙) |
|---|---|---|
| 성격 | 엔진이 해석하는 **직교 능력**(위상·행동 동사·승리 프리미티브) | 일반 규칙에 대한 **예외** — 상태·이력 조건부, 트리거 발동, 일회성 |
| 예 | `pieceKind:tile`, `flow:phase`, `move:cardDriven` | 캐슬링, 앙파상, 프로모션 |

이 기준으로 잔여를 분류하면:

- **→ 보류(매트릭스 셀 유지):** `economy:production` · `move:cardDriven` · `flow:phase` · `setup:modular` 등 대부분. (이 목록에 있던 `pieceKind:tile`·`winPrimitive:cooperative`는 이후 §6.4에서 **중복으로 판정·제거**되었다.) 이들은 예외가 아니라 **아직 안 만든 능력**이다. 축 L로 옮기면 분류만 흐려진다.
- **→ 축 L 후보(예외 성격):** `randomness:deckWithInsert`(팬데믹 에피데믹 — 덱에 카드를 끼워넣는 트리거+효과) 같은 소수. 축 L 자체가 정의 보류 중이므로(§2.L), 이들도 함께 대기한다.
- **→ 판정 필요(중복 의혹):** `board:area`(§6.2) · `setup:asymmetric`(§6.3) — 아래. 둘 다 **중복으로 판정**되었다.

### 6.2 `board:area` 판정 완료 — `nodeGraph`로 표현 (총괄 결정 2026-07)

**결정: `area`는 별개 위상이 아니다. 영역 지도는 `nodeGraph`로 표현한다.**

근거:

- 영역 인접 지도는 **구조적으로 그래프**다. 팬데믹의 도시망, 반지전쟁의 지역도는 점(영역)과 인접 간선으로 남김없이 표현된다.
- 영역 게임이 추가로 요구하는 것은 *위상*이 아니라 **프리미티브**(영역 내 말 수 세기·다수 판정)다. 위상을 새로 만들 이유가 없다.
- TI4는 육각 타일 지도지만 **이동이 단순 인접**이라 역시 그래프로 충분하다. 조사의 `board:area` 항목은 분해 오류였다.
- `hex`가 별개로 남는 이유는 대비된다 — 육각 **좌표 기하**(거리·방향·시야)가 인접 이상을 요구하는 경우(글룸헤이븐)에만 필요하다. 인접만 쓰는 게임에는 `hex`도 불필요하다.

**조치:** 어휘에서 `area` 옵션 제거(120→119셀), 조사 3건을 `board:nodeGraph`로 정정하고 정정 사유를 `game-survey.json`의 `provenance.corrections`에 기록. 결과적으로 팬데믹 6→5, TI4 8→7, **반지전쟁 3→2**로 갭이 줄었다 — **코드 한 줄 없이**, 잘못된 분해를 바로잡은 것만으로.

> **이 판정이 남기는 교훈:** 조사가 어휘에 없는 메커니즘을 만나면 새 셀로 등재하는 것이 기본 경로지만(§4.1), **기존 셀로 이미 표현되는지 먼저 확인해야 한다.** 그러지 않으면 매트릭스가 중복 셀로 부풀고, 커버리지 수치는 실제보다 나쁘게 나온다. 감사 절차(감사 문서 §3.2)에 이 확인을 포함한다.
### 6.3 `setup:asymmetric` 판정 완료 — 기존 셀 조합으로 표현 (2026-07)

**결정: 비대칭 시작은 별개 셋업 옵션이 아니다. 이미 있는 세 가지로 표현된다.**

§6.2가 남긴 교훈(“새 셀 등재 전에 기존 셀로 표현되는지 먼저 확인한다”)을 바로 다음 증분에 적용한 결과다. 확인은 추측이 아니라 **이미 통과 중인 픽스처**로 했다:

| 비대칭의 차원 | 표현 수단 | 실증 픽스처 |
|---|---|---|
| 진영별 기물 수·종류·시작 위치가 다름 | `pieces[]`의 `owner`/`kind`/`node` | `fox-and-hounds` (여우 1 vs 사냥개 2) |
| 진영별로 **쓸 수 있는 규칙 자체**가 다름 | `moves[].players` | `scotland-yard-mini` |
| 플레이어별 역할·팀이 다름 | `playerRoles` | `mafia-mini`, `avalon-mini` |

즉 “비대칭 팩션”은 **하나의 능력이 아니라 세 축(B 기물·E 행동·K 플레이어)의 값이 플레이어마다 다른 상태**일 뿐이다. 별도 셀로 두면 셋업 축이 다른 축의 내용을 중복 기술하게 된다.

**조치:** 어휘 `setup` 축에서 `asymmetric` 제거, 조사에서 TI4·반지전쟁의 해당 항목 정정(사유는 `game-survey.json`의 `provenance.corrections`). 이 정정만으로 **반지전쟁의 잔여 셀이 2→1**이 되었고, 남은 하나(`randomness:actionDice`)를 구현해 **조사 대상 랭킹 게임 중 최초의 `COVERED`** 가 나왔다(§6).

### 6.4 중복 셀 일제 정리 — 남은 차단 셀 전수 판정 (2026-07-31)

§6.2·§6.3이 각각 한 셀을 판정한 결과가 같았다: **차단 셀이라고 적혀 있던 것이 실은 셀이 아니었다.** 두 번 연속 같은 결론이 나왔다면 그것은 우연이 아니라 **감사 데이터에 계통 오류가 있다는 신호**다. 그래서 감사 절차 §3.2 2단계(“기존 셀로 표현 가능한지 먼저 확인”)를 **남은 차단 셀 전수에 소급 적용**했다.

**판정 기준(§6.2·§6.3과 동일):** 기존 셀의 *조합*으로 표현되면 셀이 아니다. 단, 그 판정이 정당하려면 조합의 각 항이 **이미 실행되는 픽스처로 실증**돼야 한다.

#### 중복 판정 — 제거 (5셀)

| 제거된 셀 | 무엇으로 표현되나 | 실증 |
|---|---|---|
| `board:network` | `nodeGraph` — 운하·철도망은 그래프다. 간선 위에 놓는 링크는 **간선을 노드로 전개**하면 도달성이 그대로 보존된다 | §6.2와 동일 구조 |
| `economy:incomeTrack` | `economy:production` — 둘 다 **라운드 경계의 자동 산출**이고 산출물이 화폐냐 자원이냐만 다르다 | — |
| `economy:influenceTrack` | `economy:resourceTracks` — 플레이어별 명명 카운터. `state.resources[player][type]`가 정확히 그것이며 임계 판정은 `threshold` | `splendor-mini` |
| `pieceKind:tile` · `move:tilePlace` | `move:place` + `pieces[].kind` — **고정 슬롯에 놓는 타일은 종류를 가진 기물의 배치**다 | `tic-tac-toe`(place) + `fox-and-hounds`(kind) |
| `winPrimitive:cooperative` | `interaction:cooperative` + 임의의 기존 트리거 + `outcome:"draw"`(공유 패배) | `hanabi-mini` — 협력 승리·패배를 협력 전용 프리미티브 **없이** 이미 실행한다 |

**제거가 감춘 진짜 능력은 새 셀로 등재한다.** `pieceKind:tile`을 지운 자리에 **`winPrimitive:adjacencyScoring`**(무엇에 인접했는지로 점수를 매김 — 아크노바·테라포밍 마스)를 `deferred`로 신설했다. 타일 게임이 실제로 요구하는 것은 “타일이라는 기물 종류”가 아니라 **인접 채점 프리미티브**와 **플레이 중 자라는 보드 위상**(`setup:modular`)이기 때문이다.

> **이 정리가 하지 않는 일:** 어떤 게임도 플레이 가능해지지 않았다. 코드는 한 줄도 바뀌지 않았다. 바뀐 것은 **갭의 이름**뿐이다 — 요소가 아닌 것을 갭으로 세지 않고, 진짜 갭을 정확한 이름으로 부른다. 커버리지 수치가 좋아 보이려고 지우는 것은 정확히 반대 방향의 실패이므로, 제거는 위 표처럼 **실증 픽스처를 댈 수 있을 때만** 한다.

#### 유지 판정 — 남은 셀과 “그것을 구별하는 단 하나의 능력”

전수 판정의 부산물이 더 유용하다. 남은 차단 셀을 **이름이 아니라 결여된 능력**으로 다시 적으면 다음과 같다:

| 셀 | 이것을 별개 셀로 만드는 단 하나의 능력 |
|---|---|
| `board:hex` | 육각 **좌표 기하**(거리·방향·시야). 인접만 쓰면 `nodeGraph`로 충분하다 |
| `setup:modular` | 보드 위상이 **플레이 중 자란다**(노드·간선의 동적 생성) |
| `setup:campaign` | **세션 간 상태 영속** — 정의가 아니라 상태가 이월된다 |
| `flow:phase` | 턴 내 단계별 **허용 행동 집합** |
| `flow:actionPoint` | **플레이어별·턴별 행동 예산**. `actionDice`와 같은 계열(예산이 행동을 게이팅)이나 풀이 플레이어 단위이고 매 턴 리셋되며 비용이 가변이다 → 장차 **“행동 예산” 한 셀로 통합** 검토 |
| `flow:variableOrder` | 턴 순서가 **플레이 중 결정**된다(경매·이니셔티브) |
| `move:cardDriven` | 카드가 **효과를 실행**한다 → 효과 DSL. **남은 것 중 가장 큰 미구현 능력** |
| `move:build` | 비용을 수반하는 배치. 필요한 것은 `build` 동사가 아니라 **범용 `moves[].cost`** — `buy`에만 있는 비용 지불을 임의 행동으로 일반화 |
| `move:workerPlace` | `place`(`target:"empty"`가 곧 점유 차단)로 대부분 표현된다. 남는 것은 **라운드 경계의 일괄 회수**와 행동칸 **효과**(= 효과 DSL) |
| `move:deckBuild` | `buy` + 개인 덱 재셔플(`deck-mini`)이 이미 있다. 남는 것은 **구매물의 목적지 지정** 하나 — 최소 셀 |
| `move:draft` | **손패 회전**(고른 뒤 나머지를 옆으로 넘김) |
| `move:trade` | 플레이어 간 **합의와 이행** |
| `economy:production` | 행동 없이 **라운드 경계에서 상태로부터 파생되는 산출** |
| `economy:techTree` | 획득 요소가 다른 요소의 **선행 조건**. `buy` + 선행 가드로 환원될 수 있다 → 가드 도입 후 **재판정 대상** |
| `pieceKind:resourceCube` | 이름과 달리 기물 *종류*가 아니라 **노드별 수량 누적**(한 칸에 여러 개가 쌓인다). 의미를 이것으로 확정 |
| `randomness:deckWithInsert` | 덱에 카드를 끼워넣는 **트리거+효과** — 축 L 후보(§6.1) |
| `winPrimitive:adjacencyScoring` | 놓인 것이 **무엇에 인접했는지**로 점수를 매김(신설) |

**측정 결과:** 어휘 118→113셀, 구현 58 유지(51%). 조사 대상의 갭이 실제 결여를 반영하도록 줄었다 — Brass 6→3, 아크노바 3→2, 두네 3→2, 팬데믹 5→4, 글룸헤이븐 5→4, 테라포밍 마스 6→5.

> **절차에 남기는 것:** 감사 문서 §3.2의 “기존 셀 우선 확인”은 **신규 등재 시점에만 적용할 규칙이 아니다.** 이미 등재된 셀도 주기적으로 같은 심사를 통과해야 한다. 세 번의 판정이 모두 같은 결론이었다는 사실 자체가, 조사 단계에서 **게임 소개문의 용어를 그대로 셀 이름으로 옮기는 것**이 계통 오류의 원인임을 보여준다(“네트워크 빌딩”·“타일 배치”·“협력 게임”은 마케팅 어휘지 요소가 아니다).

### 6.5 롱테일 중복 정리 — 조사 밖 셀에도 같은 심사 (2026-07-31)

조사 대상 9/9가 표현 가능해진 뒤, **아무 게임도 막고 있지 않은 롱테일 셀**에도 §3.2 2단계를 적용했다. 차단 수가 0이라 커버리지 수치는 변하지 않으므로, 여기서의 제거는 **분류를 정확히 하는 것 외에 아무 이득이 없다** — 그래서 오히려 안전한 심사다.

| 제거된 셀 | 무엇으로 표현되나 | 실증 |
|---|---|---|
| `board:track` | 경로 그래프(`nodeGraph`) 또는 격자 한 열 | `war-of-the-ring-mini`가 2×6 격자를 **두 개의 트랙**으로 쓴다 |
| `move:move` · `move:capture` | 이동은 `slide-adjacent-empty`/`step`/`jump-capture`이고, 포획은 **그 규칙들이 하는 일**이다 | `breakthrough`(치환 포획) · `checkers-mini`(점프 포획) |
| `move:discard` | 점수도 효과도 없는 카드의 `play` — `play`는 손패에서 버림더미로 보내는 것 자체다 | `deck-mini` |
| `move:spend` | `moves[].cost` | `brass-mini` |
| `move:convert` · `economy:conversion` | 같은 행동에 `cost` + `gain` 효과 | `brass-mini` + `ark-nova-mini` |
| `setup:draftSetup` | 셋업 단계가 드래프트 페이즈일 뿐 — `phases` + `passHands` + `play` | `terraforming-mars-draft-mini` |

`board:none`은 제거가 아니라 **`supported`로 정정**했다 — "공간 없음"은 정의가 `board`를 생략하는 것이고, 스플렌더·덱 게임·마피아가 이미 그렇게 돌아간다.

**결과:** 어휘 114 → 106셀. 구현 셀 수는 그대로다.

### 6.6 잔여 셀의 최종 상태 (2026-07-31) — ⚠️ §6.8로 대체됨

조사 대상 9/9가 표현 가능해지고 롱테일 심사(§6.5)까지 끝난 시점에서, **남은 셀은 전부 이유가 적혀 있다.** "아직 안 함"과 "안 하기로 함"은 다른 상태이므로 구분해 기록한다.

| 셀 | 상태 | 이유 |
|---|---|---|
| `flow:realTime` | **의도적 제외** | **결정론(B4)과 충돌한다.** 벽시계가 상태에 들어오면 같은 명령열이 같은 상태를 주지 않는다. 채울 수 있는 셀이 아니라 이 시스템이 하지 않기로 한 것 |
| `board:free` | 범위 밖(v1) | 연속 좌표는 거리 측정·충돌 판정을 통째로 요구한다(미니어처 계열). 이산 위상만 다루는 v1의 경계 |
| `information:fog` | **다음 1순위** | 전면 은닉(`pieces[].hidden`)은 채웠다. fog는 **거리·시야에 따른 부분 공개**라 위상별 시야 규칙이 필요하다 |
| `move:bid` | 실례 대기 | 진짜 결여지만 하위 형태가 많다(다회 호가·동시 입찰·철회). 축 L과 같은 이유로 실례를 더 본 뒤 형태를 정한다 |
| `pieceKind:die` | 축 L 후 재판정 | 굴려서 칸에 놓는 주사위는 **면이 곧 기물 상태**라 축 L의 `state-flags`와 겹친다 |
| `interaction:semiCoop` | 판정 미완 | 공유 승리 + 개인 순위는 팀 점수와 개인 점수의 조합으로 표현될 가능성이 크다. §6.4식 판정을 하려면 실례가 필요하다 |
| `interaction:solo` | 판정 미완 | 1인 게임은 대개 **자동 상대**를 요구한다 — 그렇다면 정의(축 K)가 아니라 런타임의 문제다. 어느 쪽인지부터 정해야 한다 |
| 축 L 16셀 | **총괄 유보** | 실례를 더 학습한 뒤 정의(§2.L). 다만 첫 실측이 나왔다 — 팬데믹의 에피데믹은 축 L 후보였으나 효과 어휘가 생기자 `op` 하나였다(감사 §2.14) |

**즉 이 매트릭스에는 이제 "이유 없이 비어 있는 칸"이 없다.** 다음 확장의 근거는 이 조사가 아니라 새 조사 대상(감사 §3.4)이나 제품 요구에서 나온다.

> **⚠️ 이 표는 축 L 해체(§6.7)와 그 후속 채움 4건 이전의 기록이다. 현재 상태는 §6.8.**

### 6.7 축 L 해체 — 특수 규칙은 기존 축의 확장이다 (총괄 승인 2026-08)

**판정: 축 L은 축이 아니다.** A~K는 *엔진이 모델링하는 대상*(공간·기물·행동·정보…)으로 직교 분할하지만, L은 *"규칙이 얼마나 예외적으로 느껴지는가"*로 분할한다 — 대상의 축이 아니라 규칙의 성질이라 직교할 수 없고, 실제로 16셀 전수 심사에서 전부 기존 축에 착지했다. 문서 스스로 적어둔 "축 L = 축 F의 완전 실현이지 새 마법이 아니다"의 논리적 귀결이다.

**판정의 실측 근거 둘:**
- **에피데믹(§2.14 감사):** 축 L 후보("트리거+효과")로 분류돼 있었으나 효과 어휘가 생기자 `{op:"deckInsert"}` 하나였다.
- **포(cannon):** "특수 규칙"으로 분류돼 있었으나 실체는 `range`와 같은 급의 슬라이드 파라미터다 — 예외조차 아니다. §6.4가 진단한 계통 오류(통념 어휘를 셀로 수입)와 같은 병이고, 이번 수입원은 "체스 특수 규칙"이라는 통념이었다.

**재등재 매핑 (16 → 8셀, 전부 축 E에 deferred):**

| 새 셀 | 흡수한 L 셀 | 실체 | 근거 게임 |
|---|---|---|---|
| `moveEffects` | trigger-reach-zone · trigger-on-capture · trigger-on-move-complete · effect-transform-kind · effect-compound-move · effect-extra-capture (6) | 기물 이동에 조건부 효과(`moves[].effects` + `when`). **op 성장은 셀이 아니다** — cardDriven 범위 판정(§2.9) 그대로 | 프로모션(첫 픽스처) → 캐슬링·앙파상이 op 추가 |
| `unmovedOnly` | state-flags · guard-history (2) | 움직인 적 없는 기물에만 열리는 규칙. moved 플래그는 셀이 아니라 **능력에 딸린 상태** — `dicePool`이 `actionDice`에 딸리듯 | 캐슬링, 폰 2칸 전진 |
| `lastMoveGuard` | state-history (1) | 직전 수를 조건으로 읽는 가드 | 앙파상, 바둑 패(ko) |
| `zoneRestricted` | guard-zone (1) | 보드 영역에 갇힌 규칙 | 장기·샹치 궁성 |
| `screenSlide` | guard-screen-count (1) | 사잇 기물을 정확히 N개 넘어야 하는 슬라이드(`StepParams.screens`) | 포(장기·샹치) |
| `throughSafety` | guard-through-safety (1) | 다칸 royal 이동의 경유 칸 안전 — 기존 check 필터(F)의 확장 | 캐슬링 |
| `mandatoryCapture` | constraint-mandatory-capture (1) | "포획수가 있으면 포획만 합법" — royal 필터와 동형의 합법수 정책 | 체커 |
| `chainCapture` | constraint-must-continue · effect-continue-turn (2) | 포획 후 같은 기물이 포획을 계속 — 조건부 턴 유지(피그의 press-luck은 무조건부 선례) | 체커 |
| *(제거)* | guard-path-clear (1) | **이미 지원** — 슬라이딩(range>1)은 첫 장애물에서 멈추므로 이동 기물의 경로 비움은 내재돼 있다(`checkmate-mini`의 룩). 캐슬링 퀸사이드의 룩 경로(b1) 잔여분은 캐슬링 규칙의 가드 설정으로 처리 | — |

**상태는 셀이 아니다.** L의 State 차원(state-flags·state-history)이 별도 셀이었던 것 자체가 오류였다 — 확립된 패턴은 상태가 능력에 딸려 오는 것이다(`dicePool`↔`actionDice`, `passStreak`↔`pass`, `initiative`↔`orderBy`). moved 플래그와 lastMove도 같은 방식으로 그것을 쓰는 셀과 함께 들어온다.

**남는 것:** 5분해(State/Guard/Trigger/Effect/Constraint)는 §2.L의 **설계 어휘**로 존치 — 분해표는 여전히 각 특수 규칙이 어느 셀 조합인지 보여준다. 어휘는 107 → 99셀. **Phase 3a DoD의 체스·장기 완전판은 "새 축 정의 대기"에서 평범한 셀 채우기 순서 문제로 바뀌었다.**

### 6.8 잔여 11셀 전수 재검토 (2026-08-01)

축 L 해체(§6.7)와 후속 채움 4건(`screenSlide`·`moveEffects`·`unmovedOnly`·`lastMoveGuard`) 뒤의 잔여는 11셀이다. §6.6의 표가 낡았으므로 전수 재검토했다. 기준은 지금까지와 같다 — **기존 셀 조합으로 표현되는가(§3.2), 아니라면 결여된 단 하나의 능력은 무엇이고 비용과 근거 게임은 무엇인가.** 셀 변경(제거·신설)은 없다; 지위 정정 둘과 분해 판정 하나가 결과다.

#### 채움 예정 4셀 — 순서와 견적

| 순서 | 셀 | 결여된 능력 | 견적 | 근거 게임 |
|:---:|---|---|---|---|
| ~~④~~ | ~~`move:zoneRestricted`~~ | **완료(2026-08-01)** — 견적 그대로 필드 1(`withinNodes`), 픽스처 `janggi-palace-mini`. 리플레이의 실증: 열린 보드에서 차 하나는 장(將)을 못 잡지만, 여섯 칸 궁성 안에서는 잡는다 — 벽이 패인이다 | **필드 1**(`withinNodes` 목적지 필터) | 장기·샹치 궁성(2+) |
| ~~⑤~~ | ~~`move:throughSafety`~~ | **완료(2026-08-01)** — 픽스처 `chess-castling-mini`. 경유 칸은 비어 있고 적의 포획 도달권 밖이어야 하며, 출발 칸도 공격받으면 안 된다(착지 칸은 royal 필터 소관 유지). 위협 투사는 `pseudoMovesFor`의 forAttack 모드 — 포획 가능한 step 규칙만 투사하고 throughSafety 규칙 자체는 제외(캐슬링은 포획 불가)해서 재귀가 원천 차단된다 | 중간 견적 그대로 | **캐슬링 단독**(§4 미달 정직 기록 유지 — 채움 근거는 체스 DoD) |
| ~~⑤~~ | ~~(`movePiece` op)~~ | **완료** — op 1 그대로. 룩은 킹의 규칙으로 이동하고 moved 원장도 함께 닫힌다. `unmovedOnly`는 movePiece가 지명한 파트너의 이력까지 본다(룩이 움직였으면 캐슬링 사망) | op 1 | 캐슬링 |
| ~~⑥~~ | ~~`move:mandatoryCapture`~~ | **완료(2026-08-01)** — 견적 그대로 합법수 필터 1(정의 수준 플래그, royal 필터 바로 옆에서 적용). 픽스처 `checkers-forced-mini` | 낮음(합법수 필터 1) | 체커 전 변형·파노로나(2+) |
| ~~⑥~~ | ~~`move:chainCapture`~~ | **완료(2026-08-01)** — chained 원장(능력에 딸린 상태) + 조건부 턴 유지(피그 roll의 무조건부 선례를 조건부로). 리플레이가 투포원 샷을 실연: 강제 포획이 미끼를 거절할 합법수를 지우고, 연쇄가 한 턴에 두 점을 걷는다 — B의 패인은 규칙 준수 그 자체 | 중간(chain 상태 + advance 분기) | 체커 |

> **정직 기록:** `throughSafety`는 §4 심사 기준(2게임 이상 범용)에 **미달**한다 — 확인된 실례가 캐슬링 하나다. 채움 근거는 범용성이 아니라 **체스 완전판 DoD**(G-CELL ①형)이며, 그래서 movePiece op와 함께 캐슬링 증분 하나로 묶는다. ⑥까지 끝나면 **규칙 능력 기준으로 체스(캐슬링·앙파상·프로모션·더블스텝)와 장기(포·궁성)·체커 정식이 소진**된다 — 남는 것은 전체 군대를 적는 데이터 작업이다.
>
> **소진 확인(2026-08-01):** ④·⑤·⑥ 모두 완료. **Phase 3a DoD의 규칙 능력 조건이 닫혔다** — 체스·장기·체커의 어떤 규칙도 더는 엔진 어휘를 기다리지 않는다. 92/99셀, 잔여 7셀은 전부 트리거 대기(§6.8 하단 표). 다음 작업은 셀이 아니라 데이터(전체 군대 정의) 또는 새 조사 대상이다.
>
> **완전판 데이터 검증 3 — 체커(2026-08-01):** `fixtures/checkers` — 영국식 드래프트 8×8, 24기물, 전 규칙 어휘(강제 포획 = `mandatoryCapture`, 연쇄 = `chainCapture`, 킹 승격 = 체스 프로모션과 동일한 `transformKind`/`farRank`, 봉쇄 패배 = `noLegalMoves`/`activeLoses`). 골든 리플레이는 손으로 짠 수순이 아니라 **엔진 자기대국**이다 — 결정론적 탐욕 정책(강제 포획 우선, 이후 최대 전진→결정론적 산포)이 78플라이 만에 종국까지 두었다(포획 21회, 승격 2회, 흑 승). 무인 정책 루프가 완전한 합법 대국을 생산한다는 것 자체가 픽스처의 주장이다: **정의가 곧 게임이다.** 정직 변형 기록: 연쇄 도중 승격 시 이 엔진은 새 kind의 규칙으로 연쇄를 잇는다(정통 영국식은 승격에서 수가 끝남). **이로써 3부작(체스·장기·체커) 완전판이 모두 보드에 올랐다.**
>
> **완전판 데이터 검증 2 — 장기(2026-08-01):** `fixtures/janggi` — 9×10 전체 32기물, 장기의 전 규칙이 어휘로 적혔다. 궁성 대각선은 zoneRestricted의 재적용으로 정확히 표현된다: 대각 규칙의 `withinNodes`를 실제 선이 지나는 **다섯 점**(모서리+중앙)으로 잡으면, 그 집합 안의 모든 1칸 대각 쌍이 실제 선과 정확히 일치한다. 마·상의 멱은 신규 셀 **`legBlock`**(`params.through` — 벡터별 다리 칸; 장기·샹치 2게임 2기물종으로 §4 통과), 포의 동종 제약(포는 포를 넘지도 잡지도 못함)은 가드 설정(screenNotKinds/captureNotKinds, 셀 아님). 초기 국면에서 포의 합법수가 0, 상이 0인 것까지 데이터에서 실제 장기가 나온다. 리플레이는 25플라이 구성 외통: 졸이 옆에서 장군을 부르고, 궁의 유일한 빈 이웃은 차가 8선에서 지키며, **두 사(士) 모두 외통 졸을 잡을 수 없다 — 잡는 순간 자신이 포 배터리의 새 다리가 되기 때문**(royal 필터가 증명). 정직 축소: 빅장·점수제·반복수 범위 밖, 부동 국면은 한수쉼 대신 무승부 처리. 셀 100개 중 93 지원.
>
> **완전판 데이터 검증 1 — 체스(2026-08-01):** 그 데이터 작업의 첫 결과가 `fixtures/chess` — 8×8 전체 32기물, 체스의 모든 규칙(더블스텝·앙파상·프로모션·캐슬링 4종·체크·체크메이트·스테일메이트)이 순수 어휘로 적힌 완전판이다. 골든 리플레이는 실전 대국(레티–타르타코베르, 빈 1910: 퀸사이드 캐슬링, d8 퀸 희생, 더블 체크, 11수 메이트)이고, 강제 시퀀스가 합법수 개수로 측정된다 — 오프닝 정확히 20수, Qd8+ 후 흑 합법수 정확히 1(Kxd8 강제), 더블 체크 후 2. §6.7 (제거) 행이 예고한 퀸사이드 b1 잔여분은 가드 설정 `requiresEmpty`로 처리했다(셀 아님 — 지명한 노드가 빌 때만 규칙이 열리는 설정). 유일한 정직 축소: 프로모션은 자동 퀸(기물 선택은 규칙 능력이 아니라 명령 형태 문제, v1 범위 밖).

#### 지위 정정 2건

- **`information:fog` — "다음 1순위" 지위 철회 → 실례 대기.** 재검토 결과 탁상 실례가 약하다. 진짜 거리·시야 안개는 디지털 워게임이나 심판이 필요한 민속 변형(암흑 체스)의 영역이다. 흔히 fog로 불리는 스트라테고류는 **위치는 공개되고 정체(kind)만 은닉**이라 별개 능력이며, `state.kinds` + `view()` 기반의 `hiddenKind` 후보로 실례 확보 시 등재한다. 근거 게임 없이 1순위로 두는 것은 §6.4가 진단한 오류의 재판이다. **(2026-08-02)** 스트라테고를 프로브로 등재해 이 판정을 데이터에 박아 넣었다 — `information:fog`로 등재돼 있지만 노트는 이 게임이 요구하는 것이 hiddenKind임을 명시한다. 즉 이 항목은 fog의 근거가 아니라 **hiddenKind 셀 신설의 증거물**이다.
- **`pieceKind:die` — 재판정 조건 충족 확인.** §6.6은 "축 L 후 재판정"이라 적었다. 축 L은 해체됐고 기물 상태(`state.kinds`)는 프로모션이 만들었다. 남은 결여는 **시드 굴림→kind 배정** 하나뿐으로 저비용이 확인됐다. 실례(사그라다·마르코 폴로)를 조사에 등재할 때 채운다.
  - **채움 완료(2026-08-02, 픽스처 `sagrada-mini`).** 견적 그대로 능력 하나 — `diceSetup: {pieces, faces}`가 setup에서 각 기물의 kind를 시드 굴림으로 배정한다. 그 뒤로 엔진은 주사위를 모른다: 굴려진 kind가 기존 kind 필터를 그대로 타므로 **사그라다의 패턴 규칙이 이미 있던 셀들의 합성으로 성립**한다(값을 요구하는 칸 = `place` + `kind` + `withinNodes`). 부수 확장 둘: `place`가 kind 필터(예비 기물을 kind로 고름)와 `withinNodes`를 받게 됐다 — 신규 셀이 아니라 기존 셀의 규칙 확대. 리플레이의 실증: A는 6을 굴리지 못해 상단 두 칸이 **제시조차 되지 않고**, 열린 칸이 소진되자 주사위를 손에 든 채 패배한다. 등재했던 프로브 둘(사그라다·마르코 폴로)이 모두 COVERED로 전환됐다.
  - **트리거 발동(2026-08-02):** 사그라다·마르코 폴로를 조사에 프로브로 등재했다. 둘 다 **이 셀 하나만** 막히므로(나머지는 전부 지원) 결여가 정확히 격리됐다. 감사 측정에서 `bid`와 2건 동률 1위 — 다만 `die`는 이미 저비용으로 판정돼 있고 `bid`는 아직 하위 형태 판정이 남아 있으므로, 데이터가 가리키는 다음 채움은 `die`다.

#### 분해 판정 1건 — `interaction:solo`

§6.6의 "정의 문제인지 런타임 문제인지부터 정해야 한다"에 답한다. **솔로는 두 형태로 갈라지고 답이 다르다:**

- **(a) 기록 도전형**(오토마 없음 — 솔로 테라포밍 마스의 "N세대 안에 완성" 류): 기존 트리거(`roundLimit`·`threshold`·`objectives`)로 이미 표현되며, 결여분은 **스키마의 `players` 최소 2 제약 하나**다. 스튜디오 `PreviewPlayer`(1인 플레이테스트)와 제품 접점이 있어, 그쪽 요구가 오면 제약 완화로 채운다.
- **(b) 오토마형**(봇 덱이 상대 행동을 정함): 상대 수의 *선택*이 필요하므로 정의(축 K)가 아니라 **런타임 봇 정책의 소관** — §6.6의 관찰이 이쪽 절반에는 그대로 유효하다.

### 6.9 `information:fog` 제거 → `information:hiddenKind` 신설·구현 (2026-08-02)

§6.8이 예고한 판정을 스트라테고 프로브가 확정했다. **fog는 셀이 아니었다** — 스트라테고류에서 감춰지는 것은 *공간*이 아니라 *정체*다. 모든 기물의 위치는 게임 내내 공개되고, 모르는 것은 어느 기물이 무엇이냐뿐이다. 그래서 `fog`를 어휘에서 제거하고 **`hiddenKind`를 그 자리에 등재해 채웠다**.

- **실체는 플래그 하나:** `kindVisibility: "own"` — setup이 인쇄된 kind를 상태로 옮기고(마피아의 `playerRoles`가 딜인 것과 같다), `view()`가 비소유 기물의 kind를 `"hidden"`으로 가린다. **규칙 판정은 언제나 참값으로 한다** — 가림은 view에서만 일어나므로 엔진이 가려진 값으로 무언가를 결정하는 일은 없다.
- **픽스처 `stratego-mini`:** 척후병과 폭탄이 나란히 서 있고, 건너편에서는 같은 기물로 보인다. 척후병이 세 칸을 달리는 순간이 곧 정보 공개다 — 폭탄은 그럴 수 없으므로.
- **정직 기록 — 스트라테고는 아직 완주하지 못한다.** 실제 접촉 판정(두 기물이 만나면 계급을 비교해 낮은 쪽을 제거)은 이 엔진에 없다. 현 포획은 전부 *누가 움직였는가*로 정해지지 *둘을 비교하지* 않는다. 이것을 **`move:captureByRank`로 등재**했고 스트라테고 프로브는 이제 그 셀 하나만 막힌다 — 등재 전보다 **더 날카로워진 갭**이다. 진짜 시야 안개(거리·시야)는 탁상 실례가 확보될 때 다시 판정한다.

### 6.10 `interaction:semiCoop` 해체 — 반협력은 양식이 아니라 필드다 (2026-08-02)

§6.8이 적어둔 의심("상호작용 옵션이 아니라 플레이어별 목표의 결여일 가능성")이 데드 오브 윈터 프로브로 확인됐다. 등재해 보니 **그 게임이 요구하는 나머지 셀은 전부 이미 지원**됐고, 남은 것은 각자가 쥔 비밀 카드 하나뿐이었다.

- **실체는 필드 하나:** `objectives[].player` — 그 목표는 지명된 플레이어에게만 채점된다. 상호작용은 여전히 평범한 `cooperative`이고, 배신자 역할은 이미 있는 `hiddenRoles`다.
- **셀은 채우지 않고 제거했다**(§6.4·§6.7과 같은 판정 형식). 제거는 커버리지를 좋아 보이게 하는 방향이므로 **돌아가는 픽스처로 합성을 실증할 때만** 한다는 규율을 지켰다.
- **`dead-of-winter-mini`가 필드를 *사용*하는 데 그치지 않고 *격리*한다.** 공유 목표는 방어도에 따라 A 3·B 2를 지불하고, 각자 자기 카드만 걷어 A 8:5로 이긴다. 동반 테스트가 같은 보드를 `player` 필드만 뗀 채 재생하면 B가 A의 카드까지 걷어 8:10으로 **승자가 뒤집힌다.** 첫 시도 픽스처는 두 개인 목표를 같은 프리미티브로 두어 이 격리에 실패했고(필드를 떼도 결과가 같았다), 서로 다른 목표로 다시 설계해 통과시켰다 — 필드가 하는 일은 "플레이어마다 다른 결과"가 아니라 **"플레이어마다 다른 목표"** 임이 그 실패로 분명해졌다.

### 6.11 `move:captureByRank` 구현 — 비교로 결정되는 첫 포획 (2026-08-02)

§6.9가 등재한 갭을 채웠다. 이 엔진의 다른 모든 포획은 *누가 움직였는가*로 결정된다 — replace는 이동자가 차지하고, jump-capture는 뛰어넘은 자가 잡고, byRank 이전에는 두 기물을 *비교하는* 판정이 없었다.

- **실체:** `params.capture: "byRank"` + `def.ranks`(kind→계급). 접촉 시 두 실효 kind의 계급을 비교해 낮은 쪽을 제거한다. 공격자는 **이겨야만 전진**하고, 지면 **제자리에서 죽고**(수비자는 움직이지 않는다), 동급이면 **둘 다 제거**된다 — 목적지 칸이 비는 유일한 포획.
- **합법성과 판정의 분리:** 계급은 무엇이 *가능한지*를 바꾸지 않는다. 이길 수 없는 기물에게 돌격하는 것은 언제나 합법이며, `kindVisibility`와 합성되면 그것이 곧 게임이다 — **무엇을 공격하는지 모른 채 공격하고, 죽으면서 하나를 배운다**. 픽스처 `stratego-contact-mini`의 1수가 그 정찰 희생이고, 3수가 응징, 6수가 중위 맞교환(동반 제거)이다.
- **정직 축소:** 스칼라 계급은 순환 예외(스파이>원수, 공병>폭탄)를 표현할 수 없다. 예외 없는 폭탄은 죽일 수 없는 기물이 되므로 픽스처에 폭탄을 넣지 않았다. 접촉 후 계급 공개(실제 룰)는 view() 정제 항목으로 미룬다 — 지금은 패자의 제거 자체가 정보다.
- **측정 결과: 조사 게임 15/15 전부 표현 가능, 차단 셀 0.** 커버리지 감사가 도입(§2.1, 51/119·1/9) 이래 처음으로 **빈 차단 목록**을 출력한다.

### 6.12 `interaction:solo` 채움 — 결여는 능력이 아니라 제약이었다 (2026-08-02)

§6.8의 분해 판정("기록 도전형 = 스키마 제약 하나, 오토마형 = 런타임 소관")이 예고한 트리거가 성립했다: **스튜디오 PreviewPlayer가 이제 존재한다** — 보드게임 에디터의 미리보기가 곧 1인 플레이테스트다(G-CELL ③).

- **증분의 전부는 스키마 완화다:** `players`·`turn.order`의 minItems 2 → 1. **엔진은 한 줄도 바뀌지 않았다** — 이것이 §6.8 판정의 실증이다. 솔로를 게임으로 만드는 것은 전부 기존 합성이다: 시계는 `roundLimit`+`activeLoses`, 도전은 `threshold`, 그리고 1인 게임에서는 **매 턴이 곧 라운드다**((turnIndex+1)%1=0 — 매 수 후 랩) — 그래서 production이 수마다 지급되는데, 이는 솔로 테라포밍 마스의 세대(generation)와 정확히 같은 의미론이다.
- **패배의 표현:** 상대가 없으므로 `activeLoses`의 승자 탐색이 비어 winner **null**인 종료 상태가 된다 — 기록에 진다는 것은 정확히 그것이다(수여할 상대가 없는 끝).
- **픽스처 `terraforming-mars-solo-mini`:** 승리 라인은 시계를 끝내는 바로 그 수로 임계에 도달한다(부저 비터 — threshold가 먼저 평가되므로). 동반 테스트의 태만 라인은 winner null로 끝난다.
- **오토마형은 여기 없다.** 상대 수의 *선택*은 정의(축 K)가 아니라 런타임 봇 정책의 소관 — §6.8의 분해가 그대로 유지된다.

**이로써 어휘의 잔여 deferred는 `board:free`(v1 범위 밖)·`flow:realTime`(결정론과 충돌, 의도적 제외) 둘뿐이다 — 갭이 아니라 상시 제외이며, v1 범위 안에서 매트릭스는 종착 상태(98/100)에 도달했다.**

#### 유보 유지 4셀 (사유 갱신)

| 셀 | 상태 | 사유 |
|---|---|---|
| ~~`move:bid`~~ | **채움 완료(2026-08-02, 픽스처 `modern-art-mini`)** — 하위 형태 판정 결과: **셀은 하나다.** | 하위 형태(공개 호가·동시 밀봉·원어라운드·철회)가 갈라진다. 단 재검토에서 경로 하나 확인 — **밀봉 동시 입찰**은 simultaneous 비밀 커밋(questVote 계열)과 자원 커밋의 합성 후보다. 모던 아트(경매 5종이 게임 전부)·파워 그리드(공개 상승 호가)를 프로브로 등재해 2건으로 측정됐다 — 판정 근거: 네 하위 형태(공개 상승·동시 밀봉·원어라운드·철회)를 §3.2로 전수 대조하니 **차이가 전부 기존 축에 있다** — 밀봉이냐 공개냐는 축 G(정보), 한 바퀴냐 모두 뺄 때까지냐는 축 D(흐름)다. 넷이 공유하는 환원 불가능한 것은 단 하나, **플레이어가 이름 붙이는 수량**이다: 다른 모든 명령의 payload는 규칙이 정한 집합에서의 선택(노드·카드·상대·손패 위치)인데 입찰만 숫자다. 그래서 `bid` 하나를 등재하고 하위 형태는 bid × (G,D)의 곱으로 둔다. 열거 가능성은 유지된다 — 합법 입찰은 **현재가+1부터 지갑까지의 사다리**라 legalMoves는 여전히 목록이고 B4가 성립한다(`propose`가 팀 조합을 열거하는 것과 같은 방식). 나머지 반쪽은 **진 사람은 내지 않는다**는 것이고, 이것이 `moves[].cost`와 경매를 가르는 지점이다 |
| `interaction:semiCoop` | 실체 정밀화 (실례 등재 2026-08-02) | 상호작용 옵션이 아니라 **플레이어별(은닉 가능) 목표**의 결여일 가능성 — `objectives[]`의 per-player 확장. 데드 오브 윈터를 프로브로 등재(1건). 등재해 보니 이 게임의 나머지 셀은 전부 지원되므로, 가설이 맞다면 필요한 것은 새 상호작용 옵션이 아니라 objectives의 per-player·은닉 확장 하나다 |
| `board:free` | 범위 밖(v1) 유지 | 연속 좌표는 거리·충돌 판정 일체를 요구하고, 소비처(스튜디오·유니버스)가 이산 보드만 다룬다 |
| `flow:realTime` | 의도적 제외 유지 | B4 충돌. 표준 답변을 남긴다: 실시간이 필요해지면 **시간은 상태가 아니라 명령**(클라이언트가 tick을 명령으로 보냄)으로 들어와야 결정론이 보존된다 |

---

### 6.13 `move:trackMove` 등재 — 조사가 볼 수 없던 장르 (2026-08-26)

**v1 종착(98/100) 이후 첫 재개.** 트리거는 **G-CELL ③**(소비처 실존): 스튜디오 보드게임 임포터가 배포되어 일반 사용자의 룰북을 받는다. 실측에서 손글씨 경주 룰북 하나가 들어왔고, 모델은 이동 규칙 줄을 `unsupported`로 **정직하게 신고했다** — 조용히 버리지 않고 계약의 결여를 가리킨 것이다.

#### 왜 지금까지 안 잡혔나 — 조사 프레임의 구조적 사각지대

§4.1은 우선순위를 "인기 게임을 가장 많이 막는 셀"로 정하고, 표본은 BGG 랭킹이다. **BGG 상위권에는 roll-and-move 게임이 없다** — 그 장르는 그 랭킹에서 낮게 평가된다. 그래서 이 셀들은 그 프레임 안에서 **영원히 0순위**다. 실제로 등재 직전 측정은 15/15 COVERED · 차단 셀 0으로, 프레임이 완전히 소진된 상태였다.

그런데 소비처가 어긋나 있다. **스튜디오는 일반 사용자가 룰북으로 게임을 만드는 곳**이고, 그 사용자가 쓰는 것은 중량급 유로가 아니라 부루마불·윷놀이다. 대중 게임 10종을 §3.2로 분해해 어휘와 조인하니 **0/10**이었다(대조: 랭킹 15종은 15/15). 랭킹 프레임과 소비처 프레임이 정반대를 가리킨다.

#### 판정 — 신설은 하나, 나머지 셋은 규칙 확대

§3.2 전수 대조에서 환원 불가능한 것은 하나다: **굴린 값이 이동 거리가 되는 것.** 하위 형태(순환 트랙·선형 트랙·말 개수·어느 말을 옮길지)는 전부 기존 축(A 위상·B 기물 수)의 곱이다 — `bid` 판정(§6.12 유보표)과 같은 구조.

| 항목 | 판정 | 근거 |
|---|---|---|
| `move:trackMove` | **셀 신설 — 채움 완료(2026-08-26)** | 위 |
| `track`(순서·순환) | **딸린 데이터, 셀 아님** | `dicePool ⊂ actionDice`(§6.4 "상태는 셀이 아니다") |
| `raceToGoal`이 노드 목표를 받음 | **규칙 확대, 셀 아님** | 차이가 축 A(보드 위상)에만 있다. `place`가 kind·withinNodes를 받은 선례(§6.8 `pieceKind:die` 채움) |
| `nodeEffects`가 도착에도 발동 | **규칙 확대, 셀 아님** | 호출 지점 1곳(`engine.ts` place 분기 / C# `Engine.cs`). 차이는 어느 move가 그 노드에 놓느냐(축 E) |
| `roll`의 프레스-럭 해제 옵션 | **규칙 확대, 셀 아님** | 현 `roll`은 1=bust·턴 유지가 붙박이(피그 전용). 경주는 값만 필요 |

확대를 반영해 재측정하면 **`trackMove` 하나로 4종이 열린다**(순수 경주·뱀사다리·부루마불·루도). 확대를 셀로 세었을 때의 "4셀로 3종"과 비교해, 판정 하나가 견적을 절반으로 줄였다.

> **정정(픽스처 단계에서 드러남):** 위 4종 중 **실제로 완주하는 것은 순수 경주와 순환+보상 골격까지**다. 분해가 거칠었다 — 뱀사다리의 사다리는 도착 트리거만으로는 안 되고 `nodeEffects`가 **말을 옮길** 수 있어야 하는데, 그 op 집합은 gain·score·deckInsert·addModule뿐이다. `moves[].effects`에는 `movePiece`가 있지만 그것은 기물을 **지명**하고, 사다리가 옮겨야 하는 것은 *방금 도착한 말*이다(동적 해결). 부루마불도 칸 소유·임대료가 남는다. **이 증분이 확실히 여는 것은 '굴려서 트랙을 달려 먼저 닿으면 이기는 게임'과 '도착한 칸이 보상을 주는 그 변형'이다.** 상용 완제품 이름으로 성과를 적으면 그 이름이 약속이 된다 — 그래서 여기 적어 둔다.

#### 프로브

`Roll-and-Move Race (studio rulebook)` — 실측에서 막힌 그 룰북이다. **정확히 `move:trackMove` 하나로 막힌다**(나머지는 전부 지원). 상용 완제품이 아니라 **장르의 가장 단순한 형태**를 등재한 것이 핵심이다: 부루마불을 등재했다면 `nodeEffects` 확대까지 함께 막혀 §4.1의 프로브 규율(한 셀 격리)을 어겼을 것이고, 갭도 흐려졌을 것이다.

#### 같은 측정이 드러낸 것 — 이 증분 밖

| 셀 | 처분 | 사유 |
|---|---|---|
| `board:trackBranch` | **보류** | 분기에서는 n칸 전진이 유일하지 않아 legalMoves가 경로마다 갈라진다. 비용 대비 2종(인생게임·윷놀이) |
| ~~되돌림(잡으면 출발로)~~ | **판정 완료·채움 완료(2026-08-26, §6.14)** — 판정 결과 **셀 신설**이다 | 동적 해결이 **둘**(누구를·어디로)이라 `removePiece:lastMoved`(하나) 선례가 그대로 안 간다. 확대/신설 경계 — 루도·백개먼이 필요해질 때 판정 |
| `move:stack`(업기)·`move:bearOff` | **반려** | §4 심사 미달(각 1종) |
| 셰딩 게임(`matchDiscard`·`emptyHand`) | **측정 완료(§6.14) — 착수 판단 대기** | 우노·원카드·마카오·훌라가 한 장르인데 표본이 1종으로 셌다 — **표본 결함**이지 저순위가 아니다. **측정 결과(§6.14):** 6종을 등재해 재니 `emptyHand` 차단 7·`matchDiscard` 차단 5인데 **둘 중 어느 하나만으로는 열리는 게임이 0**이고, 정직하게 보면 우노·원카드·크레이지 에이트·마카오는 같은 게임의 변형이라 5종으로 세면 과대계상이다. 환원 불가능한 것은 **공유 버림더미의 맨 위 카드**와 **카드의 매칭 가능한 속성** 둘이라 셀 하나가 아니라 축 하나에 가깝다. 확인된 결여는 실재한다: `play`는 손패의 아무 카드나 내고(버림더미 매칭 조건 없음), `pileLimit`은 더미 높이지 손패 소진이 아니다 |

> **정직 기록:** 대중 10종 표본은 **내가 고른 것**이고, 랭킹 표본의 편향을 지적하면서 같은 방식으로 만들어졌다. 방어는 하나뿐이다 — 프로브만은 내가 고르지 않았다. 실측에서 실제로 막힌 룰북이다. 표본의 대표성은 스튜디오에 룰북이 쌓이면 그 데이터로 교체한다.

#### 채움 완료 (2026-08-26) — 픽스처 `roll-and-move-race`·`roll-and-move-loop`

**두 수로 갈랐다.** `roll`이 거리를 `pending`에 넣고 턴을 유지하면, `trackMove`가 그 거리를 쓴다. 한 수로 묶으면 굴리기 *전에* 말을 고르게 되어 파치지가 틀어지고, 무엇보다 **선택이 열거되지 않는다** — 갈라 두면 굴림 뒤 합법수가 정확히 "이 거리로 걸을 수 있는 말들"이 되어 B4가 그대로 성립한다.

리플레이는 손으로 짠 수순이 아니라 **엔진 자기대국**이다(결정론적 정책: 언제나 첫 합법수). 그 자기대국이 즉시 설계 결함 하나를 잡았다: **출발한 자리에 도착하는 것이 두 가지 뜻**이라는 것. 유한 트랙에서는 종점에 선 말이 갈 곳이 없다는 뜻이라 제외해야 하지만, **순환 트랙에서는 한 바퀴**이고 그것은 진짜 이동이다. 처음 구현은 둘을 같이 배제했고, 여섯 칸 트랙에서 6이 나오는 순간 굴림은 이미 소진됐는데 갈 곳이 없어 **교착**했다. 리플레이 13·17번 명령에 그 한 바퀴가 박혀 있다.

같은 리플레이의 두 번째 실증: **A는 0점으로 끝난다.** s2·s4에 한 번도 서지 못했기 때문이다 — 보상은 칸에 딸린 것이지 턴에 딸린 것이 아니며, 이번 증분 전까지 그 칸에 기물을 놓을 수 있는 규칙은 `place`뿐이었다.

초과 굴림은 **종점에서 멈춘다**(clamp). 거부하면 말이 종점에 가까울수록 움직일 수 없어 경주가 이기기 직전에 얼어붙는다. 정확 도달 규칙(루도)은 이 증분 밖이며, 필요해질 때 옵션으로 확대한다.

참조 검사기가 두 자리를 강제했다 — **보드에 없는 노드로 깐 트랙**과 **닿을 수 없는 목표 노드**. 후자는 무증상이다: 경주가 그냥 끝나지 않는다(규칙 없는 kind로의 transform과 같은 종류의 실패).

측정: **99/101, 조사 16/16 표현 가능**, 프로브가 COVERED로 전환됐다 — 채움이 그것을 유발한 실례에 실제로 닿았다는 확인이다.

---

### 6.14 `move:hitReturn` — 접촉의 세 번째 결말 (2026-08-26)

§6.13이 "판정 대기"로 남긴 것이다. 그때 확대로 분류했다가 **성급했다고 정정**했고, 이번에 §3.2로 마저 판정했다.

#### 판정 — 셀 신설

포획의 결말은 지금까지 둘이었다. `capture:"replace"`는 점유자를 **없애고**, `capture:"byRank"`는 둘을 **비교한다**(§6.11). 되돌림은 셋째다: 말은 잡히지도 비교되지도 않고 **걸어온 진행을 잃는다.** 판 위의 기물 수는 그대로다.

확대로 볼 수 없는 이유는 목적지에 있다. `movePiece`는 기물을 **지명**하고(캐슬링의 룩), `removePiece:"lastMoved"`는 동적으로 고르되 **없앤다**. 되돌림은 동적으로 고르고 **옮기는데**, 그 목적지가 규칙에 적힌 노드가 아니라 **그 말의 정의가 놓아둔 자리**다 — 정의를 거슬러 읽는 첫 목적지다. `byRank`가 "비교로 결정되는 첫 포획"이라 셀이 된 것과 같은 지위다.

§4 심사: 루도·파치지·백개먼·윷놀이 — 넉넉히 통과.

#### 데이터가 이것을 먼저 가리켰다

셰딩 게임군(우노·원카드·크레이지 에이트·마카오·도둑잡기·훌라)을 함께 등재해 재보니:

| 셀 | 차단 | **단독 채움 시 열리는 게임** | 비용 |
|---|---|---|---|
| `winPrimitive:emptyHand` | 7 | **0** | 매우 낮음 |
| `move:matchDiscard` | 5 | **0** | 중간 |
| **`move:hitReturn`** | 3 | **1 (루도·파치지)** | **낮음** |

차단 수 1위는 `emptyHand`인데 단독으로는 아무것도 열지 못한다. 그리고 **표본을 정직하게 보면 셰딩 넷은 사실상 같은 게임의 변형이다** — 5게임으로 세는 것은 §6.13이 경계한 과대계상의 반대편 오류다. 낮은 비용으로 실제 게임을 여는 `hitReturn`이 먼저다.

셰딩은 별도로 크다: `matchDiscard`의 환원 불가능한 것은 **공유 버림더미의 맨 위 카드**와 **카드의 매칭 가능한 속성**이다. `sequence`는 스칼라(`stackTop`)라 맨 위 *카드*를 모르고, `discard`는 플레이어별이며, `cards[]`에는 색·무늬 같은 속성 개념이 아예 없다(cost·points·bonus·value·requires·effects뿐). 셀 하나가 아니라 축 하나에 가깝다 — 별도 증분으로 둔다.

#### 픽스처 `ludo-mini` — 리플레이가 셀 자체다

여덟 칸 순환 트랙에서 B는 목표까지 세 걸음, A는 일곱 걸음 떨어져 시작한다. **거리만으로는 B가 이긴다.** 13번 명령에서 a1이 s6에 올라서고, 목표를 한 칸 앞두고 있던 b1이 s4로 간다 — 트랙의 0번이 아니라 **자기 `pieces[]` 항목이 이름 붙인 자리**다. A가 이기는 유일한 길이 그것이었다.

참조 검사 1건 추가: `hitReturn`이 `trackMove` 아닌 규칙에 붙으면 **아무 일도 하지 않는다.** 조용한 무동작은 "규칙이 들어 있다"로 읽힌다.

돌연변이 검증에서 테스트 하나가 부족한 것이 드러났다 — 코드는 "예비에서 시작한 말은 예비로 돌아간다"고 적어 놓고 그 분기를 아무도 밟지 않았다(모든 픽스처 기물이 시작 노드를 갖는다). 주장했으면 검증한다.

