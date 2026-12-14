import {
  BREAKER_PANEL_POS,
  CRATE_SPAWN_SPOTS,
  EXIT_BULKHEAD_POS,
  MAP_HEIGHT,
  MAP_ROWS,
  MAP_WIDTH,
  PLAYER_SPAWN_GRID,
  createBunkerLamps,
  createInitialDoors,
  createInitialLockers,
  createInitialNotes,
  getSectorNameAt,
} from '../game/bunkerMap';
import { HARD_FUSE_INSTALL_SEC, NORMAL_FUSE_INSTALL_SEC } from '../game/survivalRules';
import {
  DEFAULT_ROBLOX_EXPORT_OPTIONS,
  RobloxExportOptions,
  buildBunkerConfigLuau,
  buildClientScriptLuau,
  buildServerScriptLuau,
} from './luauScripts';

const STUD_SCALE = 3.5;
const TILE = 12.6; // 3.6m * 3.5
const WALL_H = 12.0;

// Official Roblox Enum.Material integer tokens
const MAT = {
  Plastic: 256,
  SmoothPlastic: 272,
  Neon: 288,
  Wood: 512,
  WoodPlanks: 528,
  Slate: 800,
  Concrete: 816,
  CorrodedMetal: 1040,
  DiamondPlate: 1056,
  Metal: 1088,
} as const;

export interface GeneratedRobloxScript {
  id: 'config' | 'server' | 'client';
  fileName: string;
  robloxPath: string;
  className: 'ModuleScript' | 'Script' | 'LocalScript';
  code: string;
}

export interface GeneratedRobloxPlace {
  xml: string;
  fileName: string;
  byteSize: number;
  partCount: number;
  scripts: GeneratedRobloxScript[];
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function cdata(source: string): string {
  return `<![CDATA[${source.replace(/\]\]>/g, ']]]]><![CDATA[>')}]]>`;
}

/** Encodes RGB (0..255) into Roblox Color3uint8 unsigned 32-bit ARGB integer (0xFFRRGGBB). */
function rgbUint8(r: number, g: number, b: number): number {
  return (((0xff << 24) | ((r & 0xff) << 16) | ((g & 0xff) << 8) | (b & 0xff)) >>> 0);
}

function cframeXml(
  x: number,
  y: number,
  z: number,
  yawRad = 0,
  pitchRad = 0
): string {
  // Compute rotation matrix R = Ry(yaw) * Rx(pitch)
  const cy = Math.cos(yawRad);
  const sy = Math.sin(yawRad);
  const cx = Math.cos(pitchRad);
  const sx = Math.sin(pitchRad);

  const r00 = cy;
  const r01 = sy * sx;
  const r02 = sy * cx;
  const r10 = 0;
  const r11 = cx;
  const r12 = -sx;
  const r20 = -sy;
  const r21 = cy * sx;
  const r22 = cy * cx;

  const f = (n: number) => Number(n.toFixed(4));
  return `<CoordinateFrame name="CFrame"><X>${f(x)}</X><Y>${f(y)}</Y><Z>${f(z)}</Z><R00>${f(r00)}</R00><R01>${f(r01)}</R01><R02>${f(r02)}</R02><R10>${f(r10)}</R10><R11>${f(r11)}</R11><R12>${f(r12)}</R12><R20>${f(r20)}</R20><R21>${f(r21)}</R21><R22>${f(r22)}</R22></CoordinateFrame>`;
}

class RbxlxWriter {
  private refCounter = 0;
  public partCount = 0;

  public nextRef(): string {
    this.refCounter += 1;
    return `RBX${String(this.refCounter).padStart(6, '0')}`;
  }

