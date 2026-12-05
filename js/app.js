import { ChessWasm } from "./wasm-bridge.js";
import { ChessBoard3D } from "./board3d.js";
import { SoundFX } from "./sound.js";

const PIECE_GLYPHS_W = ["\u2659", "\u2658", "\u2657", "\u2656", "\u2655"];
const PIECE_GLYPHS_B = ["\u265F", "\u265E", "\u265D", "\u265C", "\u265B"];

const STATUS_MESSAGES = {
    1: "wins by Checkmate!",
    2: "wins by Checkmate!",
    3: "Draw by Stalemate",
    4: "Draw by 50-Move Rule",
    5: "Draw by Threefold Repetition",
    6: "Draw by Insufficient Material",
};

class ChessApp {
    constructor() {
        this.engine = null;
        this.board = null;
        this.sound = new SoundFX();

        this.playerNames = ["Player 1", "Player 2"];
        this.autoFlip = false;
        this.flipped = false;

        this.history = [];
        this.viewPly = 0;
        this.gameOverReason = null;
        this.pendingPromo = null;
        this.drawOfferPending = false;

        // Clocks (in ms)
        this.timeControl = { baseMs: 0, incMs: 0 };
        this.clocks = [0, 0];
        this.clockInterval = null;
        this.clockPaused = false;
        this.lastTick = 0;
    }

    async start() {
        this._bindDom();
        this._setStatusText("Loading Rust WASM Engine...");

        try {
            this.engine = await ChessWasm.load("./pkg/chess_engine.wasm");
        } catch (err) {
            this._setStatusText(`Error: ${err.message}`);
            return;
        }

        const viewport = document.getElementById("board-viewport");
        this.board = new ChessBoard3D(viewport, {
            canInteract: (color) => this._canHumanMove(color),
            getLegalMoves: (sq) => this.engine.getLegalMovesFor(sq),
            onMoveAttempt: (from, to) => this._handleMoveAttempt(from, to),
        });

        this.startNewGame();
    }

    _nameFor(color) {
        const raw = (this.playerNames[color] || "").trim();
        if (raw) return raw;
        return color === 0 ? "Player 1" : "Player 2";
    }

    _canHumanMove(pieceColor) {
        if (this.gameOverReason || this.pendingPromo || this.clockPaused) return false;
        if (this.viewPly !== this.history.length) return false;
        return pieceColor === this.engine.getSide();
    }

    startNewGame() {
        this.engine.init();
        this.history = [];
        this.viewPly = 0;
        this.gameOverReason = null;
        this.pendingPromo = null;
        this.drawOfferPending = false;
        this.clockPaused = false;
        this.flipped = false;

        this._hidePromoModal();
        this._hideDrawBanner();
        this._hideGameOverBanner();
        this._resetClocks();

        this.board.clearAnnotations();
        this.board.setSelection(-1, []);
        this.board.setLastMove(-1, -1);
        this.board.setCheckSquare(-1);
        this.board.setFlipped(false);
        this.board.syncBoard(this.engine.getBoard());

        this._refreshAllUI();
    }

    _resetClocks() {
        if (this.clockInterval) {
            clearInterval(this.clockInterval);
            this.clockInterval = null;
        }
        const tcVal = document.getElementById("opt-time").value;
        const pauseBtn = document.getElementById("btn-pause");

        if (tcVal === "none") {
            this.timeControl = { baseMs: 0, incMs: 0 };
            this.clocks = [0, 0];
            pauseBtn.classList.add("hidden");
        } else {
            const [mins, inc] = tcVal.split("+").map(Number);
            this.timeControl = { baseMs: mins * 60 * 1000, incMs: inc * 1000 };
            this.clocks = [this.timeControl.baseMs, this.timeControl.baseMs];
            this.lastTick = performance.now();
            this.clockInterval = setInterval(() => this._tickClock(), 150);
            pauseBtn.classList.remove("hidden");
            pauseBtn.textContent = "Pause Clock";
        }
        this._renderPlayerBars();
    }

