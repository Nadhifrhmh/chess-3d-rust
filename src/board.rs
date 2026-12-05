use crate::types::{
    file_of, rank_of, sq, sq_to_str, str_to_sq, Color, GameStatus, Move, MoveKind, Piece,
    PieceKind,
};
use crate::zobrist::{piece_key, side_key, ZOBRIST};

pub const START_FEN: &str = "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1";

pub const WK: u8 = 1;
pub const WQ: u8 = 2;
pub const BK: u8 = 4;
pub const BQ: u8 = 8;

const CASTLE_MASK: [u8; 64] = {
    let mut m = [0x0Fu8; 64];
    m[0] &= !WQ; // a1
    m[4] &= !(WK | WQ); // e1
    m[7] &= !WK; // h1
    m[56] &= !BQ; // a8
    m[60] &= !(BK | BQ); // e8
    m[63] &= !BK; // h8
    m
};

#[derive(Clone, Copy, Debug)]
pub struct UndoInfo {
    pub mv: Move,
    pub captured: Option<Piece>,
    pub castling: u8,
    pub ep_sq: Option<u8>,
    pub halfmove: u16,
    pub hash: u64,
}

#[derive(Clone)]
pub struct Position {
    pub squares: [Option<Piece>; 64],
    pub king_sq: [u8; 2],
    pub side: Color,
    pub castling: u8,
    pub ep_sq: Option<u8>,
    pub halfmove: u16,
    pub fullmove: u16,
    pub hash: u64,
    pub hash_history: Vec<u64>,
    pub undo_stack: Vec<UndoInfo>,
}

impl Position {
    pub fn startpos() -> Self {
        Self::from_fen(START_FEN).expect("valid startpos fen")
    }

    pub fn from_fen(fen: &str) -> Result<Self, String> {
        let parts: Vec<&str> = fen.split_whitespace().collect();
        if parts.len() < 4 {
            return Err("FEN requires at least 4 fields".to_string());
        }

        let mut squares = [None; 64];
        let mut king_sq = [255u8; 2];
        let ranks: Vec<&str> = parts[0].split('/').collect();
        if ranks.len() != 8 {
            return Err("FEN board must have 8 ranks".to_string());
        }

        for (r_idx, rank_str) in ranks.iter().enumerate() {
            let rank = 7 - r_idx as u8;
            let mut file = 0u8;
            for ch in rank_str.chars() {
                if let Some(d) = ch.to_digit(10) {
                    if d == 0 || d > 8 {
                        return Err("Invalid digit in FEN".to_string());
                    }
                    file += d as u8;
                } else if let Some(piece) = Piece::from_fen_char(ch) {
                    if file >= 8 {
                        return Err("Rank overflow in FEN".to_string());
                    }
                    let s = sq(file, rank);
                    squares[s as usize] = Some(piece);
                    if piece.kind == PieceKind::King {
                        king_sq[piece.color.idx()] = s;
                    }
                    file += 1;
                } else {
                    return Err(format!("Invalid FEN piece char: {}", ch));
                }
            }
            if file != 8 {
                return Err("Incomplete rank in FEN".to_string());
            }
        }

        if king_sq[0] >= 64 || king_sq[1] >= 64 {
            return Err("Both kings must be present".to_string());
        }

        let side = match parts[1] {
            "w" => Color::White,
            "b" => Color::Black,
            _ => return Err("Invalid side to move in FEN".to_string()),
        };

        let mut castling = 0u8;
        if parts[2] != "-" {
            for ch in parts[2].chars() {
                match ch {
                    'K' => castling |= WK,
                    'Q' => castling |= WQ,
                    'k' => castling |= BK,
                    'q' => castling |= BQ,
                    _ => return Err("Invalid castling char in FEN".to_string()),
                }
            }
        }

        let ep_sq = if parts[3] == "-" {
            None
        } else {
            Some(str_to_sq(parts[3]).ok_or_else(|| "Invalid en passant square".to_string())?)
        };

        let halfmove = if parts.len() > 4 {
            parts[4].parse::<u16>().map_err(|_| "Invalid halfmove")?
        } else {
            0
        };
        let fullmove = if parts.len() > 5 {
            parts[5].parse::<u16>().map_err(|_| "Invalid fullmove")?.max(1)
        } else {
            1
        };

        let mut pos = Self {
            squares,
            king_sq,
            side,
            castling,
            ep_sq,
            halfmove,
            fullmove,
            hash: 0,
            hash_history: Vec::with_capacity(256),
            undo_stack: Vec::with_capacity(256),
        };
        pos.hash = pos.compute_hash();
        pos.hash_history.push(pos.hash);
        Ok(pos)
    }