  public part(opts: {
    name: string;
    x: number;
    y: number;
    z: number;
    sx: number;
    sy: number;
    sz: number;
    rgb: [number, number, number];
    material?: number;
    yaw?: number;
    pitch?: number;
    canCollide?: boolean;
    transparency?: number;
    shape?: 0 | 1 | 2;
    childrenXml?: string;
  }): string {
    this.partCount += 1;
    const mat = opts.material ?? MAT.Concrete;
    const col = rgbUint8(opts.rgb[0], opts.rgb[1], opts.rgb[2]);
    const canCollide = opts.canCollide ?? true;
    const transparency = opts.transparency ?? 0;
    const shape = opts.shape ?? 1;
    const f = (n: number) => Number(n.toFixed(4));

    return `<Item class="Part" referent="${this.nextRef()}">
<Properties>
<string name="Name">${escapeXml(opts.name)}</string>
<bool name="Anchored">true</bool>
<bool name="CanCollide">${canCollide ? 'true' : 'false'}</bool>
<Color3uint8 name="Color3uint8">${col}</Color3uint8>
<token name="Material">${mat}</token>
<token name="shape">${shape}</token>
<float name="Transparency">${f(transparency)}</float>
<Vector3 name="size"><X>${f(opts.sx)}</X><Y>${f(opts.sy)}</Y><Z>${f(opts.sz)}</Z></Vector3>
${cframeXml(opts.x, opts.y, opts.z, opts.yaw ?? 0, opts.pitch ?? 0)}
</Properties>
${opts.childrenXml ?? ''}
</Item>`;
  }

  public proximityPrompt(opts: {
    name: string;
    actionText: string;
    objectText: string;
    holdDuration?: number;
    maxDist?: number;
  }): string {
    return `<Item class="ProximityPrompt" referent="${this.nextRef()}">
<Properties>
<string name="Name">${escapeXml(opts.name)}</string>
<string name="ActionText">${escapeXml(opts.actionText)}</string>
<string name="ObjectText">${escapeXml(opts.objectText)}</string>
<float name="HoldDuration">${opts.holdDuration ?? 0}</float>
<float name="MaxActivationDistance">${opts.maxDist ?? 10}</float>
<bool name="RequiresLineOfSight">false</bool>
<token name="KeyboardKeyCode">101</token>
</Properties>
</Item>`;
  }

  public pointLight(opts: {
    name: string;
    r: number;
    g: number;
    b: number;
    range: number;
    brightness: number;
  }): string {
    const f = (v: number) => Number((v / 255).toFixed(4));
    return `<Item class="PointLight" referent="${this.nextRef()}">
<Properties>
<string name="Name">${escapeXml(opts.name)}</string>
<Color3 name="Color"><R>${f(opts.r)}</R><G>${f(opts.g)}</G><B>${f(opts.b)}</B></Color3>
<float name="Range">${opts.range}</float>
<float name="Brightness">${opts.brightness}</float>
<bool name="Shadows">true</bool>
</Properties>
</Item>`;
  }

  public surfaceSign(text: string, bg: [number, number, number], fg: [number, number, number]): string {
    const f = (v: number) => Number((v / 255).toFixed(4));
    return `<Item class="SurfaceGui" referent="${this.nextRef()}">
<Properties>
<string name="Name">SignGui</string>
<token name="Face">2</token>
</Properties>
<Item class="TextLabel" referent="${this.nextRef()}">
<Properties>
<string name="Name">Label</string>
<UDim2 name="Size"><XS>1</XS><XO>0</XO><YS>1</YS><YO>0</YO></UDim2>
<Color3 name="BackgroundColor3"><R>${f(bg[0])}</R><G>${f(bg[1])}</G><B>${f(bg[2])}</B></Color3>
<Color3 name="TextColor3"><R>${f(fg[0])}</R><G>${f(fg[1])}</G><B>${f(fg[2])}</B></Color3>
<bool name="TextScaled">true</bool>
<string name="Text">${escapeXml(text)}</string>
</Properties>
</Item>
</Item>`;
  }

  public folder(name: string, children: string[]): string {
    return `<Item class="Folder" referent="${this.nextRef()}">
<Properties>
<string name="Name">${escapeXml(name)}</string>
</Properties>
${children.join('\n')}
</Item>`;
  }

  public model(name: string, children: string[], attributesXml = ''): string {
    return `<Item class="Model" referent="${this.nextRef()}">
<Properties>
<string name="Name">${escapeXml(name)}</string>
${attributesXml}
</Properties>
${children.join('\n')}
</Item>`;
  }

