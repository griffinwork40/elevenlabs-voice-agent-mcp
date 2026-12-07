/**
 * @fileoverview Tool allowlist selection
 * @description Pure helpers that decide which MCP tools the server registers, based on
 * the ELEVENLABS_MCP_ALLOWED_TOOLS environment variable.
 * @module utils/tool-allowlist
 */

/**
 * Name of the environment variable holding the comma-separated tool allowlist.
 * @constant {string}
 */
export const ALLOWED_TOOLS_ENV_VAR = "ELEVENLABS_MCP_ALLOWED_TOOLS";

/**
 * Parses the allowlist environment variable value.
 * @description Splits on commas, trims whitespace and drops empty entries.
 * Returns undefined when the value is unset or contains no names, which means
 * "register every tool".
 *
 * @param {string | undefined} raw - Raw environment variable value
 * @returns {string[] | undefined} Tool names, or undefined for "all tools"
 */
export function parseAllowedTools(raw: string | undefined): string[] | undefined {
  if (raw === undefined) return undefined;
  const names = raw.split(",").map((name) => name.trim()).filter((name) => name.length > 0);
  return names.length > 0 ? names : undefined;
}

/**
 * Selects the tools to register.
 * @description With no allowlist (unset or empty) every tool is returned in its
 * original order. With an allowlist, only the named tools are returned, still in
 * their original order. Any unknown name throws an error that lists the valid names.
 *
 * @template T
 * @param {T[]} tools - All available tools
 * @param {string | undefined} rawAllowlist - Raw ELEVENLABS_MCP_ALLOWED_TOOLS value
 * @returns {T[]} Tools to register
 * @throws {Error} If the allowlist names a tool that does not exist
 *
 * @example
 * selectTools(allTools, "elevenlabs_get_agent, elevenlabs_list_agents");
 */
export function selectTools<T extends { name: string }>(
  tools: T[],
  rawAllowlist: string | undefined
): T[] {
  const allowed = parseAllowedTools(rawAllowlist);
  if (!allowed) return tools;

  const validNames = tools.map((tool) => tool.name);
  const valid = new Set(validNames);
  const unknown = allowed.filter((name) => !valid.has(name));
  if (unknown.length > 0) {
    throw new Error(
      `${ALLOWED_TOOLS_ENV_VAR} contains unknown tool name(s): ${unknown.join(", ")}. ` +
      `Valid tool names: ${validNames.join(", ")}`
    );
  }

  const wanted = new Set(allowed);
  return tools.filter((tool) => wanted.has(tool.name));
}
