# 인기 보드게임 커버리지 감사 · 업데이트 체계 (v1.0)

> **목적:** 매트릭스가 *실제로 인기 있는 게임*을 얼마나 표현할 수 있는지 측정하고, 다음에 채울 셀을 **의견이 아니라 데이터로** 정한다.
> **산출물 3종:** ① 조사 데이터 [`game-survey.json`](./game-survey.json) ② 자동 리포트 [`tools/coverage.ts`](../tools/coverage.ts) (`npm run coverage`) ③ 무결성 테스트 [`test/survey.test.ts`](../test/survey.test.ts).
> **상위 문맥:** [요소 매트릭스](./boardgame-element-matrix-v1.0.md) §4(거버넌스)의 "셀을 채우는 규칙"을 **실행 가능한 절차**로 구체화한 문서.

---

## 0. 데이터 출처와 그 한계 (먼저 밝힘)

**BGG 실시간 순위를 이 세션에서 가져오지 못했다.** `boardgamegeek.com`(브라우즈 페이지·공개 XML API 모두)과 `en.wikipedia.org`는 본 실행 환경의 네트워크 정책에서 **거부(HTTP 403, 프록시 정책 차단)** 된다. `curl`·WebFetch 모두 동일하게 막혔다.

따라서 순위는 **웹 검색 결과 스니펫**에서 확보했고, 그 한계는 다음과 같다:

| 항목 | 상태 |
|------|------|
| 1~4위 (Brass: Birmingham, Pandemic Legacy S1, Ark Nova, Gloomhaven) | 검색 스니펫이 BGG 순위로 인용 — 2025년 중반 기준 |
| 6~9위 (Dune: Imperium, Twilight Imperium 4e, War of the Ring 2e, Terraforming Mars) | 동일 |
| **5위** | **확인 실패 — 조사에서 제외** |
| 정확한 현재 순위 | **미검증.** 순위는 수시로 바뀐다 |

> **중요:** 이 조사의 가치는 *순위*가 아니라 **메커니즘 매핑**에 있다. 순위가 한두 계단 바뀌어도 "이 게임을 표현하려면 어떤 셀이 필요한가"는 그대로다. 순위는 조사 대상 선정 기준일 뿐이다.
> **갱신 시:** BGG 접근이 허용되는 환경에서 순위를 다시 받아 `game-survey.json`의 `rank`/`name`/`year`를 갱신하고 §3 절차로 `requires`를 재도출한다.

---

## 1. 방법론

1. **조사 대상 선정** — 대표 순위(BGG)의 상위 게임.
2. **셀 분해** — 각 게임을 매트릭스 축의 `axis:option` 집합으로 분해한다. 게임의 *모든* 세부 규칙이 아니라 **그 게임을 그 게임답게 만드는 능력**만 적는다(축소 원칙 — 픽스처를 만들 때와 동일한 기준).
3. **미분류 메커니즘 등재** — 분해 중 어휘에 없는 메커니즘이 나오면 **`deferred`로 어휘에 추가**한다. "분류돼 있으나 미구현"이 매트릭스의 정상 상태이며, 이것이 곧 갭의 표현이다.
4. **자동 조인** — `npm run coverage`가 조사×어휘를 조인해 리포트를 낸다.
5. **교정 대조군(control)** — 이미 구현된 게임(**Splendor**)을 조사에 포함한다. 방법론이 건전하면 반드시 `COVERED`로 나와야 하며, 이는 테스트로 강제된다. 대조군이 깨지면 순위표가 아니라 **분해 기준이 흔들린 것**이다.

---

## 2. 감사 결과

> **주의:** 아래 §2.1의 표는 **최초 감사(2026-07-27) 시점의 기록**이며, 그 직후 1순위 셀이 구현되어 수치가 바뀌었다. 현재 수치는 언제나 `npm run coverage`가 정본이다. 변화 이력은 §2.4.

### 2.1 최초 감사 — 로드맵의 근거 (2026-07-27)

```
Cells implemented : 51/119 (43%)
Surveyed games    : 1/9 expressible today   (Splendor — 대조군)
```

| 차단 게임 수 | 셀 | 막고 있는 게임 |
|:---:|------|----------------|
| **6** | `flow:round` | Brass, Ark Nova, Dune, TI4, WotR, Terraforming Mars |
| **5** | `interaction:variablePlayerPowers` | Pandemic Legacy, Gloomhaven, TI4, WotR, Terraforming Mars |
| **5** | `winPrimitive:objectivePoints` | Ark Nova, Dune, TI4, WotR, Terraforming Mars |
| 3 | `board:area` | Pandemic Legacy, TI4, WotR |
| 3 | `economy:production` | Brass, TI4, Terraforming Mars |
| 3 | `move:cardDriven` | Brass, Ark Nova, Terraforming Mars |
| 3 | `pieceKind:tile` | Brass, Ark Nova, Terraforming Mars |
| 3 | `winPrimitive:mostAtEnd` | Brass, Dune, Terraforming Mars |

### 2.2 이 숫자가 말하는 것

- **`flow:round`가 단일 최대 병목이다.** 조사 대상 랭킹 게임 8개 중 6개를 막는다. 지금까지 구현한 15개 픽스처가 전부 "한 수 두면 턴 넘김" 구조였기 때문에 라운드 개념이 필요 없었으나, **현대 유로게임은 거의 전부 라운드/페이즈 구조**다. 비용 대비 효과가 가장 큰 다음 셀.
- **`winPrimitive:objectivePoints` + `mostAtEnd`가 함께 8게임 중 6개를 막는다.** 현 승리 프리미티브 12종은 전부 *즉시 종료형*(외통·정렬·임계 도달)인데, 유로게임의 지배적 종료 방식은 **"종료 조건 발동 → 최종 점수 집계 → 최다 득점자 승"** 이다. 이 계열이 통째로 비어 있다는 것이 감사의 핵심 발견이다.
- **`interaction:variablePlayerPowers`(플레이어별 상이 능력)가 5게임을 막는다.** 이는 축 B(기물 속성 `Stats`+`Tags`)의 플레이어 단위 확장으로, 이미 확보한 모델의 자연스러운 연장선이다.
- **Tier 구분의 재확인:** 조사 대상 중 표현 가능한 것은 대조군 Splendor뿐이다. 이는 실패가 아니라 **예상된 결과**다 — 지금까지의 로드맵은 [매트릭스 §2](./boardgame-element-matrix-v1.0.md)의 3-Tier 능력 모델을 따라 Tier 1~3의 *능력 축*을 채우는 데 집중했고, BGG 상위권은 정의상 그보다 무거운 게임들이다. 이 감사는 그 다음 단계(무게 있는 유로게임)로 가는 좌표를 준다.