  public scriptItem(
    className: 'Script' | 'LocalScript' | 'ModuleScript',
    name: string,
    source: string
  ): string {
    return `<Item class="${className}" referent="${this.nextRef()}">
<Properties>
<string name="Name">${escapeXml(name)}</string>
<ProtectedString name="Source">${cdata(source)}</ProtectedString>
</Properties>
</Item>`;
  }
}

/**
 * Generates a complete, valid Roblox Studio XML Place file (.rbxlx) for «КОРПУС-4».
 * Opens directly in Roblox Studio with baked 3D 27x23 bunker architecture (10 sectors,
 * 10 hollow lockers with real 3D louver slits, 16 grounded crates, 8-slot breaker panel,
 * exit bulkhead, 24 bunker lamps, doors, 6 lore notes) plus full Luau server & client gameplay!
 */
export function generateKorpus4Rbxlx(
  inputOptions: Partial<RobloxExportOptions> = {}
): GeneratedRobloxPlace {
  const options: RobloxExportOptions = {
    ...DEFAULT_ROBLOX_EXPORT_OPTIONS,
    ...inputOptions,
    audio: {
      ...DEFAULT_ROBLOX_EXPORT_OPTIONS.audio,
      ...(inputOptions.audio ?? {}),
    },
  };

  const w = new RbxlxWriter();

  // 1. Build Luau scripts
  const configCode = buildBunkerConfigLuau(options);
  const serverCode = buildServerScriptLuau();
  const clientCode = buildClientScriptLuau();

  const scripts: GeneratedRobloxScript[] = [
    {
      id: 'config',
      fileName: 'BunkerConfig.luau',
      robloxPath: 'ReplicatedStorage / BunkerConfig',
      className: 'ModuleScript',
      code: configCode,
    },
    {
      id: 'server',
      fileName: 'Korpus4Server.server.luau',
      robloxPath: 'ServerScriptService / Korpus4Server',
      className: 'Script',
      code: serverCode,
    },
    {
      id: 'client',
      fileName: 'Korpus4Client.client.luau',
      robloxPath: 'StarterPlayer / StarterPlayerScripts / Korpus4Client',
      className: 'LocalScript',
      code: clientCode,
    },
  ];

  // 2. Bake 27x23 concrete bunker walls (row-merged runs for ultra-clean Roblox Studio part count!)
  const wallParts: string[] = [];
  const totalW = MAP_WIDTH * TILE;
  const totalH = MAP_HEIGHT * TILE;

  // Solid concrete floor & ceiling slabs covering the entire 27x23 facility
  wallParts.push(
    w.part({
      name: 'BunkerFloor',
      x: ((MAP_WIDTH - 1) * TILE) / 2,
      y: -0.5,
      z: ((MAP_HEIGHT - 1) * TILE) / 2,
      sx: totalW + 8,
      sy: 1.0,
      sz: totalH + 8,
      rgb: [46, 50, 48],
      material: MAT.Concrete,
    }),
    w.part({
      name: 'BunkerCeiling',
      x: ((MAP_WIDTH - 1) * TILE) / 2,
      y: WALL_H + 0.5,
      z: ((MAP_HEIGHT - 1) * TILE) / 2,
      sx: totalW + 8,
      sy: 1.0,
      sz: totalH + 8,
      rgb: [30, 34, 36],
      material: MAT.Concrete,
    })
  );

  for (let gz = 0; gz < MAP_HEIGHT; gz++) {
    const row = MAP_ROWS[gz];
    let runStart = -1;
    for (let gx = 0; gx <= MAP_WIDTH; gx++) {
      const isWall = gx < MAP_WIDTH && row[gx] === '#';
      if (isWall && runStart === -1) {
        runStart = gx;
      } else if (!isWall && runStart !== -1) {
        const len = gx - runStart;
        const centerGx = runStart + (len - 1) / 2;
        wallParts.push(
          w.part({
            name: `Wall_${gz}_${runStart}`,
            x: centerGx * TILE,
            y: WALL_H / 2,
            z: gz * TILE,
            sx: len * TILE,
            sy: WALL_H,
            sz: TILE,
            rgb: [78, 82, 74],
            material: MAT.Concrete,
          })
        );
        runStart = -1;
      }
    }
  }

  // 3. Bake 24 ceiling lamps with warm flickering PointLights
  const lampParts: string[] = [];
  const lamps = createBunkerLamps();
  for (let i = 0; i < lamps.length; i++) {
    const l = lamps[i];
    const lx = l.x * STUD_SCALE;
    const lz = l.z * STUD_SCALE;
    const r = (l.color >> 16) & 0xff;
    const g = (l.color >> 8) & 0xff;
    const b = l.color & 0xff;
    lampParts.push(
      w.part({
        name: `Lamp_${i + 1}`,
        x: lx,
        y: WALL_H - 0.35,
        z: lz,
        sx: 1.8,
        sy: 0.45,
        sz: 1.8,
        rgb: [Math.max(120, r), Math.max(110, g), Math.max(90, b)],
        material: MAT.Neon,
        canCollide: false,
        childrenXml: w.pointLight({
          name: 'LampLight',
          r,
          g,
          b,
          range: 34,
          brightness: 0.72,
        }),
      })
    );
  }

  // 4. Bake 10 Hollow Steel Lockers with REAL 3D Horizontal Angled Louver Slits ("прорези")!
  const lockerModels: string[] = [];
  const lockers = createInitialLockers();
  for (const l of lockers) {
    const lx = l.x * STUD_SCALE;
    const lz = l.z * STUD_SCALE;
    const yaw = l.facingYaw;
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);

    const local = (dx: number, dy: number, dz: number) => ({
      x: lx + rx * dx + fx * -dz,
      y: dy,
      z: lz + rz * dx + fz * -dz,
    });

    const parts: string[] = [];
    // Plinth, Top, Back, Left, Right (5-sided hollow steel shell)
    const pPlinth = local(0, 0.2, 0);
    parts.push(w.part({ name: 'Plinth', ...pPlinth, sx: 3.4, sy: 0.4, sz: 2.7, yaw, rgb: [38, 44, 50], material: MAT.Metal }));
    const pTop = local(0, 8.1, 0);
    parts.push(w.part({ name: 'TopCap', ...pTop, sx: 3.4, sy: 0.35, sz: 2.7, yaw, rgb: [54, 62, 70], material: MAT.Metal }));
    const pBack = local(0, 4.15, 1.25);
    parts.push(w.part({ name: 'BackWall', ...pBack, sx: 3.3, sy: 7.7, sz: 0.22, yaw, rgb: [32, 38, 44], material: MAT.Metal }));
    const pLeft = local(-1.58, 4.15, 0);
    parts.push(w.part({ name: 'LeftWall', ...pLeft, sx: 0.22, sy: 7.7, sz: 2.55, yaw, rgb: [54, 62, 70], material: MAT.Metal }));
    const pRight = local(1.58, 4.15, 0);
    parts.push(w.part({ name: 'RightWall', ...pRight, sx: 0.22, sy: 7.7, sz: 2.55, yaw, rgb: [54, 62, 70], material: MAT.Metal }));

    // Front door with OPEN eye-level window (y = 4.6..6.2 studs) + 4 angled horizontal steel slats ("прорези")!
    const pDoorLow = local(0, 2.35, -1.25);
    parts.push(
      w.part({
        name: 'DoorLower',
        ...pDoorLow,
        sx: 3.15,
        sy: 4.5,
        sz: 0.18,
        yaw,
        rgb: [42, 49, 56],
        material: MAT.Metal,
        childrenXml: w.proximityPrompt({
          name: 'LockerPrompt',
          actionText: 'Спрятаться в шкафу',
          objectText: 'Шкаф с прорезями',
          maxDist: 10,
        }),
      })
    );
    const pDoorTop = local(0, 7.1, -1.25);
    parts.push(w.part({ name: 'DoorUpper', ...pDoorTop, sx: 3.15, sy: 1.8, sz: 0.18, yaw, rgb: [42, 49, 56], material: MAT.Metal }));
    const pStileL = local(-1.38, 5.4, -1.25);
    parts.push(w.part({ name: 'StileL', ...pStileL, sx: 0.36, sy: 1.65, sz: 0.18, yaw, rgb: [42, 49, 56], material: MAT.Metal }));
    const pStileR = local(1.38, 5.4, -1.25);
    parts.push(w.part({ name: 'StileR', ...pStileR, sx: 0.36, sy: 1.65, sz: 0.18, yaw, rgb: [42, 49, 56], material: MAT.Metal }));

    // 4 horizontal angled louver slats leaving 5 crisp viewing slits!
    const slatHeights = [4.85, 5.22, 5.59, 5.96];
    slatHeights.forEach((sy, sIdx) => {
      const sp = local(0, sy, -1.25);
      parts.push(
        w.part({
          name: `LouverSlat_${sIdx + 1}`,
          ...sp,
          sx: 2.45,
          sy: 0.14,
          sz: 0.22,
          yaw,
          pitch: 0.22,
          rgb: [28, 34, 40],
          material: MAT.Metal,
        })
      );
    });

    // Brass handle
    const pHandle = local(1.22, 4.0, -1.4);
    parts.push(w.part({ name: 'Handle', ...pHandle, sx: 0.14, sy: 0.52, sz: 0.16, yaw, rgb: [184, 146, 68], material: MAT.Metal }));

    // Invisible InteriorAnchor (eyes positioned behind the 3D slats facing outward!) & ExitAnchor
    const pInterior = local(0, 3.2, 0.1);
    parts.push(w.part({ name: 'InteriorAnchor', ...pInterior, sx: 1, sy: 1, sz: 1, yaw, rgb: [0, 255, 0], canCollide: false, transparency: 1 }));
    const pExit = local(0, 3.2, -3.6);
    parts.push(w.part({ name: 'ExitAnchor', ...pExit, sx: 1, sy: 1, sz: 1, yaw, rgb: [0, 200, 255], canCollide: false, transparency: 1 }));

    lockerModels.push(w.model(l.id, parts));
  }