    _tickClock() {
        if (this.gameOverReason || this.clockPaused || this.timeControl.baseMs <= 0 || this.history.length === 0) {
            this.lastTick = performance.now();
            return;
        }
        const now = performance.now();
        const dt = now - this.lastTick;
        this.lastTick = now;
        const side = this.engine.getSide();
        this.clocks[side] = Math.max(0, this.clocks[side] - dt);
        if (this.clocks[side] === 0) {
            const winnerColor = side === 0 ? 1 : 0;
            this.sound.playGameOver();
            this._endGame(`${this._nameFor(winnerColor)} wins on Time!`);
        }
        this._renderClocks();
    }

    _handleMoveAttempt(fromSq, toSq) {
        const legal = this.engine.getLegalMovesFor(fromSq);
        const matching = legal.filter((m) => m.to === toSq);
        if (matching.length === 0) return;

        if (matching.some((m) => m.kind >= 5)) {
            this.pendingPromo = { from: fromSq, to: toSq };
            this._showPromoModal(this.engine.getSide());
            return;
        }

        this._executeMove(fromSq, toSq, 0);
    }

    _executeMove(fromSq, toSq, promo) {
        const prevSide = this.engine.getSide();
        const res = this.engine.makeMove(fromSq, toSq, promo);
        if (!res) return;

        this._hideDrawBanner();

        if (this.timeControl.baseMs > 0 && this.history.length > 0) {
            this.clocks[prevSide] += this.timeControl.incMs;
        }
        this.lastTick = performance.now();

        this.history = this.engine.getHistory();
        this.viewPly = this.history.length;

        this.board.syncBoard(this.engine.getBoard(), res);
        this.board.setLastMove(res.from, res.to);

        const inCheck = this.engine.getInCheck();
        const status = this.engine.getStatus();
        const nextSide = this.engine.getSide();

        if (inCheck) {
            this.board.setCheckSquare(this.engine.getKingSq(nextSide));
        } else {
            this.board.setCheckSquare(-1);
        }

        if (status === 1 || status === 2) {
            this.sound.playVictory();
            this.board.playVictoryEffect(this.engine.getKingSq(nextSide));
        } else if (status !== 0) {
            this.sound.playGameOver();
        } else if (inCheck) {
            this.sound.playCheck();
        } else if (res.kind >= 5) {
            this.sound.playPromote();
        } else if (res.kind === 3 || res.kind === 4) {
            this.sound.playCastle();
        } else if (res.capture) {
            this.sound.playCapture();
        } else {
            this.sound.playMove();
        }

        if (status !== 0) {
            if (status === 1) {
                this._endGame(`${this._nameFor(0)} ${STATUS_MESSAGES[1]}`);
            } else if (status === 2) {
                this._endGame(`${this._nameFor(1)} ${STATUS_MESSAGES[2]}`);
            } else {
                this._endGame(STATUS_MESSAGES[status] || "Game Over");
            }
        } else if (this.autoFlip) {
            this.flipped = nextSide === 1;
            this.board.setFlipped(this.flipped);
        }

        this._refreshAllUI();
    }

    undo() {
        if (this.history.length === 0) return;
        if (this.viewPly !== this.history.length) {
            this.jumpToPly(this.history.length);
        }

        this.engine.undoMove();
        this.gameOverReason = null;
        this._hideDrawBanner();
        this._hideGameOverBanner();
        this.history = this.engine.getHistory();
        this.viewPly = this.history.length;

        this.board.clearAnnotations();
        this.board.setSelection(-1, []);
        this.board.syncBoard(this.engine.getBoard());
        const last = this.history[this.history.length - 1];
        this.board.setLastMove(last ? last.from : -1, last ? last.to : -1);
        this.board.setCheckSquare(this.engine.getInCheck() ? this.engine.getKingSq(this.engine.getSide()) : -1);

        if (this.autoFlip) {
            this.flipped = this.engine.getSide() === 1;
            this.board.setFlipped(this.flipped);
        }

        this._refreshAllUI();
    }

