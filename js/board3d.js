import * as THREE from "three";
import { OrbitControls } from "../vendor/three/OrbitControls.js";
import { RoomEnvironment } from "../vendor/three/RoomEnvironment.js";
import { PieceFactory } from "./pieces3d.js";

export const BOARD_THEMES = {
    green: {
        name: "Chess.com Green",
        light: 0xeeeed2,
        dark: 0x769656,
        frame: 0x263120,
        lastMove: 0xf6f669,
        selected: 0xf6f669,
        coordLight: "#769656",
        coordDark: "#eeeed2",
    },
    wood: {
        name: "Classic Wood",
        light: 0xebd3b0,
        dark: 0xa66d46,
        frame: 0x452815,
        lastMove: 0xf5d76e,
        selected: 0xffe066,
        coordLight: "#8b5633",
        coordDark: "#ebd3b0",
    },
    walnut: {
        name: "Rich Walnut",
        light: 0xd9bf9c,
        dark: 0x7a4b31,
        frame: 0x2d1a10,
        lastMove: 0xeab308,
        selected: 0xfacc15,
        coordLight: "#6a3e26",
        coordDark: "#d9bf9c",
    },
    marble: {
        name: "Royal Marble",
        light: 0xeaeef2,
        dark: 0x5c7089,
        frame: 0x1e293b,
        lastMove: 0x60a5fa,
        selected: 0x93c5fd,
        coordLight: "#4b5d73",
        coordDark: "#eaeef2",
    },
    midnight: {
        name: "Midnight Slate",
        light: 0x9aa5b8,
        dark: 0x3b485e,
        frame: 0x0f172a,
        lastMove: 0x38bdf8,
        selected: 0x7dd3fc,
        coordLight: "#2c374b",
        coordDark: "#cbd5e1",
    },
};

const ANIM_DURATIONS = {
    slow: 380,
    normal: 200,
    fast: 105,
    instant: 0,
};

const SQ_SIZE = 1.0;
const LIFT_HEIGHT = 0.68;
const SELECT_HEIGHT = 0.22;

export function sqToWorld(sq) {
    const file = sq % 8;
    const rank = Math.floor(sq / 8);
    return new THREE.Vector3((file - 3.5) * SQ_SIZE, 0, (3.5 - rank) * SQ_SIZE);
}

export function worldToSq(x, z) {
    const file = Math.floor(x / SQ_SIZE + 4);
    const rank = Math.floor(4 - z / SQ_SIZE);
    if (file < 0 || file > 7 || rank < 0 || rank > 7) return -1;
    return rank * 8 + file;
}

function makeTextPlane(text, colorHex, size = 0.24) {
    const canvas = document.createElement("canvas");
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, 128, 128);
    ctx.fillStyle = colorHex;
    ctx.font = "bold 84px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, 64, 68);
    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({
        map: tex,
        transparent: true,
        depthWrite: false,
    });
    const geo = new THREE.PlaneGeometry(size, size);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = 0.008;
    return mesh;
}

export class ChessBoard3D {
    constructor(container, callbacks) {
        this.container = container;
        this.callbacks = callbacks; // { onMoveAttempt(from, to), canInteract(color) }

        this.boardThemeKey = "green";
        this.coordMode = "inside"; // inside | outside | none
        this.showLegalMoves = true;
        this.highlightLastMove = true;
        this.enableFx = true;
        this.animSpeed = "normal";
        this.flipped = false;
        this.cameraLocked = true;

        this.pieceFactory = new PieceFactory();
        this.pieceMeshes = new Array(64).fill(null);
        this.activePieceMeshes = [];
        this.animations = [];
        this.landBounces = [];
        this.capturedPopOuts = [];
        this.particles = [];
        this.shockRings = [];

        this.selectedSq = -1;
        this.legalMoves = []; // [{to, kind, capture}]
        this.lastMove = null; // {from, to}
        this.checkSq = -1;
        this.hoverSq = -1;

        this.userHighlights = new Set();
        this.userArrows = []; // [{from, to}]
        this.endBadges = [];
        this.endBadgeSprites = [];

        this.dragState = null;
        this.rightStartSq = -1;
        this._tmpVecA = new THREE.Vector3();
        this._tmpVecB = new THREE.Vector3();
        this._tmpSphericalA = new THREE.Spherical();
        this._tmpSphericalB = new THREE.Spherical();

        this._initScene();
        this._buildBoard();
        this._buildOverlays();
        this._bindEvents();
        this._animateLoop();
    }

    _initScene() {
        const w = this.container.clientWidth || 800;
        const h = this.container.clientHeight || 600;

        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x262421);