  // 5. Bake 16 Grounded Wooden/Iron Supply Crates ("ящики") with Hinged Lids & Grounded Batteries Inside!
  const crateModels: string[] = [];
  for (let i = 0; i < CRATE_SPAWN_SPOTS.length; i++) {
    const c = CRATE_SPAWN_SPOTS[i];
    const cx = c.gx * TILE + c.ox * STUD_SCALE;
    const cz = c.gz * TILE + c.oz * STUD_SCALE;
    const sector = getSectorNameAt(c.gx, c.gz);

    const crateParts = [
      // Hollow floor & 4 walls seated solidly on y = 0
      w.part({
        name: 'CrateBase',
        x: cx,
        y: 0.14,
        z: cz,
        sx: 2.8,
        sy: 0.28,
        sz: 2.1,
        yaw: c.yaw,
        rgb: [102, 76, 48],
        material: MAT.WoodPlanks,
        childrenXml: w.proximityPrompt({
          name: 'CratePrompt',
          actionText: 'Обыскать ящик',
          objectText: sector,
          maxDist: 10,
        }),
      }),
      w.part({ name: 'CrateWallN', x: cx - Math.sin(c.yaw) * 0.96, y: 0.9, z: cz - Math.cos(c.yaw) * 0.96, sx: 2.8, sy: 1.5, sz: 0.18, yaw: c.yaw, rgb: [118, 88, 56], material: MAT.WoodPlanks }),
      w.part({ name: 'CrateWallS', x: cx + Math.sin(c.yaw) * 0.96, y: 0.9, z: cz + Math.cos(c.yaw) * 0.96, sx: 2.8, sy: 1.5, sz: 0.18, yaw: c.yaw, rgb: [118, 88, 56], material: MAT.WoodPlanks }),
      w.part({ name: 'CrateWallW', x: cx - Math.cos(c.yaw) * 1.31, y: 0.9, z: cz + Math.sin(c.yaw) * 1.31, sx: 0.18, sy: 1.5, sz: 1.9, yaw: c.yaw, rgb: [108, 80, 50], material: MAT.WoodPlanks }),
      w.part({ name: 'CrateWallE', x: cx + Math.cos(c.yaw) * 1.31, y: 0.9, z: cz - Math.sin(c.yaw) * 1.31, sx: 0.18, sy: 1.5, sz: 1.9, yaw: c.yaw, rgb: [108, 80, 50], material: MAT.WoodPlanks }),
      w.part({ name: 'CrateLid', x: cx, y: 1.72, z: cz, sx: 2.9, sy: 0.2, sz: 2.2, yaw: c.yaw, rgb: [128, 96, 62], material: MAT.WoodPlanks }),
      // Grounded Soviet battery pack resting solidly on inner crate floor (y = 0.48), revealed when opened!
      w.part({ name: 'BatteryPack', x: cx, y: 0.48, z: cz, sx: 0.85, sy: 0.42, sz: 0.48, yaw: c.yaw + 0.25, rgb: [216, 152, 34], material: MAT.Neon, canCollide: false, transparency: 1 }),
    ];

    crateModels.push(w.model(`crate_${i + 1}`, crateParts));
  }

