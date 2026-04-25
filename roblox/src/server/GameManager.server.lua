local HttpService = game:GetService("HttpService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Config = require(ReplicatedStorage:WaitForChild("GameConfig"))
local RemoteEvents = ReplicatedStorage:WaitForChild("RemoteEvents")

local function getOrCreateRemote(name, className)
	local remote = RemoteEvents:FindFirstChild(name)
	if remote then
		return remote
	end

	local created = Instance.new(className)
	created.Name = name
	created.Parent = RemoteEvents
	return created
end

local TalkToNPC = getOrCreateRemote("TalkToNPC", "RemoteEvent")
local ClueFound = getOrCreateRemote("ClueFound", "RemoteEvent")
local GameState = getOrCreateRemote("GameState", "RemoteEvent")

local playerState = {} -- [userId] = { currentClue = number, memoryId = string }

local function safePost(endpoint, payload)
	local ok, response = pcall(function()
		return HttpService:PostAsync(
			endpoint,
			HttpService:JSONEncode(payload),
			Enum.HttpContentType.ApplicationJson
		)
	end)
	if not ok then
		warn(string.format(
			"[GameManager] HTTP POST failed for %s: %s. " ..
			"Check Game Settings > Allow HTTP Requests and BACKEND_URL in GameConfig.lua.",
			endpoint, tostring(response)
		))
	end
	return ok, response
end

local function decodeJson(raw)
	if not raw or raw == "" then
		return nil
	end
	local ok, data = pcall(function()
		return HttpService:JSONDecode(raw)
	end)
	return ok and data or nil
end

local function logEvent(userId, memoryId, eventType, data)
	safePost(Config.ENDPOINTS.log_event, {
		userId = tostring(userId),
		memoryId = memoryId,
		eventType = eventType,
		data = data or {},
		timestamp = os.time(),
	})
end

Players.PlayerAdded:Connect(function(player)
	local state = {
		currentClue = 1,
		memoryId = "demo_001",
	}
	playerState[player.UserId] = state

	logEvent(player.UserId, state.memoryId, "player_joined", { name = player.Name })
	GameState:FireClient(player, { clue = 1, total = 3 })
end)

Players.PlayerRemoving:Connect(function(player)
	playerState[player.UserId] = nil
end)

ClueFound.OnServerEvent:Connect(function(player, clueId, objectName)
	local state = playerState[player.UserId]
	if not state or clueId ~= state.currentClue then
		return
	end

	logEvent(player.UserId, state.memoryId, "clue_found", {
		clueId = clueId,
		object = objectName,
	})

	state.currentClue += 1
	if state.currentClue > 3 then
		logEvent(player.UserId, state.memoryId, "hunt_complete", {})
		ClueFound:FireClient(player, { huntComplete = true })
		return
	end

	local ok, response = safePost(Config.ENDPOINTS.get_clue, {
		memoryId = state.memoryId,
		clueId = state.currentClue,
	})
	if not ok then
		return
	end

	local data = decodeJson(response) or {}
	ClueFound:FireClient(player, {
		clueId = state.currentClue,
		clueText = data.clueText or "Follow the next memory anchor.",
	})
	GameState:FireClient(player, { clue = state.currentClue, total = 3 })
end)

TalkToNPC.OnServerEvent:Connect(function(player, npcAnchorName, playerMessage)
	local state = playerState[player.UserId]
	local npcConfig = Config.NPCS[npcAnchorName]
	if not state or not npcConfig then
		return
	end

	logEvent(player.UserId, state.memoryId, "npc_talked", {
		npc = npcAnchorName,
		message = playerMessage,
	})

	local ok, response = safePost(Config.ENDPOINTS.npc_chat, {
		npcName = npcAnchorName,
		npcPersonality = npcConfig.personality,
		playerMessage = playerMessage,
		memoryId = state.memoryId,
		userId = tostring(player.UserId),
		skip_tts = true,
	})

	if not ok then
		TalkToNPC:FireClient(player, {
			npcName = npcAnchorName,
			reply = "I am so glad you came back. It has been too long.",
			audioUrl = "",
		})
		return
	end

	local data = decodeJson(response) or {}
	TalkToNPC:FireClient(player, {
		npcName = npcAnchorName,
		reply = data.reply or "It's good to see you again.",
		audioUrl = data.audioUrl or "",
	})
end)
