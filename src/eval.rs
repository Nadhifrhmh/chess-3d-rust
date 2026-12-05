use crate::board::Position;
use crate::types::{file_of, rank_of, sq, Color, PieceKind};

// Tapered evaluation using PeSTO-style midgame/endgame values and piece-square tables.
// Tables are indexed from White's perspective with rank 7 (a8..h8) at index 0..8
// down to rank 0 (a1..h1) at index 56..64.

const MG_VAL: [i32; 6] = [82, 337, 365, 477, 1025, 0];
const EG_VAL: [i32; 6] = [94, 281, 297, 512, 936, 0];
const PHASE_WEIGHT: [i32; 6] = [0, 1, 1, 2, 4, 0];

#[rustfmt::skip]
const MG_PAWN: [i32; 64] = [
     0,   0,   0,   0,   0,   0,  0,   0,
    98, 134,  61,  95,  68, 126, 34, -11,
    -6,   7,  26,  31,  65,  56, 25, -20,
   -14,  13,   6,  21,  23,  12, 17, -23,
   -27,  -2,  -5,  12,  17,   6, 10, -25,
   -26,  -4,  -4, -10,   3,   3, 33, -12,
   -35,  -1, -20, -23, -15,  24, 38, -22,
     0,   0,   0,   0,   0,   0,  0,   0,
];

#[rustfmt::skip]
const EG_PAWN: [i32; 64] = [
     0,   0,   0,   0,   0,   0,   0,   0,
   178, 173, 158, 134, 147, 132, 165, 187,
    94, 100,  85,  67,  56,  53,  82,  84,
    32,  24,  13,   5,  -2,   4,  17,  17,
    13,   9,  -3,  -7,  -7,  -8,   3,  -1,
     4,   7,  -6,   1,   0,  -5,  -1,  -8,
    13,   8,   8,  10,  13,   0,   2,  -7,
     0,   0,   0,   0,   0,   0,   0,   0,
];

#[rustfmt::skip]
const MG_KNIGHT: [i32; 64] = [
  -167, -89, -34, -49,  61, -97, -15, -107,
   -73, -41,  72,  36,  23,  62,   7,  -17,
   -47,  60,  37,  65,  84, 129,  73,   44,
    -9,  17,  19,  53,  37,  69,  18,   22,
   -13,   4,  16,  13,  28,  19,  21,   -8,
   -23,  -9,  12,  10,  19,  17,  25,  -16,
   -29, -53, -12,  -3,  -1,  18, -14,  -19,
  -105, -21, -58, -33, -17, -28, -19,  -23,
];

#[rustfmt::skip]
const EG_KNIGHT: [i32; 64] = [
   -58, -38, -13, -28, -31, -27, -63, -99,
   -25,  -8, -25,  -2,  -9, -25, -24, -52,
   -24, -20,  10,   9,  -1,  -9, -19, -41,
   -17,   3,  22,  22,  22,  11,   8, -18,
   -18,  -6,  16,  25,  16,  17,   4, -18,
   -23,  -3,  -1,  15,  10,  -3, -20, -22,
   -42, -20, -10,  -5,  -2, -20, -23, -44,
   -29, -51, -23, -15, -22, -18, -50, -64,
];

#[rustfmt::skip]
const MG_BISHOP: [i32; 64] = [
   -29,   4, -82, -37, -25, -42,   7,  -8,
   -26,  16, -18, -13,  30,  59,  18, -47,
   -16,  37,  43,  40,  35,  50,  37,  -2,
    -4,   5,  19,  50,  37,  37,   7,  -2,
    -6,  13,  13,  26,  34,  12,  10,   4,
     0,  15,  15,  15,  14,  27,  18,  10,
     4,  15,  16,   0,   7,  21,  33,   1,
   -33,  -3, -14, -21, -13, -12, -39, -21,
];

#[rustfmt::skip]
const EG_BISHOP: [i32; 64] = [
   -14, -21, -11,  -8,  -7,  -9, -17, -24,
    -8,  -4,   7, -12,  -3, -13,  -4, -14,
     2,  -8,   0,  -1,  -2,   6,   0,   4,
    -3,   9,  12,   9,  14,  10,   3,   2,
    -6,   3,  13,  19,   7,  10,  -3,  -9,
   -12,  -3,   8,  10,  13,   3,  -7, -15,
   -14, -18,  -7,  -1,   4,  -9, -15, -27,
   -23,  -9, -23,  -5,  -9, -16,  -5, -17,
];

