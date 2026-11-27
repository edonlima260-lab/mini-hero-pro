import * as THREE from 'three';
import type { BakedUnityCharacterMaps } from './unityCharacterBaker';

/** Shared live weather uniform driven by GameEngine so characters glisten realistically in rain */
export const unityCharacterWeatherUniforms = {
  uRainWetness: { value: 0.0 },
};

/**
 * Unity 6 (HDRP 17 / URP 17) Adaptive Probe Volume (APV) + Physically-Based Sky Reflection Probe (PMREM)
 * Delivers authentic Unity 6 global illumination & specular reflections at zero per-frame GPU cost:
 * - Physical Rayleigh/Mie zenith-to-horizon sky scattering + sunlit coastal warm rim
 * - Realistic Unity 6 APV multi-bounce island ground irradiance (grass/sand/asphalt warm up-bounce)
 * - High-intensity HDR solar key disk + dual studio softbox area lights for razor-sharp PBR metal/clearcoat
 */
export function buildUnityHdrpReflectionEnv(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();

  // Unity 6 Physically-Based Sky + APV Ground Bounce Sphere
  const skyGeo = new THREE.SphereGeometry(40, 32, 20);
  const skyMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      precision highp float;
      varying vec3 vDir;
      void main() {
        vec3 d = normalize(vDir);
        float h = d.y;

        // Unity 6 Physical Sky linear HDR atmospheric palette
        vec3 zenith = vec3(0.20, 0.54, 1.24);
        vec3 midSky = vec3(0.64, 0.90, 1.38);
        vec3 horizon = vec3(1.58, 1.40, 1.16);
        // APV multi-bounce ground irradiance (warm sunlit earth/foliage bounce)
        vec3 groundNear = vec3(0.44, 0.41, 0.34);
        vec3 groundDeep = vec3(0.18, 0.21, 0.17);

        vec3 col;
        if (h >= 0.0) {
          float t1 = smoothstep(0.0, 0.22, h);
          float t2 = smoothstep(0.16, 0.86, h);
          col = mix(horizon, midSky, t1);
          col = mix(col, zenith, t2);
          // Subtle Mie horizon scattering ring
          col += vec3(0.22, 0.20, 0.18) * exp(-h * 9.0);
        } else {
          col = mix(groundNear, groundDeep, smoothstep(0.0, -0.58, h));
        }

        // Unity 6 HDR Solar Disc & Mie Corona (crisp specular catchlights on weapons, vehicles, visors)
        vec3 sunDir = normalize(vec3(0.48, 0.72, 0.50));
        float sunDot = max(dot(d, sunDir), 0.0);
        col += vec3(1.0, 0.91, 0.74) * pow(sunDot, 18.0) * 1.65;
        col += vec3(1.0, 0.97, 0.88) * pow(sunDot, 240.0) * 11.5;

        // Opposite cool atmospheric sky-rim bounce (Unity 6 APV warm/cool key separation)
        vec3 rimDir = normalize(vec3(-0.62, 0.34, -0.70));
        float rimDot = max(dot(d, rimDir), 0.0);
        col += vec3(0.50, 0.82, 1.32) * pow(rimDot, 7.0) * 0.78;

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  const skyMesh = new THREE.Mesh(skyGeo, skyMat);
  envScene.add(skyMesh);

  // Unity 6 HDRP Area Light Studio Softbox Cards (enhances gun metallic bevels & hero clearcoat)
  const makeSoftbox = (w: number, h: number, pos: [number, number, number], color: THREE.Color) => {
    const g = new THREE.PlaneGeometry(w, h);
    const m = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(g, m);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.lookAt(0, 0, 0);
    envScene.add(mesh);
    return { g, m };
  };

  const panels = [
    makeSoftbox(15, 7, [-12, 11, -15], new THREE.Color(2.6, 2.38, 2.05)),
    makeSoftbox(13, 6, [15, 8, 12], new THREE.Color(1.30, 1.75, 2.35)),
    makeSoftbox(20, 6, [0, 18, 0], new THREE.Color(1.45, 1.65, 1.95)),
  ];

  const envRT = pmrem.fromScene(envScene, 0.022);

  skyGeo.dispose();
  skyMat.dispose();
  for (const p of panels) {
    p.g.dispose();
    p.m.dispose();
  }
  pmrem.dispose();

  return envRT.texture;
}

export type HeroMaterialSlot = 'skin' | 'cloth' | 'armor' | 'hair' | 'emissive';

export interface GtaCharacterShaderOptions {
  isArmored: boolean;
  isOrganic: boolean;
  materialSlot?: HeroMaterialSlot;
  normalMap?: THREE.DataTexture | null;
  roughnessMap?: THREE.DataTexture | null;
  bakedMaps?: BakedUnityCharacterMaps | null;
}

/**
 * Upgrades a GLB character material into a Unity HDRP Digital Human / Free Fire 2026
 * MeshPhysicalMaterial powered by our 1024x1024 character-aligned 6-map baker:
 * - Semantic per-slot tuning: Mat_Skin (Burley SSS + dermal pores), Mat_Cloth (ripstop sheen),
 *   Mat_Armor (CNC brushed titanium + clearcoat), Mat_Hair (anisotropic specular sheen),
 *   Mat_AccentHDR (un-tonemapped HDR selective bloom visors & cyber energy strips)
 * - Live Rain Wetness Glisten + Dual Studio Rim Light
 */
export function upgradeToGtaCharacterMaterial(
  src: THREE.MeshStandardMaterial,
  opts: GtaCharacterShaderOptions,
): THREE.MeshPhysicalMaterial {
  const slot = opts.materialSlot;

  // Pure HDR Emissive Accents (cyber visors, bio-goggles, glowing plasma strips -> Unity HDRP Selective Bloom!)
  if (slot === 'emissive') {
    const emCol =
      src.emissive && (src.emissive.r > 0.01 || src.emissive.g > 0.01 || src.emissive.b > 0.01)
        ? src.emissive.clone()
        : src.color
          ? src.color.clone()
          : new THREE.Color(0x38bdf8);
    const hdrMat = new THREE.MeshPhysicalMaterial({
      name: src.name || 'Mat_AccentHDR',
      color: src.color ? src.color.clone() : emCol.clone(),
      emissive: emCol,
      emissiveIntensity: Math.max(2.3, src.emissiveIntensity ?? 2.5),
      roughness: 0.08,
      metalness: 0.25,
      clearcoat: 1.0,
      clearcoatRoughness: 0.06,
      envMapIntensity: 1.6,
      toneMapped: false,
    });
    hdrMat.needsUpdate = true;
    return hdrMat;
  }

  const baked = opts.bakedMaps ?? null;
  const hasBaked = Boolean(baked);
  const isFur = baked?.archetype === 'wolf_fur' && slot !== 'hair';
  const isHair = slot === 'hair';
  const isSkin = slot === 'skin';
  const isArmorSlot = slot === 'armor' || (!slot && opts.isArmored);
  const isSuit = baked?.archetype === 'human_suit';

  const normalStr = isSkin ? 0.56 : isArmorSlot ? 0.96 : isHair ? 0.88 : isFur ? 1.02 : 0.84;

  const phys = new THREE.MeshPhysicalMaterial({
    name: src.name,
    color: src.color ? src.color.clone() : new THREE.Color(0xffffff),
    map: baked ? baked.albedoMap : (src.map ?? null),
    normalMap: baked ? baked.normalMap : (src.normalMap ?? opts.normalMap ?? null),
    normalScale: baked
      ? new THREE.Vector2(normalStr, normalStr)
      : src.normalMap
        ? src.normalScale.clone()
        : new THREE.Vector2(isArmorSlot ? 0.45 : 0.34, isArmorSlot ? 0.45 : 0.34),
    roughnessMap: baked ? baked.roughnessMap : (src.roughnessMap ?? null),
    metalnessMap: isSkin ? null : (baked ? baked.metalnessMap : (src.metalnessMap ?? null)),
    aoMap: baked ? baked.aoMap : (src.aoMap ?? null),
    aoMapIntensity: isSkin ? 0.55 : baked ? 0.85 : (src.aoMapIntensity ?? 1),
    emissive: baked?.emissiveMap
      ? new THREE.Color(0xffffff)
      : src.emissive
        ? src.emissive.clone()
        : new THREE.Color(0x000000),
    emissiveMap: baked?.emissiveMap ?? src.emissiveMap ?? null,
    emissiveIntensity: baked?.emissiveMap ? 1.85 : (src.emissiveIntensity ?? 1),
    alphaMap: src.alphaMap ?? null,
    transparent: src.transparent,
    opacity: src.opacity,
    alphaTest: src.alphaTest,
    side: src.side,
    // Semantic PBR roughness & metalness per slot
    roughness: hasBaked
      ? isSkin
        ? 0.96
        : 1.0
      : isArmorSlot
        ? Math.min(0.36, src.roughness ?? 0.32)
        : isSkin
          ? 0.54
          : Math.max(0.46, Math.min(0.76, src.roughness ?? 0.64)),
    metalness: isSkin
      ? 0.0
      : isHair
        ? 0.05
        : hasBaked
          ? isArmorSlot
            ? 1.0
            : 0.72
          : isArmorSlot
            ? Math.max(0.55, src.metalness ?? 0.65)
            : Math.min(0.16, src.metalness ?? 0.06),
    envMapIntensity: isArmorSlot ? 1.48 : isHair ? 1.18 : isSkin ? 0.96 : isSuit ? 1.06 : 1.12,
    // Unity HDRP Charlie Fabric / Hair / Vellus Skin Sheen
    sheen: isArmorSlot ? 0.08 : isHair ? 0.74 : isSkin ? 0.24 : isFur ? 0.68 : 0.54,
    sheenRoughness: isArmorSlot ? 0.35 : isHair ? 0.34 : isSkin ? 0.62 : isFur ? 0.58 : 0.64,
    sheenColor: new THREE.Color(
      isArmorSlot ? 0x93c5fd : isSkin ? 0xffdfc8 : isHair ? 0xf8fafc : isFur ? 0xd6d3d1 : 0xedf2fa,
    ),
    // Tactical clearcoat on armored/cyber hulls; glossy hair highlight; subtle skin micro-oil
    clearcoat: isArmorSlot ? 0.72 : isHair ? 0.34 : isSkin ? 0.08 : 0.12,
    clearcoatRoughness: isArmorSlot ? 0.14 : isHair ? 0.26 : 0.40,
    ior: isArmorSlot ? 1.56 : 1.46,
    specularIntensity: isArmorSlot ? 1.0 : isSkin ? 0.78 : 0.88,
  });

  if (phys.map && !baked) {
    phys.map.colorSpace = THREE.SRGBColorSpace;
    phys.map.anisotropy = 16;
    phys.map.needsUpdate = true;
  }

  const organicFlag = isSkin || (!slot && opts.isOrganic) ? 1.0 : 0.0;
  const armoredFlag = isArmorSlot ? 1.0 : 0.0;
  const bakedFlag = hasBaked ? 1.0 : 0.0;

  phys.customProgramCacheKey = () => `unity_hdrp_ff26_${slot ?? 'auto'}_${organicFlag}_${armoredFlag}_${bakedFlag}`;
  phys.onBeforeCompile = (shader) => {
    shader.uniforms.uGtaOrganic = { value: organicFlag };
    shader.uniforms.uGtaArmored = { value: armoredFlag };
    shader.uniforms.uRainWetness = unityCharacterWeatherUniforms.uRainWetness;

    shader.fragmentShader =
      `
      uniform float uGtaOrganic;
      uniform float uGtaArmored;
      uniform float uRainWetness;
      ` + shader.fragmentShader;

    // 1. Live Rain Wetness + Per-Pixel Skin/Leather Micro-Roughness Refinement
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <roughnessmap_fragment>',
      /* glsl */ `
      #include <roughnessmap_fragment>
      vec3 gtaAlb = diffuseColor.rgb;
      float gtaLuma = dot(gtaAlb, vec3(0.2126, 0.7152, 0.0722));
      float gtaSkinMask = uGtaOrganic *
        smoothstep(0.05, 0.24, gtaAlb.r - gtaAlb.b) *
        smoothstep(0.01, 0.14, gtaAlb.r - gtaAlb.g) *
        smoothstep(0.06, 0.20, gtaLuma) *
        (1.0 - smoothstep(0.68, 0.92, gtaLuma));
      // Dynamic Rain Wetness: damp cloth darkens slightly, roughness drops to glossy wet sheen
      float wetAmount = clamp(uRainWetness, 0.0, 1.0);
      if (wetAmount > 0.02) {
        roughnessFactor = mix(roughnessFactor, min(roughnessFactor, 0.16), wetAmount * 0.78);
        diffuseColor.rgb *= mix(1.0, 0.84, wetAmount * (1.0 - gtaSkinMask * 0.5));
      }
      `,
    );

    // 2. Unity HDRP Digital Human Dermal SSS + Specular Rim + Wet Rain Glisten + Grounded Cavity
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <dithering_fragment>',
      /* glsl */ `
      {
        vec3 nView = normalize(normal);
        vec3 vDir = normalize(vViewPosition);
        float ndotv = clamp(dot(nView, vDir), 0.0, 1.0);
        float fresnelRim = pow(1.0 - ndotv, 3.0);

        // Pre-Integrated Dermal Subsurface Scattering (Burley warm blood-scatter wrap on faces & hands)
        if (gtaSkinMask > 0.02) {
          float sssWrap = smoothstep(0.0, 0.70, 1.0 - ndotv) * (0.42 + 0.58 * clamp(nView.y * 0.5 + 0.5, 0.0, 1.0));
          vec3 sssTint = vec3(0.40, 0.125, 0.06) * gtaAlb * (0.58 + gtaLuma * 0.65);
          gl_FragColor.rgb += sssTint * gtaSkinMask * (0.30 + sssWrap * 0.48);
        }

        // Unity HDRP / GTA V Key Rim + Cool Sky Grazing Fill + Wet Rain Specular Rim
        float upMask = smoothstep(-0.25, 0.85, nView.y);
        vec3 rimColor = mix(vec3(0.48, 0.72, 1.0), vec3(1.0, 0.90, 0.74), upMask * 0.62);
        float rimStrength = (mix(0.26, 0.44, uGtaArmored) + clamp(uRainWetness, 0.0, 1.0) * 0.28) * (0.35 + 0.65 * gtaLuma);
        gl_FragColor.rgb += rimColor * fresnelRim * rimStrength * (0.4 + 0.6 * upMask);

        // Subtle lower-hemisphere grounded ambient occlusion
        float groundCavity = mix(0.89, 1.03, smoothstep(-0.65, 0.45, nView.y));
        gl_FragColor.rgb *= groundCavity;
      }
      #include <dithering_fragment>
      `,
    );
  };

  phys.needsUpdate = true;
  return phys;
}