  // 6. Bake Bunker Doors (thin steel blast door leaves matching 3D model hitbox)
  const doorModels: string[] = [];
  const doors = createInitialDoors();
  for (const d of doors) {
    const dx = d.gx * TILE;
    const dz = d.gz * TILE;
    const isNs = d.axis === 'ns';
    const leafSx = isNs ? TILE - 1.8 : 0.6;
    const leafSz = isNs ? 0.6 : TILE - 1.8;

    doorModels.push(
      w.model(d.id, [
        w.part({
          name: 'DoorLeaf',
          x: dx,
          y: WALL_H * 0.44,
          z: dz,
          sx: leafSx,
          sy: WALL_H * 0.88,
          sz: leafSz,
          rgb: [66, 74, 72],
          material: MAT.CorrodedMetal,
          childrenXml: w.proximityPrompt({
            name: 'DoorPrompt',
            actionText: 'Открыть дверь',
            objectText: 'Гермодверь',
            maxDist: 10,
          }),
        }),
      ])
    );
  }

  // 7. Bake Main Breaker Panel (8 sockets in 2 rows of 4, timed 5s/10s ProximityPrompt)
  const bx = BREAKER_PANEL_POS.gx * TILE;
  const bz = BREAKER_PANEL_POS.gz * TILE + TILE * 0.52;
  const defaultHold = options.defaultDifficulty === 'nightmare' ? HARD_FUSE_INSTALL_SEC : NORMAL_FUSE_INSTALL_SEC;
  const breakerParts: string[] = [
    w.part({
      name: 'BreakerCabinet',
      x: bx,
      y: 5.2,
      z: bz + 0.6,
      sx: 6.4,
      sy: 6.0,
      sz: 1.2,
      rgb: [52, 62, 66],
      material: MAT.Metal,
      childrenXml: w.proximityPrompt({
        name: 'BreakerPrompt',
        actionText: 'Установить предохранитель',
        objectText: `Удерживайте ${defaultHold} сек.`,
        holdDuration: defaultHold,
        maxDist: 11,
      }),
    }),
    w.part({
      name: 'BreakerSign',
      x: bx,
      y: 9.0,
      z: bz + 0.15,
      sx: 5.2,
      sy: 1.3,
      sz: 0.2,
      rgb: [22, 26, 30],
      material: MAT.Metal,
      childrenXml: w.surfaceSign('ЩИТОК ПИТАНИЯ · КОРПУС-4', [20, 24, 28], [212, 164, 62]),
    }),
  ];

