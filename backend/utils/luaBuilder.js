// Deterministic Lua code builder — converts scene JSON to rich Roblox Luau instantly
// Replaces the slow LLM-based Lua generation (~40-60s → 0ms)

const FLOOR_MATERIALS = {
  "worn linoleum": "SmoothPlastic",
  "wood planks": "WoodPlanks",
  "concrete": "Concrete",
  "terracotta tile": "Slate",
  "marble": "Marble",
  "dirt": "Ground"
};

const WALL_COLORS = {
  cream: "Cashmere",
  "pale yellow": "Cool yellow",
  "institutional green": "Sage green",
  white: "White",
  beige: "Cashmere",
  grey: "Slate grey"
};

const FLOOR_COLORS = {
  "worn linoleum": "Institutional white",
  "wood planks": "Reddish brown",
  "concrete": "Medium stone grey",
  "terracotta tile": "Nougat",
  "marble": "Institutional white",
  "dirt": "Dark taupe"
};

const CEIL_HEIGHTS = {
  low: 12,
  medium: 16,
  high: 22,
  "very high cathedral": 30
};

const LIGHTING_PRESETS = {
  "warm incandescent": { brightness: 0.4, ambient: [85, 65, 40], clock: 16, fogEnd: 350 },
  "harsh fluorescent": { brightness: 0.7, ambient: [110, 115, 120], clock: 12, fogEnd: 500 },
  "natural daylight": { brightness: 0.8, ambient: [100, 100, 95], clock: 14, fogEnd: 600 },
  "golden afternoon": { brightness: 0.5, ambient: [95, 75, 45], clock: 16.5, fogEnd: 400 },
  dim: { brightness: 0.2, ambient: [45, 35, 25], clock: 19, fogEnd: 200 }
};

const ROOM_SIZE = 48;
const HALLWAY_LEN = 16;
const NPC_ANCHORS = ["LibrarianSpot", "TeacherSpot", "FriendSpot"];
const CLUE_OBJECTS = ["NoticeBoard", "CardCatalog", "TrophyCabinet"];
const CLUE_COLORS = ["Dark orange", "Reddish brown", "Nougat"];

const FURNITURE_TEMPLATES = {
  bookshelf: { sx: 6, sy: 8, sz: 2, mat: "WoodPlanks", col: "Reddish brown" },
  desk: { sx: 5, sy: 3, sz: 3, mat: "WoodPlanks", col: "Brown" },
  table: { sx: 6, sy: 3, sz: 4, mat: "WoodPlanks", col: "Reddish brown" },
  chair: { sx: 2, sy: 4, sz: 2, mat: "WoodPlanks", col: "Pine Cone" },
  cabinet: { sx: 4, sy: 7, sz: 2, mat: "WoodPlanks", col: "Dark taupe" },
  lamp: { sx: 1, sy: 5, sz: 1, mat: "SmoothPlastic", col: "Cool yellow", light: true },
  window: { sx: 6, sy: 5, sz: 0.3, mat: "Glass", col: "Institutional white" },
  rug: { sx: 8, sy: 0.2, sz: 6, mat: "Fabric", col: "Dark red" },
  plant: { sx: 2, sy: 4, sz: 2, mat: "Grass", col: "Earth green" },
  frame: { sx: 3, sy: 2, sz: 0.3, mat: "SmoothPlastic", col: "Dark stone grey" },
  radio: { sx: 2, sy: 1.5, sz: 1, mat: "SmoothPlastic", col: "Dark stone grey" },
  bench: { sx: 6, sy: 2.5, sz: 2, mat: "WoodPlanks", col: "Pine Cone" },
  counter: { sx: 8, sy: 4, sz: 3, mat: "Marble", col: "Institutional white" },
  stove: { sx: 3, sy: 4, sz: 3, mat: "DiamondPlate", col: "Medium stone grey" },
  bed: { sx: 6, sy: 3, sz: 8, mat: "Fabric", col: "Pastel Blue" },
  sofa: { sx: 7, sy: 4, sz: 3, mat: "Fabric", col: "Sand red" },
  clock: { sx: 2, sy: 2, sz: 0.3, mat: "SmoothPlastic", col: "Brick yellow" },
  piano: { sx: 5, sy: 5, sz: 3, mat: "SmoothPlastic", col: "Really black" },
  default: { sx: 3, sy: 3, sz: 3, mat: "WoodPlanks", col: "Reddish brown" }
};

