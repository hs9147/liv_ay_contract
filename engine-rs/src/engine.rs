//! Deterministic engine — a line-by-line port of `engine/engine.ts` (B3/B4).
//!
//! The TypeScript engine builds each next state with object spreads
//! (`{ ...state, ...patch }`), where a later key overrides an earlier one. Every
//! command here writes its fields in the same order those spreads list them, so the
//! same key wins in both engines — including the cases where an effect's patch
//! silently overrides a field the command had just written.

use std::collections::{HashMap, HashSet};
use std::fmt;

use crate::board::{build_board, facing, owner_map, Board};
use crate::primitives::{
    adjacent_pairs, elimination, is_threatened, line_of_n, no_legal_moves, race_to_goal, team_elimination,
    team_parity,
};
use crate::types::*;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct EngineError {
    pub code: String,
    pub message: String,
}

impl EngineError {
    pub fn new(code: &str) -> Self {
        EngineError { code: code.to_string(), message: code.to_string() }
    }
    pub fn with_message(code: &str, message: impl Into<String>) -> Self {
        EngineError { code: code.to_string(), message: message.into() }
    }
}

impl fmt::Display for EngineError {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(&self.message)
    }
}

impl std::error::Error for EngineError {}

type Result<T> = std::result::Result<T, EngineError>;

/// Seat order in force: the one play decided this round, or the declared one.
pub fn order_of<'a>(def: &'a GameDefinition, state: &'a GameState) -> &'a [String] {
    state.order.as_deref().unwrap_or(&def.turn.order)
}

pub fn active_player(def: &GameDefinition, state: &GameState) -> String {
    order_of(def, state).get(state.turn_index).cloned().unwrap_or_default()
}

/// mulberry32 — must match the TS bit for bit (Math.imul, >>> 0).
pub(crate) fn next_rng(s: u32) -> u32 {
    let mut t = s.wrapping_add(0x6d2b_79f5);
    t = (t ^ (t >> 15)).wrapping_mul(t | 1);
    t ^= t.wrapping_add((t ^ (t >> 7)).wrapping_mul(t | 61));
    t ^ (t >> 14)
}

fn seeded_shuffle<T: Clone>(arr: &[T], seed: u32) -> (Vec<T>, u32) {
    let mut a = arr.to_vec();
    let mut r = seed;
    for i in (1..a.len()).rev() {
        r = next_rng(r);
        let j = (r as usize) % (i + 1);
        a.swap(i, j);
    }
    (a, r)
}

fn track_advance(track: &TrackDef, from: &str, steps: i64) -> Option<String> {
    let at = track.order.iter().position(|n| n == from)? as i64;
    let len = track.order.len() as i64;
    let raw = at + steps;
    let i = if track.loop_ == Some(true) { raw.rem_euclid(len) } else { raw.min(len - 1) };
    track.order.get(i as usize).cloned()
}

fn roll_dice_pool(def: &GameDefinition, seed: u32) -> (Vec<String>, u32) {
    let dice = def.action_dice.as_ref().expect("actionDice");
    let mut pool = vec![];
    let mut r = seed;
    for _ in 0..dice.count {
        r = next_rng(r);
        pool.push(dice.faces[(r as usize) % dice.faces.len()].clone());
    }
    (pool, r)
}

fn uses_points(def: &GameDefinition) -> bool {
    def.win_conditions.iter().any(|wc| {
        wc.outcome == Outcome::MostPointsWins
            || wc.primitive == WinPrimitive::Threshold
            || wc.of.iter().flatten().any(|s| s.primitive == WinPrimitive::Threshold)
    })
}

fn has_rule(def: &GameDefinition, f: impl Fn(&MoveDef) -> bool) -> bool {
    def.moves.iter().any(f)
}

fn truthy(b: Option<bool>) -> bool {
    b == Some(true)
}

pub fn create_initial_state(def: &GameDefinition) -> Result<GameState> {
    let mut pieces: Map<Option<String>> = Map::new();
    for p in def.pieces() {
        pieces.insert(p.id.clone(), p.node.clone());
    }
    let mut state = GameState::new(pieces);

    if def.resource_types.is_some() || uses_points(def) {
        state.points = Some(def.players.iter().map(|p| (p.clone(), 0)).collect());
    }
    if let Some(types) = &def.resource_types {
        let zero: Counts = types.iter().map(|r| (r.clone(), 0)).collect();
        let resources: Map<Counts> = def.players.iter().map(|p| (p.clone(), zero.clone())).collect();
        let size = def.market.as_ref().map_or(0, |m| m.size);
        let mut deck: Vec<String> = def.market.as_ref().map(|m| m.deck.clone()).unwrap_or_default();
        if let (Some(market), Some(seed)) = (&def.market, def.rng_seed) {
            if truthy(market.shuffle) {
                let (shuffled, after) = seeded_shuffle(&deck, seed);
                deck = shuffled.clone();
                state.deck = Some(shuffled);
                state.rng = Some(after);
            }
        }
        state.bonuses = Some(resources.clone());
        state.resources = Some(resources);
        state.supply = Some(def.supply.clone().unwrap_or_default());
        state.market = Some(deck.iter().take(size).cloned().collect());
        state.deck_pos = Some(size);
    }
    if let Some(decks) = &def.player_decks {
        let mut deck_zone: Map<Vec<String>> = Map::new();
        let mut hand: Map<Vec<String>> = Map::new();
        let mut discard: Map<Vec<String>> = Map::new();
        for p in &def.players {
            deck_zone.insert(p.clone(), decks.get(p).cloned().unwrap_or_default());
            hand.insert(p.clone(), vec![]);
            discard.insert(p.clone(), vec![]);
        }
        for _ in 0..def.initial_hand_size.unwrap_or(0) {
            for p in &def.players {
                let zone = deck_zone.get_mut(p).unwrap();
                if !zone.is_empty() {
                    let card = zone.remove(0);
                    hand.get_mut(p).unwrap().push(card);
                }
            }
        }
        state.deck_zone = Some(deck_zone);
        state.hand = Some(hand);
        state.discard = Some(discard);
    }
    if def.sequence.is_some() {
        state.stack_top = Some(0);
        state.strikes = Some(0);
    }
    if let Some(roles) = &def.player_roles {
        state.roles = Some(roles.clone());
        state.alive = Some(def.players.iter().map(|p| (p.clone(), true)).collect());
        state.votes = Some(Map::new());
    }
    if has_rule(def, |m| m.rule == MoveRule::QuestVote) {
        state.team_score = Some(Map::new());
        state.round = Some(0);
    }
    if def.rounds.is_some() {
        state.round = Some(0);
    }
    if def.phases.is_some() {
        state.phase_index = Some(0);
    }
    if let Some(ap) = def.action_points {
        state.ap_left = Some(ap);
    }
    if def.turn.order_by.as_deref() == Some("initiative") {
        state.initiative = Some(Map::new());
    }
    if has_rule(def, |m| m.rule == MoveRule::Pass) {
        state.pass_streak = Some(0);
    }
    if has_rule(def, |m| truthy(m.unmoved_only)) {
        state.moved = Some(Map::new());
    }
    if has_rule(def, |m| truthy(m.last_move_through)) {
        state.last_move = Some(None);
    }
    if has_rule(def, |m| truthy(m.chain_capture)) {
        state.chained = Some(None);
    }
    if def.kind_visibility.as_deref().is_some_and(|v| !v.is_empty()) {
        let mut kinds = state.kinds.clone().unwrap_or_default();
        for p in def.pieces() {
            if let Some(k) = &p.kind {
                kinds.insert(p.id.clone(), k.clone());
            }
        }
        state.kinds = Some(kinds);
    }
    if def.auction.is_some() {
        state.high_bid = Some(0);
        state.high_bidder = Some(None);
    }
    if def.quest_team_size.is_some() {
        state.leader_index = Some(0);
        state.rejection_streak = Some(0);
        state.phase = Some("propose".into());
    }
    if let Some(seed) = def.rng_seed {
        if state.rng.is_none() {
            state.rng = Some(seed);
        }
        if has_rule(def, |m| matches!(m.rule, MoveRule::Roll | MoveRule::Hold | MoveRule::TrackMove)) {
            state.pending = Some(0);
        }
    }
    if def.action_dice.is_some() {
        let (pool, after) = roll_dice_pool(def, state.rng.unwrap_or(0));
        state.dice_pool = Some(pool);
        state.rng = Some(after);
    }
    if let Some(dice) = &def.dice_setup {
        let mut kinds = state.kinds.clone().unwrap_or_default();
        let mut r = state.rng.unwrap_or(0);
        for id in &dice.pieces {
            r = next_rng(r);
            kinds.insert(id.clone(), dice.faces[(r as usize) % dice.faces.len()].clone());
        }
        state.kinds = Some(kinds);
        state.rng = Some(r);
    }
    if let Some(setup) = &def.random_setup {
        let seed = state.rng.or(def.rng_seed).unwrap_or(0);
        let (shuffled, after) = seeded_shuffle(&setup.nodes, seed);
        for (i, id) in setup.pieces.iter().enumerate() {
            if let Some(node) = shuffled.get(i) {
                state.pieces.insert(id.clone(), Some(node.clone()));
            }
        }
        state.rng = Some(after);
    }
    // Campaign: `{ ...state, ...def.initialState }` — a key-level override.
    if let Some(initial) = &def.initial_state {
        let mut value = serde_json::to_value(&state).expect("state serializes");
        let obj = value.as_object_mut().expect("state is an object");
        for (k, v) in initial {
            obj.insert(k.clone(), v.clone());
        }
        state = serde_json::from_value(value)
            .map_err(|e| EngineError::with_message("INVALID_INITIAL_STATE", e.to_string()))?;
    }
    Ok(state)
}

