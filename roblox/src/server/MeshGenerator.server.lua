-- MeshGenerator: uses Roblox Cube 3D (GenerationService) to replace placeholder
-- Parts with AI-generated 3D meshes. Runs after the template world is built.

local GenerationService = game:GetService("GenerationService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")

local RemoteEvents = ReplicatedStorage:WaitForChild("RemoteEvents")

local function getOrCreateRemote(name, className)
	local remote = RemoteEvents:FindFirstChild(name)
	if remote then return remote end
	local created = Instance.new(className)
	created.Name = name
	created.Parent = RemoteEvents
	return created
end

local LoadMeshEvent = getOrCreateRemote("LoadMesh", "RemoteEvent")

-- Structural parts we should NOT try to mesh-generate
local SKIP_PATTERNS = {
	"_Floor", "_Ceiling", "_Wall_", "_LightFixture",
	"GroundBase", "Hallway_", "Window", "spawn",
	"LibrarianSpot", "TeacherSpot", "FriendSpot",
	"NoticeBoard", "CardCatalog", "TrophyCabinet",
	"_Head", "_glow"
}

local function shouldSkip(name)
	for _, pat in ipairs(SKIP_PATTERNS) do
		if string.find(name, pat) then return true end
	end
	return false
end

local function getFirstPlayer()
	local players = Players:GetPlayers()
	if #players > 0 then return players[1] end
	return Players.PlayerAdded:Wait()
end

local function generateMeshForPart(part, player)
	local prompt = part.Name
	if not prompt or prompt == "" or #prompt < 2 then return end

	local size = part.Size
	local position = part.Position

	local ok, result = pcall(function()
		local inputs = { Prompt = prompt }
		local options = { SuggestedSize = size }
		return GenerationService:GenerateMeshAsync(inputs, player, options)
	end)

	if not ok then
		warn("[MeshGenerator] GenerateMeshAsync failed for", prompt, ":", result)
		return
	end

	local generationId = result
	if not generationId then
		warn("[MeshGenerator] No generationId returned for", prompt)
		return
	end

	print("[MeshGenerator] Generated mesh for:", prompt, "→", generationId)

	LoadMeshEvent:FireClient(player, {
		generationId = generationId,
		partName = part.Name,
		position = { position.X, position.Y, position.Z },
		size = { size.X, size.Y, size.Z },
	})
end

local function processScene()
	local scene = Workspace:FindFirstChild("MemoryQuest_Scene")
	if not scene then return end

	local player = getFirstPlayer()
	if not player then
		warn("[MeshGenerator] No player found")
		return
	end

	print("[MeshGenerator] Starting Cube 3D mesh generation for scene objects...")

	local count = 0
	for _, child in ipairs(scene:GetChildren()) do
		if child:IsA("BasePart") and not shouldSkip(child.Name) then
			task.spawn(function()
				generateMeshForPart(child, player)
			end)
			count += 1
			task.wait(1.5)
		end
	end

	print("[MeshGenerator] Queued", count, "objects for Cube 3D generation")
end

-- Watch for scene to appear
local function onChildAdded(child)
	if child.Name == "MemoryQuest_Scene" then
		task.delay(3, processScene)
	end
end

if Workspace:FindFirstChild("MemoryQuest_Scene") then
	task.delay(3, processScene)
end

Workspace.ChildAdded:Connect(onChildAdded)

print("[MeshGenerator] Ready — waiting for MemoryQuest_Scene")
