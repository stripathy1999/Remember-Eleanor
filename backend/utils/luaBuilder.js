// Deterministic Lua code builder — converts scene JSON to Roblox Luau instantly
// Replaces the slow LLM-based Lua generation (~40-60s → 0ms)

const FLOOR_MATERIALS = {
  "worn linoleum": "SmoothPlastic",
  "wood planks": "WoodPlanks",
  "concrete": "Concrete",
  "terracotta tile": "Slate",
  "marble": "SmoothPlastic",
  "dirt": "Slate"
};

const WALL_COLORS = {
  cream: "Cashmere",
  "pale yellow": "Cool yellow",
  "institutional green": "Sage green",
  white: "White",
  beige: "Cashmere",
  grey: "Slate grey"
};

const CEIL_HEIGHTS = {
  low: 10,
  medium: 14,
  high: 20,
  "very high cathedral": 28
};

const ROOM_SIZE = 40;
const HALLWAY_LEN = 12;
const NPC_ANCHORS = ["LibrarianSpot", "TeacherSpot", "FriendSpot"];
const CLUE_OBJECTS = ["NoticeBoard", "CardCatalog", "TrophyCabinet"];
const CLUE_COLORS = ["Dark orange", "Reddish brown", "Nougat"];

function safe(str) {
  return String(str || "").replace(/[^a-zA-Z0-9_ ]/g, "").slice(0, 30);
}

function luaVar(str) {
  return String(str || "obj").replace(/[^a-zA-Z0-9_]/g, "").slice(0, 20) || "obj";
}

