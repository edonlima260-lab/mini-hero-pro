/**
 * Shared 5D Christmas & War Canvas Animator for LoadScreen and LobbyVideoLoadScreen.
 * Renders multi-depth falling snowflakes (foreground bokeh + mid crystals + far flurry),
 * glistening snow ground glow, and an expressive stylized 5D cartoon Santa Claus flying
 * in his illuminated golden-trimmed sleigh pulled by animated galloping reindeer with
 * Rudolph's glowing red nose and a shimmering golden stardust ribbon.
 */

export interface SnowFlake5D {
  x: number;
  y: number;
  z: number; // 0.25 (far) .. 1.0 (near 5D foreground bokeh)
  vx: number;
  vy: number;
  phase: number;
  rot: number;
  vrot: number;
  crystal: boolean;
}

export interface SantaTrailStar {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  hue: string;
}

export interface Christmas5DState {
  flakes: SnowFlake5D[];
  trail: SantaTrailStar[];
  santaProgress: number; // 0..1 across sky
  santaDir: 1 | -1;
  trailAccum: number;
  initializedW: number;
  initializedH: number;
}

let _cachedSnowBokehSprite: HTMLCanvasElement | null = null;
function getSnowBokehSprite(): HTMLCanvasElement | null {
  if (_cachedSnowBokehSprite) return _cachedSnowBokehSprite;
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas');
  c.width = c.height = 32;
  const g = c.getContext('2d');
  if (!g) return null;
  const grad = g.createRadialGradient(16, 16, 1, 16, 16, 15);
  grad.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
  grad.addColorStop(0.5, 'rgba(224, 242, 254, 0.45)');
  grad.addColorStop(1, 'rgba(224, 242, 254, 0)');
  g.fillStyle = grad;
  g.fillRect(0, 0, 32, 32);
  _cachedSnowBokehSprite = c;
  return c;
}

export function createChristmas5DState(w: number, h: number, count = 96): Christmas5DState {
  const flakes: SnowFlake5D[] = [];
  for (let i = 0; i < count; i++) {
    const z = 0.22 + Math.pow(Math.random(), 1.25) * 0.78;
    flakes.push({
      x: Math.random() * Math.max(320, w),
      y: Math.random() * Math.max(240, h),
      z,
      vx: (-18 - Math.random() * 24) * z,
      vy: (34 + Math.random() * 58) * z,
      phase: Math.random() * Math.PI * 2,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 1.8,
      crystal: z > 0.62 && i % 3 === 0,
    });
  }
  return {
    flakes,
    trail: [],
    santaProgress: 0.12,
    santaDir: 1,
    trailAccum: 0,
    initializedW: w,
    initializedH: h,
  };
}

function drawSnowCrystal(ctx: CanvasRenderingContext2D, r: number): void {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const cx = Math.cos(a) * r;
    const cy = Math.sin(a) * r;
    ctx.moveTo(0, 0);
    ctx.lineTo(cx, cy);
    const bx = Math.cos(a) * r * 0.58;
    const by = Math.sin(a) * r * 0.58;
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + Math.cos(a + 0.65) * r * 0.34, by + Math.sin(a + 0.65) * r * 0.34);
    ctx.moveTo(bx, by);
    ctx.lineTo(bx + Math.cos(a - 0.65) * r * 0.34, by + Math.sin(a - 0.65) * r * 0.34);
  }
  ctx.stroke();
}

/**
 * Draws stylized 5D cartoon Santa Claus + illuminated sleigh + 2 animated reindeer
 * with vibrant cel-shading outlines, depth shadows, and warm holiday glow.
 */