pub fn legal_moves(def: &GameDefinition, state: &GameState) -> Vec<LegalMove> {
    legal_moves_for(def, state, &active_player(def, state))
}

/// The active player's moves when there are any, otherwise the moves other players may
/// submit out of turn — those naming their own actor (`voter`: a simultaneous round still
/// waiting on other voters). Every other command is played by the active player, so a
/// sequential player with nothing to play gets an empty list, not the opponent's moves;
/// what an empty list means (pass, `noLegalMoves`, stuck) is the definition's to say.
pub fn playable_moves(def: &GameDefinition, state: &GameState) -> Vec<LegalMove> {
    let active = legal_moves(def, state);
    if !active.is_empty() {
        return active;
    }
    def.players
        .iter()
        .flat_map(|p| legal_moves_for(def, state, p))
        .filter(|m| m.voter.is_some())
        .collect()
}

fn kind_of<'a>(state: &'a GameState, p: &'a PieceDef) -> Option<&'a String> {
    state.kinds.as_ref().and_then(|k| k.get(&p.id)).or(p.kind.as_ref())
}

fn is_reserve(state: &GameState, id: &str) -> bool {
    state.pieces.get(id).is_none_or(|n| n.is_none())
}

fn piece_node<'a>(state: &'a GameState, id: &str) -> Option<&'a String> {
    state.pieces.get(id).and_then(|n| n.as_ref())
}

/// Candidate moves before king-safety filtering. `for_attack` generates only the
/// capturing reach (and skips throughSafety rules, which would recurse).
pub fn pseudo_moves_for(def: &GameDefinition, state: &GameState, player: &str, for_attack: bool) -> Vec<LegalMove> {
    if state.status != Status::Playing {
        return vec![];
    }
    let board = def.board.as_ref().map(|_| build_board(def, Some(state)));
    let pieces = def.pieces();
    let owner = owner_map(def);
    // JS Map.set overwrites: with stacked pieces the LAST one in iteration order wins.
    let mut node_to_piece: HashMap<&str, &str> = HashMap::new();
    for (id, node) in &state.pieces {
        if let Some(n) = node {
            node_to_piece.insert(n.as_str(), id.as_str());
        }
    }
    let occupied = |n: &str| node_to_piece.contains_key(n);
    let mut out: Vec<LegalMove> = vec![];

    let phase = def.phases.as_ref().and_then(|ph| ph.get(state.phase_index.unwrap_or(0)));
    for mv in &def.moves {
        if for_attack
            && (truthy(mv.through_safety)
                || mv.rule != MoveRule::Step
                || mv.params.as_ref().is_some_and(|p| p.target == Some(StepTarget::Empty)))
        {
            continue;
        }
        if let Some(ph) = phase {
            if !ph.moves.contains(&mv.id) {
                continue;
            }
        }
        if let Some(players) = &mv.players {
            if !players.iter().any(|p| p == player) {
                continue;
            }
        }
        if let Some(die) = &mv.requires_die {
            if !state.dice_pool.iter().flatten().any(|d| d == die) {
                continue;
            }
        }
        if mv.requires_empty.iter().flatten().any(|n| occupied(n)) {
            continue;
        }
        if let Some(cost) = &mv.cost {
            if !can_pay(state, player, cost) {
                continue;
            }
        }
        if let Some(give) = &mv.give {
            if !can_pay(state, player, give) {
                continue;
            }
        }
        let before = out.len();

        match (mv.rule, board.as_ref()) {
            (MoveRule::SlideAdjacentEmpty, Some(board)) => {
                for p in pieces {
                    if p.owner != player {
                        continue;
                    }
                    let Some(from) = piece_node(state, &p.id) else { continue };
                    for to in board.adjacent(from) {
                        if !occupied(&to) {
                            out.push(LegalMove::piece_to(MoveRule::SlideAdjacentEmpty, &p.id, &to));
                        }
                    }
                }
            }
            (MoveRule::Place, Some(board)) => {
                let zone: Option<HashSet<&String>> = mv.within_nodes.as_ref().map(|z| z.iter().collect());
                let has_reserve = pieces.iter().any(|p| {
                    p.owner == player
                        && is_reserve(state, &p.id)
                        && (mv.kind.is_none() || kind_of(state, p) == mv.kind.as_ref())
                });
                if has_reserve {
                    for node in &board.nodes {
                        if zone.as_ref().is_some_and(|z| !z.contains(node)) {
                            continue;
                        }
                        if truthy(mv.stack) || !occupied(node) {
                            let mut m = LegalMove::new(MoveRule::Place);
                            m.to = Some(node.clone());
                            m.kind = mv.kind.clone();
                            out.push(m);
                        }
                    }
                }
            }
            (MoveRule::Gain, _) => {
                for r in def.resource_types.iter().flatten() {
                    if state.supply.as_ref().and_then(|s| s.get(r)).copied().unwrap_or(0) > 0 {
                        let mut m = LegalMove::new(MoveRule::Gain);
                        m.resource = Some(r.clone());
                        out.push(m);
                    }
                }
            }
            (MoveRule::Buy, _) => {
                for card in state.market.iter().flatten() {
                    if can_afford(def, state, player, card) {
                        let mut m = LegalMove::new(MoveRule::Buy);
                        m.card = Some(card.clone());
                        out.push(m);
                    }
                }
            }
            (MoveRule::Trade, _) => {
                for partner in &def.players {
                    if partner == player {
                        continue;
                    }
                    if let Some(get) = &mv.get {
                        if !can_pay(state, partner, get) {
                            continue;
                        }
                    }
                    let mut m = LegalMove::new(MoveRule::Trade);
                    m.with = Some(partner.clone());
                    m.give = mv.give.clone();
                    m.get = mv.get.clone();
                    out.push(m);
                }
            }
            (MoveRule::Bid, _) => {
                let lot = state.market.as_ref().and_then(|m| m.first());
                if let (Some(_), Some(auction)) = (lot, &def.auction) {
                    let purse = resource_of(state, player, &auction.resource);
                    for amount in (state.high_bid.unwrap_or(0) + 1)..=purse {
                        let mut m = LegalMove::new(MoveRule::Bid);
                        m.amount = Some(amount);
                        out.push(m);
                    }
                }
            }
            (MoveRule::Pass, _) => out.push(LegalMove::new(MoveRule::Pass)),
            (MoveRule::Roll, _) => {
                if mv.press_luck != Some(false) || state.pending.unwrap_or(0) == 0 {
                    out.push(LegalMove::new(MoveRule::Roll));
                }
            }
            (MoveRule::TrackMove, _) => {
                let steps = state.pending.unwrap_or(0);
                if let (true, Some(track)) = (steps > 0, &def.track) {
                    for p in pieces {
                        if p.owner != player {
                            continue;
                        }
                        let Some(from) = piece_node(state, &p.id) else { continue };
                        let Some(to) = track_advance(track, from, steps) else { continue };
                        if track.loop_ != Some(true) && &to == from {
                            continue;
                        }
                        let mut walk = LegalMove::piece_to(MoveRule::TrackMove, &p.id, &to);
                        if truthy(mv.hit_return) {
                            let sent: Vec<String> = pieces
                                .iter()
                                .filter(|q| q.owner != player && piece_node(state, &q.id) == Some(&to))
                                .map(|q| q.id.clone())
                                .collect();
                            if !sent.is_empty() {
                                walk.returns = Some(sent);
                            }
                        }
                        out.push(walk);
                    }
                }
            }
            (MoveRule::Hold, _) => out.push(LegalMove::new(MoveRule::Hold)),
            (MoveRule::Draw, _) => {
                let n = zone_len(&state.deck_zone, player) + zone_len(&state.discard, player);
                if n > 0 {
                    out.push(LegalMove::new(MoveRule::Draw));
                }
            }
            (MoveRule::Play, _) => {
                let mut seen: HashSet<&String> = HashSet::new();
                for card in zone(&state.hand, player) {
                    if seen.insert(card) {
                        let mut m = LegalMove::new(MoveRule::Play);
                        m.card = Some(card.clone());
                        out.push(m);
                    }
                }
            }
            (MoveRule::PlaySequence, _) => {
                for i in 0..zone(&state.hand, player).len() {
                    let mut m = LegalMove::new(MoveRule::PlaySequence);
                    m.index = Some(i);
                    out.push(m);
                }
            }
            (MoveRule::Vote, _) => {
                if is_alive(state, player) && !has_voted(state, player) {
                    for target in &def.players {
                        if target != player && is_alive(state, target) {
                            out.push(voter_move(MoveRule::Vote, player, target));
                        }
                    }
                }
            }
            (MoveRule::QuestVote, _) => {
                let on_team = state.proposed_team.as_ref().is_none_or(|t| t.iter().any(|p| p == player));
                let right_phase = state.phase.as_deref().is_none_or(|p| p == "quest");
                if right_phase && on_team && is_alive(state, player) && !has_voted(state, player) {
                    out.push(voter_move(MoveRule::QuestVote, player, "succeed"));
                    let role = state.roles.as_ref().and_then(|r| r.get(player)).map_or("", String::as_str);
                    let team = def.role_teams.as_ref().and_then(|t| t.get(role));
                    let may_fail = match &def.quest_fail_teams {
                        None => true,
                        Some(teams) => team.is_some_and(|t| teams.contains(t)),
                    };
                    if may_fail {
                        out.push(voter_move(MoveRule::QuestVote, player, "fail"));
                    }
                }
            }
            (MoveRule::Propose, _) => {
                let leader = def.turn.order.get(state.leader_index.unwrap_or(0));
                if let (true, Some(size)) = (
                    state.phase.as_deref() == Some("propose") && leader.map(String::as_str) == Some(player),
                    def.quest_team_size.filter(|&s| s > 0),
                ) {
                    for team in combinations(&def.players, size) {
                        let mut m = LegalMove::new(MoveRule::Propose);
                        m.voter = Some(player.to_string());
                        m.team = Some(team);
                        out.push(m);
                    }
                }
            }
            (MoveRule::Approve, _) => {
                if state.phase.as_deref() == Some("approve") && is_alive(state, player) && !has_voted(state, player) {
                    out.push(voter_move(MoveRule::Approve, player, "approve"));
                    out.push(voter_move(MoveRule::Approve, player, "reject"));
                }
            }
            (MoveRule::Step, Some(board)) => {
                if let Some(params) = &mv.params {
                    gen_step(def, state, player, mv, params, board, &node_to_piece, &owner, &mut out);
                }
            }
            (MoveRule::JumpCapture, Some(board)) => {
                if let Some(params) = &mv.params {
                    let zone: Option<HashSet<&String>> = mv.within_nodes.as_ref().map(|z| z.iter().collect());
                    let f = if truthy(params.forward) { facing(def, player) } else { 1 };
                    for p in pieces {
                        if p.owner != player {
                            continue;
                        }
                        if mv.kind.is_some() && kind_of(state, p) != mv.kind.as_ref() {
                            continue;
                        }
                        if truthy(mv.unmoved_only) && moved(state, &p.id) {
                            continue;
                        }
                        let Some(from) = piece_node(state, &p.id) else { continue };
                        let Some((cx, cy)) = board.coord_of(from) else { continue };
                        for &(dx, dy) in &params.vectors {
                            let Some(mid) = board.node_at(cx + dx, cy + dy * f) else { continue };
                            let Some(&jumped) = node_to_piece.get(mid.as_str()) else { continue };
                            if owner.get(jumped).map(String::as_str) == Some(player) {
                                continue;
                            }
                            let Some(land) = board.node_at(cx + 2 * dx, cy + 2 * dy * f) else { continue };
                            if node_to_piece.contains_key(land.as_str()) {
                                continue;
                            }
                            if zone.as_ref().is_some_and(|z| !z.contains(&land)) {
                                continue;
                            }
                            let mut lm = LegalMove::piece_to(MoveRule::JumpCapture, &p.id, &land);
                            if params.capture == Some(CaptureMode::Replace) {
                                lm.captures = Some(jumped.to_string());
                            }
                            out.push(lm);
                        }
                    }
                }
            }
            _ => {}
        }

        // Tag what this rule generated with what it spends, so applyCommand charges
        // for it without re-deriving which rule it came from.
        let tag = mv.requires_die.is_some()
            || mv.cost.is_some()
            || mv.into.is_some()
            || mv.effects.is_some()
            || mv.chain_capture.is_some();
        if tag {
            for m in &mut out[before..] {
                if let Some(d) = &mv.requires_die {
                    m.die = Some(d.clone());
                }
                if let Some(c) = &mv.cost {
                    m.cost = Some(c.clone());
                }
                if let Some(i) = mv.into {
                    m.into = Some(i);
                }
                if let Some(e) = &mv.effects {
                    m.effects = Some(e.clone());
                    if let Some(w) = &mv.when {
                        m.when = Some(w.clone());
                    }
                }
                if truthy(mv.chain_capture) {
                    m.chain = Some(true);
                }
            }
        }
    }

    // Mid-capture-chain, the mover is pinned to the chained piece's captures.
    if let Some(Some(chained)) = &state.chained {
        if owner.get(chained).map(String::as_str) == Some(player) {
            out.retain(|m| m.piece.as_ref() == Some(chained) && m.captures.is_some());
        }
    }
    // Stable sort, same keys as the TS comparator.
    out.sort_by(|a, b| {
        a.rule
            .as_str()
            .cmp(b.rule.as_str())
            .then_with(|| s(&a.piece).cmp(s(&b.piece)))
            .then_with(|| s(&a.to).cmp(s(&b.to)))
            .then_with(|| s(&a.resource).cmp(s(&b.resource)))
            .then_with(|| s(&a.card).cmp(s(&b.card)))
            .then_with(|| a.amount.unwrap_or(0).cmp(&b.amount.unwrap_or(0)))
    });
    out
}

