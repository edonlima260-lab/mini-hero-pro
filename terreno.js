// terreno.js - Relevo completo do Bermuda + Texturas Realistas + Estradas + Natureza
import * as THREE from 'three';

// Gerador de Texturas Realistas (Canvas Procedural - sem precisar baixar imagens externas)
export function createProceduralTexture(type) {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');

  if (type === 'grass') {
    ctx.fillStyle = '#3d6b2c';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 4000; i++) {
      ctx.fillStyle = Math.random() > 0.5 ? '#4a7c36' : '#2f5720';
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
    }
  } else if (type === 'asphalt') {
    ctx.fillStyle = '#2b2d30';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 5000; i++) {
      const v = 35 + Math.floor(Math.random() * 25);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 2, 2);
    }
    // Faixa central amarela
    ctx.fillStyle = '#d4a017';
    ctx.fillRect(124, 0, 8, 256);
  } else if (type === 'wall') {
    ctx.fillStyle = '#d8d2c5';
    ctx.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 3000; i++) {
      ctx.fillStyle = 'rgba(0,0,0,0.04)';
      ctx.fillRect(Math.random() * 256, Math.random() * 256, 4, 4);
    }
  } else if (type === 'wood') {
    ctx.fillStyle = '#5c3a21';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#472b16';
    for (let y = 0; y < 256; y += 16) ctx.fillRect(0, y, 256, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

// Função oficial de relevo do Mapa Bermuda (800x800)
export function getBermudaHeight(x, z) {
  // Ilha Sentosa (Sudeste)
  const dxSentosa = (x - 260) / 85;
  const dzSentosa = (z - 230) / 75;
  const dSentosa = Math.sqrt(dxSentosa * dxSentosa + dzSentosa * dzSentosa);
  if (dSentosa < 1.0) {
    return Math.cos(dSentosa * Math.PI * 0.5) * 8 + 0.5;
  }

  // Canal separando Sentosa do continente
  if (x > 145 && z > 115 && dSentosa >= 1.0) return -3.5;

  // Contorno principal da ilha Bermuda
  const nx = x / 355;
  const nz = z / 345;
  const coastDist = Math.sqrt(nx * nx + nz * nz);
  if (coastDist > 1.03) return -4.0;

  // Base da ilha
  let h = Math.cos(Math.min(coastDist, 1.0) * Math.PI * 0.5) * 6.0;
  if (coastDist < 0.85) h = Math.max(h, 2.2);

  // Rio Norte (entre Plantation e Riverside)
  const riverCurve = -190 + Math.sin(x * 0.012) * 35;
  if (x > -140 && x < 210 && Math.abs(z - riverCurve) < 18) {
    return -2.2;
  }

  // 1. PEAK (Morro central mais alto)
  const dPeak = Math.hypot((x - 10) / 95, (z - 15) / 95);
  if (dPeak < 1.0) h += Math.cos(dPeak * Math.PI * 0.5) * 34;

  // 2. OBSERVATORY (Morro íngreme Noroeste)
  const dObs = Math.hypot((x + 155) / 75, (z + 115) / 75);
  if (dObs < 1.0) h += Math.cos(dObs * Math.PI * 0.5) * 28;

  // 3. MILL (Elevação Nordeste)
  const dMill = Math.hypot((x - 195) / 70, (z + 45) / 70);
  if (dMill < 1.0) h += Math.cos(dMill * Math.PI * 0.5) * 19;

  // 4. CLOCK TOWER / BIMASAKTI (Colina média)
  const dClock = Math.hypot((x - 55) / 75, (z + 55) / 65);
  if (dClock < 1.0) h += Math.cos(dClock * Math.PI * 0.5) * 12;

  return h;
}

export function buildTerrainAndNature(scene) {
  // Oceano
  const ocean = new THREE.Mesh(
    new THREE.PlaneGeometry(2500, 2500),
    new THREE.MeshStandardMaterial({ color: 0x006688, roughness: 0.18, metalness: 0.5 })
  );
  ocean.rotation.x = -Math.PI / 2;
  ocean.position.y = -0.4;
  scene.add(ocean);

  // Malha do Terreno (Alta resolução)
  const geo = new THREE.PlaneGeometry(820, 820, 180, 180);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const colors = [];

  const cSand = new THREE.Color(0xe0cd95);
  const cGrass = new THREE.Color(0x467332);
  const cDirt = new THREE.Color(0x6e5d46);
  const cRock = new THREE.Color(0x696763);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = getBermudaHeight(x, z);
    pos.setY(i, y);

    if (y < 1.1) colors.push(cSand.r, cSand.g, cSand.b);
    else if (y > 24) colors.push(cRock.r, cRock.g, cRock.b);
    else if (y > 16) colors.push(cDirt.r, cDirt.g, cDirt.b);
    else colors.push(cGrass.r, cGrass.g, cGrass.b);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const terrain = new THREE.Mesh(
    geo,
    new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 })
  );
  terrain.receiveShadow = true;
  scene.add(terrain);

  // Estradas que acompanham o relevo
  const roadTex = createProceduralTexture('asphalt');
  const roadMat = new THREE.MeshStandardMaterial({ map: roadTex, roughness: 0.85 });

  function createSlopedRoad(x1, z1, x2, z2, width = 7) {
    const dist = Math.hypot(x2 - x1, z2 - z1);
    const segments = Math.max(4, Math.floor(dist / 8));
    for (let i = 0; i < segments; i++) {
      const t1 = i / segments;
      const t2 = (i + 1) / segments;
      const sx1 = x1 + (x2 - x1) * t1, sz1 = z1 + (z2 - z1) * t1;
      const sx2 = x1 + (x2 - x1) * t2, sz2 = z1 + (z2 - z1) * t2;
      const sy1 = Math.max(getBermudaHeight(sx1, sz1), 0.8);
      const sy2 = Math.max(getBermudaHeight(sx2, sz2), 0.8);

      const segLen = Math.hypot(sx2 - sx1, sz2 - sz1) + 0.3;
      const seg = new THREE.Mesh(new THREE.BoxGeometry(width, 0.25, segLen), roadMat);
      seg.position.set((sx1 + sx2) / 2, (sy1 + sy2) / 2 + 0.12, (sz1 + sz2) / 2);
      seg.lookAt(sx2, sy2 + 0.12, sz2);
      seg.receiveShadow = true;
      scene.add(seg);
    }
  }

  // Malha viária principal do Bermuda
  createSlopedRoad(-220, -210, -80, -230); // Shipyard -> Bullseye
  createSlopedRoad(-80, -230, 80, -220);   // Bullseye -> Plantation
  createSlopedRoad(-220, -210, -170, -40); // Shipyard -> Hangar
  createSlopedRoad(-170, -40, -140, 140);  // Hangar -> Factory
  createSlopedRoad(-140, 140, -10, 195);   // Factory -> Pochinok -> Mars Electric
  createSlopedRoad(-10, 195, 135, 130);    // Mars Electric -> Kota Tua -> Cape Town
  createSlopedRoad(135, 130, 195, -45);    // Cape Town -> Mill
  createSlopedRoad(-50, -55, 65, -55);     // Katulistiwa -> Clock Tower

  // Duas Pontes ligando o continente até SENTOSA
  const bridgeMat = new THREE.MeshStandardMaterial({ color: 0x555555, roughness: 0.7 });
  function createBridge(x1, z1, x2, z2) {
    const len = Math.hypot(x2 - x1, z2 - z1);
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(8, 0.8, len), bridgeMat);
    bridge.position.set((x1 + x2) / 2, 3.2, (z1 + z2) / 2);
    bridge.lookAt(x2, 3.2, z2);
    bridge.castShadow = true;
    bridge.receiveShadow = true;
    scene.add(bridge);
  }
  createBridge(135, 135, 215, 195); // Ponte Oeste de Sentosa
  createBridge(195, 65, 265, 165);  // Ponte Norte de Sentosa

  // Pedras e Rochas nos morros (Cobertura estilo Free Fire)
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x5c5a56, roughness: 0.95 });
  for (let i = 0; i < 90; i++) {
    const rx = Math.sin(i * 91.7) * 280;
    const rz = Math.cos(i * 47.3) * 280;
    const ry = getBermudaHeight(rx, rz);
    if (ry > 3.5) {
      const scale = 1.5 + (i % 4) * 1.1;
      const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(scale, 0), rockMat);
      rock.position.set(rx, ry + scale * 0.4, rz);
      rock.rotation.set(i, i * 0.5, 0);
      rock.castShadow = true;
      rock.receiveShadow = true;
      scene.add(rock);
    }
  }

  // Árvores espalhadas pela ilha
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x4a321f });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x2b5924 });
  for (let i = 0; i < 220; i++) {
    const tx = Math.sin(i * 123.4) * 310;
    const tz = Math.cos(i * 78.9) * 310;
    const ty = getBermudaHeight(tx, tz);
    if (ty > 1.8 && ty < 26) {
      const tree = new THREE.Group();
      const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.45, 3.5), trunkMat);
      trunk.position.y = 1.75; trunk.castShadow = true;
      const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(2.6), leafMat);
      crown.position.y = 4.5; crown.castShadow = true;
      tree.add(trunk, crown);
      tree.position.set(tx, ty, tz);
      scene.add(tree);
    }
  }
}