function drawStylizedSantaSleigh5D(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  scale: number,
  dir: 1 | -1,
  time: number,
  pitchRad: number,
): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(pitchRad * dir);
  ctx.scale(dir * scale, scale);

  // Soft 5D volumetric aura behind sleigh
  const aura = ctx.createRadialGradient(8, -6, 6, 8, -6, 118);
  aura.addColorStop(0, 'rgba(254, 240, 138, 0.34)');
  aura.addColorStop(0.45, 'rgba(245, 158, 11, 0.14)');
  aura.addColorStop(1, 'rgba(245, 158, 11, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(8, -6, 118, 0, Math.PI * 2);
  ctx.fill();

  const gallopA = Math.sin(time * 9.5);
  const gallopB = Math.sin(time * 9.5 + 1.55);

  // Golden luminous reins connecting sleigh to both reindeer
  ctx.strokeStyle = 'rgba(253, 224, 71, 0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-4, -10);
  ctx.quadraticCurveTo(44, -2 + gallopA * 4, 96, -12 + gallopA * 5);
  ctx.moveTo(-4, -8);
  ctx.quadraticCurveTo(68, 2 + gallopB * 4, 148, -14 + gallopB * 5);
  ctx.stroke();

  // Helper to render one stylized cartoon flying reindeer
  const drawReindeer = (rx: number, ry: number, phase: number, isRudolph: boolean) => {
    const legSwing = Math.sin(time * 10.5 + phase) * 0.55;
    const bounce = Math.sin(time * 5.25 + phase) * 4.5;
    ctx.save();
    ctx.translate(rx, ry + bounce);

    // Back legs (cartoon cel-outline)
    ctx.strokeStyle = '#5c3317';
    ctx.lineWidth = 4.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-10, 4);
    ctx.lineTo(-16 - legSwing * 10, 18);
    ctx.moveTo(8, 4);
    ctx.lineTo(14 + legSwing * 11, 17);
    ctx.stroke();

    // Rounded cartoon body with 5D highlight
    const bodyGrad = ctx.createLinearGradient(-16, -10, 16, 12);
    bodyGrad.addColorStop(0, '#b46936');
    bodyGrad.addColorStop(0.55, '#8c4b22');
    bodyGrad.addColorStop(1, '#582c12');
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = '#2b1407';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(0, 0, 17, 9.5, -0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Cream belly patch & festive red-gold harness
    ctx.fillStyle = '#fde6c4';
    ctx.beginPath();
    ctx.ellipse(1, 5.2, 11, 4, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(7, -8);
    ctx.lineTo(4, 8);
    ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(6.5, 1, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Neck & expressive cartoon head
    ctx.fillStyle = '#9e572b';
    ctx.beginPath();
    ctx.moveTo(10, -4);
    ctx.lineTo(18, -16);
    ctx.lineTo(24, -13);
    ctx.lineTo(16, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.ellipse(23, -15, 8.5, 5.5, -0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Branching golden-brown antlers
    ctx.strokeStyle = '#d6a46c';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(20, -20);
    ctx.lineTo(17, -31);
    ctx.moveTo(18.5, -26);
    ctx.lineTo(13, -29);
    ctx.moveTo(18, -28);
    ctx.lineTo(22, -33);
    ctx.moveTo(23, -20);
    ctx.lineTo(25, -30);
    ctx.stroke();

    // Cartoon eye
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(24, -16.5, 2.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(24.8, -16.5, 1.1, 0, Math.PI * 2);
    ctx.fill();

    // Rudolph glowing red nose beacon!
    if (isRudolph) {
      const noseGlow = ctx.createRadialGradient(31, -14, 1, 31, -14, 15);
      noseGlow.addColorStop(0, 'rgba(255, 120, 120, 1)');
      noseGlow.addColorStop(0.4, 'rgba(239, 68, 68, 0.72)');
      noseGlow.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = noseGlow;
      ctx.beginPath();
      ctx.arc(31, -14, 15, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#ff2a2a';
      ctx.beginPath();
      ctx.arc(31, -14, 3.2, 0, Math.PI * 2);
      ctx.fill();
    } else {
      ctx.fillStyle = '#1f130c';
      ctx.beginPath();
      ctx.arc(31, -14, 2.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Front animated hooves
    ctx.strokeStyle = '#7c431f';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-7, 4);
    ctx.lineTo(-10 + legSwing * 12, 18);
    ctx.moveTo(10, 3);
    ctx.lineTo(18 - legSwing * 11, 16);
    ctx.stroke();

    ctx.restore();
  };

  drawReindeer(86, -12, 0.2, false);
  drawReindeer(138, -16, 1.8, true);

  // ---- ORNATE SLEIGH & ANIMATED 5D CARTOON SANTA CLAUS ----
  // Gift sack & colorful wrapped Christmas presents in back of sleigh
  ctx.fillStyle = '#15803d';
  ctx.strokeStyle = '#052e16';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(-36, -18, 16, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Gift boxes peeking out
  const gifts: [number, number, number, number, string, string][] = [
    [-46, -34, 11, 11, '#ef4444', '#fde047'],
    [-34, -36, 12, 10, '#38bdf8', '#ffffff'],
    [-25, -31, 10, 10, '#f59e0b', '#dc2626'],
  ];
  for (const [gx, gy, gw, gh, fill, ribbon] of gifts) {
    ctx.fillStyle = fill;
    ctx.fillRect(gx, gy, gw, gh);
    ctx.strokeStyle = '#1e1b4b';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(gx, gy, gw, gh);
    ctx.fillStyle = ribbon;
    ctx.fillRect(gx + gw * 0.42, gy, gw * 0.16, gh);
    ctx.fillRect(gx, gy + gh * 0.42, gw, gh * 0.16);
  }

  // Santa Claus torso (vibrant crimson cartoon suit + fluffy white trim + gold buckle)
  ctx.fillStyle = '#dc2626';
  ctx.strokeStyle = '#450a0a';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.ellipse(-8, -18, 13, 15, 0.08, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Santa belt & gold buckle
  ctx.fillStyle = '#111827';
  ctx.fillRect(-19, -14, 22, 4.5);
  ctx.fillStyle = '#fbbf24';
  ctx.fillRect(-5, -15, 6.5, 6.5);

  // Santa waving animated arm (cheerful cartoon wave!)
  const waveAngle = -0.55 + Math.sin(time * 7.5) * 0.42;
  ctx.save();
  ctx.translate(-3, -24);
  ctx.rotate(waveAngle);
  ctx.fillStyle = '#dc2626';
  ctx.strokeStyle = '#450a0a';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.roundRect(-3, -17, 7, 17, 3.5);
  ctx.fill();
  ctx.stroke();
  // Fluffy white cuff + mitten
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0.5, -16, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#14532d';
  ctx.beginPath();
  ctx.arc(0.5, -20.5, 3.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Santa head, rosy cheeks, fluffy cartoon beard & floppy Santa hat
  ctx.fillStyle = '#fed7aa';
  ctx.strokeStyle = '#7c2d12';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(-7, -36, 8.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Rosy cheek & cheerful eye
  ctx.fillStyle = 'rgba(244, 63, 94, 0.48)';
  ctx.beginPath();
  ctx.arc(-3.5, -34.5, 2.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(-3.5, -37.2, 1.3, 0, Math.PI * 2);
  ctx.fill();

  // Fluffy white beard
  ctx.fillStyle = '#f8fafc';
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(-4.5, -31.5, 6.2, 0, Math.PI);
  ctx.arc(-9.5, -31.5, 5.2, 0, Math.PI);
  ctx.arc(-7, -28.5, 5.6, 0, Math.PI);
  ctx.fill();
  ctx.stroke();

  // Red cartoon Santa hat with bouncing pom-pom
  const pomBob = Math.sin(time * 9.0) * 2.2;
  ctx.fillStyle = '#dc2626';
  ctx.strokeStyle = '#450a0a';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(-15, -40);
  ctx.quadraticCurveTo(-8, -55, -22, -48 + pomBob);
  ctx.quadraticCurveTo(-11, -43, 1, -40);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // White fur hat brim & pom-pom
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.roundRect(-16, -42.5, 18, 4.8, 2.4);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(-23, -47.5 + pomBob, 3.6, 0, Math.PI * 2);
  ctx.fill();

  // Sleigh curved gleaming crimson body (layered in front of Santa's lap)
  const sleighGrad = ctx.createLinearGradient(-50, -24, 24, 10);
  sleighGrad.addColorStop(0, '#991b1b');
  sleighGrad.addColorStop(0.5, '#ef4444');
  sleighGrad.addColorStop(1, '#b91c1c');
  ctx.fillStyle = sleighGrad;
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-50, -18);
  ctx.quadraticCurveTo(-48, 8, -22, 8);
  ctx.lineTo(14, 8);
  ctx.quadraticCurveTo(28, 8, 24, -12);
  ctx.quadraticCurveTo(18, -22, 8, -14);
  ctx.quadraticCurveTo(-12, -4, -26, -14);
  ctx.quadraticCurveTo(-38, -24, -50, -18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Ornate golden scroll runners under sleigh
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-50, 16);
  ctx.lineTo(24, 16);
  ctx.quadraticCurveTo(36, 16, 34, 4);
  ctx.moveTo(-36, 8);
  ctx.lineTo(-36, 16);
  ctx.moveTo(4, 8);
  ctx.lineTo(4, 16);
  ctx.stroke();

  ctx.restore();
}

/**
 * Advances and renders one 60fps frame of the 5D Christmas overlay:
 *  - Lower frosty snowbank mist glow
 *  - Stylized 5D cartoon Santa Claus & flying reindeer sleigh with golden stardust trail
 *  - Multi-layer depth-sorted falling snow crystals (far flurry + mid crisp + near 5D bokeh)
 */
export function renderChristmas5DLayer(
  ctx: CanvasRenderingContext2D,
  state: Christmas5DState,
  w: number,
  h: number,
  dt: number,
  elapsed: number,
  parallaxX = 0,
  parallaxY = 0,
): void {
  if (Math.abs(state.initializedW - w) > 80 || Math.abs(state.initializedH - h) > 80) {
    state.initializedW = w;
    state.initializedH = h;
    for (const f of state.flakes) {
      f.x = Math.random() * w;
      f.y = Math.random() * h;
    }
  }

  // 1. Subtle snow-blanketed ground glow along bottom edge
  const groundSnow = ctx.createLinearGradient(0, h * 0.78, 0, h);
  groundSnow.addColorStop(0, 'rgba(224, 242, 254, 0)');
  groundSnow.addColorStop(0.68, 'rgba(224, 242, 254, 0.10)');
  groundSnow.addColorStop(1, 'rgba(241, 245, 249, 0.24)');
  ctx.fillStyle = groundSnow;
  ctx.fillRect(0, h * 0.78, w, h * 0.22);

  // 2. Back-layer distant falling snow (batched into a single Canvas path for max FPS)
  ctx.fillStyle = 'rgba(226, 242, 255, 0.55)';
  ctx.beginPath();
  for (let i = 0; i < state.flakes.length; i++) {
    const f = state.flakes[i];
    if (dt > 0) {
      const sway = Math.sin(elapsed * (1.2 + f.z * 0.8) + f.phase) * (20 * f.z);
      f.x += (f.vx + sway) * dt;
      f.y += f.vy * dt;
      f.rot += f.vrot * dt;
      if (f.y > h + 24) {
        f.y = -18;
        f.x = Math.random() * (w + 160) - 80;
      }
      if (f.x < -40) f.x = w + 36;
      if (f.x > w + 40) f.x = -36;
    }
    if (f.z < 0.55) {
      const px = f.x + parallaxX * 14 * f.z;
      const py = f.y + parallaxY * 10 * f.z;
      const rr = 1.1 + f.z * 2.2;
      ctx.moveTo(px + rr, py);
      ctx.arc(px, py, rr, 0, Math.PI * 2);
    }
  }
  ctx.fill();

  // 3. Flying 5D Cartoon Santa Claus & Reindeer Sleigh sweeping smoothly across the sky
  const speed = 0.058;
  if (dt > 0) {
    state.santaProgress += dt * speed;
    if (state.santaProgress > 1.24) {
      state.santaProgress = -0.24;
      state.santaDir = state.santaDir === 1 ? -1 : 1;
    }
  }
  const u = state.santaProgress;
  const sx =
    (state.santaDir === 1 ? -180 + (w + 360) * u : w + 180 - (w + 360) * u) + parallaxX * 22;
  const arcWave = Math.sin(u * Math.PI * 2.2 + elapsed * 0.65);
  const sy = h * (0.21 + 0.065 * arcWave) + parallaxY * 14;
  const pitch = Math.cos(u * Math.PI * 2.2 + elapsed * 0.65) * 0.11;
  const santaScale = Math.max(0.55, Math.min(1.02, w / 1280)) * (0.94 + Math.sin(u * Math.PI) * 0.14);

  // Emit sparkling golden stardust ribbon behind sleigh runners
  if (dt > 0) {
    state.trailAccum += dt;
    while (state.trailAccum >= 0.028) {
      state.trailAccum -= 0.028;
      state.trail.push({
        x: sx - state.santaDir * 36 * santaScale + (Math.random() - 0.5) * 14,
        y: sy + 10 * santaScale + (Math.random() - 0.5) * 12,
        vx: -state.santaDir * (28 + Math.random() * 44),
        vy: 14 + (Math.random() - 0.35) * 28,
        size: 1.8 + Math.random() * 3.4,
        life: 0,
        maxLife: 0.75 + Math.random() * 0.55,
        hue: Math.random() < 0.3 ? '#ffffff' : Math.random() < 0.7 ? '#fde047' : '#f59e0b',
      });
    }
  }

  // Draw golden stardust trail
  for (let i = state.trail.length - 1; i >= 0; i--) {
    const st = state.trail[i];
    if (dt > 0) {
      st.x += st.vx * dt;
      st.y += st.vy * dt;
      st.life += dt;
    }
    const p = st.life / st.maxLife;
    if (p >= 1) {
      state.trail.splice(i, 1);
      continue;
    }
    ctx.save();
    ctx.globalAlpha = (1 - p) * 0.92;
    ctx.fillStyle = st.hue;
    const r = st.size * (1 - p * 0.45);
    ctx.translate(st.x, st.y);
    ctx.beginPath();
    ctx.moveTo(0, -r * 1.6);
    ctx.lineTo(r * 0.45, -r * 0.45);
    ctx.lineTo(r * 1.6, 0);
    ctx.lineTo(r * 0.45, r * 0.45);
    ctx.lineTo(0, r * 1.6);
    ctx.lineTo(-r * 0.45, r * 0.45);
    ctx.lineTo(-r * 1.6, 0);
    ctx.lineTo(-r * 0.45, -r * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Draw the stylized 5D cartoon Santa & flying reindeer!
  drawStylizedSantaSleigh5D(ctx, sx, sy, santaScale, state.santaDir, elapsed, pitch);

  // 4. Mid & near 5D foreground snowflakes + crystalline stars (cached bokeh sprite -> zero per-frame gradients!)
  const bokehSprite = getSnowBokehSprite();
  for (let i = 0; i < state.flakes.length; i++) {
    const f = state.flakes[i];
    if (f.z < 0.55) continue;
    const px = f.x + parallaxX * 36 * f.z;
    const py = f.y + parallaxY * 26 * f.z;
    const r = 2.0 + f.z * 4.2;

    if (f.crystal) {
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(f.rot);
      ctx.strokeStyle = `rgba(240, 249, 255, ${0.55 + f.z * 0.35})`;
      ctx.lineWidth = 1.2;
      drawSnowCrystal(ctx, r * 1.35);
      ctx.restore();
    } else if (bokehSprite) {
      const sz = r * 2.9;
      ctx.globalAlpha = 0.72 + f.z * 0.25;
      ctx.drawImage(bokehSprite, px - sz * 0.5, py - sz * 0.5, sz, sz);
    } else {
      ctx.fillStyle = 'rgba(240, 249, 255, 0.82)';
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}
