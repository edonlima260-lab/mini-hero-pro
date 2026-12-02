// cidades.js - As 20 Regiões do Bermuda + Portas Interativas + Tirolesas + Barricadas
import * as THREE from 'three';
import { getBermudaHeight, createProceduralTexture } from './terreno.js';

export const BERMUDA_REGIONS = [
  { name: 'Peak', x: 10, z: 15, type: 'peak' },
  { name: 'Clock Tower', x: 65, z: -55, type: 'clock' },
  { name: 'Bimasakti Strip', x: 85, z: 25, type: 'bimasakti' },
  { name: 'Factory', x: -135, z: 135, type: 'factory' },
  { name: 'Pochinok', x: -55, z: 175, type: 'town' },
  { name: 'Mars Electric', x: 35, z: 215, type: 'electric' },
  { name: 'Kota Tua', x: 65, z: 115, type: 'town' },
  { name: 'Cape Town', x: 145, z: 120, type: 'town' },
  { name: 'Sentosa', x: 260, z: 230, type: 'sentosa' },
  { name: 'Keraton', x: 165, z: 35, type: 'town' },
  { name: 'Mill', x: 195, z: -45, type: 'mill' },
  { name: 'Riverside', x: 145, z: -165, type: 'town' },
  { name: 'Plantation', x: 45, z: -215, type: 'farm' },
  { name: 'Graveyard', x: -65, z: -225, type: 'graveyard' },
  { name: 'Bullseye', x: -155, z: -225, type: 'bullseye' },
  { name: 'Shipyard', x: -245, z: -205, type: 'shipyard' },
  { name: 'Observatory', x: -155, z: -115, type: 'observatory' },
  { name: 'Katulistiwa', x: -55, z: -65, type: 'town' },
  { name: 'Hangar', x: -165, z: -25, type: 'hangar' },
  { name: 'Rim Nam Village', x: -225, z: 115, type: 'rimnam' }
];