function safe(str) {
  return String(str || "").replace(/[^a-zA-Z0-9_ ]/g, "").slice(0, 30);
}

function luaVar(str) {
  return "o_" + String(str || "obj").replace(/[^a-zA-Z0-9_]/g, "").slice(0, 18) || "o_obj";
}

function matchFurniture(name) {
  const n = String(name).toLowerCase();
  for (const key of Object.keys(FURNITURE_TEMPLATES)) {
    if (key === "default") continue;
    if (n.includes(key)) return FURNITURE_TEMPLATES[key];
  }
  if (n.includes("shelf") || n.includes("book")) return FURNITURE_TEMPLATES.bookshelf;
  if (n.includes("couch")) return FURNITURE_TEMPLATES.sofa;
  if (n.includes("photo") || n.includes("picture")) return FURNITURE_TEMPLATES.frame;
  if (n.includes("pot") || n.includes("flower") || n.includes("tree")) return FURNITURE_TEMPLATES.plant;
  if (n.includes("cook") || n.includes("oven")) return FURNITURE_TEMPLATES.stove;
  if (n.includes("fridge") || n.includes("cupboard")) return FURNITURE_TEMPLATES.cabinet;
  if (n.includes("light") || n.includes("candle")) return FURNITURE_TEMPLATES.lamp;
  if (n.includes("carpet") || n.includes("mat")) return FURNITURE_TEMPLATES.rug;
  return FURNITURE_TEMPLATES.default;
}

