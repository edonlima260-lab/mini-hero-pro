import * as THREE from 'three';

export type Ue5ProceduralSurfaceKind =
  | 'asphalt'
  | 'concrete'
  | 'brick'
  | 'favela_brick'
  | 'roof'
  | 'brushed_metal'
  | 'architectural_glass'
  | 'alpine_snow';

export interface ProceduralCanvasPbrSet {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

const _surfaceCache = new Map<string, ProceduralCanvasPbrSet>();

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function finalizeCanvasTex(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  repeatX: number,
  repeatY: number,
  anisotropy: number,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = Math.max(1, Math.min(16, anisotropy));
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates paired procedural <canvas> Diffuse (sRGB), Roughness (Linear), and Bump (Linear)
 * texture maps so every 3D surface exhibits physical micro-variation, wear, seams, and relief
 * instead of flat smooth plastic. Cached per surface kind for zero runtime allocation.
 */
export function getUe5ProceduralCanvasMaps(
  kind: Ue5ProceduralSurfaceKind,
  anisotropy = 8,
  repeatX = 1,
  repeatY = 1,
): ProceduralCanvasPbrSet {
  const key = `${kind}_${repeatX}x${repeatY}`;
  const cached = _surfaceCache.get(key);
  if (cached) return cached;

  const isMobileMat =
    typeof window !== 'undefined' &&
    (Boolean(window.matchMedia?.('(pointer:coarse)').matches) ||
      /Android|iPhone|iPad|iPod/i.test(navigator.userAgent || ''));
  const size = isMobileMat ? 128 : 256;
  const diffCanvas = document.createElement('canvas');
  const roughCanvas = document.createElement('canvas');
  const bumpCanvas = document.createElement('canvas');
  diffCanvas.width = diffCanvas.height = size;
  roughCanvas.width = roughCanvas.height = size;
  bumpCanvas.width = bumpCanvas.height = size;

  const dCtx = diffCanvas.getContext('2d')!;
  const rCtx = roughCanvas.getContext('2d')!;
  const bCtx = bumpCanvas.getContext('2d')!;

  const rand = mulberry32(
    kind === 'asphalt'
      ? 104729
      : kind === 'concrete'
        ? 224737
        : kind === 'brick'
          ? 350377
          : kind === 'favela_brick'
            ? 479909
            : kind === 'roof'
              ? 611953
              : kind === 'brushed_metal'
                ? 746773
                : kind === 'architectural_glass'
                  ? 882377
                  : 991949,
  );

  if (kind === 'asphalt') {
    dCtx.fillStyle = '#3c4048';
    dCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#c8c8c8';
    rCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);

    // Weathered rubber tire wear tracks (slightly smoother & darker roughness pockets)
    for (let i = 0; i < 6; i++) {
      const tx = 28 + i * 38;
      const g = rCtx.createLinearGradient(tx - 16, 0, tx + 16, 0);
      g.addColorStop(0, 'rgba(200,200,200,0)');
      g.addColorStop(0.5, 'rgba(118,118,118,0.48)');
      g.addColorStop(1, 'rgba(200,200,200,0)');
      rCtx.fillStyle = g;
      rCtx.fillRect(tx - 16, 0, 32, size);
    }

    // Crushed granite aggregate stones & porous cavities
    for (let i = 0; i < 3600; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 0.7 + rand() * 1.9;
      const tone = 44 + Math.floor(rand() * 58);
      dCtx.fillStyle = `rgb(${tone},${tone + 2},${tone + 6})`;
      dCtx.fillRect(x, y, r, r);

      const rv = 152 + Math.floor(rand() * 94);
      rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rCtx.fillRect(x, y, r, r);

      const bv = 72 + Math.floor(rand() * 145);
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(x, y, r, r);
    }

    // Sealed tar hairline cracks (glossy dark tar in roughness, recessed groove in bump)
    for (let c = 0; c < 4; c++) {
      let cx = rand() * size;
      let cy = rand() * size;
      dCtx.strokeStyle = 'rgba(22, 24, 29, 0.72)';
      rCtx.strokeStyle = 'rgba(72, 72, 72, 0.85)';
      bCtx.strokeStyle = 'rgba(28, 28, 28, 0.9)';
      dCtx.lineWidth = rCtx.lineWidth = bCtx.lineWidth = 1.4;
      dCtx.beginPath();
      rCtx.beginPath();
      bCtx.beginPath();
      dCtx.moveTo(cx, cy);
      rCtx.moveTo(cx, cy);
      bCtx.moveTo(cx, cy);
      for (let s = 0; s < 10; s++) {
        cx += (rand() - 0.5) * 32;
        cy += 12 + rand() * 22;
        dCtx.lineTo(cx, cy);
        rCtx.lineTo(cx, cy);
        bCtx.lineTo(cx, cy);
      }
      dCtx.stroke();
      rCtx.stroke();
      bCtx.stroke();
    }
  } else if (kind === 'concrete') {
    dCtx.fillStyle = '#c8c6c0';
    dCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#cfcfcf';
    rCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#848484';
    bCtx.fillRect(0, 0, size, size);

    // Architectural formwork panel seams & tie-rod dimples
    dCtx.strokeStyle = 'rgba(74, 78, 84, 0.28)';
    bCtx.strokeStyle = 'rgba(42, 42, 42, 0.65)';
    rCtx.strokeStyle = 'rgba(235, 235, 235, 0.55)';
    dCtx.lineWidth = bCtx.lineWidth = rCtx.lineWidth = 2;
    for (let y = 64; y < size; y += 64) {
      dCtx.beginPath();
      dCtx.moveTo(0, y);
      dCtx.lineTo(size, y);
      dCtx.stroke();
      bCtx.beginPath();
      bCtx.moveTo(0, y);
      bCtx.lineTo(size, y);
      bCtx.stroke();
      rCtx.beginPath();
      rCtx.moveTo(0, y);
      rCtx.lineTo(size, y);
      rCtx.stroke();
    }

    // Organic moisture mottling & mineral variation
    for (let i = 0; i < 42; i++) {
      const px = rand() * size;
      const py = rand() * size;
      const rad = 14 + rand() * 34;
      const dark = rand() > 0.48;
      const dg = dCtx.createRadialGradient(px, py, 2, px, py, rad);
      dg.addColorStop(0, dark ? 'rgba(130, 128, 122, 0.22)' : 'rgba(225, 224, 218, 0.18)');
      dg.addColorStop(1, 'rgba(180, 180, 180, 0)');
      dCtx.fillStyle = dg;
      dCtx.fillRect(px - rad, py - rad, rad * 2, rad * 2);

      const rg = rCtx.createRadialGradient(px, py, 2, px, py, rad);
      rg.addColorStop(0, dark ? 'rgba(148, 148, 148, 0.34)' : 'rgba(238, 238, 238, 0.28)');
      rg.addColorStop(1, 'rgba(200, 200, 200, 0)');
      rCtx.fillStyle = rg;
      rCtx.fillRect(px - rad, py - rad, rad * 2, rad * 2);
    }

    // Concrete air pores & trowel micro-grain
    for (let i = 0; i < 2400; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const w = 1 + rand() * 1.8;
      const v = 165 + Math.floor(rand() * 56);
      dCtx.fillStyle = `rgb(${v},${v - 2},${v - 6})`;
      dCtx.fillRect(x, y, w, w);
      const bv = 92 + Math.floor(rand() * 92);
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(x, y, w, w);
      const rv = 172 + Math.floor(rand() * 74);
      rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rCtx.fillRect(x, y, w, w);
    }
  } else if (kind === 'brick' || kind === 'favela_brick') {
    const isFavela = kind === 'favela_brick';
    dCtx.fillStyle = isFavela ? '#8b7d70' : '#9c958c'; // mortar bed
    dCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#efefef'; // chalky high-roughness mortar
    rCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#2d2d2d'; // deeply recessed mortar joints
    bCtx.fillRect(0, 0, size, size);

    const rows = 8;
    const cols = 4;
    const rowH = size / rows;
    const colW = size / cols;
    const mortar = isFavela ? 4 : 3;

    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * (colW * 0.5);
      for (let c = -1; c <= cols; c++) {
        const bx = c * colW + offset + mortar * 0.5;
        const by = r * rowH + mortar * 0.5;
        const bw = colW - mortar;
        const bh = rowH - mortar;

        const hueShift = (rand() - 0.5) * 32;
        const br = Math.min(255, Math.max(85, Math.round((isFavela ? 168 : 156) + hueShift)));
        const bg = Math.min(255, Math.max(55, Math.round((isFavela ? 88 : 92) + hueShift * 0.6)));
        const bb = Math.min(255, Math.max(40, Math.round((isFavela ? 58 : 74) + hueShift * 0.4)));
        dCtx.fillStyle = `rgb(${br},${bg},${bb})`;
        dCtx.fillRect(bx, by, bw, bh);

        // Kiln-fired clay has lower roughness than chalky mortar, varying brick-to-brick
        const rv = 148 + Math.floor(rand() * 64);
        rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
        rCtx.fillRect(bx, by, bw, bh);

        // Raised brick face in bump map
        const bv = 175 + Math.floor(rand() * 58);
        bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
        bCtx.fillRect(bx + 1, by + 1, bw - 2, bh - 2);
      }
    }

    // Weathered pitting & dust grain across bricks
    for (let i = 0; i < 1800; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const s = 1 + rand() * 2;
      const dark = rand() > 0.5;
      dCtx.fillStyle = dark ? 'rgba(38,24,18,0.18)' : 'rgba(235,215,195,0.12)';
      dCtx.fillRect(x, y, s, s);
      bCtx.fillStyle = dark ? 'rgba(60,60,60,0.34)' : 'rgba(235,235,235,0.28)';
      bCtx.fillRect(x, y, s, s);
    }
  } else if (kind === 'roof') {
    dCtx.fillStyle = '#9a543c';
    dCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#c4c4c4';
    rCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#707070';
    bCtx.fillRect(0, 0, size, size);

    // Terracotta barrel tiles / ribbed roofing with rain-washed roughness contrast
    const cols = 8;
    const rows = 6;
    const cw = size / cols;
    const rh = size / rows;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const x = c * cw;
        const y = r * rh;
        const shade = (rand() - 0.5) * 28;
        const dg = dCtx.createLinearGradient(x, y, x + cw, y);
        dg.addColorStop(0, `rgb(${112 + shade}, ${58 + shade * 0.5}, ${40 + shade * 0.4})`);
        dg.addColorStop(0.5, `rgb(${176 + shade}, ${94 + shade * 0.5}, ${66 + shade * 0.4})`);
        dg.addColorStop(1, `rgb(${102 + shade}, ${52 + shade * 0.5}, ${36 + shade * 0.4})`);
        dCtx.fillStyle = dg;
        dCtx.fillRect(x, y, cw, rh - 2);

        const bg = bCtx.createLinearGradient(x, y, x + cw, y);
        bg.addColorStop(0, '#383838');
        bg.addColorStop(0.5, '#e8e8e8');
        bg.addColorStop(1, '#383838');
        bCtx.fillStyle = bg;
        bCtx.fillRect(x, y, cw, rh - 2);

        const rv = 152 + Math.floor(rand() * 68);
        rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
        rCtx.fillRect(x, y, cw, rh - 2);
      }
    }
  } else if (kind === 'brushed_metal') {
    dCtx.fillStyle = '#8e9aa8';
    dCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#686868';
    rCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);

    // Directional anisotropic brushed grain + machined panel joints + oil smudges
    for (let y = 0; y < size; y++) {
      const streak = Math.floor(126 + (rand() - 0.5) * 34);
      dCtx.fillStyle = `rgb(${streak},${streak + 6},${streak + 14})`;
      dCtx.fillRect(0, y, size, 1);

      const rv = 72 + Math.floor(rand() * 58);
      rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
      rCtx.fillRect(0, y, size, 1);

      const bv = 112 + Math.floor(rand() * 36);
      bCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
      bCtx.fillRect(0, y, size, 1);
    }

    // Machined seams and rivets
    dCtx.strokeStyle = 'rgba(32, 40, 50, 0.55)';
    bCtx.strokeStyle = 'rgba(24, 24, 24, 0.85)';
    rCtx.strokeStyle = 'rgba(210, 210, 210, 0.72)';
    dCtx.lineWidth = bCtx.lineWidth = rCtx.lineWidth = 2;
    for (let p = 64; p < size; p += 128) {
      dCtx.beginPath();
      dCtx.moveTo(0, p);
      dCtx.lineTo(size, p);
      dCtx.moveTo(p, 0);
      dCtx.lineTo(p, size);
      dCtx.stroke();
      bCtx.beginPath();
      bCtx.moveTo(0, p);
      bCtx.lineTo(size, p);
      bCtx.moveTo(p, 0);
      bCtx.lineTo(p, size);
      bCtx.stroke();
      rCtx.beginPath();
      rCtx.moveTo(0, p);
      rCtx.lineTo(size, p);
      rCtx.moveTo(p, 0);
      rCtx.lineTo(p, size);
      rCtx.stroke();
    }
  } else if (kind === 'architectural_glass') {
    dCtx.fillStyle = '#243b52';
    dCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#262626'; // crisp mirror-like glass panes
    rCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);

    // Subtle rain-dried mineral streaks & metallic window mullions
    for (let i = 0; i < 18; i++) {
      const px = rand() * size;
      const py = rand() * size;
      const rad = 18 + rand() * 36;
      const rg = rCtx.createRadialGradient(px, py, 2, px, py, rad);
      rg.addColorStop(0, 'rgba(98, 98, 98, 0.36)');
      rg.addColorStop(1, 'rgba(38, 38, 38, 0)');
      rCtx.fillStyle = rg;
      rCtx.fillRect(px - rad, py - rad, rad * 2, rad * 2);
    }

    // Recessed aluminum mullions (matte metallic frame vs glossy glass)
    dCtx.fillStyle = '#141c26';
    rCtx.fillStyle = '#a8a8a8';
    bCtx.fillStyle = '#e0e0e0';
    for (let p = 0; p < size; p += 64) {
      dCtx.fillRect(p, 0, 5, size);
      dCtx.fillRect(0, p, size, 5);
      rCtx.fillRect(p, 0, 5, size);
      rCtx.fillRect(0, p, size, 5);
      bCtx.fillRect(p, 0, 5, size);
      bCtx.fillRect(0, p, size, 5);
    }
  } else {
    // alpine_snow — sparkling crystalline packed snow with varied icy/powdery roughness
    dCtx.fillStyle = '#c4d5e8';
    dCtx.fillRect(0, 0, size, size);
    rCtx.fillStyle = '#b8b8b8';
    rCtx.fillRect(0, 0, size, size);
    bCtx.fillStyle = '#808080';
    bCtx.fillRect(0, 0, size, size);

    for (let i = 0; i < 32; i++) {
      const px = rand() * size;
      const py = rand() * size;
      const rad = 18 + rand() * 44;
      const icy = rand() > 0.52;
      const dg = dCtx.createRadialGradient(px, py, 2, px, py, rad);
      dg.addColorStop(0, icy ? 'rgba(238,246,255,0.52)' : 'rgba(148,172,202,0.34)');
      dg.addColorStop(1, 'rgba(196,213,232,0)');
      dCtx.fillStyle = dg;
      dCtx.fillRect(px - rad, py - rad, rad * 2, rad * 2);

      const rg = rCtx.createRadialGradient(px, py, 2, px, py, rad);
      rg.addColorStop(0, icy ? 'rgba(84,84,84,0.55)' : 'rgba(222,222,222,0.45)');
      rg.addColorStop(1, 'rgba(184,184,184,0)');
      rCtx.fillStyle = rg;
      rCtx.fillRect(px - rad, py - rad, rad * 2, rad * 2);

      const bg = bCtx.createRadialGradient(px, py, 2, px, py, rad);
      bg.addColorStop(0, icy ? 'rgba(218,218,218,0.46)' : 'rgba(68,68,68,0.42)');
      bg.addColorStop(1, 'rgba(128,128,128,0)');
      bCtx.fillStyle = bg;
      bCtx.fillRect(px - rad, py - rad, rad * 2, rad * 2);
    }

    // Specular ice crystal glints
    for (let i = 0; i < 1600; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const glint = rand() > 0.84;
      dCtx.fillStyle = glint ? 'rgba(255,255,255,0.68)' : 'rgba(145,172,204,0.22)';
      dCtx.fillRect(x, y, 2, 2);
      rCtx.fillStyle = glint ? '#282828' : '#d6d6d6';
      rCtx.fillRect(x, y, 2, 2);
      bCtx.fillStyle = glint ? '#d8d8d8' : '#646464';
      bCtx.fillRect(x, y, 2, 2);
    }
  }

  const result: ProceduralCanvasPbrSet = {
    map: finalizeCanvasTex(diffCanvas, true, repeatX, repeatY, anisotropy),
    roughnessMap: finalizeCanvasTex(roughCanvas, false, repeatX, repeatY, anisotropy),
    bumpMap: finalizeCanvasTex(bumpCanvas, false, repeatX, repeatY, anisotropy),
  };
  _surfaceCache.set(key, result);
  return result;
}

