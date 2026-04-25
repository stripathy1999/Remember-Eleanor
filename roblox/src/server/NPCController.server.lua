local ReplicatedStorage = game:GetService("ReplicatedStorage")
local Config = require(ReplicatedStorage:WaitForChild("GameConfig"))

local function ensurePrompt(anchorName)
	local anchor = workspace:FindFirstChild(anchorName, true)
	if not anchor or not anchor:IsA("BasePart") then
		warn("[NPCController] Missing NPC anchor part:", anchorName)
		return
	end

	local prompt = anchor:FindFirstChildOfClass("ProximityPrompt")
	if not prompt then
		prompt = Instance.new("ProximityPrompt")
		prompt.Name = "TalkPrompt"
		prompt.ActionText = "Talk"
		prompt.ObjectText = anchorName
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
	npcTag.Value = anchorName
end

for _, anchorName in ipairs(Config.NPC_ANCHORS) do
	ensurePrompt(anchorName)
end
