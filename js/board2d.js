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
        wStroke: "#232220",
        bFill: "#403e3b",
        bStroke: "#1b1a18",
        bDetail: "#d6d3ce",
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

function buildPieceSvg(code, themeKey) {
    const isWhite = code <= 6;
    const type = isWhite ? code : code - 6; // 1:P, 2:N, 3:B, 4:R, 5:Q, 6:K
    const pal = PIECE_2D_THEMES[themeKey] || PIECE_2D_THEMES.classic;
    const fill = isWhite ? pal.wFill : pal.bFill;
    const stroke = isWhite ? pal.wStroke : pal.bStroke;
    const detail = isWhite ? pal.wStroke : pal.bDetail;

    let body = "";
    switch (type) {
        case 1: // Pawn
            body = `<path d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z" fill="${fill}" stroke="${stroke}" stroke-width="1.6" stroke-linecap="round"/>`;
            break;
        case 2: // Knight
            body = `
                <path d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21" fill="${fill}" stroke="${stroke}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
                <path d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.042-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.994-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.992 2.5-3c1 0 1 3 1 3" fill="${fill}" stroke="${stroke}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>
                <circle cx="15" cy="15.5" r="0.9" fill="${detail}"/>
                <path d="M10.5 28.5c-.6.8-1 1.6-1.2 2.2" stroke="${detail}" stroke-width="1.4" stroke-linecap="round" fill="none"/>
            `;
            break;
        case 3: // Bishop
            body = `
                <g fill="${fill}" stroke="${stroke}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.354.49-2.323.47-3-.5 1.354-1.94 3-2 3-2z"/>
                    <path d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z"/>
                    <circle cx="22.5" cy="8" r="2.4"/>
                </g>
                <path d="M17.5 26h10M15 30h15m-7.5-14.5v5M20 18h5" stroke="${detail}" stroke-width="1.5" stroke-linecap="round" fill="none"/>
            `;
            break;
        case 4: // Rook
            body = `
                <g fill="${fill}" stroke="${stroke}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M9 39h27v-3H9v3zM12 36v-4h21v4H12zM11 14V9h4v2h5V9h5v2h5V9h4v5"/>
                    <path d="M34 14l-3 3H14l-3-3"/>
                    <path d="M31 17v12.5H14V17"/>
                    <path d="M31 29.5l1.5 2.5h-20l1.5-2.5"/>
                </g>
                <path d="M14 17h17M14 29.5h17M11 14h23" stroke="${detail}" stroke-width="1.2" fill="none"/>
            `;
            break;
        case 5: // Queen
            body = `
                <g fill="${fill}" stroke="${stroke}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                    <circle cx="6" cy="12" r="2.2"/>
                    <circle cx="14" cy="9" r="2.2"/>
                    <circle cx="22.5" cy="8" r="2.2"/>
                    <circle cx="31" cy="9" r="2.2"/>
                    <circle cx="39" cy="12" r="2.2"/>
                    <path d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5 9 26z"/>
                    <path d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z"/>
                </g>
                <path d="M11.5 30c3.5-1 18.5-1 22 0M12 33.5c6-1 15-1 21 0" stroke="${detail}" stroke-width="1.2" fill="none"/>
            `;
            break;
        case 6: // King
            body = `
                <g fill="${fill}" stroke="${stroke}" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M22.5 11.63V6M20 8h5"/>
                    <path d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5"/>
                    <path d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z"/>
                </g>
                <path d="M11.5 30c5.5-3 15.5-3 21 0M11.5 33.5c5.5-3 15.5-3 21 0M11.5 37c5.5-3 15.5-3 21 0" stroke="${detail}" stroke-width="1.3" fill="none"/>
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

    _refreshAllStates() {
        this._refreshLastMove();
        this.setCheckSquare(this.checkSq);
        this.setSelection(this.selectedSq, this.legalMoves);
        this._rebuildUserHighlights();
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
    }

    resize() {
        // CSS grid keeps 1:1 proportions automatically
    }
}
