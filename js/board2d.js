import { BOARD_THEMES } from "./board3d.js";

const ANIM_DURATIONS = {
    slow: 360,
    normal: 190,
    fast: 95,
    instant: 0,
};

const PIECE_2D_THEMES = {
    classic: {
        wFill: "#ffffff",
        wStroke: "#312e2b",
        bFill: "#524f4d",
        bStroke: "#262421",
        bDetail: "#c9c6c3",
    },
    boxwood: {
        wFill: "#f7e5c2",
        wStroke: "#3b2716",
        bFill: "#3a2518",
        bStroke: "#1a0f09",
        bDetail: "#d9bc94",
    },
    marble: {
        wFill: "#f8fafc",
        wStroke: "#334155",
        bFill: "#3b495e",
        bStroke: "#0f172a",
        bDetail: "#cbd5e1",
    },
    obsidian: {
        wFill: "#e2e8f0",
        wStroke: "#1e293b",
        bFill: "#202226",
        bStroke: "#090a0c",
        bDetail: "#94a3b8",
    },
};

function hexIntToCss(hexInt) {
    return "#" + hexInt.toString(16).padStart(6, "0");
}

const NEO_PIECE_CODES = [
    "",
    "wp", "wn", "wb", "wr", "wq", "wk",
    "bp", "bn", "bb", "br", "bq", "bk",
];