  for (let i = 0; i < 8; i++) {
    const row = Math.floor(i / 4);
    const col = i % 4;
    const sx = bx - 2.1 + col * 1.4;
    const sy = row === 0 ? 6.2 : 4.2;
    breakerParts.push(
      w.part({
        name: `FuseSlot_${i + 1}`,
        x: sx,
        y: sy,
        z: bz + 1.28,
        sx: 0.72,
        sy: 1.2,
        sz: 0.3,
        rgb: [30, 34, 38],
        material: MAT.Metal,
      }),
      w.part({
        name: `FuseLed_${i + 1}`,
        x: sx,
        y: sy + 0.85,
        z: bz + 1.32,
        sx: 0.28,
        sy: 0.28,
        sz: 0.28,
        rgb: [220, 38, 38],
        material: MAT.Neon,
        shape: 0,
        canCollide: false,
      })
    );
  }
  const breakerModel = w.model('MainBreakerPanel', breakerParts);

  // 8. Bake South Exit Blast Bulkhead
  const ex = EXIT_BULKHEAD_POS.gx * TILE;
  const ez = EXIT_BULKHEAD_POS.gz * TILE - TILE * 0.45;
  const exitModel = w.model('ExitBulkhead', [
    w.part({
      name: 'BulkheadDoor',
      x: ex,
      y: WALL_H * 0.46,
      z: ez,
      sx: TILE - 1.2,
      sy: WALL_H * 0.92,
      sz: 1.4,
      rgb: [56, 62, 66],
      material: MAT.DiamondPlate,
      childrenXml: w.proximityPrompt({
        name: 'ExitPrompt',
        actionText: 'Шлюз обесточен',
        objectText: 'Южный эвакуационный шлюз',
        maxDist: 12,
      }),
    }),
    w.part({
      name: 'ExitBeacon',
      x: ex,
      y: WALL_H - 1.4,
      z: ez - 0.9,
      sx: 1.2,
      sy: 0.7,
      sz: 0.5,
      rgb: [220, 38, 38],
      material: MAT.Neon,
      canCollide: false,
    }),
  ]);