fn s(o: &Option<String>) -> &str {
    o.as_deref().unwrap_or("")
}

fn voter_move(rule: MoveRule, voter: &str, to: &str) -> LegalMove {
    let mut m = LegalMove::new(rule);
    m.voter = Some(voter.to_string());
    m.to = Some(to.to_string());
    m
}

fn zone<'a>(z: &'a Option<Map<Vec<String>>>, player: &str) -> &'a [String] {
    z.as_ref().and_then(|z| z.get(player)).map_or(&[], Vec::as_slice)
}

fn zone_len(z: &Option<Map<Vec<String>>>, player: &str) -> usize {
    zone(z, player).len()
}

fn is_alive(state: &GameState, player: &str) -> bool {
    state.alive.as_ref().and_then(|a| a.get(player)).copied().unwrap_or(false)
}

fn has_voted(state: &GameState, player: &str) -> bool {
    state.votes.as_ref().is_some_and(|v| v.contains_key(player))
}

fn moved(state: &GameState, id: &str) -> bool {
    state.moved.as_ref().and_then(|m| m.get(id)).copied().unwrap_or(false)
}

fn resource_of(state: &GameState, player: &str, r: &str) -> i64 {
    state.resources.as_ref().and_then(|m| m.get(player)).and_then(|m| m.get(r)).copied().unwrap_or(0)
}

#[allow(clippy::too_many_arguments)]
fn gen_step(
    def: &GameDefinition,
    state: &GameState,
    player: &str,
    mv: &MoveDef,
    params: &StepParams,
    board: &Board,
    node_to_piece: &HashMap<&str, &str>,
    owner: &Map<String>,
    out: &mut Vec<LegalMove>,
) {
    let pieces = def.pieces();
    let kind_at = |id: &str| -> Option<String> {
        pieces.iter().find(|p| p.id == id).and_then(|p| kind_of(state, p).cloned())
    };
    let through_set = truthy(mv.last_move_through).then(|| passed_through(def, state));
    let zone: Option<HashSet<&String>> = mv.within_nodes.as_ref().map(|z| z.iter().collect());
    let unsafe_set = truthy(mv.through_safety).then(|| unsafe_for(def, state, player));
    let partner_moved = truthy(mv.unmoved_only)
        && mv
            .effects
            .iter()
            .flatten()
            .any(|e| matches!(e, EffectDef::MovePiece { piece, .. } if moved(state, piece)));
    let f = if truthy(params.forward) { facing(def, player) } else { 1 };
    let reach = params.range.unwrap_or(1);
    let allowed = |dest: &String| {
        through_set.as_ref().is_none_or(|t| t.contains(dest)) && zone.as_ref().is_none_or(|z| z.contains(dest))
    };
    let lists_kind = |list: &Option<Vec<String>>, id: &str| {
        let k = kind_at(id).unwrap_or_default();
        list.as_ref().is_some_and(|l| l.contains(&k))
    };

    for p in pieces {
        if p.owner != player {
            continue;
        }
        if mv.kind.is_some() && kind_of(state, p) != mv.kind.as_ref() {
            continue;
        }
        if truthy(mv.unmoved_only) && (moved(state, &p.id) || partner_moved) {
            continue;
        }
        let Some(from) = piece_node(state, &p.id) else { continue };
        if unsafe_set.as_ref().is_some_and(|u| u.contains(from)) {
            continue;
        }
        let Some(c) = board.coord_of(from) else { continue };
        for (vi, &(dx, dy)) in params.vectors.iter().enumerate() {
            if let Some(legs) = params.through.as_ref().and_then(|t| t.get(vi)) {
                let blocked = legs.iter().any(|&(lx, ly)| match board.node_at(c.0 + lx, c.1 + ly * f) {
                    None => true,
                    Some(leg) => node_to_piece.contains_key(leg.as_str()),
                });
                if blocked {
                    continue;
                }
            }
            let mut jumped = 0;
            for k in 1..=reach {
                let Some(dest) = board.node_at(c.0 + dx * k, c.1 + dy * f * k) else { break };
                if let Some(u) = &unsafe_set {
                    if transit_unsafe(board, c, dx * k, dy * f * k, node_to_piece, u) {
                        continue;
                    }
                }
                let may_land = params.screens.is_none_or(|sc| jumped == sc);
                let Some(&occupant) = node_to_piece.get(dest.as_str()) else {
                    if may_land
                        && matches!(params.target, Some(StepTarget::Empty | StepTarget::MoveOrCapture))
                        && allowed(&dest)
                    {
                        out.push(LegalMove::piece_to(MoveRule::Step, &p.id, &dest));
                    }
                    continue;
                };
                if may_land
                    && owner.get(occupant).map(String::as_str) != Some(player)
                    && matches!(params.target, Some(StepTarget::Enemy | StepTarget::MoveOrCapture))
                    && allowed(&dest)
                    && !lists_kind(&params.capture_not_kinds, occupant)
                {
                    let mut lm = LegalMove::piece_to(MoveRule::Step, &p.id, &dest);
                    if params.capture.is_some() {
                        lm.captures = Some(occupant.to_string());
                    }
                    if params.capture == Some(CaptureMode::ByRank) {
                        lm.resolve = Some(CaptureMode::ByRank);
                    }
                    out.push(lm);
                }
                let Some(screens) = params.screens else { break };
                if lists_kind(&params.screen_not_kinds, occupant) {
                    break;
                }
                jumped += 1;
                if jumped > screens {
                    break;
                }
            }
        }
    }
}