### 2.3 권고 순서

차단 수와 구현 비용을 함께 고려한 순서:

1. **`flow:round` + `flow:phase`** — 6게임 차단, 기존 `turnIndex` 위의 얕은 확장.
2. **`winPrimitive:mostAtEnd` + `objectivePoints` + `endTrigger`** — 6게임 차단. "종료 트리거 → 최종 집계 → 비교"라는 새 승리 *계열*을 연다.
3. **`interaction:variablePlayerPowers`** — 5게임 차단, 기존 Stats/Tags 모델의 연장.
4. **`board:area`** — 3게임 차단. `nodeGraph`로 이미 표현 가능하나 영역 인접·통제 의미론이 별도로 필요한지 판정 필요.
5. 이후 `economy:production` · `move:cardDriven` · `pieceKind:tile`(각 3게임).

> **주의:** 이 순서는 **다음 증분의 자동 지시가 아니다.** 매트릭스 §4의 심사 기준(“2개 이상 게임에서 쓰이는 범용 요소인가?”)은 여전히 적용되며, 위 셀은 모두 3게임 이상이라 그 기준을 통과한다. 다만 *언제* 착수할지는 제품 우선순위(스튜디오·런타임 일정)와 함께 판단할 사안이다.
>
> **⚠️ 이 절은 §2.5로 소진되었다.** 1~3번은 구현 완료, 나머지는 보류 결정. 아래 §2.5가 현재 상태다.

### 2.5 현재 상태 — 롱테일 보류 (2026-07-27)

1·2·3번(라운드/종료집계, 목표점수, 비대칭 능력)을 채운 뒤 **최대 차단 수가 5에서 3으로 떨어지면서 감사가 단일 1순위를 지목하지 못하게 되었다**(3게임 차단 4개 동률). 우선순위가 데이터에서 나오지 않는 구간이므로 **총괄 판단으로 셀 확장을 보류**한다.

- 분류·라우팅(무엇을 보류하고 무엇이 축 L 대상인지)은 [매트릭스 §6.1](./boardgame-element-matrix-v1.0.md) 참조.
- **`board:area`는 판정 완료** — `nodeGraph`로 표현하며 별개 셀이 아니다([§6.2](./boardgame-element-matrix-v1.0.md)). 어휘에서 제거하고 조사를 정정했다(정정 사유는 `game-survey.json`의 `provenance.corrections`).

**재개 조건(G-CELL):** ① 특정 게임/장르를 실제로 출시 목표에 넣어 그 게임의 잔여 셀이 곧 요구사항이 되는 경우, ② 조사 대상을 갱신해 특정 셀의 차단 수가 다시 뚜렷하게 올라가는 경우, ③ 스튜디오·런타임이 특정 능력을 요구하는 경우. **그 전까지 이 체계는 "측정"만 하고 "지시"하지 않는다.**

### 2.6 G-CELL ① 발동 — 반지전쟁 완주 (2026-07-31)

보류 상태에서 **재개 조건 ①이 성립했다**: 반지전쟁이 잔여 2셀로 표현에 가장 근접해 있었고, 한 게임을 끝까지 표현해 보는 것 자체가 **체계의 종단(end-to-end) 검증**이 된다. 롱테일 전체를 훑는 대신 *한 게임의 잔여분*만 좁게 채우는 증분이므로 보류 결정과 충돌하지 않는다.

1. **`setup:asymmetric` — 구현하지 않고 제거.** §3.2 2단계(“기존 셀로 표현 가능한지 먼저 확인”)를 적용하니 중복이었다. 2→1셀.
2. **`randomness:actionDice` — 구현.** 남은 하나. 무작위가 *결과*가 아니라 **선택지**를 흔드는 첫 셀이다(피그의 `seededDice`는 굴림 값이 곧 결과, 여기서는 굴린 면이 합법수 열거를 게이팅).

**결과: 반지전쟁 `COVERED`.** 2셀 중 하나는 판정으로 사라지고 하나만 실제 구현이 필요했다 — §6.2가 남긴 “먼저 확인한다”는 절차가 **다음 증분에서 곧바로 구현 비용을 절반으로 줄인 것**이다.

**보류 상태는 유지된다.** 잔여 최대 차단은 여전히 3게임 동률이며, 감사는 여전히 단일 1순위를 지목하지 못한다. 다음 재개도 같은 방식으로 **명시적 근거를 밝힌 뒤** 착수한다.

### 2.7 잔여 차단 셀 전수 재심사 (2026-07-31)

§6.2(`board:area`)와 §6.3(`setup:asymmetric`)이 연속으로 같은 결론에 도달했다 — **차단 셀이라 적혀 있던 것이 실은 셀이 아니었다.** 두 번 연속이면 우연이 아니라 조사 데이터의 **계통 오류**다. 그래서 §3.2 2단계를 신규 등재가 아니라 **이미 등재된 잔여 차단 셀 전부에 소급 적용**했다.

- **5셀 제거**(중복): `board:network` · `economy:incomeTrack` · `economy:influenceTrack` · `pieceKind:tile`+`move:tilePlace` · `winPrimitive:cooperative`.
- **1셀 신설**: `winPrimitive:adjacencyScoring` — `pieceKind:tile`이 감추고 있던 진짜 능력.
- 판정 근거와 **남은 셀 각각을 구별하는 단 하나의 능력** 목록은 [매트릭스 §6.4](./boardgame-element-matrix-v1.0.md).

**원인 진단:** 조사 단계에서 **게임 소개문의 용어를 그대로 셀 이름으로 옮긴 것**이 오류의 출처다("네트워크 빌딩"·"타일 배치"·"협력 게임"은 마케팅 어휘지 요소가 아니다). §1 방법론 2단계의 "그 게임을 그 게임답게 만드는 능력만 적는다"는 기준을, **그 능력을 기존 셀 조합으로 적을 수 없을 때만 새 이름을 붙인다**로 강화한다.

**주의:** 제거는 커버리지 수치를 좋아 보이게 하는 방향이므로, **실증 픽스처를 댈 수 있을 때만** 한다(§6.4 표의 마지막 열). 이 재심사로 플레이 가능해진 게임은 없다 — 갭의 *이름*만 정확해졌다.

### 2.8 보류 해제 — 데이터가 다시 1순위를 지목한다 (2026-07-31)

보류의 전제는 “**차단 수 3게임 동률 4개** — 우선순위가 데이터에서 나오지 않는다”였다(§2.5). §2.7의 재심사가 그 동률을 **2개**(`economy:production`·`move:cardDriven`)로 줄였고, 그중 하나를 채우자 전제가 완전히 해소됐다.

