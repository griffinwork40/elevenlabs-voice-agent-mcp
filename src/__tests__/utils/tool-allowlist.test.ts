/**
 * Tests for the tool allowlist selection
 */

import { describe, it, expect } from "vitest";
import { parseAllowedTools, selectTools, ALLOWED_TOOLS_ENV_VAR } from "../../utils/tool-allowlist.js";

const tools = [
  { name: "elevenlabs_get_agent" },
  { name: "elevenlabs_list_agents" },
  { name: "elevenlabs_delete_agent" },
  { name: "elevenlabs_start_outbound_call" }
];

describe("Tool allowlist", () => {
  it("uses the documented environment variable name", () => {
    expect(ALLOWED_TOOLS_ENV_VAR).toBe("ELEVENLABS_MCP_ALLOWED_TOOLS");
  });

  describe("parseAllowedTools", () => {
    it("returns undefined when unset", () => {
      expect(parseAllowedTools(undefined)).toBeUndefined();
    });

    it("returns undefined for empty or whitespace-only values", () => {
      expect(parseAllowedTools("")).toBeUndefined();
      expect(parseAllowedTools("   ")).toBeUndefined();
      expect(parseAllowedTools(" , ,")).toBeUndefined();
    });

    it("splits on commas and trims whitespace", () => {
      expect(parseAllowedTools(" a , b,c ,, ")).toEqual(["a", "b", "c"]);
    });
  });

  describe("selectTools", () => {
    it("returns every tool when the allowlist is unset", () => {
      expect(selectTools(tools, undefined)).toEqual(tools);
    });

    it("returns every tool when the allowlist is empty", () => {
      expect(selectTools(tools, "")).toEqual(tools);
    });

    it("returns only the named tools, in original order", () => {
      const selected = selectTools(tools, " elevenlabs_list_agents ,elevenlabs_get_agent ");
      expect(selected.map((t) => t.name)).toEqual(["elevenlabs_get_agent", "elevenlabs_list_agents"]);
    });

    it("tolerates duplicate names", () => {
      const selected = selectTools(tools, "elevenlabs_get_agent,elevenlabs_get_agent");
      expect(selected.map((t) => t.name)).toEqual(["elevenlabs_get_agent"]);
    });

    it("throws on unknown names and lists valid names", () => {
      expect(() => selectTools(tools, "elevenlabs_get_agent,elevenlabs_nope")).toThrow(
        /ELEVENLABS_MCP_ALLOWED_TOOLS contains unknown tool name\(s\): elevenlabs_nope\. Valid tool names: elevenlabs_get_agent, elevenlabs_list_agents, elevenlabs_delete_agent, elevenlabs_start_outbound_call/
      );
    });

    it("is case sensitive", () => {
      expect(() => selectTools(tools, "ELEVENLABS_GET_AGENT")).toThrow(/unknown tool name/);
    });
  });
});