fn owned_cards(state: &GameState, player: &str) -> Vec<String> {
    let mut v = zone(&state.deck_zone, player).to_vec();
    v.extend_from_slice(zone(&state.hand, player));
    v.extend_from_slice(zone(&state.discard, player));
    v
}

fn can_afford(def: &GameDefinition, state: &GameState, player: &str, card_id: &str) -> bool {
    let Some(card) = def.cards.as_ref().and_then(|c| c.get(card_id)) else { return false };
    if let Some(req) = card.requires.as_ref().filter(|r| !r.is_empty()) {
        let owned = owned_cards(state, player);
        if !req.iter().all(|r| owned.contains(r)) {
            return false;
        }
    }
    for (gem, need) in card.cost.iter().flatten() {
        let bonus = state.bonuses.as_ref().and_then(|b| b.get(player)).and_then(|b| b.get(gem)).copied().unwrap_or(0);
        let pay = (need - bonus).max(0);
        if resource_of(state, player, gem) < pay {
            return false;
        }
    }
    true
}

/// Moves a player may actually make: royal-safety filtered, then forced capture.
pub fn legal_moves_for(def: &GameDefinition, state: &GameState, player: &str) -> Vec<LegalMove> {
    let moves = pseudo_moves_for(def, state, player, false);
    let safe: Vec<LegalMove> = if def.royal.is_none() {
        moves
    } else {
        moves
            .into_iter()
            .filter(|m| {
                let (Some(piece), Some(to)) = (&m.piece, &m.to) else { return true };
                let mut probe = state.clone();
                probe.pieces.insert(piece.clone(), Some(to.clone()));
                if let Some(c) = &m.captures {
                    probe.pieces.insert(c.clone(), None);
                }
                !is_threatened(def, &probe, player)
            })
            .collect()
    };
    if truthy(def.mandatory_capture) {
        let captures: Vec<LegalMove> = safe.iter().filter(|m| m.captures.is_some()).cloned().collect();
        if !captures.is_empty() {
            return captures;
        }
    }
    safe
}

fn can_pay(state: &GameState, player: &str, cost: &Counts) -> bool {
    cost.iter().all(|(r, need)| resource_of(state, player, r) >= *need)
}

fn clone_counts(src: &Option<Map<Counts>>) -> Map<Counts> {
    src.clone().unwrap_or_default()
}

fn clone_zones(src: &Option<Map<Vec<String>>>) -> Map<Vec<String>> {
    src.clone().unwrap_or_default()
}

fn bump(m: &mut Counts, k: &str, by: i64) {
    *m.entry(k.to_string()).or_insert(0) += by;
}

/// payCost: returns (resources, supply) when the move costs something.
fn pay_cost(state: &GameState, player: &str, cost: Option<&Counts>) -> Option<(Map<Counts>, Counts)> {
    let cost = cost?;
    let mut resources = clone_counts(&state.resources);
    let mut supply = state.supply.clone().unwrap_or_default();
    for (r, need) in cost {
        bump(resources.entry(player.to_string()).or_default(), r, -need);
        bump(&mut supply, r, *need);
    }
    Some((resources, supply))
}

fn apply_paid(st: &mut GameState, paid: &Option<(Map<Counts>, Counts)>) {
    if let Some((r, s)) = paid {
        st.resources = Some(r.clone());
        st.supply = Some(s.clone());
    }
}

fn spend_die(state: &GameState, die: Option<&String>) -> Option<Vec<String>> {
    let die = die?;
    let mut pool = state.dice_pool.clone()?;
    if let Some(i) = pool.iter().position(|d| d == die) {
        pool.remove(i);
    }
    Some(pool)
}

fn passed_through(def: &GameDefinition, state: &GameState) -> HashSet<String> {
    let mut out = HashSet::new();
    let Some(Some(lm)) = &state.last_move else { return out };
    if def.board.is_none() {
        return out;
    }
    let board = build_board(def, Some(state));
    let (Some(a), Some(b)) = (board.coord_of(&lm.from), board.coord_of(&lm.to)) else { return out };
    let (sx, sy) = (b.0 - a.0, b.1 - a.1);
    if sx != 0 && sy != 0 && sx.abs() != sy.abs() {
        return out;
    }
    let steps = sx.abs().max(sy.abs());
    for k in 1..steps {
        if let Some(n) = board.node_at(a.0 + sx.signum() * k, a.1 + sy.signum() * k) {
            out.insert(n);
        }
    }
    out
}

fn unsafe_for(def: &GameDefinition, state: &GameState, player: &str) -> HashSet<String> {
    let mut out = HashSet::new();
    for enemy in &def.turn.order {
        if enemy == player {
            continue;
        }
        for m in pseudo_moves_for(def, state, enemy, true) {
            if let Some(to) = m.to {
                out.insert(to);
            }
        }
    }
    out
}

fn transit_unsafe(
    board: &Board,
    c: (i64, i64),
    tx: i64,
    ty: i64,
    node_to_piece: &HashMap<&str, &str>,
    unsafe_set: &HashSet<String>,
) -> bool {
    if tx != 0 && ty != 0 && tx.abs() != ty.abs() {
        return false;
    }
    let steps = tx.abs().max(ty.abs());
    for st in 1..steps {
        match board.node_at(c.0 + tx.signum() * st, c.1 + ty.signum() * st) {
            None => return true,
            Some(n) if node_to_piece.contains_key(n.as_str()) || unsafe_set.contains(&n) => return true,
            _ => {}
        }
    }
    false
}

fn move_when_holds(def: &GameDefinition, state: &GameState, player: &str, m: &LegalMove) -> bool {
    let Some(when) = &m.when else { return true };
    if truthy(when.far_rank) {
        let (Some(BoardDef::SquareGrid { height, .. }), Some(to)) = (&def.board, &m.to) else { return false };
        let goal_y = if facing(def, player) > 0 { height - 1 } else { 0 };
        match build_board(def, Some(state)).coord_of(to) {
            Some(c) if c.1 == goal_y => {}
            _ => return false,
        }
    }
    true
}

/// The patch an effect list produces — only the ledgers it touches (TS Partial<GameState>).
#[derive(Default)]
struct EffectPatch {
    resources: Option<Map<Counts>>,
    points: Option<Counts>,
    kinds: Option<Map<String>>,
    pieces: Option<Map<Option<String>>>,
    moved: Option<Map<bool>>,
    added_nodes: Option<Vec<String>>,
    added_edges: Option<Vec<(String, String)>>,
    deck_zone: Option<Map<Vec<String>>>,
    discard: Option<Map<Vec<String>>>,
    rng: Option<u32>,
}

impl EffectPatch {
    fn apply(self, st: &mut GameState) {
        macro_rules! put { ($($f:ident),*) => { $( if let Some(v) = self.$f { st.$f = Some(v); } )* } }
        put!(resources, points, kinds, moved, added_nodes, added_edges, deck_zone, discard, rng);
        if let Some(p) = self.pieces {
            st.pieces = p;
        }
    }
}

