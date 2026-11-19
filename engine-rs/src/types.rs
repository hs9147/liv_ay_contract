//! Game Definition + runtime state types (schemaVersion 1.x) — a mirror of
//! `engine/types.ts`. Field names, optionality and JSON shape follow the TypeScript
//! definitions exactly, because the Golden Replay suite compares serialized states.
//!
//! Three-way fields (`lastMove`, `highBidder`, `chained`) distinguish "absent" from
//! "null": the TS engine only creates them when a rule needs them, and a snapshot
//! with the key and one without are different states. They are `Option<Option<T>>`.

use indexmap::IndexMap;
use serde::{Deserialize, Serialize};
use serde_json::Value;

pub type Map<V> = IndexMap<String, V>;
pub type Counts = Map<i64>;

/// Serde helper for absent / null / value fields.
pub(crate) mod tri {
    use serde::{Deserialize, Deserializer, Serialize, Serializer};

    pub fn serialize<S: Serializer, T: Serialize>(v: &Option<Option<T>>, s: S) -> Result<S::Ok, S::Error> {
        match v {
            Some(inner) => inner.serialize(s),
            None => s.serialize_none(),
        }
    }

    pub fn deserialize<'de, D: Deserializer<'de>, T: Deserialize<'de>>(d: D) -> Result<Option<Option<T>>, D::Error> {
        Option::<T>::deserialize(d).map(Some)
    }
}

// ---------------------------------------------------------------- Definition

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(tag = "type")]
pub enum BoardDef {
    #[serde(rename = "nodeGraph")]
    NodeGraph { nodes: Vec<String>, edges: Vec<(String, String)> },
    #[serde(rename = "squareGrid")]
    SquareGrid {
        width: i64,
        height: i64,
        #[serde(default, skip_serializing_if = "Option::is_none")]
        adjacency: Option<Adjacency>,
    },
    #[serde(rename = "hex")]
    Hex { width: i64, height: i64 },
}

