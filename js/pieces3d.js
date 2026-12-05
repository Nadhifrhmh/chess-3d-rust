import * as THREE from "three";

export const PIECE_THEMES = {
    classic: {
        name: "Classic Ivory & Walnut",
        white: { color: 0xf4ebd9, roughness: 0.28, metalness: 0.04, clearcoat: 0.35 },
        black: { color: 0x3b261d, roughness: 0.32, metalness: 0.05, clearcoat: 0.3 },
        felt: 0x1b5e3a,
    },
    boxwood: {
        name: "Boxwood & Ebony",
        white: { color: 0xe2c088, roughness: 0.36, metalness: 0.02, clearcoat: 0.2 },
        black: { color: 0x1e1e22, roughness: 0.3, metalness: 0.06, clearcoat: 0.3 },
        felt: 0x7f1d1d,
    },
    marble: {
        name: "Carrara Marble",
        white: { color: 0xf0f4f8, roughness: 0.16, metalness: 0.05, clearcoat: 0.65 },
        black: { color: 0x2c333f, roughness: 0.18, metalness: 0.08, clearcoat: 0.6 },
        felt: 0x1e3a8a,
    },
    obsidian: {
        name: "Pearl & Obsidian",
        white: { color: 0xe6e8f0, roughness: 0.18, metalness: 0.15, clearcoat: 0.55 },
        black: { color: 0x14171f, roughness: 0.22, metalness: 0.35, clearcoat: 0.5 },
        felt: 0xb45309,
    },
};

function latheFromPoints(pts, segments = 28) {
    const vecs = pts.map(([r, y]) => new THREE.Vector2(r, y));
    const geom = new THREE.LatheGeometry(vecs, segments);
    geom.computeVertexNormals();
    return geom;
}

function buildPawnGeo() {
    const body = latheFromPoints([
        [0.0, 0.0],
        [0.32, 0.0],
        [0.32, 0.06],
        [0.27, 0.11],
        [0.29, 0.15],
        [0.21, 0.2],
        [0.14, 0.38],
        [0.11, 0.52],
        [0.17, 0.56],
        [0.16, 0.6],
        [0.1, 0.62],
        [0.15, 0.72],
        [0.13, 0.81],
        [0.05, 0.86],
        [0.0, 0.87],
    ]);
    return [body];
}

function buildRookGeo() {
    const base = latheFromPoints([
        [0.0, 0.0],
        [0.35, 0.0],
        [0.35, 0.07],
        [0.29, 0.13],
        [0.31, 0.18],
        [0.22, 0.24],
        [0.19, 0.64],
        [0.25, 0.7],
        [0.27, 0.76],
        [0.27, 0.92],
        [0.18, 0.92],
        [0.18, 0.84],
        [0.0, 0.84],
    ]);
    const parts = [base];
    // 6 battlements around the crown
    const merlon = new THREE.BoxGeometry(0.11, 0.11, 0.08);
    for (let i = 0; i < 6; i++) {
        const angle = (i / 6) * Math.PI * 2;
        const m = merlon.clone();
        m.rotateY(-angle);
        m.translate(Math.cos(angle) * 0.225, 0.96, Math.sin(angle) * 0.225);
        parts.push(m);
    }
    return parts;
}

function buildKnightGeo() {
    const pedestal = latheFromPoints([
        [0.0, 0.0],
        [0.35, 0.0],
        [0.35, 0.07],
        [0.29, 0.13],
        [0.31, 0.18],
        [0.23, 0.24],
        [0.23, 0.28],
        [0.0, 0.28],
    ]);

    // Sculpted horse silhouette extruded in Z then centered
    const shape = new THREE.Shape();
    shape.moveTo(-0.18, 0.26);
    shape.lineTo(0.16, 0.26);
    shape.bezierCurveTo(0.2, 0.44, 0.15, 0.62, 0.06, 0.74);
    shape.lineTo(0.23, 0.66); // muzzle bottom
    shape.lineTo(0.26, 0.74); // nose tip
    shape.lineTo(0.11, 0.88); // bridge of nose
    shape.lineTo(0.08, 1.02); // ear front
    shape.lineTo(0.01, 0.95); // ear notch
    shape.lineTo(-0.04, 1.03); // ear back
    shape.bezierCurveTo(-0.19, 0.92, -0.24, 0.65, -0.18, 0.26);

    const head = new THREE.ExtrudeGeometry(shape, {
        depth: 0.2,
        bevelEnabled: true,
        bevelThickness: 0.04,
        bevelSize: 0.035,
        bevelSegments: 3,
    });
    head.translate(0, 0, -0.1);
    // Rotate so horse faces +Z (toward opponent for White)
    head.rotateY(-Math.PI / 2);
    head.computeVertexNormals();

    return [pedestal, head];
}

function buildBishopGeo() {
    const body = latheFromPoints([
        [0.0, 0.0],
        [0.34, 0.0],
        [0.34, 0.07],
        [0.28, 0.12],
        [0.3, 0.17],
        [0.2, 0.23],
        [0.14, 0.56],
        [0.12, 0.66],
        [0.19, 0.7],
        [0.18, 0.74],
        [0.11, 0.77],
        [0.18, 0.9],
        [0.14, 1.04],
        [0.05, 1.12],
        [0.0, 1.14],
    ]);
    const finial = new THREE.SphereGeometry(0.055, 16, 12);
    finial.translate(0, 1.18, 0);
    return [body, finial];
}

