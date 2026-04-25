local HttpService = game:GetService("HttpService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Config = require(ReplicatedStorage:WaitForChild("GameConfig"))

local POLL_URL = Config.BACKEND_URL .. "/roblox/poll-lua/" .. (game.PlaceId ~= 0 and tostring(game.PlaceId) or "default")
local POLL_INTERVAL = 5

while true do
	local ok, response = pcall(function()
		return HttpService:GetAsync(POLL_URL)
	end)

	if ok and response then
		local success, data = pcall(function()
			return HttpService:JSONDecode(response)
		end)

		if success and data and data.hasCode and data.luaCode then
			print("[LuaPoller] Received new Lua code from backend, executing...")

			local execOk, execErr = pcall(function()
				local fn = loadstring(data.luaCode)
				if fn then
					fn()
				else
					warn("[LuaPoller] loadstring returned nil — code may have syntax errors")
				end
			end)

			if execOk then
				print("[LuaPoller] Lua code executed successfully")
			else
				warn("[LuaPoller] Execution error:", execErr)
			end
		end
	end

	task.wait(POLL_INTERVAL)
end