export function buildPieceSvg(code, themeKey) {
    if (!themeKey || themeKey === "classic") {
        const key = NEO_PIECE_CODES[code];
        if (key) {
            return `<img src="./assets/pieces/neo/${key}.png" class="piece-2d-svg" alt="" draggable="false" />`;
        }
    }
    const isWhite = code <= 6;
    const type = isWhite ? code : code - 6; // 1:P, 2:N, 3:B, 4:R, 5:Q, 6:K
    const pal = PIECE_2D_THEMES[themeKey] || PIECE_2D_THEMES.classic;
    const fill = isWhite ? pal.wFill : pal.bFill;
    const stroke = isWhite ? pal.wStroke : pal.bStroke;
    const detail = isWhite ? pal.wStroke : pal.bDetail;

    let body = "";
    switch (type) {
        case 1: // Pawn (Neo)
            body = `
                <path d="M22.5 9.5a4.2 4.2 0 1 0 0 8.4 4.2 4.2 0 0 0 0-8.4z" fill="${fill}" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round"/>
                <path d="M17.2 19.2c0-1.1 2.4-1.8 5.3-1.8s5.3.7 5.3 1.8c0 .9-1.2 1.5-2.2 1.8.8 3.2 2.9 6.8 5.9 9.2 1.3 1 2 2.4 2 4v2.3H11.5v-2.3c0-1.6.7-3 2-4 3-2.4 5.1-6 5.9-9.2-1-.3-2.2-.9-2.2-1.8z" fill="${fill}" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round"/>
                <path d="M13 36.5h19" stroke="${detail}" stroke-width="1.4" stroke-linecap="round"/>
            `;
            break;
        case 2: // Knight (Neo)
            body = `
                <path d="M12 36.5v-2.6c0-1.5.9-2.8 2.2-3.5 2.4-1.3 4.8-3.5 5.6-6.2-1.8.5-3.9.4-5.4-.5-1.3-.8-2.4-.2-3.4.3-.9.5-2.1-.1-2.1-1.2 0-2 1.8-4.7 3.7-6.8 1.5-1.7 3.1-3.4 4.1-5.2.3-1.3.4-2.6.2-3.7 1.3.1 2.5.8 3.3 1.8 1-.3 2.1-.3 3.1 0 1.3-1.1 2.7-1.6 3.9-1.4-.2 1.3-.7 2.5-1.5 3.4 4.8 2.3 7.9 7.8 7.9 14.9 0 3.7-.7 6.8-1.6 9.3H12z" fill="${fill}" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round"/>
                <circle cx="16.2" cy="15.2" r="1.1" fill="${detail}"/>
                <path d="M13.5 34h18" stroke="${detail}" stroke-width="1.3" stroke-linecap="round"/>
            `;
            break;
        case 3: // Bishop (Neo)
            body = `
                <g fill="${fill}" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                    <circle cx="22.5" cy="7.8" r="2.3"/>
                    <path d="M16.5 28.5c-2.8-2.6-3.7-7.1-1.8-11.2 1.7-3.6 5.2-6.1 7.8-7.3 2.6 1.2 6.1 3.7 7.8 7.3 1.9 4.1 1 8.6-1.8 11.2H16.5z"/>
                    <path d="M14 31.5h17l1.5 2.6c.4.7-.1 1.6-.9 1.6-.8 0-4.2-.8-9.1-.8s-8.3.8-9.1.8c-.8 0-1.3-.9-.9-1.6l1.5-2.6z"/>
                    <path d="M16.5 28.5h12v3h-12z"/>
                </g>
                <path d="M19.5 18.5l6 6M25.5 18.5l-6 6" stroke="${detail}" stroke-width="1.5" stroke-linecap="round"/>
            `;
            break;
        case 4: // Rook (Neo)
            body = `
                <g fill="${fill}" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M12 10h4.2v3h3.6v-3h5.4v3h3.6v-3H33v6.2l-2.8 2.6H14.8L12 16.2V10z"/>
                    <path d="M14.8 18.8h15.4v11.4H14.8z"/>
                    <path d="M14.8 30.2l-2.8 3.2v3.1h21v-3.1l-2.8-3.2H14.8z"/>
                </g>
                <path d="M15 18.8h15M15 30.2h15" stroke="${detail}" stroke-width="1.3" stroke-linecap="round"/>
            `;
            break;
        case 5: // Queen (Neo)
            body = `
                <g fill="${fill}" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                    <circle cx="8" cy="13.5" r="2"/>
                    <circle cx="14.5" cy="10" r="2"/>
                    <circle cx="22.5" cy="8.5" r="2"/>
                    <circle cx="30.5" cy="10" r="2"/>
                    <circle cx="37" cy="13.5" r="2"/>
                    <path d="M11.5 28.5L9 15.5l6.5 7.5 2-11 5 11.5 5-11.5 2 11 6.5-7.5-2.5 13h-22z"/>
                    <path d="M11.5 28.5h22l1.2 4.2c.2.8-.2 1.6-1 1.9-3.2 1.1-7.2 1.6-11.2 1.6s-8-.5-11.2-1.6c-.8-.3-1.2-1.1-1-1.9l1.2-4.2z"/>
                </g>
                <path d="M13 32c5.5-1 13.5-1 19 0" stroke="${detail}" stroke-width="1.3" stroke-linecap="round" fill="none"/>
            `;
            break;
        case 6: // King (Neo)
            body = `
                <g fill="${fill}" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M22.5 11.5V6M19.8 8.5h5.4"/>
                    <path d="M22.5 14.5c-2.2 0-3.8 1.5-3.8 3.6 0 2 1.6 4.4 3.8 6.4 2.2-2 3.8-4.4 3.8-6.4 0-2.1-1.6-3.6-3.8-3.6z"/>
                    <path d="M12.5 32.5v-3.2c0-4.8-3.5-6.8-2.8-10.5.7-3.4 4.8-5.1 8.5-3.2 1.9 1 3.4 2.7 4.3 5 .9-2.3 2.4-4 4.3-5 3.7-1.9 7.8-.2 8.5 3.2.7 3.7-2.8 5.7-2.8 10.5v3.2c-5.5 2.2-14.5 2.2-20 0z"/>
                    <path d="M12.5 32.5c5.5 2.2 14.5 2.2 20 0v3.5c-5.5 2.2-14.5 2.2-20 0v-3.5z"/>
                </g>
                <path d="M13.5 32.5c5.2-1.8 12.8-1.8 18 0" stroke="${detail}" stroke-width="1.3" stroke-linecap="round" fill="none"/>
            `;
            break;
        default:
            break;
    }
    return `<svg viewBox="0 0 45 45" class="piece-2d-svg" aria-hidden="true">${body}</svg>`;
}

export class ChessBoard2D {
    constructor(container, callbacks) {
        this.container = container;
        this.callbacks = callbacks;

        this.boardThemeKey = "green";
        this.pieceThemeKey = "classic";
        this.coordMode = "inside";
        this.showLegalMoves = true;
        this.highlightLastMove = true;
        this.enableFx = true;
        this.animSpeed = "normal";
        this.flipped = false;

        this.boardState = new Uint8Array(64);
        this.selectedSq = -1;
        this.legalMoves = [];
        this.lastMove = null;
        this.checkSq = -1;
        this.userHighlights = new Set();
        this.userArrows = [];

        this.dragState = null;
        this.rightStartSq = -1;
        this.skipNextSlide = false;
        this.endBadges = [];

        this.squareEls = new Array(64);
        this._buildDom();
        this._applyTheme();
        this._bindEvents();
    }

