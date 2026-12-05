use std::cell::UnsafeCell;
use std::sync::{LazyLock, Mutex};

use crate::board::Position;
use crate::search::Searcher;
use crate::types::{Color, Move, MoveKind, PieceKind};

const IO_CAP: usize = 65536;

struct IoBuf(UnsafeCell<[u8; IO_CAP]>);
unsafe impl Sync for IoBuf {}

static IO_IN: IoBuf = IoBuf(UnsafeCell::new([0u8; IO_CAP]));
static IO_OUT: IoBuf = IoBuf(UnsafeCell::new([0u8; IO_CAP]));

struct MoveRecord {
    mv: Move,
    san: String,
    fen_after: String,
}

struct EngineState {
    pos: Position,
    initial_fen: String,
    history: Vec<MoveRecord>,
    searcher: Searcher,
}

impl EngineState {
    fn new() -> Self {
        let pos = Position::startpos();
        let initial_fen = pos.to_fen();
        Self {
            pos,
            initial_fen,
            history: Vec::with_capacity(128),
            searcher: Searcher::new(),
        }
    }
}

static ENGINE: LazyLock<Mutex<EngineState>> = LazyLock::new(|| Mutex::new(EngineState::new()));

fn write_out(bytes: &[u8]) -> usize {
    let n = bytes.len().min(IO_CAP);
    unsafe {
        let out = &mut *IO_OUT.0.get();
        out[..n].copy_from_slice(&bytes[..n]);
    }
    n
}

fn read_in(len: usize) -> Vec<u8> {
    let n = len.min(IO_CAP);
    unsafe {
        let inp = &*IO_IN.0.get();
        inp[..n].to_vec()
    }
}

#[no_mangle]
pub extern "C" fn wasm_in_ptr() -> *mut u8 {
    IO_IN.0.get() as *mut u8
}

#[no_mangle]
pub extern "C" fn wasm_out_ptr() -> *const u8 {
    IO_OUT.0.get() as *const u8
}

#[no_mangle]
pub extern "C" fn wasm_io_cap() -> usize {
    IO_CAP
}

#[no_mangle]
pub extern "C" fn engine_init() {
    let mut st = ENGINE.lock().unwrap();
    st.pos = Position::startpos();
    st.initial_fen = st.pos.to_fen();
    st.history.clear();
}

#[no_mangle]
pub extern "C" fn engine_set_fen(len: usize) -> i32 {
    let bytes = read_in(len);
    let Ok(fen) = std::str::from_utf8(&bytes) else {
        return 0;
    };
    let Ok(pos) = Position::from_fen(fen.trim()) else {
        return 0;
    };
    let mut st = ENGINE.lock().unwrap();
    st.initial_fen = pos.to_fen();
    st.pos = pos;
    st.history.clear();
    1
}

#[no_mangle]
pub extern "C" fn engine_get_fen() -> usize {
    let st = ENGINE.lock().unwrap();
    let fen = st.pos.to_fen();
    write_out(fen.as_bytes())
}

#[no_mangle]
pub extern "C" fn engine_get_board() -> usize {
    let st = ENGINE.lock().unwrap();
    let mut buf = [0u8; 64];
    for (i, sq) in st.pos.squares.iter().enumerate() {
        buf[i] = sq.map_or(0, |p| p.code());
    }
    write_out(&buf)
}

#[no_mangle]
pub extern "C" fn engine_get_side() -> u32 {
    let st = ENGINE.lock().unwrap();
    st.pos.side as u32
}

#[no_mangle]
pub extern "C" fn engine_get_in_check() -> u32 {
    let st = ENGINE.lock().unwrap();
    if st.pos.in_check(st.pos.side) { 1 } else { 0 }
}

#[no_mangle]
pub extern "C" fn engine_get_king_sq(color: u32) -> u32 {
    let st = ENGINE.lock().unwrap();
    let idx = if color == 0 { 0 } else { 1 };
    st.pos.king_sq[idx] as u32
}

#[no_mangle]
pub extern "C" fn engine_get_status() -> u32 {
    let mut st = ENGINE.lock().unwrap();
    st.pos.status() as u32
}