        this.camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 100);
        this.camera.position.set(0, 8.8, 7.6);

        this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
        this.renderer.setSize(w, h);
        this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.08;
        this.renderer.domElement.style.touchAction = "none";
        this.container.appendChild(this.renderer.domElement);

        // Studio environment lighting for PBR materials
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
        pmrem.dispose();

        const hemi = new THREE.HemisphereLight(0xfff8ee, 0x262a35, 0.55);
        this.scene.add(hemi);

        const dir = new THREE.DirectionalLight(0xfff5e4, 1.55);
        dir.position.set(5.5, 11.5, 6.5);
        dir.castShadow = true;
        dir.shadow.mapSize.set(2048, 2048);
        dir.shadow.camera.near = 2;
        dir.shadow.camera.far = 28;
        dir.shadow.camera.left = -6;
        dir.shadow.camera.right = 6;
        dir.shadow.camera.top = 6;
        dir.shadow.camera.bottom = -6;
        dir.shadow.bias = -0.0005;
        this.scene.add(dir);

        const rim = new THREE.DirectionalLight(0xaecbff, 0.45);
        rim.position.set(-6, 6, -7);
        this.scene.add(rim);

        this.controls = new OrbitControls(this.camera, this.renderer.domElement);
        this.controls.enableDamping = true;
        this.controls.dampingFactor = 0.08;
        this.controls.target.set(0, 0, 0);
        this.controls.minDistance = 5.5;
        this.controls.maxDistance = 17;
        this.controls.maxPolarAngle = Math.PI * 0.46;
        this.controls.minPolarAngle = 0.05;
        this.controls.enablePan = false;
        // Left-drag rotates only when NOT clicking on a friendly piece; middle/wheel zooms.
        // Right-drag is reserved for drawing arrows/highlights on squares!
        this.controls.mouseButtons = {
            LEFT: THREE.MOUSE.ROTATE,
            MIDDLE: THREE.MOUSE.DOLLY,
            RIGHT: null,
        };

        this.cameraAnim = null;
        this.raycaster = new THREE.Raycaster();
        this.dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.5);
        this.boardPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

        this._resizeObserver = new ResizeObserver(() => this.resize());
        this._resizeObserver.observe(this.container);
    }

    _buildBoard() {
        this.boardGroup = new THREE.Group();
        this.scene.add(this.boardGroup);

        const theme = BOARD_THEMES[this.boardThemeKey];

        // Outer frame
        const frameGeo = new THREE.BoxGeometry(8.9, 0.36, 8.9);
        this.frameMat = new THREE.MeshStandardMaterial({
            color: theme.frame,
            roughness: 0.48,
            metalness: 0.08,
        });
        const frame = new THREE.Mesh(frameGeo, this.frameMat);
        frame.position.y = -0.19;
        frame.receiveShadow = true;
        this.boardGroup.add(frame);

        // 64 Squares
        this.lightSqMat = new THREE.MeshStandardMaterial({
            color: theme.light,
            roughness: 0.42,
            metalness: 0.04,
        });
        this.darkSqMat = new THREE.MeshStandardMaterial({
            color: theme.dark,
            roughness: 0.46,
            metalness: 0.04,
        });

        const sqGeo = new THREE.BoxGeometry(SQ_SIZE, 0.08, SQ_SIZE);
        this.squareMeshes = [];
        for (let sq = 0; sq < 64; sq++) {
            const file = sq % 8;
            const rank = Math.floor(sq / 8);
            const isLight = (file + rank) % 2 === 1;
            const mesh = new THREE.Mesh(sqGeo, isLight ? this.lightSqMat : this.darkSqMat);
            const pos = sqToWorld(sq);
            mesh.position.set(pos.x, -0.04, pos.z);
            mesh.receiveShadow = true;
            mesh.userData.sq = sq;
            this.boardGroup.add(mesh);
            this.squareMeshes.push(mesh);
        }

        this.coordGroup = new THREE.Group();
        this.boardGroup.add(this.coordGroup);
        this._rebuildCoordinates();
    }

    _rebuildCoordinates() {
        while (this.coordGroup.children.length > 0) {
            const c = this.coordGroup.children.pop();
            if (c.material?.map) c.material.map.dispose();
            c.material?.dispose();
            c.geometry?.dispose();
        }
        if (this.coordMode === "none") return;

        const theme = BOARD_THEMES[this.boardThemeKey];
        const files = "abcdefgh";
        const ranks = "12345678";

        if (this.coordMode === "inside") {
            const bottomRank = this.flipped ? 7 : 0;
            const leftFile = this.flipped ? 7 : 0;
            for (let i = 0; i < 8; i++) {
                // File letter in bottom-right of bottom rank squares
                const fSq = bottomRank * 8 + i;
                const fPos = sqToWorld(fSq);
                const isLightF = (i + bottomRank) % 2 === 1;
                const fMesh = makeTextPlane(
                    files[i],
                    isLightF ? theme.coordLight : theme.coordDark,
                    0.22
                );
                const dir = this.flipped ? -1 : 1;
                fMesh.position.set(fPos.x + 0.36 * dir, 0.006, fPos.z + 0.36 * dir);
                if (this.flipped) fMesh.rotation.y = Math.PI;
                this.coordGroup.add(fMesh);

                // Rank number in top-left of left file squares
                const rSq = i * 8 + leftFile;
                const rPos = sqToWorld(rSq);
                const isLightR = (leftFile + i) % 2 === 1;
                const rMesh = makeTextPlane(
                    ranks[i],
                    isLightR ? theme.coordLight : theme.coordDark,
                    0.22
                );
                rMesh.position.set(rPos.x - 0.36 * dir, 0.006, rPos.z - 0.36 * dir);
                if (this.flipped) rMesh.rotation.y = Math.PI;
                this.coordGroup.add(rMesh);
            }
        } else if (this.coordMode === "outside") {
            const dir = this.flipped ? -1 : 1;
            for (let i = 0; i < 8; i++) {
                const x = (i - 3.5) * SQ_SIZE;
                const fMesh = makeTextPlane(files[i], "#cbd5e1", 0.25);
                fMesh.position.set(x, 0.008, 4.22 * dir);
                if (this.flipped) fMesh.rotation.y = Math.PI;
                this.coordGroup.add(fMesh);

                const z = (3.5 - i) * SQ_SIZE;
                const rMesh = makeTextPlane(ranks[i], "#cbd5e1", 0.25);
                rMesh.position.set(-4.22 * dir, 0.008, z);
                if (this.flipped) rMesh.rotation.y = Math.PI;
                this.coordGroup.add(rMesh);
            }
        }
    }

    _buildOverlays() {
        this.overlayGroup = new THREE.Group();
        this.scene.add(this.overlayGroup);

        const tileGeo = new THREE.PlaneGeometry(SQ_SIZE * 0.98, SQ_SIZE * 0.98);
        tileGeo.rotateX(-Math.PI / 2);

        const theme = BOARD_THEMES[this.boardThemeKey];
        this.lastMoveMat = new THREE.MeshBasicMaterial({
            color: theme.lastMove,
            transparent: true,
            opacity: 0.38,
            depthWrite: false,
        });
        this.lastFromMesh = new THREE.Mesh(tileGeo, this.lastMoveMat);
        this.lastToMesh = new THREE.Mesh(tileGeo, this.lastMoveMat);
        this.lastFromMesh.position.y = 0.004;
        this.lastToMesh.position.y = 0.004;
        this.lastFromMesh.visible = false;
        this.lastToMesh.visible = false;
        this.overlayGroup.add(this.lastFromMesh, this.lastToMesh);

        this.selectedMesh = new THREE.Mesh(
            tileGeo,
            new THREE.MeshBasicMaterial({
                color: 0xfacc15,
                transparent: true,
                opacity: 0.45,
                depthWrite: false,
            })
        );
        this.selectedMesh.position.y = 0.005;
        this.selectedMesh.visible = false;
        this.overlayGroup.add(this.selectedMesh);

        // Hover ring while dragging
        const hoverGeo = new THREE.RingGeometry(0.41, 0.48, 4);
        hoverGeo.rotateZ(Math.PI / 4);
        hoverGeo.rotateX(-Math.PI / 2);
        this.hoverMesh = new THREE.Mesh(
            hoverGeo,
            new THREE.MeshBasicMaterial({
                color: 0xffffff,
                transparent: true,
                opacity: 0.75,
                depthWrite: false,
            })
        );
        this.hoverMesh.position.y = 0.012;
        this.hoverMesh.visible = false;
        this.overlayGroup.add(this.hoverMesh);

        // Check glow
        this.checkMat = new THREE.MeshBasicMaterial({
            color: 0xef4444,
            transparent: true,
            opacity: 0.65,
            depthWrite: false,
        });
        this.checkMesh = new THREE.Mesh(tileGeo, this.checkMat);
        this.checkMesh.position.y = 0.006;
        this.checkMesh.visible = false;
        this.overlayGroup.add(this.checkMesh);

        // Soft shadow disc under dragged piece
        const shadowGeo = new THREE.CircleGeometry(0.36, 24);
        shadowGeo.rotateX(-Math.PI / 2);
        this.dragShadow = new THREE.Mesh(
            shadowGeo,
            new THREE.MeshBasicMaterial({
                color: 0x000000,
                transparent: true,
                opacity: 0.35,
                depthWrite: false,
            })
        );
        this.dragShadow.position.y = 0.01;
        this.dragShadow.visible = false;
        this.overlayGroup.add(this.dragShadow);

        // Legal move indicators container
        this.legalGroup = new THREE.Group();
        this.overlayGroup.add(this.legalGroup);
        this.dotGeo = new THREE.CylinderGeometry(0.15, 0.15, 0.025, 24);
        this.dotMat = new THREE.MeshBasicMaterial({
            color: 0x111827,
            transparent: true,
            opacity: 0.34,
            depthWrite: false,
        });
        this.ringGeo = new THREE.RingGeometry(0.36, 0.45, 32);
        this.ringGeo.rotateX(-Math.PI / 2);
        this.ringMat = new THREE.MeshBasicMaterial({
            color: 0x111827,
            transparent: true,
            opacity: 0.42,
            depthWrite: false,
        });

        this.userHighlightGroup = new THREE.Group();
        this.arrowGroup = new THREE.Group();
        this.fxGroup = new THREE.Group();
        this.endBadgeGroup = new THREE.Group();
        this.overlayGroup.add(this.userHighlightGroup, this.arrowGroup, this.fxGroup, this.endBadgeGroup);
        this.particleGeo = new THREE.BoxGeometry(0.08, 0.08, 0.08);
        this.shockRingGeo = new THREE.RingGeometry(0.24, 0.35, 32);
        this.shockRingGeo.rotateX(-Math.PI / 2);
        this.userHighlightGeo = tileGeo;
        this.userHighlightMat = new THREE.MeshBasicMaterial({
            color: 0xf43f5e,
            transparent: true,
            opacity: 0.5,
            depthWrite: false,
        });
    }

    setBoardTheme(key) {
        const theme = BOARD_THEMES[key] || BOARD_THEMES.green;
        this.boardThemeKey = key;
        this.lightSqMat.color.setHex(theme.light);
        this.darkSqMat.color.setHex(theme.dark);
        this.frameMat.color.setHex(theme.frame);
        this.lastMoveMat.color.setHex(theme.lastMove);
        this._rebuildCoordinates();
    }

    setPieceTheme(key) {
        this.pieceFactory.setTheme(key);
        for (const m of this.pieceMeshes) {
            if (m) this.pieceFactory.updateGroupMaterials(m);
        }
    }

    setCoordMode(mode) {
        this.coordMode = mode;
        this._rebuildCoordinates();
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
        if (!v) this._clearEffects();
    }

    setAnimSpeed(speed) {
        this.animSpeed = speed;
    }

    setCameraLocked(locked) {
        this.cameraLocked = Boolean(locked);
        if (this.controls) {
            this.controls.enableRotate = !this.cameraLocked;
            this.controls.enableZoom = !this.cameraLocked;
            this.controls.enabled = !this.cameraLocked && !this.dragState;
        }
        if (this.cameraLocked) {
            this.setCameraPreset("classic");
        }
    }

    setFlipped(flipped) {
        if (this.flipped === flipped) return;
        this.flipped = flipped;
        this._rebuildCoordinates();
        this._animateCameraSpherical(null, Math.PI, true);
    }

    setCameraPreset(preset) {
        const sign = this.flipped ? -1 : 1;
        let targetPos;
        if (preset === "top") {
            targetPos = new THREE.Vector3(0, 12.2, 0.25 * sign);
        } else if (preset === "low") {
            targetPos = new THREE.Vector3(0, 5.2, 9.8 * sign);
        } else {
            targetPos = new THREE.Vector3(0, 8.8, 7.6 * sign);
        }
        this._animateCameraSpherical(targetPos, 0, false);
    }

    _animateCameraSpherical(targetPos, rotateDeltaTheta, preserveDistance) {
        const startSph = new THREE.Spherical().setFromVector3(this.camera.position);
        let endSph;
        if (preserveDistance) {
            endSph = startSph.clone();
            endSph.theta = startSph.theta + rotateDeltaTheta;
        } else {
            endSph = new THREE.Spherical().setFromVector3(targetPos);
            // Take shortest angular wrap around Y
            let dTheta = endSph.theta - startSph.theta;
            while (dTheta > Math.PI) dTheta -= Math.PI * 2;
            while (dTheta < -Math.PI) dTheta += Math.PI * 2;
            endSph.theta = startSph.theta + dTheta;
        }
        this.cameraAnim = {
            startRadius: startSph.radius,
            startPhi: startSph.phi,
            startTheta: startSph.theta,
            endRadius: endSph.radius,
            endPhi: endSph.phi,
            endTheta: endSph.theta,
            startTime: performance.now(),
            duration: 420,
        };
    }

    _refreshActivePieceCache() {
        this.activePieceMeshes.length = 0;
        for (let i = 0; i < 64; i++) {
            const m = this.pieceMeshes[i];
            if (m) this.activePieceMeshes.push(m);
        }
    }

    _clearEffects() {
        for (const p of this.particles) {
            this.fxGroup.remove(p.mesh);
            p.mesh.material.dispose();
        }
        this.particles.length = 0;
        for (const r of this.shockRings) {
            this.fxGroup.remove(r.mesh);
            r.mesh.material.dispose();
        }
        this.shockRings.length = 0;
        for (const c of this.capturedPopOuts) {
            this.scene.remove(c.mesh);
        }
        this.capturedPopOuts.length = 0;
        this.landBounces.length = 0;
        for (const m of this.pieceMeshes) {
            if (m) m.scale.set(1, 1, 1);
        }
    }

    _spawnBurst(worldPos, count, colorHex, heightBoost = 0.25) {
        if (!this.enableFx || this.animSpeed === "instant") return;
        const now = performance.now();
        for (let i = 0; i < count; i++) {
            const mat = new THREE.MeshBasicMaterial({
                color: Array.isArray(colorHex) ? colorHex[i % colorHex.length] : colorHex,
                transparent: true,
                opacity: 0.95,
            });
            const mesh = new THREE.Mesh(this.particleGeo, mat);
            mesh.position.set(worldPos.x, heightBoost, worldPos.z);
            const angle = (i / count) * Math.PI * 2 + Math.random() * 0.4;
            const speed = 1.6 + Math.random() * 2.4;
            const vy = 2.6 + Math.random() * 2.8;
            this.fxGroup.add(mesh);
            this.particles.push({
                mesh,
                vx: Math.cos(angle) * speed,
                vy,
                vz: Math.sin(angle) * speed,
                start: now,
                duration: 420 + Math.random() * 240,
            });
        }
    }

    _spawnShockRing(worldPos, colorHex, maxScale = 1.9, duration = 380) {
        if (!this.enableFx || this.animSpeed === "instant") return;
        const mat = new THREE.MeshBasicMaterial({
            color: colorHex,
            transparent: true,
            opacity: 0.85,
            depthWrite: false,
            side: THREE.DoubleSide,
        });
        const mesh = new THREE.Mesh(this.shockRingGeo, mat);
        mesh.position.set(worldPos.x, 0.025, worldPos.z);
        this.fxGroup.add(mesh);
        this.shockRings.push({
            mesh,
            maxScale,
            start: performance.now(),
            duration,
        });
    }

    playVictoryEffect(kingSq = -1) {
        if (!this.enableFx) return;
        const center = kingSq >= 0 ? sqToWorld(kingSq) : new THREE.Vector3(0, 0, 0);
        this._spawnShockRing(center, 0xfacc15, 3.2, 700);
        this._spawnBurst(center, 36, [0xfacc15, 0x81b64c, 0x38bdf8, 0xf8fafc], 0.45);
    }

    playPromotionEffect(sq) {
        if (!this.enableFx || sq < 0 || sq > 63) return;
        const pos = sqToWorld(sq);
        this._spawnShockRing(pos, 0xfacc15, 2.1, 440);
        this._spawnBurst(pos, 16, [0xfacc15, 0xfef08a, 0x81b64c], 0.5);
    }

    getSquareRect(sq) {
        if (sq < 0 || sq > 63) return null;
        const host = this.container.parentElement || this.container;
        const hostRect = host.getBoundingClientRect();
        const domRect = this.renderer.domElement.getBoundingClientRect();
        const w = domRect.width || hostRect.width;
        const h = domRect.height || hostRect.height;

        const center = sqToWorld(sq);
        center.y = 0.08;
        const proj = center.clone().project(this.camera);
        const cx = (proj.x * 0.5 + 0.5) * w + (domRect.left - hostRect.left);
        const cy = (-proj.y * 0.5 + 0.5) * h + (domRect.top - hostRect.top);

        const edge = center.clone().add(new THREE.Vector3(SQ_SIZE * 0.5, 0, 0)).project(this.camera);
        const ex = (edge.x * 0.5 + 0.5) * w + (domRect.left - hostRect.left);
        const sqPx = Math.max(46, Math.min(82, Math.abs(ex - cx) * 2 || Math.min(w, h) / 9));

        const rank = Math.floor(sq / 8);
        const file = sq % 8;
        const row = this.flipped ? rank : 7 - rank;
        const col = this.flipped ? 7 - file : file;
        return {
            left: cx - sqPx * 0.5,
            top: cy - sqPx * 0.5,
            width: sqPx,
            height: sqPx,
            row,
            col,
        };
    }

    cancelPendingPromo() {
        // Board state is re-synced by ChessApp._cancelPromo
    }

    _clearEndBadges() {
        while (this.endBadgeGroup.children.length > 0) {
            const sp = this.endBadgeGroup.children.pop();
            if (sp.material?.map) sp.material.map.dispose();
            sp.material?.dispose();
        }
        this.endBadgeSprites.length = 0;
    }

    _makeEndBadgeTexture(type, label) {
        const canvas = document.createElement("canvas");
        canvas.width = 256;
        canvas.height = 256;
        const ctx = canvas.getContext("2d");
        ctx.clearRect(0, 0, 256, 256);

        const bgMap = {
            winner: "#81b64c",
            checkmate: "#ca3431",
            resign: "#ca3431",
            timeout: "#ca3431",
            draw: "#7b7874",
        };
        const accent = bgMap[type] || "#7b7874";

        // Pill label at top
        if (label) {
            ctx.font = "800 30px system-ui, -apple-system, sans-serif";
            const tw = Math.min(220, ctx.measureText(label).width + 36);
            const px = (256 - tw) / 2;
            const py = 16;
            const ph = 46;
            ctx.fillStyle = "#ffffff";
            ctx.strokeStyle = accent;
            ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.roundRect(px, py, tw, ph, 12);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = type === "winner" ? "#3f6212" : type === "draw" ? "#3f3d3a" : "#991b1b";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(label, 128, py + ph / 2 + 1);
        }

        // Circular badge icon
        const cx = 128;
        const cy = 152;
        const r = 64;
        ctx.save();
        ctx.shadowColor = "rgba(0,0,0,0.45)";
        ctx.shadowBlur = 14;
        ctx.shadowOffsetY = 5;
        ctx.fillStyle = accent;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 8;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = "#ffffff";
        ctx.strokeStyle = "#ffffff";
        if (type === "winner") {
            // Crown
            ctx.beginPath();
            ctx.moveTo(cx - 32, cy + 20);
            ctx.lineTo(cx - 36, cy - 14);
            ctx.lineTo(cx - 14, cy + 2);
            ctx.lineTo(cx, cy - 26);
            ctx.lineTo(cx + 14, cy + 2);
            ctx.lineTo(cx + 36, cy - 14);
            ctx.lineTo(cx + 32, cy + 20);
            ctx.closePath();
            ctx.fill();
            ctx.fillRect(cx - 32, cy + 24, 64, 9);
        } else if (type === "checkmate") {
            // Tilted fallen king silhouette
            ctx.save();
            ctx.translate(cx, cy);
            ctx.rotate(0.65);
            ctx.fillRect(-5, -34, 10, 22);
            ctx.fillRect(-14, -27, 28, 9);
            ctx.beginPath();
            ctx.arc(0, 4, 20, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillRect(-20, 22, 40, 10);
            ctx.restore();
        } else if (type === "resign") {
            // Flag
            ctx.fillRect(cx - 24, cy - 30, 8, 62);
            ctx.beginPath();
            ctx.moveTo(cx - 14, cy - 28);
            ctx.lineTo(cx + 30, cy - 28);
            ctx.lineTo(cx + 18, cy - 8);
            ctx.lineTo(cx + 30, cy + 12);
            ctx.lineTo(cx - 14, cy + 12);
            ctx.closePath();
            ctx.fill();
        } else if (type === "timeout") {
            // Clock
            ctx.lineWidth = 7;
            ctx.beginPath();
            ctx.arc(cx, cy + 3, 28, 0, Math.PI * 2);
            ctx.stroke();
            ctx.lineCap = "round";
            ctx.beginPath();
            ctx.moveTo(cx, cy - 12);
            ctx.lineTo(cx, cy + 3);
            ctx.lineTo(cx + 12, cy + 10);
            ctx.stroke();
            ctx.fillRect(cx - 12, cy - 34, 24, 6);
        } else {
            // Draw 1/2
            ctx.font = "800 44px system-ui, -apple-system, sans-serif";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText("1/2", cx, cy + 3);
        }

        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        return tex;
    }

    setEndBadges(badges) {
        this._clearEndBadges();
        this.endBadges = Array.isArray(badges) ? badges.slice() : [];
        const now = performance.now();
        for (const b of this.endBadges) {
            if (b.sq < 0 || b.sq > 63) continue;
            const pos = sqToWorld(b.sq);
            const tex = this._makeEndBadgeTexture(b.type, b.label);
            const mat = new THREE.SpriteMaterial({
                map: tex,
                transparent: true,
                depthTest: false,
                depthWrite: false,
            });
            const sprite = new THREE.Sprite(mat);
            sprite.position.set(pos.x, 1.95, pos.z);
            sprite.scale.set(0.01, 0.01, 1);
            sprite.renderOrder = 20;
            this.endBadgeGroup.add(sprite);
            this.endBadgeSprites.push({ sprite, start: now, duration: 320 });
        }
    }

    syncBoard(boardBytes, animMove = null) {
        for (const a of this.animations) {
            a.mesh.position.copy(a.to);
            a.mesh.rotation.x = 0;
            a.mesh.rotation.z = 0;
            a.mesh.scale.set(1, 1, 1);
        }
        this.animations = [];
        for (const b of this.landBounces) {
            b.mesh.scale.set(1, 1, 1);
        }
        this.landBounces.length = 0;
        const dur = ANIM_DURATIONS[this.animSpeed] ?? 200;

        // If we have an animated move and board is already populated, animate smoothly
        if (animMove && dur > 0 && this.pieceMeshes.some((m) => m !== null)) {
            const fromSq = animMove.from;
            const toSq = animMove.to;
            const movingMesh = this.pieceMeshes[fromSq];
            const capturedMesh = this.pieceMeshes[toSq];

            if (capturedMesh) {
                this.pieceMeshes[toSq] = null;
                this._animateCapturedOut(capturedMesh);
            }

            // En passant capture removal
            if (animMove.kind === 2) {
                const epCapSq = fromSq < toSq ? toSq - 8 : toSq + 8;
                const epMesh = this.pieceMeshes[epCapSq];
                if (epMesh) {
                    this.pieceMeshes[epCapSq] = null;
                    this._animateCapturedOut(epMesh);
                }
            }

            if (movingMesh) {
                const destCode = boardBytes[toSq];
                let finalMesh = movingMesh;
                const promoted = destCode !== movingMesh.userData.pieceCode;
                if (promoted) {
                    this.scene.remove(movingMesh);
                    finalMesh = this.pieceFactory.createPiece(destCode);
                    finalMesh.position.copy(movingMesh.position);
                    this.scene.add(finalMesh);
                }
                this.pieceMeshes[fromSq] = null;
                this.pieceMeshes[toSq] = finalMesh;

                const isKnight = finalMesh.userData.kind === 1;
                this.animations.push({
                    mesh: finalMesh,
                    from: finalMesh.position.clone(),
                    to: sqToWorld(toSq),
                    arc: isKnight ? 1.15 : 0.35,
                    start: performance.now(),
                    duration: dur,
                    promoted,
                });

                // Castling rook animation
                if (animMove.kind === 3 || animMove.kind === 4) {
                    const isWhite = toSq < 16;
                    const rFrom = animMove.kind === 3 ? (isWhite ? 7 : 63) : (isWhite ? 0 : 56);
                    const rTo = animMove.kind === 3 ? (isWhite ? 5 : 61) : (isWhite ? 3 : 59);
                    const rookMesh = this.pieceMeshes[rFrom];
                    if (rookMesh) {
                        this.pieceMeshes[rFrom] = null;
                        this.pieceMeshes[rTo] = rookMesh;
                        this.animations.push({
                            mesh: rookMesh,
                            from: rookMesh.position.clone(),
                            to: sqToWorld(rTo),
                            arc: 0.25,
                            start: performance.now(),
                            duration: dur,
                            promoted: false,
                        });
                    }
                }
                this._refreshActivePieceCache();
                return;
            }
        }

        // Full rebuild
        this._clearEffects();
        for (let sq = 0; sq < 64; sq++) {
            const old = this.pieceMeshes[sq];
            const code = boardBytes[sq];
            if (old && old.userData.pieceCode === code) {
                old.position.copy(sqToWorld(sq));
                old.rotation.x = 0;
                old.rotation.z = 0;
                old.scale.set(1, 1, 1);
                continue;
            }
            if (old) {
                this.scene.remove(old);
                this.pieceMeshes[sq] = null;
            }
            if (code > 0) {
                const mesh = this.pieceFactory.createPiece(code);
                mesh.position.copy(sqToWorld(sq));
                this.scene.add(mesh);
                this.pieceMeshes[sq] = mesh;
            }
        }
        this._refreshActivePieceCache();
    }

    _animateCapturedOut(mesh) {
        if (!this.enableFx || this.animSpeed === "instant") {
            this.scene.remove(mesh);
            return;
        }
        const pos = mesh.position.clone();
        const capColor = mesh.userData.color === 0 ? 0xfacc15 : 0xf43f5e;
        this._spawnShockRing(pos, capColor, 1.75, 320);
        this._spawnBurst(pos, 14, [capColor, 0xf8fafc, 0xfb923c], 0.35);
        this.capturedPopOuts.push({
            mesh,
            start: performance.now(),
            duration: 210,
            startY: pos.y,
        });
    }

    setLastMove(from, to) {
        this.lastMove = from >= 0 && to >= 0 ? { from, to } : null;
        this._refreshLastMove();
    }

    _refreshLastMove() {
        if (!this.highlightLastMove || !this.lastMove) {
            this.lastFromMesh.visible = false;
            this.lastToMesh.visible = false;
            return;
        }
        const p1 = sqToWorld(this.lastMove.from);
        const p2 = sqToWorld(this.lastMove.to);
        this.lastFromMesh.position.set(p1.x, 0.004, p1.z);
        this.lastToMesh.position.set(p2.x, 0.004, p2.z);
        this.lastFromMesh.visible = true;
        this.lastToMesh.visible = true;
    }

    setCheckSquare(sq) {
        this.checkSq = sq;
        if (sq < 0) {
            this.checkMesh.visible = false;
        } else {
            const p = sqToWorld(sq);
            this.checkMesh.position.set(p.x, 0.006, p.z);
            this.checkMesh.visible = true;
        }
    }

    setSelection(sq, legalMoves) {
        this.selectedSq = sq;
        this.legalMoves = legalMoves || [];
        if (sq < 0) {
            this.selectedMesh.visible = false;
        } else {
            const p = sqToWorld(sq);
            this.selectedMesh.position.set(p.x, 0.005, p.z);
            this.selectedMesh.visible = true;
        }
        this._refreshLegalIndicators();
    }

    _refreshLegalIndicators() {
        while (this.legalGroup.children.length > 0) {
            this.legalGroup.children.pop();
        }
        if (!this.showLegalMoves || this.selectedSq < 0) return;

        for (const m of this.legalMoves) {
            const pos = sqToWorld(m.to);
            if (m.capture) {
                const ring = new THREE.Mesh(this.ringGeo, this.ringMat);
                ring.position.set(pos.x, 0.015, pos.z);
                this.legalGroup.add(ring);
            } else {
                const dot = new THREE.Mesh(this.dotGeo, this.dotMat);
                dot.position.set(pos.x, 0.015, pos.z);
                this.legalGroup.add(dot);
            }
        }
    }

    clearAnnotations() {
        this.userHighlights.clear();
        this.userArrows = [];
        this._rebuildUserHighlights();
        this._rebuildArrows();
    }

    _rebuildUserHighlights() {
        while (this.userHighlightGroup.children.length > 0) {
            this.userHighlightGroup.children.pop();
        }
        for (const sq of this.userHighlights) {
            const pos = sqToWorld(sq);
            const mesh = new THREE.Mesh(this.userHighlightGeo, this.userHighlightMat);
            mesh.position.set(pos.x, 0.007, pos.z);
            this.userHighlightGroup.add(mesh);
        }
    }

    _rebuildArrows() {
        while (this.arrowGroup.children.length > 0) {
            const c = this.arrowGroup.children.pop();
            c.geometry?.dispose();
            c.material?.dispose();
        }
        for (const a of this.userArrows) {
            this._addArrowMesh(a.from, a.to, 0xf97316, 0.78);
        }
    }

    _addArrowMesh(fromSq, toSq, colorHex, opacity) {
        const p1 = sqToWorld(fromSq);
        const p2 = sqToWorld(toSq);
        const df = (toSq % 8) - (fromSq % 8);
        const dr = Math.floor(toSq / 8) - Math.floor(fromSq / 8);
        const isKnight = (Math.abs(df) === 1 && Math.abs(dr) === 2) || (Math.abs(df) === 2 && Math.abs(dr) === 1);

        const y = 0.08;
        const mat = new THREE.MeshBasicMaterial({
            color: colorHex,
            transparent: true,
            opacity,
            depthWrite: false,
        });

        if (isKnight) {
            const mid = new THREE.Vector3(
                Math.abs(df) === 2 ? p2.x : p1.x,
                y,
                Math.abs(dr) === 2 ? p2.z : p1.z
            );
            this._buildSegment(new THREE.Vector3(p1.x, y, p1.z), mid, mat, false);
            this._buildSegment(mid, new THREE.Vector3(p2.x, y, p2.z), mat, true);
        } else {
            this._buildSegment(new THREE.Vector3(p1.x, y, p1.z), new THREE.Vector3(p2.x, y, p2.z), mat, true);
        }
    }

    _buildSegment(start, end, mat, withHead) {
        const dir = new THREE.Vector3().subVectors(end, start);
        const len = dir.length();
        if (len < 0.05) return;
        const angle = Math.atan2(dir.x, dir.z);

        const headLen = withHead ? 0.34 : 0;
        const shaftLen = Math.max(0.05, len - headLen);
        const shaftGeo = new THREE.BoxGeometry(0.14, 0.02, shaftLen);
        const shaft = new THREE.Mesh(shaftGeo, mat);
        const midPt = new THREE.Vector3().lerpVectors(start, end, (shaftLen * 0.5) / len);
        shaft.position.copy(midPt);
        shaft.rotation.y = angle;
        this.arrowGroup.add(shaft);

        if (withHead) {
            const shape = new THREE.Shape();
            shape.moveTo(0, 0.22);
            shape.lineTo(-0.2, -0.14);
            shape.lineTo(0.2, -0.14);
            shape.closePath();
            const headGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.02, bevelEnabled: false });
            headGeo.rotateX(Math.PI / 2);
            const head = new THREE.Mesh(headGeo, mat);
            const tipOffset = dir.clone().normalize().multiplyScalar(len - 0.18);
            head.position.copy(start).add(tipOffset);
            head.rotation.y = angle;
            this.arrowGroup.add(head);
        }
    }

    _pointerNDC(ev) {
        const rect = this.renderer.domElement.getBoundingClientRect();
        return new THREE.Vector2(
            ((ev.clientX - rect.left) / rect.width) * 2 - 1,
            -((ev.clientY - rect.top) / rect.height) * 2 + 1
        );
    }

    _raycastSquare(ev) {
        this.raycaster.setFromCamera(this._pointerNDC(ev), this.camera);
        const pieceHits = this.raycaster.intersectObjects(this.activePieceMeshes, true);
        if (pieceHits.length > 0) {
            let obj = pieceHits[0].object;
            while (obj.parent && obj.parent !== this.scene) obj = obj.parent;
            const idx = this.pieceMeshes.indexOf(obj);
            if (idx >= 0) return idx;
        }
        if (this.raycaster.ray.intersectPlane(this.boardPlane, this._tmpVecA)) {
            return worldToSq(this._tmpVecA.x, this._tmpVecA.z);
        }
        return -1;
    }

    _bindEvents() {
        const dom = this.renderer.domElement;
        dom.addEventListener("contextmenu", (e) => e.preventDefault());

        dom.addEventListener("pointerdown", (ev) => {
            if (ev.button === 2) {
                this.rightStartSq = this._raycastSquare(ev);
                return;
            }
            if (ev.button !== 0) return;

            const hitSq = this._raycastSquare(ev);
            if (hitSq < 0) {
                this.clearAnnotations();
                this.setSelection(-1, []);
                return;
            }

            // If clicking a legal move destination while a piece is selected -> move!
            if (this.selectedSq >= 0 && this.legalMoves.some((m) => m.to === hitSq)) {
                const from = this.selectedSq;
                this.clearAnnotations();
                this.setSelection(-1, []);
                this.callbacks.onMoveAttempt(from, hitSq);
                return;
            }

            // Clear user annotations on left click
            if (this.userHighlights.size > 0 || this.userArrows.length > 0) {
                this.userHighlights.clear();
                this.userArrows = [];
                this._rebuildUserHighlights();
                this._rebuildArrows();
            }

            const piece = this.pieceMeshes[hitSq];
            if (piece && this.callbacks.canInteract(piece.userData.color)) {
                this.controls.enabled = false;
                const legal = this.callbacks.getLegalMoves(hitSq);
                this.setSelection(hitSq, legal);

                const worldPos = sqToWorld(hitSq);
                this.dragState = {
                    fromSq: hitSq,
                    mesh: piece,
                    startX: ev.clientX,
                    startY: ev.clientY,
                    isDragging: false,
                    targetPos: new THREE.Vector3(worldPos.x, SELECT_HEIGHT, worldPos.z),
                };
                dom.setPointerCapture(ev.pointerId);
            } else {
                this.setSelection(-1, []);
            }
        });

        dom.addEventListener("pointermove", (ev) => {
            if (!this.dragState) {
                const sq = this._raycastSquare(ev);
                if (sq >= 0 && this.selectedSq >= 0 && this.legalMoves.some((m) => m.to === sq)) {
                    dom.style.cursor = "pointer";
                } else if (sq >= 0 && this.pieceMeshes[sq] && this.callbacks.canInteract(this.pieceMeshes[sq].userData.color)) {
                    dom.style.cursor = "grab";
                } else {
                    dom.style.cursor = "default";
                }
                return;
            }
            const dx = ev.clientX - this.dragState.startX;
            const dy = ev.clientY - this.dragState.startY;
            if (!this.dragState.isDragging && Math.hypot(dx, dy) > 5) {
                this.dragState.isDragging = true;
                this.dragShadow.visible = true;
                dom.style.cursor = "grabbing";
            }
            if (this.dragState.isDragging) {
                this.raycaster.setFromCamera(this._pointerNDC(ev), this.camera);
                if (this.raycaster.ray.intersectPlane(this.dragPlane, this._tmpVecA)) {
                    const cx = THREE.MathUtils.clamp(this._tmpVecA.x, -4.3, 4.3);
                    const cz = THREE.MathUtils.clamp(this._tmpVecA.z, -4.3, 4.3);
                    this.dragState.targetPos.set(cx, LIFT_HEIGHT, cz);

                    const sq = worldToSq(cx, cz);
                    if (sq >= 0 && this.legalMoves.some((m) => m.to === sq)) {
                        const hp = sqToWorld(sq);
                        this.hoverMesh.position.set(hp.x, 0.012, hp.z);
                        this.hoverMesh.visible = true;
                        this.hoverSq = sq;
                    } else {
                        this.hoverMesh.visible = false;
                        this.hoverSq = -1;
                    }
                }
            }
        });

        const endDrag = (ev) => {
            if (ev.button === 2 && this.rightStartSq >= 0) {
                const endSq = this._raycastSquare(ev);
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
            this.dragState = null;
            this.controls.enabled = !this.cameraLocked;
            this.hoverMesh.visible = false;
            this.dragShadow.visible = false;
            dom.style.cursor = "default";
            if (dom.hasPointerCapture(ev.pointerId)) {
                dom.releasePointerCapture(ev.pointerId);
            }

            if (ds.isDragging) {
                const dropSq = this.hoverSq >= 0 ? this.hoverSq : worldToSq(ds.targetPos.x, ds.targetPos.z);
                this.hoverSq = -1;
                if (dropSq >= 0 && dropSq !== ds.fromSq && this.legalMoves.some((m) => m.to === dropSq)) {
                    // Settle dragged mesh onto target square cleanly before move or promotion picker
                    const land = sqToWorld(dropSq);
                    ds.mesh.position.set(land.x, 0, land.z);
                    ds.mesh.rotation.x = 0;
                    ds.mesh.rotation.z = 0;
                    this.clearAnnotations();
                    this.setSelection(-1, []);
                    this.callbacks.onMoveAttempt(ds.fromSq, dropSq);
                    return;
                }
                // Invalid drop: spring back to origin
                const orig = sqToWorld(ds.fromSq);
                this.animations.push({
                    mesh: ds.mesh,
                    from: ds.mesh.position.clone(),
                    to: orig,
                    arc: 0.15,
                    start: performance.now(),
                    duration: 130,
                });
                ds.mesh.rotation.x = 0;
                ds.mesh.rotation.z = 0;
                this.setSelection(-1, []);
            }
        };

        dom.addEventListener("pointerup", endDrag);
        dom.addEventListener("pointercancel", endDrag);
        dom.addEventListener("lostpointercapture", () => {
            if (!this.dragState) return;
            const ds = this.dragState;
            this.dragState = null;
            this.controls.enabled = !this.cameraLocked;
            this.hoverMesh.visible = false;
            this.dragShadow.visible = false;
            dom.style.cursor = "default";
            const orig = sqToWorld(ds.fromSq);
            ds.mesh.position.copy(orig);
            ds.mesh.rotation.x = 0;
            ds.mesh.rotation.z = 0;
        });
    }

    resize() {
        const w = this.container.clientWidth;
        const h = this.container.clientHeight;
        if (!w || !h) return;
        const aspect = w / h;
        this.camera.aspect = aspect;
        const baseFov = 40;
        this.camera.fov = aspect < 1.25
            ? THREE.MathUtils.radToDeg(
                2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(baseFov / 2)) * (1.44 / aspect))
            )
            : baseFov;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(w, h);
    }

    _animateLoop() {
        requestAnimationFrame(() => this._animateLoop());
        if (document.hidden || this.container.classList.contains("hidden")) {
            this._lastFrameTime = 0;
            return;
        }
        const now = performance.now();
        const dt = this._lastFrameTime ? Math.min(0.05, (now - this._lastFrameTime) / 1000) : 0.016;
        this._lastFrameTime = now;

        // Smooth spherical camera orbit / preset transition
        if (this.cameraAnim) {
            const c = this.cameraAnim;
            const t = Math.min(1, (now - c.startTime) / c.duration);
            const ease = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
            const r = THREE.MathUtils.lerp(c.startRadius, c.endRadius, ease);
            const phi = THREE.MathUtils.lerp(c.startPhi, c.endPhi, ease);
            const theta = THREE.MathUtils.lerp(c.startTheta, c.endTheta, ease);
            this._tmpSphericalA.set(r, phi, theta);
            this.camera.position.setFromSpherical(this._tmpSphericalA);
            this.camera.lookAt(this.controls.target);
            if (t >= 1) {
                this.cameraAnim = null;
                this.controls.update();
            }
        } else {
            this.controls.update();
        }

        // Smooth piece drag lift + velocity tilt
        if (this.dragState) {
            const m = this.dragState.mesh;
            const prevX = m.position.x;
            const prevZ = m.position.z;
            m.position.lerp(this.dragState.targetPos, 0.38);
            const vx = m.position.x - prevX;
            const vz = m.position.z - prevZ;
            m.rotation.z = THREE.MathUtils.clamp(-vx * 0.48, -0.24, 0.24);
            m.rotation.x = THREE.MathUtils.clamp(vz * 0.48, -0.24, 0.24);
            if (this.dragShadow.visible) {
                this.dragShadow.position.set(m.position.x, 0.01, m.position.z);
            }
        } else {
            // Subtle breathing hover lift for click-selected piece
            const bob = Math.sin(now * 0.0055) * 0.032;
            for (let sq = 0; sq < 64; sq++) {
                const m = this.pieceMeshes[sq];
                if (!m) continue;
                const isAnimating = this.animations.some((a) => a.mesh === m);
                if (isAnimating) continue;
                const targetY = sq === this.selectedSq ? SELECT_HEIGHT + bob : 0;
                m.position.y += (targetY - m.position.y) * 0.26;
                m.rotation.x *= 0.8;
                m.rotation.z *= 0.8;
            }
        }

        // Active piece move animations
        for (let i = this.animations.length - 1; i >= 0; i--) {
            const a = this.animations[i];
            const t = Math.min(1, (now - a.start) / a.duration);
            const ease = 1 - Math.pow(1 - t, 3);
            a.mesh.position.lerpVectors(a.from, a.to, ease);
            a.mesh.position.y += Math.sin(t * Math.PI) * a.arc;
            if (t >= 1) {
                a.mesh.position.copy(a.to);
                a.mesh.rotation.x = 0;
                a.mesh.rotation.z = 0;
                if (this.enableFx) {
                    this.landBounces.push({ mesh: a.mesh, start: now, duration: a.promoted ? 180 : 100 });
                    if (a.promoted) {
                        this._spawnShockRing(a.to, 0xfacc15, 2.0, 420);
                        this._spawnBurst(a.to, 12, [0xfacc15, 0xfef08a], 0.5);
                    }
                }
                this.animations.splice(i, 1);
            }
        }

        // Subtle squash-and-settle landing bounce
        for (let i = this.landBounces.length - 1; i >= 0; i--) {
            const b = this.landBounces[i];
            const t = Math.min(1, (now - b.start) / b.duration);
            const s = Math.sin(t * Math.PI);
            b.mesh.scale.set(1 + s * 0.07, 1 - s * 0.12, 1 + s * 0.07);
            if (t >= 1) {
                b.mesh.scale.set(1, 1, 1);
                this.landBounces.splice(i, 1);
            }
        }

        // Captured pieces pop-out shrink & spin
        for (let i = this.capturedPopOuts.length - 1; i >= 0; i--) {
            const c = this.capturedPopOuts[i];
            const t = Math.min(1, (now - c.start) / c.duration);
            const s = Math.max(0.01, 1 - t * t);
            c.mesh.scale.setScalar(s);
            c.mesh.position.y = c.startY + t * 0.85;
            c.mesh.rotation.y += dt * 11;
            if (t >= 1) {
                this.scene.remove(c.mesh);
                this.capturedPopOuts.splice(i, 1);
            }
        }

        // Particle burst physics
        for (let i = this.particles.length - 1; i >= 0; i--) {
            const p = this.particles[i];
            const t = Math.min(1, (now - p.start) / p.duration);
            p.vy -= 11.5 * dt;
            p.mesh.position.x += p.vx * dt;
            p.mesh.position.y = Math.max(0.03, p.mesh.position.y + p.vy * dt);
            p.mesh.position.z += p.vz * dt;
            p.mesh.rotation.x += dt * 7;
            p.mesh.rotation.y += dt * 9;
            p.mesh.scale.setScalar(1 - t * 0.7);
            p.mesh.material.opacity = 1 - t;
            if (t >= 1) {
                this.fxGroup.remove(p.mesh);
                p.mesh.material.dispose();
                this.particles.splice(i, 1);
            }
        }

        // Expanding shockwave rings
        for (let i = this.shockRings.length - 1; i >= 0; i--) {
            const r = this.shockRings[i];
            const t = Math.min(1, (now - r.start) / r.duration);
            const ease = 1 - Math.pow(1 - t, 2);
            r.mesh.scale.setScalar(0.5 + ease * r.maxScale);
            r.mesh.material.opacity = (1 - t) * 0.85;
            if (t >= 1) {
                this.fxGroup.remove(r.mesh);
                r.mesh.material.dispose();
                this.shockRings.splice(i, 1);
            }
        }

        // Pulse check highlight & subtle alert scale
        if (this.checkMesh.visible) {
            this.checkMat.opacity = 0.42 + 0.3 * Math.sin(now * 0.0085);
            const pulseScale = 1 + 0.04 * Math.sin(now * 0.0085);
            this.checkMesh.scale.set(pulseScale, 1, pulseScale);
        }

        // Pop-in animation for 3D King game-end badges
        for (let i = this.endBadgeSprites.length - 1; i >= 0; i--) {
            const b = this.endBadgeSprites[i];
            const t = Math.min(1, (now - b.start) / b.duration);
            const s = t < 1 ? 1.18 * (1 - Math.pow(1 - t, 3)) * (1 + 0.12 * Math.sin(t * Math.PI)) : 1.18;
            b.sprite.scale.set(s, s, 1);
            if (t >= 1) {
                this.endBadgeSprites.splice(i, 1);
            }
        }

        this.renderer.render(this.scene, this.camera);
    }
}