    _buildDom() {
        this.container.innerHTML = "";

        this.rootEl = document.createElement("div");
        this.rootEl.className = "b2d-root";

        this.gridEl = document.createElement("div");
        this.gridEl.className = "b2d-grid";
        this.rootEl.appendChild(this.gridEl);

        for (let i = 0; i < 64; i++) {
            const sqEl = document.createElement("div");
            sqEl.className = "b2d-sq";

            const checkEl = document.createElement("div");
            checkEl.className = "b2d-check";
            sqEl.appendChild(checkEl);

            const markEl = document.createElement("div");
            markEl.className = "b2d-mark";
            sqEl.appendChild(markEl);

            const hoverEl = document.createElement("div");
            hoverEl.className = "b2d-hover-ring";
            sqEl.appendChild(hoverEl);

            const coordRank = document.createElement("span");
            coordRank.className = "b2d-coord-rank";
            sqEl.appendChild(coordRank);

            const coordFile = document.createElement("span");
            coordFile.className = "b2d-coord-file";
            sqEl.appendChild(coordFile);

            const legalEl = document.createElement("div");
            legalEl.className = "b2d-legal";
            sqEl.appendChild(legalEl);

            const pieceEl = document.createElement("div");
            pieceEl.className = "b2d-piece";
            sqEl.appendChild(pieceEl);

            this.gridEl.appendChild(sqEl);
            this.squareEls[i] = {
                el: sqEl,
                coordRank,
                coordFile,
                legalEl,
                pieceEl,
                sq: 0,
            };
        }

        // SVG overlay for right-drag arrows
        const svgNS = "http://www.w3.org/2000/svg";
        this.arrowSvg = document.createElementNS(svgNS, "svg");
        this.arrowSvg.setAttribute("viewBox", "0 0 800 800");
        this.arrowSvg.setAttribute("class", "b2d-arrows");
        this.rootEl.appendChild(this.arrowSvg);

        // Effects overlay for capture burst / victory pulse
        this.fxLayer = document.createElement("div");
        this.fxLayer.className = "b2d-fx-layer";
        this.rootEl.appendChild(this.fxLayer);

        // Outside coordinate strips
        this.outsideLeft = document.createElement("div");
        this.outsideLeft.className = "b2d-out-ranks";
        this.outsideBottom = document.createElement("div");
        this.outsideBottom.className = "b2d-out-files";
        this.rootEl.appendChild(this.outsideLeft);
        this.rootEl.appendChild(this.outsideBottom);

        this.container.appendChild(this.rootEl);
        this._relayoutSquares();
    }

    _sqToGridRC(sq) {
        const file = sq % 8;
        const rank = Math.floor(sq / 8);
        const col = this.flipped ? 7 - file : file;
        const row = this.flipped ? rank : 7 - rank;
        return { row, col };
    }

    _relayoutSquares() {
        const ranks = this.flipped ? ["1", "2", "3", "4", "5", "6", "7", "8"] : ["8", "7", "6", "5", "4", "3", "2", "1"];
        const files = this.flipped ? ["h", "g", "f", "e", "d", "c", "b", "a"] : ["a", "b", "c", "d", "e", "f", "g", "h"];

        this.rootEl.classList.toggle("coords-outside", this.coordMode === "outside");

        for (let row = 0; row < 8; row++) {
            for (let col = 0; col < 8; col++) {
                const idx = row * 8 + col;
                const file = this.flipped ? 7 - col : col;
                const rank = this.flipped ? row : 7 - row;
                const sq = rank * 8 + file;
                const isLight = (file + rank) % 2 === 1;

                const slot = this.squareEls[idx];
                slot.sq = sq;
                slot.el.dataset.sq = String(sq);
                slot.el.classList.toggle("is-light", isLight);
                slot.el.classList.toggle("is-dark", !isLight);

                if (this.coordMode === "inside") {
                    slot.coordRank.textContent = col === 0 ? ranks[row] : "";
                    slot.coordFile.textContent = row === 7 ? files[col] : "";
                } else {
                    slot.coordRank.textContent = "";
                    slot.coordFile.textContent = "";
                }
            }
        }

        if (this.coordMode === "outside") {
            this.outsideLeft.innerHTML = ranks.map((r) => `<span>${r}</span>`).join("");
            this.outsideBottom.innerHTML = files.map((f) => `<span>${f}</span>`).join("");
        } else {
            this.outsideLeft.innerHTML = "";
            this.outsideBottom.innerHTML = "";
        }

        this._refreshAllStates();
    }