impl BoardDef {
    pub fn type_name(&self) -> &'static str {
        match self {
            BoardDef::NodeGraph { .. } => "nodeGraph",
            BoardDef::SquareGrid { .. } => "squareGrid",
            BoardDef::Hex { .. } => "hex",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Adjacency {
    Orthogonal,
    King,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PieceDef {
    pub id: String,
    pub owner: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub node: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub kind: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub hidden: Option<bool>,
}

macro_rules! string_enum {
    ($(#[$m:meta])* $name:ident { $($variant:ident = $text:literal),* $(,)? }) => {
        $(#[$m])*
        #[derive(Debug, Clone, Copy, PartialEq, Eq, Hash, Serialize, Deserialize)]
        pub enum $name {
            $(#[serde(rename = $text)] $variant,)*
            /// A value this engine version does not know. The capability gate rejects
            /// it at load; the engine treats it as generating nothing, as TS does.
            #[serde(other)]
            Unknown,
        }
        impl $name {
            pub fn as_str(&self) -> &'static str {
                match self { $($name::$variant => $text,)* $name::Unknown => "unknown" }
            }
        }
    };
}

string_enum!(MoveRule {
    SlideAdjacentEmpty = "slide-adjacent-empty",
    Place = "place",
    Step = "step",
    JumpCapture = "jump-capture",
    Gain = "gain",
    Buy = "buy",
    Roll = "roll",
    TrackMove = "trackMove",
    Hold = "hold",
    Draw = "draw",
    Play = "play",
    Vote = "vote",
    QuestVote = "questVote",
    Propose = "propose",
    Approve = "approve",
    PlaySequence = "playSequence",
    Trade = "trade",
    Bid = "bid",
    Pass = "pass",
});

string_enum!(WinPrimitive {
    NoLegalMoves = "noLegalMoves",
    LineOfN = "lineOfN",
    Elimination = "elimination",
    RaceToGoal = "raceToGoal",
    IsThreatened = "isThreatened",
    Threshold = "threshold",
    TeamElimination = "teamElimination",
    TeamParity = "teamParity",
    TeamThreshold = "teamThreshold",
    RejectionLimit = "rejectionLimit",
    SequenceComplete = "sequenceComplete",
    StrikeLimit = "strikeLimit",
    RoundLimit = "roundLimit",
    PileLimit = "pileLimit",
    AllPassed = "allPassed",
    SetCollection = "setCollection",
    Majority = "majority",
    All = "all",
    AdjacencyScoring = "adjacencyScoring",
});

#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MoveWhen {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub far_rank: Option<bool>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TrackDef {
    pub order: Vec<String>,
    #[serde(default, rename = "loop", skip_serializing_if = "Option::is_none")]
    pub loop_: Option<bool>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum StepTarget {
    #[serde(rename = "empty")]
    Empty,
    #[serde(rename = "enemy")]
    Enemy,
    #[serde(rename = "move-or-capture")]
    MoveOrCapture,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub enum CaptureMode {
    #[serde(rename = "replace")]
    Replace,
    #[serde(rename = "byRank")]
    ByRank,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StepParams {
    pub vectors: Vec<(i64, i64)>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub forward: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub target: Option<StepTarget>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub capture: Option<CaptureMode>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub range: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub screens: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub through: Option<Vec<Vec<(i64, i64)>>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub screen_not_kinds: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub capture_not_kinds: Option<Vec<String>>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum IntoZone {
    Discard,
    Hand,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MoveDef {
    pub id: String,
    pub rule: MoveRule,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub hit_return: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub press_luck: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub requires_die: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cost: Option<Counts>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub into: Option<IntoZone>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub stack: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub give: Option<Counts>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub get: Option<Counts>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub effects: Option<Vec<EffectDef>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub when: Option<MoveWhen>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub last_move_through: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub unmoved_only: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub through_safety: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub chain_capture: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub requires_empty: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub within_nodes: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub kind: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub players: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub params: Option<StepParams>,
}

/// What a card / node / move does (axis E). Dispatched on `op`; the engine never
/// knows a card by name (B2).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "op")]
pub enum EffectDef {
    #[serde(rename = "gain")]
    Gain { resource: String, amount: i64 },
    #[serde(rename = "score")]
    Score { amount: i64 },
    #[serde(rename = "deckInsert")]
    DeckInsert,
    #[serde(rename = "addModule")]
    AddModule { module: String },
    #[serde(rename = "transformKind")]
    TransformKind { kind: String },
    #[serde(rename = "removePiece")]
    RemovePiece { target: String },
    #[serde(rename = "movePiece")]
    MovePiece { piece: String, to: String },
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CardDef {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cost: Option<Counts>,
    #[serde(default)]
    pub points: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub bonus: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub value: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub requires: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub effects: Option<Vec<EffectDef>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct MarketDef {
    pub size: usize,
    pub deck: Vec<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub shuffle: Option<bool>,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct WinParams {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub n: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub nodes: Option<Vec<String>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SubCondition {
    pub primitive: WinPrimitive,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub not: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub params: Option<WinParams>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Outcome {
    ActiveLoses,
    SubjectWins,
    Draw,
    MostPointsWins,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct WinConditionDef {
    pub primitive: WinPrimitive,
    pub subject: String,
    pub outcome: Outcome,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub params: Option<WinParams>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub of: Option<Vec<SubCondition>>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ObjectiveDef {
    pub id: String,
    pub primitive: WinPrimitive,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub params: Option<WinParams>,
    pub points: i64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub player: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TurnDef {
    pub order: Vec<String>,
    pub mode: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub order_by: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct QuestOutcomeTeams {
    pub succeed: String,
    pub fail: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SequenceDef {
    pub max: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ActionDice {
    pub count: usize,
    pub faces: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Production {
    pub resource: String,
    pub from: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Recall {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub kind: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PhaseDef {
    pub id: String,
    pub moves: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PassHands {
    pub direction: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RandomSetup {
    pub pieces: Vec<String>,
    pub nodes: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DiceSetup {
    pub pieces: Vec<String>,
    pub faces: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Auction {
    pub resource: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct ModuleDef {
    pub nodes: Vec<String>,
    pub edges: Vec<(String, String)>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RoyalDef {
    pub kind: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GameDefinition {
    pub schema_version: String,
    pub id: String,
    pub metadata: Value,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub board: Option<BoardDef>,
    pub players: Vec<String>,
    pub turn: TurnDef,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pieces: Option<Vec<PieceDef>>,
    pub moves: Vec<MoveDef>,
    pub win_conditions: Vec<WinConditionDef>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub royal: Option<RoyalDef>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub mandatory_capture: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub resource_types: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub supply: Option<Counts>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cards: Option<Map<CardDef>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub market: Option<MarketDef>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rng_seed: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub player_decks: Option<Map<Vec<String>>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub player_roles: Option<Map<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub role_teams: Option<Map<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub quest_fail_teams: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub quest_outcome_teams: Option<QuestOutcomeTeams>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub quest_team_size: Option<usize>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub max_rejections: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub initial_hand_size: Option<usize>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub kind_visibility: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub hand_visibility: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sequence: Option<SequenceDef>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rounds: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub objectives: Option<Vec<ObjectiveDef>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub track: Option<TrackDef>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub action_dice: Option<ActionDice>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub production: Option<Vec<Production>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub node_effects: Option<Map<Vec<EffectDef>>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub recall: Option<Recall>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub phases: Option<Vec<PhaseDef>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pass_hands: Option<PassHands>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub action_points: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub random_setup: Option<RandomSetup>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub dice_setup: Option<DiceSetup>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ranks: Option<Counts>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub auction: Option<Auction>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub modules: Option<Map<ModuleDef>>,
    /// Partial<GameState>, merged key-by-key over the setup (JS object spread).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub initial_state: Option<serde_json::Map<String, Value>>,
}

impl GameDefinition {
    pub fn pieces(&self) -> &[PieceDef] {
        self.pieces.as_deref().unwrap_or(&[])
    }
}

// ---------------------------------------------------------------- State

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct LastMove {
    pub piece: String,
    pub from: String,
    pub to: String,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Status {
    Playing,
    Ended,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GameState {
    pub status: Status,
    pub winner: Option<String>,
    pub turn_index: usize,
    pub pieces: Map<Option<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub resources: Option<Map<Counts>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub bonuses: Option<Map<Counts>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub points: Option<Counts>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub supply: Option<Counts>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub market: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub deck: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub deck_pos: Option<usize>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rng: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pending: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub dice_pool: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub deck_zone: Option<Map<Vec<String>>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub hand: Option<Map<Vec<String>>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub discard: Option<Map<Vec<String>>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub roles: Option<Map<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub alive: Option<Map<bool>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub votes: Option<Map<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub team_score: Option<Counts>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub round: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub stack_top: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub strikes: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub leader_index: Option<usize>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub proposed_team: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub rejection_streak: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub phase: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub phase_index: Option<usize>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ap_left: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub pass_streak: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub order: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub initiative: Option<Counts>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub kinds: Option<Map<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub moved: Option<Map<bool>>,
    #[serde(default, skip_serializing_if = "Option::is_none", with = "tri")]
    pub last_move: Option<Option<LastMove>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub high_bid: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none", with = "tri")]
    pub high_bidder: Option<Option<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none", with = "tri")]
    pub chained: Option<Option<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub added_nodes: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub added_edges: Option<Vec<(String, String)>>,
}

impl GameState {
    pub fn new(pieces: Map<Option<String>>) -> Self {
        GameState {
            status: Status::Playing,
            winner: None,
            turn_index: 0,
            pieces,
            resources: None,
            bonuses: None,
            points: None,
            supply: None,
            market: None,
            deck: None,
            deck_pos: None,
            rng: None,
            pending: None,
            dice_pool: None,
            deck_zone: None,
            hand: None,
            discard: None,
            roles: None,
            alive: None,
            votes: None,
            team_score: None,
            round: None,
            stack_top: None,
            strikes: None,
            leader_index: None,
            proposed_team: None,
            rejection_streak: None,
            phase: None,
            phase_index: None,
            ap_left: None,
            pass_streak: None,
            order: None,
            initiative: None,
            kinds: None,
            moved: None,
            last_move: None,
            high_bid: None,
            high_bidder: None,
            chained: None,
            added_nodes: None,
            added_edges: None,
        }
    }
}

// ---------------------------------------------------------------- Commands

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum Command {
    Move { piece: String, to: String },
    Place { to: String },
    Gain { resource: String },
    Buy { card: String },
    Roll,
    TrackMove { piece: String },
    Hold,
    Draw,
    Play { card: String },
    Vote { voter: String, target: String },
    QuestVote { voter: String, choice: String },
    Propose { leader: String, team: Vec<String> },
    Approve { voter: String, choice: String },
    PlaySequence { index: usize },
    Trade { with: String },
    Bid { amount: i64 },
    Pass,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LegalMove {
    pub rule: MoveRule,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub piece: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub to: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub voter: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub team: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub index: Option<usize>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub captures: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub returns: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub chain: Option<bool>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub kind: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub amount: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub resolve: Option<CaptureMode>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub die: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub cost: Option<Counts>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub effects: Option<Vec<EffectDef>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub when: Option<MoveWhen>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub into: Option<IntoZone>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub resource: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub card: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub with: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub give: Option<Counts>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub get: Option<Counts>,
}

impl LegalMove {
    pub fn new(rule: MoveRule) -> Self {
        LegalMove {
            rule,
            piece: None,
            to: None,
            voter: None,
            team: None,
            index: None,
            captures: None,
            returns: None,
            chain: None,
            kind: None,
            amount: None,
            resolve: None,
            die: None,
            cost: None,
            effects: None,
            when: None,
            into: None,
            resource: None,
            card: None,
            with: None,
            give: None,
            get: None,
        }
    }
    pub fn piece_to(rule: MoveRule, piece: &str, to: &str) -> Self {
        let mut m = Self::new(rule);
        m.piece = Some(piece.to_string());
        m.to = Some(to.to_string());
        m
    }
}