#[rustfmt::skip]
const MG_ROOK: [i32; 64] = [
    32,  42,  32,  51, 63,  9,  31,  43,
    27,  32,  58,  62, 80, 67,  26,  44,
    -5,  19,  26,  36, 17, 45,  61,  16,
   -24, -11,   7,  26, 24, 35,  -8, -20,
   -36, -26, -12,  -1,  9, -7,   6, -23,
   -45, -25, -16, -17,  3,  0,  -5, -33,
   -44, -16, -20,  -9, -1, 11,  -6, -71,
   -19, -13,   1,  17, 16,  7, -37, -26,
];

#[rustfmt::skip]
const EG_ROOK: [i32; 64] = [
    13, 10, 18, 15, 12,  12,   8,   5,
    11, 13, 13, 11, -3,   3,   8,   3,
     7,  7,  7,  5,  4,  -3,  -5,  -3,
     4,  3, 13,  1,  2,   1,  -1,   2,
     3,  5,  8,  4, -5,  -6,  -8, -11,
    -4,  0, -5, -1, -7, -12,  -8, -16,
    -6, -6,  0,  2, -9,  -9, -11,  -3,
    -9,  2,  3, -1, -5, -13,   4, -20,
];

#[rustfmt::skip]
const MG_QUEEN: [i32; 64] = [
   -28,   0,  29,  12,  59,  44,  43,  45,
   -24, -39,  -5,   1, -16,  57,  28,  54,
   -13, -17,   7,   8,  29,  56,  47,  57,
   -27, -27, -16, -16,  -1,  17,  -2,   1,
    -9, -26,  -9, -10,  -2,  -4,   3,  -3,
   -14,   2, -11,  -2,  -5,   2,  14,   5,
   -35,  -8,  11,   2,   8,  15,  -3,   1,
    -1, -18,  -9,  10, -15, -25, -31, -50,
];

#[rustfmt::skip]
const EG_QUEEN: [i32; 64] = [
    -9,  22,  22,  27,  27,  19,  10,  20,
   -17,  20,  32,  41,  58,  25,  30,   0,
   -20,   6,   9,  49,  47,  35,  19,   9,
     3,  22,  24,  45,  57,  40,  57,  36,
   -18,  28,  19,  47,  31,  34,  39,  23,
   -16, -27,  15,   6,   9,  17,  10,   5,
   -22, -23, -30, -16, -16, -23, -36, -32,
   -33, -28, -22, -43,  -5, -32, -20, -41,
];

#[rustfmt::skip]
const MG_KING: [i32; 64] = [
   -65,  23,  16, -15, -56, -34,   2,  13,
    29,  -1, -20,  -7,  -8,  -4, -38, -29,
    -9,  24,   2, -16, -20,   6,  22, -22,
   -17, -20, -12, -27, -30, -25, -14, -36,
   -49,  -1, -27, -39, -46, -44, -33, -51,
   -14, -14, -22, -46, -44, -30, -15, -27,
     1,   7,  -8, -64, -43, -16,   9,   8,
   -15,  36,  12, -54,   8, -28,  24,  14,
];

#[rustfmt::skip]
const EG_KING: [i32; 64] = [
   -74, -35, -18, -18, -11,  15,   4, -17,
   -12,  17,  14,  17,  17,  38,  23,  11,
    10,  17,  23,  15,  20,  45,  44,  13,
    -8,  22,  24,  27,  26,  33,  26,   3,
   -18,  -4,  21,  24,  27,  23,   9, -11,
   -19,  -3,  11,  21,  23,  16,   7,  -9,
   -27, -11,   4,  13,  14,   4,  -5, -17,
   -53, -33, -21, -14, -19, -14, -24, -43,
];

#[inline]
fn pst_index(s: u8, color: Color) -> usize {
    let f = file_of(s) as usize;
    let r = rank_of(s) as usize;
    let tbl_rank = if color == Color::White { 7 - r } else { r };
    tbl_rank * 8 + f
}

fn mg_pst(kind: PieceKind, idx: usize) -> i32 {
    match kind {
        PieceKind::Pawn => MG_PAWN[idx],
        PieceKind::Knight => MG_KNIGHT[idx],
        PieceKind::Bishop => MG_BISHOP[idx],
        PieceKind::Rook => MG_ROOK[idx],
        PieceKind::Queen => MG_QUEEN[idx],
        PieceKind::King => MG_KING[idx],
    }
}