#[no_mangle]
pub extern "C" fn engine_get_legal_moves_for(from_sq: u32) -> usize {
    if from_sq >= 64 {
        return 0;
    }
    let mut st = ENGINE.lock().unwrap();
    let mut legal = Vec::with_capacity(48);
    st.pos.gen_legal(&mut legal);
    let mut out = Vec::with_capacity(96);
    for m in legal {
        if m.from as u32 == from_sq {
            let is_cap = if st.pos.squares[m.to as usize].is_some()
                || m.kind == MoveKind::EnPassant
            {
                1u8
            } else {
                0u8
            };
            out.push(m.to);
            out.push(m.kind as u8);
            out.push(is_cap);
        }
    }
    write_out(&out)
}

fn match_promo(kind: MoveKind, promo: u32) -> bool {
    match promo {
        0 => !kind.is_promotion(),
        1 => kind == MoveKind::PromoteKnight,
        2 => kind == MoveKind::PromoteBishop,
        3 => kind == MoveKind::PromoteRook,
        4 => kind == MoveKind::PromoteQueen,
        _ => false,
    }
}

#[no_mangle]
pub extern "C" fn engine_make_move(from_sq: u32, to_sq: u32, promo: u32) -> usize {
    if from_sq >= 64 || to_sq >= 64 {
        return 0;
    }
    let mut st = ENGINE.lock().unwrap();
    let mut legal = Vec::with_capacity(48);
    st.pos.gen_legal(&mut legal);
    let chosen = legal.into_iter().find(|m| {
        m.from as u32 == from_sq && m.to as u32 == to_sq && match_promo(m.kind, promo)
    });
    let Some(m) = chosen else {
        return 0;
    };

    let is_cap = st.pos.squares[m.to as usize].is_some() || m.kind == MoveKind::EnPassant;
    let san = st.pos.move_to_san(m);
    if !st.pos.make_move(m) {
        return 0;
    }
    let fen_after = st.pos.to_fen();
    let in_chk = st.pos.in_check(st.pos.side);
    st.history.push(MoveRecord {
        mv: m,
        san: san.clone(),
        fen_after,
    });

    let json = format!(
        "{{\"from\":{},\"to\":{},\"kind\":{},\"capture\":{},\"check\":{},\"san\":\"{}\"}}",
        m.from,
        m.to,
        m.kind as u8,
        is_cap,
        in_chk,
        san
    );
    write_out(json.as_bytes())
}

#[no_mangle]
pub extern "C" fn engine_undo_move() -> u32 {
    let mut st = ENGINE.lock().unwrap();
    if st.history.is_empty() || st.pos.undo_stack.is_empty() {
        return 0;
    }
    st.pos.unmake_move();
    st.history.pop();
    1
}

#[no_mangle]
pub extern "C" fn engine_search_best(level: u32) -> usize {
    let mut st = ENGINE.lock().unwrap();
    let lvl = (level as u8).clamp(1, 5);
    let mut pos_clone = st.pos.clone();
    let res = st.searcher.search(&mut pos_clone, lvl);
    let Some(m) = res.best_move else {
        return write_out(b"{\"none\":true}");
    };
    let promo = match m.kind.promo_piece() {
        Some(PieceKind::Knight) => 1,
        Some(PieceKind::Bishop) => 2,
        Some(PieceKind::Rook) => 3,
        Some(PieceKind::Queen) => 4,
        _ => 0,
    };
    let json = format!(
        "{{\"from\":{},\"to\":{},\"promo\":{},\"kind\":{},\"score\":{},\"mate\":{},\"nodes\":{}}}",
        m.from,
        m.to,
        promo,
        m.kind as u8,
        res.score_white_cp,
        res.mate_in_moves,
        res.nodes
    );
    write_out(json.as_bytes())
}

#[no_mangle]
pub extern "C" fn engine_get_captured_material() -> usize {
    let st = ENGINE.lock().unwrap();
    let (cap_w, cap_b, diff) = st.pos.captured_counts();
    let json = format!(
        "{{\"w\":[{},{},{},{},{}],\"b\":[{},{},{},{},{}],\"diff\":{}}}",
        cap_w[0], cap_w[1], cap_w[2], cap_w[3], cap_w[4],
        cap_b[0], cap_b[1], cap_b[2], cap_b[3], cap_b[4],
        diff
    );
    write_out(json.as_bytes())
}