    jumpToPly(ply) {
        const clamped = Math.max(0, Math.min(this.history.length, ply));
        this.viewPly = clamped;

        const targetFen = clamped === 0
            ? "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
            : this.history[clamped - 1].fen;

        const boardBytes = this._fenToBoardBytes(targetFen);
        this.board.setSelection(-1, []);
        this.board.syncBoard(boardBytes);

        if (clamped === 0) {
            this.board.setLastMove(-1, -1);
            this.board.setCheckSquare(-1);
        } else {
            const rec = this.history[clamped - 1];
            this.board.setLastMove(rec.from, rec.to);
            if (clamped === this.history.length && this.engine.getInCheck()) {
                this.board.setCheckSquare(this.engine.getKingSq(this.engine.getSide()));
            } else {
                this.board.setCheckSquare(-1);
            }
        }
        this._renderMoveList();
        this._refreshStatusLine();
    }

    _fenToBoardBytes(fen) {
        const bytes = new Uint8Array(64);
        const map = { P: 1, N: 2, B: 3, R: 4, Q: 5, K: 6, p: 7, n: 8, b: 9, r: 10, q: 11, k: 12 };
        const boardPart = fen.split(" ")[0];
        const ranks = boardPart.split("/");
        for (let rIdx = 0; rIdx < 8; rIdx++) {
            const rank = 7 - rIdx;
            let file = 0;
            for (const ch of ranks[rIdx]) {
                if (ch >= "1" && ch <= "8") {
                    file += Number(ch);
                } else if (map[ch]) {
                    bytes[rank * 8 + file] = map[ch];
                    file++;
                }
            }
        }
        return bytes;
    }

    _endGame(reason) {
        this.gameOverReason = reason;
        this._hideDrawBanner();
        this._setStatusText(reason);
        const banner = document.getElementById("gameover-banner");
        document.getElementById("gameover-text").textContent = reason;
        banner.classList.remove("hidden");
        this._renderPlayerBars();
    }

    _hideGameOverBanner() {
        document.getElementById("gameover-banner").classList.add("hidden");
    }

    _showDrawBanner() {
        if (this.gameOverReason || this.pendingPromo) return;
        const sender = this.engine.getSide();
        const receiver = sender === 0 ? 1 : 0;
        this.drawOfferPending = true;
        document.getElementById("draw-banner-text").textContent =
            `${this._nameFor(receiver)}: accept draw from ${this._nameFor(sender)}?`;
        document.getElementById("draw-banner").classList.remove("hidden");
    }

    _hideDrawBanner() {
        this.drawOfferPending = false;
        document.getElementById("draw-banner")?.classList.add("hidden");
    }

    _showPromoModal(color) {
        const modal = document.getElementById("promo-modal");
        const glyphs = color === 0 ? PIECE_GLYPHS_W : PIECE_GLYPHS_B;
        document.querySelector('[data-promo="4"]').textContent = `${glyphs[4]} Queen`;
        document.querySelector('[data-promo="1"]').textContent = `${glyphs[1]} Knight`;
        document.querySelector('[data-promo="3"]').textContent = `${glyphs[3]} Rook`;
        document.querySelector('[data-promo="2"]').textContent = `${glyphs[2]} Bishop`;
        modal.classList.remove("hidden");
    }

    _hidePromoModal() {
        document.getElementById("promo-modal").classList.add("hidden");
    }

    _refreshAllUI() {
        this._renderPlayerBars();
        this._renderMoveList();
        this._refreshStatusLine();
    }

    _refreshStatusLine() {
        const dotEl = document.getElementById("status-dot");
        const side = this.engine.getSide();
        if (dotEl) {
            dotEl.classList.toggle("is-black", side === 1);
        }

        if (this.gameOverReason) {
            this._setStatusText(this.gameOverReason);
            return;
        }
        if (this.clockPaused) {
            this._setStatusText(`Paused - ${this._nameFor(side)} to move`);
            return;
        }
        if (this.viewPly !== this.history.length) {
            this._setStatusText(`Reviewing move ${this.viewPly}/${this.history.length} (Click >| for Live)`);
            return;
        }
        const sideColor = side === 0 ? "White" : "Black";
        const chk = this.engine.getInCheck() ? " - Check!" : "";
        this._setStatusText(`${this._nameFor(side)} (${sideColor}) to move${chk}`);
    }

    _setStatusText(txt) {
        document.getElementById("status-text").textContent = txt;
    }

