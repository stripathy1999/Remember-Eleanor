const axios = require("axios");

const UNSAFE_PATTERNS = [
  /game:GetService\s*\(\s*["']TeleportService["']\s*\)/,
  /HttpService\s*:\s*RequestAsync/,
  /HttpService\s*:\s*GetAsync/,
  /HttpService\s*:\s*PostAsync/,
  /loadstring\s*\(/,
  /require\s*\(\s*\d+\s*\)/,
  /game:GetService\s*\(\s*["']MarketplaceService["']\s*\)/
];

async function validateLua(luaScript) {
  if (!luaScript || typeof luaScript !== "string") {
    return { valid: false, errors: ["Empty or non-string Lua script"] };
  }

  const localErrors = [];
  for (const pattern of UNSAFE_PATTERNS) {
    if (pattern.test(luaScript)) {
      localErrors.push(`Unsafe API call detected: ${pattern.source}`);
    }
  }
  if (localErrors.length > 0) {
    return { valid: false, errors: localErrors, source: "local" };
  }

  const mcpUrl = process.env.COGNITION_MCP_URL;
  const mcpKey = process.env.COGNITION_API_KEY;

  if (mcpUrl && mcpKey) {
    try {
      const response = await axios.post(
        mcpUrl + "/validate",
        {
          code: luaScript,
          language: "luau",
          context: "roblox_experience",
          rules: ["no_remote_execute", "no_http_external", "syntax_valid"]
        },
        {
          headers: {
            Authorization: `Bearer ${mcpKey}`,
            "Content-Type": "application/json"
          },
          timeout: 10000
        }
      );
      return response.data;
    } catch (err) {
      console.warn("[luaValidator] Cognition MCP unavailable, using local validation only:", err?.message);
      return { valid: true, warnings: ["Cognition MCP unreachable — local checks passed"], source: "local-fallback" };
    }
  }

  return { valid: true, source: "local", note: "Cognition MCP not configured — local checks passed" };
}

module.exports = { validateLua };
