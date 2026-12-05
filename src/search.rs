use crate::board::Position;
use crate::eval::evaluate;
use crate::types::{Color, Move, MoveKind};

const INF: i32 = 100_000;
const MATE_SCORE: i32 = 90_000;
const MAX_PLY: usize = 64;
const TT_SIZE: usize = 1 << 16; // 65536 entries

#[derive(Clone, Copy, PartialEq, Eq)]
enum Bound {
    None = 0,
    Exact = 1,
    Lower = 2,
    Upper = 3,
}

#[derive(Clone, Copy)]
struct TTEntry {
    key: u64,
    score: i32,
    best_move: Option<Move>,
    depth: i8,
    bound: Bound,
}

impl Default for TTEntry {
    fn default() -> Self {
        Self {
            key: 0,
            score: 0,
            best_move: None,
            depth: 0,
            bound: Bound::None,
        }
    }
}

pub struct SearchResult {
    pub best_move: Option<Move>,
    pub score_white_cp: i32,
    pub mate_in_moves: i32, // 0 if not mate, +N if White mates in N moves, -N if Black mates in N moves
    pub nodes: u64,
}

pub struct Searcher {
    tt: Vec<TTEntry>,
    killers: [[Option<Move>; 2]; MAX_PLY],
    history: [[i32; 64]; 12],
    nodes: u64,
    node_limit: u64,
    stopped: bool,
}

impl Searcher {
    pub fn new() -> Self {
        Self {
            tt: vec![TTEntry::default(); TT_SIZE],
            killers: [[None; 2]; MAX_PLY],
            history: [[0; 64]; 12],
            nodes: 0,
            node_limit: u64::MAX,
            stopped: false,
        }
    }

    pub fn search(&mut self, pos: &mut Position, level: u8) -> SearchResult {
        self.nodes = 0;
        self.stopped = false;
        self.killers = [[None; 2]; MAX_PLY];
        for row in &mut self.history {
            for v in row.iter_mut() {
                *v /= 2;
            }
        }

        let (max_depth, node_limit) = match level {
            1 => (1, 5_000),
            2 => (2, 25_000),
            3 => (3, 120_000),
            4 => (4, 350_000),
            _ => (5, 750_000),
        };
        self.node_limit = node_limit;

        let mut legal = Vec::with_capacity(48);
        pos.gen_legal(&mut legal);
        if legal.is_empty() {
            let in_chk = pos.in_check(pos.side);
            let score = if in_chk {
                if pos.side == Color::White { -MATE_SCORE } else { MATE_SCORE }
            } else {
                0
            };
            return SearchResult {
                best_move: None,
                score_white_cp: score,
                mate_in_moves: 0,
                nodes: 0,
            };
        }

        // Level 1 & 2: evaluate root moves with slight deterministic variation for natural play
        let mut best_move = legal[0];
        let mut best_score = 0;

        for depth in 1..=max_depth {
            let score = self.alpha_beta(pos, depth, -INF, INF, 0, true);
            if self.stopped && depth > 1 {
                break;
            }
            best_score = score;
            if let Some(tt_mv) = self.probe_tt_move(pos.hash) {
                best_move = tt_mv;
            }
            if score.abs() > MATE_SCORE - 100 {
                break;
            }
        }

        // For beginner/casual levels, occasionally pick a near-best move using position hash as PRNG
        if level <= 2 && legal.len() > 1 {
            let mut scored_moves: Vec<(i32, Move)> = Vec::with_capacity(legal.len());
            for &m in &legal {
                if pos.make_move(m) {
                    let s = -self.alpha_beta(pos, (level - 1) as i32, -INF, INF, 1, false);
                    pos.unmake_move();
                    scored_moves.push((s, m));
                }
            }
            scored_moves.sort_by(|a, b| b.0.cmp(&a.0));
            if let Some(&(top_s, top_m)) = scored_moves.first() {
                let tolerance = if level == 1 { 180 } else { 65 };
                let candidates: Vec<(i32, Move)> = scored_moves
                    .into_iter()
                    .take(4)
                    .filter(|(s, _)| top_s - s <= tolerance)
                    .collect();
                if !candidates.is_empty() && top_s < MATE_SCORE - 100 {
                    let pick = (pos.hash as usize) % candidates.len();
                    best_score = candidates[pick].0;
                    best_move = candidates[pick].1;
                } else {
                    best_score = top_s;
                    best_move = top_m;
                }
            }
        }

        let score_white_cp = if pos.side == Color::White {
            best_score
        } else {
            -best_score
        };

        let mate_in_moves = if score_white_cp.abs() > MATE_SCORE - 200 {
            let plies = MATE_SCORE - score_white_cp.abs();
            let moves = (plies + 1) / 2;
            if score_white_cp > 0 { moves } else { -moves }
        } else {
            0
        };

        SearchResult {
            best_move: Some(best_move),
            score_white_cp,
            mate_in_moves,
            nodes: self.nodes,
        }
    }

