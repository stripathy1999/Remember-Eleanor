local Players = game:GetService("Players")
local ProximityPromptService = game:GetService("ProximityPromptService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")
local SoundService = game:GetService("SoundService")
local UIS = game:GetService("UserInputService")
local Workspace = game:GetService("Workspace")

local Config = require(ReplicatedStorage:WaitForChild("GameConfig"))
local RemoteEvents = ReplicatedStorage:WaitForChild("RemoteEvents")

local TalkToNPC = RemoteEvents:WaitForChild("TalkToNPC")
local ClueFound = RemoteEvents:WaitForChild("ClueFound")
local GameState = RemoteEvents:WaitForChild("GameState")
local ClientLog = RemoteEvents:WaitForChild("ClientLog")

local player = Players.LocalPlayer
local playerGui = player:WaitForChild("PlayerGui")

-- WaitForChild with a timeout so we surface missing UI as a warning
-- instead of hanging the whole script forever.
local function waitWithWarning(parent, name, seconds)
	local child = parent:WaitForChild(name, seconds or 10)
	if not child then
		warn(string.format(
			"[ClientController] Missing UI element '%s' under '%s' after %ds. " ..
			"Build DialogueUI in StarterGui per roblox/README.md.",
			name, parent:GetFullName(), seconds or 10
		))
	end
	return child
end

local dialogueUI = waitWithWarning(playerGui, "DialogueUI")
if not dialogueUI then
	return
end

local dialogueFrame = waitWithWarning(dialogueUI, "DialogueFrame")
local clueFrame = waitWithWarning(dialogueUI, "ClueFrame")
if not dialogueFrame or not clueFrame then
	return
end

local npcNameLabel = waitWithWarning(dialogueFrame, "NPCName")
local npcTextLabel = waitWithWarning(dialogueFrame, "NPCText")
local playerInput = waitWithWarning(dialogueFrame, "PlayerInput")
local sendButton = waitWithWarning(dialogueFrame, "SendButton")
local closeButton = waitWithWarning(dialogueFrame, "CloseButton")
local clueText = waitWithWarning(clueFrame, "ClueText")
if not (npcNameLabel and npcTextLabel and playerInput and sendButton and closeButton and clueText) then
	return
end

local currentNPC = nil
local npcSound = Instance.new("Sound")
npcSound.Name = "NpcVoicePlayback"
npcSound.Parent = SoundService

dialogueFrame.Visible = false
clueFrame.Visible = false

local function emitClientLog(eventType, data)
	ClientLog:FireServer(eventType, data or {})
end

local function showClue(text)
	clueText.Text = text
	clueFrame.BackgroundTransparency = 1
	clueFrame.Visible = true
	TweenService:Create(clueFrame, TweenInfo.new(0.4), { BackgroundTransparency = 0.12 }):Play()

	task.delay(9, function()
		TweenService:Create(clueFrame, TweenInfo.new(0.4), { BackgroundTransparency = 1 }):Play()
		task.wait(0.5)
		clueFrame.Visible = false
	end)
end

local function openNPCDialogue(npcAnchorName)
	currentNPC = npcAnchorName

	local npcDef = Config.NPCS[npcAnchorName]
	npcNameLabel.Text = (npcDef and npcDef.name) or npcAnchorName
	npcTextLabel.Text = "..."
	dialogueFrame.Visible = true
	playerInput:CaptureFocus()

	TalkToNPC:FireServer(npcAnchorName, "Hello!")
	emitClientLog("npc_dialog_open", { npc = npcAnchorName })
end