function buildLuaFromScene(scene) {
  const L = [];
  const p = (line) => L.push(line);

  const rooms = (scene.rooms || [{ name: "Main Hall", description: "" }]).slice(0, 3);
  while (rooms.length < 3) rooms.push({ name: `Room ${rooms.length + 1}`, description: "" });

  const floorMat = FLOOR_MATERIALS[scene.floorMaterial] || "WoodPlanks";
  const floorCol = FLOOR_COLORS[scene.floorMaterial] || "Nougat";
  const wallCol = WALL_COLORS[scene.wallColor] || "Cashmere";
  const ceilH = CEIL_HEIGHTS[scene.ceilingHeight] || 16;
  const people = (scene.people || []).slice(0, 3);
  const objects = (scene.objects || []).slice(0, 12);
  const lighting = LIGHTING_PRESETS[scene.lighting] || LIGHTING_PRESETS["warm incandescent"];

  // Cleanup old scene
  p('if workspace:FindFirstChild("MemoryQuest_Scene") then workspace.MemoryQuest_Scene:Destroy() end');
  p('local ROOT = Instance.new("Model"); ROOT.Name = "MemoryQuest_Scene"; ROOT.Parent = workspace');
  p("");

  // Atmospheric lighting
  p(`game.Lighting.Brightness = ${lighting.brightness}`);
  p(`game.Lighting.Ambient = Color3.fromRGB(${lighting.ambient.join(", ")})`);
  p(`game.Lighting.OutdoorAmbient = Color3.fromRGB(${Math.round(lighting.ambient[0] * 0.6)}, ${Math.round(lighting.ambient[1] * 0.6)}, ${Math.round(lighting.ambient[2] * 0.6)})`);
  p(`game.Lighting.ClockTime = ${lighting.clock}`);
  p('game.Lighting.GlobalShadows = true');
  p('game.Lighting.ShadowSoftness = 0.3');
  p('game.Lighting.EnvironmentDiffuseScale = 0.6');
  p('game.Lighting.EnvironmentSpecularScale = 0.4');
  p("");

  // Atmosphere effect for realism
  p('local atm = Instance.new("Atmosphere")');
  p('atm.Density = 0.3');
  p('atm.Offset = 0.1');
  p(`atm.Color = Color3.fromRGB(${lighting.ambient[0] + 40}, ${lighting.ambient[1] + 30}, ${lighting.ambient[2] + 20})`);
  p(`atm.Decay = Color3.fromRGB(${Math.round(lighting.ambient[0] * 0.8)}, ${Math.round(lighting.ambient[1] * 0.7)}, ${Math.round(lighting.ambient[2] * 0.5)})`);
  p('atm.Glare = 0');
  p('atm.Haze = 2');
  p('atm.Parent = game.Lighting');
  p("");

  // ColorCorrection for mood
  p('local cc = Instance.new("ColorCorrectionEffect")');
  p('cc.Brightness = 0.02');
  p('cc.Contrast = 0.08');
  p('cc.Saturation = -0.1');
  p(`cc.TintColor = Color3.fromRGB(255, 245, 230)`);
  p('cc.Parent = game.Lighting');
  p("");

  // Bloom for soft glow
  p('local bloom = Instance.new("BloomEffect")');
  p('bloom.Intensity = 0.15');
  p('bloom.Size = 18');
  p('bloom.Threshold = 1.2');
  p('bloom.Parent = game.Lighting');
  p("");

  // Ground terrain baseplate
  p('local ground = Instance.new("Part")');
  p('ground.Name = "GroundBase"');
  p('ground.Size = Vector3.new(300, 1, 300)');
  p('ground.Position = Vector3.new(52, -0.6, 0)');
  p('ground.Anchored = true');
  p('ground.Material = Enum.Material.Grass');
  p('ground.BrickColor = BrickColor.new("Bright green")');
  p('ground.Parent = ROOT');
  p("");

  // Build rooms
  for (let i = 0; i < 3; i++) {
    const room = rooms[i];
    const v = `r${i}`;
    const xBase = i * (ROOM_SIZE + HALLWAY_LEN);

    p(`-- ═══ Room ${i + 1}: ${safe(room.name)} ═══`);

    // Floor
    p(`local ${v}f = Instance.new("Part")`);
    p(`${v}f.Name = "${safe(room.name)}_Floor"`);
    p(`${v}f.Size = Vector3.new(${ROOM_SIZE}, 1, ${ROOM_SIZE})`);
    p(`${v}f.Position = Vector3.new(${xBase}, 0, 0)`);
    p(`${v}f.Anchored = true`);
    p(`${v}f.Material = Enum.Material.${floorMat}`);
    p(`${v}f.BrickColor = BrickColor.new("${floorCol}")`);
    p(`${v}f.Parent = ROOT`);

    // Ceiling
    p(`local ${v}c = Instance.new("Part")`);
    p(`${v}c.Name = "${safe(room.name)}_Ceiling"`);
    p(`${v}c.Size = Vector3.new(${ROOM_SIZE}, 0.5, ${ROOM_SIZE})`);
    p(`${v}c.Position = Vector3.new(${xBase}, ${ceilH}, 0)`);
    p(`${v}c.Anchored = true`);
    p(`${v}c.Material = Enum.Material.SmoothPlastic`);
    p(`${v}c.BrickColor = BrickColor.new("White")`);
    p(`${v}c.Transparency = 0.15`);
    p(`${v}c.Parent = ROOT`);

    // Room label (SurfaceGui on floor)
    p(`local ${v}sg = Instance.new("SurfaceGui")`);
    p(`${v}sg.Face = Enum.NormalId.Top`);
    p(`${v}sg.Parent = ${v}f`);
    p(`local ${v}lbl = Instance.new("TextLabel")`);
    p(`${v}lbl.Size = UDim2.new(1, 0, 1, 0)`);
    p(`${v}lbl.BackgroundTransparency = 1`);
    p(`${v}lbl.Text = "${safe(room.name)}"`);
    p(`${v}lbl.TextColor3 = Color3.fromRGB(180, 160, 130)`);
    p(`${v}lbl.Font = Enum.Font.Antique`);
    p(`${v}lbl.TextScaled = true`);
    p(`${v}lbl.Parent = ${v}sg`);

    // Primary warm PointLight (hanging from ceiling area)
    p(`local ${v}plA = Instance.new("Part")`);
    p(`${v}plA.Name = "${safe(room.name)}_LightFixture"`);
    p(`${v}plA.Size = Vector3.new(2, 1, 2)`);
    p(`${v}plA.Position = Vector3.new(${xBase}, ${ceilH - 1.5}, 0)`);
    p(`${v}plA.Anchored = true`);
    p(`${v}plA.Material = Enum.Material.Neon`);
    p(`${v}plA.BrickColor = BrickColor.new("Cool yellow")`);
    p(`${v}plA.Shape = Enum.PartType.Cylinder`);
    p(`${v}plA.Parent = ROOT`);
    p(`local ${v}pl = Instance.new("PointLight")`);
    p(`${v}pl.Brightness = 2.8`);
    p(`${v}pl.Range = 30`);
    p(`${v}pl.Color = Color3.fromRGB(255, 215, 155)`);
    p(`${v}pl.Shadows = true`);
    p(`${v}pl.Parent = ${v}plA`);

    // Secondary fill light
    p(`local ${v}pl2 = Instance.new("PointLight")`);
    p(`${v}pl2.Brightness = 1.2`);
    p(`${v}pl2.Range = 20`);
    p(`${v}pl2.Color = Color3.fromRGB(200, 190, 170)`);
    p(`${v}pl2.Parent = ${v}f`);

    // Walls — back, front, left/right with doorways
    const wallDefs = [
      { tag: "B", sx: ROOM_SIZE, sy: ceilH, sz: 1.5, px: xBase, py: ceilH / 2, pz: -(ROOM_SIZE / 2) },
      { tag: "F", sx: ROOM_SIZE, sy: ceilH, sz: 1.5, px: xBase, py: ceilH / 2, pz: ROOM_SIZE / 2 }
    ];
    if (i === 0) {
      wallDefs.push({ tag: "L", sx: 1.5, sy: ceilH, sz: ROOM_SIZE, px: xBase - ROOM_SIZE / 2, py: ceilH / 2, pz: 0 });
    }
    if (i === 2) {
      wallDefs.push({ tag: "R", sx: 1.5, sy: ceilH, sz: ROOM_SIZE, px: xBase + ROOM_SIZE / 2, py: ceilH / 2, pz: 0 });
    }

    for (const w of wallDefs) {
      p(`local ${v}w${w.tag} = Instance.new("Part")`);
      p(`${v}w${w.tag}.Name = "${safe(room.name)}_Wall_${w.tag}"`);
      p(`${v}w${w.tag}.Size = Vector3.new(${w.sx}, ${w.sy}, ${w.sz})`);
      p(`${v}w${w.tag}.Position = Vector3.new(${w.px}, ${w.py}, ${w.pz})`);
      p(`${v}w${w.tag}.Anchored = true`);
      p(`${v}w${w.tag}.Material = Enum.Material.Brick`);
      p(`${v}w${w.tag}.BrickColor = BrickColor.new("${wallCol}")`);
      p(`${v}w${w.tag}.Parent = ROOT`);
    }

    // Baseboards along back wall
    p(`local ${v}bb = Instance.new("Part")`);
    p(`${v}bb.Size = Vector3.new(${ROOM_SIZE}, 1.2, 0.6)`);
    p(`${v}bb.Position = Vector3.new(${xBase}, 0.6, ${-(ROOM_SIZE / 2) + 1})`);
    p(`${v}bb.Anchored = true`);
    p(`${v}bb.Material = Enum.Material.WoodPlanks`);
    p(`${v}bb.BrickColor = BrickColor.new("Dark taupe")`);
    p(`${v}bb.Parent = ROOT`);

    // Windows on back wall (decorative glass panels)
    const windowY = ceilH * 0.55;
    for (let wi = 0; wi < 2; wi++) {
      const wx = xBase + (wi === 0 ? -10 : 10);
      p(`local ${v}win${wi} = Instance.new("Part")`);
      p(`${v}win${wi}.Name = "Window"`);
      p(`${v}win${wi}.Size = Vector3.new(7, 6, 0.3)`);
      p(`${v}win${wi}.Position = Vector3.new(${wx}, ${windowY}, ${-(ROOM_SIZE / 2) + 0.5})`);
      p(`${v}win${wi}.Anchored = true`);
      p(`${v}win${wi}.Material = Enum.Material.Glass`);
      p(`${v}win${wi}.BrickColor = BrickColor.new("Institutional white")`);
      p(`${v}win${wi}.Transparency = 0.6`);
      p(`${v}win${wi}.Parent = ROOT`);
      // Window light beam
      p(`local ${v}wl${wi} = Instance.new("SpotLight")`);
      p(`${v}wl${wi}.Brightness = 1.5`);
      p(`${v}wl${wi}.Range = 25`);
      p(`${v}wl${wi}.Angle = 60`);
      p(`${v}wl${wi}.Color = Color3.fromRGB(255, 240, 200)`);
      p(`${v}wl${wi}.Face = Enum.NormalId.Back`);
      p(`${v}wl${wi}.Parent = ${v}win${wi}`);
    }

    // Hallway to next room
    if (i < 2) {
      const hx = xBase + ROOM_SIZE / 2 + HALLWAY_LEN / 2;
      p(`local hw${i} = Instance.new("Part")`);
      p(`hw${i}.Name = "Hallway_${i + 1}"`);
      p(`hw${i}.Size = Vector3.new(${HALLWAY_LEN}, 1, 14)`);
      p(`hw${i}.Position = Vector3.new(${hx}, 0, 0)`);
      p(`hw${i}.Anchored = true`);
      p(`hw${i}.Material = Enum.Material.${floorMat}`);
      p(`hw${i}.BrickColor = BrickColor.new("Slate grey")`);
      p(`hw${i}.Parent = ROOT`);
      // Hallway ceiling
      p(`local hw${i}c = Instance.new("Part")`);
      p(`hw${i}c.Size = Vector3.new(${HALLWAY_LEN}, 0.5, 14)`);
      p(`hw${i}c.Position = Vector3.new(${hx}, ${ceilH}, 0)`);
      p(`hw${i}c.Anchored = true`);
      p(`hw${i}c.Material = Enum.Material.SmoothPlastic`);
      p(`hw${i}c.BrickColor = BrickColor.new("White")`);
      p(`hw${i}c.Parent = ROOT`);
      // Hallway walls (top & bottom sides)
      for (const side of [1, -1]) {
        p(`local hw${i}w${side > 0 ? "T" : "B"} = Instance.new("Part")`);
        p(`hw${i}w${side > 0 ? "T" : "B"}.Size = Vector3.new(${HALLWAY_LEN}, ${ceilH}, 1.5)`);
        p(`hw${i}w${side > 0 ? "T" : "B"}.Position = Vector3.new(${hx}, ${ceilH / 2}, ${side * 7.5})`);
        p(`hw${i}w${side > 0 ? "T" : "B"}.Anchored = true`);
        p(`hw${i}w${side > 0 ? "T" : "B"}.Material = Enum.Material.Brick`);
        p(`hw${i}w${side > 0 ? "T" : "B"}.BrickColor = BrickColor.new("${wallCol}")`);
        p(`hw${i}w${side > 0 ? "T" : "B"}.Parent = ROOT`);
      }
      // Hallway light
      p(`local hw${i}l = Instance.new("PointLight")`);
      p(`hw${i}l.Brightness = 1.5; hw${i}l.Range = 18`);
      p(`hw${i}l.Color = Color3.fromRGB(255, 210, 150)`);
      p(`hw${i}l.Parent = hw${i}`);
    }
    p("");
  }

  // Furniture / objects — using matched templates for realistic sizing
  for (let i = 0; i < objects.length; i++) {
    const obj = objects[i];
    const tmpl = matchFurniture(obj);
    const vn = luaVar(obj) + i;
    const ri = i % 3;
    const xBase = ri * (ROOM_SIZE + HALLWAY_LEN);
    const xOff = xBase + ((i % 5) - 2) * 8;
    const zOff = ((i % 2 === 0) ? -1 : 1) * (4 + (i % 4) * 4);

    p(`local ${vn} = Instance.new("Part")`);
    p(`${vn}.Name = "${safe(obj)}"`);
    p(`${vn}.Size = Vector3.new(${tmpl.sx}, ${tmpl.sy}, ${tmpl.sz})`);
    p(`${vn}.Position = Vector3.new(${xOff}, ${tmpl.sy / 2 + 0.5}, ${zOff})`);
    p(`${vn}.Anchored = true`);
    p(`${vn}.Material = Enum.Material.${tmpl.mat}`);
    p(`${vn}.BrickColor = BrickColor.new("${tmpl.col}")`);
    p(`${vn}.Parent = ROOT`);

    // Label on object
    p(`local ${vn}sg = Instance.new("BillboardGui")`);
    p(`${vn}sg.Size = UDim2.new(0, 120, 0, 30)`);
    p(`${vn}sg.StudsOffset = Vector3.new(0, ${tmpl.sy / 2 + 1.5}, 0)`);
    p(`${vn}sg.AlwaysOnTop = false`);
    p(`${vn}sg.Parent = ${vn}`);
    p(`local ${vn}t = Instance.new("TextLabel")`);
    p(`${vn}t.Size = UDim2.new(1, 0, 1, 0)`);
    p(`${vn}t.BackgroundTransparency = 1`);
    p(`${vn}t.Text = "${safe(obj)}"`);
    p(`${vn}t.TextColor3 = Color3.fromRGB(220, 200, 170)`);
    p(`${vn}t.Font = Enum.Font.GothamMedium`);
    p(`${vn}t.TextScaled = true`);
    p(`${vn}t.Parent = ${vn}sg`);

    if (tmpl.light) {
      p(`local ${vn}lt = Instance.new("PointLight")`);
      p(`${vn}lt.Brightness = 1.8; ${vn}lt.Range = 14`);
      p(`${vn}lt.Color = Color3.fromRGB(255, 220, 160)`);
      p(`${vn}lt.Parent = ${vn}`);
    }
  }
  if (objects.length > 0) p("");

  // NPC anchor parts — humanoid-shaped with billboard name
  for (let i = 0; i < 3; i++) {
    const person = people[i] || {};
    const anchor = person.npcAnchorName || NPC_ANCHORS[i];
    const label = safe(person.name || person.role || "Someone");
    const ri = i;
    const xBase = ri * (ROOM_SIZE + HALLWAY_LEN);
    const npcX = xBase + 12;
    const npcZ = 12;

    // Body
    p(`local ${anchor} = Instance.new("Part")`);
    p(`${anchor}.Name = "${anchor}"`);
    p(`${anchor}.Size = Vector3.new(3, 5, 2)`);
    p(`${anchor}.Position = Vector3.new(${npcX}, 3, ${npcZ})`);
    p(`${anchor}.Anchored = true`);
    p(`${anchor}.Material = Enum.Material.SmoothPlastic`);
    p(`${anchor}.BrickColor = BrickColor.new("Bright blue")`);
    p(`${anchor}.Shape = Enum.PartType.Block`);
    p(`${anchor}.Parent = ROOT`);

    // Head
    p(`local ${anchor}h = Instance.new("Part")`);
    p(`${anchor}h.Name = "${anchor}_Head"`);
    p(`${anchor}h.Size = Vector3.new(2, 2, 2)`);
    p(`${anchor}h.Position = Vector3.new(${npcX}, 6.5, ${npcZ})`);
    p(`${anchor}h.Anchored = true`);
    p(`${anchor}h.Material = Enum.Material.SmoothPlastic`);
    p(`${anchor}h.BrickColor = BrickColor.new("Nougat")`);
    p(`${anchor}h.Shape = Enum.PartType.Ball`);
    p(`${anchor}h.Parent = ROOT`);

    // Name billboard above head
    p(`local ${anchor}bb = Instance.new("BillboardGui")`);
    p(`${anchor}bb.Size = UDim2.new(0, 160, 0, 40)`);
    p(`${anchor}bb.StudsOffset = Vector3.new(0, 3, 0)`);
    p(`${anchor}bb.AlwaysOnTop = true`);
    p(`${anchor}bb.Parent = ${anchor}h`);
    p(`local ${anchor}nm = Instance.new("TextLabel")`);
    p(`${anchor}nm.Size = UDim2.new(1, 0, 1, 0)`);
    p(`${anchor}nm.BackgroundColor3 = Color3.fromRGB(20, 22, 35)`);
    p(`${anchor}nm.BackgroundTransparency = 0.3`);
    p(`${anchor}nm.Text = "${label}"`);
    p(`${anchor}nm.TextColor3 = Color3.fromRGB(255, 220, 100)`);
    p(`${anchor}nm.Font = Enum.Font.GothamBold`);
    p(`${anchor}nm.TextScaled = true`);
    p(`${anchor}nm.Parent = ${anchor}bb`);

    // ProximityPrompt
    p(`local ${anchor}pp = Instance.new("ProximityPrompt")`);
    p(`${anchor}pp.ActionText = "Talk to ${label}"`);
    p(`${anchor}pp.ObjectText = "${label}"`);
    p(`${anchor}pp.MaxActivationDistance = 14`);
    p(`${anchor}pp.HoldDuration = 0`);
    p(`${anchor}pp.RequiresLineOfSight = false`);
    p(`${anchor}pp.KeyboardKeyCode = Enum.KeyCode.E`);
    p(`${anchor}pp.Parent = ${anchor}`);
    p(`local ${anchor}tag = Instance.new("StringValue")`);
    p(`${anchor}tag.Name = "NPCName"; ${anchor}tag.Value = "${anchor}"`);
    p(`${anchor}tag.Parent = ${anchor}pp`);

    // Glow under NPC
    p(`local ${anchor}gl = Instance.new("Part")`);
    p(`${anchor}gl.Size = Vector3.new(5, 0.2, 5)`);
    p(`${anchor}gl.Position = Vector3.new(${npcX}, 0.6, ${npcZ})`);
    p(`${anchor}gl.Anchored = true`);
    p(`${anchor}gl.Material = Enum.Material.Neon`);
    p(`${anchor}gl.BrickColor = BrickColor.new("Cyan")`);
    p(`${anchor}gl.Transparency = 0.5`);
    p(`${anchor}gl.Shape = Enum.PartType.Cylinder`);
    p(`${anchor}gl.Parent = ROOT`);
    p("");
  }

  // Clue trigger objects — distinctive with glowing accent
  for (let i = 0; i < 3; i++) {
    const cn = CLUE_OBJECTS[i];
    const ri = i;
    const xBase = ri * (ROOM_SIZE + HALLWAY_LEN);
    const readableLabel = cn.replace(/([A-Z])/g, " $1").trim();
    const clueZ = -14;

    p(`local ${cn} = Instance.new("Part")`);
    p(`${cn}.Name = "${cn}"`);
    p(`${cn}.Size = Vector3.new(6, 7, 2)`);
    p(`${cn}.Position = Vector3.new(${xBase - 10}, 4, ${clueZ})`);
    p(`${cn}.Anchored = true`);
    p(`${cn}.Material = Enum.Material.WoodPlanks`);
    p(`${cn}.BrickColor = BrickColor.new("${CLUE_COLORS[i]}")`);
    p(`${cn}.Parent = ROOT`);

    // Glowing accent strip
    p(`local ${cn}glow = Instance.new("Part")`);
    p(`${cn}glow.Size = Vector3.new(6.2, 0.5, 2.2)`);
    p(`${cn}glow.Position = Vector3.new(${xBase - 10}, 7.8, ${clueZ})`);
    p(`${cn}glow.Anchored = true`);
    p(`${cn}glow.Material = Enum.Material.Neon`);
    p(`${cn}glow.BrickColor = BrickColor.new("Deep orange")`);
    p(`${cn}glow.Parent = ROOT`);

    // Label billboard
    p(`local ${cn}bb = Instance.new("BillboardGui")`);
    p(`${cn}bb.Size = UDim2.new(0, 140, 0, 35)`);
    p(`${cn}bb.StudsOffset = Vector3.new(0, 5, 0)`);
    p(`${cn}bb.AlwaysOnTop = false`);
    p(`${cn}bb.Parent = ${cn}`);
    p(`local ${cn}lbl = Instance.new("TextLabel")`);
    p(`${cn}lbl.Size = UDim2.new(1, 0, 1, 0)`);
    p(`${cn}lbl.BackgroundTransparency = 1`);
    p(`${cn}lbl.Text = "${readableLabel}"`);
    p(`${cn}lbl.TextColor3 = Color3.fromRGB(251, 191, 36)`);
    p(`${cn}lbl.Font = Enum.Font.GothamBold`);
    p(`${cn}lbl.TextScaled = true`);
    p(`${cn}lbl.Parent = ${cn}bb`);

    // ProximityPrompt
    p(`local ${cn}pp = Instance.new("ProximityPrompt")`);
    p(`${cn}pp.ActionText = "Examine"`);
    p(`${cn}pp.ObjectText = "${readableLabel}"`);
    p(`${cn}pp.MaxActivationDistance = 12`);
    p(`${cn}pp.HoldDuration = 0`);
    p(`${cn}pp.RequiresLineOfSight = false`);
    p(`${cn}pp.Parent = ${cn}`);
    p("");
  }

  // Decorative outdoor elements around the building
  const treePositions = [
    [-40, 0, -50], [60, 0, -55], [160, 0, -45],
    [-35, 0, 50], [70, 0, 55], [155, 0, 50],
    [-55, 0, 0], [180, 0, 0]
  ];
  for (let ti = 0; ti < treePositions.length; ti++) {
    const [tx, , tz] = treePositions[ti];
    // Trunk
    p(`local tree${ti} = Instance.new("Part")`);
    p(`tree${ti}.Size = Vector3.new(2, 12, 2)`);
    p(`tree${ti}.Position = Vector3.new(${tx}, 6, ${tz})`);
    p(`tree${ti}.Anchored = true`);
    p(`tree${ti}.Material = Enum.Material.WoodPlanks`);
    p(`tree${ti}.BrickColor = BrickColor.new("Reddish brown")`);
    p(`tree${ti}.Shape = Enum.PartType.Cylinder`);
    p(`tree${ti}.Parent = ROOT`);
    // Canopy
    p(`local leaf${ti} = Instance.new("Part")`);
    p(`leaf${ti}.Size = Vector3.new(10, 8, 10)`);
    p(`leaf${ti}.Position = Vector3.new(${tx}, 14, ${tz})`);
    p(`leaf${ti}.Anchored = true`);
    p(`leaf${ti}.Material = Enum.Material.Grass`);
    p(`leaf${ti}.BrickColor = BrickColor.new("Forest green")`);
    p(`leaf${ti}.Shape = Enum.PartType.Ball`);
    p(`leaf${ti}.Parent = ROOT`);
  }
  p("");

  // Spawn point near first room entrance
  p('local spawn = Instance.new("SpawnLocation")');
  p('spawn.Size = Vector3.new(6, 1, 6)');
  p('spawn.Position = Vector3.new(-8, 0.5, 0)');
  p('spawn.Anchored = true');
  p('spawn.CanCollide = false');
  p('spawn.Transparency = 1');
  p('spawn.Parent = ROOT');
  p("");

  const roomNames = rooms.map((r) => safe(r.name)).join(", ");
  p(`-- Rooms: ${roomNames}`);
  p(`print("[MemoryQuest] World built: ${roomNames} | ${objects.length} objects | 3 NPCs | 3 clues")`);

  return L.join("\n");
}

module.exports = { buildLuaFromScene };
