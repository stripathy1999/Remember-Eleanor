local HttpService = game:GetService("HttpService")
local Players = game:GetService("Players")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Config = require(ReplicatedStorage:WaitForChild("GameConfig"))
local RemoteEvents = ReplicatedStorage:WaitForChild("RemoteEvents")

local ClientLog = RemoteEvents:FindFirstChild("ClientLog")
if not ClientLog then
	ClientLog = Instance.new("RemoteEvent")
	ClientLog.Name = "ClientLog"
	ClientLog.Parent = RemoteEvents
end

local function postLog(payload)
	local ok, err = pcall(function()
		HttpService:PostAsync(
			Config.ENDPOINTS.log_event,
			HttpService:JSONEncode(payload),
			Enum.HttpContentType.ApplicationJson
		)
	end)
	if not ok then
		warn("[SessionLogger] Could not POST log event:", err)
	end
end

ClientLog.OnServerEvent:Connect(function(player, eventType, data)
	postLog({
		userId = tostring(player.UserId),
		memoryId = "demo_001",
		eventType = eventType or "client_event",
		data = data or {},
		timestamp = os.time(),
	})
end)

game:BindToClose(function()
	for _, player in ipairs(Players:GetPlayers()) do
		postLog({
			userId = tostring(player.UserId),
			memoryId = "demo_001",
			eventType = "server_shutdown",
			data = { name = player.Name },
			timestamp = os.time(),
		})
	end
end)
