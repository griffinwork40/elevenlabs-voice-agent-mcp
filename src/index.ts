#!/usr/bin/env node

/**
 * @fileoverview ElevenLabs Voice Agent MCP Server
 * @description Main entry point for the MCP server providing tools for voice agent development.
 * This server implements the Model Context Protocol (MCP) to expose 34 specialized tools
 * for creating, configuring, testing, monitoring, and deploying ElevenLabs Voice Agents.
 * Set ELEVENLABS_MCP_ALLOWED_TOOLS to a comma-separated list of tool names to register
 * only those tools.
 *
 * @requires @modelcontextprotocol/sdk
 * @requires axios
 * @requires zod
 *
 * @example
 * // Start the server (stdio transport)
 * $ ELEVENLABS_API_KEY=your_key node dist/index.js
 *
 * @module index
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { validateApiKey } from "./utils/error-handlers.js";
import { selectTools, ALLOWED_TOOLS_ENV_VAR } from "./utils/tool-allowlist.js";

// Import all tools
import {
  elevenlabs_create_agent,
  elevenlabs_get_agent,
  elevenlabs_update_agent,
  elevenlabs_delete_agent,
  elevenlabs_list_agents,
  elevenlabs_update_agent_privacy
} from "./tools/agent-tools.js";

import { elevenlabs_add_knowledge_base } from "./tools/knowledge-tools.js";

import {
  elevenlabs_create_webhook_tool,
  elevenlabs_list_tools,
  elevenlabs_delete_tool
} from "./tools/tool-tools.js";

import {
  elevenlabs_get_conversation,
  elevenlabs_list_conversations
} from "./tools/conversation-tools.js";

import {
  elevenlabs_generate_widget_code,
  elevenlabs_list_voices
} from "./tools/utility-tools.js";

import { elevenlabs_start_outbound_call } from "./tools/outbound-tools.js";

import {
  elevenlabs_submit_batch_call,
  elevenlabs_list_batch_calls,
  elevenlabs_get_batch_call
} from "./tools/batch-calling-tools.js";

import {
  elevenlabs_list_phone_numbers,
  elevenlabs_get_phone_number,
  elevenlabs_import_phone_number,
  elevenlabs_update_phone_number,
  elevenlabs_delete_phone_number
} from "./tools/phone-number-tools.js";

import {
  elevenlabs_duplicate_agent,
  elevenlabs_create_client_tool,
  elevenlabs_list_workspace_tools,
  elevenlabs_get_workspace_tool,
  elevenlabs_create_agent_test,
  elevenlabs_list_agent_tests,
  elevenlabs_get_agent_test,
  elevenlabs_run_agent_tests,
  elevenlabs_get_test_invocation,
  elevenlabs_simulate_conversation,
  elevenlabs_send_conversation_feedback
} from "./tools/lifecycle-tools.js";

/**
 * Initializes and starts the MCP server.
 * @description Sets up the MCP server with all available tools and connects
 * to the stdio transport for communication with MCP clients.
 *
 * The function:
 * 1. Validates the ELEVENLABS_API_KEY environment variable
 * 2. Creates an MCP server instance
 * 3. Registers all 34 tools organized by tier, or only those named in
 *    ELEVENLABS_MCP_ALLOWED_TOOLS when it is set
 * 4. Connects to stdio transport for client communication
 *
 * @async
 * @returns {Promise<void>}
 * @throws {Error} If ELEVENLABS_API_KEY is not set
 * @throws {Error} If ELEVENLABS_MCP_ALLOWED_TOOLS names an unknown tool
 * @throws {Error} If server initialization fails
 */
async function main(): Promise<void> {
  // Validate API key on startup
  try {
    validateApiKey();
  } catch (error) {
    console.error("Failed to start MCP server:", error instanceof Error ? error.message : String(error));
    process.exit(1);
  }

  // Create MCP server instance
  const server = new McpServer({
    name: "elevenlabs-voice-agent-mcp",
    version: "1.2.0"
  });

  // All available tools
  const allTools = [
    // Tier 1: Core Agent Management
    elevenlabs_create_agent,
    elevenlabs_get_agent,
    elevenlabs_update_agent,
    elevenlabs_delete_agent,
    elevenlabs_list_agents,
    elevenlabs_duplicate_agent,
    elevenlabs_update_agent_privacy,

    // Tier 2: Knowledge Base & Tools
    elevenlabs_add_knowledge_base,
    elevenlabs_create_webhook_tool,
    elevenlabs_list_tools,
    elevenlabs_delete_tool,
    elevenlabs_create_client_tool,
    elevenlabs_list_workspace_tools,
    elevenlabs_get_workspace_tool,

    // Tier 3: Testing & Monitoring
    elevenlabs_get_conversation,
    elevenlabs_list_conversations,
    elevenlabs_send_conversation_feedback,
    elevenlabs_generate_widget_code,
    elevenlabs_create_agent_test,
    elevenlabs_list_agent_tests,
    elevenlabs_get_agent_test,
    elevenlabs_run_agent_tests,
    elevenlabs_get_test_invocation,
    elevenlabs_simulate_conversation,

    // Tier 4: Utilities
    elevenlabs_list_voices,

    // Tier 5: Outbound Calling & Phone Management
    elevenlabs_start_outbound_call,
    elevenlabs_submit_batch_call,
    elevenlabs_list_batch_calls,
    elevenlabs_get_batch_call,
    elevenlabs_list_phone_numbers,
    elevenlabs_get_phone_number,
    elevenlabs_import_phone_number,
    elevenlabs_update_phone_number,
    elevenlabs_delete_phone_number
  ];

  // Apply the optional allowlist (unset or empty registers every tool)
  let tools: typeof allTools;
  try {
    tools = selectTools(allTools, process.env[ALLOWED_TOOLS_ENV_VAR]);
  } catch (error) {
    console.error("Failed to start MCP server:", error instanceof Error ? error.message : String(error));
    process.exit(1);
  }

  // Register each tool with the server
  for (const tool of tools) {
    const zodSchema = (tool as any).zodSchema;
    const annotations = (tool as any).annotations;

    server.registerTool(
      tool.name,
      {
        description: tool.description,
        ...(zodSchema && { inputSchema: zodSchema }),
        ...(annotations && { annotations })
      },
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      tool.handler as any
    );
  }

  // Set up stdio transport
  const transport = new StdioServerTransport();

  // Connect server to transport
  await server.connect(transport);

  console.error("ElevenLabs Voice Agent MCP server running on stdio");
  console.error(`Registered ${tools.length} tools`);
  console.error("API Key:", process.env.ELEVENLABS_API_KEY ? "✓ Set" : "✗ Not set");
}

// Start the server
main().catch((error) => {
  console.error("Fatal error:", error);
  process.exit(1);
});