let _heroContactTex: THREE.CanvasTexture | null = null;
let _heroContactGeo: THREE.PlaneGeometry | null = null;
let _heroContactMat: THREE.MeshBasicMaterial | null = null;

/**
 * Unity HDRP / GTA V Grounded Contact Shadow Disc placed flush under every hero's feet
 * Prevents characters from ever looking disconnected from pavement, grass, or lobby floor.
 */
export function createHeroContactShadow(): THREE.Mesh {
  if (!_heroContactTex) {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const ctx = c.getContext('2d')!;
    const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 60);
    grad.addColorStop(0.0, 'rgba(5, 8, 14, 0.62)');
    grad.addColorStop(0.42, 'rgba(6, 10, 16, 0.34)');
    grad.addColorStop(0.76, 'rgba(6, 10, 16, 0.10)');
    grad.addColorStop(1.0, 'rgba(6, 10, 16, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    _heroContactTex = new THREE.CanvasTexture(c);
    _heroContactTex.colorSpace = THREE.SRGBColorSpace;
  }
  if (!_heroContactGeo) {
    _heroContactGeo = new THREE.PlaneGeometry(1.18, 1.18);
    _heroContactGeo.rotateX(-Math.PI / 2);
  }
  if (!_heroContactMat) {
    _heroContactMat = new THREE.MeshBasicMaterial({
      map: _heroContactTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.92,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
  }
  const mesh = new THREE.Mesh(_heroContactGeo, _heroContactMat);
  mesh.name = 'heroContactShadow';
  mesh.position.set(0, 0.024, 0);
  mesh.renderOrder = 2;
  return mesh;
}
