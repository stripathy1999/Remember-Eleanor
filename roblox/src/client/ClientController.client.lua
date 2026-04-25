local Players = game:GetService("Players")
local ProximityPromptService = game:GetService("ProximityPromptService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")
local TweenService = game:GetService("TweenService")
local Workspace = game:GetService("Workspace")

local Config = require(ReplicatedStorage:WaitForChild("GameConfig"))
local RemoteEvents = ReplicatedStorage:WaitForChild("RemoteEvents")

local TalkToNPC = RemoteEvents:WaitForChild("TalkToNPC", 10)
local ClueFound = RemoteEvents:WaitForChild("ClueFound", 10)
local GameState = RemoteEvents:WaitForChild("GameState", 10)
local ClientLog = RemoteEvents:WaitForChild("ClientLog", 10)

if not TalkToNPC or not ClueFound then
	warn("[ClientController] RemoteEvents missing. Aborting.")
	return
end

local player = Players.LocalPlayer
local playerGui = player:WaitForChild("PlayerGui")

-- Build the entire UI programmatically so nothing needs manual Studio setup
local screenGui = Instance.new("ScreenGui")
screenGui.Name = "DialogueUI"
screenGui.ResetOnSpawn = false
screenGui.Parent = playerGui

-- Dialogue Frame (NPC chat panel at bottom of screen)
local dialogueFrame = Instance.new("Frame")
dialogueFrame.Name = "DialogueFrame"
dialogueFrame.Size = UDim2.new(0.5, 0, 0.28, 0)
dialogueFrame.Position = UDim2.new(0.25, 0, 0.68, 0)
dialogueFrame.BackgroundColor3 = Color3.fromRGB(20, 22, 35)
dialogueFrame.BackgroundTransparency = 0.08
dialogueFrame.BorderSizePixel = 0
dialogueFrame.Visible = false
dialogueFrame.Parent = screenGui

local dialogueCorner = Instance.new("UICorner")
dialogueCorner.CornerRadius = UDim.new(0, 12)
dialogueCorner.Parent = dialogueFrame

local npcNameLabel = Instance.new("TextLabel")
npcNameLabel.Name = "NPCName"
npcNameLabel.Size = UDim2.new(1, -20, 0, 28)
npcNameLabel.Position = UDim2.new(0, 10, 0, 8)
npcNameLabel.BackgroundTransparency = 1
npcNameLabel.Font = Enum.Font.GothamBold
npcNameLabel.TextSize = 18
npcNameLabel.TextColor3 = Color3.fromRGB(251, 146, 60)
npcNameLabel.TextXAlignment = Enum.TextXAlignment.Left
npcNameLabel.Text = ""
npcNameLabel.Parent = dialogueFrame

local npcTextLabel = Instance.new("TextLabel")
npcTextLabel.Name = "NPCText"
npcTextLabel.Size = UDim2.new(1, -20, 1, -90)
npcTextLabel.Position = UDim2.new(0, 10, 0, 38)
npcTextLabel.BackgroundTransparency = 1
npcTextLabel.Font = Enum.Font.Gotham
npcTextLabel.TextSize = 15
npcTextLabel.TextColor3 = Color3.fromRGB(200, 210, 235)
npcTextLabel.TextWrapped = true
npcTextLabel.TextXAlignment = Enum.TextXAlignment.Left
npcTextLabel.TextYAlignment = Enum.TextYAlignment.Top
npcTextLabel.Text = "..."
npcTextLabel.Parent = dialogueFrame

local playerInput = Instance.new("TextBox")
playerInput.Name = "PlayerInput"
playerInput.Size = UDim2.new(0.75, -10, 0, 32)
playerInput.Position = UDim2.new(0, 10, 1, -42)
playerInput.BackgroundColor3 = Color3.fromRGB(15, 20, 34)
playerInput.BorderSizePixel = 0
playerInput.Font = Enum.Font.Gotham
playerInput.TextSize = 14
playerInput.TextColor3 = Color3.fromRGB(236, 241, 255)
playerInput.PlaceholderText = "Type a message..."
playerInput.PlaceholderColor3 = Color3.fromRGB(120, 130, 160)
playerInput.Text = ""
playerInput.ClearTextOnFocus = false
playerInput.Parent = dialogueFrame

local inputCorner = Instance.new("UICorner")
inputCorner.CornerRadius = UDim.new(0, 8)
inputCorner.Parent = playerInput

local sendButton = Instance.new("TextButton")
sendButton.Name = "SendButton"
sendButton.Size = UDim2.new(0.15, 0, 0, 32)
sendButton.Position = UDim2.new(0.75, 0, 1, -42)
sendButton.BackgroundColor3 = Color3.fromRGB(59, 130, 246)
sendButton.BorderSizePixel = 0
sendButton.Font = Enum.Font.GothamBold
sendButton.TextSize = 14
sendButton.TextColor3 = Color3.fromRGB(255, 255, 255)
sendButton.Text = "Send"
sendButton.Parent = dialogueFrame

local sendCorner = Instance.new("UICorner")
sendCorner.CornerRadius = UDim.new(0, 8)
sendCorner.Parent = sendButton

local closeButton = Instance.new("TextButton")
closeButton.Name = "CloseButton"
closeButton.Size = UDim2.new(0, 28, 0, 28)
closeButton.Position = UDim2.new(1, -34, 0, 6)
closeButton.BackgroundColor3 = Color3.fromRGB(220, 38, 38)
closeButton.BorderSizePixel = 0
closeButton.Font = Enum.Font.GothamBold
closeButton.TextSize = 16
closeButton.TextColor3 = Color3.fromRGB(255, 255, 255)
closeButton.Text = "X"
closeButton.Parent = dialogueFrame

