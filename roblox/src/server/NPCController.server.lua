local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Workspace = game:GetService("Workspace")

local Config = require(ReplicatedStorage:WaitForChild("GameConfig"))

local anchorSet = {}
for _, anchorName in ipairs(Config.NPC_ANCHORS) do
	anchorSet[anchorName] = true
end

local wired = {}

local function ensurePrompt(anchor)
	if not anchor or not anchor:IsA("BasePart") then
		return
	end
	if not anchorSet[anchor.Name] then
		return
	end
	if wired[anchor] then
		return
	end
	wired[anchor] = true

	local prompt = anchor:FindFirstChildOfClass("ProximityPrompt")
	if not prompt then
		prompt = Instance.new("ProximityPrompt")
		prompt.Name = "TalkPrompt"
		prompt.ActionText = "Talk"
		prompt.ObjectText = anchor.Name
		prompt.KeyboardKeyCode = Enum.KeyCode.E
		prompt.RequiresLineOfSight = false
		prompt.MaxActivationDistance = 10
		prompt.HoldDuration = 0
		prompt.Parent = anchor
	end

	local npcTag = prompt:FindFirstChild("NPCName")
	if not npcTag then
		npcTag = Instance.new("StringValue")
		npcTag.Name = "NPCName"
		npcTag.Parent = prompt
	end
	npcTag.Value = anchor.Name
end

-- NPC anchor parts are spawned by Member A's Execute Luau call after the
-- world is generated, which often happens after this script runs. Bind to
-- DescendantAdded so we attach prompts whenever the world appears.
for _, descendant in ipairs(Workspace:GetDescendants()) do
	ensurePrompt(descendant)
end
Workspace.DescendantAdded:Connect(ensurePrompt)
