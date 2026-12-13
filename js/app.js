import { ChessWasm } from "./wasm-bridge.js";
import { ChessBoard2D, buildPieceSvg } from "./board2d.js";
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
        this.sound = new SoundFX();

        this.viewMode = "2d"; // "2d" | "3d"
        this.boards = { "2d": null, "3d": null };
        this.board = null;

        this.boardPrefs = {
            boardTheme: "green",
            pieceTheme: "classic",
            animSpeed: "normal",
            coordMode: "inside",
            showLegalMoves: true,
            highlightLastMove: true,
            enableFx: true,
            cameraLocked: true,
        };

        this.playerNames = ["Player 1", "Player 2"];
        this.autoFlip = false;
        this.flipped = false;

        this.history = [];
        this.viewPly = 0;
        this.gameOverReason = null;
        this.gameEndMeta = null;
        this.pendingPromo = null;
        this.drawOfferPending = false;

        // Timer state (stopwatch count-up or countdown)
        this.timeControl = { mode: "stopwatch", baseMs: 0, incMs: 0 };
        this.clocks = [0, 0];
        this.clockInterval = null;
        this.clockPaused = false;
        this.lastTick = 0;
        this._lastClockText = { top: "", bottom: "" };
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

        this.boards["2d"] = this._createBoardInstance("2d");
        this.board = this.boards["2d"];
        this._syncViewModeUI();
        this.startNewGame();
    }

    _createBoardInstance(mode) {
        const callbacks = {
            canInteract: (color) => this._canHumanMove(color),
            getLegalMoves: (sq) => this.engine.getLegalMovesFor(sq),
            onMoveAttempt: (from, to) => this._handleMoveAttempt(from, to),
        };
        const elId = mode === "3d" ? "board-viewport-3d" : "board-viewport-2d";
        const viewport = document.getElementById(elId);
        const instance = mode === "3d"
            ? new ChessBoard3D(viewport, callbacks)
            : new ChessBoard2D(viewport, callbacks);
        this._applyPrefsToBoard(instance);
        return instance;
    }

    _applyPrefsToBoard(b) {
        if (!b) return;
        b.setBoardTheme(this.boardPrefs.boardTheme);
        b.setPieceTheme(this.boardPrefs.pieceTheme);
        b.setAnimSpeed(this.boardPrefs.animSpeed);
        b.setCoordMode(this.boardPrefs.coordMode);
        b.setShowLegalMoves(this.boardPrefs.showLegalMoves);
        b.setHighlightLastMove(this.boardPrefs.highlightLastMove);
        b.setEnableFx(this.boardPrefs.enableFx);
        b.setCameraLocked(this.boardPrefs.cameraLocked);
    }

    _syncBoardPositionTo(b) {
        if (!b || !this.engine) return;
        b.clearAnnotations();
        b.setSelection(-1, []);
        b.setFlipped(this.flipped);

        const boardBytes = this._currentDisplayedBoardBytes();
        b.syncBoard(boardBytes);

        if (this.viewPly === 0) {
            b.setLastMove(-1, -1);
            b.setCheckSquare(-1);
        } else {
            const rec = this.history[this.viewPly - 1];
            b.setLastMove(rec ? rec.from : -1, rec ? rec.to : -1);
            if (this.viewPly === this.history.length && this.engine.getInCheck()) {
                b.setCheckSquare(this.engine.getKingSq(this.engine.getSide()));
            } else {
                b.setCheckSquare(-1);
            }
        }
        this._syncEndBadgesTo(b);
    }

    _syncEndBadgesTo(b) {
        if (!b || typeof b.setEndBadges !== "function") return;
        if (this.gameEndMeta && this.viewPly === this.history.length) {
            b.setEndBadges(this.gameEndMeta.badges);
        } else {
            b.setEndBadges([]);
        }
    }

    _currentDisplayedBoardBytes() {
        if (this.viewPly === this.history.length) {
            return this.engine.getBoard();
        }
        const targetFen = this.viewPly === 0
            ? "rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
            : this.history[this.viewPly - 1].fen;
        return this._fenToBoardBytes(targetFen);
    }

    setViewMode(mode) {
        const nextMode = mode === "3d" ? "3d" : "2d";
        if (this.viewMode === nextMode && this.boards[nextMode]) return;

        if (this.pendingPromo) this._cancelPromo();

        this.viewMode = nextMode;
        const vp2d = document.getElementById("board-viewport-2d");
        const vp3d = document.getElementById("board-viewport-3d");
        vp2d.classList.toggle("hidden", nextMode !== "2d");
        vp3d.classList.toggle("hidden", nextMode !== "3d");

        if (!this.boards[nextMode]) {
            this.boards[nextMode] = this._createBoardInstance(nextMode);
        } else {
            this._applyPrefsToBoard(this.boards[nextMode]);
        }

        this.board = this.boards[nextMode];
        this._syncViewModeUI();
        this.board.resize();
        this._syncBoardPositionTo(this.board);
    }

    _syncViewModeUI() {
        const is3d = this.viewMode === "3d";
        document.getElementById("btn-mode-2d").classList.toggle("active", !is3d);
        document.getElementById("btn-mode-3d").classList.toggle("active", is3d);
        document.getElementById("set-view-mode").value = this.viewMode;
        document.getElementById("btn-cam-lock").classList.toggle("hidden", !is3d);
        document.getElementById("panel-3d-camera").classList.toggle("is-disabled", !is3d);
        this._syncCameraLockUI();
    }

    setCameraLocked(locked) {
        this.boardPrefs.cameraLocked = Boolean(locked);
        if (this.boards["3d"]) {
            this.boards["3d"].setCameraLocked(this.boardPrefs.cameraLocked);
        }
        this._syncCameraLockUI();
    }

    _syncCameraLockUI() {
        const locked = this.boardPrefs.cameraLocked;
        const btn = document.getElementById("btn-cam-lock");
        const label = document.getElementById("cam-lock-label");
        const chk = document.getElementById("set-cam-lock");
        if (btn) btn.classList.toggle("is-locked", locked);
        if (label) label.textContent = locked ? "Cam: Locked" : "Cam: Free";
        if (chk) chk.checked = locked;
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
        this.gameEndMeta = null;
        this.pendingPromo = null;
        this.drawOfferPending = false;
        this.clockPaused = false;
        this.flipped = false;

        this._hidePromoModal();
        this._hideDrawBanner();
        this._hideGameOverBanner();
        this._resetClocks();

        if (this.board) {
            this.board.cancelPendingPromo?.();
            this.board.clearAnnotations();
            this.board.setSelection(-1, []);
            this.board.setLastMove(-1, -1);
            this.board.setCheckSquare(-1);
            this.board.setEndBadges?.([]);
            this.board.setFlipped(false);
            this.board.syncBoard(this.engine.getBoard());
        }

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
            this.timeControl = { mode: "stopwatch", baseMs: 0, incMs: 0 };
            this.clocks = [0, 0];
        } else {
            const [mins, inc] = tcVal.split("+").map(Number);
            this.timeControl = { mode: "countdown", baseMs: mins * 60 * 1000, incMs: inc * 1000 };
            this.clocks = [this.timeControl.baseMs, this.timeControl.baseMs];
        }

        this._lastClockText = { top: "", bottom: "" };
        this.lastTick = performance.now();
        this.clockInterval = setInterval(() => this._tickClock(), 100);
        pauseBtn.textContent = "Pause Timer";
        this._renderPlayerBars();
    }

    _flushClock(now = performance.now()) {
        if (this.gameOverReason || this.clockPaused || this.history.length === 0) {
            this.lastTick = now;
            return false;
        }
        const dt = now - this.lastTick;
        this.lastTick = now;
        if (dt <= 0) return false;
        const side = this.engine.getSide();

        if (this.timeControl.mode === "stopwatch") {
            this.clocks[side] += dt;
            return false;
        }

        this.clocks[side] = Math.max(0, this.clocks[side] - dt);
        return this.clocks[side] === 0;
    }

    _tickClock() {
        const timedOut = this._flushClock(performance.now());
        if (timedOut) {
            const loserColor = this.engine.getSide();
            const winnerColor = loserColor === 0 ? 1 : 0;
            this.sound.playGameOver();
            const reason = `${this._nameFor(winnerColor)} wins on Time!`;
            this._endGame(reason, this._buildEndMeta("timeout", winnerColor, reason));
        }
        this._renderClocks();
    }

    _handleMoveAttempt(fromSq, toSq) {
        const legal = this.engine.getLegalMovesFor(fromSq);
        const matching = legal.filter((m) => m.to === toSq);
        if (matching.length === 0) return;

        if (matching.some((m) => m.kind >= 5)) {
            const color = this.engine.getSide();
            this.pendingPromo = { from: fromSq, to: toSq, color };
            this._showPromoModal(color, toSq);
            return;
        }

        this._executeMove(fromSq, toSq, 0);
    }

    _executeMove(fromSq, toSq, promo) {
        const prevSide = this.engine.getSide();
        const now = performance.now();
        this._flushClock(now);

        const res = this.engine.makeMove(fromSq, toSq, promo);
        if (!res) return;

        this._hideDrawBanner();

        if (this.timeControl.mode === "countdown" && this.history.length > 0) {
            this.clocks[prevSide] += this.timeControl.incMs;
        }
        this.lastTick = performance.now();

        this.history = this.engine.getHistory();
        this.viewPly = this.history.length;

        this.board.syncBoard(this.engine.getBoard(), res);
        this.board.setLastMove(res.from, res.to);
        if (res.kind >= 5) {
            this.board.playPromotionEffect?.(res.to);
        }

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
                const reason = `${this._nameFor(0)} ${STATUS_MESSAGES[1]}`;
                this._endGame(reason, this._buildEndMeta("checkmate", 0, reason));
            } else if (status === 2) {
                const reason = `${this._nameFor(1)} ${STATUS_MESSAGES[2]}`;
                this._endGame(reason, this._buildEndMeta("checkmate", 1, reason));
            } else {
                const reason = STATUS_MESSAGES[status] || "Draw";
                const kind = status === 3 ? "stalemate" : "draw";
                this._endGame(reason, this._buildEndMeta(kind, -1, reason));
            }
        } else if (this.autoFlip) {
            this.flipped = nextSide === 1;
            this.board.setFlipped(this.flipped);
        }

        this._refreshAllUI();
    }

    undo() {
        if (this.pendingPromo) this._cancelPromo();
        if (this.history.length === 0) return;
        if (this.viewPly !== this.history.length) {
            this.jumpToPly(this.history.length);
        }

        this.engine.undoMove();
        this.gameOverReason = null;
        this.gameEndMeta = null;
        this.lastTick = performance.now();
        this._hideDrawBanner();
        this._hideGameOverBanner();
        this.history = this.engine.getHistory();
        this.viewPly = this.history.length;

        this.board.clearAnnotations();
        this.board.setSelection(-1, []);
        this.board.setEndBadges?.([]);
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
        if (this.pendingPromo) this._cancelPromo();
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
        this._syncEndBadgesTo(this.board);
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

    _buildEndMeta(kind, winnerColor, subtitle) {
        const wKing = this.engine.getKingSq(0);
        const bKing = this.engine.getKingSq(1);

        if (winnerColor === 0 || winnerColor === 1) {
            const loserColor = winnerColor === 0 ? 1 : 0;
            const winKing = winnerColor === 0 ? wKing : bKing;
            const loseKing = loserColor === 0 ? wKing : bKing;
            const titleMap = {
                checkmate: "Checkmate!",
                resign: "Resignation",
                timeout: "Time Out!",
            };
            const loseLabelMap = {
                checkmate: "Checkmate",
                resign: "Resigned",
                timeout: "Timeout",
            };
            return {
                kind,
                title: titleMap[kind] || "Game Over",
                subtitle,
                score: winnerColor === 0 ? "1 - 0" : "0 - 1",
                badges: [
                    { sq: winKing, type: "winner", label: "Winner" },
                    { sq: loseKing, type: kind, label: loseLabelMap[kind] || "Defeat" },
                ],
            };
        }

        const isStalemate = kind === "stalemate";
        return {
            kind: "draw",
            title: isStalemate ? "Stalemate" : "Draw",
            subtitle,
            score: "1/2 - 1/2",
            badges: [
                { sq: wKing, type: "draw", label: isStalemate ? "Stalemate" : "Draw" },
                { sq: bKing, type: "draw", label: "" },
            ],
        };
    }

    _endEmblemSvg(kind) {
        if (kind === "draw" || kind === "stalemate") {
            return '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><text x="12" y="16.5" text-anchor="middle" font-size="13" font-weight="800" font-family="system-ui,sans-serif">1/2</text></svg>';
        }
        if (kind === "timeout") {
            return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="13" r="7"/><path d="M12 10v3.5l2.2 1.5M9 3h6"/></svg>';
        }
        if (kind === "resign") {
            return '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 3h2v18H6V3zm3 1h10l-2.4 4.5L19 13H9V4z"/></svg>';
        }
        return '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 18h18v2H3v-2zm0-2l2-9 4.5 4L12 5l2.5 6L19 7l2 9H3z"/></svg>';
    }

    _endGame(reason, meta = null) {
        this.gameOverReason = reason;
        this.gameEndMeta = meta || this._buildEndMeta("draw", -1, reason);
        this._hideDrawBanner();
        this._setStatusText(reason);

        this._syncEndBadgesTo(this.board);

        const overlay = document.getElementById("gameover-banner");
        const card = document.getElementById("gameover-card");
        const iconEl = document.getElementById("gameover-icon");
        const titleEl = document.getElementById("gameover-title");
        const textEl = document.getElementById("gameover-text");
        const scoreEl = document.getElementById("gameover-score");

        if (card) {
            card.className = `gameover-card is-${this.gameEndMeta.kind}`;
        }
        if (iconEl) iconEl.innerHTML = this._endEmblemSvg(this.gameEndMeta.kind);
        if (titleEl) titleEl.textContent = this.gameEndMeta.title;
        if (textEl) textEl.textContent = this.gameEndMeta.subtitle || reason;
        if (scoreEl) scoreEl.textContent = this.gameEndMeta.score;
        overlay?.classList.remove("hidden");
        this._renderPlayerBars();
    }

    _hideGameOverBanner() {
        document.getElementById("gameover-banner")?.classList.add("hidden");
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

    _showPromoModal(color, toSq) {
        const modal = document.getElementById("promo-modal");
        const backdrop = document.getElementById("promo-backdrop");
        const wrap = modal?.parentElement;
        if (!modal || !wrap) return;

        // Render real Neo / active-theme pieces into the 4 promotion buttons
        const base = color === 0 ? 0 : 6;
        const themeKey = this.viewMode === "2d" ? this.boardPrefs.pieceTheme : "classic";
        const codeByPromo = { 4: base + 5, 1: base + 2, 3: base + 4, 2: base + 3 };
        modal.querySelectorAll("[data-promo]").forEach((btn) => {
            const code = codeByPromo[Number(btn.dataset.promo)];
            btn.innerHTML = buildPieceSvg(code, themeKey);
        });

        const wrapRect = wrap.getBoundingClientRect();
        const sqRect = this.board?.getSquareRect?.(toSq);
        const sqW = Math.max(46, Math.min(92, Math.round(sqRect ? sqRect.width : wrapRect.width / 8)));
        const colH = sqW * 4 + 28;
        const unfoldUp = sqRect ? sqRect.row >= 4 : color === 1;

        let left = sqRect ? sqRect.left : (wrapRect.width - sqW) * 0.5;
        let top = sqRect
            ? (unfoldUp ? sqRect.top + sqRect.height - colH : sqRect.top)
            : (wrapRect.height - colH) * 0.5;

        left = Math.max(4, Math.min(wrapRect.width - sqW - 4, left));
        top = Math.max(4, Math.min(wrapRect.height - colH - 4, top));

        modal.style.setProperty("--promo-sq", `${sqW}px`);
        modal.style.left = `${Math.round(left)}px`;
        modal.style.top = `${Math.round(top)}px`;
        modal.classList.toggle("is-up", unfoldUp);

        backdrop?.classList.remove("hidden");
        modal.classList.remove("hidden");
    }

    _hidePromoModal() {
        document.getElementById("promo-modal")?.classList.add("hidden");
        document.getElementById("promo-backdrop")?.classList.add("hidden");
    }

    _cancelPromo() {
        if (!this.pendingPromo) {
            this._hidePromoModal();
            return;
        }
        this.pendingPromo = null;
        this._hidePromoModal();
        this.board?.cancelPendingPromo?.();
        if (this.board && this.engine) {
            this.board.syncBoard(this.engine.getBoard());
        }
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
        const avatarEl = document.getElementById(`player-${slot}-avatar`);
        const nameEl = document.getElementById(`player-${slot}-name`);
        const capEl = document.getElementById(`player-${slot}-captured`);
        const advEl = document.getElementById(`player-${slot}-adv`);

        const colorLabel = color === 0 ? "White" : "Black";
        nameEl.textContent = `${this._nameFor(color)} (${colorLabel})`;

        if (avatarEl) {
            avatarEl.classList.toggle("is-white", color === 0);
            avatarEl.classList.toggle("is-black", color === 1);
            avatarEl.textContent = color === 0 ? "\u2659" : "\u265F";
        }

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
        const isStopwatch = this.timeControl.mode === "stopwatch";

        for (const [slot, c] of [["top", topColor], ["bottom", botColor]]) {
            const el = document.getElementById(`player-${slot}-clock`);
            if (!el) continue;
            el.classList.remove("hidden");
            el.classList.toggle("is-stopwatch", isStopwatch);
            const nextText = this._fmtClock(this.clocks[c], isStopwatch);
            if (this._lastClockText[slot] !== nextText) {
                el.textContent = nextText;
                this._lastClockText[slot] = nextText;
            }
            const isActive = !this.gameOverReason && !this.clockPaused && side === c;
            const isLow = !isStopwatch && this.clocks[c] > 0 && this.clocks[c] <= 20000;
            el.classList.toggle("active", isActive);
            el.classList.toggle("is-low", isLow);
        }
    }

    _fmtClock(ms, countUp) {
        const totalSec = countUp ? Math.floor(ms / 1000) : Math.ceil(ms / 1000);
        const h = Math.floor(totalSec / 3600);
        const m = Math.floor((totalSec % 3600) / 60);
        const s = totalSec % 60;
        if (h > 0) {
            return `${h}:${m.toString().padStart(2, "0")}:${s.toString().padStart(2, "0")}`;
        }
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

    _activateTab(tabName) {
        document.querySelectorAll(".tab-btn").forEach((b) => {
            b.classList.toggle("active", b.dataset.tab === tabName);
        });
        document.querySelectorAll(".tab-pane").forEach((p) => {
            p.classList.toggle("active", p.id === `tab-${tabName}`);
        });
    }

    _flipBoard() {
        if (this.pendingPromo) this._cancelPromo();
        this.flipped = !this.flipped;
        if (this.board) this.board.setFlipped(this.flipped);
        this._renderPlayerBars();
    }

    _bindDom() {
        // Tabs
        document.querySelectorAll(".tab-btn").forEach((btn) => {
            btn.addEventListener("click", () => this._activateTab(btn.dataset.tab));
        });

        // View Mode Toggle (2D / 3D)
        document.getElementById("btn-mode-2d").addEventListener("click", () => this.setViewMode("2d"));
        document.getElementById("btn-mode-3d").addEventListener("click", () => this.setViewMode("3d"));
        document.getElementById("set-view-mode").addEventListener("change", (e) => {
            this.setViewMode(e.target.value);
        });

        // Camera Rotation Lock
        document.getElementById("btn-cam-lock").addEventListener("click", () => {
            this.setCameraLocked(!this.boardPrefs.cameraLocked);
        });
        document.getElementById("set-cam-lock").addEventListener("change", (e) => {
            this.setCameraLocked(e.target.checked);
        });

        // Stage Quick Toolbar Flip & Settings Gear
        document.getElementById("btn-flip-top").addEventListener("click", () => this._flipBoard());
        document.getElementById("btn-open-settings").addEventListener("click", () => {
            this._activateTab("settings");
            if (window.innerWidth <= 960) {
                document.getElementById("sidebar")?.scrollIntoView({ behavior: "smooth", block: "start" });
            }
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
            this._cancelPromo();
        });
        document.getElementById("promo-backdrop")?.addEventListener("click", () => {
            this._cancelPromo();
        });

        // Draw offer banner
        document.getElementById("btn-draw").addEventListener("click", () => this._showDrawBanner());
        document.getElementById("btn-draw-accept").addEventListener("click", () => {
            if (this.gameOverReason) return;
            this.sound.playGameOver();
            const reason = "Draw by Mutual Agreement";
            this._endGame(reason, this._buildEndMeta("draw", -1, reason));
        });
        document.getElementById("btn-draw-decline").addEventListener("click", () => this._hideDrawBanner());

        // Action buttons
        document.getElementById("btn-new-game").addEventListener("click", () => {
            this.autoFlip = document.getElementById("opt-autoflip").checked;
            this.startNewGame();
        });
        document.getElementById("btn-gameover-new").addEventListener("click", () => this.startNewGame());
        document.getElementById("btn-gameover-close")?.addEventListener("click", () => this._hideGameOverBanner());
        document.getElementById("btn-gameover-review")?.addEventListener("click", () => this._hideGameOverBanner());
        document.getElementById("btn-undo").addEventListener("click", () => this.undo());
        document.getElementById("btn-flip").addEventListener("click", () => this._flipBoard());
        document.getElementById("btn-resign").addEventListener("click", () => {
            if (this.gameOverReason) return;
            if (this.pendingPromo) this._cancelPromo();
            const loserColor = this.engine.getSide();
            const winnerColor = loserColor === 0 ? 1 : 0;
            this.sound.playVictory();
            this.board.playVictoryEffect(this.engine.getKingSq(loserColor));
            const reason = `${this._nameFor(winnerColor)} wins by Resignation`;
            this._endGame(reason, this._buildEndMeta("resign", winnerColor, reason));
        });

        const pauseBtn = document.getElementById("btn-pause");
        pauseBtn.addEventListener("click", () => {
            if (this.gameOverReason) return;
            const now = performance.now();
            if (!this.clockPaused) {
                this._flushClock(now);
            }
            this.clockPaused = !this.clockPaused;
            this.lastTick = now;
            pauseBtn.textContent = this.clockPaused ? "Resume Timer" : "Pause Timer";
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
            if (e.key === "Escape" && this.pendingPromo) {
                this._cancelPromo();
                return;
            }
            if (e.target.tagName === "TEXTAREA" || e.target.tagName === "INPUT") return;
            if (e.key === "x" || e.key === "X") {
                this._flipBoard();
            } else if (e.key === "ArrowLeft") {
                this.jumpToPly(this.viewPly - 1);
            } else if (e.key === "ArrowRight") {
                this.jumpToPly(this.viewPly + 1);
            }
        });

        // Appearance settings (apply to active and inactive board pref cache)
        const bgCanvas = document.getElementById("ambient-bg");
        this.ambientBg = bgCanvas ? new AmbientBackground(bgCanvas) : null;
        const bgSelect = document.getElementById("set-bg-theme");
        if (bgSelect) {
            this.ambientBg?.setTheme(bgSelect.value);
            bgSelect.addEventListener("change", (e) => {
                this.ambientBg?.setTheme(e.target.value);
            });
        }

        document.getElementById("set-board-theme").addEventListener("change", (e) => {
            this.boardPrefs.boardTheme = e.target.value;
            Object.values(this.boards).forEach((b) => b?.setBoardTheme(e.target.value));
        });
        document.getElementById("set-piece-theme").addEventListener("change", (e) => {
            this.boardPrefs.pieceTheme = e.target.value;
            Object.values(this.boards).forEach((b) => b?.setPieceTheme(e.target.value));
        });
        document.getElementById("set-anim-speed").addEventListener("change", (e) => {
            this.boardPrefs.animSpeed = e.target.value;
            Object.values(this.boards).forEach((b) => b?.setAnimSpeed(e.target.value));
        });
        document.getElementById("set-coords").addEventListener("change", (e) => {
            this.boardPrefs.coordMode = e.target.value;
            Object.values(this.boards).forEach((b) => b?.setCoordMode(e.target.value));
        });
        document.getElementById("set-legal").addEventListener("change", (e) => {
            this.boardPrefs.showLegalMoves = e.target.checked;
            Object.values(this.boards).forEach((b) => b?.setShowLegalMoves(e.target.checked));
        });
        document.getElementById("set-lastmove").addEventListener("change", (e) => {
            this.boardPrefs.highlightLastMove = e.target.checked;
            Object.values(this.boards).forEach((b) => b?.setHighlightLastMove(e.target.checked));
        });
        document.getElementById("set-fx").addEventListener("change", (e) => {
            this.boardPrefs.enableFx = e.target.checked;
            Object.values(this.boards).forEach((b) => b?.setEnableFx(e.target.checked));
        });
        document.querySelectorAll("[data-cam]").forEach((btn) => {
            btn.addEventListener("click", () => this.board?.setCameraPreset(btn.dataset.cam));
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
            a.download = "chess-local.pgn";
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
            if (this.pendingPromo) this._cancelPromo();
            this.gameOverReason = null;
            this.gameEndMeta = null;
            this.lastTick = performance.now();
            this._hideDrawBanner();
            this._hideGameOverBanner();
            this.history = this.engine.getHistory();
            this.viewPly = this.history.length;
            this.board.clearAnnotations();
            this.board.setSelection(-1, []);
            this.board.setEndBadges?.([]);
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


class AmbientBackground {
    constructor(canvas) {
        this.canvas = canvas;
        this.ctx = canvas.getContext("2d");
        this.theme = "garden";
        this.particles = [];
        this.rafId = null;
        this._resize = () => this.resize();
        window.addEventListener("resize", this._resize);
        this.resize();
    }

    resize() {
        const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
        this.w = window.innerWidth;
        this.h = window.innerHeight;
        this.canvas.width = Math.floor(this.w * dpr);
        this.canvas.height = Math.floor(this.h * dpr);
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    setTheme(theme) {
        this.theme = theme || "solid";
        this.particles = [];
        if (this.theme === "solid") {
            if (this.rafId) {
                cancelAnimationFrame(this.rafId);
                this.rafId = null;
            }
            this.ctx.clearRect(0, 0, this.w, this.h);
            return;
        }
        const count = this.theme === "stars" ? 45 : 22;
        for (let i = 0; i < count; i++) {
            this.particles.push({
                x: Math.random() * this.w,
                y: Math.random() * this.h,
                r: this.theme === "aurora" ? 90 + Math.random() * 140 : 1.5 + Math.random() * 2.5,
                vx: (Math.random() - 0.5) * (this.theme === "aurora" ? 0.25 : 0.35),
                vy: this.theme === "garden" ? -0.15 - Math.random() * 0.25 : (Math.random() - 0.5) * 0.2,
                phase: Math.random() * Math.PI * 2,
                speed: 0.015 + Math.random() * 0.02
            });
        }
        if (!this.rafId) this._loop();
    }

    _loop() {
        this.rafId = requestAnimationFrame(() => this._loop());
        if (document.hidden) return;
        const ctx = this.ctx;
        ctx.clearRect(0, 0, this.w, this.h);
        for (const p of this.particles) {
            p.x += p.vx;
            p.y += p.vy;
            p.phase += p.speed;
            if (p.x < -p.r) p.x = this.w + p.r;
            if (p.x > this.w + p.r) p.x = -p.r;
            if (p.y < -p.r) p.y = this.h + p.r;
            if (p.y > this.h + p.r) p.y = -p.r;

            const pulse = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(p.phase));
            if (this.theme === "garden") {
                ctx.fillStyle = `rgba(148, 210, 92, ${0.22 * pulse})`;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
                ctx.fill();
            } else if (this.theme === "aurora") {
                const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r);
                g.addColorStop(0, `rgba(102, 187, 106, ${0.06 * pulse})`);
                g.addColorStop(1, "rgba(102, 187, 106, 0)");
                ctx.fillStyle = g;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
                ctx.fill();
            } else if (this.theme === "stars") {
                ctx.fillStyle = `rgba(235, 242, 255, ${0.32 * pulse})`;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.r * 0.7, 0, Math.PI * 2);
                ctx.fill();
            }
        }
    }
}
