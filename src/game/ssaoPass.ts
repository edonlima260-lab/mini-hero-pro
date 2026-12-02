import * as THREE from 'three';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';

/**
 * High-Performance Depth-Buffer SSAO (Screen Space Ambient Occlusion) Pass:
 * - Zero extra scene geometry render passes: reads `readBuffer.depthTexture` written by RenderPass directly.
 * - Stage 1 (Half-Res): Dual-scale view-space hemisphere SSAO (tight contact shadows under vehicles,
 *   tires, ice walls & boots + medium architectural crevice grounding) with min-delta normal reconstruction
 *   and Interleaved Gradient Noise disk rotation.
 * - Stage 2 (Full-Res): 9-tap depth-aware cross-bilateral edge-preserving blur + multi-bounce colored AO
 *   composite that protects bright HDR emissives and first-person weapon viewmodels.
 */
export class DepthSSAOPass extends Pass {
  private camera: THREE.PerspectiveCamera;
  private aoRenderTarget: THREE.WebGLRenderTarget;
  private aoMaterial: THREE.ShaderMaterial;
  private compositeMaterial: THREE.ShaderMaterial;
  private fsQuad: FullScreenQuad;
  private fullWidth: number;
  private fullHeight: number;
  private resolutionScale = 0.4;

  public intensity = 0.74;
  public radius = 1.55;
  public bias = 0.032;
  public maxDistance = 125.0;
  public sampleCount = 6;

  constructor(camera: THREE.PerspectiveCamera, width: number, height: number) {
    super();
    this.camera = camera;
    this.fullWidth = Math.max(1, Math.floor(width));
    this.fullHeight = Math.max(1, Math.floor(height));
    this.needsSwap = true;

    const aoW = Math.max(1, Math.floor(this.fullWidth * this.resolutionScale));
    const aoH = Math.max(1, Math.floor(this.fullHeight * this.resolutionScale));

    this.aoRenderTarget = new THREE.WebGLRenderTarget(aoW, aoH, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      depthBuffer: false,
      stencilBuffer: false,
    });

    this.aoMaterial = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tDepth: { value: null as THREE.Texture | null },
        uResolution: { value: new THREE.Vector2(this.fullWidth, this.fullHeight) },
        uProjection: { value: new THREE.Matrix4() },
        uInverseProjection: { value: new THREE.Matrix4() },
        uRadius: { value: this.radius },
        uBias: { value: this.bias },
        uIntensity: { value: this.intensity },
        uMaxDistance: { value: this.maxDistance },
        uSamples: { value: this.sampleCount },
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

        uniform sampler2D tDepth;
        uniform vec2 uResolution;
        uniform mat4 uProjection;
        uniform mat4 uInverseProjection;
        uniform float uRadius;
        uniform float uBias;
        uniform float uIntensity;
        uniform float uMaxDistance;
        uniform int uSamples;

        varying vec2 vUv;

        float interleavedGradientNoise(vec2 pixelCoord) {
          return fract(52.9829189 * fract(dot(pixelCoord, vec2(0.06711056, 0.00583715))));
        }

        vec3 reconstructViewPos(vec2 uv, float depth) {
          vec4 ndc = vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
          vec4 vp = uInverseProjection * ndc;
          return vp.xyz / max(vp.w, 1e-6);
        }