    _slotForSq(sq) {
        if (sq < 0 || sq > 63) return null;
        const { row, col } = this._sqToGridRC(sq);
        return this.squareEls[row * 8 + col];
    }

    _clientPointToSq(clientX, clientY) {
        const rect = this.gridEl.getBoundingClientRect();
        if (
            clientX < rect.left ||
            clientX > rect.right ||
            clientY < rect.top ||
            clientY > rect.bottom
        ) {
            return -1;
        }
        const col = Math.min(7, Math.max(0, Math.floor(((clientX - rect.left) / rect.width) * 8)));
        const row = Math.min(7, Math.max(0, Math.floor(((clientY - rect.top) / rect.height) * 8)));
        const file = this.flipped ? 7 - col : col;
        const rank = this.flipped ? row : 7 - row;
        return rank * 8 + file;
    }

    _applyTheme() {
        const t = BOARD_THEMES[this.boardThemeKey] || BOARD_THEMES.green;
        this.rootEl.style.setProperty("--b2d-light", hexIntToCss(t.light));
        this.rootEl.style.setProperty("--b2d-dark", hexIntToCss(t.dark));
        this.rootEl.style.setProperty("--b2d-frame", hexIntToCss(t.frame));
        this.rootEl.style.setProperty("--b2d-last", hexIntToCss(t.lastMove));
        this.rootEl.style.setProperty("--b2d-selected", hexIntToCss(t.selected));
        this.rootEl.style.setProperty("--b2d-coord-light", t.coordLight);
        this.rootEl.style.setProperty("--b2d-coord-dark", t.coordDark);
    }

    setBoardTheme(key) {
        if (!BOARD_THEMES[key]) return;
        this.boardThemeKey = key;
        this._applyTheme();
    }

    setPieceTheme(key) {
        if (!PIECE_2D_THEMES[key]) return;
        this.pieceThemeKey = key;
        this._renderPieces();
    }

    setAnimSpeed(speed) {
        this.animSpeed = speed;
    }

    setCoordMode(mode) {
        this.coordMode = mode;
        this._relayoutSquares();
    }

    setShowLegalMoves(v) {
        this.showLegalMoves = v;
        this._refreshLegalIndicators();
    }

    setHighlightLastMove(v) {
        this.highlightLastMove = v;
        this._refreshLastMove();
    }

    setEnableFx(v) {
        this.enableFx = v;
    }

    setCameraLocked() {
        // 2D board is flat and never rotates freely
    }

    setCameraPreset() {
        // Not applicable in 2D mode
    }

    setFlipped(flipped) {
        if (this.flipped === flipped) return;
        this.flipped = flipped;
        this._relayoutSquares();
        this._renderPieces();
        this._rebuildArrows();
    }

    syncBoard(boardBytes, animMove = null) {
        const prevBoard = this.boardState;
        this.boardState = new Uint8Array(boardBytes);

        const skipSlide = this.skipNextSlide;
        this.skipNextSlide = false;

        this._renderPieces();

        const dur = skipSlide ? 0 : (ANIM_DURATIONS[this.animSpeed] ?? 190);
        if (animMove && dur > 0 && prevBoard.some((v) => v > 0)) {
            this._animateMovePiece(animMove.from, animMove.to, dur);
            if (animMove.capture && this.enableFx) {
                this._spawn2DCaptureRing(animMove.to);
            }
        }
        this._refreshLegalIndicators();
    }

    _renderPieces() {
        for (let i = 0; i < 64; i++) {
            const slot = this.squareEls[i];
            const code = this.boardState[slot.sq];
            if (code > 0) {
                slot.pieceEl.innerHTML = buildPieceSvg(code, this.pieceThemeKey);
                slot.pieceEl.dataset.code = String(code);
            } else {
                slot.pieceEl.innerHTML = "";
                delete slot.pieceEl.dataset.code;
            }
            slot.pieceEl.style.opacity = "";
            slot.pieceEl.style.transform = "";
        }
    }