function buildLuaFromScene(scene) {
  const L = [];
  const p = (line) => L.push(line);

  const rooms = (scene.rooms || [{ name: "Main Hall", description: "" }]).slice(0, 3);
  while (rooms.length < 3) rooms.push({ name: `Room ${rooms.length + 1}`, description: "" });

  const floorMat = FLOOR_MATERIALS[scene.floorMaterial] || "SmoothPlastic";
  const wallCol = WALL_COLORS[scene.wallColor] || "Cashmere";
  const ceilH = CEIL_HEIGHTS[scene.ceilingHeight] || 14;
  const people = (scene.people || []).slice(0, 3);
  const objects = (scene.objects || []).slice(0, 10);

  // Cleanup + root model
  p('if workspace:FindFirstChild("MemoryQuest_Scene") then workspace.MemoryQuest_Scene:Destroy() end');
  p('local ROOT = Instance.new("Model"); ROOT.Name = "MemoryQuest_Scene"; ROOT.Parent = workspace');
  p("");

  // Lighting
  p("game.Lighting.Brightness = 0.35");
  p("game.Lighting.Ambient = Color3.fromRGB(70, 55, 35)");
  p("game.Lighting.OutdoorAmbient = Color3.fromRGB(50, 40, 28)");
  p("game.Lighting.ClockTime = 14");
  p("");

  // Build rooms
  for (let i = 0; i < 3; i++) {
    const room = rooms[i];
    const v = `r${i}`;
    const xBase = i * (ROOM_SIZE + HALLWAY_LEN);

    p(`-- Room ${i + 1}: ${safe(room.name)}`);

    // Floor
    p(`local ${v}f = Instance.new("Part")`);
    p(`${v}f.Name = "${safe(room.name)}_Floor"`);
    p(`${v}f.Size = Vector3.new(${ROOM_SIZE}, 1, ${ROOM_SIZE})`);
    p(`${v}f.Position = Vector3.new(${xBase}, 0, 0)`);
    p(`${v}f.Anchored = true`);
    p(`${v}f.Material = Enum.Material.${floorMat}`);
    p(`${v}f.BrickColor = BrickColor.new("Nougat")`);
    p(`${v}f.Parent = ROOT`);

    // PointLight
    p(`local ${v}pl = Instance.new("PointLight")`);
    p(`${v}pl.Brightness = 2.5; ${v}pl.Range = 22`);
    p(`${v}pl.Color = Color3.fromRGB(255, 210, 150)`);
    p(`${v}pl.Parent = ${v}f`);

    // Walls — back, front, left (skip if hallway from prev room), right (skip if hallway to next room)
    const walls = [
      { tag: "B", sx: ROOM_SIZE, sy: ceilH, sz: 1, px: xBase, py: ceilH / 2, pz: -(ROOM_SIZE / 2) },
      { tag: "F", sx: ROOM_SIZE, sy: ceilH, sz: 1, px: xBase, py: ceilH / 2, pz: ROOM_SIZE / 2 }
    ];
    if (i === 0) {
      walls.push({ tag: "L", sx: 1, sy: ceilH, sz: ROOM_SIZE, px: xBase - ROOM_SIZE / 2, py: ceilH / 2, pz: 0 });
    }
    if (i === 2) {
      walls.push({ tag: "R", sx: 1, sy: ceilH, sz: ROOM_SIZE, px: xBase + ROOM_SIZE / 2, py: ceilH / 2, pz: 0 });
    }

    for (const w of walls) {
      p(`local ${v}w${w.tag} = Instance.new("Part")`);
      p(`${v}w${w.tag}.Size = Vector3.new(${w.sx}, ${w.sy}, ${w.sz})`);
      p(`${v}w${w.tag}.Position = Vector3.new(${w.px}, ${w.py}, ${w.pz})`);
      p(`${v}w${w.tag}.Anchored = true`);
      p(`${v}w${w.tag}.Material = Enum.Material.SmoothPlastic`);
      p(`${v}w${w.tag}.BrickColor = BrickColor.new("${wallCol}")`);
      p(`${v}w${w.tag}.Parent = ROOT`);
    }

    // Hallway to next room
    if (i < 2) {
      p(`local hw${i} = Instance.new("Part")`);
      p(`hw${i}.Name = "Hallway_${i + 1}"`);
      p(`hw${i}.Size = Vector3.new(${HALLWAY_LEN}, 1, 12)`);
      p(`hw${i}.Position = Vector3.new(${xBase + ROOM_SIZE / 2 + HALLWAY_LEN / 2}, 0, 0)`);
      p(`hw${i}.Anchored = true`);
      p(`hw${i}.Material = Enum.Material.${floorMat}`);
      p(`hw${i}.BrickColor = BrickColor.new("Slate grey")`);
      p(`hw${i}.Parent = ROOT`);
    }
    p("");
  }

  // Objects as furniture parts
  for (let i = 0; i < objects.length; i++) {
    const obj = objects[i];
    const vn = luaVar(obj) + i;
    const ri = i % 3;
    const xBase = ri * (ROOM_SIZE + HALLWAY_LEN);
    const xOff = xBase + ((i % 4) - 2) * 7;
    const zOff = ((i % 2 === 0) ? -1 : 1) * (5 + (i % 5) * 3);

    p(`local ${vn} = Instance.new("Part")`);
    p(`${vn}.Name = "${safe(obj)}"`);
    p(`${vn}.Size = Vector3.new(4, ${2 + (i % 3) * 2}, 4)`);
    p(`${vn}.Position = Vector3.new(${xOff}, ${1 + (i % 3)}, ${zOff})`);
    p(`${vn}.Anchored = true`);
    p(`${vn}.Material = Enum.Material.WoodPlanks`);
    p(`${vn}.BrickColor = BrickColor.new("Reddish brown")`);
    p(`${vn}.Parent = ROOT`);
  }
  if (objects.length > 0) p("");

  // NPC anchor parts — one per room
  for (let i = 0; i < 3; i++) {
    const person = people[i] || {};
    const anchor = person.npcAnchorName || NPC_ANCHORS[i];
    const label = safe(person.name || person.role || "Someone");
    const ri = i;
    const xBase = ri * (ROOM_SIZE + HALLWAY_LEN);

    p(`local ${anchor} = Instance.new("Part")`);
    p(`${anchor}.Name = "${anchor}"`);
    p(`${anchor}.Size = Vector3.new(3, 7, 2)`);
    p(`${anchor}.Position = Vector3.new(${xBase + 10}, 4, 10)`);
    p(`${anchor}.Anchored = true`);
    p(`${anchor}.Material = Enum.Material.SmoothPlastic`);
    p(`${anchor}.BrickColor = BrickColor.new("Dark orange")`);
    p(`${anchor}.Parent = ROOT`);
    p(`local ${anchor}pp = Instance.new("ProximityPrompt")`);
    p(`${anchor}pp.ActionText = "Talk"`);
    p(`${anchor}pp.ObjectText = "${label}"`);
    p(`${anchor}pp.MaxActivationDistance = 12`);
    p(`${anchor}pp.HoldDuration = 0`);
    p(`${anchor}pp.RequiresLineOfSight = false`);
    p(`${anchor}pp.Parent = ${anchor}`);
    p(`local ${anchor}tag = Instance.new("StringValue")`);
    p(`${anchor}tag.Name = "NPCName"; ${anchor}tag.Value = "${anchor}"`);
    p(`${anchor}tag.Parent = ${anchor}pp`);
    p("");
  }

  // Clue trigger objects — one per room
  for (let i = 0; i < 3; i++) {
    const cn = CLUE_OBJECTS[i];
    const ri = i;
    const xBase = ri * (ROOM_SIZE + HALLWAY_LEN);
    const readableLabel = cn.replace(/([A-Z])/g, " $1").trim();

    p(`local ${cn} = Instance.new("Part")`);
    p(`${cn}.Name = "${cn}"`);
    p(`${cn}.Size = Vector3.new(5, 6, 2)`);
    p(`${cn}.Position = Vector3.new(${xBase - 8}, 3.5, -10)`);
    p(`${cn}.Anchored = true`);
    p(`${cn}.Material = Enum.Material.WoodPlanks`);
    p(`${cn}.BrickColor = BrickColor.new("${CLUE_COLORS[i]}")`);
    p(`${cn}.Parent = ROOT`);
    p(`local ${cn}pp = Instance.new("ProximityPrompt")`);
    p(`${cn}pp.ActionText = "Examine"`);
    p(`${cn}pp.ObjectText = "${readableLabel}"`);
    p(`${cn}pp.MaxActivationDistance = 10`);
    p(`${cn}pp.HoldDuration = 0`);
    p(`${cn}pp.RequiresLineOfSight = false`);
    p(`${cn}pp.Parent = ${cn}`);
    p("");
  }

  const roomNames = rooms.map((r) => safe(r.name)).join(", ");
  p(`-- Rooms: ${roomNames}`);
  p(`print("[MemoryQuest] World built: ${roomNames}")`);

  return L.join("\n");
}

module.exports = { buildLuaFromScene };