fn eg_pst(kind: PieceKind, idx: usize) -> i32 {
    match kind {
        PieceKind::Pawn => EG_PAWN[idx],
        PieceKind::Knight => EG_KNIGHT[idx],
        PieceKind::Bishop => EG_BISHOP[idx],
        PieceKind::Rook => EG_ROOK[idx],
        PieceKind::Queen => EG_QUEEN[idx],
        PieceKind::King => EG_KING[idx],
    }
}

/// Evaluates position from the perspective of `pos.side` (in centipawns).
pub fn evaluate(pos: &Position) -> i32 {
    let mut mg = [0i32; 2];
    let mut eg = [0i32; 2];
    let mut phase = 0i32;
    let mut bishops = [0u8; 2];
    let mut pawn_files = [[0u8; 8]; 2];
    let mut pawn_max_rank = [[0u8; 8]; 2]; // White: max rank, Black: min rank stored as (7 - rank)

    for (i, sq_p) in pos.squares.iter().enumerate() {
        let Some(p) = sq_p else { continue };
        let c = p.color.idx();
        let k = p.kind.idx();
        let idx = pst_index(i as u8, p.color);

        mg[c] += MG_VAL[k] + mg_pst(p.kind, idx);
        eg[c] += EG_VAL[k] + eg_pst(p.kind, idx);
        phase += PHASE_WEIGHT[k];

        if p.kind == PieceKind::Bishop {
            bishops[c] += 1;
        } else if p.kind == PieceKind::Pawn {
            let f = file_of(i as u8) as usize;
            let r = rank_of(i as u8);
            pawn_files[c][f] += 1;
            let adv = if p.color == Color::White { r } else { 7 - r };
            if adv > pawn_max_rank[c][f] {
                pawn_max_rank[c][f] = adv;
            }
        }
    }

    // Bishop pair bonus
    for c in 0..2 {
        if bishops[c] >= 2 {
            mg[c] += 30;
            eg[c] += 45;
        }
    }

    // Pawn structure: doubled pawns and rook open/semi-open files
    for c in 0..2 {
        for f in 0..8 {
            if pawn_files[c][f] > 1 {
                let penalty = (pawn_files[c][f] as i32 - 1) * 14;
                mg[c] -= penalty;
                eg[c] -= penalty + 6;
            }
        }
    }

    // Passed pawns & rooks on open files
    for (i, sq_p) in pos.squares.iter().enumerate() {
        let Some(p) = sq_p else { continue };
        let c = p.color.idx();
        let opp = 1 - c;
        let f = file_of(i as u8) as usize;
        let r = rank_of(i as u8);

        if p.kind == PieceKind::Rook {
            if pawn_files[c][f] == 0 {
                if pawn_files[opp][f] == 0 {
                    mg[c] += 22;
                    eg[c] += 18;
                } else {
                    mg[c] += 12;
                    eg[c] += 8;
                }
            }
        } else if p.kind == PieceKind::Pawn {
            let adv = if p.color == Color::White { r } else { 7 - r };
            let mut is_passed = true;
            for df in f.saturating_sub(1)..=(f + 1).min(7) {
                if pawn_files[opp][df] > 0 {
                    // Check if any enemy pawn is ahead of ours
                    let opp_min_dist = 7u8.saturating_sub(pawn_max_rank[opp][df]);
                    if opp_min_dist > adv {
                        is_passed = false;
                        break;
                    }
                }
            }
            if is_passed && adv >= 3 {
                let bonus = [0, 0, 0, 14, 28, 48, 80, 0][adv as usize];
                mg[c] += bonus / 2;
                eg[c] += bonus;
            }
        }
    }

    // King safety: pawn shield on home rank/2nd rank
    for color in [Color::White, Color::Black] {
        let c = color.idx();
        let ks = pos.king_sq[c];
        let kf = file_of(ks) as usize;
        let kr = rank_of(ks);
        let shield_rank = if color == Color::White && kr <= 1 {
            Some(kr + 1)
        } else if color == Color::Black && kr >= 6 {
            Some(kr - 1)
        } else {
            None
        };
        if let Some(sr) = shield_rank {
            for f in kf.saturating_sub(1)..=(kf + 1).min(7) {
                let s = sq(f as u8, sr);
                if let Some(p) = pos.squares[s as usize] {
                    if p.color == color && p.kind == PieceKind::Pawn {
                        mg[c] += 12;
                    }
                }
            }
        }
    }

    let mg_score = mg[0] - mg[1];
    let eg_score = eg[0] - eg[1];
    let capped_phase = phase.min(24);
    let white_score = (mg_score * capped_phase + eg_score * (24 - capped_phase)) / 24;

    if pos.side == Color::White {
        white_score
    } else {
        -white_score
    }
}
