local HttpService = game:GetService("HttpService")
local ReplicatedStorage = game:GetService("ReplicatedStorage")

local Config = require(ReplicatedStorage:WaitForChild("GameConfig"))

local POLL_URL = Config.BACKEND_URL .. "/roblox/poll-lua/default"
local POLL_INTERVAL = 5

print("[LuaPoller] Started — polling", POLL_URL, "every", POLL_INTERVAL, "seconds")

local pollCount = 0
while true do
	pollCount += 1
	local ok, response = pcall(function()
		return HttpService:GetAsync(POLL_URL)
	end)

	if not ok then
		if pollCount % 6 == 1 then
			warn("[LuaPoller] Poll failed:", response)
		end
	elseif response then
		local success, data = pcall(function()
			return HttpService:JSONDecode(response)
		end)

		if success and data and data.hasCode and data.luaCode then
			print("[LuaPoller] Received new Lua code from backend! Executing", #data.luaCode, "chars...")

			local execOk, execErr = pcall(function()
				local fn = loadstring(data.luaCode)
				if fn then
					fn()
				else
					warn("[LuaPoller] loadstring returned nil — code may have syntax errors")
				end
			end)

			if execOk then
				print("[LuaPoller] World built successfully!")
			else
				warn("[LuaPoller] Execution error:", execErr)
			end
		elseif pollCount % 6 == 1 then
			print("[LuaPoller] Waiting for new world... (poll #" .. pollCount .. ")")
		end
	end

	task.wait(POLL_INTERVAL)
end