        void main() {
          float depth = texture2D(tDepth, vUv).r;

          // Early-out skybox / far clip pixels with zero wasted taps
          if (depth >= 0.9994) {
            gl_FragColor = vec4(1.0);
            return;
          }

          vec3 P = reconstructViewPos(vUv, depth);
          float linDepth = -P.z;

          if (linDepth <= 0.38 || linDepth >= uMaxDistance) {
            gl_FragColor = vec4(1.0);
            return;
          }

          // Min-delta view-space normal reconstruction (crisp contact edges under vehicles & ice walls)
          vec2 texel = 1.0 / max(uResolution, vec2(1.0));
          float dR = texture2D(tDepth, vUv + vec2(texel.x, 0.0)).r;
          float dL = texture2D(tDepth, vUv - vec2(texel.x, 0.0)).r;
          float dU = texture2D(tDepth, vUv + vec2(0.0, texel.y)).r;
          float dD = texture2D(tDepth, vUv - vec2(0.0, texel.y)).r;

          vec3 pR = reconstructViewPos(vUv + vec2(texel.x, 0.0), dR);
          vec3 pL = reconstructViewPos(vUv - vec2(texel.x, 0.0), dL);
          vec3 pU = reconstructViewPos(vUv + vec2(0.0, texel.y), dU);
          vec3 pD = reconstructViewPos(vUv - vec2(0.0, texel.y), dD);

          vec3 ddx = abs(pR.z - P.z) < abs(P.z - pL.z) ? (pR - P) : (P - pL);
          vec3 ddy = abs(pU.z - P.z) < abs(P.z - pD.z) ? (pU - P) : (P - pD);
          vec3 N = normalize(cross(ddx, ddy));
          if (dot(N, -P) < 0.0) N = -N;

          // Tangent-space orthonormal basis oriented around surface normal N
          vec3 refUp = abs(N.z) < 0.985 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
          vec3 T = normalize(cross(refUp, N));
          vec3 B = cross(N, T);

          float ign = interleavedGradientNoise(gl_FragCoord.xy);
          float rotAngle = ign * 6.2831853;

          // Adaptive radius scales slightly with distance so contact shadows stay legible mid-range
          float distRadius = uRadius * mix(0.85, 1.45, smoothstep(8.0, 68.0, linDepth));
          float adaptiveBias = uBias * (1.0 + linDepth * 0.018);

          float occlusion = 0.0;
          float validSamples = 0.0;

          for (int i = 0; i < 12; i++) {
            if (i >= uSamples) break;

            float fi = (float(i) + 0.5) / float(uSamples);
            float theta = float(i) * 2.39996323 + rotAngle;

            // Dual-scale kernel: even taps hug tight contact zones (vehicle tires, ice wall bases, boots),
            // odd taps capture broader architectural corners & terrain crevices.
            bool isContactTap = mod(float(i), 2.0) < 0.5;
            float radialScale = isContactTap
              ? mix(0.18, 0.48, fi) * distRadius
              : mix(0.52, 1.00, fi) * distRadius;

            float zHem = mix(0.24, 0.88, fract(fi * 3.71 + ign * 0.43));
            float rHem = sqrt(max(0.0, 1.0 - zHem * zHem));
            vec3 sampleDir = normalize(T * (cos(theta) * rHem) + B * (sin(theta) * rHem) + N * zHem);

            vec3 sampleViewPos = P + sampleDir * radialScale;
            vec4 proj = uProjection * vec4(sampleViewPos, 1.0);
            vec2 sUv = (proj.xy / max(proj.w, 1e-6)) * 0.5 + 0.5;

            if (sUv.x < 0.002 || sUv.x > 0.998 || sUv.y < 0.002 || sUv.y > 0.998) continue;

            float sDepth = texture2D(tDepth, sUv).r;
            if (sDepth >= 0.9994) {
              validSamples += 1.0;
              continue;
            }

            vec3 occPos = reconstructViewPos(sUv, sDepth);

            // In Three.js view space (-Z forward), occPos.z > sampleViewPos.z means geometry is closer (occluding)
            float depthDelta = occPos.z - sampleViewPos.z;
            float occ = smoothstep(adaptiveBias, adaptiveBias + radialScale * 0.52, depthDelta);

            // Strict view-space range check eliminates foreground dark halos over distant terrain/sky
            float rangeCheck = smoothstep(radialScale * 2.35, radialScale * 0.35, abs(P.z - occPos.z));

            vec3 occVec = occPos - P;
            float occDist = length(occVec);
            float ndotv = occDist > 0.001 ? max(0.0, dot(N, occVec / occDist)) : 0.0;

            float weight = isContactTap ? 1.25 : 0.92;
            occlusion += occ * rangeCheck * (0.35 + 0.65 * ndotv) * weight;
            validSamples += 1.0;
          }

          float normOcc = validSamples > 0.5 ? (occlusion / validSamples) : 0.0;

          // Fade out smoothly on first-person gun viewmodel (< 1.35m) and far atmospheric fog horizon
          float nearFade = smoothstep(0.45, 1.35, linDepth);
          float farFade = 1.0 - smoothstep(uMaxDistance * 0.62, uMaxDistance, linDepth);

          float ao = 1.0 - clamp(normOcc * uIntensity * 1.72 * nearFade * farFade, 0.0, 0.84);
          gl_FragColor = vec4(ao, ao, ao, 1.0);
        }
      `,
    });

    this.compositeMaterial = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tDiffuse: { value: null as THREE.Texture | null },
        tDepth: { value: null as THREE.Texture | null },
        tAO: { value: this.aoRenderTarget.texture },
        uAoTexelSize: { value: new THREE.Vector2(1 / aoW, 1 / aoH) },
        uCameraNear: { value: camera.near },
        uCameraFar: { value: camera.far },
        uHasDepth: { value: 1.0 },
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
        uniform sampler2D tDepth;
        uniform sampler2D tAO;
        uniform vec2 uAoTexelSize;
        uniform float uCameraNear;
        uniform float uCameraFar;
        uniform float uHasDepth;

        varying vec2 vUv;

        float linearizeDepth(float d) {
          float z = d * 2.0 - 1.0;
          return (2.0 * uCameraNear * uCameraFar) / max(uCameraFar + uCameraNear - z * (uCameraFar - uCameraNear), 1e-5);
        }

        void main() {
          vec4 baseCol = texture2D(tDiffuse, vUv);
          if (uHasDepth < 0.5) {
            gl_FragColor = baseCol;
            return;
          }

          float centerDepth = texture2D(tDepth, vUv).r;
          if (centerDepth >= 0.9994) {
            gl_FragColor = baseCol;
            return;
          }

          float centerZ = linearizeDepth(centerDepth);
          float depthTol = max(centerZ * 0.042, 0.14);

          // Fast 5-tap depth-aware cross-bilateral filter (center + 4 cardinals: 45% fewer texture fetches)
          float centerAo = texture2D(tAO, vUv).r;
          float aoSum = centerAo * 1.6;
          float wSum = 1.6;

          vec2 off0 = vec2(uAoTexelSize.x, 0.0);
          vec2 off1 = vec2(0.0, uAoTexelSize.y);
          vec2 uvs[4];
          uvs[0] = clamp(vUv + off0, vec2(0.001), vec2(0.999));
          uvs[1] = clamp(vUv - off0, vec2(0.001), vec2(0.999));
          uvs[2] = clamp(vUv + off1, vec2(0.001), vec2(0.999));
          uvs[3] = clamp(vUv - off1, vec2(0.001), vec2(0.999));

          for (int k = 0; k < 4; k++) {
            float sAo = texture2D(tAO, uvs[k]).r;
            float sZ = linearizeDepth(texture2D(tDepth, uvs[k]).r);
            float zDiff = (centerZ - sZ) / depthTol;
            float w = exp(-zDiff * zDiff * 3.0);
            aoSum += sAo * w;
            wSum += w;
          }

          float ao = wSum > 0.0001 ? (aoSum / wSum) : 1.0;

          // Multi-bounce colored ambient occlusion (rich grounded shadows without muddy gray wash)
          float luma = dot(baseCol.rgb, vec3(0.2126, 0.7152, 0.0722));
          float hdrProtect = 1.0 - smoothstep(0.82, 1.85, luma) * 0.80;
          float effAo = mix(1.0, ao, hdrProtect);

          vec3 bounceTint = clamp(baseCol.rgb * 0.34 + vec3(0.04, 0.055, 0.08), vec3(0.03), vec3(0.28));
          vec3 aoColor = mix(bounceTint, vec3(1.0), effAo);

          gl_FragColor = vec4(baseCol.rgb * aoColor, baseCol.a);
        }
      `,
    });

    this.fsQuad = new FullScreenQuad(this.aoMaterial);
  }

  public setSize(width: number, height: number): void {
    const w = Math.max(1, Math.floor(width));
    const h = Math.max(1, Math.floor(height));
    if (w === this.fullWidth && h === this.fullHeight) return;

    this.fullWidth = w;
    this.fullHeight = h;

    const aoW = Math.max(1, Math.floor(w * this.resolutionScale));
    const aoH = Math.max(1, Math.floor(h * this.resolutionScale));
    this.aoRenderTarget.setSize(aoW, aoH);
    this.aoMaterial.uniforms.uResolution.value.set(w, h);
    this.compositeMaterial.uniforms.uAoTexelSize.value.set(1 / aoW, 1 / aoH);
  }

  public render(
    renderer: THREE.WebGLRenderer,
    writeBuffer: THREE.WebGLRenderTarget,
    readBuffer: THREE.WebGLRenderTarget,
  ): void {
    const depthTex = readBuffer.depthTexture;

    if (!depthTex) {
      // Safe passthrough if depth texture is unavailable
      this.compositeMaterial.uniforms.tDiffuse.value = readBuffer.texture;
      this.compositeMaterial.uniforms.uHasDepth.value = 0.0;
      this.fsQuad.material = this.compositeMaterial;
      renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
      if (this.clear) renderer.clear();
      this.fsQuad.render(renderer);
      return;
    }

    // Ensure half-res AO buffer tracks actual render target dimensions (DPR / dynamic resolution changes)
    const targetW = readBuffer.width;
    const targetH = readBuffer.height;
    if (targetW !== this.fullWidth || targetH !== this.fullHeight) {
      this.setSize(targetW, targetH);
    }

    // Stage 1: Render Half-Resolution SSAO directly from current RenderPass depth buffer
    const aoU = this.aoMaterial.uniforms;
    aoU.tDepth.value = depthTex;
    aoU.uProjection.value.copy(this.camera.projectionMatrix);
    aoU.uInverseProjection.value.copy(this.camera.projectionMatrixInverse);
    aoU.uRadius.value = this.radius;
    aoU.uBias.value = this.bias;
    aoU.uIntensity.value = this.intensity;
    aoU.uMaxDistance.value = this.maxDistance;
    aoU.uSamples.value = this.sampleCount;

    this.fsQuad.material = this.aoMaterial;
    renderer.setRenderTarget(this.aoRenderTarget);
    this.fsQuad.render(renderer);

    // Stage 2: Depth-Aware Bilateral Blur + Multi-Bounce AO Composite onto Scene Color
    const compU = this.compositeMaterial.uniforms;
    compU.tDiffuse.value = readBuffer.texture;
    compU.tDepth.value = depthTex;
    compU.tAO.value = this.aoRenderTarget.texture;
    compU.uCameraNear.value = this.camera.near;
    compU.uCameraFar.value = this.camera.far;
    compU.uHasDepth.value = 1.0;

    this.fsQuad.material = this.compositeMaterial;
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer);
    if (this.clear) renderer.clear();
    this.fsQuad.render(renderer);
  }

  public dispose(): void {
    this.aoRenderTarget.dispose();
    this.aoMaterial.dispose();
    this.compositeMaterial.dispose();
    this.fsQuad.dispose();
  }
}