- **`economy:production` 구현** — 라운드 경계마다 보유한 `from`만큼 `resource`를 지급한다(픽스처 `terraforming-mars-mini`). **행동 없이 상태에서 산출이 나오는 첫 셀**이며, 훅은 `flow:round`가 이미 열어둔 라운드 경계를 재사용한다(행동 주사위 재굴림과 같은 지점).
- **결과: `move:cardDriven`이 단독 1순위(3게임 — Brass·아크노바·테라포밍 마스).** 동률이 아니므로 **감사가 다시 "지시"할 수 있는 상태**다.

**다음 셀은 `move:cardDriven`이며, 이것은 앞선 셀들과 성격이 다르다.** 카드가 *효과를 실행*한다는 것은 곧 **효과 DSL**을 정의한다는 뜻이고, 효과를 게임별 코드로 넣는 순간 위장된 `ChessManager`(B2 위반)가 된다. 즉 이 셀은 "한 셀 더 채우기"가 아니라 **축 F(Trigger→Condition→Action)의 본체를 여는 작업**이며, 축 L(특수 규칙)이 기다리고 있는 것도 정확히 같은 기계다. 착수 전에 효과 어휘의 범위를 먼저 정해야 한다.

### 2.9 단독 1순위 소진 — 카드 효과 (2026-07-31)

§2.8이 지목한 단독 1순위 `move:cardDriven`을 구현했다(픽스처 `ark-nova-mini`). **효과를 데이터로 싣고 엔진은 `op`로만 분기한다**(`cards[].effects`), 카드 id는 엔진 코드에 등장하지 않는다(B2).

**범위를 분명히 해 둔다 — 이 셀은 어휘가 아니라 메커니즘을 주장한다.** 현재 `op`는 2종(`gain`·`score`)이다. 실제 Brass·테라포밍 마스의 카드는 이보다 훨씬 많은 일을 하지만, 늘어나야 하는 것은 **`op` 어휘**지 엔진의 게임 지식이 아니다. 새 상태를 건드리는 효과(기물 배치·보드 변형)는 그 상태를 소유한 별개 셀의 문제다. 이 구분을 잃으면 효과 DSL이 곧 위장된 게임별 코드가 된다.

**측정 결과: 3게임 차단 셀 전멸(최대 2게임), Brass·아크 노바가 각 1셀만 남김.** 감사는 다시 동률 구간(2게임 차단 5개)이지만, 이번에는 **G-CELL ①이 두 게임에 대해 성립**한다:

| 게임 | 잔여 | 그 셀의 실체 |
|---|---|---|
| Brass: Birmingham | `move:build` | §6.4 재개념화 — `build`라는 동사가 아니라 **범용 `moves[].cost`**(현재 `buy`에만 있는 비용 지불을 임의 행동으로 일반화) |
| Ark Nova | `winPrimitive:adjacencyScoring` | 놓인 것이 **무엇에 인접했는지**로 점수를 매기는 프리미티브 |

둘 다 한 셀이므로 다음 증분의 선택지는 데이터가 아니라 **어느 것이 더 범용인가**로 판단한다. `moves[].cost`가 더 범용이다 — `build`뿐 아니라 `place`·`play`·`step` 어디에도 붙고, `move:workerPlace`·`move:deckBuild`의 잔여분과도 겹친다.

### 2.10 브래스 완주 — 일반화로 채운 셀 (2026-07-31)

§2.9가 남긴 두 개의 1셀 게임 중 **더 범용인 쪽을 골랐다.** `move:build`는 §6.4에서 이미 "`build`라는 동사가 아니라 범용 `moves[].cost`"로 재개념화돼 있었고, 그 판단대로 구현했다 — `buy`에만 있던 비용 지불을 임의 행동으로 올린 필드 하나. 새 동사도, 새 상태도 없다.

- **결과: 브래스 `COVERED`.** BGG 1위 게임이 표현 가능해졌고, 조사 대상 표현 가능 게임이 2/9 → **3/9**.
- **파급:** 같은 `cost` 필드가 `move:workerPlace`(비용 있는 배치)·`move:deckBuild`(비용 있는 구매)의 잔여분에도 그대로 쓰인다. **한 셀을 채우며 다음 두 셀의 절반을 미리 채운 셈**이며, 이것이 §6.4가 "이름이 아니라 결여된 능력으로 다시 적는" 작업을 한 이유다.

**다음: `winPrimitive:adjacencyScoring`(2게임 — 아크 노바·테라포밍 마스).** 아크 노바는 이 한 셀만 남았고, 이 셀은 §2.7에서 `pieceKind:tile`을 지우며 그 자리에 등재한 바로 그 능력이다. 즉 **재심사가 이름을 바로잡은 셀을 이제 실제로 구현하는** 순서다.

### 2.11 아크 노바 완주 — 재심사가 지목한 셀을 구현 (2026-07-31)

§2.10이 남긴 다음 목표를 그대로 채웠다. `winPrimitive:adjacencyScoring`은 **§2.7의 재심사가 `pieceKind:tile`을 지우면서 "타일이 감추고 있던 진짜 능력"으로 등재한 셀**이다. 즉 이 증분은 재심사의 사후 검증이기도 하다 — 이름을 바로잡은 자리에 실제로 구현할 것이 있었는가? 있었다.

