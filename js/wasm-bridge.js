export class ChessWasm {
    constructor(instance) {
        this.exports = instance.exports;
        this.mem = this.exports.memory;
        this.inPtr = this.exports.wasm_in_ptr();
        this.outPtr = this.exports.wasm_out_ptr();
        this.ioCap = this.exports.wasm_io_cap();
        this.encoder = new TextEncoder();
        this.decoder = new TextDecoder();
    }

    static async load(wasmUrl = "./pkg/chess_engine.wasm") {
        let instance;
        try {
            const resp = await fetch(wasmUrl);
            if (!resp.ok) {
                throw new Error(`Failed to fetch WASM (${resp.status})`);
            }
            if (WebAssembly.instantiateStreaming) {
                try {
                    const res = await WebAssembly.instantiateStreaming(resp.clone(), {});
                    instance = res.instance;
                } catch {
                    const buf = await resp.arrayBuffer();
                    const res = await WebAssembly.instantiate(buf, {});
                    instance = res.instance;
                }
            } else {
                const buf = await resp.arrayBuffer();
                const res = await WebAssembly.instantiate(buf, {});
                instance = res.instance;
            }
        } catch (err) {
            throw new Error(`WASM load error: ${err.message}`);
        }
        const bridge = new ChessWasm(instance);
        bridge.init();
        return bridge;
    }

    _writeStr(str) {
        const bytes = this.encoder.encode(str);
        const len = Math.min(bytes.length, this.ioCap);
        const view = new Uint8Array(this.mem.buffer, this.inPtr, len);
        view.set(bytes.subarray(0, len));
        return len;
    }

    _readStr(len) {
        if (len <= 0) return "";
        const view = new Uint8Array(this.mem.buffer, this.outPtr, len);
        return this.decoder.decode(view);
    }

    _readBytes(len) {
        if (len <= 0) return new Uint8Array(0);
        return new Uint8Array(this.mem.buffer, this.outPtr, len).slice();
    }

    init() {
        this.exports.engine_init();
    }

    setFen(fen) {
        const len = this._writeStr(fen);
        return this.exports.engine_set_fen(len) === 1;
    }

    getFen() {
        const len = this.exports.engine_get_fen();
        return this._readStr(len);
    }

    getBoard() {
        const len = this.exports.engine_get_board();
        return this._readBytes(len);
    }

    getSide() {
        return this.exports.engine_get_side();
    }

    getInCheck() {
        return this.exports.engine_get_in_check() === 1;
    }

    getKingSq(color) {
        return this.exports.engine_get_king_sq(color);
    }

    getStatus() {
        return this.exports.engine_get_status();
    }

    getLegalMovesFor(fromSq) {
        const len = this.exports.engine_get_legal_moves_for(fromSq);
        const bytes = this._readBytes(len);
        const moves = [];
        for (let i = 0; i + 2 < bytes.length; i += 3) {
            moves.push({
                to: bytes[i],
                kind: bytes[i + 1],
                capture: bytes[i + 2] === 1,
            });
        }
        return moves;
    }

    makeMove(fromSq, toSq, promo = 0) {
        const len = this.exports.engine_make_move(fromSq, toSq, promo);
        if (len === 0) return null;
        return JSON.parse(this._readStr(len));
    }

    undoMove() {
        return this.exports.engine_undo_move() === 1;
    }

    searchBest(level = 3) {
        const len = this.exports.engine_search_best(level);
        return JSON.parse(this._readStr(len));
    }

    getCapturedMaterial() {
        const len = this.exports.engine_get_captured_material();
        return JSON.parse(this._readStr(len));
    }

    getHistory() {
        const len = this.exports.engine_get_history_json();
        return JSON.parse(this._readStr(len));
    }

    getPgn() {
        const len = this.exports.engine_get_pgn();
        return this._readStr(len);
    }

    loadPgn(pgn) {
        const len = this._writeStr(pgn);
        return this.exports.engine_load_pgn(len) === 1;
    }
}
