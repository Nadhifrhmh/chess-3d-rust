use crate::types::{Color, Piece};

pub struct ZobristKeys {
    pub pieces: [[u64; 64]; 12],
    pub side: u64,
    pub castling: [u64; 16],
    pub ep_file: [u64; 8],
}

const fn splitmix64(mut x: u64) -> (u64, u64) {
    x = x.wrapping_add(0x9e3779b97f4a7c15);
    let mut z = x;
    z = (z ^ (z >> 30)).wrapping_mul(0xbf58476d1ce4e5b9);
    z = (z ^ (z >> 27)).wrapping_mul(0x94d049bb133111eb);
    z ^= z >> 31;
    (z, x)
}

const fn build_keys() -> ZobristKeys {
    let mut state = 0x123456789abcdef0u64;
    let mut pieces = [[0u64; 64]; 12];
    let mut p = 0;
    while p < 12 {
        let mut s = 0;
        while s < 64 {
            let (val, next) = splitmix64(state);
            state = next;
            pieces[p][s] = val;
            s += 1;
        }
        p += 1;
    }
    let (side, next) = splitmix64(state);
    state = next;

    let mut castling = [0u64; 16];
    let mut c = 0;
    while c < 16 {
        let (val, next) = splitmix64(state);
        state = next;
        castling[c] = val;
        c += 1;
    }

    let mut ep_file = [0u64; 8];
    let mut f = 0;
    while f < 8 {
        let (val, next) = splitmix64(state);
        state = next;
        ep_file[f] = val;
        f += 1;
    }

    ZobristKeys {
        pieces,
        side,
        castling,
        ep_file,
    }
}

pub static ZOBRIST: ZobristKeys = build_keys();

#[inline]
pub fn piece_key(piece: Piece, sq: u8) -> u64 {
    let idx = piece.color.idx() * 6 + piece.kind.idx();
    ZOBRIST.pieces[idx][sq as usize]
}

#[inline]
pub fn side_key(side: Color) -> u64 {
    if side == Color::Black {
        ZOBRIST.side
    } else {
        0
    }
}