/**
 * Creates a calibrated photorealistic THREE.MeshStandardMaterial combining procedural <canvas>
 * Diffuse, Roughness & Bump maps with crisp PBR environment reflections and ultra-fast GPU shading.
 */
export function createUe5PhysicalMaterial(
  surface: Ue5ProceduralSurfaceKind,
  overrides: THREE.MeshPhysicalMaterialParameters = {},
  anisotropy = 8,
  repeatX = 1,
  repeatY = 1,
): THREE.MeshStandardMaterial {
  const pbr = getUe5ProceduralCanvasMaps(surface, anisotropy, repeatX, repeatY);

  const defaults: Record<Ue5ProceduralSurfaceKind, THREE.MeshStandardMaterialParameters> = {
    asphalt: {
      roughness: 0.92,
      metalness: 0.06,
      bumpScale: 0.042,
      envMapIntensity: 0.96,
    },
    concrete: {
      roughness: 0.9,
      metalness: 0.04,
      bumpScale: 0.036,
      envMapIntensity: 0.82,
    },
    brick: {
      roughness: 0.9,
      metalness: 0.03,
      bumpScale: 0.055,
      envMapIntensity: 0.78,
    },
    favela_brick: {
      roughness: 0.92,
      metalness: 0.03,
      bumpScale: 0.062,
      envMapIntensity: 0.74,
    },
    roof: {
      roughness: 0.86,
      metalness: 0.06,
      bumpScale: 0.052,
      envMapIntensity: 0.86,
    },
    brushed_metal: {
      roughness: 0.62,
      metalness: 0.92,
      bumpScale: 0.028,
      envMapIntensity: 1.52,
    },
    architectural_glass: {
      roughness: 0.14,
      metalness: 0.86,
      bumpScale: 0.018,
      envMapIntensity: 1.72,
    },
    alpine_snow: {
      roughness: 0.8,
      metalness: 0.02,
      bumpScale: 0.045,
      envMapIntensity: 1.08,
    },
  };

  // Strip MeshPhysicalMaterial-only keys so MeshStandardMaterial avoids unknown-property warnings
  // while cutting fragment shader complexity by ~50% across every building, road, and roof!
  const {
    clearcoat: _cc,
    clearcoatRoughness: _ccr,
    clearcoatMap: _ccm,
    clearcoatNormalMap: _ccnm,
    clearcoatNormalScale: _ccns,
    clearcoatRoughnessMap: _ccrm,
    sheen: _sh,
    sheenColor: _shc,
    sheenColorMap: _shcm,
    sheenRoughness: _shr,
    sheenRoughnessMap: _shrm,
    ior: _ior,
    reflectivity: _ref,
    iridescence: _iri,
    iridescenceIOR: _irior,
    iridescenceThicknessRange: _iritr,
    specularIntensity: _si,
    specularColor: _sc,
    transmission: _tr,
    thickness: _th,
    attenuationDistance: _ad,
    attenuationColor: _ac,
    anisotropy: _an,
    anisotropyRotation: _anr,
    ...standardOverrides
  } = overrides;

  return new THREE.MeshStandardMaterial({
    map: standardOverrides.map ?? pbr.map,
    roughnessMap: standardOverrides.roughnessMap ?? pbr.roughnessMap,
    bumpMap: standardOverrides.bumpMap ?? pbr.bumpMap,
    ...defaults[surface],
    ...standardOverrides,
  });
}