fn apply_effects(
    def: &GameDefinition,
    state: &GameState,
    player: &str,
    effects: &[EffectDef],
    ctx_piece: Option<&str>,
    ctx_last_moved: Option<&str>,
) -> EffectPatch {
    let mut patch = EffectPatch::default();
    for e in effects {
        match e {
            EffectDef::Gain { resource, amount } => {
                let res = patch.resources.get_or_insert_with(|| clone_counts(&state.resources));
                bump(res.entry(player.to_string()).or_default(), resource, *amount);
            }
            EffectDef::Score { amount } => {
                let pts = patch.points.get_or_insert_with(|| state.points.clone().unwrap_or_default());
                bump(pts, player, *amount);
            }
            EffectDef::TransformKind { kind } => {
                if let Some(piece) = ctx_piece {
                    let kinds = patch.kinds.get_or_insert_with(|| state.kinds.clone().unwrap_or_default());
                    kinds.insert(piece.to_string(), kind.clone());
                }
            }
            EffectDef::RemovePiece { target } => {
                if let (true, Some(last)) = (target == "lastMoved", ctx_last_moved) {
                    let pieces = patch.pieces.get_or_insert_with(|| state.pieces.clone());
                    pieces.insert(last.to_string(), None);
                }
            }
            EffectDef::MovePiece { piece, to } => {
                let pieces = patch.pieces.get_or_insert_with(|| state.pieces.clone());
                pieces.insert(piece.clone(), Some(to.clone()));
                if let Some(m) = &state.moved {
                    patch.moved.get_or_insert_with(|| m.clone()).insert(piece.clone(), true);
                }
            }
            EffectDef::AddModule { module } => {
                if let Some(md) = def.modules.as_ref().and_then(|m| m.get(module)) {
                    let mut nodes = patch.added_nodes.take().or_else(|| state.added_nodes.clone()).unwrap_or_default();
                    nodes.extend(md.nodes.iter().cloned());
                    patch.added_nodes = Some(nodes);
                    let mut edges = patch.added_edges.take().or_else(|| state.added_edges.clone()).unwrap_or_default();
                    edges.extend(md.edges.iter().cloned());
                    patch.added_edges = Some(edges);
                }
            }
            EffectDef::DeckInsert => {
                // Reads the INPUT state's discard, as the TS does.
                let src = zone(&state.discard, player).to_vec();
                let (shuffled, after) = seeded_shuffle(&src, patch.rng.or(state.rng).unwrap_or(0));
                let dz = patch.deck_zone.get_or_insert_with(|| clone_zones(&state.deck_zone));
                let entry = dz.entry(player.to_string()).or_default();
                let mut merged = shuffled;
                merged.append(entry);
                *entry = merged;
                let dc = patch.discard.get_or_insert_with(|| clone_zones(&state.discard));
                dc.insert(player.to_string(), vec![]);
                patch.rng = Some(after);
            }
        }
    }
    patch
}

fn produce(def: &GameDefinition, state: &GameState) -> Map<Counts> {
    let mut resources = clone_counts(&state.resources);
    for player in &def.players {
        let r = resources.entry(player.clone()).or_default();
        for p in def.production.iter().flatten() {
            let from = r.get(&p.from).copied().unwrap_or(0);
            bump(r, &p.resource, from);
        }
    }
    resources
}

fn by_initiative(def: &GameDefinition, state: &GameState) -> Vec<String> {
    let declared = state.initiative.clone().unwrap_or_default();
    let mut seats: Vec<(usize, &String)> = def.turn.order.iter().enumerate().collect();
    // Unset = Infinity: sorts after every declared value; ties keep seat order.
    seats.sort_by_key(|(seat, p)| (declared.get(*p).map_or((1, 0), |v| (0, *v)), *seat));
    seats.into_iter().map(|(_, p)| p.clone()).collect()
}

fn rotate_hands(def: &GameDefinition, state: &GameState) -> Map<Vec<String>> {
    let order = &def.turn.order;
    let n = order.len() as i64;
    let shift = def.pass_hands.as_ref().map_or(0, |p| p.direction).rem_euclid(n.max(1));
    let mut hand = Map::new();
    for i in 0..n {
        let from = &order[((i - shift + n) % n) as usize];
        hand.insert(order[i as usize].clone(), zone(&state.hand, from).to_vec());
    }
    hand
}

fn complete_sets(state: &GameState, player: &str, n: Option<i64>) -> i64 {
    let Some(n) = n.filter(|&n| n > 0) else { return 0 };
    let mut counts: HashMap<&String, i64> = HashMap::new();
    for card in zone(&state.discard, player) {
        *counts.entry(card).or_insert(0) += 1;
    }
    counts.values().map(|held| held / n).sum()
}

fn has_majority(def: &GameDefinition, state: &GameState, player: &str) -> bool {
    let owner = owner_map(def);
    let mut count: HashMap<Option<&String>, i64> = HashMap::new();
    for (id, node) in &state.pieces {
        if node.is_some() {
            *count.entry(owner.get(id)).or_insert(0) += 1;
        }
    }
    let of = |p: &str| count.iter().find(|(k, _)| k.map(String::as_str) == Some(p)).map_or(0, |(_, v)| *v);
    let mine = of(player);
    def.players.iter().all(|p| p == player || of(p) < mine)
}

fn tallest_pile(state: &GameState) -> i64 {
    let mut per: HashMap<&String, i64> = HashMap::new();
    let mut tallest = 0;
    for node in state.pieces.values().flatten() {
        let c = per.entry(node).or_insert(0);
        *c += 1;
        tallest = tallest.max(*c);
    }
    tallest
}

fn recall_pieces(def: &GameDefinition, state: &GameState) -> Map<Option<String>> {
    let kind = def.recall.as_ref().and_then(|r| r.kind.as_ref());
    let mut pieces = state.pieces.clone();
    for p in def.pieces() {
        if kind.is_none() || p.kind.as_ref() == kind {
            pieces.insert(p.id.clone(), None);
        }
    }
    pieces
}

fn score_objectives(def: &GameDefinition, mut state: GameState) -> GameState {
    let Some(objectives) = def.objectives.as_ref().filter(|o| !o.is_empty()) else { return state };
    let mut points = state.points.clone().unwrap_or_default();
    for player in &def.players {
        for obj in objectives {
            if obj.player.as_ref().is_some_and(|p| p != player) {
                continue;
            }
            let n = obj.params.as_ref().and_then(|p| p.n);
            match obj.primitive {
                WinPrimitive::SetCollection => bump(&mut points, player, obj.points * complete_sets(&state, player, n)),
                WinPrimitive::AdjacencyScoring => {
                    bump(&mut points, player, obj.points * adjacent_pairs(def, &state, player))
                }
                prim => {
                    if leaf_holds(def, &state, prim, player, obj.params.as_ref()) {
                        bump(&mut points, player, obj.points);
                    }
                }
            }
        }
    }
    state.points = Some(points);
    state
}

fn highest_scorer(def: &GameDefinition, state: &GameState) -> Option<String> {
    let mut best: Option<&String> = None;
    let mut best_score: Option<i64> = None;
    let mut tied = false;
    for player in &def.players {
        let score = state.points.as_ref().and_then(|p| p.get(player)).copied().unwrap_or(0);
        if best_score.is_none_or(|b| score > b) {
            best_score = Some(score);
            best = Some(player);
            tied = false;
        } else if Some(score) == best_score {
            tied = true;
        }
    }
    if tied { None } else { best.cloned() }
}

fn combinations(items: &[String], k: usize) -> Vec<Vec<String>> {
    if k > items.len() {
        return vec![];
    }
    if k == 0 {
        return vec![vec![]];
    }
    if k == items.len() {
        return vec![items.to_vec()];
    }
    let (head, rest) = (&items[0], &items[1..]);
    let mut out: Vec<Vec<String>> = combinations(rest, k - 1)
        .into_iter()
        .map(|mut c| {
            c.insert(0, head.clone());
            c
        })
        .collect();
    out.extend(combinations(rest, k));
    out
}

fn lowest_reserve(def: &GameDefinition, state: &GameState, player: &str, kind: Option<&String>) -> Option<String> {
    let mut ids: Vec<&String> = def
        .pieces()
        .iter()
        .filter(|p| p.owner == player && is_reserve(state, &p.id) && (kind.is_none() || kind_of(state, p) == kind))
        .map(|p| &p.id)
        .collect();
    ids.sort();
    ids.first().map(|s| (*s).clone())
}

/// The state as one player may see it (axis G). Engine state is complete; this is a projection.
pub fn view(def: &GameDefinition, state: &GameState, viewer: &str) -> GameState {
    if state.hand.is_none()
        && state.deck_zone.is_none()
        && state.roles.is_none()
        && def.kind_visibility.is_none()
        && !def.pieces().iter().any(|p| truthy(p.hidden))
    {
        return state.clone();
    }
    let hide = |cards: &Vec<String>| cards.iter().map(|_| "hidden".to_string()).collect::<Vec<_>>();
    let sees_own = def.hand_visibility.as_deref().unwrap_or("own") == "own";
    let mut out = state.clone();
    if let Some(hand) = &state.hand {
        out.hand = Some(
            hand.iter()
                .map(|(p, c)| (p.clone(), if (p == viewer) == sees_own { c.clone() } else { hide(c) }))
                .collect(),
        );
    }
    if let Some(dz) = &state.deck_zone {
        out.deck_zone = Some(dz.iter().map(|(p, c)| (p.clone(), hide(c))).collect());
    }
    if let Some(roles) = &state.roles {
        out.roles = Some(
            roles
                .iter()
                .map(|(p, r)| (p.clone(), if p == viewer { r.clone() } else { "hidden".into() }))
                .collect(),
        );
    }
    let secret_ballot = has_rule(def, |m| m.rule == MoveRule::QuestVote);
    if let (true, Some(votes)) = (secret_ballot, &state.votes) {
        out.votes = Some(
            votes
                .iter()
                .map(|(p, c)| (p.clone(), if p == viewer { c.clone() } else { "hidden".into() }))
                .collect(),
        );
    }
    let owner = owner_map(def);
    if let (Some(_), Some(kinds)) = (def.kind_visibility.as_ref().filter(|v| !v.is_empty()), &state.kinds) {
        out.kinds = Some(
            kinds
                .iter()
                .map(|(id, k)| {
                    let visible = owner.get(id).map(String::as_str) == Some(viewer);
                    (id.clone(), if visible { k.clone() } else { "hidden".into() })
                })
                .collect(),
        );
    }
    let hidden_ids: HashSet<&String> =
        def.pieces().iter().filter(|p| truthy(p.hidden) && p.owner != viewer).map(|p| &p.id).collect();
    if !hidden_ids.is_empty() {
        out.pieces = state
            .pieces
            .iter()
            .map(|(id, n)| (id.clone(), if hidden_ids.contains(id) { None } else { n.clone() }))
            .collect();
    }
    out
}

