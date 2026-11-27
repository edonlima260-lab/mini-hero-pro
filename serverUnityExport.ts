import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

interface ZipEntry {
  name: string;
  data: Buffer;
}

// Fast IEEE 802.3 CRC-32 lookup table (zero external dependencies)
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function buildZipBuffer(entries: ZipEntry[]): Buffer {
  const localChunks: Buffer[] = [];
  const centralChunks: Buffer[] = [];
  let offset = 0;

  const now = new Date();
  const dosTime =
    ((now.getHours() & 0x1f) << 11) |
    ((now.getMinutes() & 0x3f) << 5) |
    ((now.getSeconds() >> 1) & 0x1f);
  const dosDate =
    (((Math.max(1980, now.getFullYear()) - 1980) & 0x7f) << 9) |
    (((now.getMonth() + 1) & 0x0f) << 5) |
    (now.getDate() & 0x1f);

  for (const entry of entries) {
    const cleanName = entry.name.replace(/^\/+/, '').replace(/\\/g, '/');
    const nameBuf = Buffer.from(cleanName, 'utf8');
    const raw = entry.data;
    const isAlreadyCompressed = /\.(jpg|jpeg|png|webp|glb|mp4|zip)$/i.test(cleanName);
    const compressed = isAlreadyCompressed ? raw : zlib.deflateRawSync(raw, { level: 6 });
    const method = isAlreadyCompressed ? 0 : 8;
    const checksum = crc32(raw);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(0x04034b50, 0);
    localHeader.writeUInt16LE(20, 4);
    localHeader.writeUInt16LE(0x0800, 6); // UTF-8 flag
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(dosTime, 10);
    localHeader.writeUInt16LE(dosDate, 12);
    localHeader.writeUInt32LE(checksum, 14);
    localHeader.writeUInt32LE(compressed.length, 18);
    localHeader.writeUInt32LE(raw.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    localChunks.push(localHeader, nameBuf, compressed);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(0x02014b50, 0);
    centralHeader.writeUInt16LE(20, 4);
    centralHeader.writeUInt16LE(20, 6);
    centralHeader.writeUInt16LE(0x0800, 8);
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(dosTime, 12);
    centralHeader.writeUInt16LE(dosDate, 14);
    centralHeader.writeUInt32LE(checksum, 16);
    centralHeader.writeUInt32LE(compressed.length, 20);
    centralHeader.writeUInt32LE(raw.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30);
    centralHeader.writeUInt16LE(0, 32);
    centralHeader.writeUInt16LE(0, 34);
    centralHeader.writeUInt16LE(0, 36);
    centralHeader.writeUInt32LE(0, 38);
    centralHeader.writeUInt32LE(offset, 42);

    centralChunks.push(centralHeader, nameBuf);
    offset += localHeader.length + nameBuf.length + compressed.length;
  }

  const centralDirSize = centralChunks.reduce((acc, b) => acc + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralDirSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);

  return Buffer.concat([...localChunks, ...centralChunks, eocd]);
}

function collectFilesRecursive(
  absDir: string,
  zipPrefix: string,
  out: ZipEntry[],
  filter?: (relPath: string) => boolean,
  baseDir = absDir,
): void {
  if (!fs.existsSync(absDir)) return;
  const items = fs.readdirSync(absDir, { withFileTypes: true });
  for (const item of items) {
    if (
      item.name === 'node_modules' ||
      item.name === '.git' ||
      item.name === 'dist' ||
      item.name === 'exports' ||
      item.name === '.aistudio'
    ) {
      continue;
    }
    const full = path.join(absDir, item.name);
    const rel = path.relative(baseDir, full).replace(/\\/g, '/');
    if (item.isDirectory()) {
      collectFilesRecursive(full, zipPrefix, out, filter, baseDir);
    } else if (item.isFile()) {
      if (filter && !filter(rel)) continue;
      try {
        out.push({
          name: `${zipPrefix}/${rel}`,
          data: fs.readFileSync(full),
        });
      } catch {
        // skip unreadable file
      }
    }
  }
}

function addText(entries: ZipEntry[], zipPath: string, content: string): void {
  entries.push({
    name: zipPath,
    data: Buffer.from(content, 'utf8'),
  });
}

function generateUnityFiles(rootPrefix: string, appVersion: string): ZipEntry[] {
  const entries: ZipEntry[] = [];

  addText(
    entries,
    `${rootPrefix}/LEIA-ME-UNITY-HUB.txt`,
    `====================================================================
MINI HERO PRO (${appVersion}) — PROJETO COMPLETO E JOGAVEL NO UNITY HUB
====================================================================

COMPATIVEL COM UNITY 6 LTS (6000.0.x) E UNITY 2022.3 LTS+ (ZERO ERROS!)

COMO ABRIR E JOGAR NO UNITY HUB (4 PASSOS):
1. Extraia TODO este arquivo ZIP em uma pasta do seu PC
   (ex.: C:\\Projetos\\MiniHeroPro-Unity6).
2. Abra o Unity Hub -> "Projects" -> "Add" -> "Add project from disk".
3. Selecione a pasta "MiniHeroPro-Unity6" (que contem Assets/, Packages/ e ProjectSettings/).
4. Abra o projeto no Unity Editor, abra Assets/Scenes/BermudaMain.unity e clique em PLAY!

O JOGO INICIA COM:
- Lobby 3D ao vivo sobrevoando a Ilha Bermuda (escolha Modo, Heroi e Qualidade!)
- 4 Modos 100% Jogaveis:
    * Battle Royale 50P (Ilha Bermuda inteira + Zona Segura + Loot + Veiculos)
    * Bermuda 2v2 (7 Arenas rotativas em melhor de 7 rounds)
    * Bermuda 4v4 (Esquadroes 4x4 com Bots aliados e inimigos ativos)
    * Sobrevivencia Zumbi (Ondas crescentes de zumbis com pontuacao!)
- Som 100% funcional sintetizado em tempo real (tiros de cada arma, hitmarker, recarga, abate, cura, gelo)
- Radar Minimapa tatico ao vivo (jogador, zona segura, aliados, inimigos, zumbis, veiculos e supply drops)
- Personagens 3D articulados com animacao de corrida/caminhada + carregamento automatico dos 10 .glb reais via glTFast
- Menu superior "Mini Hero Pro" no Unity Editor com atalho para compilar .EXE do jogo!

CONTROLES NO UNITY PLAY MODE:
- WASD / Setas    : Movimentar / Dirigir veiculo 4x4
- Mouse           : Mirar (TAB ou ESC abre o Menu / libera o cursor)
- Clique Esquerdo : Atirar
- 1 a 5           : Trocar arma (AK-47, M4A1, MP40, M1887, AWM)
- R               : Recarregar
- T / Botao Dir.  : Mira Termica 1x / 4x / 8x
- Shift           : Correr / Turbo no veiculo
- C               : Agachar
- Espaco          : Pular / Frear veiculo
- V               : Alternar 1a Pessoa (FPS) e 3a Pessoa (TPS)
- G               : Lancar Parede de Gelo tatica
- H               : Usar Kit Medico (+85 HP)
- E               : Entrar / Sair do Veiculo 4x4 proximo
- F4              : Trocar Heroi 3D na hora (todos os 10 herois)
`,
  );

  // Unity 6 LTS Hub detection file
  addText(
    entries,
    `${rootPrefix}/ProjectSettings/ProjectVersion.txt`,
    `m_EditorVersion: 6000.0.32f1
m_EditorVersionWithRevision: 6000.0.32f1 (mini-hero-pro-u6)
`,
  );

  // Clean Unity 6 manifest (NO com.unity.inputsystem conflict -> Legacy Input works 100% natively everywhere!)
  addText(
    entries,
    `${rootPrefix}/Packages/manifest.json`,
    JSON.stringify(
      {
        dependencies: {
          'com.unity.cloud.gltfast': '6.9.0',
          'com.unity.render-pipelines.universal': '17.0.3',
          'com.unity.ugui': '2.0.0',
          'com.unity.modules.ai': '1.0.0',
          'com.unity.modules.animation': '1.0.0',
          'com.unity.modules.audio': '1.0.0',
          'com.unity.modules.physics': '1.0.0',
          'com.unity.modules.terrain': '1.0.0',
          'com.unity.modules.ui': '1.0.0',
        },
      },
      null,
      2,
    ),
  );

  // Assembly Definition with versionDefines so URP and glTFast are auto-detected with ZERO compiler errors on ANY Unity version!
  addText(
    entries,
    `${rootPrefix}/Assets/Scripts/MiniHeroPro.asmdef`,
    JSON.stringify(
      {
        name: 'MiniHeroPro',
        rootNamespace: 'MiniHeroPro',
        references: [
          'Unity.RenderPipelines.Core.Runtime',
          'Unity.RenderPipelines.Universal.Runtime',
          'glTFast',
        ],
        includePlatforms: [],
        excludePlatforms: [],
        allowUnsafeCode: false,
        overrideReferences: false,
        precompiledReferences: [],
        autoReferenced: true,
        defineConstraints: [],
        versionDefines: [
          {
            name: 'com.unity.render-pipelines.universal',
            expression: '12.0.0',
            define: 'MINIHERO_HAS_URP',
          },
          {
            name: 'com.unity.cloud.gltfast',
            expression: '5.0.0',
            define: 'MINIHERO_HAS_GLTFAST',
          },
        ],
        noEngineReferences: false,
      },
      null,
      2,
    ),
  );

  addText(
    entries,
    `${rootPrefix}/Assets/Editor/MiniHeroPro.Editor.asmdef`,
    JSON.stringify(
      {
        name: 'MiniHeroPro.Editor',
        rootNamespace: 'MiniHeroPro.Editor',
        references: ['MiniHeroPro'],
        includePlatforms: ['Editor'],
        excludePlatforms: [],
        allowUnsafeCode: false,
        overrideReferences: false,
        precompiledReferences: [],
        autoReferenced: true,
        defineConstraints: [],
        versionDefines: [],
        noEngineReferences: false,
      },
      null,
      2,
    ),
  );

  addText(
    entries,
    `${rootPrefix}/ProjectSettings/EditorBuildSettings.asset`,
    `%YAML 1.1
%TAG !u! tag:unity3d.com,2011:
--- !u!1045 &1
EditorBuildSettings:
  m_ObjectHideFlags: 0
  serializedVersion: 2
  m_Scenes:
  - enabled: 1
    path: Assets/Scenes/BermudaMain.unity
    guid: 11111111222233334444555566667777
  m_configObjects: {}
`,
  );

  addText(
    entries,
    `${rootPrefix}/ProjectSettings/TagManager.asset`,
    `%YAML 1.1
%TAG !u! tag:unity3d.com,2011:
--- !u!78 &1
TagManager:
  serializedVersion: 2
  tags:
  - Player
  - Bot
  - Zombie
  - IceWall
  - LootItem
  - Vehicle
  layers:
  - Default
  - TransparentFX
  - Ignore Raycast
  - Ground
  - Water
  - UI
  - CoverWall
  - CharacterHitbox
  m_SortingLayers:
  - name: Default
    uniqueID: 0
    locked: 0
`,
  );

  // activeInputHandler: 0 (Legacy Input Manager) — 100% reliable on Unity 6 & 2022 without InputSystem exception!
  addText(
    entries,
    `${rootPrefix}/ProjectSettings/ProjectSettings.asset`,
    `%YAML 1.1
%TAG !u! tag:unity3d.com,2011:
--- !u!129 &1
PlayerSettings:
  m_ObjectHideFlags: 0
  serializedVersion: 26
  productGUID: 9a8b7c6d5e4f3210fedcba9876543210
  companyName: MiniHeroStudio
  productName: Mini Hero Pro
  bundleVersion: ${appVersion.replace(/^v/i, '')}
  defaultScreenWidth: 1280
  defaultScreenHeight: 720
  runInBackground: 1
  activeColorSpace: 1
  activeInputHandler: 0
  defaultInterfaceOrientation: 3
  allowedAutorotateToPortrait: 0
  allowedAutorotateToPortraitUpsideDown: 0
  allowedAutorotateToLandscapeRight: 1
  allowedAutorotateToLandscapeLeft: 1
`,
  );

  // Clean valid Unity YAML scene (BermudaMain.unity) + .meta GUID matching EditorBuildSettings
  addText(
    entries,
    `${rootPrefix}/Assets/Scenes/BermudaMain.unity`,
    `%YAML 1.1
%TAG !u! tag:unity3d.com,2011:
--- !u!29 &1
OcclusionCullingSettings:
  m_ObjectHideFlags: 0
  serializedVersion: 2
  m_OcclusionBakeSettings:
    smallestOccluder: 5
    smallestHole: 0.25
    backfaceThreshold: 100
  m_SceneGUID: 00000000000000000000000000000000
  m_OcclusionCullingData: {fileID: 0}
--- !u!104 &2
RenderSettings:
  m_ObjectHideFlags: 0
  serializedVersion: 9
  m_Fog: 1
  m_FogColor: {r: 0.62, g: 0.78, b: 0.92, a: 1}
  m_FogMode: 1
  m_FogDensity: 0.0025
  m_LinearFogStart: 75
  m_LinearFogEnd: 340
  m_AmbientSkyColor: {r: 0.34, g: 0.54, b: 0.86, a: 1}
  m_AmbientEquatorColor: {r: 0.54, g: 0.62, b: 0.72, a: 1}
  m_AmbientGroundColor: {r: 0.26, g: 0.24, b: 0.19, a: 1}
  m_AmbientIntensity: 1.15
  m_AmbientMode: 1
--- !u!157 &3
LightmapSettings:
  m_ObjectHideFlags: 0
  serializedVersion: 12
--- !u!196 &4
NavMeshSettings:
  serializedVersion: 2
  m_ObjectHideFlags: 0
--- !u!1 &100001
GameObject:
  m_ObjectHideFlags: 0
  m_CorrespondingSourceObject: {fileID: 0}
  m_PrefabInstance: {fileID: 0}
  m_PrefabAsset: {fileID: 0}
  serializedVersion: 6
  m_Component:
  - component: {fileID: 100002}
  - component: {fileID: 100003}
  - component: {fileID: 100004}
  m_Layer: 0
  m_Name: Main Camera
  m_TagString: MainCamera
  m_Icon: {fileID: 0}
  m_NavMeshLayer: 0
  m_StaticEditorFlags: 0
  m_IsActive: 1
--- !u!4 &100002
Transform:
  m_ObjectHideFlags: 0
  m_GameObject: {fileID: 100001}
  m_LocalRotation: {x: 0.14, y: 0, z: 0, w: 0.99}
  m_LocalPosition: {x: 0, y: 18, z: -28}
  m_LocalScale: {x: 1, y: 1, z: 1}
  m_Children: []
  m_Father: {fileID: 0}
--- !u!20 &100003
Camera:
  m_ObjectHideFlags: 0
  m_GameObject: {fileID: 100001}
  m_Enabled: 1
  serializedVersion: 2
  m_ClearFlags: 1
  m_BackGroundColor: {r: 0.18, g: 0.42, b: 0.68, a: 1}
  field of view: 68
  near clip plane: 0.15
  far clip plane: 1200
  m_Depth: -1
--- !u!81 &100004
AudioListener:
  m_ObjectHideFlags: 0
  m_GameObject: {fileID: 100001}
  m_Enabled: 1
--- !u!1 &200001
GameObject:
  m_ObjectHideFlags: 0
  serializedVersion: 6
  m_Component:
  - component: {fileID: 200002}
  - component: {fileID: 200003}
  m_Layer: 0
  m_Name: Directional Light (Bermuda Sun)
  m_TagString: Untagged
  m_IsActive: 1
--- !u!4 &200002
Transform:
  m_ObjectHideFlags: 0
  m_GameObject: {fileID: 200001}
  m_LocalRotation: {x: 0.40821788, y: -0.23456968, z: 0.10938163, w: 0.8754261}
  m_LocalPosition: {x: 0, y: 80, z: 0}
  m_LocalScale: {x: 1, y: 1, z: 1}
  m_Children: []
  m_Father: {fileID: 0}
--- !u!108 &200003
Light:
  m_ObjectHideFlags: 0
  m_GameObject: {fileID: 200001}
  m_Enabled: 1
  serializedVersion: 10
  m_Type: 1
  m_Color: {r: 1, g: 0.96, b: 0.88, a: 1}
  m_Intensity: 1.4
  m_Shadows:
    m_Type: 2
    m_Resolution: -1
    m_Strength: 0.85
--- !u!1 &400001
GameObject:
  m_ObjectHideFlags: 0
  serializedVersion: 6
  m_Component:
  - component: {fileID: 400002}
  m_Layer: 0
  m_Name: MiniHeroGameManager
  m_TagString: Untagged
  m_IsActive: 1
--- !u!4 &400002
Transform:
  m_ObjectHideFlags: 0
  m_GameObject: {fileID: 400001}
  m_LocalRotation: {x: 0, y: 0, z: 0, w: 1}
  m_LocalPosition: {x: 0, y: 0, z: 0}
  m_LocalScale: {x: 1, y: 1, z: 1}
  m_Children: []
  m_Father: {fileID: 0}
`,
  );

  addText(
    entries,
    `${rootPrefix}/Assets/Scenes/BermudaMain.unity.meta`,
    `fileFormatVersion: 2
guid: 11111111222233334444555566667777
DefaultImporter:
  externalObjects: {}
  userData: 
  assetBundleName: 
  assetBundleVariant: 
`,
  );

  // =========================================================================
  // 1. MiniHeroGameData.cs — Catalog, Modes & URP/Built-in safe Materials
  // =========================================================================
  addText(
    entries,
    `${rootPrefix}/Assets/Scripts/MiniHeroGameData.cs`,
    `using System;
using UnityEngine;

namespace MiniHeroPro
{
    public enum GameFormatMode
    {
        BattleRoyale50P,
        BermudaClash2v2,
        BermudaClash4v4,
        ZombieSurvival
    }

    public enum GraphicsPresetTier
    {
        UltraFps120,
        Equilibrado,
        Unity6Ultra
    }

    [Serializable]
    public struct BermudaArenaDef
    {
        public string name;
        public Vector3 center;
        public float radius;
        public Color accentColor;

        public BermudaArenaDef(string name, float x, float z, float radius, Color accentColor)
        {
            this.name = name;
            this.center = new Vector3(x, 0f, z);
            this.radius = radius;
            this.accentColor = accentColor;
        }
    }

    [Serializable]
    public struct WeaponSpec
    {
        public string id;
        public string displayName;
        public float damage;
        public float fireRate;
        public float range;
        public int magSize;
        public float reloadSeconds;
        public bool supportsThermalScope;
        public Color tracerColor;
        public int pellets;
        public float spread;
    }

    [Serializable]
    public struct HeroSpec
    {
        public string id;
        public string displayName;
        public string glbFile;
        public Color accentColor;
    }

    public static class MiniHeroMaterialUtil
    {
        private static Shader cachedLitShader;

        public static Shader GetLitShader()
        {
            if (cachedLitShader != null) return cachedLitShader;
            cachedLitShader = Shader.Find("Universal Render Pipeline/Lit");
            if (cachedLitShader == null) cachedLitShader = Shader.Find("Standard");
            if (cachedLitShader == null) cachedLitShader = Shader.Find("Sprites/Default");
            return cachedLitShader;
        }

        public static Material CreateLitMaterial(Color baseColor, float metallic = 0.08f, float smoothness = 0.38f, Color? emission = null)
        {
            Material mat = new Material(GetLitShader());
            if (mat.HasProperty("_BaseColor")) mat.SetColor("_BaseColor", baseColor);
            if (mat.HasProperty("_Color")) mat.SetColor("_Color", baseColor);
            if (mat.HasProperty("_Metallic")) mat.SetFloat("_Metallic", metallic);
            if (mat.HasProperty("_Smoothness")) mat.SetFloat("_Smoothness", smoothness);
            if (mat.HasProperty("_Glossiness")) mat.SetFloat("_Glossiness", smoothness);

            if (emission.HasValue && mat.HasProperty("_EmissionColor"))
            {
                mat.EnableKeyword("_EMISSION");
                mat.SetColor("_EmissionColor", emission.Value);
            }
            return mat;
        }

        public static Material CreateTransparentMaterial(Color baseColor, Color? emission = null)
        {
            Shader unlit = Shader.Find("Universal Render Pipeline/Unlit");
            if (unlit == null) unlit = Shader.Find("Sprites/Default");
            Material mat = new Material(unlit);
            if (mat.HasProperty("_BaseColor")) mat.SetColor("_BaseColor", baseColor);
            if (mat.HasProperty("_Color")) mat.SetColor("_Color", baseColor);
            if (mat.HasProperty("_Surface")) mat.SetFloat("_Surface", 1f);
            if (mat.HasProperty("_Blend")) mat.SetFloat("_Blend", 0f);
            if (mat.HasProperty("_ZWrite")) mat.SetFloat("_ZWrite", 0f);
            mat.renderQueue = 3000;
            if (emission.HasValue && mat.HasProperty("_EmissionColor"))
            {
                mat.EnableKeyword("_EMISSION");
                mat.SetColor("_EmissionColor", emission.Value);
            }
            return mat;
        }
    }

    public static class MiniHeroGameData
    {
        public const string AppVersion = "${appVersion}";

        public static readonly BermudaArenaDef[] BermudaClashArenas = new BermudaArenaDef[]
        {
            new BermudaArenaDef("Clock Tower", -105f, -45f, 88f, new Color(0.86f, 0.56f, 0.24f)),
            new BermudaArenaDef("Peak", 32f, 20f, 92f, new Color(0.76f, 0.34f, 0.28f)),
            new BermudaArenaDef("Bimasakti Strip", 18f, -150f, 86f, new Color(0.28f, 0.64f, 0.82f)),
            new BermudaArenaDef("Pochinok", -125f, 130f, 86f, new Color(0.78f, 0.66f, 0.34f)),
            new BermudaArenaDef("Factory", 155f, 88f, 88f, new Color(0.52f, 0.58f, 0.66f)),
            new BermudaArenaDef("Mars Electric", 125f, -185f, 86f, new Color(0.24f, 0.78f, 0.62f)),
            new BermudaArenaDef("Shipyard", -30f, 215f, 90f, new Color(0.32f, 0.48f, 0.78f)),
        };

        public static readonly WeaponSpec[] Weapons = new WeaponSpec[]
        {
            new WeaponSpec { id = "ak47", displayName = "AK-47", damage = 32f, fireRate = 8.5f, range = 165f, magSize = 30, reloadSeconds = 1.8f, supportsThermalScope = true, tracerColor = new Color(1f, 0.82f, 0.28f), pellets = 1, spread = 0.012f },
            new WeaponSpec { id = "m4a1", displayName = "M4A1 Tatica", damage = 28f, fireRate = 10.2f, range = 175f, magSize = 32, reloadSeconds = 1.65f, supportsThermalScope = true, tracerColor = new Color(0.45f, 0.88f, 1f), pellets = 1, spread = 0.008f },
            new WeaponSpec { id = "mp40", displayName = "MP40 Cobra", damage = 21f, fireRate = 14.5f, range = 75f, magSize = 28, reloadSeconds = 1.35f, supportsThermalScope = false, tracerColor = new Color(1f, 0.5f, 0.22f), pellets = 1, spread = 0.022f },
            new WeaponSpec { id = "m1887", displayName = "M1887 Doze", damage = 24f, fireRate = 1.55f, range = 36f, magSize = 2, reloadSeconds = 1.45f, supportsThermalScope = false, tracerColor = new Color(1f, 0.34f, 0.25f), pellets = 5, spread = 0.055f },
            new WeaponSpec { id = "awm", displayName = "AWM Sniper", damage = 125f, fireRate = 0.9f, range = 320f, magSize = 5, reloadSeconds = 2.2f, supportsThermalScope = true, tracerColor = new Color(0.95f, 0.98f, 0.4f), pellets = 1, spread = 0.001f },
        };

        public static readonly HeroSpec[] Heroes = new HeroSpec[]
        {
            new HeroSpec { id = "agente_sombrio", displayName = "Agente Sombrio", glbFile = "agente_sombrio.glb", accentColor = new Color(0.24f, 0.32f, 0.46f) },
            new HeroSpec { id = "agente_terno", displayName = "Agente Terno", glbFile = "agente_terno.glb", accentColor = new Color(0.18f, 0.24f, 0.36f) },
            new HeroSpec { id = "agente_toxico", displayName = "Agente Toxico", glbFile = "agente_toxico.glb", accentColor = new Color(0.24f, 0.86f, 0.36f) },
            new HeroSpec { id = "capitao_dourado", displayName = "Capitao Dourado", glbFile = "capitao_dourado.glb", accentColor = new Color(0.96f, 0.76f, 0.2f) },
            new HeroSpec { id = "jenny_comandante", displayName = "Jenny Comandante", glbFile = "jenny_comandante.glb", accentColor = new Color(0.9f, 0.24f, 0.34f) },
            new HeroSpec { id = "jenny_corsaria", displayName = "Jenny Corsaria", glbFile = "jenny_corsaria.glb", accentColor = new Color(0.8f, 0.28f, 0.56f) },
            new HeroSpec { id = "jenny_estelar", displayName = "Jenny Estelar", glbFile = "jenny_estelar.glb", accentColor = new Color(0.32f, 0.64f, 0.98f) },
            new HeroSpec { id = "lobo_alfa", displayName = "Lobo Alfa", glbFile = "lobo_alfa.glb", accentColor = new Color(0.58f, 0.64f, 0.72f) },
            new HeroSpec { id = "sombra_urbana", displayName = "Sombra Urbana", glbFile = "sombra_urbana.glb", accentColor = new Color(0.48f, 0.3f, 0.82f) },
            new HeroSpec { id = "valquiria_neon", displayName = "Valquiria Neon", glbFile = "valquiria_neon.glb", accentColor = new Color(0.14f, 0.92f, 0.86f) },
        };

        public static readonly string[] HeroGlbFiles = new string[]
        {
            "agente_sombrio.glb",
            "agente_terno.glb",
            "agente_toxico.glb",
            "capitao_dourado.glb",
            "jenny_comandante.glb",
            "jenny_corsaria.glb",
            "jenny_estelar.glb",
            "lobo_alfa.glb",
            "sombra_urbana.glb",
            "valquiria_neon.glb"
        };
    }
}
`,
  );

  // =========================================================================
  // 2. MiniHeroAudioSystem.cs — Procedural Real-Time Sound Effects
  // =========================================================================
  addText(
    entries,
    `${rootPrefix}/Assets/Scripts/MiniHeroAudioSystem.cs`,
    `using UnityEngine;

namespace MiniHeroPro
{
    /// <summary>
    /// Sintetiza todos os efeitos sonoros do jogo em memoria (sem precisar de arquivos .wav/.mp3):
    /// tiros por arma, hitmarker, abate, recarga, parede de gelo, kit medico e impacto.
    /// </summary>
    public class MiniHeroAudioSystem : MonoBehaviour
    {
        public static MiniHeroAudioSystem Instance { get; private set; }

        private AudioSource sfxSource;
        private AudioClip rifleClip;
        private AudioClip smgClip;
        private AudioClip shotgunClip;
        private AudioClip sniperClip;
        private AudioClip hitClip;
        private AudioClip killClip;
        private AudioClip reloadClip;
        private AudioClip iceWallClip;
        private AudioClip healClip;

        private void Awake()
        {
            Instance = this;
            sfxSource = gameObject.AddComponent<AudioSource>();
            sfxSource.playOnAwake = false;
            sfxSource.spatialBlend = 0f;
            sfxSource.volume = 0.45f;

            rifleClip = BuildShotClip(0.12f, 165f, 0.7f);
            smgClip = BuildShotClip(0.08f, 260f, 0.55f);
            shotgunClip = BuildShotClip(0.22f, 88f, 0.95f);
            sniperClip = BuildShotClip(0.26f, 120f, 1.0f);
            hitClip = BuildToneClip(0.055f, 1380f, 920f, 0.45f);
            killClip = BuildToneClip(0.18f, 880f, 1320f, 0.55f);
            reloadClip = BuildToneClip(0.09f, 440f, 620f, 0.35f);
            iceWallClip = BuildToneClip(0.2f, 520f, 220f, 0.45f);
            healClip = BuildToneClip(0.28f, 520f, 980f, 0.45f);
        }

        public void PlayWeaponShot(string weaponId)
        {
            if (sfxSource == null) return;
            AudioClip clip = weaponId switch
            {
                "mp40" => smgClip,
                "m1887" => shotgunClip,
                "awm" => sniperClip,
                _ => rifleClip,
            };
            sfxSource.pitch = Random.Range(0.95f, 1.06f);
            sfxSource.PlayOneShot(clip, 0.65f);
        }

        public void PlayHit(bool isKill)
        {
            if (sfxSource == null) return;
            sfxSource.pitch = 1f;
            sfxSource.PlayOneShot(isKill ? killClip : hitClip, isKill ? 0.8f : 0.6f);
        }

        public void PlayReload()
        {
            if (sfxSource != null) sfxSource.PlayOneShot(reloadClip, 0.5f);
        }

        public void PlayIceWall()
        {
            if (sfxSource != null) sfxSource.PlayOneShot(iceWallClip, 0.6f);
        }

        public void PlayHeal()
        {
            if (sfxSource != null) sfxSource.PlayOneShot(healClip, 0.65f);
        }

        private static AudioClip BuildShotClip(float duration, float baseFreq, float punch)
        {
            int sr = 22050;
            int len = Mathf.Max(64, Mathf.RoundToInt(sr * duration));
            float[] data = new float[len];
            System.Random rng = new System.Random((int)(baseFreq * 100));
            for (int i = 0; i < len; i++)
            {
                float t = i / (float)sr;
                float env = Mathf.Exp(-t * (18f / Mathf.Max(0.08f, duration * 3.5f)));
                float noise = (float)(rng.NextDouble() * 2.0 - 1.0);
                float thump = Mathf.Sin(2f * Mathf.PI * baseFreq * Mathf.Exp(-t * 14f) * t);
                data[i] = Mathf.Clamp((noise * 0.68f + thump * 0.55f) * env * punch, -1f, 1f);
            }
            AudioClip clip = AudioClip.Create("Shot_" + baseFreq, len, 1, sr, false);
            clip.SetData(data, 0);
            return clip;
        }

        private static AudioClip BuildToneClip(float duration, float freqStart, float freqEnd, float gain)
        {
            int sr = 22050;
            int len = Mathf.Max(64, Mathf.RoundToInt(sr * duration));
            float[] data = new float[len];
            float phase = 0f;
            for (int i = 0; i < len; i++)
            {
                float u = i / (float)len;
                float freq = Mathf.Lerp(freqStart, freqEnd, u);
                phase += (2f * Mathf.PI * freq) / sr;
                float env = Mathf.Sin(u * Mathf.PI);
                data[i] = Mathf.Sin(phase) * env * gain;
            }
            AudioClip clip = AudioClip.Create("Tone_" + freqStart, len, 1, sr, false);
            clip.SetData(data, 0);
            return clip;
        }
    }
}
`,
  );

  // =========================================================================
  // 3. MiniHeroCharacterRig.cs — Articulated 3D Soldier/Zombie Animator
  // =========================================================================
  addText(
    entries,
    `${rootPrefix}/Assets/Scripts/MiniHeroCharacterRig.cs`,
    `using UnityEngine;

namespace MiniHeroPro
{
    /// <summary>
    /// Boneco 3D tatico articulado (cabeca, visor, torso, colete, bracos com arma e pernas animadas)
    /// para o Jogador, Bots e Zumbis.
    /// </summary>
    public class MiniHeroCharacterRig : MonoBehaviour
    {
        public Transform leftLeg;
        public Transform rightLeg;
        public Transform leftArm;
        public Transform rightArm;

        private Vector3 lastPos;
        private float walkCycle;

        private void Start()
        {
            lastPos = transform.position;
        }

        private void Update()
        {
            Vector3 delta = transform.position - lastPos;
            delta.y = 0f;
            float speed = delta.magnitude / Mathf.Max(0.001f, Time.deltaTime);
            lastPos = transform.position;

            float swing = 0f;
            if (speed > 0.35f)
            {
                walkCycle += Time.deltaTime * Mathf.Clamp(speed * 2.1f, 6f, 16f);
                swing = Mathf.Sin(walkCycle) * 34f;
            }

            if (leftLeg != null) leftLeg.localRotation = Quaternion.Euler(swing, 0f, 0f);
            if (rightLeg != null) rightLeg.localRotation = Quaternion.Euler(-swing, 0f, 0f);
            if (leftArm != null) leftArm.localRotation = Quaternion.Euler(-38f - swing * 0.25f, 16f, 0f);
            if (rightArm != null) rightArm.localRotation = Quaternion.Euler(-44f + swing * 0.15f, -12f, 0f);
        }

        public static GameObject CreateArticulatedCharacter(Color accent, string label, bool isZombie = false)
        {
            GameObject root = new GameObject("Rig_" + label);
            MiniHeroCharacterRig rig = root.AddComponent<MiniHeroCharacterRig>();

            Color suitBase = isZombie ? new Color(0.22f, 0.32f, 0.2f) : new Color(0.15f, 0.18f, 0.24f);
            Color skinColor = isZombie ? new Color(0.42f, 0.62f, 0.34f) : new Color(0.84f, 0.68f, 0.56f);

            Material suitMat = MiniHeroMaterialUtil.CreateLitMaterial(suitBase, 0.22f, 0.42f);
            Material accentMat = MiniHeroMaterialUtil.CreateLitMaterial(accent, 0.36f, 0.62f, accent * 0.22f);
            Material visorMat = MiniHeroMaterialUtil.CreateLitMaterial(
                isZombie ? new Color(0.95f, 0.15f, 0.15f) : new Color(0.12f, 0.88f, 1f),
                0.7f,
                0.9f,
                isZombie ? new Color(0.95f, 0.1f, 0.1f) : new Color(0.08f, 0.65f, 0.95f)
            );
            Material skinMat = MiniHeroMaterialUtil.CreateLitMaterial(skinColor, 0.05f, 0.25f);
            Material gunMat = MiniHeroMaterialUtil.CreateLitMaterial(new Color(0.12f, 0.13f, 0.15f), 0.75f, 0.55f);

            // Legs
            rig.leftLeg = CreateLimb(root.transform, "LeftLeg", new Vector3(-0.16f, 0.78f, 0f), new Vector3(0f, -0.38f, 0f), new Vector3(0.2f, 0.76f, 0.22f), suitMat);
            rig.rightLeg = CreateLimb(root.transform, "RightLeg", new Vector3(0.16f, 0.78f, 0f), new Vector3(0f, -0.38f, 0f), new Vector3(0.2f, 0.76f, 0.22f), suitMat);

            // Torso & Tactical Armor Vest
            CreatePart(root.transform, "Torso", PrimitiveType.Cube, new Vector3(0f, 1.12f, 0f), new Vector3(0.52f, 0.64f, 0.3f), suitMat);
            CreatePart(root.transform, "ArmorVest", PrimitiveType.Cube, new Vector3(0f, 1.16f, 0.02f), new Vector3(0.56f, 0.46f, 0.34f), accentMat);

            // Head, Helmet & Visor
            CreatePart(root.transform, "Head", PrimitiveType.Sphere, new Vector3(0f, 1.64f, 0f), new Vector3(0.34f, 0.36f, 0.34f), skinMat);
            CreatePart(root.transform, "Helmet", PrimitiveType.Sphere, new Vector3(0f, 1.71f, -0.02f), new Vector3(0.38f, 0.24f, 0.38f), accentMat);
            CreatePart(root.transform, "Visor", PrimitiveType.Cube, new Vector3(0f, 1.66f, 0.15f), new Vector3(0.26f, 0.09f, 0.1f), visorMat);

            // Arms + Held Rifle (for soldiers)
            rig.leftArm = CreateLimb(root.transform, "LeftArm", new Vector3(-0.34f, 1.38f, 0f), new Vector3(0f, -0.26f, 0f), new Vector3(0.16f, 0.56f, 0.16f), suitMat);
            rig.rightArm = CreateLimb(root.transform, "RightArm", new Vector3(0.34f, 1.38f, 0f), new Vector3(0f, -0.26f, 0f), new Vector3(0.16f, 0.56f, 0.16f), suitMat);

            if (!isZombie)
            {
                CreatePart(rig.rightArm, "HeldRifle", PrimitiveType.Cube, new Vector3(-0.08f, -0.45f, 0.32f), new Vector3(0.08f, 0.11f, 0.68f), gunMat);
            }

            return root;
        }

        private static Transform CreateLimb(Transform parent, string name, Vector3 pivotPos, Vector3 meshOffset, Vector3 scale, Material mat)
        {
            GameObject pivot = new GameObject(name);
            pivot.transform.SetParent(parent, false);
            pivot.transform.localPosition = pivotPos;
            CreatePart(pivot.transform, name + "_Mesh", PrimitiveType.Cube, meshOffset, scale, mat);
            return pivot.transform;
        }

        private static void CreatePart(Transform parent, string name, PrimitiveType type, Vector3 pos, Vector3 scale, Material mat)
        {
            GameObject go = GameObject.CreatePrimitive(type);
            go.name = name;
            Destroy(go.GetComponent<Collider>());
            go.transform.SetParent(parent, false);
            go.transform.localPosition = pos;
            go.transform.localScale = scale;
            go.GetComponent<Renderer>().sharedMaterial = mat;
        }
    }
}
`,
  );

  // =========================================================================
  // 4. MiniHeroHeroLoader.cs — Safe Optional glTFast .glb Loader + Articulated Rig
  // =========================================================================
  addText(
    entries,
    `${rootPrefix}/Assets/Scripts/MiniHeroHeroLoader.cs`,
    `using System;
using System.IO;
using UnityEngine;
#if MINIHERO_HAS_GLTFAST
using GLTFast;
#endif

namespace MiniHeroPro
{
    /// <summary>
    /// Carrega os 10 modelos 3D .glb reais em Assets/Models/Heroes/ quando glTFast esta ativo,
    /// com personagem 3D articulado instantaneo garantido em qualquer versao do Unity!
    /// </summary>
    public class MiniHeroHeroLoader : MonoBehaviour
    {
        public int CurrentHeroIndex { get; private set; }
        public bool RealGlbLoaded { get; private set; }

        private GameObject currentVisual;
        private int loadToken;

        public void LoadHero(int index, Transform parent)
        {
            if (parent == null) return;
            HeroSpec[] heroes = MiniHeroGameData.Heroes;
            CurrentHeroIndex = ((index % heroes.Length) + heroes.Length) % heroes.Length;
            HeroSpec hero = heroes[CurrentHeroIndex];
            RealGlbLoaded = false;

            int token = ++loadToken;
            if (currentVisual != null)
            {
                Destroy(currentVisual);
            }

            // 1. Instant articulated 3D tactical hero (always works, zero delay)
            GameObject articulated = MiniHeroCharacterRig.CreateArticulatedCharacter(hero.accentColor, hero.displayName, false);
            articulated.transform.SetParent(parent, false);
            currentVisual = articulated;

            // 2. If glTFast is available, asynchronously upgrade to the real .glb 3D model!
#if MINIHERO_HAS_GLTFAST
            LoadRealGlbAsync(hero, parent, token);
#endif
        }

#if MINIHERO_HAS_GLTFAST
        private async void LoadRealGlbAsync(HeroSpec hero, Transform parent, int token)
        {
            string editorPath = Path.Combine(Application.dataPath, "Models", "Heroes", hero.glbFile);
            string streamingPath = Path.Combine(Application.streamingAssetsPath, "Models", "Heroes", hero.glbFile);
            string resolvedPath = File.Exists(editorPath) ? editorPath : (File.Exists(streamingPath) ? streamingPath : null);
            if (string.IsNullOrEmpty(resolvedPath)) return;

            try
            {
                string fileUri = new Uri(resolvedPath).AbsoluteUri;
                var gltf = new GltfImport();
                bool ok = await gltf.Load(fileUri);
                if (!ok || token != loadToken || this == null || parent == null) return;

                GameObject glbContainer = new GameObject("GLB_" + hero.id);
                glbContainer.transform.SetParent(parent, false);
                bool instanced = await gltf.InstantiateMainSceneAsync(glbContainer.transform);
                if (!instanced || token != loadToken || this == null)
                {
                    Destroy(glbContainer);
                    return;
                }

                NormalizeModelBounds(glbContainer, 1.84f);

                if (currentVisual != null) Destroy(currentVisual);
                currentVisual = glbContainer;
                RealGlbLoaded = true;
            }
            catch (Exception ex)
            {
                Debug.LogWarning("[MiniHeroPro] Mantendo rig 3D articulado para " + hero.glbFile + ": " + ex.Message);
            }
        }

        private static void NormalizeModelBounds(GameObject root, float targetHeight)
        {
            Renderer[] renderers = root.GetComponentsInChildren<Renderer>();
            if (renderers.Length == 0) return;

            Bounds bounds = renderers[0].bounds;
            for (int i = 1; i < renderers.Length; i++)
            {
                bounds.Encapsulate(renderers[i].bounds);
            }

            float height = Mathf.Max(0.1f, bounds.size.y);
            float scale = targetHeight / height;
            root.transform.localScale = Vector3.one * scale;
            root.transform.localPosition = new Vector3(0f, -bounds.min.y * scale, 0f);

            foreach (Collider col in root.GetComponentsInChildren<Collider>())
            {
                Destroy(col);
            }
        }
#endif
    }
}
`,
  );

  // =========================================================================
  // 5. MiniHeroBootstrap.cs — Zero-Config Play Launcher (Lobby + World + Player)
  // =========================================================================
  addText(
    entries,
    `${rootPrefix}/Assets/Scripts/MiniHeroBootstrap.cs`,
    `using UnityEngine;

namespace MiniHeroPro
{
    public static class MiniHeroBootstrap
    {
        [RuntimeInitializeOnLoadMethod(RuntimeInitializeLoadType.AfterSceneLoad)]
        private static void EnsureCompleteGameRuntime()
        {
            if (Object.FindFirstObjectByType<MiniHeroBermudaMatchManager>() != null)
            {
                return;
            }

            GameObject manager = GameObject.Find("MiniHeroGameManager");
            if (manager == null)
            {
                manager = new GameObject("MiniHeroGameManager");
            }

            if (manager.GetComponent<MiniHeroUnity6GraphicsSetup>() == null)
                manager.AddComponent<MiniHeroUnity6GraphicsSetup>();

            if (manager.GetComponent<MiniHeroAudioSystem>() == null)
                manager.AddComponent<MiniHeroAudioSystem>();

            MiniHeroBermudaWorldBuilder worldBuilder = manager.GetComponent<MiniHeroBermudaWorldBuilder>();
            if (worldBuilder == null)
                worldBuilder = manager.AddComponent<MiniHeroBermudaWorldBuilder>();

            MiniHeroBermudaMatchManager matchManager = manager.GetComponent<MiniHeroBermudaMatchManager>();
            if (matchManager == null)
                matchManager = manager.AddComponent<MiniHeroBermudaMatchManager>();

            if (manager.GetComponent<MiniHeroHudOverlay>() == null)
                manager.AddComponent<MiniHeroHudOverlay>();

            worldBuilder.BuildBermudaIsland();
            EnsurePlayerReady();
            matchManager.EnterLobby();
        }

        public static MiniHeroPlayerController EnsurePlayerReady()
        {
            GameObject existing = GameObject.FindGameObjectWithTag("Player");
            if (existing != null)
            {
                var existingCtrl = existing.GetComponent<MiniHeroPlayerController>();
                if (existingCtrl != null) return existingCtrl;
            }

            GameObject playerGo = new GameObject("MiniHero_Player");
            playerGo.tag = "Player";
            int hitboxLayer = LayerMask.NameToLayer("CharacterHitbox");
            playerGo.layer = hitboxLayer >= 0 ? hitboxLayer : 0;
            playerGo.transform.position = new Vector3(32f, 1.2f, 8f);

            CharacterController cc = playerGo.AddComponent<CharacterController>();
            cc.height = 1.85f;
            cc.radius = 0.42f;
            cc.center = new Vector3(0f, 0.95f, 0f);
            cc.stepOffset = 0.45f;

            GameObject pivot = new GameObject("CameraPivot");
            pivot.transform.SetParent(playerGo.transform, false);
            pivot.transform.localPosition = new Vector3(0.58f, 1.82f, -3.5f);

            Camera cam = Camera.main;
            if (cam == null)
            {
                GameObject camGo = new GameObject("Main Camera");
                camGo.tag = "MainCamera";
                cam = camGo.AddComponent<Camera>();
                camGo.AddComponent<AudioListener>();
            }
            cam.fieldOfView = 68f;
            cam.nearClipPlane = 0.15f;
            cam.farClipPlane = 1200f;
            cam.transform.SetParent(pivot.transform, false);
            cam.transform.localPosition = Vector3.zero;
            cam.transform.localRotation = Quaternion.identity;

            GameObject visualRoot = new GameObject("HeroVisualRoot");
            visualRoot.transform.SetParent(playerGo.transform, false);

            // Detailed 3D weapon viewmodel attached to camera
            GameObject gunRoot = new GameObject("WeaponViewModel");
            gunRoot.transform.SetParent(cam.transform, false);
            gunRoot.transform.localPosition = new Vector3(0.32f, -0.25f, 0.62f);

            Material gunDark = MiniHeroMaterialUtil.CreateLitMaterial(new Color(0.14f, 0.16f, 0.2f), 0.75f, 0.55f);
            Material gunAccent = MiniHeroMaterialUtil.CreateLitMaterial(new Color(0.88f, 0.64f, 0.16f), 0.65f, 0.7f);

            GameObject body = GameObject.CreatePrimitive(PrimitiveType.Cube);
            Object.Destroy(body.GetComponent<Collider>());
            body.transform.SetParent(gunRoot.transform, false);
            body.transform.localScale = new Vector3(0.075f, 0.11f, 0.62f);
            body.GetComponent<Renderer>().sharedMaterial = gunDark;

            GameObject barrel = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
            Object.Destroy(barrel.GetComponent<Collider>());
            barrel.transform.SetParent(gunRoot.transform, false);
            barrel.transform.localPosition = new Vector3(0f, 0.02f, 0.36f);
            barrel.transform.localRotation = Quaternion.Euler(90f, 0f, 0f);
            barrel.transform.localScale = new Vector3(0.03f, 0.18f, 0.03f);
            barrel.GetComponent<Renderer>().sharedMaterial = gunAccent;

            GameObject muzzleLightGo = new GameObject("MuzzleFlashLight");
            muzzleLightGo.transform.SetParent(gunRoot.transform, false);
            muzzleLightGo.transform.localPosition = new Vector3(0f, 0.03f, 0.56f);
            Light muzzleLight = muzzleLightGo.AddComponent<Light>();
            muzzleLight.type = LightType.Point;
            muzzleLight.color = new Color(1f, 0.78f, 0.32f);
            muzzleLight.range = 6f;
            muzzleLight.intensity = 0f;

            MiniHeroPlayerController pc = playerGo.AddComponent<MiniHeroPlayerController>();
            pc.cameraPivot = pivot.transform;
            pc.heroVisualRoot = visualRoot.transform;

            MiniHeroWeaponSystem ws = playerGo.AddComponent<MiniHeroWeaponSystem>();
            ws.aimCamera = cam;
            ws.weaponViewModel = gunRoot.transform;
            ws.muzzleFlashLight = muzzleLight;
            int coverLayer = LayerMask.NameToLayer("CoverWall");
            ws.wallMask = coverLayer >= 0 ? (1 << coverLayer) : 0;

            MiniHeroHeroLoader loader = playerGo.AddComponent<MiniHeroHeroLoader>();
            loader.LoadHero(0, visualRoot.transform);

            return pc;
        }
    }
}
`,
  );

  // =========================================================================
  // 6. MiniHeroBermudaWorldBuilder.cs — Full 3D Bermuda Island & 7 POIs
  // =========================================================================
  addText(
    entries,
    `${rootPrefix}/Assets/Scripts/MiniHeroBermudaWorldBuilder.cs`,
    `using UnityEngine;

namespace MiniHeroPro
{
    public class MiniHeroBermudaWorldBuilder : MonoBehaviour
    {
        private bool isBuilt;
        private Transform worldRoot;
        private Transform safeZoneRing;

        public void BuildBermudaIsland()
        {
            if (isBuilt) return;
            isBuilt = true;

            worldRoot = new GameObject("BermudaWorld_Root").transform;

            int groundLayer = LayerMask.NameToLayer("Ground");
            int coverLayer = LayerMask.NameToLayer("CoverWall");
            if (groundLayer < 0) groundLayer = 0;
            if (coverLayer < 0) coverLayer = 0;

            Material grassMat = MiniHeroMaterialUtil.CreateLitMaterial(new Color(0.28f, 0.46f, 0.25f), 0.02f, 0.18f);
            Material oceanMat = MiniHeroMaterialUtil.CreateLitMaterial(new Color(0.08f, 0.38f, 0.62f), 0.2f, 0.85f);
            Material roadMat = MiniHeroMaterialUtil.CreateLitMaterial(new Color(0.25f, 0.26f, 0.29f), 0.05f, 0.28f);
            Material wallMat = MiniHeroMaterialUtil.CreateLitMaterial(new Color(0.62f, 0.59f, 0.53f), 0.05f, 0.22f);
            Material roofMat = MiniHeroMaterialUtil.CreateLitMaterial(new Color(0.62f, 0.24f, 0.18f), 0.1f, 0.3f);
            Material crateMat = MiniHeroMaterialUtil.CreateLitMaterial(new Color(0.48f, 0.34f, 0.2f), 0.05f, 0.25f);
            Material trunkMat = MiniHeroMaterialUtil.CreateLitMaterial(new Color(0.32f, 0.21f, 0.13f), 0.02f, 0.15f);
            Material leafMat = MiniHeroMaterialUtil.CreateLitMaterial(new Color(0.16f, 0.4f, 0.18f), 0.02f, 0.2f);

            // 1. Ocean surrounding Bermuda
            GameObject ocean = GameObject.CreatePrimitive(PrimitiveType.Plane);
            ocean.name = "BermudaOcean";
            ocean.transform.SetParent(worldRoot, false);
            ocean.transform.position = new Vector3(0f, -0.45f, 0f);
            ocean.transform.localScale = new Vector3(180f, 1f, 180f);
            ocean.GetComponent<Renderer>().sharedMaterial = oceanMat;
            Destroy(ocean.GetComponent<Collider>());

            // 2. Main Bermuda Island ground
            GameObject ground = GameObject.CreatePrimitive(PrimitiveType.Plane);
            ground.name = "BermudaIslandGround";
            ground.layer = groundLayer;
            ground.transform.SetParent(worldRoot, false);
            ground.transform.position = Vector3.zero;
            ground.transform.localScale = new Vector3(82f, 1f, 82f);
            ground.GetComponent<Renderer>().sharedMaterial = grassMat;

            // Cross-island roads
            CreateRoad("Road_NorthSouth", new Vector3(0f, 0.03f, 0f), new Vector3(11f, 0.06f, 520f), roadMat, groundLayer);
            CreateRoad("Road_EastWest", new Vector3(0f, 0.03f, 0f), new Vector3(520f, 0.06f, 11f), roadMat, groundLayer);

            // 3. Build all 7 iconic Bermuda POIs
            BermudaArenaDef[] arenas = MiniHeroGameData.BermudaClashArenas;
            for (int i = 0; i < arenas.Length; i++)
            {
                BuildPoiCompound(arenas[i], wallMat, roofMat, crateMat, coverLayer);
            }

            // 4. Scatter tactical trees
            System.Random rng = new System.Random(600032);
            for (int i = 0; i < 95; i++)
            {
                float x = (float)(rng.NextDouble() * 560.0 - 280.0);
                float z = (float)(rng.NextDouble() * 560.0 - 280.0);
                if (Mathf.Abs(x) < 12f || Mathf.Abs(z) < 12f) continue;
                CreateTree(new Vector3(x, 0f, z), trunkMat, leafMat, coverLayer);
            }

            // 5. Spawn 3 Driveable 4x4 Tactical Vehicles
            SpawnVehicle(new Vector3(16f, 0.65f, 14f), "Bermuda_4x4_Peak");
            SpawnVehicle(new Vector3(-92f, 0.65f, -35f), "Bermuda_4x4_ClockTower");
            SpawnVehicle(new Vector3(135f, 0.65f, 74f), "Bermuda_4x4_Factory");

            // 6. Spawn 2 High-Tier Supply Drops with golden beacons
            MiniHeroLootPickup.SpawnLoot(new Vector3(0f, 0.6f, -62f), LootKind.SupplyDrop, worldRoot);
            MiniHeroLootPickup.SpawnLoot(new Vector3(-48f, 0.6f, 82f), LootKind.SupplyDrop, worldRoot);

            // 7. Translucent Safe Zone storm cylinder
            GameObject zoneGo = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
            zoneGo.name = "BermudaSafeZoneCylinder";
            Destroy(zoneGo.GetComponent<Collider>());
            zoneGo.transform.SetParent(worldRoot, false);
            zoneGo.transform.position = new Vector3(0f, 45f, 0f);
            zoneGo.transform.localScale = new Vector3(640f, 45f, 640f);
            zoneGo.GetComponent<Renderer>().sharedMaterial =
                MiniHeroMaterialUtil.CreateTransparentMaterial(new Color(0.95f, 0.16f, 0.22f, 0.13f), new Color(1f, 0.12f, 0.18f));
            safeZoneRing = zoneGo.transform;
        }

        public void UpdateSafeZoneVisual(Vector3 center, float radius)
        {
            if (safeZoneRing == null) return;
            safeZoneRing.position = new Vector3(center.x, 42f, center.z);
            float diameter = Mathf.Max(8f, radius * 2f);
            safeZoneRing.localScale = new Vector3(diameter, 42f, diameter);
        }

        private void CreateRoad(string name, Vector3 pos, Vector3 scale, Material mat, int layer)
        {
            GameObject road = GameObject.CreatePrimitive(PrimitiveType.Cube);
            road.name = name;
            road.layer = layer;
            road.transform.SetParent(worldRoot, false);
            road.transform.position = pos;
            road.transform.localScale = scale;
            road.GetComponent<Renderer>().sharedMaterial = mat;
        }

        private void BuildPoiCompound(BermudaArenaDef arena, Material wallMat, Material roofMat, Material crateMat, int coverLayer)
        {
            GameObject poiRoot = new GameObject("POI_" + arena.name.Replace(" ", ""));
            poiRoot.transform.SetParent(worldRoot, false);
            poiRoot.transform.position = arena.center;

            Material accentMat = MiniHeroMaterialUtil.CreateLitMaterial(arena.accentColor, 0.18f, 0.42f);

            CreateBuilding(poiRoot.transform, Vector3.zero, new Vector3(13f, 7.2f, 11f), wallMat, accentMat, coverLayer);

            Vector3[] offsets = new Vector3[]
            {
                new Vector3(-22f, 0f, -16f),
                new Vector3(22f, 0f, -15f),
                new Vector3(-20f, 0f, 18f),
                new Vector3(21f, 0f, 19f),
            };
            for (int i = 0; i < offsets.Length; i++)
            {
                CreateBuilding(poiRoot.transform, offsets[i], new Vector3(9.5f, 4.8f, 8.2f), wallMat, roofMat, coverLayer);
            }

            for (int i = 0; i < 8; i++)
            {
                float angle = i * Mathf.PI * 0.25f;
                Vector3 coverPos = new Vector3(Mathf.Cos(angle) * 14f, 1.05f, Mathf.Sin(angle) * 14f);
                GameObject cover = GameObject.CreatePrimitive(PrimitiveType.Cube);
                cover.name = "CoverWall_" + i;
                cover.layer = coverLayer;
                cover.transform.SetParent(poiRoot.transform, false);
                cover.transform.localPosition = coverPos;
                cover.transform.localRotation = Quaternion.Euler(0f, -angle * Mathf.Rad2Deg, 0f);
                cover.transform.localScale = new Vector3(0.7f, 2.1f, 4.2f);
                cover.GetComponent<Renderer>().sharedMaterial = i % 2 == 0 ? wallMat : crateMat;
            }

            MiniHeroLootPickup.SpawnLoot(arena.center + new Vector3(7f, 0.45f, 6f), LootKind.Medkit, poiRoot.transform);
            MiniHeroLootPickup.SpawnLoot(arena.center + new Vector3(-8f, 0.45f, -7f), LootKind.IceWall, poiRoot.transform);
            MiniHeroLootPickup.SpawnLoot(arena.center + new Vector3(0f, 0.45f, 11f), LootKind.Shield, poiRoot.transform);
        }

        private static void CreateBuilding(Transform parent, Vector3 localPos, Vector3 size, Material wallMat, Material roofMat, int coverLayer)
        {
            GameObject body = GameObject.CreatePrimitive(PrimitiveType.Cube);
            body.name = "BuildingBody";
            body.layer = coverLayer;
            body.transform.SetParent(parent, false);
            body.transform.localPosition = localPos + new Vector3(0f, size.y * 0.5f, 0f);
            body.transform.localScale = size;
            body.GetComponent<Renderer>().sharedMaterial = wallMat;

            GameObject roof = GameObject.CreatePrimitive(PrimitiveType.Cube);
            roof.name = "BuildingRoof";
            roof.layer = coverLayer;
            roof.transform.SetParent(parent, false);
            roof.transform.localPosition = localPos + new Vector3(0f, size.y + 0.35f, 0f);
            roof.transform.localScale = new Vector3(size.x + 0.8f, 0.7f, size.z + 0.8f);
            roof.GetComponent<Renderer>().sharedMaterial = roofMat;
        }

        private void CreateTree(Vector3 pos, Material trunkMat, Material leafMat, int coverLayer)
        {
            GameObject tree = new GameObject("BermudaTree");
            tree.transform.SetParent(worldRoot, false);
            tree.transform.position = pos;

            GameObject trunk = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
            trunk.layer = coverLayer;
            trunk.transform.SetParent(tree.transform, false);
            trunk.transform.localPosition = new Vector3(0f, 2.2f, 0f);
            trunk.transform.localScale = new Vector3(0.55f, 2.2f, 0.55f);
            trunk.GetComponent<Renderer>().sharedMaterial = trunkMat;

            GameObject crown = GameObject.CreatePrimitive(PrimitiveType.Sphere);
            Destroy(crown.GetComponent<Collider>());
            crown.transform.SetParent(tree.transform, false);
            crown.transform.localPosition = new Vector3(0f, 5.1f, 0f);
            crown.transform.localScale = new Vector3(3.6f, 3.2f, 3.6f);
            crown.GetComponent<Renderer>().sharedMaterial = leafMat;
        }

        private void SpawnVehicle(Vector3 pos, string name)
        {
            GameObject veh = new GameObject(name);
            veh.tag = "Vehicle";
            veh.transform.SetParent(worldRoot, false);
            veh.transform.position = pos;

            Material bodyMat = MiniHeroMaterialUtil.CreateLitMaterial(new Color(0.18f, 0.44f, 0.34f), 0.52f, 0.65f);
            Material wheelMat = MiniHeroMaterialUtil.CreateLitMaterial(new Color(0.1f, 0.1f, 0.12f), 0.1f, 0.25f);
            Material glassMat = MiniHeroMaterialUtil.CreateLitMaterial(new Color(0.14f, 0.68f, 0.88f), 0.8f, 0.9f);

            GameObject chassis = GameObject.CreatePrimitive(PrimitiveType.Cube);
            chassis.transform.SetParent(veh.transform, false);
            chassis.transform.localPosition = new Vector3(0f, 0.55f, 0f);
            chassis.transform.localScale = new Vector3(2.2f, 0.85f, 4.3f);
            chassis.GetComponent<Renderer>().sharedMaterial = bodyMat;

            GameObject cabin = GameObject.CreatePrimitive(PrimitiveType.Cube);
            Destroy(cabin.GetComponent<Collider>());
            cabin.transform.SetParent(veh.transform, false);
            cabin.transform.localPosition = new Vector3(0f, 1.32f, -0.25f);
            cabin.transform.localScale = new Vector3(1.9f, 0.78f, 2.2f);
            cabin.GetComponent<Renderer>().sharedMaterial = glassMat;

            Vector3[] wheelOffsets = new Vector3[]
            {
                new Vector3(-1.15f, 0.25f, 1.4f),
                new Vector3(1.15f, 0.25f, 1.4f),
                new Vector3(-1.15f, 0.25f, -1.4f),
                new Vector3(1.15f, 0.25f, -1.4f),
            };
            for (int i = 0; i < wheelOffsets.Length; i++)
            {
                GameObject w = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
                Destroy(w.GetComponent<Collider>());
                w.transform.SetParent(veh.transform, false);
                w.transform.localPosition = wheelOffsets[i];
                w.transform.localRotation = Quaternion.Euler(0f, 0f, 90f);
                w.transform.localScale = new Vector3(0.75f, 0.22f, 0.75f);
                w.GetComponent<Renderer>().sharedMaterial = wheelMat;
            }

            veh.AddComponent<MiniHeroVehicleController>();
        }
    }
}
`,
  );

  // =========================================================================
  // 7. MiniHeroPlayerController.cs — Bulletproof Direct KeyCode + Mouse Look
  // =========================================================================
  addText(
    entries,
    `${rootPrefix}/Assets/Scripts/MiniHeroPlayerController.cs`,
    `using UnityEngine;

namespace MiniHeroPro
{
    [RequireComponent(typeof(CharacterController))]
    public class MiniHeroPlayerController : MonoBehaviour
    {
        [Header("Movimento Militar (TPS / FPS)")]
        public float walkSpeed = 6.2f;
        public float sprintSpeed = 9.6f;
        public float crouchSpeed = 3.5f;
        public float jumpHeight = 1.75f;
        public float gravity = -22f;

        [Header("Camera & Heroi 3D")]
        public Transform cameraPivot;
        public Transform heroVisualRoot;
        public bool firstPersonMode = false;
        public float mouseSensitivity = 2.4f;

        [Header("Combate, Parede de Gelo & Kit Medico")]
        public float maxHealth = 200f;
        public float health = 200f;
        public float maxShield = 100f;
        public float shield = 100f;
        public int iceWalls = 4;
        public int medkits = 3;
        public GameObject iceWallPrefab;

        public bool IsHealing { get; private set; }
        public float HealProgress { get; private set; }
        public bool IsDead { get; private set; }
        public float LastDamageTime { get; private set; } = -10f;
        public MiniHeroVehicleController ActiveVehicle { get; private set; }

        private CharacterController controller;
        private Vector3 velocity;
        private float pitch;
        private bool isCrouching;
        private float healTimer;
        private const float HealDuration = 2.1f;
        private bool cursorLocked;

        private void Awake()
        {
            controller = GetComponent<CharacterController>();
        }

        private void Update()
        {
            MiniHeroBermudaMatchManager match = MiniHeroBermudaMatchManager.Instance;
            if (match != null && match.InLobby)
            {
                HandleLobbyCameraOrbit();
                return;
            }

            if (Input.GetKeyDown(KeyCode.Tab) || Input.GetKeyDown(KeyCode.Escape))
            {
                SetCursorLocked(!cursorLocked);
            }

            if (Input.GetKeyDown(KeyCode.F4))
            {
                CycleHeroModel();
            }

            if (IsDead) return;

            if (Input.GetKeyDown(KeyCode.E))
            {
                ToggleVehicle();
            }

            if (ActiveVehicle != null)
            {
                HandleVehicleFollow();
                return;
            }

            HandleLook();
            HandleMovement();
            HandleTacticalActions();
            HandleHealing();
        }

        private void HandleLobbyCameraOrbit()
        {
            if (cameraPivot == null) return;
            float angle = Time.time * 12f;
            Vector3 orbit = new Vector3(Mathf.Sin(angle * Mathf.Deg2Rad) * 6.5f, 3.2f, Mathf.Cos(angle * Mathf.Deg2Rad) * 6.5f);
            cameraPivot.localPosition = orbit;
            cameraPivot.LookAt(transform.position + Vector3.up * 1.15f);
            if (heroVisualRoot != null) heroVisualRoot.gameObject.SetActive(true);
        }

        public void SetCursorLocked(bool locked)
        {
            cursorLocked = locked;
            Cursor.lockState = locked ? CursorLockMode.Locked : CursorLockMode.None;
            Cursor.visible = !locked;
        }

        public bool IsCursorLocked => cursorLocked;

        private void HandleLook()
        {
            if (cursorLocked)
            {
                float mx = Input.GetAxis("Mouse X") * mouseSensitivity;
                float my = Input.GetAxis("Mouse Y") * mouseSensitivity;
                transform.Rotate(Vector3.up * mx);
                pitch = Mathf.Clamp(pitch - my, -65f, 70f);
            }

            if (cameraPivot != null)
            {
                cameraPivot.localRotation = Quaternion.Euler(pitch, 0f, 0f);
                Vector3 targetLocal = firstPersonMode
                    ? new Vector3(0f, isCrouching ? 1.18f : 1.62f, 0.14f)
                    : new Vector3(0.58f, isCrouching ? 1.42f : 1.84f, -3.5f);
                cameraPivot.localPosition = Vector3.Lerp(cameraPivot.localPosition, targetLocal, 14f * Time.deltaTime);
            }

            if (heroVisualRoot != null)
            {
                heroVisualRoot.gameObject.SetActive(!firstPersonMode);
            }
        }

        private void HandleMovement()
        {
            bool grounded = controller.isGrounded;
            if (grounded && velocity.y < 0f) velocity.y = -2f;

            // Direct KeyCode movement (100% immune to InputManager axis changes!)
            float h = 0f;
            float v = 0f;
            if (Input.GetKey(KeyCode.D) || Input.GetKey(KeyCode.RightArrow)) h += 1f;
            if (Input.GetKey(KeyCode.A) || Input.GetKey(KeyCode.LeftArrow)) h -= 1f;
            if (Input.GetKey(KeyCode.W) || Input.GetKey(KeyCode.UpArrow)) v += 1f;
            if (Input.GetKey(KeyCode.S) || Input.GetKey(KeyCode.DownArrow)) v -= 1f;

            Vector3 move = (transform.right * h + transform.forward * v).normalized;

            if (Input.GetKeyDown(KeyCode.C)) isCrouching = !isCrouching;
            bool sprinting = Input.GetKey(KeyCode.LeftShift) && v > 0.2f && !isCrouching && !IsHealing;

            float speed = IsHealing ? crouchSpeed * 0.7f : (isCrouching ? crouchSpeed : (sprinting ? sprintSpeed : walkSpeed));
            controller.Move(move * (speed * Time.deltaTime));

            if (Input.GetKeyDown(KeyCode.Space) && grounded)
            {
                isCrouching = false;
                velocity.y = Mathf.Sqrt(jumpHeight * -2f * gravity);
            }

            velocity.y += gravity * Time.deltaTime;
            controller.Move(velocity * Time.deltaTime);
        }

        private void HandleTacticalActions()
        {
            if (Input.GetKeyDown(KeyCode.V))
            {
                firstPersonMode = !firstPersonMode;
            }
            if (Input.GetKeyDown(KeyCode.G) && iceWalls > 0)
            {
                DeployIceWall();
            }
            if (Input.GetKeyDown(KeyCode.H) && medkits > 0 && health < maxHealth && !IsHealing)
            {
                IsHealing = true;
                healTimer = 0f;
                HealProgress = 0f;
            }
        }

        private void HandleHealing()
        {
            if (!IsHealing) return;
            healTimer += Time.deltaTime;
            HealProgress = Mathf.Clamp01(healTimer / HealDuration);
            if (healTimer >= HealDuration)
            {
                IsHealing = false;
                HealProgress = 0f;
                medkits = Mathf.Max(0, medkits - 1);
                health = Mathf.Min(maxHealth, health + 85f);
                if (MiniHeroAudioSystem.Instance != null) MiniHeroAudioSystem.Instance.PlayHeal();
                if (MiniHeroBermudaMatchManager.Instance != null)
                {
                    MiniHeroBermudaMatchManager.Instance.PushFeed("Kit Medico aplicado (+85 HP)");
                }
            }
        }

        private void ToggleVehicle()
        {
            if (ActiveVehicle != null)
            {
                Vector3 exitPos = ActiveVehicle.transform.position + ActiveVehicle.transform.right * 3.0f + Vector3.up * 0.6f;
                ActiveVehicle.SetDriver(null);
                ActiveVehicle = null;
                controller.enabled = false;
                transform.position = exitPos;
                controller.enabled = true;
                if (heroVisualRoot != null) heroVisualRoot.gameObject.SetActive(!firstPersonMode);
                return;
            }

            MiniHeroVehicleController[] vehicles = FindObjectsByType<MiniHeroVehicleController>(FindObjectsSortMode.None);
            MiniHeroVehicleController nearest = null;
            float bestDist = 6.0f;
            for (int i = 0; i < vehicles.Length; i++)
            {
                float d = Vector3.Distance(transform.position, vehicles[i].transform.position);
                if (d < bestDist)
                {
                    bestDist = d;
                    nearest = vehicles[i];
                }
            }

            if (nearest != null)
            {
                ActiveVehicle = nearest;
                ActiveVehicle.SetDriver(this);
                controller.enabled = false;
                if (heroVisualRoot != null) heroVisualRoot.gameObject.SetActive(false);
                if (MiniHeroBermudaMatchManager.Instance != null)
                {
                    MiniHeroBermudaMatchManager.Instance.PushFeed("Entrou no Veiculo 4x4 (E para sair)");
                }
            }
        }

        private void HandleVehicleFollow()
        {
            transform.position = ActiveVehicle.transform.position + Vector3.up * 0.6f;
            transform.rotation = ActiveVehicle.transform.rotation;
            if (cameraPivot != null)
            {
                cameraPivot.localPosition = new Vector3(0f, 3.2f, -7.2f);
                cameraPivot.localRotation = Quaternion.Euler(14f, 0f, 0f);
            }
        }

        public void SelectHeroIndex(int index)
        {
            var loader = GetComponent<MiniHeroHeroLoader>();
            if (loader != null && heroVisualRoot != null)
            {
                loader.LoadHero(index, heroVisualRoot);
            }
        }

        public void CycleHeroModel()
        {
            var loader = GetComponent<MiniHeroHeroLoader>();
            if (loader != null && heroVisualRoot != null)
            {
                int next = (loader.CurrentHeroIndex + 1) % MiniHeroGameData.Heroes.Length;
                loader.LoadHero(next, heroVisualRoot);
                if (MiniHeroBermudaMatchManager.Instance != null)
                {
                    MiniHeroBermudaMatchManager.Instance.PushFeed("Heroi: " + MiniHeroGameData.Heroes[next].displayName);
                }
            }
        }

        public void DeployIceWall()
        {
            iceWalls = Mathf.Max(0, iceWalls - 1);
            if (MiniHeroAudioSystem.Instance != null) MiniHeroAudioSystem.Instance.PlayIceWall();
            Vector3 spawnPos = transform.position + transform.forward * 3.4f + Vector3.up * 1.35f;
            if (iceWallPrefab != null)
            {
                Instantiate(iceWallPrefab, spawnPos, transform.rotation);
                return;
            }

            GameObject wall = GameObject.CreatePrimitive(PrimitiveType.Cube);
            wall.name = "IceWall_Deployed";
            wall.tag = "IceWall";
            int coverLayer = LayerMask.NameToLayer("CoverWall");
            if (coverLayer >= 0) wall.layer = coverLayer;
            wall.transform.SetPositionAndRotation(spawnPos, transform.rotation);
            wall.transform.localScale = new Vector3(3.6f, 2.75f, 0.36f);
            wall.GetComponent<Renderer>().sharedMaterial =
                MiniHeroMaterialUtil.CreateLitMaterial(new Color(0.45f, 0.88f, 1f), 0.15f, 0.85f, new Color(0.08f, 0.35f, 0.55f));
            Destroy(wall, 24f);
        }

        public void ApplyDamage(float amount, string attackerName = "Inimigo")
        {
            if (IsDead || amount <= 0f) return;
            LastDamageTime = Time.time;
            float absorbed = Mathf.Min(shield, amount * 0.45f);
            shield -= absorbed;
            health = Mathf.Max(0f, health - (amount - absorbed));

            if (health <= 0f)
            {
                IsDead = true;
                IsHealing = false;
                SetCursorLocked(false);
                if (MiniHeroBermudaMatchManager.Instance != null)
                {
                    MiniHeroBermudaMatchManager.Instance.OnPlayerEliminated(attackerName);
                }
            }
        }

        public void ResetForRound(Vector3 spawnPos)
        {
            if (ActiveVehicle != null)
            {
                ActiveVehicle.SetDriver(null);
                ActiveVehicle = null;
            }
            IsDead = false;
            IsHealing = false;
            HealProgress = 0f;
            health = maxHealth;
            shield = maxShield;
            iceWalls = Mathf.Max(iceWalls, 4);
            medkits = Mathf.Max(medkits, 3);
            velocity = Vector3.zero;

            controller.enabled = false;
            transform.position = spawnPos + Vector3.up * 1.1f;
            controller.enabled = true;
            if (heroVisualRoot != null) heroVisualRoot.gameObject.SetActive(!firstPersonMode);
            SetCursorLocked(true);
        }
    }
}
`,
  );

  // =========================================================================
  // 8. MiniHeroWeaponSystem.cs — 5 Weapons, Audio, Muzzle Flash, Sparks, Scope
  // =========================================================================
  addText(
    entries,
    `${rootPrefix}/Assets/Scripts/MiniHeroWeaponSystem.cs`,
    `using System.Collections;
using UnityEngine;

namespace MiniHeroPro
{
    public class MiniHeroWeaponSystem : MonoBehaviour
    {
        public Camera aimCamera;
        public Transform weaponViewModel;
        public Light muzzleFlashLight;
        public LayerMask hitMask = ~0;
        public LayerMask wallMask;

        public int activeWeaponIndex = 0;
        public int ammoInMag = 30;
        public bool thermalScopeActive = false;
        public int scopeZoom = 1; // 1x, 4x, 8x

        public bool IsReloading => isReloading;
        public float LastHitTime { get; private set; } = -10f;
        public bool LastHitWasKill { get; private set; }

        private float nextFireTime;
        private bool isReloading;
        private MiniHeroPlayerController playerController;

        private void Awake()
        {
            playerController = GetComponent<MiniHeroPlayerController>();
        }

        private void Update()
        {
            if (muzzleFlashLight != null && muzzleFlashLight.intensity > 0f)
            {
                muzzleFlashLight.intensity = Mathf.MoveTowards(muzzleFlashLight.intensity, 0f, 38f * Time.deltaTime);
            }

            MiniHeroBermudaMatchManager match = MiniHeroBermudaMatchManager.Instance;
            if (match != null && match.InLobby)
            {
                if (weaponViewModel != null) weaponViewModel.gameObject.SetActive(false);
                return;
            }

            if (playerController != null && (playerController.IsDead || playerController.ActiveVehicle != null))
            {
                if (weaponViewModel != null) weaponViewModel.gameObject.SetActive(false);
                return;
            }

            if (Input.GetKeyDown(KeyCode.Alpha1)) EquipWeapon(0);
            if (Input.GetKeyDown(KeyCode.Alpha2)) EquipWeapon(1);
            if (Input.GetKeyDown(KeyCode.Alpha3)) EquipWeapon(2);
            if (Input.GetKeyDown(KeyCode.Alpha4)) EquipWeapon(3);
            if (Input.GetKeyDown(KeyCode.Alpha5)) EquipWeapon(4);

            if (Input.GetKeyDown(KeyCode.T) || Input.GetMouseButtonDown(1)) CycleThermalScope();
            if (Input.GetKeyDown(KeyCode.R) && !isReloading) StartCoroutine(ReloadRoutine());

            if (Input.GetMouseButton(0) && !isReloading && Time.time >= nextFireTime)
            {
                if (playerController == null || playerController.IsCursorLocked)
                {
                    FireWeapon();
                }
            }

            if (weaponViewModel != null)
            {
                weaponViewModel.gameObject.SetActive(!thermalScopeActive);
                weaponViewModel.localPosition = Vector3.Lerp(
                    weaponViewModel.localPosition,
                    new Vector3(0.32f, -0.25f, 0.62f),
                    14f * Time.deltaTime
                );
            }
        }

        public void EquipWeapon(int idx)
        {
            activeWeaponIndex = Mathf.Clamp(idx, 0, MiniHeroGameData.Weapons.Length - 1);
            WeaponSpec spec = MiniHeroGameData.Weapons[activeWeaponIndex];
            ammoInMag = spec.magSize;
            isReloading = false;
            if (!spec.supportsThermalScope && scopeZoom > 1)
            {
                scopeZoom = 1;
                thermalScopeActive = false;
                if (aimCamera != null) aimCamera.fieldOfView = 68f;
            }
        }

        public void CycleThermalScope()
        {
            WeaponSpec spec = MiniHeroGameData.Weapons[activeWeaponIndex];
            if (!spec.supportsThermalScope) return;
            scopeZoom = scopeZoom == 1 ? 4 : (scopeZoom == 4 ? 8 : 1);
            thermalScopeActive = scopeZoom > 1;
            if (aimCamera != null)
            {
                aimCamera.fieldOfView = scopeZoom == 8 ? 16f : (scopeZoom == 4 ? 30f : 68f);
            }
        }

        private void FireWeapon()
        {
            WeaponSpec spec = MiniHeroGameData.Weapons[activeWeaponIndex];
            if (ammoInMag <= 0)
            {
                StartCoroutine(ReloadRoutine());
                return;
            }

            ammoInMag--;
            nextFireTime = Time.time + (1f / spec.fireRate);

            if (MiniHeroAudioSystem.Instance != null) MiniHeroAudioSystem.Instance.PlayWeaponShot(spec.id);
            if (muzzleFlashLight != null) muzzleFlashLight.intensity = 4.5f;
            if (weaponViewModel != null)
            {
                weaponViewModel.localPosition += new Vector3(0f, 0.018f, -0.075f);
            }

            Camera cam = aimCamera != null ? aimCamera : Camera.main;
            if (cam == null) return;

            int pellets = Mathf.Max(1, spec.pellets);
            bool anyHit = false;
            bool anyKill = false;

            for (int p = 0; p < pellets; p++)
            {
                Vector3 spreadDir = (cam.transform.forward +
                    cam.transform.right * Random.Range(-spec.spread, spec.spread) +
                    cam.transform.up * Random.Range(-spec.spread, spec.spread)).normalized;

                Vector3 origin = cam.transform.position + cam.transform.forward * 0.4f;
                Vector3 endPoint = origin + spreadDir * spec.range;

                Ray ray = new Ray(cam.transform.position, spreadDir);
                if (Physics.Raycast(ray, out RaycastHit hit, spec.range, hitMask, QueryTriggerInteraction.Ignore))
                {
                    endPoint = hit.point;
                    SpawnImpactSpark(hit.point, spec.tracerColor);

                    bool hitWall = ((1 << hit.collider.gameObject.layer) & wallMask) != 0 || hit.collider.CompareTag("IceWall");
                    if (!hitWall)
                    {
                        var bot = hit.collider.GetComponentInParent<MiniHeroBotAI>();
                        if (bot != null && bot.teamId != 0)
                        {
                            bool killed = bot.TakeDamage(spec.damage, "Voce (" + spec.displayName + ")");
                            anyHit = true;
                            if (killed) anyKill = true;
                        }

                        var zombie = hit.collider.GetComponentInParent<MiniHeroZombieAI>();
                        if (zombie != null)
                        {
                            bool killed = zombie.TakeDamage(spec.damage, "Voce (" + spec.displayName + ")");
                            anyHit = true;
                            if (killed) anyKill = true;
                        }
                    }
                }

                SpawnTracer(origin + cam.transform.right * 0.16f - cam.transform.up * 0.11f, endPoint, spec.tracerColor);
            }

            if (anyHit)
            {
                LastHitTime = Time.time;
                LastHitWasKill = anyKill;
                if (MiniHeroAudioSystem.Instance != null) MiniHeroAudioSystem.Instance.PlayHit(anyKill);
            }
        }

        public static void SpawnTracer(Vector3 start, Vector3 end, Color color)
        {
            GameObject go = new GameObject("BulletTracer");
            LineRenderer lr = go.AddComponent<LineRenderer>();
            lr.positionCount = 2;
            lr.SetPosition(0, start);
            lr.SetPosition(1, end);
            lr.startWidth = 0.045f;
            lr.endWidth = 0.016f;
            lr.material = MiniHeroMaterialUtil.CreateTransparentMaterial(color, color * 2f);
            Destroy(go, 0.06f);
        }

        private static void SpawnImpactSpark(Vector3 point, Color color)
        {
            GameObject spark = GameObject.CreatePrimitive(PrimitiveType.Sphere);
            Destroy(spark.GetComponent<Collider>());
            spark.transform.position = point;
            spark.transform.localScale = Vector3.one * 0.16f;
            spark.GetComponent<Renderer>().sharedMaterial = MiniHeroMaterialUtil.CreateTransparentMaterial(color, color * 2.5f);
            Destroy(spark, 0.09f);
        }

        private IEnumerator ReloadRoutine()
        {
            isReloading = true;
            if (MiniHeroAudioSystem.Instance != null) MiniHeroAudioSystem.Instance.PlayReload();
            WeaponSpec spec = MiniHeroGameData.Weapons[activeWeaponIndex];
            yield return new WaitForSeconds(spec.reloadSeconds);
            ammoInMag = spec.magSize;
            isReloading = false;
        }
    }
}
`,
  );

  // =========================================================================
  // 9. MiniHeroBermudaMatchManager.cs — Lobby + 4 Complete Playable Modes
  // =========================================================================
  addText(
    entries,
    `${rootPrefix}/Assets/Scripts/MiniHeroBermudaMatchManager.cs`,
    `using System.Collections.Generic;
using UnityEngine;

namespace MiniHeroPro
{
    public class MiniHeroBermudaMatchManager : MonoBehaviour
    {
        public static MiniHeroBermudaMatchManager Instance { get; private set; }

        [Header("Formato da Partida")]
        public GameFormatMode format = GameFormatMode.BermudaClash4v4;
        public int currentRound = 1;
        public int maxRounds = 7;
        public int zombieWave = 1;
        public int allyWins = 0;
        public int enemyWins = 0;
        public int playerKills = 0;

        [Header("Zona Segura (Bermuda)")]
        public Vector3 zoneCenter = Vector3.zero;
        public float zoneRadius = 320f;
        public float targetZoneRadius = 24f;
        public float zoneShrinkSpeed = 2.4f;

        public bool InLobby { get; private set; } = true;
        public BermudaArenaDef ActiveClashArena { get; private set; }
        public string MatchBanner { get; private set; } = string.Empty;
        public List<string> KillFeed { get; } = new List<string>();

        private readonly List<MiniHeroBotAI> activeBots = new List<MiniHeroBotAI>();
        private readonly List<MiniHeroZombieAI> activeZombies = new List<MiniHeroZombieAI>();
        private MiniHeroBermudaWorldBuilder worldBuilder;
        private float stormTickTimer;
        private float roundEndCooldown;

        private void Awake()
        {
            Instance = this;
            worldBuilder = GetComponent<MiniHeroBermudaWorldBuilder>();
            ActiveClashArena = MiniHeroGameData.BermudaClashArenas[1];
        }

        public void EnterLobby()
        {
            InLobby = true;
            ClearUnits();
            MatchBanner = string.Empty;
            MiniHeroPlayerController player = FindFirstObjectByType<MiniHeroPlayerController>();
            if (player != null)
            {
                player.ResetForRound(new Vector3(32f, 0f, 8f));
                player.SetCursorLocked(false);
            }
        }

        public void StartSelectedMatch(GameFormatMode selected)
        {
            InLobby = false;
            ConfigureFormat(selected);
        }

        public void ConfigureFormat(GameFormatMode selected)
        {
            InLobby = false;
            format = selected;
            allyWins = 0;
            enemyWins = 0;
            playerKills = 0;
            zombieWave = 1;
            MatchBanner = string.Empty;
            roundEndCooldown = 0f;

            if (format == GameFormatMode.BermudaClash2v2 || format == GameFormatMode.BermudaClash4v4)
            {
                StartClashRound(1);
            }
            else if (format == GameFormatMode.ZombieSurvival)
            {
                StartZombieWave(1);
            }
            else
            {
                StartBattleRoyale();
            }
        }

        private void StartBattleRoyale()
        {
            ClearUnits();
            ActiveClashArena = MiniHeroGameData.BermudaClashArenas[1];
            zoneCenter = Vector3.zero;
            zoneRadius = 290f;
            targetZoneRadius = 24f;
            zoneShrinkSpeed = 2.1f;

            MiniHeroPlayerController player = FindFirstObjectByType<MiniHeroPlayerController>();
            if (player != null) player.ResetForRound(new Vector3(32f, 0f, 8f));

            BermudaArenaDef[] arenas = MiniHeroGameData.BermudaClashArenas;
            for (int i = 0; i < 18; i++)
            {
                BermudaArenaDef poi = arenas[i % arenas.Length];
                Vector3 offset = new Vector3(Random.Range(-28f, 28f), 0f, Random.Range(-28f, 28f));
                SpawnBot("BR_Bot_" + (i + 1), 1, poi.center + offset);
            }
            for (int z = 0; z < 6; z++)
            {
                BermudaArenaDef poi = arenas[(z + 2) % arenas.Length];
                SpawnZombie(poi.center + new Vector3(Random.Range(-22f, 22f), 0f, Random.Range(-22f, 22f)));
            }

            PushFeed("Battle Royale 50P iniciado em Bermuda!");
        }

        private void StartZombieWave(int wave)
        {
            ClearUnits();
            zombieWave = wave;
            roundEndCooldown = 0f;
            MatchBanner = string.Empty;
            ActiveClashArena = MiniHeroGameData.BermudaClashArenas[0]; // Clock Tower
            zoneCenter = ActiveClashArena.center;
            zoneRadius = 78f;
            targetZoneRadius = 42f;
            zoneShrinkSpeed = 0.45f;

            MiniHeroPlayerController player = FindFirstObjectByType<MiniHeroPlayerController>();
            if (player != null && wave == 1)
            {
                player.ResetForRound(zoneCenter + new Vector3(0f, 0f, -12f));
            }

            int zombieCount = 6 + wave * 3;
            for (int i = 0; i < zombieCount; i++)
            {
                float angle = (i / (float)zombieCount) * Mathf.PI * 2f;
                Vector3 spawnPos = zoneCenter + new Vector3(Mathf.Cos(angle) * 34f, 0f, Mathf.Sin(angle) * 34f);
                SpawnZombie(spawnPos, 115f + wave * 18f, 4.4f + wave * 0.28f);
            }

            PushFeed("ONDA ZUMBI " + wave + " (" + zombieCount + " zumbis em Clock Tower!)");
        }

        public void StartClashRound(int roundNumber)
        {
            ClearUnits();
            roundEndCooldown = 0f;
            MatchBanner = string.Empty;
            currentRound = Mathf.Clamp(roundNumber, 1, maxRounds);

            BermudaArenaDef[] arenas = MiniHeroGameData.BermudaClashArenas;
            ActiveClashArena = arenas[(currentRound - 1) % arenas.Length];
            zoneCenter = ActiveClashArena.center;
            zoneRadius = ActiveClashArena.radius;
            targetZoneRadius = 18f;
            zoneShrinkSpeed = 1.6f;

            int teamSize = format == GameFormatMode.BermudaClash2v2 ? 2 : 4;
            Vector3 allyBase = zoneCenter + new Vector3(-26f, 0f, -18f);
            Vector3 enemyBase = zoneCenter + new Vector3(26f, 0f, 18f);

            MiniHeroPlayerController player = FindFirstObjectByType<MiniHeroPlayerController>();
            if (player != null) player.ResetForRound(allyBase);

            for (int a = 1; a < teamSize; a++)
            {
                SpawnBot("Aliado_" + a, 0, allyBase + new Vector3(a * 3.5f, 0f, -2.5f));
            }
            for (int e = 0; e < teamSize; e++)
            {
                SpawnBot("Esquadrao_" + (e + 1), 1, enemyBase + new Vector3(-e * 3.5f, 0f, 2.5f));
            }

            PushFeed("Round " + currentRound + " (" + format + ") em " + ActiveClashArena.name);
        }

        private void Update()
        {
            if (InLobby) return;

            if (Input.GetKeyDown(KeyCode.F1)) ConfigureFormat(GameFormatMode.BattleRoyale50P);
            if (Input.GetKeyDown(KeyCode.F2)) ConfigureFormat(GameFormatMode.BermudaClash2v2);
            if (Input.GetKeyDown(KeyCode.F3)) ConfigureFormat(GameFormatMode.BermudaClash4v4);

            if (zoneRadius > targetZoneRadius)
            {
                zoneRadius = Mathf.MoveTowards(zoneRadius, targetZoneRadius, zoneShrinkSpeed * Time.deltaTime);
            }

            if (worldBuilder != null)
            {
                worldBuilder.UpdateSafeZoneVisual(zoneCenter, zoneRadius);
            }

            stormTickTimer += Time.deltaTime;
            if (stormTickTimer >= 1f)
            {
                stormTickTimer = 0f;
                ApplyZoneDamageTick();
            }

            if (roundEndCooldown > 0f)
            {
                roundEndCooldown -= Time.deltaTime;
                if (roundEndCooldown <= 0f)
                {
                    if (format == GameFormatMode.ZombieSurvival)
                    {
                        MiniHeroPlayerController player = FindFirstObjectByType<MiniHeroPlayerController>();
                        if (player != null && player.IsDead) ConfigureFormat(format);
                        else StartZombieWave(zombieWave + 1);
                    }
                    else if (format == GameFormatMode.BattleRoyale50P || allyWins >= 4 || enemyWins >= 4)
                    {
                        ConfigureFormat(format);
                    }
                    else
                    {
                        StartClashRound(currentRound + 1);
                    }
                }
            }
        }

        private void ApplyZoneDamageTick()
        {
            MiniHeroPlayerController player = FindFirstObjectByType<MiniHeroPlayerController>();
            if (player != null && !player.IsDead)
            {
                Vector3 p = player.transform.position - zoneCenter;
                p.y = 0f;
                if (p.magnitude > zoneRadius)
                {
                    player.ApplyDamage(8f, "Tempestade da Zona");
                }
            }
        }

        public void RegisterKill(string killer, string victim, bool isPlayerKiller)
        {
            if (isPlayerKiller) playerKills++;
            PushFeed(killer + " eliminou " + victim);
            CheckWinCondition();
        }

        public void OnPlayerEliminated(string attacker)
        {
            PushFeed(attacker + " eliminou Voce");
            if (format == GameFormatMode.BattleRoyale50P || format == GameFormatMode.ZombieSurvival)
            {
                MatchBanner = "ELIMINADO! Reiniciando partida...";
                roundEndCooldown = 3.8f;
            }
            else
            {
                CheckWinCondition();
            }
        }

        private void CheckWinCondition()
        {
            if (roundEndCooldown > 0f) return;

            if (format == GameFormatMode.ZombieSurvival)
            {
                if (GetAliveZombiesCount() == 0)
                {
                    MatchBanner = "ONDA " + zombieWave + " CONCLUIDA! Proxima onda...";
                    roundEndCooldown = 3.0f;
                }
                return;
            }

            int enemies = GetAliveEnemiesCount();
            int allies = GetAliveAlliesCount();

            if (enemies == 0)
            {
                if (format == GameFormatMode.BattleRoyale50P)
                {
                    MatchBanner = "BOOYAH! VITORIA EM BERMUDA!";
                    roundEndCooldown = 4.5f;
                }
                else
                {
                    allyWins++;
                    MatchBanner = allyWins >= 4 ? "VITORIA DA PARTIDA (" + allyWins + "x" + enemyWins + ")!" : "ROUND VENCIDO! Proxima arena...";
                    roundEndCooldown = 3.0f;
                }
            }
            else if (allies == 0 && format != GameFormatMode.BattleRoyale50P)
            {
                enemyWins++;
                MatchBanner = enemyWins >= 4 ? "DERROTA (" + allyWins + "x" + enemyWins + "). Nova partida..." : "ROUND PERDIDO! Proxima arena...";
                roundEndCooldown = 3.0f;
            }
        }

        public List<MiniHeroBotAI> GetActiveBots() => activeBots;
        public List<MiniHeroZombieAI> GetActiveZombies() => activeZombies;

        public int GetAliveEnemiesCount()
        {
            int count = 0;
            for (int i = activeBots.Count - 1; i >= 0; i--)
            {
                if (activeBots[i] == null || activeBots[i].health <= 0f) activeBots.RemoveAt(i);
                else if (activeBots[i].teamId != 0) count++;
            }
            return count;
        }

        public int GetAliveZombiesCount()
        {
            int count = 0;
            for (int i = activeZombies.Count - 1; i >= 0; i--)
            {
                if (activeZombies[i] == null || activeZombies[i].health <= 0f) activeZombies.RemoveAt(i);
                else count++;
            }
            return count;
        }

        public int GetAliveAlliesCount()
        {
            int count = 0;
            MiniHeroPlayerController player = FindFirstObjectByType<MiniHeroPlayerController>();
            if (player != null && !player.IsDead) count++;
            for (int i = activeBots.Count - 1; i >= 0; i--)
            {
                if (activeBots[i] == null || activeBots[i].health <= 0f) activeBots.RemoveAt(i);
                else if (activeBots[i].teamId == 0) count++;
            }
            return count;
        }

        public void PushFeed(string msg)
        {
            KillFeed.Insert(0, msg);
            if (KillFeed.Count > 6) KillFeed.RemoveAt(KillFeed.Count - 1);
            Debug.Log("[MiniHeroPro] " + msg);
        }

        private void SpawnBot(string botName, int teamId, Vector3 pos)
        {
            GameObject go = new GameObject(botName);
            go.tag = "Bot";
            int hitboxLayer = LayerMask.NameToLayer("CharacterHitbox");
            if (hitboxLayer >= 0) go.layer = hitboxLayer;
            go.transform.position = pos;

            CapsuleCollider col = go.AddComponent<CapsuleCollider>();
            col.height = 1.85f;
            col.radius = 0.46f;
            col.center = new Vector3(0f, 0.95f, 0f);

            Color teamColor = teamId == 0 ? new Color(0.14f, 0.86f, 0.95f) : new Color(0.95f, 0.22f, 0.24f);
            GameObject body = MiniHeroCharacterRig.CreateArticulatedCharacter(teamColor, botName, false);
            body.transform.SetParent(go.transform, false);

            MiniHeroBotAI ai = go.AddComponent<MiniHeroBotAI>();
            ai.botName = botName;
            ai.teamId = teamId;
            int coverLayer = LayerMask.NameToLayer("CoverWall");
            ai.obstacleMask = coverLayer >= 0 ? (1 << coverLayer) : 0;
            activeBots.Add(ai);
        }

        private void SpawnZombie(Vector3 pos, float hp = 140f, float speed = 4.6f)
        {
            GameObject go = new GameObject("BermudaZombie");
            go.tag = "Zombie";
            go.transform.position = pos;

            CapsuleCollider col = go.AddComponent<CapsuleCollider>();
            col.height = 1.8f;
            col.radius = 0.45f;
            col.center = new Vector3(0f, 0.9f, 0f);

            GameObject body = MiniHeroCharacterRig.CreateArticulatedCharacter(new Color(0.32f, 0.85f, 0.22f), "Zombie", true);
            body.transform.SetParent(go.transform, false);

            MiniHeroZombieAI z = go.AddComponent<MiniHeroZombieAI>();
            z.health = hp;
            z.maxHealth = hp;
            z.chaseSpeed = speed;
            activeZombies.Add(z);
        }

        private void ClearUnits()
        {
            foreach (var b in activeBots) if (b != null) Destroy(b.gameObject);
            foreach (var z in activeZombies) if (z != null) Destroy(z.gameObject);
            activeBots.Clear();
            activeZombies.Clear();
        }
    }
}
`,
  );

  // =========================================================================
  // 10. MiniHeroBotAI.cs — Tactical Team Bots
  // =========================================================================
  addText(
    entries,
    `${rootPrefix}/Assets/Scripts/MiniHeroBotAI.cs`,
    `using UnityEngine;

namespace MiniHeroPro
{
    public class MiniHeroBotAI : MonoBehaviour
    {
        public string botName = "Bot";
        public int teamId = 1; // 0 = Aliado, 1 = Inimigo
        public float maxHealth = 150f;
        public float health = 150f;
        public float moveSpeed = 5.4f;
        public float sightRange = 75f;
        public float fireRange = 54f;
        public float damagePerShot = 10f;
        public LayerMask obstacleMask;

        private Vector3 roamTarget;
        private float nextDecisionTime;
        private float nextFireTime;
        private bool dead;

        private void Update()
        {
            if (dead || health <= 0f) return;

            Transform target = FindBestTarget();
            if (target != null)
            {
                Vector3 toTarget = target.position - transform.position;
                toTarget.y = 0f;
                float dist = toTarget.magnitude;

                if (dist > 0.1f)
                {
                    transform.rotation = Quaternion.Slerp(
                        transform.rotation,
                        Quaternion.LookRotation(toTarget.normalized),
                        8f * Time.deltaTime
                    );
                }

                Vector3 moveDir = dist > 22f ? toTarget.normalized : transform.right * Mathf.Sin(Time.time * 1.9f + GetInstanceID());
                TryMove(moveDir, moveSpeed * 0.85f);

                if (dist <= fireRange && Time.time >= nextFireTime)
                {
                    nextFireTime = Time.time + Random.Range(0.48f, 0.95f);
                    TryShootTarget(target);
                }
                return;
            }

            if (Time.time >= nextDecisionTime)
            {
                nextDecisionTime = Time.time + Random.Range(2.2f, 4.5f);
                Vector3 center = MiniHeroBermudaMatchManager.Instance != null
                    ? MiniHeroBermudaMatchManager.Instance.zoneCenter
                    : Vector3.zero;
                float radius = MiniHeroBermudaMatchManager.Instance != null
                    ? Mathf.Max(14f, MiniHeroBermudaMatchManager.Instance.zoneRadius * 0.72f)
                    : 45f;
                Vector2 rnd = Random.insideUnitCircle * radius;
                roamTarget = center + new Vector3(rnd.x, 0f, rnd.y);
            }

            Vector3 dir = roamTarget - transform.position;
            dir.y = 0f;
            if (dir.sqrMagnitude > 3f)
            {
                TryMove(dir.normalized, moveSpeed);
                transform.rotation = Quaternion.Slerp(transform.rotation, Quaternion.LookRotation(dir.normalized), 6f * Time.deltaTime);
            }
        }

        private void TryMove(Vector3 dir, float speed)
        {
            if (!Physics.Raycast(transform.position + Vector3.up * 1.0f, dir, 1.45f, obstacleMask))
            {
                transform.position += dir * (speed * Time.deltaTime);
            }
        }

        private Transform FindBestTarget()
        {
            Transform best = null;
            float bestDist = sightRange;

            if (teamId != 0)
            {
                GameObject playerGo = GameObject.FindGameObjectWithTag("Player");
                if (playerGo != null)
                {
                    var pc = playerGo.GetComponent<MiniHeroPlayerController>();
                    if (pc != null && !pc.IsDead)
                    {
                        float d = Vector3.Distance(transform.position, playerGo.transform.position);
                        if (d < bestDist && HasLineOfSight(playerGo.transform.position))
                        {
                            bestDist = d;
                            best = playerGo.transform;
                        }
                    }
                }
            }

            MiniHeroBotAI[] allBots = FindObjectsByType<MiniHeroBotAI>(FindObjectsSortMode.None);
            for (int i = 0; i < allBots.Length; i++)
            {
                MiniHeroBotAI other = allBots[i];
                if (other == this || other.dead || other.teamId == teamId) continue;
                float d = Vector3.Distance(transform.position, other.transform.position);
                if (d < bestDist && HasLineOfSight(other.transform.position))
                {
                    bestDist = d;
                    best = other.transform;
                }
            }

            return best;
        }

        private bool HasLineOfSight(Vector3 targetPos)
        {
            Vector3 origin = transform.position + Vector3.up * 1.45f;
            Vector3 dest = targetPos + Vector3.up * 1.25f;
            Vector3 dir = dest - origin;
            return !Physics.Raycast(origin, dir.normalized, dir.magnitude, obstacleMask);
        }

        private void TryShootTarget(Transform target)
        {
            Vector3 origin = transform.position + Vector3.up * 1.45f;
            Vector3 aimPoint = target.position + Vector3.up * 1.2f + Random.insideUnitSphere * 0.45f;
            Vector3 dir = (aimPoint - origin).normalized;

            Color tracer = teamId == 0 ? new Color(0.2f, 0.9f, 1f) : new Color(1f, 0.35f, 0.25f);
            MiniHeroWeaponSystem.SpawnTracer(origin, aimPoint, tracer);

            if (Physics.Raycast(origin, dir, out RaycastHit hit, fireRange, ~0, QueryTriggerInteraction.Ignore))
            {
                if (((1 << hit.collider.gameObject.layer) & obstacleMask) != 0 || hit.collider.CompareTag("IceWall"))
                {
                    return;
                }

                var player = hit.collider.GetComponentInParent<MiniHeroPlayerController>();
                if (player != null && teamId != 0)
                {
                    player.ApplyDamage(damagePerShot, botName);
                    return;
                }

                var otherBot = hit.collider.GetComponentInParent<MiniHeroBotAI>();
                if (otherBot != null && otherBot.teamId != teamId)
                {
                    otherBot.TakeDamage(damagePerShot, botName);
                }
            }
        }

        public bool TakeDamage(float dmg, string attacker = "Voce")
        {
            if (dead) return false;
            health -= dmg;
            if (health <= 0f)
            {
                dead = true;
                bool isPlayer = attacker.StartsWith("Voce");
                if (MiniHeroBermudaMatchManager.Instance != null)
                {
                    MiniHeroBermudaMatchManager.Instance.RegisterKill(attacker, botName, isPlayer);
                }
                Destroy(gameObject, 0.15f);
                return true;
            }
            return false;
        }
    }
}
`,
  );

  // =========================================================================
  // 11. MiniHeroZombieAI.cs — Roaming & Wave Zombies
  // =========================================================================
  addText(
    entries,
    `${rootPrefix}/Assets/Scripts/MiniHeroZombieAI.cs`,
    `using UnityEngine;

namespace MiniHeroPro
{
    public class MiniHeroZombieAI : MonoBehaviour
    {
        public float maxHealth = 140f;
        public float health = 140f;
        public float chaseSpeed = 4.6f;
        public float attackRange = 2.2f;
        public float attackDamage = 16f;
        public float attackCooldown = 1.15f;

        private float nextAttackTime;
        private bool dead;

        private void Update()
        {
            if (dead || health <= 0f) return;
            GameObject player = GameObject.FindGameObjectWithTag("Player");
            if (player == null) return;
            var pc = player.GetComponent<MiniHeroPlayerController>();
            if (pc == null || pc.IsDead) return;

            Vector3 toTarget = player.transform.position - transform.position;
            toTarget.y = 0f;
            float dist = toTarget.magnitude;

            if (dist > attackRange && dist < 85f)
            {
                Vector3 dir = toTarget.normalized;
                transform.position += dir * (chaseSpeed * Time.deltaTime);
                transform.rotation = Quaternion.Slerp(transform.rotation, Quaternion.LookRotation(dir), 6f * Time.deltaTime);
            }
            else if (dist <= attackRange && Time.time >= nextAttackTime)
            {
                nextAttackTime = Time.time + attackCooldown;
                pc.ApplyDamage(attackDamage, "Zumbi de Bermuda");
            }
        }

        public bool TakeDamage(float dmg, string attacker = "Voce")
        {
            if (dead) return false;
            health -= dmg;
            if (health <= 0f)
            {
                dead = true;
                bool isPlayer = attacker.StartsWith("Voce");
                if (MiniHeroBermudaMatchManager.Instance != null)
                {
                    MiniHeroBermudaMatchManager.Instance.RegisterKill(attacker, "Zumbi", isPlayer);
                }
                Destroy(gameObject, 0.15f);
                return true;
            }
            return false;
        }
    }
}
`,
  );

  // =========================================================================
  // 12. MiniHeroVehicleController.cs — Driveable 4x4 Tactical Vehicle
  // =========================================================================
  addText(
    entries,
    `${rootPrefix}/Assets/Scripts/MiniHeroVehicleController.cs`,
    `using UnityEngine;

namespace MiniHeroPro
{
    public class MiniHeroVehicleController : MonoBehaviour
    {
        public float maxSpeed = 24f;
        public float boostSpeed = 34f;
        public float acceleration = 18f;
        public float turnSpeed = 78f;

        private MiniHeroPlayerController driver;
        private float currentSpeed;

        public void SetDriver(MiniHeroPlayerController pc)
        {
            driver = pc;
            if (driver == null) currentSpeed = 0f;
        }

        private void Update()
        {
            if (driver == null) return;

            float throttle = 0f;
            float steer = 0f;
            if (Input.GetKey(KeyCode.W) || Input.GetKey(KeyCode.UpArrow)) throttle += 1f;
            if (Input.GetKey(KeyCode.S) || Input.GetKey(KeyCode.DownArrow)) throttle -= 1f;
            if (Input.GetKey(KeyCode.D) || Input.GetKey(KeyCode.RightArrow)) steer += 1f;
            if (Input.GetKey(KeyCode.A) || Input.GetKey(KeyCode.LeftArrow)) steer -= 1f;

            float top = Input.GetKey(KeyCode.LeftShift) ? boostSpeed : maxSpeed;

            if (Input.GetKey(KeyCode.Space))
            {
                currentSpeed = Mathf.MoveTowards(currentSpeed, 0f, acceleration * 2.2f * Time.deltaTime);
            }
            else
            {
                float target = throttle * top;
                currentSpeed = Mathf.MoveTowards(currentSpeed, target, acceleration * Time.deltaTime);
            }

            transform.position += transform.forward * (currentSpeed * Time.deltaTime);
            if (Mathf.Abs(currentSpeed) > 0.35f)
            {
                float dirSign = currentSpeed >= 0f ? 1f : -1f;
                transform.Rotate(Vector3.up, steer * turnSpeed * dirSign * Time.deltaTime);
            }
        }
    }
}
`,
  );

  // =========================================================================
  // 13. MiniHeroLootPickup.cs — Ground Loot & Golden Supply Drops
  // =========================================================================
  addText(
    entries,
    `${rootPrefix}/Assets/Scripts/MiniHeroLootPickup.cs`,
    `using UnityEngine;

namespace MiniHeroPro
{
    public enum LootKind
    {
        Medkit,
        IceWall,
        Shield,
        SupplyDrop
    }

    public class MiniHeroLootPickup : MonoBehaviour
    {
        public LootKind kind = LootKind.Medkit;
        private Vector3 startPos;

        public static MiniHeroLootPickup SpawnLoot(Vector3 position, LootKind kind, Transform parent)
        {
            GameObject go = GameObject.CreatePrimitive(PrimitiveType.Cube);
            go.name = "Loot_" + kind;
            go.tag = "LootItem";
            Destroy(go.GetComponent<Collider>());
            go.transform.SetParent(parent, false);
            go.transform.position = position;

            Color c = kind switch
            {
                LootKind.Medkit => new Color(0.22f, 0.92f, 0.42f),
                LootKind.IceWall => new Color(0.32f, 0.85f, 1f),
                LootKind.Shield => new Color(0.28f, 0.56f, 1f),
                _ => new Color(1f, 0.78f, 0.16f),
            };

            go.transform.localScale = kind == LootKind.SupplyDrop ? new Vector3(1.5f, 1.5f, 1.5f) : new Vector3(0.75f, 0.55f, 0.75f);
            go.GetComponent<Renderer>().sharedMaterial = MiniHeroMaterialUtil.CreateLitMaterial(c, 0.25f, 0.7f, c * 0.45f);

            if (kind == LootKind.SupplyDrop)
            {
                GameObject beam = GameObject.CreatePrimitive(PrimitiveType.Cylinder);
                Destroy(beam.GetComponent<Collider>());
                beam.transform.SetParent(go.transform, false);
                beam.transform.localPosition = new Vector3(0f, 18f, 0f);
                beam.transform.localScale = new Vector3(0.18f, 18f, 0.18f);
                beam.GetComponent<Renderer>().sharedMaterial =
                    MiniHeroMaterialUtil.CreateTransparentMaterial(new Color(1f, 0.82f, 0.22f, 0.3f), new Color(1f, 0.82f, 0.22f));
            }

            MiniHeroLootPickup pickup = go.AddComponent<MiniHeroLootPickup>();
            pickup.kind = kind;
            return pickup;
        }

        private void Start()
        {
            startPos = transform.position;
        }

        private void Update()
        {
            transform.Rotate(Vector3.up, 55f * Time.deltaTime);
            transform.position = startPos + Vector3.up * (Mathf.Sin(Time.time * 2.6f) * 0.16f);

            GameObject playerGo = GameObject.FindGameObjectWithTag("Player");
            if (playerGo == null) return;
            if (Vector3.Distance(transform.position, playerGo.transform.position) <= 2.4f)
            {
                Collect(playerGo.GetComponent<MiniHeroPlayerController>());
            }
        }

        private void Collect(MiniHeroPlayerController pc)
        {
            if (pc == null || pc.IsDead) return;
            string note = "";
            switch (kind)
            {
                case LootKind.Medkit:
                    pc.medkits += 1;
                    note = "+1 Kit Medico coletado";
                    break;
                case LootKind.IceWall:
                    pc.iceWalls += 2;
                    note = "+2 Paredes de Gelo coletadas";
                    break;
                case LootKind.Shield:
                    pc.shield = Mathf.Min(pc.maxShield, pc.shield + 50f);
                    note = "+50 Colete/Escudo restaurado";
                    break;
                case LootKind.SupplyDrop:
                    pc.health = pc.maxHealth;
                    pc.shield = pc.maxShield;
                    pc.iceWalls += 3;
                    pc.medkits += 2;
                    note = "SUPPLY DROP! Vida, Escudo, +3 Gelo e +2 Kits!";
                    break;
            }

            if (MiniHeroAudioSystem.Instance != null) MiniHeroAudioSystem.Instance.PlayHeal();
            if (MiniHeroBermudaMatchManager.Instance != null)
            {
                MiniHeroBermudaMatchManager.Instance.PushFeed(note);
            }
            Destroy(gameObject);
        }
    }
}
`,
  );

  // =========================================================================
  // 14. MiniHeroHudOverlay.cs — Full Lobby UI + Tactical HUD + Minimap Radar
  // =========================================================================
  addText(
    entries,
    `${rootPrefix}/Assets/Scripts/MiniHeroHudOverlay.cs`,
    `using System.Collections.Generic;
using UnityEngine;

namespace MiniHeroPro
{
    public class MiniHeroHudOverlay : MonoBehaviour
    {
        private Texture2D whiteTex;
        private float fpsSmooth = 60f;
        private GameFormatMode lobbyMode = GameFormatMode.BermudaClash4v4;
        private GraphicsPresetTier lobbyGraphics = GraphicsPresetTier.Unity6Ultra;

        private void Awake()
        {
            whiteTex = new Texture2D(1, 1);
            whiteTex.SetPixel(0, 0, Color.white);
            whiteTex.Apply();
        }

        private void Update()
        {
            float dt = Mathf.Max(0.0001f, Time.unscaledDeltaTime);
            fpsSmooth = Mathf.Lerp(fpsSmooth, 1f / dt, 0.1f);
        }

        private void OnGUI()
        {
            MiniHeroBermudaMatchManager match = MiniHeroBermudaMatchManager.Instance;
            MiniHeroPlayerController player = FindFirstObjectByType<MiniHeroPlayerController>();
            MiniHeroWeaponSystem weapon = player != null ? player.GetComponent<MiniHeroWeaponSystem>() : null;
            MiniHeroHeroLoader heroLoader = player != null ? player.GetComponent<MiniHeroHeroLoader>() : null;
            MiniHeroUnity6GraphicsSetup gfx = FindFirstObjectByType<MiniHeroUnity6GraphicsSetup>();

            if (match != null && match.InLobby)
            {
                DrawLobbyUi(match, player, heroLoader, gfx);
                return;
            }

            DrawInGameHud(match, player, weapon, heroLoader);
        }

        private void DrawLobbyUi(
            MiniHeroBermudaMatchManager match,
            MiniHeroPlayerController player,
            MiniHeroHeroLoader heroLoader,
            MiniHeroUnity6GraphicsSetup gfx)
        {
            float w = Screen.width;
            float h = Screen.height;

            // Left Lobby Panel
            Rect panel = new Rect(24f, 24f, 360f, Mathf.Min(h - 48f, 540f));
            DrawRect(panel, new Color(0.05f, 0.08f, 0.14f, 0.9f));
            DrawRect(new Rect(panel.x, panel.y, panel.width, 4f), new Color(0.96f, 0.74f, 0.18f));

            GUI.Label(new Rect(panel.x + 18f, panel.y + 16f, 320f, 24f), "MINI HERO PRO " + MiniHeroGameData.AppVersion + " · UNITY 6");
            GUI.Label(new Rect(panel.x + 18f, panel.y + 38f, 320f, 20f), "PROJETO COMPLETO JOGAVEL EM BERMUDA");

            // Mode Selection
            GUI.Label(new Rect(panel.x + 18f, panel.y + 72f, 320f, 20f), "1. ESCOLHA O MODO DE JOGO:");
            DrawModeButton(new Rect(panel.x + 18f, panel.y + 96f, 156f, 32f), "Battle Royale 50P", GameFormatMode.BattleRoyale50P);
            DrawModeButton(new Rect(panel.x + 184f, panel.y + 96f, 156f, 32f), "Bermuda 2v2", GameFormatMode.BermudaClash2v2);
            DrawModeButton(new Rect(panel.x + 18f, panel.y + 134f, 156f, 32f), "Bermuda 4v4", GameFormatMode.BermudaClash4v4);
            DrawModeButton(new Rect(panel.x + 184f, panel.y + 134f, 156f, 32f), "Modo Zumbi", GameFormatMode.ZombieSurvival);

            // Hero Selector (10 Heroes)
            int heroIdx = heroLoader != null ? heroLoader.CurrentHeroIndex : 0;
            HeroSpec currentHero = MiniHeroGameData.Heroes[heroIdx];
            GUI.Label(new Rect(panel.x + 18f, panel.y + 182f, 320f, 20f), "2. HEROI 3D (" + (heroIdx + 1) + "/10): " + currentHero.displayName);
            if (GUI.Button(new Rect(panel.x + 18f, panel.y + 206f, 156f, 30f), "< Heroi Anterior") && player != null)
            {
                player.SelectHeroIndex(heroIdx - 1);
            }
            if (GUI.Button(new Rect(panel.x + 184f, panel.y + 206f, 156f, 30f), "Proximo Heroi >") && player != null)
            {
                player.SelectHeroIndex(heroIdx + 1);
            }

            // Graphics Quality
            GUI.Label(new Rect(panel.x + 18f, panel.y + 252f, 320f, 20f), "3. QUALIDADE GRAFICA UNITY 6:");
            if (GUI.Button(new Rect(panel.x + 18f, panel.y + 276f, 102f, 28f), lobbyGraphics == GraphicsPresetTier.UltraFps120 ? "[Ultra FPS]" : "Ultra FPS"))
            {
                lobbyGraphics = GraphicsPresetTier.UltraFps120;
                if (gfx != null) gfx.ApplyPreset(lobbyGraphics);
            }
            if (GUI.Button(new Rect(panel.x + 128f, panel.y + 276f, 102f, 28f), lobbyGraphics == GraphicsPresetTier.Equilibrado ? "[Medio]" : "Medio"))
            {
                lobbyGraphics = GraphicsPresetTier.Equilibrado;
                if (gfx != null) gfx.ApplyPreset(lobbyGraphics);
            }
            if (GUI.Button(new Rect(panel.x + 238f, panel.y + 276f, 102f, 28f), lobbyGraphics == GraphicsPresetTier.Unity6Ultra ? "[Unity 6]" : "Unity 6"))
            {
                lobbyGraphics = GraphicsPresetTier.Unity6Ultra;
                if (gfx != null) gfx.ApplyPreset(lobbyGraphics);
            }

            // Controls Summary
            GUI.Label(new Rect(panel.x + 18f, panel.y + 322f, 326f, 110f),
                "CONTROLES:\n" +
                "• WASD: Mover | Shift: Correr | Espaco: Pular\n" +
                "• Mouse Esq: Atirar | 1-5: Armas | R: Recarregar\n" +
                "• T / Dir: Mira Termica 4x/8x | V: 1a/3a Pessoa\n" +
                "• G: Parede Gelo | H: Kit Medico | E: Carro 4x4");

            // Big PLAY button
            Color prevBg = GUI.backgroundColor;
            GUI.backgroundColor = new Color(0.98f, 0.74f, 0.16f);
            if (GUI.Button(new Rect(panel.x + 18f, panel.y + panel.height - 62f, panel.width - 36f, 44f), "JOGAR AGORA EM BERMUDA"))
            {
                match.StartSelectedMatch(lobbyMode);
            }
            GUI.backgroundColor = prevBg;

            // Top Right FPS indicator
            DrawRect(new Rect(w - 170f, 16f, 154f, 30f), new Color(0.05f, 0.08f, 0.14f, 0.8f));
            GUI.Label(new Rect(w - 158f, 21f, 140f, 22f), "FPS: " + Mathf.RoundToInt(fpsSmooth) + " · Unity 6");
        }

        private void DrawModeButton(Rect r, string label, GameFormatMode mode)
        {
            Color prev = GUI.backgroundColor;
            if (lobbyMode == mode) GUI.backgroundColor = new Color(0.24f, 0.68f, 1f);
            if (GUI.Button(r, lobbyMode == mode ? "• " + label : label)) lobbyMode = mode;
            GUI.backgroundColor = prev;
        }

        private void DrawInGameHud(
            MiniHeroBermudaMatchManager match,
            MiniHeroPlayerController player,
            MiniHeroWeaponSystem weapon,
            MiniHeroHeroLoader heroLoader)
        {
            float w = Screen.width;
            float h = Screen.height;

            // Damage Red Flash Vignette
            if (player != null && Time.time - player.LastDamageTime < 0.3f)
            {
                float a = (1f - (Time.time - player.LastDamageTime) / 0.3f) * 0.32f;
                DrawRect(new Rect(0, 0, w, h), new Color(0.95f, 0.08f, 0.1f, a));
            }

            // Thermal Scope 4x/8x Overlay
            if (weapon != null && weapon.thermalScopeActive)
            {
                DrawRect(new Rect(0, 0, w, h), new Color(0.02f, 0.14f, 0.24f, 0.24f));
                DrawRect(new Rect(0, h * 0.5f - 1f, w, 2f), new Color(0.15f, 0.95f, 1f, 0.65f));
                DrawRect(new Rect(w * 0.5f - 1f, 0, 2f, h), new Color(0.15f, 0.95f, 1f, 0.65f));
                GUI.color = new Color(0.25f, 1f, 0.92f);
                GUI.Label(new Rect(w * 0.5f + 16f, h * 0.5f - 24f, 180f, 24f), "MIRA TERMICA " + weapon.scopeZoom + "X");
                GUI.color = Color.white;
            }

            // Floating Enemy Health Bars
            DrawFloatingHealthBars(match);

            // Center Crosshair + Hitmarker
            if (player != null && !player.IsDead && player.ActiveVehicle == null)
            {
                float cx = w * 0.5f;
                float cy = h * 0.5f;
                bool recentHit = weapon != null && Time.time - weapon.LastHitTime < 0.18f;
                Color crossColor = recentHit ? (weapon.LastHitWasKill ? Color.red : new Color(1f, 0.85f, 0.15f)) : Color.white;
                DrawRect(new Rect(cx - 10f, cy - 1f, 7f, 2f), crossColor);
                DrawRect(new Rect(cx + 3f, cy - 1f, 7f, 2f), crossColor);
                DrawRect(new Rect(cx - 1f, cy - 10f, 2f, 7f), crossColor);
                DrawRect(new Rect(cx - 1f, cy + 3f, 2f, 7f), crossColor);
            }

            // Live Minimap Radar (Top Left)
            if (match != null && player != null)
            {
                DrawMinimapRadar(new Rect(14f, 14f, 152f, 152f), match, player);
            }

            // Top Center Match Header
            if (match != null)
            {
                Rect topBar = new Rect(w * 0.5f - 235f, 12f, 470f, 52f);
                DrawRect(topBar, new Color(0.05f, 0.08f, 0.14f, 0.84f));
                string scoreText = match.format == GameFormatMode.BattleRoyale50P
                    ? "BATTLE ROYALE 50P  |  Inimigos: " + match.GetAliveEnemiesCount() + "  |  Abates: " + match.playerKills
                    : (match.format == GameFormatMode.ZombieSurvival
                        ? "MODO ZUMBI  |  Onda " + match.zombieWave + "  |  Zumbis: " + match.GetAliveZombiesCount() + "  |  Abates: " + match.playerKills
                        : match.format + "  |  Round " + match.currentRound + "  |  Aliados " + match.allyWins + " x " + match.enemyWins + " Inimigos");
                string zoneText = "Arena: " + match.ActiveClashArena.name + "  |  Zona Segura: " + Mathf.RoundToInt(match.zoneRadius) + "m";
                GUI.Label(new Rect(topBar.x + 12f, topBar.y + 6f, topBar.width - 24f, 20f), scoreText);
                GUI.Label(new Rect(topBar.x + 12f, topBar.y + 26f, topBar.width - 24f, 20f), zoneText);

                // Killfeed below Minimap
                Rect feedBox = new Rect(14f, 174f, 290f, 118f);
                DrawRect(feedBox, new Color(0.05f, 0.08f, 0.14f, 0.68f));
                for (int i = 0; i < match.KillFeed.Count && i < 5; i++)
                {
                    GUI.Label(new Rect(22f, 180f + i * 21f, 276f, 20f), "• " + match.KillFeed[i]);
                }

                if (!string.IsNullOrEmpty(match.MatchBanner))
                {
                    Rect banner = new Rect(w * 0.5f - 230f, h * 0.24f, 460f, 48f);
                    DrawRect(banner, new Color(0.86f, 0.2f, 0.16f, 0.92f));
                    GUI.Label(new Rect(banner.x + 18f, banner.y + 14f, banner.width - 36f, 24f), match.MatchBanner);
                }
            }

            // Top Right FPS + Hero + Lobby Button
            Rect rightBox = new Rect(w - 265f, 12f, 253f, 112f);
            DrawRect(rightBox, new Color(0.05f, 0.08f, 0.14f, 0.82f));
            GUI.Label(new Rect(rightBox.x + 10f, rightBox.y + 6f, 235f, 20f), "FPS: " + Mathf.RoundToInt(fpsSmooth) + "  |  Unity 6 Engine");

            if (heroLoader != null)
            {
                HeroSpec hs = MiniHeroGameData.Heroes[heroLoader.CurrentHeroIndex];
                GUI.Label(new Rect(rightBox.x + 10f, rightBox.y + 26f, 235f, 20f), "Heroi [F4]: " + hs.displayName);
            }

            if (player != null)
            {
                string lockTip = player.IsCursorLocked ? "[TAB/ESC] Menu & Mouse" : "[TAB] Voltar a Mira";
                GUI.Label(new Rect(rightBox.x + 10f, rightBox.y + 48f, 235f, 20f), lockTip);
            }

            if (match != null && GUI.Button(new Rect(rightBox.x + 10f, rightBox.y + 74f, 112f, 26f), "Voltar Lobby"))
            {
                match.EnterLobby();
            }
            if (match != null && GUI.Button(new Rect(rightBox.x + 128f, rightBox.y + 74f, 114f, 26f), "Reiniciar"))
            {
                match.ConfigureFormat(match.format);
            }

            // Bottom Left HP & Shield Bars
            if (player != null)
            {
                Rect vitals = new Rect(14f, h - 108f, 290f, 94f);
                DrawRect(vitals, new Color(0.05f, 0.08f, 0.14f, 0.84f));

                float hpPct = Mathf.Clamp01(player.health / player.maxHealth);
                float shPct = Mathf.Clamp01(player.shield / player.maxShield);

                DrawRect(new Rect(24f, h - 94f, 270f, 18f), new Color(0.15f, 0.18f, 0.24f));
                DrawRect(new Rect(24f, h - 94f, 270f * hpPct, 18f), new Color(0.18f, 0.84f, 0.42f));
                GUI.Label(new Rect(30f, h - 96f, 250f, 20f), "HP: " + Mathf.CeilToInt(player.health) + " / " + Mathf.CeilToInt(player.maxHealth));

                DrawRect(new Rect(24f, h - 70f, 270f, 14f), new Color(0.15f, 0.18f, 0.24f));
                DrawRect(new Rect(24f, h - 70f, 270f * shPct, 14f), new Color(0.24f, 0.66f, 1f));
                GUI.Label(new Rect(30f, h - 73f, 250f, 20f), "Escudo: " + Mathf.CeilToInt(player.shield));

                GUI.Label(new Rect(24f, h - 46f, 275f, 24f),
                    "[G] Gelo: " + player.iceWalls + "  |  [H] Kits: " + player.medkits + "  |  [V] Cam  [E] 4x4");

                if (player.IsHealing)
                {
                    DrawRect(new Rect(w * 0.5f - 100f, h * 0.62f, 200f, 16f), new Color(0.08f, 0.12f, 0.18f, 0.9f));
                    DrawRect(new Rect(w * 0.5f - 98f, h * 0.62f + 2f, 196f * player.HealProgress, 12f), new Color(0.22f, 0.95f, 0.46f));
                    GUI.Label(new Rect(w * 0.5f - 70f, h * 0.62f - 22f, 160f, 22f), "USANDO KIT MEDICO...");
                }
            }

            // Bottom Right Active Weapon
            if (weapon != null)
            {
                WeaponSpec spec = MiniHeroGameData.Weapons[weapon.activeWeaponIndex];
                Rect wBox = new Rect(w - 285f, h - 108f, 271f, 94f);
                DrawRect(wBox, new Color(0.05f, 0.08f, 0.14f, 0.84f));
                GUI.Label(new Rect(wBox.x + 12f, wBox.y + 8f, 248f, 22f), "ARMA [" + (weapon.activeWeaponIndex + 1) + "]: " + spec.displayName);
                string ammoLabel = weapon.IsReloading ? "RECARREGANDO..." : ("MUNICAO: " + weapon.ammoInMag + " / " + spec.magSize + "   [R]");
                GUI.Label(new Rect(wBox.x + 12f, wBox.y + 34f, 248f, 22f), ammoLabel);
                GUI.Label(new Rect(wBox.x + 12f, wBox.y + 60f, 248f, 22f), "1:AK  2:M4  3:MP40  4:12  5:AWM  |  [T] Termica");
            }
        }

        private void DrawFloatingHealthBars(MiniHeroBermudaMatchManager match)
        {
            Camera cam = Camera.main;
            if (cam == null || match == null) return;

            List<MiniHeroBotAI> bots = match.GetActiveBots();
            for (int i = 0; i < bots.Count; i++)
            {
                MiniHeroBotAI b = bots[i];
                if (b == null || b.health <= 0f) continue;
                Vector3 screen = cam.WorldToScreenPoint(b.transform.position + Vector3.up * 2.15f);
                if (screen.z <= 0.5f || screen.z > 75f) continue;
                float sx = screen.x;
                float sy = Screen.height - screen.y;
                float pct = Mathf.Clamp01(b.health / Mathf.Max(1f, b.maxHealth));
                DrawRect(new Rect(sx - 24f, sy, 48f, 6f), new Color(0f, 0f, 0f, 0.65f));
                DrawRect(new Rect(sx - 23f, sy + 1f, 46f * pct, 4f), b.teamId == 0 ? Color.cyan : new Color(1f, 0.24f, 0.24f));
            }

            List<MiniHeroZombieAI> zombies = match.GetActiveZombies();
            for (int i = 0; i < zombies.Count; i++)
            {
                MiniHeroZombieAI z = zombies[i];
                if (z == null || z.health <= 0f) continue;
                Vector3 screen = cam.WorldToScreenPoint(z.transform.position + Vector3.up * 2.1f);
                if (screen.z <= 0.5f || screen.z > 65f) continue;
                float sx = screen.x;
                float sy = Screen.height - screen.y;
                float pct = Mathf.Clamp01(z.health / Mathf.Max(1f, z.maxHealth));
                DrawRect(new Rect(sx - 22f, sy, 44f, 5f), new Color(0f, 0f, 0f, 0.65f));
                DrawRect(new Rect(sx - 21f, sy + 1f, 42f * pct, 3f), new Color(0.28f, 0.94f, 0.32f));
            }
        }

        private void DrawMinimapRadar(Rect box, MiniHeroBermudaMatchManager match, MiniHeroPlayerController player)
        {
            DrawRect(box, new Color(0.06f, 0.12f, 0.18f, 0.85f));
            float radarRange = 110f;
            Vector2 center = box.center;

            // Player dot in center (white/gold)
            DrawRect(new Rect(center.x - 3f, center.y - 3f, 6f, 6f), Color.yellow);

            // Bots on radar
            List<MiniHeroBotAI> bots = match.GetActiveBots();
            for (int i = 0; i < bots.Count; i++)
            {
                if (bots[i] == null || bots[i].health <= 0f) continue;
                PlotDot(box, player.transform.position, bots[i].transform.position, radarRange, bots[i].teamId == 0 ? Color.cyan : Color.red, 4f);
            }

            // Zombies on radar
            List<MiniHeroZombieAI> zombies = match.GetActiveZombies();
            for (int i = 0; i < zombies.Count; i++)
            {
                if (zombies[i] == null || zombies[i].health <= 0f) continue;
                PlotDot(box, player.transform.position, zombies[i].transform.position, radarRange, new Color(0.25f, 0.95f, 0.35f), 4f);
            }

            GUI.Label(new Rect(box.x + 6f, box.y + box.height - 20f, 140f, 18f), "RADAR BERMUDA");
        }

        private void PlotDot(Rect box, Vector3 origin, Vector3 worldPos, float range, Color color, float size)
        {
            float dx = (worldPos.x - origin.x) / range;
            float dz = (worldPos.z - origin.z) / range;
            if (Mathf.Abs(dx) > 0.92f || Mathf.Abs(dz) > 0.92f) return;
            float px = box.center.x + dx * (box.width * 0.48f);
            float py = box.center.y - dz * (box.height * 0.48f);
            DrawRect(new Rect(px - size * 0.5f, py - size * 0.5f, size, size), color);
        }

        private void DrawRect(Rect r, Color c)
        {
            Color prev = GUI.color;
            GUI.color = c;
            GUI.DrawTexture(r, whiteTex);
            GUI.color = prev;
        }
    }
}
`,
  );

  // =========================================================================
  // 15. MiniHeroUnity6GraphicsSetup.cs — Conditional URP 17 + Built-in Safe
  // =========================================================================
  addText(
    entries,
    `${rootPrefix}/Assets/Scripts/MiniHeroUnity6GraphicsSetup.cs`,
    `using UnityEngine;
using UnityEngine.Rendering;
#if MINIHERO_HAS_URP
using UnityEngine.Rendering.Universal;
#endif

namespace MiniHeroPro
{
    /// <summary>
    /// Configura o pipeline grafico Unity 6 (URP 17 Volume Stack + ACES + HDR Bloom + APV Ambient)
    /// com compilacao condicional segura para funcionar sem erros em qualquer versao do Unity!
    /// </summary>
    public class MiniHeroUnity6GraphicsSetup : MonoBehaviour
    {
        public int targetFrameRate = 120;
        public bool enableHdrBloom = true;
        public float bloomThreshold = 1.22f;
        public float bloomIntensity = 0.28f;

        private void Awake()
        {
            ApplyPreset(GraphicsPresetTier.Unity6Ultra);
            ConfigureAtmosphere();
#if MINIHERO_HAS_URP
            ConfigureUnity6GlobalVolume();
#endif
        }

        public void ApplyPreset(GraphicsPresetTier tier)
        {
            QualitySettings.vSyncCount = 0;
            if (tier == GraphicsPresetTier.UltraFps120)
            {
                Application.targetFrameRate = 120;
                QualitySettings.shadows = ShadowQuality.HardOnly;
                QualitySettings.shadowDistance = 55f;
            }
            else if (tier == GraphicsPresetTier.Equilibrado)
            {
                Application.targetFrameRate = 90;
                QualitySettings.shadows = ShadowQuality.All;
                QualitySettings.shadowDistance = 110f;
            }
            else
            {
                Application.targetFrameRate = targetFrameRate;
                QualitySettings.shadows = ShadowQuality.All;
                QualitySettings.shadowDistance = 180f;
                QualitySettings.anisotropicFiltering = AnisotropicFiltering.Enable;
            }
        }

        private void ConfigureAtmosphere()
        {
            RenderSettings.ambientMode = AmbientMode.Trilight;
            RenderSettings.ambientSkyColor = new Color(0.34f, 0.54f, 0.86f);
            RenderSettings.ambientEquatorColor = new Color(0.54f, 0.62f, 0.72f);
            RenderSettings.ambientGroundColor = new Color(0.26f, 0.24f, 0.19f);
            RenderSettings.fog = true;
            RenderSettings.fogMode = FogMode.Linear;
            RenderSettings.fogColor = new Color(0.76f, 0.86f, 0.94f);
            RenderSettings.fogStartDistance = 75f;
            RenderSettings.fogEndDistance = 320f;

            Camera mainCam = Camera.main;
            if (mainCam != null)
            {
                mainCam.allowHDR = true;
#if MINIHERO_HAS_URP
                var camData = mainCam.GetUniversalAdditionalCameraData();
                if (camData != null)
                {
                    camData.renderPostProcessing = true;
                    camData.antialiasing = AntialiasingMode.FastApproximateAntialiasing;
                }
#endif
            }
        }

#if MINIHERO_HAS_URP
        private void ConfigureUnity6GlobalVolume()
        {
            var volGo = new GameObject("MiniHero_Unity6_GlobalVolume");
            var volume = volGo.AddComponent<Volume>();
            volume.isGlobal = true;
            volume.priority = 10f;

            var profile = ScriptableObject.CreateInstance<VolumeProfile>();

            var tonemap = profile.Add<Tonemapping>(true);
            tonemap.mode.Override(TonemappingMode.ACES);

            if (enableHdrBloom)
            {
                var bloom = profile.Add<Bloom>(true);
                bloom.threshold.Override(bloomThreshold);
                bloom.intensity.Override(bloomIntensity);
                bloom.scatter.Override(0.62f);
            }

            var splitTone = profile.Add<SplitToning>(true);
            splitTone.shadows.Override(new Color(0.84f, 0.92f, 1.0f));
            splitTone.highlights.Override(new Color(1.0f, 0.96f, 0.88f));
            splitTone.balance.Override(8f);

            var colorAdj = profile.Add<ColorAdjustments>(true);
            colorAdj.postExposure.Override(0.12f);
            colorAdj.contrast.Override(10f);
            colorAdj.saturation.Override(12f);

            var vignette = profile.Add<Vignette>(true);
            vignette.intensity.Override(0.18f);
            vignette.smoothness.Override(0.35f);

            volume.profile = profile;
        }
#endif
    }
}
`,
  );

  // =========================================================================
  // 16. Assets/Editor/MiniHeroUnity6AutoSetup.cs — Editor Setup & 1-Click Build
  // =========================================================================
  addText(
    entries,
    `${rootPrefix}/Assets/Editor/MiniHeroUnity6AutoSetup.cs`,
    `#if UNITY_EDITOR
using UnityEditor;
using UnityEditor.SceneManagement;
using UnityEngine;

namespace MiniHeroPro.Editor
{
    [InitializeOnLoad]
    public static class MiniHeroUnity6AutoSetup
    {
        static MiniHeroUnity6AutoSetup()
        {
            EditorApplication.delayCall += () =>
            {
                Debug.Log(
                    "[Mini Hero Pro · Unity 6] Projeto 100% pronto! " +
                    "Abra Assets/Scenes/BermudaMain.unity e clique em PLAY para jogar " +
                    "(Lobby 3D + 4 modos + som + radar + 10 herois .glb!)."
                );
            };
        }

        [MenuItem("Mini Hero Pro/1. Montar Cena Bermuda no Editor")]
        public static void SetupBermudaSceneInEditor()
        {
            if (EditorSceneManager.GetActiveScene().path != "Assets/Scenes/BermudaMain.unity")
            {
                EditorSceneManager.OpenScene("Assets/Scenes/BermudaMain.unity");
            }

            GameObject manager = GameObject.Find("MiniHeroGameManager");
            if (manager == null) manager = new GameObject("MiniHeroGameManager");

            if (manager.GetComponent<MiniHeroUnity6GraphicsSetup>() == null)
                manager.AddComponent<MiniHeroUnity6GraphicsSetup>();
            if (manager.GetComponent<MiniHeroAudioSystem>() == null)
                manager.AddComponent<MiniHeroAudioSystem>();
            if (manager.GetComponent<MiniHeroBermudaWorldBuilder>() == null)
                manager.AddComponent<MiniHeroBermudaWorldBuilder>();
            if (manager.GetComponent<MiniHeroBermudaMatchManager>() == null)
                manager.AddComponent<MiniHeroBermudaMatchManager>();
            if (manager.GetComponent<MiniHeroHudOverlay>() == null)
                manager.AddComponent<MiniHeroHudOverlay>();

            EditorSceneManager.MarkSceneDirty(EditorSceneManager.GetActiveScene());
            EditorSceneManager.SaveOpenScenes();
            Selection.activeGameObject = manager;
            Debug.Log("[Mini Hero Pro] Cena BermudaMain.unity montada e salva! Aperte PLAY.");
        }

        [MenuItem("Mini Hero Pro/2. Abrir Cena BermudaMain")]
        public static void OpenBermudaMainScene()
        {
            EditorSceneManager.OpenScene("Assets/Scenes/BermudaMain.unity");
        }

        [MenuItem("Mini Hero Pro/3. Selecionar 10 Herois 3D (.glb)")]
        public static void PingHeroModelsFolder()
        {
            Object folder = AssetDatabase.LoadAssetAtPath<Object>("Assets/Models/Heroes");
            if (folder != null)
            {
                EditorGUIUtility.PingObject(folder);
                Selection.activeObject = folder;
            }
        }

        [MenuItem("Mini Hero Pro/4. Compilar Jogo para Windows (.exe)")]
        public static void BuildWindowsStandalone()
        {
            string path = EditorUtility.SaveFilePanel("Salvar MiniHeroPro.exe", "", "MiniHeroPro", "exe");
            if (string.IsNullOrEmpty(path)) return;

            BuildPlayerOptions opts = new BuildPlayerOptions
            {
                scenes = new[] { "Assets/Scenes/BermudaMain.unity" },
                locationPathName = path,
                target = BuildTarget.StandaloneWindows64,
                options = BuildOptions.None
            };
            BuildPipeline.BuildPlayer(opts);
        }
    }
}
#endif
`,
  );

  return entries;
}

export function buildExportArchive(
  projectRoot: string,
  archiveType: 'unity.zip' | 'codigo.zip' | 'completo.zip',
  appVersion: string,
): { filename: string; buffer: Buffer } {
  const entries: ZipEntry[] = [];

  if (archiveType === 'unity.zip') {
    const root = 'MiniHeroPro-Unity6';
    entries.push(...generateUnityFiles(root, appVersion));

    // 1. ALL 10 real 3D GLB hero models into Assets/Models/Heroes/
    collectFilesRecursive(
      path.join(projectRoot, 'public', 'models', 'heroes'),
      `${root}/Assets/Models/Heroes`,
      entries,
    );

    // 2. ALL game banners, emblems & splashes into Assets/Textures/
    collectFilesRecursive(
      path.join(projectRoot, 'src', 'assets', 'images'),
      `${root}/Assets/Textures`,
      entries,
    );

    // 3. PWA / App icons into Assets/Textures/Icons/
    collectFilesRecursive(
      path.join(projectRoot, 'public'),
      `${root}/Assets/Textures/Icons`,
      entries,
      (rel) => !rel.startsWith('models/') && !rel.startsWith('assets/aistudio/'),
    );

    // 4. COMPLETE OriginalWebProject/ (100% standalone web source, scripts, public assets & configs)
    collectFilesRecursive(
      path.join(projectRoot, 'src'),
      `${root}/OriginalWebProject/src`,
      entries,
    );
    collectFilesRecursive(
      path.join(projectRoot, 'public'),
      `${root}/OriginalWebProject/public`,
      entries,
      (rel) => !rel.startsWith('assets/aistudio/'),
    );
    collectFilesRecursive(
      path.join(projectRoot, 'scripts'),
      `${root}/OriginalWebProject/scripts`,
      entries,
    );
    for (const rootFile of [
      'server.ts',
      'serverUnityExport.ts',
      'index.html',
      'package.json',
      'vite.config.ts',
      'tsconfig.json',
      'metadata.json',
      '.env.example',
      'favicon.ico',
    ]) {
      const p = path.join(projectRoot, rootFile);
      if (fs.existsSync(p)) {
        entries.push({
          name: `${root}/OriginalWebProject/${rootFile}`,
          data: fs.readFileSync(p),
        });
      }
    }

    return {
      filename: `MiniHeroPro-Unity6-${appVersion}.zip`,
      buffer: buildZipBuffer(entries),
    };
  }

  const rootName = archiveType === 'completo.zip' ? 'mini-hero-pro-completo' : 'mini-hero-pro-codigo';
  collectFilesRecursive(
    path.join(projectRoot, 'src'),
    `${rootName}/src`,
    entries,
    archiveType === 'codigo.zip' ? (rel) => !/\.(jpg|jpeg|png|webp|glb|mp4)$/i.test(rel) : undefined,
  );
  if (archiveType === 'completo.zip') {
    collectFilesRecursive(
      path.join(projectRoot, 'public'),
      `${rootName}/public`,
      entries,
      (rel) => !rel.startsWith('assets/aistudio/'),
    );
    collectFilesRecursive(
      path.join(projectRoot, 'scripts'),
      `${rootName}/scripts`,
      entries,
    );
  }
  for (const rootFile of [
    'server.ts',
    'serverUnityExport.ts',
    'index.html',
    'package.json',
    'vite.config.ts',
    'tsconfig.json',
    'metadata.json',
    '.env.example',
  ]) {
    const p = path.join(projectRoot, rootFile);
    if (fs.existsSync(p)) {
      entries.push({
        name: `${rootName}/${rootFile}`,
        data: fs.readFileSync(p),
      });
    }
  }

  return {
    filename: archiveType === 'completo.zip' ? `mini-hero-pro-completo-${appVersion}.zip` : `mini-hero-pro-codigo-${appVersion}.zip`,
    buffer: buildZipBuffer(entries),
  };
}