- **개수형 목표 프리미티브.** 지금까지 목표 집계는 전부 "조건이 참이면 점수 1회"였다. 인접 채점은 **쌍의 개수만큼** 지급한다. 반대로 진리값이 없으므로 `winConditions`에는 쓸 수 없으며, 타입과 스키마가 그 구분을 강제한다(조용히 항상 거짓이 되는 함정 방지).
- **결과: 아크 노바 `COVERED`.** 조사 대상 표현 가능 게임 3/9 → **4/9**(브래스 #1·아크 노바 #3·반지전쟁 #8·스플렌더).

**남은 근접자와 그 실체:**

| 게임 | 잔여 | 실체 |
|---|---|---|
| 테라포밍 마스 | `flow:phase` · `move:draft` | 턴 내 단계별 허용 행동 / 손패 회전 |
| 두네: 임페리움 | `move:workerPlace` · `move:deckBuild` | §6.4 분해대로 **둘 다 `moves[].cost` + 나머지 절반**(라운드 경계 일괄 회수 / 구매물의 목적지 지정) |

두네 쪽이 더 싸다 — 두 셀 모두 이미 있는 `cost` 위에 각각 한 조각만 얹으면 된다.

### 2.12 듄 완주 — 분해가 예측한 대로 (2026-07-31)

§2.11이 "두네 쪽이 더 싸다"고 적은 근거는 §6.4의 분해였다 — 두 셀 모두 **`moves[].cost` + 나머지 절반**. 실제로 그랬다:

| 셀 | 이미 있던 것 | 실제로 추가한 것 |
|---|---|---|
| `move:workerPlace` | `place`(점유가 곧 차단) + `cost` | `nodeEffects`(칸의 보상) · `recall`(라운드 경계 회수) |
| `move:deckBuild` | `buy`(비용·시장 리필) + 덱 게임의 재셔플 | `into:"discard"` 한 값 |

**분해가 견적서 역할을 했다.** 셀을 "게임이 원한 이름"이 아니라 "결여된 능력"으로 적어두면, 착수 전에 무엇이 남았는지가 이미 적혀 있다. §6.4의 전수 재심사가 되갚은 세 번째 지점이다(첫째는 중복 제거, 둘째는 `adjacencyScoring` 등재).

**결과: 듄 `COVERED`, 조사 대상 5/9.** 남은 게임과 셀:

| 게임 | 잔여 |
|---|---|
| 테라포밍 마스 | `flow:phase` · `move:draft` |
| 팬데믹 레거시 S1 | `flow:actionPoint` · `pieceKind:resourceCube` · `randomness:deckWithInsert` · `setup:campaign` |
| 글룸헤이븐 | `board:hex` · `flow:variableOrder` · `setup:campaign` · `setup:modular` |
| TI4 | `economy:techTree` · `flow:phase` · `flow:variableOrder` · `move:trade` · `setup:modular` |

### 2.13 테라포밍 마스 완주 — 페이즈와 드래프트 (2026-07-31)

- **`flow:phase`** — 라운드를 페이즈 열로 나누고, 각 페이즈가 그때 존재하는 move를 나열한다. 경계 정의가 이 셀의 핵심이다: **한 번 감기면 페이즈가 넘어가고, 페이즈가 다 돌아야 라운드가 끝난다.** 그래야 생산·일꾼 회수·행동 주사위 재굴림이 라운드당 한 번을 유지한다(테스트로 고정). 페이즈를 "라운드의 세분"이 아니라 "라운드를 대체하는 것"으로 잡았다면 앞서 채운 세 셀이 조용히 두 배로 발동했을 것이다.
- **`move:draft`** — `play` + `passHands` 한 줄. 드래프트의 본질은 고르는 행위가 아니라 **안 고른 것이 상대에게 간다**는 사실이고, 그것은 손패 회전이다.

**결과: 테라포밍 마스 `COVERED`, 조사 대상 6/9.** 이로써 조사 대상 중 **네 셀 이상 남은 게임만 남았다** — 팬데믹 레거시·글룸헤이븐·TI4 각 4셀. 이 셋의 잔여는 성격이 다르다: `setup:campaign`(세션 간 상태 영속)·`setup:modular`(플레이 중 자라는 위상)·`flow:variableOrder`(턴 순서가 플레이 중 결정) 같은 **구조적 셀**이 절반이다.

### 2.14 팬데믹 완주 — 축 L 경계의 첫 실측 (2026-07-31)

네 셀을 한 증분에 채웠지만, 주목할 것은 그중 하나다. **`randomness:deckWithInsert`는 §6.1에서 "축 L 후보(예외 성격)"로 분류돼 있었다.** 실제로 구현해 보니 **효과 `op` 하나**였다 — `{op:"deckInsert"}`.

이것이 축 L의 경계에 대한 첫 실측 데이터다: **"트리거+효과"로 보이는 것 중 상당수는, 효과 어휘가 생기고 나면 그냥 효과 하나다.** 축 L이 진짜로 필요한 것은 효과가 아니라 **조건**이 특수한 경우(기물 이력·경로·스크린 카운트 같은 가드)일 가능성이 높다. 축 L 정의를 재개할 때 이 관측을 근거로 삼는다.

나머지 셋도 §6.4의 분해대로였다 — 행동점은 "횟수로 게이팅"(주사위는 "면으로 게이팅"), 큐브는 "기물 종류가 아니라 노드별 수량 누적", 캠페인은 "정의가 이전 상태를 시드로 받는 것".

**결과: 팬데믹 `COVERED`, 조사 대상 7/9.** 남은 둘은 글룸헤이븐(3셀)과 TI4(4셀)이고, 공유 셀이 `setup:modular`·`flow:variableOrder` 둘이라 **실질 잔여는 4셀**이다.

### 2.15 조사 대상 9/9 — 차단 셀 전량 소진 (2026-07-31)

**최초 감사에서 1/9(대조군 스플렌더뿐)였던 것이 9/9가 되었다.** 51/119 → 76/114셀.

이 구간에서 채운 셀은 22개지만, 그중 **7개는 코드가 아니라 판정으로 사라졌다**(§2.7 중복 정리). 실제로 구현한 것 중에서도 새 동사를 만든 경우는 거의 없다 — 일꾼 배치는 `place`+2조각, 덱빌딩은 `buy`+목적지, 드래프트는 `play`+회전, 건설은 `place`+가격이었다. **§6.4가 셀을 "결여된 능력"으로 다시 적어둔 것이 그대로 견적서가 됐다.**

**남은 것과 그 성격:**

| 구분 | 셀 수 | 상태 |
|---|:---:|---|
| 축 L(특수 규칙) 하위 메커니즘 | 16 | **총괄 유보** — 실례를 더 학습한 뒤 정의(§2.L). 다만 §2.14에서 첫 실측이 나왔다: "트리거+효과"처럼 보이던 것이 효과 어휘가 생기니 `op` 하나였다 |
| 조사 대상이 요구하지 않는 롱테일 | 22 | 차단 게임 0. 새 조사 대상이 요구할 때 채운다(§3.4 주기 갱신) |

**즉 감사 체계는 목적을 달성했다.** 다음 확장의 근거는 이제 이 조사가 아니라 **새 조사 대상**(§3.4 분기 갱신)이나 제품 요구에서 나와야 한다.

### 2.16 축 L 해체 — 유보가 답을 만든 사례 (2026-08-01)

축 L 정의는 "실례를 더 학습한 뒤"라는 조건으로 유보돼 있었다(§2.5 무렵). **그 조건이 채워졌다** — 유보 기간에 두 실측이 나왔다: 에피데믹은 축 L 후보였는데 효과 어휘가 생기자 `op` 하나였고(§2.14), 포(cannon)는 특수 규칙이 아니라 `range`급 이동 파라미터였다. 전수 심사 결과 16셀 전부가 기존 축에 착지했고, 총괄 승인으로 축을 해체했다.

- **16 → 8셀**로 재등재(전부 축 E, deferred): 매핑과 근거는 [매트릭스 §6.7](./boardgame-element-matrix-v1.0.md).
- **6:1 압축의 핵심**은 `moveEffects`다 — 트리거 3종 + 효과 3종이 "기물 이동에 조건부 효과" 한 메커니즘이고, op 성장은 셀이 아니라는 §2.9의 범위 판정을 그대로 따른다.
- **상태는 셀이 아니다** — `dicePool`이 `actionDice`에 딸리듯, moved 플래그·lastMove는 그것을 쓰는 셀에 딸려 온다.
- 유보를 풀기 전에 정의부터 하려 했다면 5차원 16셀짜리 축을 구현했을 것이다. **기다렸기 때문에 축 자체가 필요 없다는 답이 나왔다.**

### 2.4 갱신 이력 — 체계의 첫 적용

| 시점 | 조치 | 구현 셀 | 결과 |
|------|------|:---:|------|
| 2026-07-27 | 최초 감사 | 51/119 | `flow:round`가 1순위(6게임 차단)로 도출 |
| 2026-07-27 | **`flow:round` + `roundLimit` + `mostPointsWins` 구현**(픽스처 `sushi-go-mini`) | **55/120** | `flow:round`·`mostAtEnd` 차단 목록에서 **제거**. 조사 대상 **전 게임의 갭 감소**(Brass 8→6, Ark Nova 6→4, Dune 5→4, WotR 6→5, Terraforming Mars 11→8). 차기 1순위가 `variablePlayerPowers`·`objectivePoints`(각 5게임)로 이동 |

| 2026-07-27 | **`interaction:variablePlayerPowers` 구현**(`moves[].players` 필터, 픽스처 `scotland-yard-mini`) | **56/120** | 해당 셀이 차단 목록에서 제거되고 5게임의 갭이 각각 감소. 차기 1순위는 `objectivePoints`(5게임) 단독 |

| 2026-07-27 | **`winPrimitive:objectivePoints` 구현**(`objectives[]` 종료 집계, 픽스처 `azul-mini`) | **57/120** | **5게임 차단 셀 전부 소진 — 최대 차단 수가 5에서 3으로 하락.** Ark Nova·Dune·WotR이 각 3셀만 남김. 롱테일 구간 진입 |

| 2026-07-27 | **`board:area` → `nodeGraph` 판정**(총괄). 어휘에서 중복 옵션 제거 + 조사 3건 정정 — **코드 변경 없음** | 57/**119** | 팬데믹 6→5, TI4 8→7, **반지전쟁 3→2**(표현까지 가장 근접). 잘못된 분해를 바로잡은 것만으로 갭이 줄었다 |
| 2026-07-27 | **롱테일 확장 보류 결정**(총괄) — 코드 변경 없음 | 57/120 | 차단 수가 3으로 평준화되어 감사가 단일 1순위를 지목하지 못하는 구간. 재개 조건은 §2.5 |
| 2026-07-31 | **`setup:asymmetric` 판정**(§3.2 2단계 적용) — 중복 셀로 확인해 어휘에서 제거 + 조사 2건 정정. **코드 변경 없음** | 57/**118** | 비대칭 시작은 `pieces[].owner/kind` + `moves[].players` + `playerRoles`의 조합이며 이미 픽스처 3종이 실증한다([매트릭스 §6.3](./boardgame-element-matrix-v1.0.md#63-setupasymmetric-판정-완료--기존-셀-조합으로-표현-2026-07)). TI4 8→7, **반지전쟁 2→1** |
| 2026-07-31 | **`randomness:actionDice` 구현**(`actionDice` + `moves[].requiresDie`, 픽스처 `war-of-the-ring-mini`) | **58/118** | **반지전쟁 `COVERED` — 조사 대상 랭킹 게임 중 최초.** 표현 가능 게임 1/9(대조군만)→2/9. 재개 조건 **G-CELL ①**(특정 게임을 목표로 삼아 잔여 셀이 요구사항이 된 경우)에 따른 증분 |
| 2026-07-31 | **잔여 차단 셀 전수 재심사**(§3.2 2단계 소급 적용) — 5셀 중복 판정·제거, 1셀 신설(`winPrimitive:adjacencyScoring`). **코드 변경 없음** | 58/**113** | `board:network`·`economy:incomeTrack`·`economy:influenceTrack`·`pieceKind:tile`+`move:tilePlace`·`winPrimitive:cooperative` 제거([매트릭스 §6.4](./boardgame-element-matrix-v1.0.md)). Brass 6→3, 아크노바 3→2, 두네 3→2, 팬데믹 5→4, 글룸헤이븐 5→4, TM 6→5 |
| 2026-07-31 | **`economy:production` 구현**(`production: [{resource, from}]`, 픽스처 `terraforming-mars-mini`) | **59/113** | 3게임 차단 동률이 깨지고 **`move:cardDriven`이 단독 1순위(3게임)** 로 부상 — 보류 이후 처음으로 감사가 다시 단일 1순위를 지목한다(보류의 전제였던 "데이터가 1순위를 못 정한다"가 해소). Brass 3→2, TI4 6→5, TM 5→4 |
| 2026-07-31 | **`move:cardDriven` 구현**(`cards[].effects` — `op`로 분기, 픽스처 `ark-nova-mini`) | **60/113** | **3게임 차단 셀 전멸**(최대 2게임). Brass 2→1(`move:build`만), **아크 노바 2→1**(`adjacencyScoring`만), TM 4→3. 다음은 §2.9 |

| 2026-07-31 | **`move:build` = 범용 `moves[].cost` 구현**(픽스처 `brass-mini`) | **61/113** | **브래스(BGG 1위) `COVERED`** — 조사 대상 3/9 표현 가능. 새 동사 없이 `buy`의 비용 지불을 행동 층위로 일반화했고, 같은 필드가 `workerPlace`·`deckBuild`의 잔여분에도 적용된다. 아크 노바가 1셀로 최근접 |
| 2026-07-31 | **`winPrimitive:adjacencyScoring` 구현**(개수형 목표 프리미티브, 픽스처 `ark-nova-map-mini`) | **62/113** | **아크 노바(BGG 3위) `COVERED`** — 조사 대상 **4/9** 표현 가능. §2.7이 이름을 바로잡으며 등재한 셀을 실제로 구현. TM 3→2 |
| 2026-07-31 | **`move:workerPlace` + `move:deckBuild` 구현**(`nodeEffects`+`recall` / `into:"discard"`, 픽스처 `dune-imperium-mini`·`dune-imperium-deck-mini`) | **64/113** | **듄: 임페리움 `COVERED`** — 조사 대상 **5/9**. 두 셀 모두 새 동사 없이 기존 동사(`place`·`buy`)에 결여분만 얹어 채움 |
| 2026-07-31 | **`flow:phase` + `move:draft` 구현**(`phases[]` / `passHands`, 픽스처 `terraforming-mars-research-mini`·`terraforming-mars-draft-mini`) | **66/113** | **테라포밍 마스 `COVERED`** — 조사 대상 **6/9**. 남은 세 게임(팬데믹·글룸헤이븐·TI4)은 각 4셀 |
| 2026-07-31 | **팬데믹 4셀 구현**(`actionPoints` / `stack`+`pileLimit` / `deckInsert` / `initialState`, 픽스처 `pandemic-mini`·`pandemic-campaign-mini`) | **71/114** | **팬데믹 레거시 `COVERED`** — 조사 대상 **7/9**. 축 L 후보였던 `deckWithInsert`가 효과 `op` 하나로 해결됨. 글룸헤이븐 4→3, TI4는 그대로 4 |
| 2026-07-31 | **글룸헤이븐 3셀 구현**(hex 축좌표 / `turn.orderBy` / `modules`+`addModule`, 픽스처 `gloomhaven-mini`·`gloomhaven-scenario-mini`) | **74/114** | **글룸헤이븐 `COVERED`** — 조사 대상 **8/9**. TI4만 2셀(`techTree`·`trade`) 남음 |
| 2026-07-31 | **TI4 2셀 구현**(`cards[].requires` / `trade` 규칙, 픽스처 `twilight-imperium-mini`) | **76/114** | **TI4 `COVERED` — 조사 대상 9/9 전부 표현 가능.** 감사가 지목한 차단 셀 전량 소진 |
| 2026-07-31 | **롱테일 심사 + 잔여 채움**(`pass`/`priorityPass`/`majority`/`setCollection`/`randomSetup`/`faceDownState`, 픽스처 `go-mini`·`scotland-yard-hidden-mini`·`sushi-go-sets-mini`) | **84/107** | 조사 밖 셀에도 §3.2 2단계 적용(7셀 중복 제거, `board:none` 정정). 남은 23셀은 전부 사유 기록([매트릭스 §6.6](./boardgame-element-matrix-v1.0.md)) — 축 L 16 + 롱테일 7 |
| 2026-08-01 | **축 L 해체 판정**(총괄 승인) — 16셀을 축 E에 8셀로 재등재, 1셀은 이미 지원으로 판정. **코드 변경 없음** | 84/**99** | 판정 근거는 실측 둘: 에피데믹=`op` 하나(§2.14), 포=슬라이드 파라미터. 매핑표는 [매트릭스 §6.7](./boardgame-element-matrix-v1.0.md). 체스·장기 완전판이 "축 정의 대기"에서 셀 채우기 문제로 전환 |
| 2026-08-01 | **`E.screenSlide` 구현**(`StepParams.screens`, 픽스처 `janggi-cannon-mini`) | **85/99** | 축 L 해체 후 첫 채움 — 판정대로 **파라미터 하나**였다. 장기·샹치의 포가 데이터로 성립 |
| 2026-08-01 | **`E.moveEffects` 구현**(`moves[].effects`+`when`, op `transformKind`, 픽스처 `chess-promotion-mini`) | **86/99** | §6.7의 관문 셀 — 효과가 `state.kinds`로 규칙 필터링에 되먹임. 캐슬링·앙파상은 이제 op·가드 어휘 성장 |
| 2026-08-01 | **`E.unmovedOnly` 구현**(`moves[].unmovedOnly` + moved 원장, 픽스처 `chess-double-step-mini`) | **87/99** | 첫 수 전용 규칙 — 더블스텝을 포기하면 경주에서 지는 템포까지 테스트로 실증. 캐슬링의 절반 확보 |
| 2026-08-01 | **`E.lastMoveGuard` 구현**(`lastMoveThrough` + `removePiece:lastMoved`, 픽스처 `chess-en-passant-mini`) | **88/99** | 앙파상 = 직전 두 셀(더블스텝)의 처벌 규칙으로 합성. 창은 lastMove 덮어쓰기로 저절로 닫힘. 축 E 잔여는 `zoneRestricted`·`throughSafety`·`mandatoryCapture`·`chainCapture`·`bid` |
| 2026-08-01 | **잔여 11셀 전수 재검토**(셀 변경 없음) | 88/99 | 채움 예정 4(순서·견적: `zoneRestricted`→캐슬링 증분→체커 정식), 지위 정정 2(`fog` 1순위 철회 — 탁상 실례 부재, `die` 재판정 조건 충족), 분해 판정 1(`solo` = 기록 도전형/오토마형 — 전자는 스키마 제약 하나, 후자는 런타임 소관). [매트릭스 §6.8](./boardgame-element-matrix-v1.0.md) |
| 2026-08-01 | **`E.zoneRestricted` 구현**(`withinNodes` 목적지 필터, 픽스처 `janggi-palace-mini`) | **89/99** | §6.8 견적 그대로 필드 1. 보드는 줄지 않는다 — 이 규칙 하나만 벽에 갇힌다. 리플레이 실증: 열린 보드에서 차 하나는 장을 못 잡지만 여섯 칸 궁성 안에서는 잡는다. 축 E 잔여는 `throughSafety`(캐슬링 증분)·`mandatoryCapture`·`chainCapture`(체커)·`bid` |
| 2026-08-01 | **`E.throughSafety` + `movePiece` op 구현**(캐슬링 증분, 픽스처 `chess-castling-mini`) | **90/99** | 캐슬링 = 데이터: 건너뛰는 벡터([2,0]) + `unmovedOnly`(movePiece가 지명한 룩의 이력 포함) + `throughSafety`(경유 칸 비움·안전 + 출발 칸 안전; 착지는 royal 필터 소관) + `movePiece` op(한 명령, 두 기물). 위협 투사는 forAttack 모드로 재귀 차단. 리플레이 실증: 경유 칸 엄호가 킹에게 폰 템포 하나를 강요하고, 엄호가 떠나는 순간 캐슬링이 그 템포를 되찾아 룩 경주를 정확히 한 수 차로 이긴다. §4 미달(캐슬링 단독) 정직 기록 유지. 축 E 잔여는 `mandatoryCapture`·`chainCapture`(체커)·`bid` |
| 2026-08-01 | **`E.mandatoryCapture` + `E.chainCapture` 구현**(체커 정식, 픽스처 `checkers-forced-mini`) | **92/99** | 강제 포획 = 정의 수준 합법수 필터 1(royal 필터와 동형·동거). 연쇄 = chained 원장 + 조건부 턴 유지(피그 roll의 무조건부 선례를 조건부로; 유지 여부는 규칙이 아니라 보드가 정한다). 리플레이 실증 = 투포원 샷: B는 조용한 수 둘을 두고도 미끼를 거절할 합법수가 없고, 강제 점프가 B의 말을 헌터의 점프 칸으로 끌어오며, 연쇄가 한 턴에 두 점을 걷는다. **§6.8 로드맵 소진 — Phase 3a DoD 규칙 능력 조건 닫힘.** 잔여 7셀 전부 트리거 대기 |
| 2026-08-01 | **완전판 체스 데이터 검증**(`fixtures/chess` — 셀 변경 없음, 데이터 작업) | 92/99 | 8×8 전체 32기물·전 규칙이 순수 어휘. 골든 리플레이 = 레티–타르타코베르 1910(퀸사이드 캐슬링·퀸 희생·더블 체크·11수 메이트). 측정: 오프닝 합법수 정확히 20, Qd8+ 후 흑 1수(강제), 더블 체크 후 2수. 퀸사이드 b1 = `requiresEmpty` 가드 설정(§6.7 (제거) 행의 잔여분 처리, 셀 아님). 정직 축소: 자동 퀸 프로모션 |
| 2026-08-01 | **완전판 장기 데이터 검증**(`fixtures/janggi`) + **`E.legBlock` 등재·구현**(`params.through`) | **93/100** | 마·상의 멱 = 벡터별 다리 칸(장기·샹치 2게임 2기물종 — §4 통과로 정식 셀). 궁성 대각선 = zoneRestricted 재적용(대각 규칙의 withinNodes를 선이 지나는 5점으로). 포 동종 제약 = 가드 설정 2(screenNotKinds/captureNotKinds, 셀 아님). 초기 국면 측정: 포 합법수 0·상 0(실제 장기), 백 31수. 리플레이 = 25플라이 구성 외통 — 두 사 모두 외통 졸을 잡을 수 없다(잡는 자가 포 배터리의 새 다리가 된다; royal 필터 증명). 정직 축소: 빅장·점수제 범위 밖 |
| 2026-08-02 | **`K.solo` 채움 — 스키마 완화 하나, 엔진 무변경**(픽스처 `terraforming-mars-solo-mini`) | **98/100 — v1 종착** | §6.8 분해 판정의 실증: 기록 도전형 솔로의 결여는 능력이 아니라 `players` 최소 2 제약이었다(minItems→1이 증분의 전부). 시계=roundLimit, 도전=threshold, 1인에서는 매 턴=라운드(production이 세대처럼 수마다 지급), 패배=winner null 종료(수여할 상대가 없다). 트리거 = 스튜디오 PreviewPlayer 실존(G-CELL ③). 오토마형은 런타임 소관 유지. **잔여 deferred는 free·realTime 2개 — 갭 아닌 상시 제외** |
| 2026-08-02 | **`E.captureByRank` 구현 — 비교로 결정되는 첫 포획**(`capture:"byRank"` + `ranks`, 픽스처 `stratego-contact-mini`) | **97/100** | 접촉 = 두 실효 kind의 계급 비교: 승자만 전진, 패자는 제자리 사망(수비자 부동), 동급은 동반 제거(목적지가 비는 유일한 포획). 합법성은 계급과 무관 — 이길 수 없는 돌격도 합법이며 hiddenKind와 합성되면 그게 게임이다(죽으면서 배운다). 정직 축소: 스칼라 계급은 순환 예외(스파이·공병) 불표현, 폭탄 미등장. **측정: 15/15 전 조사 게임 표현 가능, 차단 셀 0 — 감사 도입 이래 첫 빈 차단 목록** |
| 2026-08-02 | **잔여 유보 2셀 판정 — 하나는 교체, 하나는 해체**(`stratego-mini`·`dead-of-winter-mini`) | **96/100** | ① `information:fog` **제거** → `information:hiddenKind` 신설·구현(`kindVisibility` — view()가 비소유 kind를 가리고 규칙은 참값으로 판정). 스트라테고가 감추는 것은 공간이 아니라 정체였다. 잔여 갭은 접촉 판정으로 좁혀져 **`move:captureByRank` 신설(deferred)** — 프로브가 등재 전보다 날카로운 갭을 가리킨다. ② `interaction:semiCoop` **해체** — 반협력은 양식이 아니라 `objectives[].player` 필드 하나다. 픽스처가 필드를 격리한다: 필드를 떼면 **승자가 뒤집힌다**(A 8:5 → 8:10 B). 첫 픽스처는 두 개인 목표를 같은 프리미티브로 둬 격리에 실패했고 재설계했다. [매트릭스 §6.9·§6.10](./boardgame-element-matrix-v1.0.md) |
| 2026-08-02 | **`E.bid` 구현 — 경매**(`auction` + `bid` 규칙, 픽스처 `modern-art-mini`) | **95/100** | §6.8이 총괄 몫으로 남겼던 하위 형태 판정을 §3.2로 수행: 네 형태의 차이가 전부 기존 축(G 정보·D 흐름)에 있고, 공유하는 환원 불가능한 것은 **플레이어가 이름 붙이는 수량** 하나 — 다른 모든 명령의 payload는 규칙이 정한 집합에서의 선택이다. 따라서 셀은 하나, 하위 형태는 bid×(G,D). 열거 가능성 유지(현재가+1~지갑 사다리)로 B4 보존, 낙찰자만 지불(경매≠비용). 부수 소득: **move 축에 deferred가 0이 됐다** — 능력 게이트 테스트가 매번 예시 셀을 잃던 churn을 어휘에서 유도하도록 고쳐 종결. 프로브 2건(모던 아트·파워 그리드) COVERED 전환, 잔여 블로커는 `fog` 1·`semiCoop` 1 |
| 2026-08-02 | **`B.die` 구현 — 주사위가 기물이다**(`diceSetup`, 픽스처 `sagrada-mini`) | **94/100** | §6.8 견적 그대로 능력 하나: setup에서 시드 굴림이 각 기물의 kind가 된다. 이후 엔진은 주사위를 모르고, 굴려진 kind가 기존 필터를 탄다 — 그래서 사그라다의 패턴 규칙이 신규 메커니즘이 아니라 `place`+`kind`+`withinNodes`의 합성이 된다(place가 kind·withinNodes를 받도록 확대: 셀 신설 아님). 참조 검사기가 즉시 판정 하나를 강제했다 — **굴릴 수 있는 면도 실재하는 kind**(프로모션의 transformKind 판정과 동형). 측정 효과: 프로브 2건(사그라다·마르코 폴로)이 COVERED로 전환, 잔여 블로커는 `bid` 2·`fog` 1·`semiCoop` 1 |
| 2026-08-02 | **유보 셀 트리거 등재 — 프로브 6종 조사 추가**(셀 변경 없음, 측정 재가동) | 93/100 | §6.8이 "실례를 조사에 등재할 때 채운다"고 적어둔 바로 그 게임들을 등재했다(임의 확장 아님): 사그라다·마르코 폴로(`pieceKind:die`), 모던 아트·파워 그리드(`move:bid`), 데드 오브 윈터(`interaction:semiCoop`), 스트라테고(`information:fog` — 실제로는 hiddenKind 후보의 증거물). **각 프로브가 정확히 한 셀씩만 막힌다** — 나머지 셀은 전부 이미 지원되므로 매핑이 정직하다는 신호이자, 그 한 셀이 진짜 결여라는 증거다. 측정 결과 `bid` 2건·`die` 2건 동률, `fog`·`semiCoop` 각 1건. 랭킹 게임 9종은 여전히 전부 COVERED이며, 테스트가 두 모집단을 분리해 지킨다(프로브만 막힐 수 있고, 프로브는 자기 셀 하나만 막아야 한다) |
| 2026-08-01 | **참조 무결성 검증 구현**(`engine/references.ts` — 셀 변경 없음, 사양 §3.2 이행) | 93/100 | 스키마는 "문자열이 들어 있다"까지만 말하고, 그 문자열이 **무언가를 가리키는지**는 이 패스만 안다. 잡는 것: 없는 카드 id·없는 move id(phases)·보드 밖 노드(withinNodes/requiresEmpty/nodeEffects)·없는 기물(movePiece)·굴릴 수 없는 주사위 눈·**규칙이 없는 kind로의 transform**(프로모션이 "성공"하고 승격 기물이 합법수 0이 되는 무증상 실패). 오류는 경로별 1행 자연어(스튜디오 린트 입력). 검사기 자체가 판정 2건을 유발: transformKind가 만드는 kind는 실재로 인정(시작 기물엔 없음), `winConditions[].subject`는 **검사 제외** — 협력 승자 라벨("team")과 오타를 구별할 수 없어 거짓 양성 생성기가 된다 |
| 2026-08-01 | **완전판 체커 데이터 검증**(`fixtures/checkers` — 셀 변경 없음, 3부작 완결) | 93/100 | 영국식 8×8 24기물, 전 규칙 어휘. 골든 리플레이 = **엔진 자기대국**(결정론적 탐욕 정책, 78플라이 종국: 포획 21·승격 2·흑 승) — 무인 루프가 완전한 합법 대국을 생산. 오프닝 합법수 정확히 7(실제 체커). 정직 변형 기록: 연쇄 중 승격 시 새 kind 규칙으로 연쇄 지속(정통은 수 종료) |
이 이력이 체계가 의도대로 닫혔음을 보여준다 — **감사가 셀을 지목하고, 구현이 그 셀을 채우고, 재측정이 효과를 수치로 확인했다.** 다음 증분도 같은 경로를 따른다.

---

## 3. 업데이트 절차 (반복 실행)

### 3.1 리포트 실행

```bash
npm run coverage           # 사람이 읽는 리포트
npm run coverage -- --json # 기계 판독용(대시보드·CI 연동)
npm run test               # 조사↔어휘 무결성 검증
```

### 3.2 게임 추가 / 갱신

1. `docs/game-survey.json`의 `games[]`에 항목 추가 — `name`·`year`·`note`(메커니즘 한 줄)·`requires`(`axis:option` 배열). `rank`는 확인된 경우만.
2. **먼저 기존 셀로 표현 가능한지 확인한다.** (`board:area` 사례 — 영역 지도는 `nodeGraph`로 이미 표현된다. 확인 없이 등재하면 중복 셀로 매트릭스가 부풀고 커버리지가 실제보다 나쁘게 나온다.)
3. `requires`에 어휘에 없는 셀을 적으면 → `npm run coverage`가 **UNKNOWN**으로 보고하고 `npm run test`가 **실패**한다. 둘 중 하나를 택한다:
   - 기존 셀로 표현 불가한 **진짜 새 요소**라면 → `schema/element-vocabulary.json`에 **`deferred`로 등재**
   - 오타·중복·기존 셀로 표현 가능이라면 → 조사 수정(정정 사유를 `provenance.corrections`에 기록)
4. `npm run coverage`로 차단 순위 변화를 확인한다.

### 3.3 셀 구현 후

1. 어휘의 해당 옵션을 `deferred` → `supported`로 전환(구현·픽스처·테스트가 실제로 통과한 뒤에만).
2. `npm run coverage` 재실행 → 차단 수가 줄고, 표현 가능 게임이 늘어난다. **이 수치의 개선이 곧 증분의 성과 지표다.**
3. 대조군(Splendor)이 여전히 `COVERED`인지 테스트로 확인 — 회귀 감지.

### 3.4 주기

| 시점 | 할 일 |
|------|------|
| 셀을 채우는 증분마다 | 3.3 실행(어휘 갱신 + 리포트 재확인) |
| 분기 1회 | 순위 재확인, 조사 대상 갱신(§0의 갱신 지침), 신작 반영 |
| 분기 1회 | **기존 차단 셀 재심사** — 3.2의 2단계를 이미 등재된 셀에도 적용한다. 등재는 신규 시점의 판단이고, 이후 채워진 셀이 그것을 중복으로 만들 수 있다(§2.7) |
| 새 장르 착수 전 | 해당 장르 대표작 3종 이상을 조사에 추가해 갭을 먼저 확인 |

> **원칙 재확인:** 이 체계는 "인기 게임을 하나씩 구현한다"가 **아니다.** 매트릭스 §4 그대로 — 게임이 아니라 **셀**을 채우고, 셀이 채워지면 그 셀을 쓰는 모든 게임이 데이터로 성립한다. 조사는 *어느 셀부터* 채울지를 정하는 근거일 뿐이다.

---

## 4. 이번 감사로 어휘에 추가된 셀 (전부 `deferred`)

| 축 | 추가 옵션 | 최초 요구 게임 |
|----|-----------|----------------|
| board | `network` | Brass: Birmingham |
| move | `workerPlace`·`tilePlace`·`build`·`deckBuild`·`cardDriven` | Dune·Ark Nova·Brass·Dune·Brass |
| economy | `production`·`incomeTrack`·`influenceTrack`·`techTree` | Terraforming Mars·Brass·Dune·TI4 |
| setup | `campaign` | Pandemic Legacy·Gloomhaven |
| winPrimitive | `endTrigger`·`objectivePoints` | Ark Nova·TI4 |
| randomness | `actionDice`·`deckWithInsert` | War of the Ring·Pandemic Legacy |
| interaction | `variablePlayerPowers` | Pandemic Legacy 외 4종 |

어휘 규모: **11축 · 119셀**(구현 57 / 분류만 62). `area` 제거 반영. 현재 수치는 `npm run coverage`가 정본.