fn leaf_holds(def: &GameDefinition, state: &GameState, primitive: WinPrimitive, player: &str, params: Option<&WinParams>) -> bool {
    let n = params.and_then(|p| p.n);
    // `x >= (n ?? Infinity)`: with no n, never.
    let at_least = |v: i64, n: Option<i64>| n.is_some_and(|n| v >= n);
    use WinPrimitive as W;
    match primitive {
        W::NoLegalMoves => no_legal_moves(def, state, player),
        W::LineOfN => line_of_n(def, state, player, n.unwrap_or(0)),
        W::Elimination => elimination(def, state, player),
        W::RaceToGoal => race_to_goal(def, state, player, params.and_then(|p| p.nodes.as_deref())),
        W::IsThreatened => is_threatened(def, state, player),
        W::Threshold => at_least(state.points.as_ref().and_then(|p| p.get(player)).copied().unwrap_or(0), n),
        W::TeamElimination => team_elimination(def, state, player),
        W::TeamParity => team_parity(def, state, player),
        W::TeamThreshold => at_least(state.team_score.as_ref().and_then(|t| t.get(player)).copied().unwrap_or(0), n),
        W::RejectionLimit => at_least(state.rejection_streak.unwrap_or(0), n),
        W::SequenceComplete => at_least(state.stack_top.unwrap_or(0), def.sequence.as_ref().map(|s| s.max)),
        W::StrikeLimit => at_least(state.strikes.unwrap_or(0), n),
        W::RoundLimit => at_least(state.round.unwrap_or(0), n.or(def.rounds)),
        W::PileLimit => at_least(tallest_pile(state), n),
        W::AllPassed => state.pass_streak.unwrap_or(0) >= def.players.len() as i64,
        W::Majority => has_majority(def, state, player),
        _ => false,
    }
}

fn primitive_holds(def: &GameDefinition, state: &GameState, wc: &WinConditionDef, player: &str) -> bool {
    if wc.primitive == WinPrimitive::All {
        return wc.of.iter().flatten().all(|s| {
            let v = leaf_holds(def, state, s.primitive, player, s.params.as_ref());
            if truthy(s.not) { !v } else { v }
        });
    }
    leaf_holds(def, state, wc.primitive, player, wc.params.as_ref())
}

fn evaluate_win(def: &GameDefinition, mut state: GameState, last_moved: &str) -> GameState {
    for wc in &def.win_conditions {
        let subject = match wc.subject.as_str() {
            "active" => active_player(def, &state),
            "lastMoved" => last_moved.to_string(),
            s => s.to_string(),
        };
        if !primitive_holds(def, &state, wc, &subject) {
            continue;
        }
        state.status = Status::Ended;
        match wc.outcome {
            Outcome::SubjectWins => state.winner = Some(subject),
            Outcome::Draw => state.winner = None,
            Outcome::MostPointsWins => {
                let mut scored = score_objectives(def, state);
                scored.winner = highest_scorer(def, &scored);
                scored.status = Status::Ended;
                return scored;
            }
            Outcome::ActiveLoses => state.winner = def.turn.order.iter().find(|p| **p != subject).cloned(),
        }
        return state;
    }
    state
}

fn market_refill(def: &GameDefinition, state: &GameState, market: &mut Vec<String>) -> usize {
    let mut deck_pos = state.deck_pos.unwrap_or(0);
    let deck: &[String] = state
        .deck
        .as_deref()
        .or_else(|| def.market.as_ref().map(|m| m.deck.as_slice()))
        .unwrap_or(&[]);
    if deck_pos < deck.len() {
        market.push(deck[deck_pos].clone());
        deck_pos += 1;
    }
    deck_pos
}

fn resolve_auction(def: &GameDefinition, st: &mut GameState) {
    let winner = st.high_bidder.clone().flatten();
    let lot = st.market.as_ref().and_then(|m| m.first()).cloned();
    let (Some(winner), Some(lot)) = (winner, lot) else {
        st.high_bid = Some(0);
        st.high_bidder = Some(None);
        return;
    };
    let currency = &def.auction.as_ref().expect("auction").resource;
    let price = st.high_bid.unwrap_or(0);
    let mut resources = clone_counts(&st.resources);
    bump(resources.entry(winner.clone()).or_default(), currency, -price);
    let mut supply = st.supply.clone().unwrap_or_default();
    bump(&mut supply, currency, price);
    let mut points = st.points.clone().unwrap_or_default();
    let lot_points = def.cards.as_ref().and_then(|c| c.get(&lot)).map_or(0, |c| c.points);
    bump(&mut points, &winner, lot_points);
    let mut market: Vec<String> = st.market.iter().flatten().filter(|c| **c != lot).cloned().collect();
    let deck_pos = market_refill(def, st, &mut market);
    st.resources = Some(resources);
    st.supply = Some(supply);
    st.points = Some(points);
    st.market = Some(market);
    st.deck_pos = Some(deck_pos);
    st.high_bid = Some(0);
    st.high_bidder = Some(None);
}

/// Pass the turn (or keep it) and run the round-boundary hooks, then check for a win.
/// `next` is `{ ...state, ...patch }`; `pass_set` says whether the patch set passStreak.
fn advance(def: &GameDefinition, state: &GameState, mut next: GameState, pass_set: bool, mover: &str) -> GameState {
    let (ap_left, keeps) = match def.action_points {
        Some(ap) => {
            let left = state.ap_left.unwrap_or(ap) - 1;
            (left, left > 0)
        }
        None => (0, false),
    };
    let order_len = order_of(def, state).len().max(1);
    let turn_index = if keeps { state.turn_index } else { (state.turn_index + 1) % order_len };
    let wrapped = !keeps && turn_index == 0;
    let phase_index = match &def.phases {
        Some(ph) if wrapped => Some((state.phase_index.unwrap_or(0) + 1) % ph.len().max(1)),
        _ => state.phase_index,
    };
    let round_ended = wrapped && (def.phases.is_none() || phase_index == Some(0));
    let round = if round_ended && def.rounds.is_some() { Some(state.round.unwrap_or(0) + 1) } else { state.round };

    next.status = Status::Playing;
    next.winner = None;
    next.turn_index = turn_index;
    if round.is_some() {
        next.round = round;
    }
    if phase_index.is_some() {
        next.phase_index = phase_index;
    }
    if let Some(ap) = def.action_points {
        next.ap_left = Some(if keeps { ap_left } else { ap });
    }
    if state.pass_streak.is_some() && !pass_set {
        next.pass_streak = Some(0);
    }
    if round_ended && def.production.is_some() {
        next.resources = Some(produce(def, &next));
    }
    if round_ended && def.auction.is_some() {
        resolve_auction(def, &mut next);
    }
    if round_ended && def.recall.is_some() {
        next.pieces = recall_pieces(def, &next);
    }
    if round_ended && def.pass_hands.is_some() {
        next.hand = Some(rotate_hands(def, &next));
    }
    if wrapped && def.turn.order_by.as_deref() == Some("initiative") {
        next.order = Some(by_initiative(def, &next));
        if round_ended {
            next.initiative = Some(Map::new());
        }
    }
    if round_ended && def.action_dice.is_some() {
        let (pool, after) = roll_dice_pool(def, next.rng.unwrap_or(0));
        next.dice_pool = Some(pool);
        next.rng = Some(after);
    }
    evaluate_win(def, next, mover)
}

fn illegal() -> EngineError {
    EngineError::new("ILLEGAL_MOVE")
}

fn find_legal(def: &GameDefinition, state: &GameState, player: &str, f: impl Fn(&LegalMove) -> bool) -> Result<LegalMove> {
    legal_moves_for(def, state, player).into_iter().find(f).ok_or_else(illegal)
}

fn alive_count(state: &GameState) -> usize {
    state.alive.iter().flatten().filter(|(_, a)| **a).count()
}

fn with_vote(state: &GameState, voter: &str, value: &str) -> Map<String> {
    let mut votes = state.votes.clone().unwrap_or_default();
    votes.insert(voter.to_string(), value.to_string());
    votes
}