#[no_mangle]
pub extern "C" fn engine_get_history_json() -> usize {
    let st = ENGINE.lock().unwrap();
    let mut out = String::from("[");
    for (i, rec) in st.history.iter().enumerate() {
        if i > 0 {
            out.push(',');
        }
        out.push_str(&format!(
            "{{\"from\":{},\"to\":{},\"kind\":{},\"san\":\"{}\",\"fen\":\"{}\"}}",
            rec.mv.from, rec.mv.to, rec.mv.kind as u8, rec.san, rec.fen_after
        ));
    }
    out.push(']');
    write_out(out.as_bytes())
}

#[no_mangle]
pub extern "C" fn engine_get_pgn() -> usize {
    let mut st = ENGINE.lock().unwrap();
    let status = st.pos.status();
    let result = match status {
        crate::types::GameStatus::WhiteCheckmate => "1-0",
        crate::types::GameStatus::BlackCheckmate => "0-1",
        crate::types::GameStatus::Ongoing => "*",
        _ => "1/2-1/2",
    };

    let mut pgn = String::new();
    pgn.push_str("[Event \"Offline 3D Chess\"]\n");
    pgn.push_str("[Site \"Local PC\"]\n");
    if st.initial_fen != crate::board::START_FEN {
        pgn.push_str(&format!("[SetUp \"1\"]\n[FEN \"{}\"]\n", st.initial_fen));
    }
    pgn.push_str(&format!("[Result \"{}\"]\n\n", result));

    let starts_black = st.initial_fen.split_whitespace().nth(1) == Some("b");
    for (i, rec) in st.history.iter().enumerate() {
        let ply = if starts_black { i + 1 } else { i };
        if ply % 2 == 0 {
            pgn.push_str(&format!("{}. ", ply / 2 + 1));
        } else if i == 0 && starts_black {
            pgn.push_str("1... ");
        }
        pgn.push_str(&rec.san);
        pgn.push(' ');
    }
    pgn.push_str(result);
    write_out(pgn.as_bytes())
}

#[no_mangle]
pub extern "C" fn engine_load_pgn(len: usize) -> i32 {
    let bytes = read_in(len);
    let Ok(raw) = std::str::from_utf8(&bytes) else {
        return 0;
    };

    // Parse optional [FEN "..."] header
    let mut start_fen: Option<String> = None;
    for line in raw.lines() {
        let trimmed = line.trim();
        if trimmed.starts_with("[FEN \"") && trimmed.ends_with("\"]") {
            start_fen = Some(trimmed[6..trimmed.len() - 2].to_string());
        }
    }

    let mut pos = match &start_fen {
        Some(f) => match Position::from_fen(f) {
            Ok(p) => p,
            Err(_) => return 0,
        },
        None => Position::startpos(),
    };
    let initial_fen = pos.to_fen();

    // Strip headers, {comments}, (variations), and move numbers
    let mut cleaned = String::with_capacity(raw.len());
    let mut in_bracket = false;
    let mut in_brace = false;
    let mut paren_depth = 0u32;
    for ch in raw.chars() {
        match ch {
            '[' if !in_brace => in_bracket = true,
            ']' if in_bracket => in_bracket = false,
            '{' if !in_bracket => in_brace = true,
            '}' if in_brace => in_brace = false,
            '(' if !in_bracket && !in_brace => paren_depth += 1,
            ')' if paren_depth > 0 => paren_depth -= 1,
            _ if !in_bracket && !in_brace && paren_depth == 0 => cleaned.push(ch),
            _ => {}
        }
    }

    let mut history = Vec::new();
    for tok in cleaned.split_whitespace() {
        if tok == "*" || tok == "1-0" || tok == "0-1" || tok == "1/2-1/2" {
            break;
        }
        // Skip move numbers like "1." or "12..."
        let t = tok.trim_start_matches(|c: char| c.is_ascii_digit() || c == '.');
        if t.is_empty() || t.starts_with('$') {
            continue;
        }
        let Some(m) = pos.san_to_move(t) else {
            return 0;
        };
        let san = pos.move_to_san(m);
        if !pos.make_move(m) {
            return 0;
        }
        history.push(MoveRecord {
            mv: m,
            san,
            fen_after: pos.to_fen(),
        });
    }

    let mut st = ENGINE.lock().unwrap();
    st.pos = pos;
    st.initial_fen = initial_fen;
    st.history = history;
    1
}

#[allow(dead_code)]
fn _color_unused(_: Color) {}