    pub fn to_fen(&self) -> String {
        let mut out = String::with_capacity(80);
        for r_rev in 0..8u8 {
            let r = 7 - r_rev;
            let mut empty = 0u8;
            for f in 0..8u8 {
                let s = sq(f, r);
                match self.squares[s as usize] {
                    None => empty += 1,
                    Some(p) => {
                        if empty > 0 {
                            out.push((b'0' + empty) as char);
                            empty = 0;
                        }
                        out.push(p.to_fen_char());
                    }
                }
            }
            if empty > 0 {
                out.push((b'0' + empty) as char);
            }
            if r > 0 {
                out.push('/');
            }
        }
        out.push(' ');
        out.push(if self.side == Color::White { 'w' } else { 'b' });
        out.push(' ');
        if self.castling == 0 {
            out.push('-');
        } else {
            if self.castling & WK != 0 {
                out.push('K');
            }
            if self.castling & WQ != 0 {
                out.push('Q');
            }
            if self.castling & BK != 0 {
                out.push('k');
            }
            if self.castling & BQ != 0 {
                out.push('q');
            }
        }
        out.push(' ');
        match self.ep_sq {
            None => out.push('-'),
            Some(s) => out.push_str(&sq_to_str(s)),
        }
        out.push_str(&format!(" {} {}", self.halfmove, self.fullmove));
        out
    }

    fn compute_hash(&self) -> u64 {
        let mut h = 0u64;
        for (i, sq_piece) in self.squares.iter().enumerate() {
            if let Some(p) = sq_piece {
                h ^= piece_key(*p, i as u8);
            }
        }
        h ^= side_key(self.side);
        h ^= ZOBRIST.castling[self.castling as usize];
        if let Some(ep) = self.ep_sq {
            h ^= ZOBRIST.ep_file[file_of(ep) as usize];
        }
        h
    }

    pub fn is_square_attacked(&self, target: u8, by: Color) -> bool {
        let tf = file_of(target) as i8;
        let tr = rank_of(target) as i8;

        // Pawn attacks
        let pawn_rank = if by == Color::White { tr - 1 } else { tr + 1 };
        if (0..8).contains(&pawn_rank) {
            for df in [-1i8, 1i8] {
                let pf = tf + df;
                if (0..8).contains(&pf) {
                    let s = sq(pf as u8, pawn_rank as u8);
                    if let Some(p) = self.squares[s as usize] {
                        if p.color == by && p.kind == PieceKind::Pawn {
                            return true;
                        }
                    }
                }
            }
        }

        // Knight attacks
        const KNIGHT_OFFS: [(i8, i8); 8] = [
            (-2, -1),
            (-2, 1),
            (-1, -2),
            (-1, 2),
            (1, -2),
            (1, 2),
            (2, -1),
            (2, 1),
        ];
        for (df, dr) in KNIGHT_OFFS {
            let nf = tf + df;
            let nr = tr + dr;
            if (0..8).contains(&nf) && (0..8).contains(&nr) {
                let s = sq(nf as u8, nr as u8);
                if let Some(p) = self.squares[s as usize] {
                    if p.color == by && p.kind == PieceKind::Knight {
                        return true;
                    }
                }
            }
        }

        // King attacks
        for df in -1..=1i8 {
            for dr in -1..=1i8 {
                if df == 0 && dr == 0 {
                    continue;
                }
                let kf = tf + df;
                let kr = tr + dr;
                if (0..8).contains(&kf) && (0..8).contains(&kr) {
                    let s = sq(kf as u8, kr as u8);
                    if let Some(p) = self.squares[s as usize] {
                        if p.color == by && p.kind == PieceKind::King {
                            return true;
                        }
                    }
                }
            }
        }

        // Orthogonal sliders (Rook / Queen)
        const ORTHO_DIRS: [(i8, i8); 4] = [(1, 0), (-1, 0), (0, 1), (0, -1)];
        for (df, dr) in ORTHO_DIRS {
            let mut f = tf + df;
            let mut r = tr + dr;
            while (0..8).contains(&f) && (0..8).contains(&r) {
                let s = sq(f as u8, r as u8);
                if let Some(p) = self.squares[s as usize] {
                    if p.color == by
                        && (p.kind == PieceKind::Rook || p.kind == PieceKind::Queen)
                    {
                        return true;
                    }
                    break;
                }
                f += df;
                r += dr;
            }
        }

        // Diagonal sliders (Bishop / Queen)
        const DIAG_DIRS: [(i8, i8); 4] = [(1, 1), (1, -1), (-1, 1), (-1, -1)];
        for (df, dr) in DIAG_DIRS {
            let mut f = tf + df;
            let mut r = tr + dr;
            while (0..8).contains(&f) && (0..8).contains(&r) {
                let s = sq(f as u8, r as u8);
                if let Some(p) = self.squares[s as usize] {
                    if p.color == by
                        && (p.kind == PieceKind::Bishop || p.kind == PieceKind::Queen)
                    {
                        return true;
                    }
                    break;
                }
                f += df;
                r += dr;
            }
        }

        false
    }