  // 9. Bake 6 Field Notes on grounded clipboards/tables
  const noteModels: string[] = [];
  const notes = createInitialNotes();
  notes.forEach((n, idx) => {
    const nx = n.gx * TILE;
    const nz = n.gz * TILE;
    const noteIdxVal = `<Item class="IntValue" referent="${w.nextRef()}"><Properties><string name="Name">NoteIndex</string><int name="Value">${idx + 1}</int></Properties></Item>`;
    noteModels.push(
      w.model(`Note_${idx + 1}`, [
        noteIdxVal,
        w.part({
          name: 'NoteStand',
          x: nx,
          y: 1.4,
          z: nz,
          sx: 2.0,
          sy: 2.8,
          sz: 1.6,
          rgb: [64, 58, 52],
          material: MAT.Metal,
        }),
        w.part({
          name: 'NotePaper',
          x: nx,
          y: 2.88,
          z: nz,
          sx: 1.1,
          sy: 0.08,
          sz: 1.4,
          rgb: [222, 210, 182],
          material: MAT.SmoothPlastic,
          canCollide: false,
          childrenXml: w.proximityPrompt({
            name: 'NotePrompt',
            actionText: `Читать журнал №${n.number}`,
            objectText: n.title,
            maxDist: 10,
          }),
        }),
      ])
    );
  });

  // Patch Korpus4Server note lookup to read IntValue child `NoteIndex` cleanly
  const finalServerCode = serverCode.replace(
    'local noteIdx = m:GetAttribute("NoteIndex") :: number?',
    'local nv = m:FindFirstChild("NoteIndex") :: IntValue?\n\t\t\tlocal noteIdx = nv and nv.Value or nil'
  );
  scripts[1].code = finalServerCode;

  // 10. SpawnLocation inside Dispatch (13, 12)
  const spx = PLAYER_SPAWN_GRID.gx * TILE;
  const spz = PLAYER_SPAWN_GRID.gz * TILE;
  const spawnXml = `<Item class="SpawnLocation" referent="${w.nextRef()}">
<Properties>
<string name="Name">DispatchSpawn</string>
<bool name="Anchored">true</bool>
<bool name="CanCollide">true</bool>
<bool name="Neutral">true</bool>
<float name="Duration">0</float>
<float name="Transparency">1</float>
<Vector3 name="size"><X>6</X><Y>1</Y><Z>6</Z></Vector3>
${cframeXml(spx, 0.5, spz)}
</Properties>
</Item>`;

  const bunkerArchitectureFolder = w.folder('BunkerArchitecture', [
    w.folder('WallsAndSlabs', wallParts),
    w.folder('CeilingLamps', lampParts),
    w.folder('HideLockers', lockerModels),
    w.folder('SupplyCrates', crateModels),
    w.folder('BunkerDoors', doorModels),
    w.folder('FieldNotes', noteModels),
    breakerModel,
    exitModel,
  ]);