    fn probe_tt_move(&self, key: u64) -> Option<Move> {
        let entry = self.tt[(key as usize) & (TT_SIZE - 1)];
        if entry.bound != Bound::None && entry.key == key {
            entry.best_move
        } else {
            None
        }
    }

    fn score_to_tt(score: i32, ply: usize) -> i32 {
        if score > MATE_SCORE - 200 {
            score + ply as i32
        } else if score < -MATE_SCORE + 200 {
            score - ply as i32
        } else {
            score
        }
    }

    fn score_from_tt(score: i32, ply: usize) -> i32 {
        if score > MATE_SCORE - 200 {
            score - ply as i32
        } else if score < -MATE_SCORE + 200 {
            score + ply as i32
        } else {
            score
        }
    }

    fn alpha_beta(
        &mut self,
        pos: &mut Position,
        mut depth: i32,
        mut alpha: i32,
        beta: i32,
        ply: usize,
        allow_null: bool,
    ) -> i32 {
        self.nodes += 1;
        if self.nodes >= self.node_limit {
            self.stopped = true;
            return evaluate(pos);
        }

        if ply > 0 {
            if pos.halfmove >= 100 || pos.is_threefold_repetition() {
                return 0;
            }
            if pos.is_insufficient_material() {
                return 0;
            }
        }

        let in_check = pos.in_check(pos.side);
        if in_check && ply < MAX_PLY - 2 {
            depth += 1;
        }

        if depth <= 0 || ply >= MAX_PLY - 1 {
            return self.quiescence(pos, alpha, beta, ply);
        }

        let orig_alpha = alpha;
        let tt_idx = (pos.hash as usize) & (TT_SIZE - 1);
        let tt_entry = self.tt[tt_idx];
        let mut tt_move = None;

        if tt_entry.bound != Bound::None && tt_entry.key == pos.hash {
            tt_move = tt_entry.best_move;
            if tt_entry.depth as i32 >= depth && ply > 0 {
                let s = Self::score_from_tt(tt_entry.score, ply);
                match tt_entry.bound {
                    Bound::Exact => return s,
                    Bound::Lower => {
                        if s >= beta {
                            return s;
                        }
                        alpha = alpha.max(s);
                    }
                    Bound::Upper => {
                        if s <= alpha {
                            return s;
                        }
                    }
                    Bound::None => {}
                }
            }
        }

        // Null-move pruning
        if allow_null
            && !in_check
            && depth >= 3
            && ply > 0
            && pos.non_pawn_material(pos.side) > 0
        {
            let prev_ep = pos.make_null_move();
            let r = 2;
            let null_score = -self.alpha_beta(pos, depth - 1 - r, -beta, -beta + 1, ply + 1, false);
            pos.unmake_null_move(prev_ep);
            if self.stopped {
                return 0;
            }
            if null_score >= beta {
                return beta;
            }
        }

        let mut moves = Vec::with_capacity(64);
        pos.gen_pseudo_legal(&mut moves);
        self.sort_moves(pos, &mut moves, tt_move, ply);

        let mut best_score = -INF;
        let mut best_move = None;
        let mut legal_count = 0u32;

        for m in moves {
            if !pos.make_move(m) {
                continue;
            }
            legal_count += 1;
            let score = -self.alpha_beta(pos, depth - 1, -beta, -alpha, ply + 1, true);
            pos.unmake_move();

            if self.stopped {
                return 0;
            }

            if score > best_score {
                best_score = score;
                best_move = Some(m);
            }
            if score > alpha {
                alpha = score;
            }
            if alpha >= beta {
                if pos.squares[m.to as usize].is_none() && !m.kind.is_promotion() {
                    if self.killers[ply][0] != Some(m) {
                        self.killers[ply][1] = self.killers[ply][0];
                        self.killers[ply][0] = Some(m);
                    }
                    if let Some(p) = pos.squares[m.from as usize] {
                        let idx = p.color.idx() * 6 + p.kind.idx();
                        self.history[idx][m.to as usize] += depth * depth;
                    }
                }
                break;
            }
        }

        if legal_count == 0 {
            return if in_check {
                -MATE_SCORE + ply as i32
            } else {
                0
            };
        }

        let bound = if best_score <= orig_alpha {
            Bound::Upper
        } else if best_score >= beta {
            Bound::Lower
        } else {
            Bound::Exact
        };

        self.tt[tt_idx] = TTEntry {
            key: pos.hash,
            score: Self::score_to_tt(best_score, ply),
            best_move,
            depth: depth as i8,
            bound,
        };

        best_score
    }

