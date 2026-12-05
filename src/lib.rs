pub mod board;
pub mod eval;
pub mod search;
pub mod types;
pub mod wasm_api;
pub mod zobrist;

#[cfg(test)]
mod tests {
    use crate::board::{Position, START_FEN};
    use crate::search::Searcher;
    use crate::types::{str_to_sq, GameStatus, Move, MoveKind};

    #[test]
    fn test_perft_startpos() {
        let mut pos = Position::startpos();
        assert_eq!(pos.perft(1), 20);
        assert_eq!(pos.perft(2), 400);
        assert_eq!(pos.perft(3), 8902);
        assert_eq!(pos.perft(4), 197281);
    }

    #[test]
    fn test_perft_kiwipete() {
        let mut pos = Position::from_fen(
            "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1",
        )
        .unwrap();
        assert_eq!(pos.perft(1), 48);
        assert_eq!(pos.perft(2), 2039);
        assert_eq!(pos.perft(3), 97862);
    }

    #[test]
    fn test_perft_en_passant_and_pins() {
        let mut pos = Position::from_fen("8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1").unwrap();
        assert_eq!(pos.perft(1), 14);
        assert_eq!(pos.perft(2), 191);
        assert_eq!(pos.perft(3), 2812);
        assert_eq!(pos.perft(4), 43238);
    }

    #[test]
    fn test_perft_position5_promotions() {
        let mut pos =
            Position::from_fen("rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8")
                .unwrap();
        assert_eq!(pos.perft(1), 44);
        assert_eq!(pos.perft(2), 1486);
        assert_eq!(pos.perft(3), 62379);
    }

    #[test]
    fn test_fools_mate_and_stalemate() {
        let mut pos = Position::startpos();
        for san in ["f3", "e5", "g4", "Qh4#"] {
            let m = pos.san_to_move(san).unwrap();
            assert!(pos.make_move(m));
        }
        assert_eq!(pos.status(), GameStatus::BlackCheckmate);

        let mut stale = Position::from_fen("7k/5Q2/6K1/8/8/8/8/8 b - - 0 1").unwrap();
        assert_eq!(stale.status(), GameStatus::Stalemate);
    }

    #[test]
    fn test_threefold_repetition_and_fifty_move() {
        let mut pos = Position::startpos();
        let moves = [
            (str_to_sq("g1").unwrap(), str_to_sq("f3").unwrap()),
            (str_to_sq("g8").unwrap(), str_to_sq("f6").unwrap()),
            (str_to_sq("f3").unwrap(), str_to_sq("g1").unwrap()),
            (str_to_sq("f6").unwrap(), str_to_sq("g8").unwrap()),
            (str_to_sq("g1").unwrap(), str_to_sq("f3").unwrap()),
            (str_to_sq("g8").unwrap(), str_to_sq("f6").unwrap()),
            (str_to_sq("f3").unwrap(), str_to_sq("g1").unwrap()),
            (str_to_sq("f6").unwrap(), str_to_sq("g8").unwrap()),
        ];
        for (f, t) in moves {
            assert!(pos.make_move(Move::new(f, t, MoveKind::Normal)));
        }
        assert_eq!(pos.status(), GameStatus::DrawRepetition);

        let mut fifty = Position::from_fen("4k3/8/8/8/8/8/8/4K2R w K - 100 60").unwrap();
        assert_eq!(fifty.status(), GameStatus::DrawFiftyMove);
    }

    #[test]
    fn test_insufficient_material() {
        let mut kvsk = Position::from_fen("4k3/8/8/8/8/8/8/4K3 w - - 0 1").unwrap();
        assert_eq!(kvsk.status(), GameStatus::DrawInsufficientMaterial);

        let mut same_bishops = Position::from_fen("4k2b/8/8/8/8/8/8/B3K3 w - - 0 1").unwrap();
        assert_eq!(same_bishops.status(), GameStatus::DrawInsufficientMaterial);

        let mut diff_bishops = Position::from_fen("4k1b1/8/8/8/8/8/8/B3K3 w - - 0 1").unwrap();
        assert_eq!(diff_bishops.status(), GameStatus::Ongoing);
    }

    #[test]
    fn test_fen_and_pgn_roundtrip() {
        let pos = Position::from_fen(START_FEN).unwrap();
        assert_eq!(pos.to_fen(), START_FEN);

        assert!(Position::from_fen("invalid fen").is_err());

        let pgn = "1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 *";
        let bytes = pgn.as_bytes();
        unsafe {
            std::ptr::copy_nonoverlapping(bytes.as_ptr(), crate::wasm_api::wasm_in_ptr(), bytes.len());
        }
        assert_eq!(crate::wasm_api::engine_load_pgn(bytes.len()), 1);
        let len = crate::wasm_api::engine_get_fen();
        let fen_bytes = unsafe { std::slice::from_raw_parts(crate::wasm_api::wasm_out_ptr(), len) };
        let fen = std::str::from_utf8(fen_bytes).unwrap();
        assert_eq!(
            fen,
            "r1bqkbnr/1ppp1ppp/p1n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 0 4"
        );
    }

    #[test]
    fn test_ai_finds_mate_in_one() {
        let mut pos = Position::from_fen("6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1").unwrap();
        let mut searcher = Searcher::new();
        let res = searcher.search(&mut pos, 3);
        let mv = res.best_move.expect("ai returns move");
        assert_eq!(mv.to_uci(), "e1e8");
        assert!(res.mate_in_moves > 0);
    }
}
