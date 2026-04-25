const path = require("path");
require("dotenv").config({ path: path.join(__dirname, "..", "backend", ".env") });
const { Server } = require("@modelcontextprotocol/sdk/server/index.js");
const { StdioServerTransport } = require("@modelcontextprotocol/sdk/server/stdio.js");
const {
  ListToolsRequestSchema,
  CallToolRequestSchema
} = require("@modelcontextprotocol/sdk/types.js");
const axios = require("axios");

const server = new Server(
  { name: "memoryquest-roblox-context", version: "1.0.0" },
  { capabilities: { tools: {} } }
);

let lastBuildStatus = { ok: null, timestamp: null };

server.setRequestHandler(ListToolsRequestSchema, async () => ({
  tools: [
    {
      name: "validate_lua",
      description:
        "Executes Lua code in live Roblox place via Execute Luau API. Returns pass/fail + error details.",
      inputSchema: {
        type: "object",
        properties: { code: { type: "string" } },
        required: ["code"]
      }
    },
    {
      name: "get_build_status",
      description: "Returns whether the last world generation succeeded or failed.",
      inputSchema: { type: "object", properties: {} }
    },
    {
      name: "get_npc_config",
      description:
        "Returns current NPC names, voice IDs, and anchor positions for the active memory world.",
      inputSchema: { type: "object", properties: {} }
    }
  ]
}));

server.setRequestHandler(CallToolRequestSchema, async (req) => {
  const { name, arguments: args } = req.params;

  if (name === "validate_lua") {
    try {
      const create = await axios.post(
        `https://apis.roblox.com/cloud/v2/universes/${process.env.ROBLOX_UNIVERSE_ID}/places/${process.env.ROBLOX_PLACE_ID}/luau-execution-session-tasks`,
        { script: args.code, timeout: 12 },
        { headers: { "x-api-key": process.env.ROBLOX_API_KEY } }
      );

      for (let i = 0; i < 8; i += 1) {
        await new Promise((resolve) => setTimeout(resolve, 2000));
        const status = await axios.get(
          `https://apis.roblox.com/cloud/v2/${create.data.path}`,
          { headers: { "x-api-key": process.env.ROBLOX_API_KEY } }
        );
        if (status.data.state === "COMPLETE") {
          lastBuildStatus = { ok: true, timestamp: new Date().toISOString() };
          return { content: [{ type: "text", text: JSON.stringify({ valid: true }) }] };
        }
        if (status.data.state === "FAILED") {
          lastBuildStatus = {
            ok: false,
            timestamp: new Date().toISOString(),
            error: status.data.error || "execution failed"
          };
          return {
            content: [
              {
                type: "text",
                text: JSON.stringify({
                  valid: false,
                  error: status.data.error || "execution failed"
                })
              }
            ]
          };
        }
      }

      lastBuildStatus = {
        ok: false,
        timestamp: new Date().toISOString(),
        error: "timeout"
      };
      return {
        content: [{ type: "text", text: JSON.stringify({ valid: false, error: "timeout" }) }]
      };
    } catch (err) {
      lastBuildStatus = {
        ok: false,
        timestamp: new Date().toISOString(),
        error: err.message
      };
      return {
        content: [
          { type: "text", text: JSON.stringify({ valid: false, error: err.message }) }
        ]
      };
    }
  }

  if (name === "get_build_status") {
    return { content: [{ type: "text", text: JSON.stringify(lastBuildStatus) }] };
  }

  if (name === "get_npc_config") {
    try {
      const cfg = require("../ai-prompts/voice-config");
      return { content: [{ type: "text", text: JSON.stringify(cfg) }] };
    } catch (_err) {
      return { content: [{ type: "text", text: "{}" }] };
    }
  }

  return { content: [{ type: "text", text: "Unknown tool" }] };
});

async function start() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

start().catch((err) => {
  console.error("MCP server startup failed:", err);
  process.exit(1);
});