function buildQueenGeo() {
    const body = latheFromPoints([
        [0.0, 0.0],
        [0.37, 0.0],
        [0.37, 0.07],
        [0.31, 0.13],
        [0.33, 0.18],
        [0.22, 0.25],
        [0.15, 0.66],
        [0.13, 0.78],
        [0.22, 0.83],
        [0.21, 0.87],
        [0.14, 0.9],
        [0.24, 1.14],
        [0.16, 1.17],
        [0.09, 1.24],
        [0.0, 1.25],
    ]);
    const parts = [body];
    // Coronet pearls
    const pearl = new THREE.SphereGeometry(0.042, 12, 10);
    for (let i = 0; i < 8; i++) {
        const angle = (i / 8) * Math.PI * 2;
        const p = pearl.clone();
        p.translate(Math.cos(angle) * 0.2, 1.17, Math.sin(angle) * 0.2);
        parts.push(p);
    }
    const topOrb = new THREE.SphereGeometry(0.065, 16, 12);
    topOrb.translate(0, 1.3, 0);
    parts.push(topOrb);
    return parts;
}

function buildKingGeo() {
    const body = latheFromPoints([
        [0.0, 0.0],
        [0.38, 0.0],
        [0.38, 0.07],
        [0.32, 0.13],
        [0.34, 0.19],
        [0.23, 0.26],
        [0.16, 0.7],
        [0.14, 0.84],
        [0.23, 0.89],
        [0.22, 0.94],
        [0.15, 0.97],
        [0.23, 1.2],
        [0.15, 1.25],
        [0.06, 1.28],
        [0.0, 1.29],
    ]);
    const vBar = new THREE.BoxGeometry(0.065, 0.22, 0.065);
    vBar.translate(0, 1.38, 0);
    const hBar = new THREE.BoxGeometry(0.17, 0.06, 0.065);
    hBar.translate(0, 1.41, 0);
    return [body, vBar, hBar];
}

export class PieceFactory {
    constructor() {
        this.geometries = [
            buildPawnGeo(),
            buildKnightGeo(),
            buildBishopGeo(),
            buildRookGeo(),
            buildQueenGeo(),
            buildKingGeo(),
        ];
        this.feltGeo = new THREE.CylinderGeometry(0.32, 0.33, 0.015, 24);
        this.feltGeo.translate(0, 0.008, 0);
        this.materials = {};
        this.themeKey = "classic";
        this._buildMaterials("classic");
    }

    _buildMaterials(themeKey) {
        const theme = PIECE_THEMES[themeKey] || PIECE_THEMES.classic;
        this.themeKey = themeKey;
        if (this.materials.white) this.materials.white.dispose();
        if (this.materials.black) this.materials.black.dispose();
        if (this.materials.felt) this.materials.felt.dispose();

        this.materials.white = new THREE.MeshPhysicalMaterial({
            color: theme.white.color,
            roughness: theme.white.roughness,
            metalness: theme.white.metalness,
            clearcoat: theme.white.clearcoat,
            clearcoatRoughness: 0.25,
        });
        this.materials.black = new THREE.MeshPhysicalMaterial({
            color: theme.black.color,
            roughness: theme.black.roughness,
            metalness: theme.black.metalness,
            clearcoat: theme.black.clearcoat,
            clearcoatRoughness: 0.25,
        });
        this.materials.felt = new THREE.MeshStandardMaterial({
            color: theme.felt,
            roughness: 0.9,
            metalness: 0.0,
        });
    }

    setTheme(themeKey) {
        this._buildMaterials(themeKey);
    }

    createPiece(pieceCode) {
        // pieceCode: 1..6 = White P..K, 7..12 = Black P..K
        const zeroBased = pieceCode - 1;
        const color = zeroBased < 6 ? 0 : 1;
        const kind = zeroBased % 6;
        const mat = color === 0 ? this.materials.white : this.materials.black;

        const group = new THREE.Group();
        group.userData = { pieceCode, color, kind };

        for (const geo of this.geometries[kind]) {
            const mesh = new THREE.Mesh(geo, mat);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            group.add(mesh);
        }

        const felt = new THREE.Mesh(this.feltGeo, this.materials.felt);
        felt.receiveShadow = true;
        group.add(felt);

        // White Knight faces -Z (toward rank 8), Black Knight faces +Z (toward rank 1)
        if (kind === 1) {
            group.rotation.y = color === 0 ? Math.PI : 0;
        }

        return group;
    }

    updateGroupMaterials(group) {
        const color = group.userData.color;
        const mat = color === 0 ? this.materials.white : this.materials.black;
        for (let i = 0; i < group.children.length; i++) {
            const child = group.children[i];
            if (child.geometry === this.feltGeo) {
                child.material = this.materials.felt;
            } else {
                child.material = mat;
            }
        }
    }
}
