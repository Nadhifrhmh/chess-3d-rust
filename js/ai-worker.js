import { ChessWasm } from "./wasm-bridge.js";

let enginePromise = null;

async function getEngine() {
    if (!enginePromise) {
        enginePromise = ChessWasm.load("../pkg/chess_engine.wasm");
    }
    return enginePromise;
}

self.onmessage = async (ev) => {
    const { id, fen, level } = ev.data;
    try {
        const engine = await getEngine();
        if (!engine.setFen(fen)) {
            self.postMessage({ id, error: "Invalid FEN in AI worker" });
            return;
        }
        const result = engine.searchBest(level);
        self.postMessage({ id, result });
    } catch (err) {
        self.postMessage({ id, error: err.message });
    }
};