local closeCorner = Instance.new("UICorner")
closeCorner.CornerRadius = UDim.new(0, 14)
closeCorner.Parent = closeButton

-- Clue Frame (notification at top of screen)
local clueFrame = Instance.new("Frame")
clueFrame.Name = "ClueFrame"
clueFrame.Size = UDim2.new(0.5, 0, 0, 60)
clueFrame.Position = UDim2.new(0.25, 0, 0.05, 0)
clueFrame.BackgroundColor3 = Color3.fromRGB(30, 35, 55)
clueFrame.BackgroundTransparency = 1
clueFrame.BorderSizePixel = 0
clueFrame.Visible = false
clueFrame.Parent = screenGui

local clueCorner = Instance.new("UICorner")
clueCorner.CornerRadius = UDim.new(0, 10)
clueCorner.Parent = clueFrame

local clueText = Instance.new("TextLabel")
clueText.Name = "ClueText"
clueText.Size = UDim2.new(1, -20, 1, 0)
clueText.Position = UDim2.new(0, 10, 0, 0)
clueText.BackgroundTransparency = 1
clueText.Font = Enum.Font.GothamMedium
clueText.TextSize = 16
clueText.TextColor3 = Color3.fromRGB(251, 191, 36)
clueText.TextWrapped = true
clueText.Text = ""
clueText.Parent = clueFrame

-- Game logic
local currentNPC = nil

local function emitClientLog(eventType, data)
	if ClientLog then
		ClientLog:FireServer(eventType, data or {})
	end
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
	if not currentNPC then return end
	local text = playerInput.Text
	if text == "" then return end
	npcTextLabel.Text = "..."
	TalkToNPC:FireServer(currentNPC, text)
	emitClientLog("npc_dialog_sent", { npc = currentNPC, messageLength = #text })
	playerInput.Text = ""
end

-- Show opening clue after a short delay
task.delay(4, function()
	showClue("Someone in this school always knew where every book was. Find them.")
end)

-- NPC ProximityPrompt interaction
ProximityPromptService.PromptTriggered:Connect(function(prompt, triggeredPlayer)
	if triggeredPlayer ~= player then return end
	local npcTag = prompt:FindFirstChild("NPCName")
	if npcTag and npcTag:IsA("StringValue") then
		openNPCDialogue(npcTag.Value)
	end
end)

sendButton.MouseButton1Click:Connect(sendPlayerMessage)
playerInput.FocusLost:Connect(function(enterPressed)
	if enterPressed then sendPlayerMessage() end
end)
closeButton.MouseButton1Click:Connect(function()
	dialogueFrame.Visible = false
	currentNPC = nil
end)

-- Server responses
TalkToNPC.OnClientEvent:Connect(function(data)
	if not data then return end
	if data.reply then
		npcTextLabel.Text = data.reply
	end
end)

ClueFound.OnClientEvent:Connect(function(data)
	if not data then return end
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

if GameState then
	GameState.OnClientEvent:Connect(function(data)
		if data and data.clue and data.total then
			emitClientLog("game_state", { clue = data.clue, total = data.total })
		end
	end)
end

-- Cube 3D mesh loading (replaces placeholder Parts with AI-generated meshes)
local LoadMeshEvent = RemoteEvents:FindFirstChild("LoadMesh") or RemoteEvents:WaitForChild("LoadMesh", 15)
if LoadMeshEvent then
	local GenerationService = game:GetService("GenerationService")

	LoadMeshEvent.OnClientEvent:Connect(function(data)
		if not data or not data.generationId then return end

		local ok, meshPart = pcall(function()
			return GenerationService:LoadGeneratedMeshAsync(data.generationId)
		end)

		if ok and meshPart then
			meshPart.Position = Vector3.new(data.position[1], data.position[2], data.position[3])
			meshPart.Anchored = true
			meshPart.Parent = workspace:FindFirstChild("MemoryQuest_Scene") or workspace

			-- Remove the placeholder Part
			local scene = workspace:FindFirstChild("MemoryQuest_Scene")
			if scene then
				local placeholder = scene:FindFirstChild(data.partName)
				if placeholder and placeholder:IsA("BasePart") then
					placeholder:Destroy()
				end
			end

			print("[ClientController] Loaded Cube 3D mesh for:", data.partName)
		else
			warn("[ClientController] Failed to load mesh for:", data.partName, meshPart)
		end
	end)
end

-- Clue touch detection
local lastTouchAt = {}
local function setupClueTouch(object, objectName, clueId)
	if not object or not object:IsA("BasePart") then return end
	object.Touched:Connect(function(hit)
		local character = player.Character
		if not character or not hit:IsDescendantOf(character) then return end
		local now = os.clock()
		if lastTouchAt[clueId] and now - lastTouchAt[clueId] < 1.5 then return end
		lastTouchAt[clueId] = now
		ClueFound:FireServer(clueId, objectName)
		emitClientLog("clue_touch", { clueId = clueId, object = objectName })
	end)
end

local clueMap = { NoticeBoard = 1, CardCatalog = 2, TrophyCabinet = 3 }
local wired = {}

local function tryWireClue(instance)
	if not instance then return end
	local clueId = clueMap[instance.Name]
	if not clueId or wired[instance] then return end
	if not instance:IsA("BasePart") then return end
	wired[instance] = true
	setupClueTouch(instance, instance.Name, clueId)
end

for _, descendant in ipairs(Workspace:GetDescendants()) do
	tryWireClue(descendant)
end
Workspace.DescendantAdded:Connect(tryWireClue)