pub fn apply_command(def: &GameDefinition, state: &GameState, cmd: &Command) -> Result<GameState> {
    if state.status != Status::Playing {
        return Err(EngineError::new("GAME_ENDED"));
    }
    let mover = active_player(def, state);
    let mover = mover.as_str();

    match cmd {
        Command::Move { piece, to } => {
            let pdef = def.pieces().iter().find(|p| &p.id == piece).ok_or_else(|| EngineError::new("UNKNOWN_PIECE"))?;
            if pdef.owner != mover {
                return Err(EngineError::new("NOT_YOUR_PIECE"));
            }
            let Some(from_node) = piece_node(state, piece).cloned() else {
                return Err(EngineError::new("PIECE_IN_RESERVE"));
            };
            let chosen =
                find_legal(def, state, mover, |m| m.piece.as_ref() == Some(piece) && m.to.as_ref() == Some(to))?;
            let mut pieces = state.pieces.clone();
            match (&chosen.resolve, &chosen.captures) {
                (Some(CaptureMode::ByRank), Some(defender)) => {
                    let rank_of = |id: &str| {
                        let kind = state
                            .kinds
                            .as_ref()
                            .and_then(|k| k.get(id))
                            .or_else(|| def.pieces().iter().find(|p| p.id == id).and_then(|p| p.kind.as_ref()))
                            .map_or("", String::as_str);
                        def.ranks.as_ref().and_then(|r| r.get(kind)).copied().unwrap_or(0)
                    };
                    let (a, d) = (rank_of(piece), rank_of(defender));
                    if a > d {
                        pieces.insert(piece.clone(), Some(to.clone()));
                        pieces.insert(defender.clone(), None);
                    } else if a < d {
                        pieces.insert(piece.clone(), None);
                    } else {
                        pieces.insert(piece.clone(), None);
                        pieces.insert(defender.clone(), None);
                    }
                }
                _ => {
                    pieces.insert(piece.clone(), Some(to.clone()));
                    if let Some(c) = &chosen.captures {
                        pieces.insert(c.clone(), None);
                    }
                }
            }
            let paid = pay_cost(state, mover, chosen.cost.as_ref());
            let fired = match &chosen.effects {
                Some(effects) if move_when_holds(def, state, mover, &chosen) => {
                    let mut ctx = state.clone();
                    apply_paid(&mut ctx, &paid);
                    ctx.pieces = pieces.clone();
                    let last = state.last_move.as_ref().and_then(|l| l.as_ref()).map(|l| l.piece.as_str());
                    apply_effects(def, &ctx, mover, effects, Some(piece), last)
                }
                _ => EffectPatch::default(),
            };
            let fired_moved = fired.moved.clone();
            // patch = { pieces, ...spendDie, ...paid, ...fired, moved?, lastMove? }
            let mut next = state.clone();
            next.pieces = pieces;
            if let Some(pool) = spend_die(state, chosen.die.as_ref()) {
                next.dice_pool = Some(pool);
            }
            apply_paid(&mut next, &paid);
            fired.apply(&mut next);
            if let Some(m) = &state.moved {
                let mut m = m.clone();
                for (k, v) in fired_moved.into_iter().flatten() {
                    m.insert(k, v);
                }
                m.insert(piece.clone(), true);
                next.moved = Some(m);
            }
            if state.last_move.is_some() {
                next.last_move = Some(Some(LastMove { piece: piece.clone(), from: from_node, to: to.clone() }));
            }
            if state.chained.is_some() {
                let mut probe = next.clone();
                probe.chained = Some(Some(piece.clone()));
                let continues = chosen.chain == Some(true)
                    && chosen.captures.is_some()
                    && !pseudo_moves_for(def, &probe, mover, false).is_empty();
                if continues {
                    probe.status = Status::Playing;
                    probe.winner = None;
                    return Ok(evaluate_win(def, probe, mover));
                }
                next.chained = Some(None);
            }
            Ok(advance(def, state, next, false, mover))
        }

        Command::Place { to } => {
            let chosen = find_legal(def, state, mover, |m| m.rule == MoveRule::Place && m.to.as_ref() == Some(to))?;
            let reserve =
                lowest_reserve(def, state, mover, chosen.kind.as_ref()).ok_or_else(|| EngineError::new("NO_RESERVE"))?;
            let paid = pay_cost(state, mover, chosen.cost.as_ref());
            let gained = def.node_effects.as_ref().and_then(|n| n.get(to)).map(|effects| {
                let mut ctx = state.clone();
                apply_paid(&mut ctx, &paid);
                apply_effects(def, &ctx, mover, effects, None, None)
            });
            let mut next = state.clone();
            next.pieces.insert(reserve, Some(to.clone()));
            if let Some(pool) = spend_die(state, chosen.die.as_ref()) {
                next.dice_pool = Some(pool);
            }
            apply_paid(&mut next, &paid);
            if let Some(g) = gained {
                g.apply(&mut next);
            }
            Ok(advance(def, state, next, false, mover))
        }

        Command::Gain { resource } => {
            find_legal(def, state, mover, |m| m.rule == MoveRule::Gain && m.resource.as_ref() == Some(resource))?;
            let mut supply = state.supply.clone().unwrap_or_default();
            bump(&mut supply, resource, -1);
            let mut resources = clone_counts(&state.resources);
            bump(resources.entry(mover.to_string()).or_default(), resource, 1);
            let mut next = state.clone();
            next.supply = Some(supply);
            next.resources = Some(resources);
            Ok(advance(def, state, next, false, mover))
        }

        Command::Buy { card } => {
            let chosen = find_legal(def, state, mover, |m| m.rule == MoveRule::Buy && m.card.as_ref() == Some(card))?;
            let cdef = def.cards.as_ref().and_then(|c| c.get(card)).ok_or_else(illegal)?;
            let mut supply = state.supply.clone().unwrap_or_default();
            let mut resources = clone_counts(&state.resources);
            for (gem, need) in cdef.cost.iter().flatten() {
                let bonus =
                    state.bonuses.as_ref().and_then(|b| b.get(mover)).and_then(|b| b.get(gem)).copied().unwrap_or(0);
                let pay = (need - bonus).max(0);
                bump(resources.entry(mover.to_string()).or_default(), gem, -pay);
                bump(&mut supply, gem, pay);
            }
            let mut points = state.points.clone().unwrap_or_default();
            bump(&mut points, mover, cdef.points);
            let mut bonuses = clone_counts(&state.bonuses);
            if let Some(b) = &cdef.bonus {
                bump(bonuses.entry(mover.to_string()).or_default(), b, 1);
            }
            let mut market: Vec<String> = state.market.iter().flatten().filter(|c| *c != card).cloned().collect();
            let deck_pos = market_refill(def, state, &mut market);
            let mut next = state.clone();
            next.supply = Some(supply);
            next.resources = Some(resources);
            next.points = Some(points);
            next.bonuses = Some(bonuses);
            next.market = Some(market);
            next.deck_pos = Some(deck_pos);
            match chosen.into {
                Some(IntoZone::Discard) => {
                    let mut z = clone_zones(&state.discard);
                    z.entry(mover.to_string()).or_default().push(card.clone());
                    next.discard = Some(z);
                }
                Some(IntoZone::Hand) => {
                    let mut z = clone_zones(&state.hand);
                    z.entry(mover.to_string()).or_default().push(card.clone());
                    next.hand = Some(z);
                }
                None => {}
            }
            Ok(advance(def, state, next, false, mover))
        }

        Command::Bid { amount } => {
            find_legal(def, state, mover, |m| m.rule == MoveRule::Bid && m.amount == Some(*amount))?;
            let mut next = state.clone();
            next.high_bid = Some(*amount);
            next.high_bidder = Some(Some(mover.to_string()));
            Ok(advance(def, state, next, false, mover))
        }

        Command::Pass => {
            find_legal(def, state, mover, |m| m.rule == MoveRule::Pass)?;
            let mut next = state.clone();
            next.pass_streak = Some(state.pass_streak.unwrap_or(0) + 1);
            Ok(advance(def, state, next, true, mover))
        }

        Command::Trade { with } => {
            let chosen = find_legal(def, state, mover, |m| m.rule == MoveRule::Trade && m.with.as_ref() == Some(with))?;
            let mut resources = clone_counts(&state.resources);
            for (r, n) in chosen.give.iter().flatten() {
                bump(resources.entry(mover.to_string()).or_default(), r, -n);
                bump(resources.entry(with.clone()).or_default(), r, *n);
            }
            for (r, n) in chosen.get.iter().flatten() {
                bump(resources.entry(with.clone()).or_default(), r, -n);
                bump(resources.entry(mover.to_string()).or_default(), r, *n);
            }
            let mut next = state.clone();
            next.resources = Some(resources);
            Ok(advance(def, state, next, false, mover))
        }

        Command::Roll => {
            find_legal(def, state, mover, |m| m.rule == MoveRule::Roll)?;
            let rng = next_rng(state.rng.or(def.rng_seed).unwrap_or(0));
            let die = (rng % 6) as i64 + 1;
            let press_luck = def.moves.iter().find(|m| m.rule == MoveRule::Roll).and_then(|m| m.press_luck);
            let mut next = state.clone();
            next.status = Status::Playing;
            next.winner = None;
            next.rng = Some(rng);
            if press_luck == Some(false) {
                next.pending = Some(die);
                return Ok(evaluate_win(def, next, mover));
            }
            if die == 1 {
                let mut next = state.clone();
                next.rng = Some(rng);
                next.pending = Some(0);
                return Ok(advance(def, state, next, false, mover));
            }
            next.pending = Some(state.pending.unwrap_or(0) + die);
            Ok(evaluate_win(def, next, mover))
        }

        Command::TrackMove { piece } => {
            let chosen =
                find_legal(def, state, mover, |m| m.rule == MoveRule::TrackMove && m.piece.as_ref() == Some(piece))?;
            let to = chosen.to.clone().expect("trackMove has a destination");
            let gained = def
                .node_effects
                .as_ref()
                .and_then(|n| n.get(&to))
                .map(|effects| apply_effects(def, state, mover, effects, Some(piece), None));
            let mut walked = state.pieces.clone();
            walked.insert(piece.clone(), Some(to));
            for sent in chosen.returns.iter().flatten() {
                let home = def.pieces().iter().find(|q| &q.id == sent).and_then(|q| q.node.clone());
                walked.insert(sent.clone(), home);
            }
            let mut next = state.clone();
            next.pieces = walked;
            next.pending = Some(0);
            if let Some(g) = gained {
                g.apply(&mut next);
            }
            Ok(advance(def, state, next, false, mover))
        }

        Command::Hold => {
            find_legal(def, state, mover, |m| m.rule == MoveRule::Hold)?;
            let mut points = state.points.clone().unwrap_or_default();
            bump(&mut points, mover, state.pending.unwrap_or(0));
            let mut next = state.clone();
            next.points = Some(points);
            next.pending = Some(0);
            Ok(advance(def, state, next, false, mover))
        }

        Command::Draw => {
            find_legal(def, state, mover, |m| m.rule == MoveRule::Draw)?;
            let mut deck_zone = clone_zones(&state.deck_zone);
            let mut discard = clone_zones(&state.discard);
            let mut hand = clone_zones(&state.hand);
            let mut rng = state.rng.or(def.rng_seed).unwrap_or(0);
            let dz = deck_zone.entry(mover.to_string()).or_default();
            if dz.is_empty() {
                let dc = discard.entry(mover.to_string()).or_default();
                let (shuffled, after) = seeded_shuffle(dc, rng);
                *dz = shuffled;
                dc.clear();
                rng = after;
            }
            let card = dz.remove(0);
            hand.entry(mover.to_string()).or_default().push(card);
            let mut next = state.clone();
            next.deck_zone = Some(deck_zone);
            next.discard = Some(discard);
            next.hand = Some(hand);
            next.rng = Some(rng);
            Ok(advance(def, state, next, false, mover))
        }

        Command::Play { card } => {
            let chosen = find_legal(def, state, mover, |m| m.rule == MoveRule::Play && m.card.as_ref() == Some(card))?;
            let mut hand = clone_zones(&state.hand);
            let h = hand.entry(mover.to_string()).or_default();
            if let Some(i) = h.iter().position(|c| c == card) {
                h.remove(i);
            }
            let cdef = def.cards.as_ref().and_then(|c| c.get(card));
            let mut points = state.points.clone().unwrap_or_default();
            bump(&mut points, mover, cdef.map_or(0, |c| c.points));
            let paid = pay_cost(state, mover, chosen.cost.as_ref());
            let effects = cdef.and_then(|c| c.effects.as_ref()).map(|effects| {
                let mut ctx = state.clone();
                apply_paid(&mut ctx, &paid);
                ctx.points = Some(points.clone());
                apply_effects(def, &ctx, mover, effects, None, None)
            });
            let mut discard = effects
                .as_ref()
                .and_then(|e| e.discard.clone())
                .unwrap_or_else(|| clone_zones(&state.discard));
            discard.entry(mover.to_string()).or_default().push(card.clone());
            let initiative = match (def.turn.order_by.as_deref(), cdef.and_then(|c| c.value)) {
                (Some("initiative"), Some(v)) => {
                    let mut i = state.initiative.clone().unwrap_or_default();
                    i.insert(mover.to_string(), v);
                    Some(i)
                }
                _ => None,
            };
            // { hand, points, ...paid, ...effects, discard, initiative? }
            let mut next = state.clone();
            next.hand = Some(hand);
            next.points = Some(points);
            apply_paid(&mut next, &paid);
            if let Some(e) = effects {
                e.apply(&mut next);
            }
            next.discard = Some(discard);
            if initiative.is_some() {
                next.initiative = initiative;
            }
            Ok(advance(def, state, next, false, mover))
        }

        Command::Vote { voter, target } => {
            find_legal(def, state, voter, |m| {
                m.rule == MoveRule::Vote && m.voter.as_ref() == Some(voter) && m.to.as_ref() == Some(target)
            })?;
            let votes = with_vote(state, voter, target);
            let mut next = state.clone();
            if votes.len() < alive_count(state) {
                next.votes = Some(votes);
                return Ok(next);
            }
            let mut tally: Map<i64> = Map::new();
            for t in votes.values() {
                bump(&mut tally, t, 1);
            }
            let max = tally.values().copied().max().unwrap_or(0);
            let mut top: Vec<&String> = tally.iter().filter(|(_, v)| **v == max).map(|(k, _)| k).collect();
            top.sort();
            let eliminated = top[0].clone();
            let mut alive = state.alive.clone().unwrap_or_default();
            alive.insert(eliminated, false);
            next.alive = Some(alive);
            next.votes = Some(Map::new());
            Ok(evaluate_win(def, next, voter))
        }

        Command::PlaySequence { index } => {
            find_legal(def, state, mover, |m| m.rule == MoveRule::PlaySequence && m.index == Some(*index))?;
            let mut hand = clone_zones(&state.hand);
            let mut discard = clone_zones(&state.discard);
            let card = hand.entry(mover.to_string()).or_default().remove(*index);
            let mut stack_top = state.stack_top.unwrap_or(0);
            let mut strikes = state.strikes.unwrap_or(0);
            let value = def.cards.as_ref().and_then(|c| c.get(&card)).and_then(|c| c.value).unwrap_or(0);
            if value == stack_top + 1 {
                stack_top += 1;
            } else {
                strikes += 1;
                discard.entry(mover.to_string()).or_default().push(card);
            }
            let mut next = state.clone();
            next.hand = Some(hand);
            next.discard = Some(discard);
            next.stack_top = Some(stack_top);
            next.strikes = Some(strikes);
            Ok(advance(def, state, next, false, mover))
        }

        Command::QuestVote { voter, choice } => {
            find_legal(def, state, voter, |m| {
                m.rule == MoveRule::QuestVote && m.voter.as_ref() == Some(voter) && m.to.as_ref() == Some(choice)
            })?;
            let votes = with_vote(state, voter, choice);
            let required = state.proposed_team.as_ref().map_or_else(|| alive_count(state), Vec::len);
            let mut next = state.clone();
            if votes.len() < required {
                next.votes = Some(votes);
                return Ok(next);
            }
            let outcome = if votes.values().any(|v| v == "fail") { "fail" } else { "succeed" };
            let scoring = match (&def.quest_outcome_teams, outcome) {
                (Some(t), "fail") => t.fail.clone(),
                (Some(t), _) => t.succeed.clone(),
                (None, o) => o.to_string(),
            };
            let mut team_score = state.team_score.clone().unwrap_or_default();
            bump(&mut team_score, &scoring, 1);
            next.team_score = Some(team_score);
            next.votes = Some(Map::new());
            next.round = Some(state.round.unwrap_or(0) + 1);
            if def.quest_team_size.is_some() {
                next.leader_index = Some((state.leader_index.unwrap_or(0) + 1) % def.turn.order.len().max(1));
                next.rejection_streak = Some(0);
                next.phase = Some("propose".into());
                next.proposed_team = None;
            }
            Ok(evaluate_win(def, next, voter))
        }

        Command::Propose { leader, team } => {
            find_legal(def, state, leader, |m| {
                m.rule == MoveRule::Propose
                    && m.voter.as_ref() == Some(leader)
                    && m.team.as_ref().is_some_and(|t| same_team(t, team))
            })?;
            let mut next = state.clone();
            next.proposed_team = Some(team.clone());
            next.phase = Some("approve".into());
            next.votes = Some(Map::new());
            Ok(next)
        }

        Command::Approve { voter, choice } => {
            find_legal(def, state, voter, |m| {
                m.rule == MoveRule::Approve && m.voter.as_ref() == Some(voter) && m.to.as_ref() == Some(choice)
            })?;
            let votes = with_vote(state, voter, choice);
            let alive = alive_count(state);
            let mut next = state.clone();
            if votes.len() < alive {
                next.votes = Some(votes);
                return Ok(next);
            }
            let approvals = votes.values().filter(|v| *v == "approve").count();
            next.votes = Some(Map::new());
            if approvals * 2 > alive {
                next.phase = Some("quest".into());
                return Ok(next);
            }
            next.phase = Some("propose".into());
            next.leader_index = Some((state.leader_index.unwrap_or(0) + 1) % def.turn.order.len().max(1));
            next.rejection_streak = Some(state.rejection_streak.unwrap_or(0) + 1);
            next.proposed_team = None;
            Ok(evaluate_win(def, next, voter))
        }
    }
}

fn same_team(a: &[String], b: &[String]) -> bool {
    let mut a = a.to_vec();
    let mut b = b.to_vec();
    a.sort();
    b.sort();
    a == b
}

/// Replay a command sequence from the initial state — the basis of Golden Replay.
/// On failure, reports the index of the command that was rejected.
pub fn replay(def: &GameDefinition, commands: &[Command]) -> std::result::Result<Vec<GameState>, (usize, EngineError)> {
    let mut state = create_initial_state(def).map_err(|e| (0, e))?;
    let mut out = Vec::with_capacity(commands.len());
    for (i, cmd) in commands.iter().enumerate() {
        state = apply_command(def, &state, cmd).map_err(|e| (i, e))?;
        out.push(state.clone());
    }
    Ok(out)
}