    fn quiescence(&mut self, pos: &mut Position, mut alpha: i32, beta: i32, ply: usize) -> i32 {
        self.nodes += 1;
        let stand_pat = evaluate(pos);
        if stand_pat >= beta {
            return beta;
        }
        if alpha < stand_pat {
            alpha = stand_pat;
        }
        if ply >= MAX_PLY - 1 || self.nodes >= self.node_limit {
            return alpha;
        }

        let mut caps = Vec::with_capacity(32);
        pos.gen_captures_and_promos(&mut caps);
        self.sort_moves(pos, &mut caps, None, ply);

        for m in caps {
            // Delta pruning for simple captures
            if !m.kind.is_promotion() && m.kind != MoveKind::EnPassant {
                if let Some(cap) = pos.squares[m.to as usize] {
                    if stand_pat + cap.kind.material_cp() + 200 < alpha {
                        continue;
                    }
                }
            }
            if !pos.make_move(m) {
                continue;
            }
            let score = -self.quiescence(pos, -beta, -alpha, ply + 1);
            pos.unmake_move();
            if score >= beta {
                return beta;
            }
            if score > alpha {
                alpha = score;
            }
        }
        alpha
    }

    fn sort_moves(
        &self,
        pos: &Position,
        moves: &mut Vec<Move>,
        tt_move: Option<Move>,
        ply: usize,
    ) {
        moves.sort_by_cached_key(|&m| -self.move_score(pos, m, tt_move, ply));
    }

    fn move_score(&self, pos: &Position, m: Move, tt_move: Option<Move>, ply: usize) -> i32 {
        if Some(m) == tt_move {
            return 10_000_000;
        }
        if let Some(victim) = pos.squares[m.to as usize] {
            let attacker = pos.squares[m.from as usize]
                .map(|p| p.kind.material_cp())
                .unwrap_or(100);
            return 1_000_000 + victim.kind.material_cp() * 16 - attacker;
        }
        if m.kind == MoveKind::EnPassant {
            return 1_000_000 + 100 * 16 - 100;
        }
        if let Some(pk) = m.kind.promo_piece() {
            return 900_000 + pk.material_cp();
        }
        if ply < MAX_PLY {
            if self.killers[ply][0] == Some(m) {
                return 800_000;
            }
            if self.killers[ply][1] == Some(m) {
                return 700_000;
            }
        }
        if let Some(p) = pos.squares[m.from as usize] {
            let idx = p.color.idx() * 6 + p.kind.idx();
            return self.history[idx][m.to as usize];
        }
        0
    }
}