    _animateMovePiece(fromSq, toSq, dur) {
        const toSlot = this._slotForSq(toSq);
        if (!toSlot || !toSlot.pieceEl.firstChild) return;
        const fromRC = this._sqToGridRC(fromSq);
        const toRC = this._sqToGridRC(toSq);
        const dxPct = (fromRC.col - toRC.col) * 100;
        const dyPct = (fromRC.row - toRC.row) * 100;

        if (typeof toSlot.pieceEl.animate === "function") {
            toSlot.pieceEl.animate(
                [
                    { transform: `translate(${dxPct}%, ${dyPct}%)` },
                    { transform: "translate(0%, 0%)" },
                ],
                { duration: dur, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }
            );
        }
    }

    _spawn2DCaptureRing(sq) {
        const { row, col } = this._sqToGridRC(sq);
        const ring = document.createElement("div");
        ring.className = "b2d-fx-ring";
        ring.style.left = `${(col + 0.5) * 12.5}%`;
        ring.style.top = `${(row + 0.5) * 12.5}%`;
        this.fxLayer.appendChild(ring);
        setTimeout(() => ring.remove(), 420);
    }

    playVictoryEffect(kingSq = -1) {
        if (!this.enableFx) return;
        const sq = kingSq >= 0 ? kingSq : 28;
        const { row, col } = this._sqToGridRC(sq);
        const cx = (col + 0.5) * 12.5;
        const cy = (row + 0.5) * 12.5;
        const colors = ["#facc15", "#81b64c", "#38bdf8", "#ffffff"];

        const ring = document.createElement("div");
        ring.className = "b2d-fx-ring is-victory";
        ring.style.left = `${cx}%`;
        ring.style.top = `${cy}%`;
        this.fxLayer.appendChild(ring);
        setTimeout(() => ring.remove(), 700);

        for (let i = 0; i < 18; i++) {
            const dot = document.createElement("div");
            dot.className = "b2d-fx-spark";
            const ang = (i / 18) * Math.PI * 2;
            const dist = 24 + Math.random() * 44;
            dot.style.left = `${cx}%`;
            dot.style.top = `${cy}%`;
            dot.style.background = colors[i % colors.length];
            dot.style.setProperty("--tx", `${Math.cos(ang) * dist}px`);
            dot.style.setProperty("--ty", `${Math.sin(ang) * dist}px`);
            this.fxLayer.appendChild(dot);
            setTimeout(() => dot.remove(), 650);
        }
    }

    setLastMove(from, to) {
        this.lastMove = from >= 0 && to >= 0 ? { from, to } : null;
        this._refreshLastMove();
    }

    _refreshLastMove() {
        for (const slot of this.squareEls) {
            const isLast =
                this.highlightLastMove &&
                this.lastMove &&
                (slot.sq === this.lastMove.from || slot.sq === this.lastMove.to);
            slot.el.classList.toggle("is-last", Boolean(isLast));
        }
    }

    setCheckSquare(sq) {
        this.checkSq = sq;
        for (const slot of this.squareEls) {
            slot.el.classList.toggle("is-check", slot.sq === this.checkSq);
        }
    }

    setSelection(sq, legalMoves) {
        this.selectedSq = sq;
        this.legalMoves = legalMoves || [];
        for (const slot of this.squareEls) {
            slot.el.classList.toggle("is-selected", slot.sq === this.selectedSq);
        }
        this._refreshLegalIndicators();
    }

    _refreshLegalIndicators() {
        const legalMap = new Map();
        if (this.showLegalMoves && this.selectedSq >= 0) {
            for (const m of this.legalMoves) {
                legalMap.set(m.to, m);
            }
        }
        for (const slot of this.squareEls) {
            const m = legalMap.get(slot.sq);
            slot.el.classList.toggle("has-legal-move", Boolean(m && !m.capture));
            slot.el.classList.toggle("has-legal-cap", Boolean(m && m.capture));
        }
    }

    getPieceHtml(code) {
        return buildPieceSvg(code, this.pieceThemeKey);
    }