local function sendPlayerMessage()
	if not currentNPC then
		return
	end
	local text = playerInput.Text
	if text == "" then
		return
	end
	npcTextLabel.Text = "..."
	TalkToNPC:FireServer(currentNPC, text)
	emitClientLog("npc_dialog_sent", { npc = currentNPC, messageLength = #text })
	playerInput.Text = ""
end

-- Show opening clue without blocking the script. Earlier this used a top-level
-- task.wait(4) which delayed every Connect() call below by 4 seconds, so the
-- player could press E and nothing would happen.
task.delay(4, function()
	showClue("Someone in this school always knew where every book was. Find them.")
end)

ProximityPromptService.PromptTriggered:Connect(function(prompt, triggeredPlayer)
	if triggeredPlayer ~= player then
		return
	end

	local npcTag = prompt:FindFirstChild("NPCName")
	if not npcTag or not npcTag:IsA("StringValue") then
		return
	end

	openNPCDialogue(npcTag.Value)
end)

sendButton.MouseButton1Click:Connect(sendPlayerMessage)
playerInput.FocusLost:Connect(function(enterPressed)
	if enterPressed then
		sendPlayerMessage()
	end
end)
closeButton.MouseButton1Click:Connect(function()
	dialogueFrame.Visible = false
	currentNPC = nil
end)

TalkToNPC.OnClientEvent:Connect(function(data)
	if not data then
		return
	end

	if data.reply then
		npcTextLabel.Text = data.reply
	end

	if data.audioUrl and data.audioUrl ~= "" then
		-- Sound.SoundId only accepts rbxassetid:// in production; arbitrary
		-- HTTPS Cloudinary URLs will warn and not play. Wrap so the script
		-- never crashes if Roblox refuses the URL.
		local ok, err = pcall(function()
			npcSound.SoundId = data.audioUrl
			npcSound:Play()
		end)
		if not ok then
			warn("[ClientController] Could not play NPC audio:", err)
		end
	end
end)

ClueFound.OnClientEvent:Connect(function(data)
	if not data then
		return
	end

	if data.huntComplete then
		dialogueFrame.Visible = false
		showClue("You have relived this memory. Your journal is being written...")
		emitClientLog("hunt_complete_client", {})
		return
	end

	if data.clueText then
		showClue("Clue: " .. data.clueText)
	end
end)

GameState.OnClientEvent:Connect(function(data)
	if data and data.clue and data.total then
		emitClientLog("game_state", { clue = data.clue, total = data.total })
	end
end)

-- Throttled clue trigger. We do NOT disconnect after the first touch because
-- the server enforces strict clue ordering and may reject an out-of-order
-- touch; the player must be able to revisit the part later.
local lastTouchAt = {}
local function setupClueTouch(object, objectName, clueId)
	if not object or not object:IsA("BasePart") then
		return
	end

	object.Touched:Connect(function(hit)
		local character = player.Character
		if not character or not hit:IsDescendantOf(character) then
			return
		end

		local now = os.clock()
		if lastTouchAt[clueId] and now - lastTouchAt[clueId] < 1.5 then
			return
		end
		lastTouchAt[clueId] = now

		ClueFound:FireServer(clueId, objectName)
		emitClientLog("clue_touch", { clueId = clueId, object = objectName })
	end)
end

-- Clue parts (NoticeBoard, CardCatalog, TrophyCabinet) are spawned by Member
-- A's Execute Luau call AFTER the player joins, so we must look for them
-- continuously, not just once at script start.
local clueMap = {
	NoticeBoard = 1,
	CardCatalog = 2,
	TrophyCabinet = 3,
}
local wired = {}

local function tryWireClue(instance)
	if not instance then
		return
	end
	local clueId = clueMap[instance.Name]
	if not clueId or wired[instance] then
		return
	end
	if not instance:IsA("BasePart") then
		return
	end
	wired[instance] = true
	setupClueTouch(instance, instance.Name, clueId)
end

for _, descendant in ipairs(Workspace:GetDescendants()) do
	tryWireClue(descendant)
end
Workspace.DescendantAdded:Connect(tryWireClue)

UIS.InputBegan:Connect(function(input, processed)
	if processed then
		return
	end

	if input.KeyCode == Enum.KeyCode.L then
		openNPCDialogue("LibrarianSpot")
	elseif input.KeyCode == Enum.KeyCode.T then
		openNPCDialogue("TeacherSpot")
	elseif input.KeyCode == Enum.KeyCode.F then
		openNPCDialogue("FriendSpot")
	elseif input.KeyCode == Enum.KeyCode.Escape then
		dialogueFrame.Visible = false
		currentNPC = nil
	end
end)