    #[inline]
    pub fn in_check(&self, color: Color) -> bool {
        self.is_square_attacked(self.king_sq[color.idx()], color.opposite())
    }

    fn push_pawn_move(out: &mut Vec<Move>, from: u8, to: u8, promo_rank: u8) {
        if rank_of(to) == promo_rank {
            out.push(Move::new(from, to, MoveKind::PromoteQueen));
            out.push(Move::new(from, to, MoveKind::PromoteKnight));
            out.push(Move::new(from, to, MoveKind::PromoteRook));
            out.push(Move::new(from, to, MoveKind::PromoteBishop));
        } else {
            out.push(Move::new(from, to, MoveKind::Normal));
        }
    }

    pub fn gen_pseudo_legal(&self, out: &mut Vec<Move>) {
        out.clear();
        let us = self.side;
        let them = us.opposite();
        let dir: i8 = if us == Color::White { 1 } else { -1 };
        let start_rank: u8 = if us == Color::White { 1 } else { 6 };
        let promo_rank: u8 = if us == Color::White { 7 } else { 0 };

        for from in 0..64u8 {
            let Some(piece) = self.squares[from as usize] else {
                continue;
            };
            if piece.color != us {
                continue;
            }
            let f = file_of(from) as i8;
            let r = rank_of(from) as i8;

            match piece.kind {
                PieceKind::Pawn => {
                    let nr = r + dir;
                    if (0..8).contains(&nr) {
                        let fwd1 = sq(f as u8, nr as u8);
                        if self.squares[fwd1 as usize].is_none() {
                            Self::push_pawn_move(out, from, fwd1, promo_rank);
                            if r as u8 == start_rank {
                                let fwd2 = sq(f as u8, (r + dir * 2) as u8);
                                if self.squares[fwd2 as usize].is_none() {
                                    out.push(Move::new(from, fwd2, MoveKind::DoublePush));
                                }
                            }
                        }

                        for df in [-1i8, 1i8] {
                            let nf = f + df;
                            if (0..8).contains(&nf) {
                                let cap_sq = sq(nf as u8, nr as u8);
                                if let Some(target) = self.squares[cap_sq as usize] {
                                    if target.color == them {
                                        Self::push_pawn_move(out, from, cap_sq, promo_rank);
                                    }
                                } else if self.ep_sq == Some(cap_sq) {
                                    out.push(Move::new(from, cap_sq, MoveKind::EnPassant));
                                }
                            }
                        }
                    }
                }
                PieceKind::Knight => {
                    const KNIGHT_OFFS: [(i8, i8); 8] = [
                        (-2, -1),
                        (-2, 1),
                        (-1, -2),
                        (-1, 2),
                        (1, -2),
                        (1, 2),
                        (2, -1),
                        (2, 1),
                    ];
                    for (df, dr) in KNIGHT_OFFS {
                        let nf = f + df;
                        let nr = r + dr;
                        if (0..8).contains(&nf) && (0..8).contains(&nr) {
                            let to = sq(nf as u8, nr as u8);
                            if self.squares[to as usize].map_or(true, |p| p.color == them) {
                                out.push(Move::new(from, to, MoveKind::Normal));
                            }
                        }
                    }
                }
                PieceKind::Bishop => {
                    self.gen_slider(out, from, f, r, &[(1, 1), (1, -1), (-1, 1), (-1, -1)]);
                }
                PieceKind::Rook => {
                    self.gen_slider(out, from, f, r, &[(1, 0), (-1, 0), (0, 1), (0, -1)]);
                }
                PieceKind::Queen => {
                    self.gen_slider(
                        out,
                        from,
                        f,
                        r,
                        &[
                            (1, 0),
                            (-1, 0),
                            (0, 1),
                            (0, -1),
                            (1, 1),
                            (1, -1),
                            (-1, 1),
                            (-1, -1),
                        ],
                    );
                }
                PieceKind::King => {
                    for df in -1..=1i8 {
                        for dr in -1..=1i8 {
                            if df == 0 && dr == 0 {
                                continue;
                            }
                            let nf = f + df;
                            let nr = r + dr;
                            if (0..8).contains(&nf) && (0..8).contains(&nr) {
                                let to = sq(nf as u8, nr as u8);
                                if self.squares[to as usize].map_or(true, |p| p.color == them) {
                                    out.push(Move::new(from, to, MoveKind::Normal));
                                }
                            }
                        }
                    }

                    // Castling
                    if us == Color::White && from == 4 {
                        if self.castling & WK != 0
                            && self.squares[5].is_none()
                            && self.squares[6].is_none()
                            && !self.is_square_attacked(4, them)
                            && !self.is_square_attacked(5, them)
                            && !self.is_square_attacked(6, them)
                        {
                            out.push(Move::new(4, 6, MoveKind::CastleKingside));
                        }
                        if self.castling & WQ != 0
                            && self.squares[3].is_none()
                            && self.squares[2].is_none()
                            && self.squares[1].is_none()
                            && !self.is_square_attacked(4, them)
                            && !self.is_square_attacked(3, them)
                            && !self.is_square_attacked(2, them)
                        {
                            out.push(Move::new(4, 2, MoveKind::CastleQueenside));
                        }
                    } else if us == Color::Black && from == 60 {
                        if self.castling & BK != 0
                            && self.squares[61].is_none()
                            && self.squares[62].is_none()
                            && !self.is_square_attacked(60, them)
                            && !self.is_square_attacked(61, them)
                            && !self.is_square_attacked(62, them)
                        {
                            out.push(Move::new(60, 62, MoveKind::CastleKingside));
                        }
                        if self.castling & BQ != 0
                            && self.squares[59].is_none()
                            && self.squares[58].is_none()
                            && self.squares[57].is_none()
                            && !self.is_square_attacked(60, them)
                            && !self.is_square_attacked(59, them)
                            && !self.is_square_attacked(58, them)
                        {
                            out.push(Move::new(60, 58, MoveKind::CastleQueenside));
                        }
                    }
                }
            }
        }
    }

