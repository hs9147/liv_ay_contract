//! Mechanics primitive library — mirror of `engine/primitives.ts`. Win conditions are
//! combinations of these, never named per-game rules.

use std::collections::{HashMap, HashSet};

use crate::board::{build_board, facing, owner_map};
use crate::engine::{legal_moves_for, pseudo_moves_for};
use crate::types::{BoardDef, GameDefinition, GameState};

pub fn no_legal_moves(def: &GameDefinition, state: &GameState, player: &str) -> bool {
    legal_moves_for(def, state, player).is_empty()
}

const LINE_DIRECTIONS: [(i64, i64); 4] = [(1, 0), (0, 1), (1, 1), (1, -1)];

pub fn line_of_n(def: &GameDefinition, state: &GameState, player: &str, n: i64) -> bool {
    if n <= 0 || def.board.is_none() {
        return false;
    }
    let board = build_board(def, Some(state));
    let owner = owner_map(def);
    let mut own: HashSet<(i64, i64)> = HashSet::new();
    for (piece, node) in &state.pieces {
        let Some(node) = node else { continue };
        if owner.get(piece).map(String::as_str) != Some(player) {
            continue;
        }
        if let Some(c) = board.coord_of(node) {
            own.insert(c);
        }
    }
    if (own.len() as i64) < n {
        return false;
    }
    for &(x, y) in &own {
        for (dx, dy) in LINE_DIRECTIONS {
            let mut count = 1;
            let (mut nx, mut ny) = (x + dx, y + dy);
            while own.contains(&(nx, ny)) {
                count += 1;
                if count >= n {
                    return true;
                }
                nx += dx;
                ny += dy;
            }
        }
    }
    false
}

pub fn team_elimination(def: &GameDefinition, state: &GameState, team: &str) -> bool {
    let (Some(role_teams), Some(roles), Some(alive)) = (&def.role_teams, &state.roles, &state.alive) else {
        return false;
    };
    roles.iter().all(|(player, role)| {
        role_teams.get(role).map(String::as_str) == Some(team) || !alive.get(player).copied().unwrap_or(false)
    })
}

pub fn team_parity(def: &GameDefinition, state: &GameState, team: &str) -> bool {
    let (Some(role_teams), Some(roles), Some(alive)) = (&def.role_teams, &state.roles, &state.alive) else {
        return false;
    };
    let mut own = 0;
    let mut others: HashMap<Option<&String>, i64> = HashMap::new();
    for (player, role) in roles {
        if !alive.get(player).copied().unwrap_or(false) {
            continue;
        }
        let t = role_teams.get(role);
        if t.map(String::as_str) == Some(team) {
            own += 1;
        } else {
            *others.entry(t).or_insert(0) += 1;
        }
    }
    own != 0 && others.values().all(|&n| own >= n)
}

pub fn elimination(def: &GameDefinition, state: &GameState, player: &str) -> bool {
    def.pieces()
        .iter()
        .filter(|p| p.owner != player)
        .all(|p| state.pieces.get(&p.id).is_none_or(|n| n.is_none()))
}

pub fn is_threatened(def: &GameDefinition, state: &GameState, player: &str) -> bool {
    let Some(royal) = &def.royal else { return false };
    let royal_ids: HashSet<&str> = def
        .pieces()
        .iter()
        .filter(|p| {
            p.owner == player
                && state.kinds.as_ref().and_then(|k| k.get(&p.id)).or(p.kind.as_ref()) == Some(&royal.kind)
        })
        .map(|p| p.id.as_str())
        .collect();
    if royal_ids.is_empty() {
        return false;
    }
    for enemy in &def.turn.order {
        if enemy == player {
            continue;
        }
        for m in pseudo_moves_for(def, state, enemy, false) {
            if m.captures.as_deref().is_some_and(|c| royal_ids.contains(c)) {
                return true;
            }
        }
    }
    false
}

pub fn race_to_goal(def: &GameDefinition, state: &GameState, player: &str, goal_nodes: Option<&[String]>) -> bool {
    let owner = owner_map(def);
    let mine = |piece: &String| owner.get(piece).map(String::as_str) == Some(player);
    if let Some(goal) = goal_nodes.filter(|g| !g.is_empty()) {
        return state
            .pieces
            .iter()
            .any(|(piece, node)| node.as_ref().is_some_and(|n| mine(piece) && goal.contains(n)));
    }
    let Some(BoardDef::SquareGrid { height, .. }) = &def.board else { return false };
    let goal_y = if facing(def, player) > 0 { height - 1 } else { 0 };
    let board = build_board(def, Some(state));
    state.pieces.iter().any(|(piece, node)| {
        node.as_ref()
            .is_some_and(|n| mine(piece) && board.coord_of(n).is_some_and(|c| c.1 == goal_y))
    })
}

pub fn adjacent_pairs(def: &GameDefinition, state: &GameState, player: &str) -> i64 {
    if def.board.is_none() {
        return 0;
    }
    let board = build_board(def, Some(state));
    let owner = owner_map(def);
    let mine: HashSet<&String> = state
        .pieces
        .iter()
        .filter_map(|(piece, node)| {
            node.as_ref().filter(|_| owner.get(piece).map(String::as_str) == Some(player))
        })
        .collect();
    let mut pairs = 0;
    for node in &mine {
        for other in board.adjacent(node) {
            if mine.contains(&other) && other.as_str() > node.as_str() {
                pairs += 1;
            }
        }
    }
    pairs
}