  const remotesFolder = w.folder('Korpus4Remotes', [
    `<Item class="RemoteEvent" referent="${w.nextRef()}"><Properties><string name="Name">GameStateEvent</string></Properties></Item>`,
    `<Item class="RemoteEvent" referent="${w.nextRef()}"><Properties><string name="Name">PlayerActionEvent</string></Properties></Item>`,
    `<Item class="RemoteEvent" referent="${w.nextRef()}"><Properties><string name="Name">JumpscareEvent</string></Properties></Item>`,
    `<Item class="RemoteEvent" referent="${w.nextRef()}"><Properties><string name="Name">NoteEvent</string></Properties></Item>`,
  ]);

  const xml = `<roblox xmlns:xmime="http://www.w3.org/2005/05/xmlmime" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" xsi:noNamespaceSchemaLocation="http://www.roblox.com/roblox.xsd" version="4">
<External>null</External>
<External>nil</External>
<Item class="Workspace" referent="${w.nextRef()}">
<Properties>
<string name="Name">Workspace</string>
<bool name="FilteringEnabled">true</bool>
</Properties>
${spawnXml}
${bunkerArchitectureFolder}
</Item>
<Item class="Lighting" referent="${w.nextRef()}">
<Properties>
<string name="Name">Lighting</string>
<float name="ClockTime">0</float>
<float name="Brightness">0.25</float>
<bool name="GlobalShadows">true</bool>
<Color3 name="Ambient"><R>0.035</R><G>0.047</G><B>0.059</B></Color3>
<Color3 name="OutdoorAmbient"><R>0.02</R><G>0.028</G><B>0.039</B></Color3>
<Color3 name="FogColor"><R>0.02</R><G>0.028</G><B>0.039</B></Color3>
<float name="FogStart">18</float>
<float name="FogEnd">92</float>
</Properties>
<Item class="Atmosphere" referent="${w.nextRef()}">
<Properties>
<string name="Name">BunkerAtmosphere</string>
<float name="Density">0.54</float>
<float name="Offset">0.12</float>
<Color3 name="Color"><R>0.04</R><G>0.05</G><B>0.06</B></Color3>
</Properties>
</Item>
<Item class="ColorCorrectionEffect" referent="${w.nextRef()}">
<Properties>
<string name="Name">KorpusShader</string>
<float name="Brightness">0</float>
<float name="Contrast">0.12</float>
<float name="Saturation">-0.18</float>
</Properties>
</Item>
</Item>
<Item class="SoundService" referent="${w.nextRef()}">
<Properties>
<string name="Name">SoundService</string>
</Properties>
</Item>
<Item class="ReplicatedStorage" referent="${w.nextRef()}">
<Properties>
<string name="Name">ReplicatedStorage</string>
</Properties>
${remotesFolder}
${w.scriptItem('ModuleScript', 'BunkerConfig', configCode)}
</Item>
<Item class="ServerScriptService" referent="${w.nextRef()}">
<Properties>
<string name="Name">ServerScriptService</string>
</Properties>
${w.scriptItem('Script', 'Korpus4Server', finalServerCode)}
</Item>
<Item class="StarterGui" referent="${w.nextRef()}">
<Properties>
<string name="Name">StarterGui</string>
</Properties>
</Item>
<Item class="StarterPlayer" referent="${w.nextRef()}">
<Properties>
<string name="Name">StarterPlayer</string>
<token name="CameraMode">1</token>
<float name="CharacterWalkSpeed">11</float>
<float name="CharacterJumpPower">0</float>
<bool name="CharacterUseJumpPower">true</bool>
</Properties>
<Item class="StarterPlayerScripts" referent="${w.nextRef()}">
<Properties>
<string name="Name">StarterPlayerScripts</string>
</Properties>
${w.scriptItem('LocalScript', 'Korpus4Client', clientCode)}
</Item>
</Item>
</roblox>`;

  const byteSize = new TextEncoder().encode(xml).byteLength;
  return {
    xml,
    fileName: 'Korpus4_RobloxPlace.rbxlx',
    byteSize,
    partCount: w.partCount,
    scripts,
  };
}