    fn gen_slider(&self, out: &mut Vec<Move>, from: u8, f0: i8, r0: i8, dirs: &[(i8, i8)]) {
        let them = self.side.opposite();
        for &(df, dr) in dirs {
            let mut f = f0 + df;
            let mut r = r0 + dr;
            while (0..8).contains(&f) && (0..8).contains(&r) {
                let to = sq(f as u8, r as u8);
                match self.squares[to as usize] {
                    None => out.push(Move::new(from, to, MoveKind::Normal)),
                    Some(p) => {
                        if p.color == them {
                            out.push(Move::new(from, to, MoveKind::Normal));
                        }
                        break;
                    }
                }
                f += df;
                r += dr;
            }
        }
    }

    pub fn gen_legal(&mut self, out: &mut Vec<Move>) {
        let mut pseudo = Vec::with_capacity(64);
        self.gen_pseudo_legal(&mut pseudo);
        out.clear();
        for m in pseudo {
            if self.make_move(m) {
                out.push(m);
                self.unmake_move();
            }
        }
    }

    pub fn gen_captures_and_promos(&self, out: &mut Vec<Move>) {
        let mut all = Vec::with_capacity(64);
        self.gen_pseudo_legal(&mut all);
        out.clear();
        for m in all {
            if self.squares[m.to as usize].is_some()
                || m.kind == MoveKind::EnPassant
                || m.kind.is_promotion()
            {
                out.push(m);
            }
        }
    }