    getSquareRect(sq) {
        const slot = this._slotForSq(sq);
        const host = this.container.parentElement || this.container;
        if (!slot || !host) return null;
        const sqRect = slot.el.getBoundingClientRect();
        const hostRect = host.getBoundingClientRect();
        const { row, col } = this._sqToGridRC(sq);
        return {
            left: sqRect.left - hostRect.left,
            top: sqRect.top - hostRect.top,
            width: sqRect.width,
            height: sqRect.height,
            row,
            col,
        };
    }

    cancelPendingPromo() {
        this.skipNextSlide = false;
        this._clearDragGhost();
    }

    _kingBadgeSvg(type) {
        if (type === "winner") {
            return '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M3 18h18v2H3v-2zm0-2l2-9 4.5 4L12 5l2.5 6L19 7l2 9H3z"/></svg>';
        }
        if (type === "checkmate") {
            return '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><g transform="rotate(38 12 12)"><path d="M11 3h2v3h2.5v2H13v2.2c2 .4 3.5 1.8 3.5 3.6 0 1.4-.9 2.6-2.2 3.2l.7 2H9l.7-2c-1.3-.6-2.2-1.8-2.2-3.2 0-1.8 1.5-3.2 3.5-3.6V8H8.5V6H11V3zM8 20h8v1.8H8V20z"/></g></svg>';
        }
        if (type === "resign") {
            return '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 3h2v18H6V3zm3 1h10l-2.4 4.5L19 13H9V4z"/></svg>';
        }
        if (type === "timeout") {
            return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="13" r="7"/><path d="M12 10v3.5l2.2 1.5M9 3h6"/></svg>';
        }
        return '<svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><text x="12" y="16.5" text-anchor="middle" font-size="13" font-weight="800" font-family="system-ui,sans-serif">1/2</text></svg>';
    }

    setEndBadges(badges) {
        this.endBadges = Array.isArray(badges) ? badges.slice() : [];
        this._renderEndBadges();
    }

    _renderEndBadges() {
        for (const slot of this.squareEls) {
            slot.el.querySelectorAll(".b2d-king-badge, .b2d-king-pill").forEach((n) => n.remove());
        }
        for (const b of this.endBadges) {
            const slot = this._slotForSq(b.sq);
            if (!slot) continue;
            const { row, col } = this._sqToGridRC(b.sq);

            const badge = document.createElement("div");
            badge.className = `b2d-king-badge is-${b.type}`;
            badge.innerHTML = this._kingBadgeSvg(b.type);
            slot.el.appendChild(badge);

            if (b.label) {
                const pill = document.createElement("div");
                pill.className = `b2d-king-pill is-${b.type}`;
                if (row === 0) pill.classList.add("is-below");
                if (col === 0) pill.classList.add("is-left");
                else if (col === 7) pill.classList.add("is-right");
                pill.textContent = b.label;
                slot.el.appendChild(pill);
            }
        }
    }

    playPromotionEffect(sq) {
        if (sq < 0 || sq > 63) return;
        const slot = this._slotForSq(sq);
        if (slot && slot.pieceEl && typeof slot.pieceEl.animate === "function") {
            slot.pieceEl.animate(
                [
                    { transform: "scale(0.62)", opacity: 0.75 },
                    { transform: "scale(1.16)", opacity: 1, offset: 0.58 },
                    { transform: "scale(1)", opacity: 1 },
                ],
                { duration: 290, easing: "cubic-bezier(0.2, 0, 0, 1)" }
            );
        }
        if (!this.enableFx) return;
        const { row, col } = this._sqToGridRC(sq);
        const glow = document.createElement("div");
        glow.className = "b2d-fx-promo-glow";
        glow.style.left = `${(col + 0.5) * 12.5}%`;
        glow.style.top = `${(row + 0.5) * 12.5}%`;
        this.fxLayer.appendChild(glow);
        setTimeout(() => glow.remove(), 540);
    }

    _refreshAllStates() {
        this._refreshLastMove();
        this.setCheckSquare(this.checkSq);
        this.setSelection(this.selectedSq, this.legalMoves);
        this._rebuildUserHighlights();
        this._renderEndBadges();
    }

    clearAnnotations() {
        this.userHighlights.clear();
        this.userArrows = [];
        this._rebuildUserHighlights();
        this._rebuildArrows();
    }

    _rebuildUserHighlights() {
        for (const slot of this.squareEls) {
            slot.el.classList.toggle("is-user-mark", this.userHighlights.has(slot.sq));
        }
    }