    _renderPlayerBars() {
        const cap = this.engine.getCapturedMaterial();
        const topColor = this.flipped ? 0 : 1;
        const botColor = this.flipped ? 1 : 0;

        this._fillPlayerBar("top", topColor, cap);
        this._fillPlayerBar("bottom", botColor, cap);
        this._renderClocks();
    }

    _fillPlayerBar(slot, color, cap) {
        const barEl = document.getElementById(`player-${slot}-bar`);
        const nameEl = document.getElementById(`player-${slot}-name`);
        const capEl = document.getElementById(`player-${slot}-captured`);
        const advEl = document.getElementById(`player-${slot}-adv`);

        const colorLabel = color === 0 ? "White" : "Black";
        nameEl.textContent = `${this._nameFor(color)} (${colorLabel})`;

        const isTurn = !this.gameOverReason && this.engine.getSide() === color;
        barEl?.classList.toggle("is-turn", isTurn);

        const counts = color === 0 ? cap.w : cap.b;
        const glyphs = color === 0 ? PIECE_GLYPHS_B : PIECE_GLYPHS_W;
        let str = "";
        for (let k = 4; k >= 0; k--) {
            str += glyphs[k].repeat(counts[k]);
        }
        capEl.textContent = str;

        const diff = color === 0 ? cap.diff : -cap.diff;
        advEl.textContent = diff > 0 ? `+${diff}` : "";
    }

    _renderClocks() {
        const side = this.engine.getSide();
        const topColor = this.flipped ? 0 : 1;
        const botColor = this.flipped ? 1 : 0;

        for (const [slot, c] of [["top", topColor], ["bottom", botColor]]) {
            const el = document.getElementById(`player-${slot}-clock`);
            if (this.timeControl.baseMs <= 0) {
                el.classList.add("hidden");
            } else {
                el.classList.remove("hidden");
                el.textContent = this._fmtClock(this.clocks[c]);
                el.classList.toggle("active", !this.gameOverReason && !this.clockPaused && side === c);
            }
        }
    }

    _fmtClock(ms) {
        const totalSec = Math.ceil(ms / 1000);
        const m = Math.floor(totalSec / 60);
        const s = totalSec % 60;
        return `${m}:${s.toString().padStart(2, "0")}`;
    }

    _renderMoveList() {
        const listEl = document.getElementById("move-list");
        listEl.innerHTML = "";
        for (let i = 0; i < this.history.length; i += 2) {
            const row = document.createElement("div");
            row.className = "move-row";

            const num = document.createElement("span");
            num.className = "move-num";
            num.textContent = `${i / 2 + 1}.`;
            row.appendChild(num);

            for (let j = 0; j < 2; j++) {
                const ply = i + j + 1;
                const cell = document.createElement("button");
                cell.className = "move-cell";
                if (i + j < this.history.length) {
                    cell.textContent = this.history[i + j].san;
                    if (ply === this.viewPly) cell.classList.add("active");
                    cell.addEventListener("click", () => this.jumpToPly(ply));
                } else {
                    cell.disabled = true;
                }
                row.appendChild(cell);
            }
            listEl.appendChild(row);
        }
        listEl.scrollTop = listEl.scrollHeight;
    }