    pub fn make_move(&mut self, m: Move) -> bool {
        let us = self.side;
        let them = us.opposite();
        let moved = self.squares[m.from as usize].expect("piece on from square");
        let captured = match m.kind {
            MoveKind::EnPassant => {
                let cap_sq = if us == Color::White {
                    m.to - 8
                } else {
                    m.to + 8
                };
                self.squares[cap_sq as usize]
            }
            _ => self.squares[m.to as usize],
        };

        self.undo_stack.push(UndoInfo {
            mv: m,
            captured,
            castling: self.castling,
            ep_sq: self.ep_sq,
            halfmove: self.halfmove,
            hash: self.hash,
        });

        let mut h = self.hash;
        if let Some(ep) = self.ep_sq {
            h ^= ZOBRIST.ep_file[file_of(ep) as usize];
        }
        h ^= ZOBRIST.castling[self.castling as usize];
        h ^= side_key(self.side);

        // Remove moved piece from origin
        h ^= piece_key(moved, m.from);
        self.squares[m.from as usize] = None;

        // Remove captured piece
        if let Some(cap_piece) = captured {
            let cap_sq = if m.kind == MoveKind::EnPassant {
                if us == Color::White {
                    m.to - 8
                } else {
                    m.to + 8
                }
            } else {
                m.to
            };
            h ^= piece_key(cap_piece, cap_sq);
            self.squares[cap_sq as usize] = None;
        }

        // Place moved/promoted piece at destination
        let final_piece = if let Some(pk) = m.kind.promo_piece() {
            Piece::new(us, pk)
        } else {
            moved
        };
        h ^= piece_key(final_piece, m.to);
        self.squares[m.to as usize] = Some(final_piece);

        if moved.kind == PieceKind::King {
            self.king_sq[us.idx()] = m.to;
        }

        // Handle castling rook
        match m.kind {
            MoveKind::CastleKingside => {
                let (r_from, r_to) = if us == Color::White { (7, 5) } else { (63, 61) };
                let rook = Piece::new(us, PieceKind::Rook);
                h ^= piece_key(rook, r_from);
                h ^= piece_key(rook, r_to);
                self.squares[r_from as usize] = None;
                self.squares[r_to as usize] = Some(rook);
            }
            MoveKind::CastleQueenside => {
                let (r_from, r_to) = if us == Color::White { (0, 3) } else { (56, 59) };
                let rook = Piece::new(us, PieceKind::Rook);
                h ^= piece_key(rook, r_from);
                h ^= piece_key(rook, r_to);
                self.squares[r_from as usize] = None;
                self.squares[r_to as usize] = Some(rook);
            }
            _ => {}
        }

        // Update castling rights
        self.castling &= CASTLE_MASK[m.from as usize] & CASTLE_MASK[m.to as usize];
        h ^= ZOBRIST.castling[self.castling as usize];

        // Update en passant square
        self.ep_sq = if m.kind == MoveKind::DoublePush {
            let ep = if us == Color::White {
                m.from + 8
            } else {
                m.from - 8
            };
            h ^= ZOBRIST.ep_file[file_of(ep) as usize];
            Some(ep)
        } else {
            None
        };

        // Update clocks
        if moved.kind == PieceKind::Pawn || captured.is_some() {
            self.halfmove = 0;
        } else {
            self.halfmove += 1;
        }
        if us == Color::Black {
            self.fullmove += 1;
        }

        self.side = them;
        h ^= side_key(self.side);
        self.hash = h;
        self.hash_history.push(h);

        if self.in_check(us) {
            self.unmake_move();
            return false;
        }
        true
    }

    pub fn unmake_move(&mut self) {
        let undo = self.undo_stack.pop().expect("undo_stack non-empty");
        self.hash_history.pop();

        let them = self.side;
        let us = them.opposite();
        self.side = us;
        if us == Color::Black {
            self.fullmove -= 1;
        }

        let m = undo.mv;
        let dest_piece = self.squares[m.to as usize].expect("piece on to square");
        let orig_piece = if m.kind.is_promotion() {
            Piece::new(us, PieceKind::Pawn)
        } else {
            dest_piece
        };

        self.squares[m.from as usize] = Some(orig_piece);
        self.squares[m.to as usize] = None;

        if orig_piece.kind == PieceKind::King {
            self.king_sq[us.idx()] = m.from;
        }

        if let Some(cap) = undo.captured {
            let cap_sq = if m.kind == MoveKind::EnPassant {
                if us == Color::White {
                    m.to - 8
                } else {
                    m.to + 8
                }
            } else {
                m.to
            };
            self.squares[cap_sq as usize] = Some(cap);
        }

        match m.kind {
            MoveKind::CastleKingside => {
                let (r_from, r_to) = if us == Color::White { (7, 5) } else { (63, 61) };
                self.squares[r_to as usize] = None;
                self.squares[r_from as usize] = Some(Piece::new(us, PieceKind::Rook));
            }
            MoveKind::CastleQueenside => {
                let (r_from, r_to) = if us == Color::White { (0, 3) } else { (56, 59) };
                self.squares[r_to as usize] = None;
                self.squares[r_from as usize] = Some(Piece::new(us, PieceKind::Rook));
            }
            _ => {}
        }

        self.castling = undo.castling;
        self.ep_sq = undo.ep_sq;
        self.halfmove = undo.halfmove;
        self.hash = undo.hash;
    }