    _rebuildArrows() {
        const svgNS = "http://www.w3.org/2000/svg";
        this.arrowSvg.innerHTML = "";
        if (this.userArrows.length === 0) return;

        const defs = document.createElementNS(svgNS, "defs");
        const marker = document.createElementNS(svgNS, "marker");
        marker.setAttribute("id", "b2d-arrowhead");
        marker.setAttribute("markerWidth", "4");
        marker.setAttribute("markerHeight", "4");
        marker.setAttribute("refX", "2.6");
        marker.setAttribute("refY", "2");
        marker.setAttribute("orient", "auto");
        const poly = document.createElementNS(svgNS, "polygon");
        poly.setAttribute("points", "0 0, 4 2, 0 4");
        poly.setAttribute("fill", "rgba(255, 170, 0, 0.85)");
        marker.appendChild(poly);
        defs.appendChild(marker);
        this.arrowSvg.appendChild(defs);

        for (const a of this.userArrows) {
            const p1 = this._sqToGridRC(a.from);
            const p2 = this._sqToGridRC(a.to);
            const x1 = p1.col * 100 + 50;
            const y1 = p1.row * 100 + 50;
            const x2 = p2.col * 100 + 50;
            const y2 = p2.row * 100 + 50;

            const df = Math.abs((a.to % 8) - (a.from % 8));
            const dr = Math.abs(Math.floor(a.to / 8) - Math.floor(a.from / 8));
            const isKnight = (df === 1 && dr === 2) || (df === 2 && dr === 1);

            if (isKnight) {
                const mx = df === 2 ? x2 : x1;
                const my = dr === 2 ? y2 : y1;
                const path = document.createElementNS(svgNS, "path");
                const ex = x2 - Math.sign(x2 - mx) * 16;
                const ey = y2 - Math.sign(y2 - my) * 16;
                path.setAttribute("d", `M ${x1} ${y1} L ${mx} ${my} L ${ex} ${ey}`);
                path.setAttribute("fill", "none");
                path.setAttribute("stroke", "rgba(255, 170, 0, 0.85)");
                path.setAttribute("stroke-width", "18");
                path.setAttribute("stroke-linecap", "round");
                path.setAttribute("stroke-linejoin", "round");
                path.setAttribute("marker-end", "url(#b2d-arrowhead)");
                this.arrowSvg.appendChild(path);
            } else {
                const dx = x2 - x1;
                const dy = y2 - y1;
                const len = Math.hypot(dx, dy) || 1;
                const ex = x1 + (dx * (len - 18)) / len;
                const ey = y1 + (dy * (len - 18)) / len;
                const line = document.createElementNS(svgNS, "line");
                line.setAttribute("x1", String(x1));
                line.setAttribute("y1", String(y1));
                line.setAttribute("x2", String(ex));
                line.setAttribute("y2", String(ey));
                line.setAttribute("stroke", "rgba(255, 170, 0, 0.85)");
                line.setAttribute("stroke-width", "18");
                line.setAttribute("stroke-linecap", "round");
                line.setAttribute("marker-end", "url(#b2d-arrowhead)");
                this.arrowSvg.appendChild(line);
            }
        }
    }

    _clearDragGhost() {
        if (!this.dragState) return;
        const ds = this.dragState;
        this.dragState = null;
        if (ds.ghostEl) ds.ghostEl.remove();
        if (ds.originPieceEl) ds.originPieceEl.style.opacity = "";
        for (const slot of this.squareEls) {
            slot.el.classList.remove("is-drag-over");
        }
    }