export function buildBermudaCities(scene) {
  const doors = [];
  const ziplines = [];

  const wallTex = createProceduralTexture('wall');
  const woodTex = createProceduralTexture('wood');
  const doorMat = new THREE.MeshStandardMaterial({ map: woodTex, roughness: 0.6 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x9e3628, roughness: 0.75 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0x5c6670, metalness: 0.5, roughness: 0.4 });
  const coverMat = new THREE.MeshStandardMaterial({ color: 0x7d7a72, roughness: 0.9 });

  // Função para criar casa realista com porta articulada e interior básico
  function createHouse(x, z, rotY = 0, w = 8, d = 8, h = 4.2, colorHex = 0xe8e0d0, customY = null) {
    const y = customY !== null ? customY : getBermudaHeight(x, z);
    const group = new THREE.Group();
    group.position.set(x, y, z);
    group.rotation.y = rotY;

    const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, color: colorHex, roughness: 0.85 });

    // Fundação / Piso elevado (evita terreno atravessar o chão)
    const floor = new THREE.Mesh(new THREE.BoxGeometry(w + 0.4, 0.6, d + 0.4), coverMat);
    floor.position.y = 0.1;
    floor.receiveShadow = true;
    group.add(floor);

    const baseY = 0.4;

    // Paredes laterais e fundo
    const back = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.3), wallMat);
    back.position.set(0, baseY + h / 2, -d / 2);
    back.castShadow = true; back.receiveShadow = true;
    group.add(back);

    const left = new THREE.Mesh(new THREE.BoxGeometry(0.3, h, d), wallMat);
    left.position.set(-w / 2, baseY + h / 2, 0);
    left.castShadow = true; left.receiveShadow = true;
    group.add(left);

    const right = new THREE.Mesh(new THREE.BoxGeometry(0.3, h, d), wallMat);
    right.position.set(w / 2, baseY + h / 2, 0);
    right.castShadow = true; right.receiveShadow = true;
    group.add(right);

    // Parede Frontal com vão de porta (1.4m x 2.4m)
    const doorW = 1.4;
    const doorH = 2.4;
    const sideW = (w - doorW) / 2;

    const frontL = new THREE.Mesh(new THREE.BoxGeometry(sideW, h, 0.3), wallMat);
    frontL.position.set(-w / 2 + sideW / 2, baseY + h / 2, d / 2);
    frontL.castShadow = true;
    group.add(frontL);

    const frontR = new THREE.Mesh(new THREE.BoxGeometry(sideW, h, 0.3), wallMat);
    frontR.position.set(w / 2 - sideW / 2, baseY + h / 2, d / 2);
    frontR.castShadow = true;
    group.add(frontR);

    const topH = h - doorH;
    const frontTop = new THREE.Mesh(new THREE.BoxGeometry(doorW, topH, 0.3), wallMat);
    frontTop.position.set(0, baseY + doorH + topH / 2, d / 2);
    group.add(frontTop);

    // Telhado
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.8, 0.35, d + 0.8), roofMat);
    roof.position.y = baseY + h + 0.17;
    roof.castShadow = true;
    group.add(roof);

    // Mobília interna simples (Mesa + Caixa de Suprimentos estilo Free Fire)
    const table = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.8, 1.0), doorMat);
    table.position.set(-w / 4, baseY + 0.4, -d / 4);
    group.add(table);

    const lootBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.6, 0.6),
      new THREE.MeshStandardMaterial({ color: 0xd4a017, metalness: 0.4 })
    );
    lootBox.position.set(w / 4, baseY + 0.3, -d / 4);
    group.add(lootBox);

    // Porta Articulada (Pivô na dobradiça esquerda)
    const pivot = new THREE.Group();
    pivot.position.set(-doorW / 2, baseY, d / 2);

    const doorMesh = new THREE.Mesh(new THREE.BoxGeometry(doorW - 0.06, doorH - 0.05, 0.12), doorMat);
    doorMesh.position.set(doorW / 2, doorH / 2, 0);
    doorMesh.castShadow = true;
    pivot.add(doorMesh);

    const handle = new THREE.Mesh(
      new THREE.SphereGeometry(0.07),
      new THREE.MeshStandardMaterial({ color: 0xffd700 })
    );
    handle.position.set(doorW - 0.22, doorH * 0.48, 0.1);
    pivot.add(handle);

    group.add(pivot);
    scene.add(group);

    doors.push({ pivot, mesh: doorMesh, open: false, targetAngle: 0 });
  }

  // Barricadas e muros de concreto (cobertura de trocação)
  function addBarricade(x, z, rotY = 0) {
    const y = getBermudaHeight(x, z);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(4.5, 1.3, 0.4), coverMat);
    wall.position.set(x, y + 0.65, z);
    wall.rotation.y = rotY;
    wall.castShadow = true;
    wall.receiveShadow = true;
    scene.add(wall);
  }

  // Construção das 20 regiões
  const palette = [0xf2eadf, 0xd9c7b2, 0xc7d3d4, 0xe6ccb2, 0xd8e2dc];

  BERMUDA_REGIONS.forEach((reg, idx) => {
    const baseY = getBermudaHeight(reg.x, reg.z);

    // Casas padrão ao redor de cada cidade
    const houseCount = reg.type === 'town' || reg.type === 'sentosa' ? 5 : 3;
    for (let i = 0; i < houseCount; i++) {
      const angle = (i / houseCount) * Math.PI * 2 + idx;
      const dist = 16 + (i % 2) * 10;
      const hx = reg.x + Math.cos(angle) * dist;
      const hz = reg.z + Math.sin(angle) * dist;
      const customY = reg.type === 'rimnam' ? 1.8 : null; // Palafitas sobre a água em Rim Nam
      createHouse(hx, hz, -angle + Math.PI / 2, 8.5, 8.5, 4.2, palette[(idx + i) % palette.length], customY);
      addBarricade(hx + Math.sin(angle) * 7, hz - Math.cos(angle) * 7, angle);
    }

    // Marcos icônicos exclusivos de cada região
    if (reg.type === 'clock') {
      // Torre do Relógio (Clock Tower)
      const tower = new THREE.Mesh(new THREE.BoxGeometry(9, 24, 9), new THREE.MeshStandardMaterial({ color: 0x8c583a }));
      tower.position.set(reg.x, baseY + 12, reg.z);
      tower.castShadow = true;
      scene.add(tower);

      const clockFace = new THREE.Mesh(
        new THREE.CylinderGeometry(2.5, 2.5, 0.4, 20),
        new THREE.MeshStandardMaterial({ color: 0xfff8dc })
      );
      clockFace.rotation.x = Math.PI / 2;
      clockFace.position.set(reg.x, baseY + 19, reg.z + 4.6);
      scene.add(clockFace);
    }

    if (reg.type === 'bimasakti') {
      // Chaminé gigante de Bimasakti Strip
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 4.5, 32, 16), metalMat);
      tower.position.set(reg.x, baseY + 16, reg.z);
      tower.castShadow = true;
      scene.add(tower);
    }

    if (reg.type === 'factory') {
      // Estrutura aberta da Factory (pilares + lajes)
      for (let floor = 0; floor < 2; floor++) {
        const slab = new THREE.Mesh(new THREE.BoxGeometry(26, 0.6, 18), metalMat);
        slab.position.set(reg.x, baseY + 5 + floor * 5, reg.z);
        slab.castShadow = true;
        scene.add(slab);
      }
    }

    if (reg.type === 'observatory') {
      // Domo branco do Observatório
      const dome = new THREE.Mesh(
        new THREE.SphereGeometry(9, 20, 14, 0, Math.PI * 2, 0, Math.PI / 2),
        new THREE.MeshStandardMaterial({ color: 0xf5f5f5 })
      );
      dome.position.set(reg.x, baseY + 3, reg.z);
      dome.castShadow = true;
      scene.add(dome);
    }

    if (reg.type === 'shipyard' || reg.type === 'mill') {
      // Galpões industriais e contêineres
      const warehouse = new THREE.Mesh(new THREE.BoxGeometry(18, 8, 12), metalMat);
      warehouse.position.set(reg.x, baseY + 4, reg.z);
      warehouse.castShadow = true;
      scene.add(warehouse);
    }

    if (reg.type === 'hangar') {
      // Pista de pouso do Hangar
      const runway = new THREE.Mesh(
        new THREE.BoxGeometry(14, 0.2, 65),
        new THREE.MeshStandardMaterial({ color: 0x222222 })
      );
      runway.position.set(reg.x - 15, baseY + 0.2, reg.z);
      scene.add(runway);
    }
  });

  // Sistema de Tirolesas (Ziplines conectando pontos estratégicos)
  const cableMat = new THREE.LineBasicMaterial({ color: 0x111111 });
  const poleMat = new THREE.MeshStandardMaterial({ color: 0xd4a017 });

  function createZipline(x1, z1, x2, z2) {
    const start = new THREE.Vector3(x1, getBermudaHeight(x1, z1) + 4.5, z1);
    const end = new THREE.Vector3(x2, getBermudaHeight(x2, z2) + 4.5, z2);

    [start, end].forEach(pt => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 5), poleMat);
      pole.position.set(pt.x, pt.y - 2.2, pt.z);
      scene.add(pole);
    });

    const lineGeo = new THREE.BufferGeometry().setFromPoints([start, end]);
    scene.add(new THREE.Line(lineGeo, cableMat));

    ziplines.push({ start, end });
  }

  createZipline(10, 15, 85, 25);     // Peak -> Bimasakti
  createZipline(195, -45, 145, -165); // Mill -> Riverside
  createZipline(-155, -115, -245, -205); // Observatory -> Shipyard

  return { doors, ziplines };
}