    pub fn make_null_move(&mut self) -> Option<u8> {
        let prev_ep = self.ep_sq;
        if let Some(ep) = prev_ep {
            self.hash ^= ZOBRIST.ep_file[file_of(ep) as usize];
        }
        self.ep_sq = None;
        self.hash ^= side_key(self.side);
        self.side = self.side.opposite();
        self.hash ^= side_key(self.side);
        prev_ep
    }

    pub fn unmake_null_move(&mut self, prev_ep: Option<u8>) {
        self.hash ^= side_key(self.side);
        self.side = self.side.opposite();
        self.hash ^= side_key(self.side);
        self.ep_sq = prev_ep;
        if let Some(ep) = prev_ep {
            self.hash ^= ZOBRIST.ep_file[file_of(ep) as usize];
        }
    }

    pub fn perft(&mut self, depth: u32) -> u64 {
        if depth == 0 {
            return 1;
        }
        let mut moves = Vec::with_capacity(64);
        self.gen_pseudo_legal(&mut moves);
        let mut nodes = 0u64;
        for m in moves {
            if self.make_move(m) {
                nodes += if depth == 1 { 1 } else { self.perft(depth - 1) };
                self.unmake_move();
            }
        }
        nodes
    }

    pub fn is_threefold_repetition(&self) -> bool {
        let current = self.hash;
        let mut count = 0u32;
        // Stop scanning after halfmove window (irreversible move resets repetition)
        let len = self.hash_history.len();
        let limit = (self.halfmove as usize).min(len.saturating_sub(1));
        for i in (len.saturating_sub(limit + 1))..len {
            if self.hash_history[i] == current {
                count += 1;
                if count >= 3 {
                    return true;
                }
            }
        }
        false
    }

    pub fn is_insufficient_material(&self) -> bool {
        let mut minors = [0u8; 2];
        let mut bishop_colors = [0u8; 2]; // bit 0 = dark, bit 1 = light
        for (i, sq_p) in self.squares.iter().enumerate() {
            let Some(p) = sq_p else { continue };
            match p.kind {
                PieceKind::Pawn | PieceKind::Rook | PieceKind::Queen => return false,
                PieceKind::Knight => minors[p.color.idx()] += 1,
                PieceKind::Bishop => {
                    minors[p.color.idx()] += 1;
                    let sq_color = ((file_of(i as u8) + rank_of(i as u8)) & 1) as u8;
                    bishop_colors[p.color.idx()] |= 1 << sq_color;
                }
                PieceKind::King => {}
            }
        }
        let total = minors[0] + minors[1];
        if total <= 1 {
            return true; // K vs K, K+N vs K, K+B vs K
        }
        if total == 2 && minors[0] == 1 && minors[1] == 1 {
            // K+B vs K+B on same color squares
            if bishop_colors[0] != 0 && bishop_colors[0] == bishop_colors[1] {
                return true;
            }
        }
        false
    }

    pub fn status(&mut self) -> GameStatus {
        let mut legal = Vec::with_capacity(48);
        self.gen_legal(&mut legal);
        if legal.is_empty() {
            if self.in_check(self.side) {
                return if self.side == Color::White {
                    GameStatus::BlackCheckmate
                } else {
                    GameStatus::WhiteCheckmate
                };
            }
            return GameStatus::Stalemate;
        }
        if self.halfmove >= 100 {
            return GameStatus::DrawFiftyMove;
        }
        if self.is_threefold_repetition() {
            return GameStatus::DrawRepetition;
        }
        if self.is_insufficient_material() {
            return GameStatus::DrawInsufficientMaterial;
        }
        GameStatus::Ongoing
    }

