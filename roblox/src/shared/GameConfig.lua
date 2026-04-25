local Config = {}

-- Update this as soon as Member A shares the deployed Vultr host.
Config.BACKEND_URL = "http://104.238.140.128:3000"

Config.ENDPOINTS = {
	npc_chat = Config.BACKEND_URL .. "/npc/chat",
	log_event = Config.BACKEND_URL .. "/session/log",
	get_clue = Config.BACKEND_URL .. "/memory/clue",
	journal_end = Config.BACKEND_URL .. "/journal/generate",
}

-- These names are expected by the game scripts and world generator.
Config.NPC_ANCHORS = { "LibrarianSpot", "TeacherSpot", "FriendSpot" }
Config.CLUE_OBJECTS = { "NoticeBoard", "CardCatalog", "TrophyCabinet" }

Config.NPCS = {
	LibrarianSpot = {
		name = "Mrs. Sharma",
		personality = "warm, gentle, loves books, knew every student's name",
	},
	TeacherSpot = {
		name = "Mr. Rao",
		personality = "enthusiastic, encouraging, memorable stories",
	},
	FriendSpot = {
		name = "Priya",
		personality = "funny, loyal, energetic, always laughing",
	},
}

return Config
