import * as THREE from 'three';

/**
 * Single-pass Next-Gen Engine 8.0 Optical Post-Processing Shader:
 * - Hybrid Edge-Aware Sub-Pixel Anti-Aliasing (FXAA-lite) + RCAS Contrast-Adaptive Sharpening
 * - True AgX Filmic Highlight Roll-Off (preserves natural fire, muzzle flash & Evo skin color fidelity)
 * - Local Cavity Micro-AO Clarity + Optical HDR Highlight Halation
 * - Volumetric Sun Shafts (crepuscular scatter) + Screen-Space Anamorphic Lens Flare
 * - Physical Radial Blast Shockwave Air-Refraction Ring (uShockwave) + ADS Optical Peripheral DoF (uAdsDof)
 * - Dynamic Combat Chromatic Aberration, Sprint Speed Focus, Rain Lens Beads & Low-HP Adrenaline Rim
 * - Military FLIR Infrared Thermal Vision (4x / 8x Thermal Scopes) + Anti-banding micro-dither
 */
export const TacticalPostShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uTime: { value: 0 },
    uSharpness: { value: 0.34 },
    uChroma: { value: 0.0 },
    uVignette: { value: 0.16 },
    uSpeedFocus: { value: 0.0 },
    uLowHp: { value: 0.0 },
    uSaturation: { value: 1.32 },
    uSunScreenPos: { value: new THREE.Vector2(0.5, 0.75) },
    uSunGlare: { value: 0.0 },
    uHdrBoost: { value: 1.04 },
    uThermal: { value: 0.0 },
    uImpactPulse: { value: 0.0 },
    uRainLens: { value: 0.0 },
    uWarmth: { value: 0.04 },
    uShockwave: { value: 0.0 },
    uShockCenter: { value: new THREE.Vector2(0.5, 0.5) },
    uAdsDof: { value: 0.0 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    precision highp float;
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uTime;
    uniform float uSharpness;
    uniform float uChroma;
    uniform float uVignette;
    uniform float uSpeedFocus;
    uniform float uLowHp;
    uniform float uSaturation;
    uniform vec2 uSunScreenPos;
    uniform float uSunGlare;
    uniform float uHdrBoost;
    uniform float uThermal;
    uniform float uImpactPulse;
    uniform float uRainLens;
    uniform float uWarmth;
    uniform float uShockwave;
    uniform vec2 uShockCenter;
    uniform float uAdsDof;
    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    // Calibrated AgX-inspired highlight desaturation roll-off (eliminates harsh neon clipping on fire/explosions)
    vec3 agxHighlightRollOff(vec3 c) {
      float peak = max(c.r, max(c.g, c.b));
      if (peak <= 0.88) return c;
      float excess = peak - 0.88;
      float compressed = 0.88 + excess / (1.0 + excess * 0.85);
      float desat = smoothstep(0.96, 2.3, peak) * 0.22;
      vec3 scaled = c * (compressed / max(peak, 0.0001));
      float luma = dot(scaled, vec3(0.2126, 0.7152, 0.0722));
      return mix(scaled, vec3(luma), desat);
    }

    void main() {
      vec2 texel = 1.0 / max(uResolution, vec2(1.0));
      vec2 centered = vUv - 0.5;
      float dist = length(centered);
      vec2 aspect = vec2(uResolution.x / max(uResolution.y, 1.0), 1.0);

      // 1. Dynamic Radial Chromatic Aberration + Explosion Air-Shockwave Ring + Rain Lens Refraction
      float radialWeight = smoothstep(0.14, 0.78, dist);
      float ca = (uChroma * 0.0085 + uSpeedFocus * 0.0022 + uImpactPulse * 0.0024 + uShockwave * 0.0065) * radialWeight;
      vec2 dir = dist > 0.0001 ? (centered / dist) : vec2(0.0);

      vec2 sampleCoord = vUv;

      // Physical expanding air-pressure shockwave distortion ring on nearby explosions
      if (uShockwave > 0.01) {
        vec2 swVec = (vUv - uShockCenter) * aspect;
        float swDist = length(swVec);
        float ringRadius = (1.0 - uShockwave) * 0.82;
        float ringBand = exp(-pow((swDist - ringRadius) * 14.0, 2.0));
        vec2 swDir = swDist > 0.0001 ? (swVec / swDist) : dir;
        sampleCoord = clamp(
          sampleCoord + swDir * ringBand * uShockwave * 0.018 / aspect,
          vec2(0.002),
          vec2(0.998)
        );
      }

      float rainSpec = 0.0;
      if (uRainLens > 0.05 && dist > 0.18) {
        vec2 uvGrid1 = vec2(vUv.x * 16.0, vUv.y * 8.5 + uTime * 0.42);
        vec2 cell1 = floor(uvGrid1);
        vec2 f1 = fract(uvGrid1) - 0.5;
        float r1 = hash12(cell1);
        float dropY = sin(uTime * (1.2 + r1 * 1.4) + r1 * 6.283) * 0.18;
        vec2 d1 = f1 - vec2((r1 - 0.5) * 0.42, dropY);
        float bead1 = smoothstep(0.24, 0.06, length(d1 * vec2(1.0, 0.72))) * step(0.56, r1);

        vec2 uvGrid2 = vec2(vUv.x * 28.0 + 7.3, vUv.y * 15.0 + uTime * 0.78);
        vec2 cell2 = floor(uvGrid2);
        vec2 f2 = fract(uvGrid2) - 0.5;
        float r2 = hash12(cell2 + 19.7);
        vec2 d2 = f2 - vec2((r2 - 0.5) * 0.45, 0.0);
        float bead2 = smoothstep(0.22, 0.05, length(d2 * vec2(1.0, 0.78))) * step(0.64, r2);

        float edgeMask = smoothstep(0.18, 0.62, dist) * clamp(uRainLens, 0.0, 1.0);
        vec2 refractOff = (d1 * bead1 * 0.022 + d2 * bead2 * 0.014) * edgeMask;
        float dropletWave = sin(vUv.x * 46.0 + uTime * 2.4) * cos(vUv.y * 28.0 - uTime * 5.2);
        sampleCoord = clamp(sampleCoord + refractOff + dir * dropletWave * 0.0012 * edgeMask, vec2(0.002), vec2(0.998));
        rainSpec = (bead1 * 0.16 + bead2 * 0.11) * edgeMask;
      }

      vec4 centerSample = texture2D(tDiffuse, sampleCoord);
      vec3 col;
      if (ca > 0.00015) {
        col.r = texture2D(tDiffuse, clamp(sampleCoord + dir * ca, vec2(0.001), vec2(0.999))).r;
        col.g = centerSample.g;
        col.b = texture2D(tDiffuse, clamp(sampleCoord - dir * ca, vec2(0.001), vec2(0.999))).b;
      } else {
        col = centerSample.rgb;
      }
      if (rainSpec > 0.001) {
        col += vec3(0.78, 0.88, 1.0) * rainSpec;
      }

      // 2. UE5 8-Tap Directional FXAA Anti-Aliasing + RCAS Sharpening + Cavity Micro-AO + Subtle HDR Halation
      if (uSharpness > 0.001 || uAdsDof > 0.02) {
        vec3 n = texture2D(tDiffuse, sampleCoord + vec2(0.0, texel.y)).rgb;
        vec3 s = texture2D(tDiffuse, sampleCoord - vec2(0.0, texel.y)).rgb;
        vec3 e = texture2D(tDiffuse, sampleCoord + vec2(texel.x, 0.0)).rgb;
        vec3 w = texture2D(tDiffuse, sampleCoord - vec2(texel.x, 0.0)).rgb;
        vec3 nw = texture2D(tDiffuse, sampleCoord + vec2(-texel.x, texel.y)).rgb;
        vec3 ne = texture2D(tDiffuse, sampleCoord + vec2(texel.x, texel.y)).rgb;
        vec3 sw = texture2D(tDiffuse, sampleCoord + vec2(-texel.x, -texel.y)).rgb;
        vec3 se = texture2D(tDiffuse, sampleCoord + vec2(texel.x, -texel.y)).rgb;
        vec3 blur = (n + s + e + w) * 0.25;

        // Directional FXAA sub-pixel anti-aliasing: smooths both orthogonal and diagonal silhouette staircasing
        const vec3 lumaW = vec3(0.2126, 0.7152, 0.0722);
        float lC = dot(col, lumaW);
        float lN = dot(n, lumaW);
        float lS = dot(s, lumaW);
        float lE = dot(e, lumaW);
        float lW = dot(w, lumaW);
        float lNW = dot(nw, lumaW);
        float lNE = dot(ne, lumaW);
        float lSW = dot(sw, lumaW);
        float lSE = dot(se, lumaW);
        float lMax = max(lC, max(max(lN, lS), max(lE, lW)));
        float lMin = min(lC, min(min(lN, lS), min(lE, lW)));
        float lRange = lMax - lMin;
        if (lRange > max(0.048, lMax * 0.125)) {
          vec2 dirEdge;
          dirEdge.x = -((lNW + lNE) - (lSW + lSE));
          dirEdge.y = ((lNW + lSW) - (lNE + lSE));
          float dirReduce = max((lNW + lNE + lSW + lSE) * 0.03125, 0.0078125);
          float rcpDirMin = 1.0 / (min(abs(dirEdge.x), abs(dirEdge.y)) + dirReduce);
          dirEdge = clamp(dirEdge * rcpDirMin, vec2(-2.5), vec2(2.5)) * texel;
          vec3 rgbA = 0.5 * (
            texture2D(tDiffuse, clamp(sampleCoord + dirEdge * (1.0 / 3.0 - 0.5), vec2(0.001), vec2(0.999))).rgb +
            texture2D(tDiffuse, clamp(sampleCoord + dirEdge * (2.0 / 3.0 - 0.5), vec2(0.001), vec2(0.999))).rgb
          );
          vec3 rgbB = rgbA * 0.5 + 0.25 * (
            texture2D(tDiffuse, clamp(sampleCoord + dirEdge * -0.5, vec2(0.001), vec2(0.999))).rgb +
            texture2D(tDiffuse, clamp(sampleCoord + dirEdge * 0.5, vec2(0.001), vec2(0.999))).rgb
          );
          float lB = dot(rgbB, lumaW);
          vec3 aaCol = (lB < lMin || lB > lMax) ? rgbA : rgbB;
          float aaStrength = smoothstep(0.048, 0.22, lRange) * 0.65;
          col = mix(col, aaCol, aaStrength);
        }

        // ADS Optical Peripheral Depth-of-Field (subtle cinema bokeh outside the central sight line)
        if (uAdsDof > 0.02 && dist > 0.22) {
          float dofMask = smoothstep(0.22, 0.66, dist) * clamp(uAdsDof, 0.0, 1.0);
          vec2 dOff = texel * (1.5 + dofMask * 2.1);
          vec3 dBlur = (
            texture2D(tDiffuse, sampleCoord + vec2(dOff.x, dOff.y)).rgb +
            texture2D(tDiffuse, sampleCoord + vec2(-dOff.x, dOff.y)).rgb +
            texture2D(tDiffuse, sampleCoord + vec2(dOff.x, -dOff.y)).rgb +
            texture2D(tDiffuse, sampleCoord + vec2(-dOff.x, -dOff.y)).rgb
          ) * 0.25;
          col = mix(col, mix(blur, dBlur, 0.62), dofMask * 0.58);
        }

        if (uSharpness > 0.001) {
          vec3 highPass = col - blur;
          float lumaEdge = dot(abs(highPass), vec3(0.299, 0.587, 0.114));
          float dofSharpAtten = 1.0 - smoothstep(0.24, 0.64, dist) * clamp(uAdsDof, 0.0, 1.0) * 0.85;
          float adapt = uSharpness * dofSharpAtten * (1.0 - smoothstep(0.08, 0.34, lumaEdge));
          col = max(vec3(0.0), col + highPass * adapt * 1.48);

          // Local luminance-guided cavity micro-AO depth pop on crevices & architectural masonry joints
          float centerLuma = dot(col, lumaW);
          float blurLuma = dot(blur, lumaW);
          float cavityDark = clamp(blurLuma - centerLuma, 0.0, 0.25);
          col *= (1.0 - cavityDark * 0.44 * uSharpness);

          // Subtle optical highlight halation harmonizing with UnrealBloomPass & ACESFilmicToneMapping
          float bright = max(0.0, blurLuma - 0.82);
          col += blur * vec3(1.05, 0.99, 0.92) * min(0.55, bright * 0.18 * uHdrBoost);
        }
      }

      // 3. Volumetric Sun Shafts + Screen-Space Anamorphic Lens Flare
      if (uSunGlare > 0.015) {
        vec2 toSun = uSunScreenPos - vUv;
        float sunDist = length(toSun * aspect);
        float halo = exp(-sunDist * 4.2) * 0.18 + exp(-sunDist * 14.5) * 0.24;

        float streakY = exp(-abs(vUv.y - uSunScreenPos.y) * 34.0);
        float streakX = exp(-abs(vUv.x - uSunScreenPos.x) * 2.8);
        vec3 anamorphicStreak = vec3(0.76, 0.90, 1.15) * (streakY * streakX * 0.20);
        vec2 ghostPos1 = vec2(1.0) - uSunScreenPos;
        vec2 ghostPos2 = mix(uSunScreenPos, ghostPos1, 0.62);
        float ghost1 = exp(-length((vUv - ghostPos1) * aspect) * 9.5) * 0.08;
        float ghost2 = exp(-length((vUv - ghostPos2) * aspect) * 16.0) * 0.06;
        vec3 flareGhosts = vec3(1.05, 0.86, 0.62) * ghost1 + vec3(0.62, 0.88, 1.10) * ghost2;

        vec2 stepUv = toSun * 0.13;
        vec2 sampleUv = vUv;
        float shaftAccum = 0.0;
        float decay = 0.90;
        for (int i = 0; i < 3; i++) {
          sampleUv += stepUv;
          vec2 clampedUv = clamp(sampleUv, vec2(0.002), vec2(0.998));
          vec3 sCol = texture2D(tDiffuse, clampedUv).rgb;
          float sLum = dot(sCol, vec3(0.2126, 0.7152, 0.0722));
          shaftAccum += smoothstep(0.74, 1.35, sLum) * decay;
          decay *= 0.78;
        }
        vec3 sunWarmth = vec3(1.08, 0.91, 0.68);
        col += (sunWarmth * (shaftAccum * 0.052 + halo * 0.28) + anamorphicStreak + flareGhosts) * uSunGlare * uHdrBoost;
      }

      // 4. Radial motion streaks during high-speed sprint/skydive/vehicle boost
      if (uSpeedFocus > 0.02 && radialWeight > 0.1) {
        vec3 smear = texture2D(tDiffuse, clamp(sampleCoord - dir * (uSpeedFocus * 0.006 * radialWeight), vec2(0.001), vec2(0.999))).rgb;
        col = mix(col, smear, uSpeedFocus * radialWeight * 0.28);
      }

      // 5. Photorealistic Outdoor Filmic Split-Tone Grading + AgX Highlight Desaturation Roll-Off
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      float shadowMask = 1.0 - smoothstep(0.04, 0.44, luma);
      float highlightMask = smoothstep(0.46, 0.98, luma);
      vec3 shadowTint = vec3(0.952, 0.982, 1.042) + vec3(-0.015, 0.0, 0.025) * max(0.0, -uWarmth);
      vec3 highlightTint = vec3(1.032, 1.010, 0.972) + vec3(0.10, 0.04, -0.07) * uWarmth;
      col *= mix(vec3(1.0), shadowTint, shadowMask * 0.52);
      col *= mix(vec3(1.0), highlightTint, highlightMask * 0.62);

      // Vivid vibrance-aware saturation (rich tropical greens, deep skies & punchy skins without neon clipping)
      float sat = mix(uSaturation, 0.56, uLowHp * 0.75);
      float maxC = max(col.r, max(col.g, col.b));
      float minC = min(col.r, min(col.g, col.b));
      float curSat = maxC - minC;
      float vibranceFactor = mix(sat, 1.0 + (sat - 1.0) * 0.82, smoothstep(0.35, 0.88, curSat));
      col = mix(vec3(luma), col, vibranceFactor);

      // AgX highlight preservation + Filmic S-curve micro-contrast
      col = agxHighlightRollOff(max(vec3(0.0), col));
      vec3 clamped = clamp(col, 0.0, 1.0);
      col = mix(col, clamped * clamped * (3.0 - 2.0 * clamped) + max(vec3(0.0), col - 1.0), 0.22);

      // 6. Tactical Vignette + Headshot/Kill Impact Rim + Low-HP Adrenaline Crimson Pulse
      float vig = smoothstep(0.42, 0.96, dist * 1.26);
      float vigStrength = clamp(uVignette + uSpeedFocus * 0.16 + uAdsDof * 0.12, 0.0, 0.68);
      col *= (1.0 - vig * vigStrength);

      if (uImpactPulse > 0.01) {
        float impactRim = smoothstep(0.32, 0.86, dist) * uImpactPulse;
        col += vec3(0.26, 0.18, 0.04) * impactRim;
      }

      if (uLowHp > 0.01) {
        float beat = 0.55 + 0.45 * pow(max(0.0, sin(uTime * 5.2)), 4.0);
        float rim = smoothstep(0.30, 0.82, dist) * uLowHp * beat;
        col = mix(col, vec3(0.75, 0.04, 0.06), rim * 0.42);
      }

      // 7. Military FLIR Infrared Thermal Vision (4x / 8x Thermal Scopes)
      if (uThermal > 0.01) {
        float coldLuma = dot(col, vec3(0.22, 0.56, 0.22));
        float warmSignature = max(0.0, col.r - col.b * 0.72) * 1.35 + max(0.0, col.r + col.g * 0.55 - 0.95) * 1.45;
        float heat = clamp(coldLuma * 0.58 + warmSignature * 0.78, 0.0, 1.35);

        vec3 c0 = vec3(0.03, 0.05, 0.16);
        vec3 c1 = vec3(0.09, 0.14, 0.42);
        vec3 c2 = vec3(0.42, 0.08, 0.48);
        vec3 c3 = vec3(0.92, 0.24, 0.07);
        vec3 c4 = vec3(1.00, 0.74, 0.12);
        vec3 c5 = vec3(1.00, 0.99, 0.92);

        vec3 flir;
        if (heat < 0.24) {
          flir = mix(c0, c1, heat / 0.24);
        } else if (heat < 0.48) {
          flir = mix(c1, c2, (heat - 0.24) / 0.24);
        } else if (heat < 0.72) {
          flir = mix(c2, c3, (heat - 0.48) / 0.24);
        } else if (heat < 0.96) {
          flir = mix(c3, c4, (heat - 0.72) / 0.24);
        } else {
          flir = mix(c4, c5, clamp((heat - 0.96) / 0.32, 0.0, 1.0));
        }

        float scan = 0.94 + 0.06 * sin(gl_FragCoord.y * 1.85 + uTime * 9.0);
        float irNoise = (hash12(gl_FragCoord.xy * 0.5 + fract(uTime * 11.7) * 40.0) - 0.5) * 0.045;
        flir = max(vec3(0.01), flir * scan + irNoise);
        col = mix(col, flir, clamp(uThermal, 0.0, 1.0));
      }

      // 8. Ultra-subtle filmic dither grain (eliminates 8-bit sky/fog banding)
      float grain = (hash12(gl_FragCoord.xy + fract(uTime * 17.3) * 64.0) - 0.5) * 0.008;
      col = max(vec3(0.0), col + grain);

      gl_FragColor = vec4(col, centerSample.a);
    }
  `,
};