    pub fn move_to_san(&mut self, m: Move) -> String {
        if m.kind == MoveKind::CastleKingside {
            return self.append_check_suffix("O-O", m);
        }
        if m.kind == MoveKind::CastleQueenside {
            return self.append_check_suffix("O-O-O", m);
        }

        let piece = self.squares[m.from as usize].expect("piece exists");
        let is_capture =
            self.squares[m.to as usize].is_some() || m.kind == MoveKind::EnPassant;
        let mut san = String::with_capacity(8);

        if let Some(ch) = piece.kind.san_char() {
            san.push(ch);
            // Disambiguation
            let mut legal = Vec::with_capacity(48);
            self.gen_legal(&mut legal);
            let mut same_file = false;
            let mut same_rank = false;
            let mut need_disambig = false;
            for other in legal {
                if other.from != m.from && other.to == m.to {
                    if let Some(op) = self.squares[other.from as usize] {
                        if op.kind == piece.kind {
                            need_disambig = true;
                            if file_of(other.from) == file_of(m.from) {
                                same_file = true;
                            }
                            if rank_of(other.from) == rank_of(m.from) {
                                same_rank = true;
                            }
                        }
                    }
                }
            }
            if need_disambig {
                if !same_file {
                    san.push((b'a' + file_of(m.from)) as char);
                } else if !same_rank {
                    san.push((b'1' + rank_of(m.from)) as char);
                } else {
                    san.push((b'a' + file_of(m.from)) as char);
                    san.push((b'1' + rank_of(m.from)) as char);
                }
            }
        } else if is_capture {
            san.push((b'a' + file_of(m.from)) as char);
        }

        if is_capture {
            san.push('x');
        }
        san.push_str(&sq_to_str(m.to));

        if let Some(pk) = m.kind.promo_piece() {
            san.push('=');
            san.push(pk.san_char().unwrap_or('Q'));
        }

        self.append_check_suffix(&san, m)
    }

    fn append_check_suffix(&mut self, base: &str, m: Move) -> String {
        let mut out = base.to_string();
        if self.make_move(m) {
            if self.in_check(self.side) {
                let mut reply = Vec::with_capacity(32);
                self.gen_legal(&mut reply);
                if reply.is_empty() {
                    out.push('#');
                } else {
                    out.push('+');
                }
            }
            self.unmake_move();
        }
        out
    }

    pub fn san_to_move(&mut self, raw_san: &str) -> Option<Move> {
        let cleaned = raw_san
            .trim()
            .trim_end_matches(&['+', '#', '!', '?'][..]);
        let mut legal = Vec::with_capacity(48);
        self.gen_legal(&mut legal);
        for m in legal {
            let san = self.move_to_san(m);
            let san_clean = san.trim_end_matches(&['+', '#'][..]);
            if san_clean == cleaned || (cleaned == "0-0" && san_clean == "O-O") || (cleaned == "0-0-0" && san_clean == "O-O-O") {
                return Some(m);
            }
        }
        None
    }

    pub fn non_pawn_material(&self, color: Color) -> i32 {
        let mut sum = 0;
        for p in self.squares.iter().flatten() {
            if p.color == color
                && !matches!(p.kind, PieceKind::Pawn | PieceKind::King)
            {
                sum += p.kind.material_cp();
            }
        }
        sum
    }

    pub fn captured_counts(&self) -> ([u8; 5], [u8; 5], i32) {
        // Initial counts per side: P=8, N=2, B=2, R=2, Q=1
        const INIT: [u8; 5] = [8, 2, 2, 2, 1];
        let mut alive = [[0u8; 5]; 2];
        let mut mat = [0i32; 2];
        for p in self.squares.iter().flatten() {
            if p.kind != PieceKind::King {
                alive[p.color.idx()][p.kind.idx()] += 1;
                mat[p.color.idx()] += p.kind.material_cp();
            }
        }
        // Captured BY White = missing Black pieces; captured BY Black = missing White pieces
        let mut cap_by_white = [0u8; 5];
        let mut cap_by_black = [0u8; 5];
        for i in 0..5 {
            cap_by_white[i] = INIT[i].saturating_sub(alive[1][i]);
            cap_by_black[i] = INIT[i].saturating_sub(alive[0][i]);
        }
        (cap_by_white, cap_by_black, (mat[0] - mat[1]) / 100)
    }
}
