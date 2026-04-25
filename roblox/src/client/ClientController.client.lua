local Players = game:GetService("Players")
local ProximityPromptService = game:GetService("ProximityPromptService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")
local SoundService = game:GetService("SoundService")
local UIS = game:GetService("UserInputService")

local Config = require(ReplicatedStorage:WaitForChild("GameConfig"))
local RemoteEvents = ReplicatedStorage:WaitForChild("RemoteEvents")

local TalkToNPC = RemoteEvents:WaitForChild("TalkToNPC")
local ClueFound = RemoteEvents:WaitForChild("ClueFound")
local GameState = RemoteEvents:WaitForChild("GameState")
local ClientLog = RemoteEvents:WaitForChild("ClientLog")

local player = Players.LocalPlayer
local playerGui = player:WaitForChild("PlayerGui")
local dialogueUI = playerGui:WaitForChild("DialogueUI")
local dialogueFrame = dialogueUI:WaitForChild("DialogueFrame")
local npcNameLabel = dialogueFrame:WaitForChild("NPCName")
local npcTextLabel = dialogueFrame:WaitForChild("NPCText")
local playerInput = dialogueFrame:WaitForChild("PlayerInput")
local sendButton = dialogueFrame:WaitForChild("SendButton")
local closeButton = dialogueFrame:WaitForChild("CloseButton")
local clueFrame = dialogueUI:WaitForChild("ClueFrame")
local clueText = clueFrame:WaitForChild("ClueText")

local currentNPC = nil
local completedClues = {}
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

task.wait(4)
showClue("Someone in this school always knew where every book was. Find them.")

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
		npcSound.SoundId = data.audioUrl
		npcSound:Play()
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

local function setupClueTouch(objectName, clueId)
	local object = workspace:FindFirstChild(objectName, true)
	if not object then
		warn("[ClientController] Missing clue object:", objectName)
		return
	end

	local touchConnection
	touchConnection = object.Touched:Connect(function(hit)
		if completedClues[clueId] then
			return
		end

		local character = player.Character
		if character and hit:IsDescendantOf(character) then
			completedClues[clueId] = true
			ClueFound:FireServer(clueId, objectName)
			emitClientLog("clue_touch", { clueId = clueId, object = objectName })
			if touchConnection then
				touchConnection:Disconnect()
			end
		end
	end)
end

setupClueTouch("NoticeBoard", 1)
setupClueTouch("CardCatalog", 2)
setupClueTouch("TrophyCabinet", 3)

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