    _formatPgnWithNames() {
        const base = this.engine.getPgn();
        const w = this._nameFor(0).replace(/"/g, "'");
        const b = this._nameFor(1).replace(/"/g, "'");
        return base.replace("[Site \"Local PC\"]\n", `[Site "Local PC"]\n[White "${w}"]\n[Black "${b}"]\n`);
    }

    _bindDom() {
        // Tabs
        document.querySelectorAll(".tab-btn").forEach((btn) => {
            btn.addEventListener("click", () => {
                document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
                document.querySelectorAll(".tab-pane").forEach((p) => p.classList.remove("active"));
                btn.classList.add("active");
                document.getElementById(`tab-${btn.dataset.tab}`).classList.add("active");
            });
        });

        // Promotion buttons
        document.querySelectorAll("[data-promo]").forEach((btn) => {
            btn.addEventListener("click", () => {
                if (!this.pendingPromo) return;
                const { from, to } = this.pendingPromo;
                const promo = Number(btn.dataset.promo);
                this.pendingPromo = null;
                this._hidePromoModal();
                this._executeMove(from, to, promo);
            });
        });
        document.getElementById("promo-cancel").addEventListener("click", () => {
            this.pendingPromo = null;
            this._hidePromoModal();
        });

        // Draw offer banner
        document.getElementById("btn-draw").addEventListener("click", () => this._showDrawBanner());
        document.getElementById("btn-draw-accept").addEventListener("click", () => {
            if (this.gameOverReason) return;
            this.sound.playGameOver();
            this._endGame("Draw by Mutual Agreement");
        });
        document.getElementById("btn-draw-decline").addEventListener("click", () => this._hideDrawBanner());

        // Action buttons
        document.getElementById("btn-new-game").addEventListener("click", () => {
            this.autoFlip = document.getElementById("opt-autoflip").checked;
            this.startNewGame();
        });
        document.getElementById("btn-gameover-new").addEventListener("click", () => this.startNewGame());
        document.getElementById("btn-undo").addEventListener("click", () => this.undo());
        document.getElementById("btn-flip").addEventListener("click", () => {
            this.flipped = !this.flipped;
            this.board.setFlipped(this.flipped);
            this._renderPlayerBars();
        });
        document.getElementById("btn-resign").addEventListener("click", () => {
            if (this.gameOverReason) return;
            const loserColor = this.engine.getSide();
            const winnerColor = loserColor === 0 ? 1 : 0;
            this.sound.playVictory();
            this.board.playVictoryEffect(this.engine.getKingSq(loserColor));
            this._endGame(`${this._nameFor(winnerColor)} wins by Resignation`);
        });

        const pauseBtn = document.getElementById("btn-pause");
        pauseBtn.addEventListener("click", () => {
            if (this.gameOverReason || this.timeControl.baseMs <= 0) return;
            this.clockPaused = !this.clockPaused;
            this.lastTick = performance.now();
            pauseBtn.textContent = this.clockPaused ? "Resume Clock" : "Pause Clock";
            this._renderClocks();
            this._refreshStatusLine();
        });

        const soundBtn = document.getElementById("btn-sound");
        soundBtn.addEventListener("click", () => {
            this.sound.enabled = !this.sound.enabled;
            soundBtn.textContent = this.sound.enabled ? "Sound: ON" : "Sound: OFF";
        });

        // Player names & side swap
        const p1Input = document.getElementById("opt-p1-name");
        const p2Input = document.getElementById("opt-p2-name");
        const syncNames = () => {
            this.playerNames[0] = p1Input.value;
            this.playerNames[1] = p2Input.value;
            this._renderPlayerBars();
            this._refreshStatusLine();
        };
        p1Input.addEventListener("input", syncNames);
        p2Input.addEventListener("input", syncNames);

        document.getElementById("btn-swap-names").addEventListener("click", () => {
            const tmp = p1Input.value;
            p1Input.value = p2Input.value;
            p2Input.value = tmp;
            syncNames();
        });

        document.getElementById("opt-autoflip").addEventListener("change", (e) => {
            this.autoFlip = e.target.checked;
            if (this.autoFlip && !this.gameOverReason) {
                this.flipped = this.engine.getSide() === 1;
                this.board.setFlipped(this.flipped);
                this._renderPlayerBars();
            }
        });

        document.getElementById("opt-time").addEventListener("change", () => {
            if (this.history.length === 0 && !this.gameOverReason) {
                this.clockPaused = false;
                this._resetClocks();
            }
        });

        // History nav
        document.getElementById("nav-first").addEventListener("click", () => this.jumpToPly(0));
        document.getElementById("nav-prev").addEventListener("click", () => this.jumpToPly(this.viewPly - 1));
        document.getElementById("nav-next").addEventListener("click", () => this.jumpToPly(this.viewPly + 1));
        document.getElementById("nav-last").addEventListener("click", () => this.jumpToPly(this.history.length));

        // Keyboard shortcuts
        window.addEventListener("keydown", (e) => {
            if (e.target.tagName === "TEXTAREA" || e.target.tagName === "INPUT") return;
            if (e.key === "x" || e.key === "X") {
                this.flipped = !this.flipped;
                this.board.setFlipped(this.flipped);
                this._renderPlayerBars();
            } else if (e.key === "ArrowLeft") {
                this.jumpToPly(this.viewPly - 1);
            } else if (e.key === "ArrowRight") {
                this.jumpToPly(this.viewPly + 1);
            }
        });

        // Appearance settings
        document.getElementById("set-board-theme").addEventListener("change", (e) => {
            this.board.setBoardTheme(e.target.value);
        });
        document.getElementById("set-piece-theme").addEventListener("change", (e) => {
            this.board.setPieceTheme(e.target.value);
        });
        document.getElementById("set-anim-speed").addEventListener("change", (e) => {
            this.board.setAnimSpeed(e.target.value);
        });
        document.getElementById("set-coords").addEventListener("change", (e) => {
            this.board.setCoordMode(e.target.value);
        });
        document.getElementById("set-legal").addEventListener("change", (e) => {
            this.board.setShowLegalMoves(e.target.checked);
        });
        document.getElementById("set-lastmove").addEventListener("change", (e) => {
            this.board.setHighlightLastMove(e.target.checked);
        });
        document.getElementById("set-fx").addEventListener("change", (e) => {
            this.board.setEnableFx(e.target.checked);
        });
        document.querySelectorAll("[data-cam]").forEach((btn) => {
            btn.addEventListener("click", () => this.board.setCameraPreset(btn.dataset.cam));
        });

        // PGN / FEN
        document.getElementById("btn-copy-fen").addEventListener("click", () => {
            const fen = this.engine.getFen();
            document.getElementById("io-text").value = fen;
            navigator.clipboard?.writeText(fen).catch(() => {});
        });
        document.getElementById("btn-copy-pgn").addEventListener("click", () => {
            const pgn = this._formatPgnWithNames();
            document.getElementById("io-text").value = pgn;
            navigator.clipboard?.writeText(pgn).catch(() => {});
        });
        document.getElementById("btn-dl-pgn").addEventListener("click", () => {
            const pgn = this._formatPgnWithNames();
            const blob = new Blob([pgn], { type: "text/plain" });
            const a = document.createElement("a");
            a.href = URL.createObjectURL(blob);
            a.download = "chess-3d-local.pgn";
            a.click();
            URL.revokeObjectURL(a.href);
        });
        document.getElementById("btn-load-io").addEventListener("click", () => {
            const raw = document.getElementById("io-text").value.trim();
            if (!raw) return;
            const ok = raw.includes("/") && raw.split(" ").length >= 4
                ? this.engine.setFen(raw)
                : this.engine.loadPgn(raw);
            if (!ok) {
                this._setStatusText("Invalid FEN or PGN!");
                return;
            }
            this.gameOverReason = null;
            this._hideDrawBanner();
            this._hideGameOverBanner();
            this.history = this.engine.getHistory();
            this.viewPly = this.history.length;
            this.board.clearAnnotations();
            this.board.setSelection(-1, []);
            this.board.syncBoard(this.engine.getBoard());
            const last = this.history[this.history.length - 1];
            this.board.setLastMove(last ? last.from : -1, last ? last.to : -1);
            this.board.setCheckSquare(this.engine.getInCheck() ? this.engine.getKingSq(this.engine.getSide()) : -1);
            this._refreshAllUI();
        });
    }
}

function registerOfflineServiceWorker() {
    if (!("serviceWorker" in navigator)) return;
    const badge = document.getElementById("offline-badge");
    const syncBadge = () => {
        if (!badge) return;
        badge.classList.remove("hidden");
        const offline = !navigator.onLine;
        badge.textContent = offline ? "Offline Mode" : "Offline Ready";
        badge.classList.toggle("is-offline", offline);
    };

    window.addEventListener("online", syncBadge);
    window.addEventListener("offline", syncBadge);

    navigator.serviceWorker
        .register("./sw.js", { scope: "./" })
        .then(() => navigator.serviceWorker.ready)
        .then(syncBadge)
        .catch(() => {});
}

window.addEventListener("DOMContentLoaded", () => {
    const app = new ChessApp();
    app.start();
    registerOfflineServiceWorker();
});