    _bindEvents() {
        const grid = this.gridEl;
        grid.addEventListener("contextmenu", (e) => e.preventDefault());

        grid.addEventListener("pointerdown", (ev) => {
            if (ev.button === 2) {
                this.rightStartSq = this._clientPointToSq(ev.clientX, ev.clientY);
                return;
            }
            if (ev.button !== 0) return;

            const hitSq = this._clientPointToSq(ev.clientX, ev.clientY);
            if (hitSq < 0) {
                this.clearAnnotations();
                this.setSelection(-1, []);
                return;
            }

            if (this.selectedSq >= 0 && this.legalMoves.some((m) => m.to === hitSq)) {
                const from = this.selectedSq;
                this.clearAnnotations();
                this.setSelection(-1, []);
                this.callbacks.onMoveAttempt(from, hitSq);
                return;
            }

            if (this.userHighlights.size > 0 || this.userArrows.length > 0) {
                this.clearAnnotations();
            }

            const code = this.boardState[hitSq];
            const pieceColor = code >= 1 && code <= 6 ? 0 : code >= 7 ? 1 : -1;
            if (pieceColor >= 0 && this.callbacks.canInteract(pieceColor)) {
                const legal = this.callbacks.getLegalMoves(hitSq);
                this.setSelection(hitSq, legal);

                const slot = this._slotForSq(hitSq);
                const rect = this.gridEl.getBoundingClientRect();
                const sqSize = rect.width / 8;

                this.dragState = {
                    fromSq: hitSq,
                    code,
                    startX: ev.clientX,
                    startY: ev.clientY,
                    isDragging: false,
                    sqSize,
                    originPieceEl: slot ? slot.pieceEl : null,
                    ghostEl: null,
                    hoverSq: -1,
                };
                grid.setPointerCapture(ev.pointerId);
            } else {
                this.setSelection(-1, []);
            }
        });

        grid.addEventListener("pointermove", (ev) => {
            if (!this.dragState) return;
            const ds = this.dragState;
            const dist = Math.hypot(ev.clientX - ds.startX, ev.clientY - ds.startY);
            if (!ds.isDragging && dist > 4) {
                ds.isDragging = true;
                if (ds.originPieceEl) ds.originPieceEl.style.opacity = "0.28";

                const ghost = document.createElement("div");
                ghost.className = "b2d-drag-ghost";
                ghost.style.width = `${ds.sqSize * 1.12}px`;
                ghost.style.height = `${ds.sqSize * 1.12}px`;
                ghost.innerHTML = buildPieceSvg(ds.code, this.pieceThemeKey);
                document.body.appendChild(ghost);
                ds.ghostEl = ghost;
            }
            if (ds.isDragging && ds.ghostEl) {
                ds.ghostEl.style.left = `${ev.clientX}px`;
                ds.ghostEl.style.top = `${ev.clientY}px`;

                const sq = this._clientPointToSq(ev.clientX, ev.clientY);
                if (sq !== ds.hoverSq) {
                    ds.hoverSq = sq;
                    for (const slot of this.squareEls) {
                        slot.el.classList.toggle("is-drag-over", slot.sq === sq && sq >= 0);
                    }
                }
            }
        });

        const endDrag = (ev) => {
            if (ev.button === 2 && this.rightStartSq >= 0) {
                const endSq = this._clientPointToSq(ev.clientX, ev.clientY);
                if (endSq >= 0) {
                    if (endSq === this.rightStartSq) {
                        if (this.userHighlights.has(endSq)) {
                            this.userHighlights.delete(endSq);
                        } else {
                            this.userHighlights.add(endSq);
                        }
                        this._rebuildUserHighlights();
                    } else {
                        const idx = this.userArrows.findIndex(
                            (a) => a.from === this.rightStartSq && a.to === endSq
                        );
                        if (idx >= 0) {
                            this.userArrows.splice(idx, 1);
                        } else {
                            this.userArrows.push({ from: this.rightStartSq, to: endSq });
                        }
                        this._rebuildArrows();
                    }
                }
                this.rightStartSq = -1;
                return;
            }

            if (!this.dragState) return;
            const ds = this.dragState;
            const wasDragging = ds.isDragging;
            const fromSq = ds.fromSq;
            this._clearDragGhost();
            if (grid.hasPointerCapture(ev.pointerId)) {
                grid.releasePointerCapture(ev.pointerId);
            }

            if (wasDragging) {
                const dropSq = this._clientPointToSq(ev.clientX, ev.clientY);
                if (dropSq >= 0 && dropSq !== fromSq && this.legalMoves.some((m) => m.to === dropSq)) {
                    this.skipNextSlide = true;
                    this.clearAnnotations();
                    this.setSelection(-1, []);
                    this.callbacks.onMoveAttempt(fromSq, dropSq);
                }
            }
        };

        grid.addEventListener("pointerup", endDrag);
        grid.addEventListener("pointercancel", () => this._clearDragGhost());
        grid.addEventListener("lostpointercapture", () => this._clearDragGhost());
    }

    resize() {
        // CSS grid keeps 1:1 proportions automatically
    }
}
