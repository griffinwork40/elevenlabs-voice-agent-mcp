/**
 * @fileoverview Agent improvement lifecycle tools for ElevenLabs Voice Agents
 * @description MCP tools that support a safe improvement cycle for an existing agent:
 * duplicate the live agent into a candidate, manage workspace tool records, create and
 * run automated tests, simulate conversations and send conversation feedback.
 * Every request body follows the ElevenLabs OpenAPI specification; the schema each
 * body comes from is named in the tool's handler.
 * @module tools/lifecycle-tools
 */

import { getRequest, postRequest } from "../services/elevenlabs-api.js";
import { formatResponse } from "../services/formatters.js";
import { ResponseFormat } from "../types.js";
import { truncateIfNeeded } from "../utils/truncation.js";
import {
  DuplicateAgentSchema,
  CreateClientToolSchema,
  ListWorkspaceToolsSchema,
  GetWorkspaceToolSchema,
  CreateAgentTestSchema,
  ListAgentTestsSchema,
  GetAgentTestSchema,
  RunAgentTestsSchema,
  GetTestInvocationSchema,
  SimulateConversationSchema,
  SendConversationFeedbackSchema,
  AGENT_TEST_TYPE_FIELDS,
  AGENT_TEST_COMMON_FIELDS
} from "../schemas/lifecycle-schemas.js";

/**
 * Builds a query string for endpoints that take array query parameters.
 * @description The ElevenLabs API expects repeated keys for arrays
 * (`types=a&types=b`), while axios would send `types[]=a`. Building the query
 * string here keeps the shared request helper unchanged.
 *
 * @param {Record<string, unknown>} params - Query parameters; undefined values are skipped
 * @returns {string} Query string including the leading "?" or an empty string
 */
export function buildQueryString(params: Record<string, unknown>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null) continue;
    if (Array.isArray(value)) {
      for (const item of value) search.append(key, String(item));
    } else {
      search.append(key, String(value));
    }
  }
  const query = search.toString();
  return query ? `?${query}` : "";
}

/**
 * Wraps text in the MCP tool result shape.
 */
function textResult(text: string) {
  return { content: [{ type: "text", text }] };
}

/**
 * Copies only the defined keys from source into a new object.
 */
function pickDefined(source: Record<string, unknown>, keys: readonly string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const key of keys) {
    if (source[key] !== undefined) out[key] = source[key];
  }
  return out;
}

// ============================================================================
// Agent duplication
// ============================================================================

/**
 * Duplicates an agent
 */
export const elevenlabs_duplicate_agent = {
  name: "elevenlabs_duplicate_agent",
  description: `Create a new agent by duplicating an existing one.

The new agent gets a copy of every unarchived branch of the source agent, starting from the latest version on each branch. Version history, drafts, archived branches, past traffic splits and experiments are NOT copied. The source agent is not changed. Use this to make a candidate copy of a live agent, change the candidate, and test it before applying changes to the live agent.

Args:
  - agent_id (string): Agent to copy
  - name (string): Optional name for the new agent
  - response_format ('markdown' | 'json'): Output format

Returns:
  The new agent's agent_id.

Examples:
  - Use when: "Make a candidate copy of agent ag_abc123 before editing its prompt"
  - Don't use when: You want a brand new agent from scratch (use elevenlabs_create_agent)

Error Handling:
  - Returns "Error: Agent not found" if agent_id doesn't exist
  - Returns "Error: Invalid API key" if authentication fails`,

  zodSchema: DuplicateAgentSchema,

  annotations: {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: true
  },

  handler: async (args: unknown) => {
    const parsed = DuplicateAgentSchema.parse(args);
    // Body: Body_Duplicate_Agent_v1_convai_agents__agent_id__duplicate_post
    const body = parsed.name !== undefined ? { name: parsed.name } : {};
    const result = await postRequest<{ agent_id: string }>(
      `/convai/agents/${parsed.agent_id}/duplicate`,
      body
    );

    if (parsed.response_format === ResponseFormat.JSON) {
      return textResult(formatResponse(result, parsed.response_format, "generic"));
    }
    return textResult(
      `# Agent Duplicated\n\n` +
      `- **Source Agent**: ${parsed.agent_id}\n` +
      `- **New Agent ID**: ${result.agent_id}\n` +
      (parsed.name ? `- **Name**: ${parsed.name}\n` : "") +
      `\nUse elevenlabs_get_agent with the new agent ID to inspect it.\n`
    );
  }
};

// ============================================================================
// Workspace tool records
// ============================================================================

/**
 * Creates a client tool record in the workspace
 */
export const elevenlabs_create_client_tool = {
  name: "elevenlabs_create_client_tool",
  description: `Create a client tool record in the workspace.

A client tool is executed by the application that hosts the conversation (for example a web page using the SDK), not by ElevenLabs. Creating the record does NOT attach it to any agent: attach it by passing its ID in tool_ids to elevenlabs_update_agent.

Args:
  - name (string): Tool name the LLM calls (1-64 chars: letters, digits, hyphens, underscores)
  - description (string): When the tool should be used and what it does
  - parameters (object): Optional JSON schema for the LLM-provided parameters, e.g. {"type": "object", "properties": {"sku": {"type": "string", "description": "Product SKU"}}, "required": ["sku"]}
  - expects_response (boolean): Wait for the client to return a result to the LLM (API default false)
  - response_timeout_secs (number): 1-120 seconds, or -1 to wait indefinitely (API default 20)
  - response_mocks (array): Optional mock results used when the tool is mocked in tests: [{"mock_result": "...", "is_error": false, "parameter_conditions": [...]}]
  - response_format ('markdown' | 'json'): Output format

Returns:
  The created tool record including its id.

Examples:
  - Use when: "Create a client tool that shows a product card in the page"
  - Don't use when: You need an HTTP webhook called by ElevenLabs (use elevenlabs_create_webhook_tool)

Error Handling:
  - Returns "Error: Invalid request" if the parameters schema is rejected
  - Returns "Error: Invalid API key" if authentication fails`,

  zodSchema: CreateClientToolSchema,

  annotations: {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: true
  },

  handler: async (args: unknown) => {
    const parsed = CreateClientToolSchema.parse(args);

    // Body: ToolRequestModel; tool_config: ClientToolConfig-Input (discriminator type "client")
    const toolConfig: Record<string, unknown> = {
      type: "client",
      name: parsed.name,
      description: parsed.description,
      ...(parsed.parameters !== undefined && {
        parameters: { type: "object", ...parsed.parameters }
      }),
      ...(parsed.expects_response !== undefined && { expects_response: parsed.expects_response }),
      ...(parsed.response_timeout_secs !== undefined && { response_timeout_secs: parsed.response_timeout_secs })
    };
    const body: Record<string, unknown> = {
      tool_config: toolConfig,
      ...(parsed.response_mocks !== undefined && { response_mocks: parsed.response_mocks })
    };

    const tool = await postRequest<Record<string, unknown>>("/convai/tools", body);

    if (parsed.response_format === ResponseFormat.JSON) {
      return textResult(formatResponse(tool, parsed.response_format, "generic"));
    }
    return textResult(
      `# Client Tool Created\n\n` +
      `- **Tool ID**: ${String(tool.id ?? "unknown")}\n` +
      `- **Name**: ${parsed.name}\n` +
      `- **Expects Response**: ${parsed.expects_response ?? false}\n\n` +
      `Attach it to an agent with elevenlabs_update_agent (tool_ids).\n`
    );
  }
};

/**
 * Lists workspace tool records
 */
export const elevenlabs_list_workspace_tools = {
  name: "elevenlabs_list_workspace_tools",
  description: `List tool records in the workspace.

Agents reference these records by ID (conversation_config.agent.prompt.tool_ids). Uses cursor pagination: pass next_cursor from one call as cursor in the next.

Args:
  - search (string): Only tools whose names start with this string
  - page_size (number): 1-100 (API default 30)
  - cursor (string): Cursor from a previous call
  - types (array): Filter by type: webhook, client, api_integration_webhook
  - used_by_agent_id (string): Only tools referenced by this agent's main branch
  - response_format ('markdown' | 'json'): Output format

Returns:
  Tool records (id, tool_config) plus has_more and next_cursor.

Examples:
  - Use when: "Which client tools exist in the workspace?"
  - Use when: "Which tools does agent ag_abc123 use?" (used_by_agent_id)

Error Handling:
  - Returns "Error: Invalid API key" if authentication fails`,

  zodSchema: ListWorkspaceToolsSchema,

  annotations: {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: true
  },

  handler: async (args: unknown) => {
    const parsed = ListWorkspaceToolsSchema.parse(args);
    const query = buildQueryString({
      search: parsed.search,
      page_size: parsed.page_size,
      cursor: parsed.cursor,
      types: parsed.types,
      used_by_agent_id: parsed.used_by_agent_id
    });

    const response = await getRequest<{
      tools: Array<{ id: string; tool_config?: Record<string, unknown> }>;
      has_more: boolean;
      next_cursor?: string | null;
    }>(`/convai/tools${query}`);

    if (parsed.response_format === ResponseFormat.JSON) {
      return textResult(formatResponse(response, parsed.response_format, "generic"));
    }

    const tools = response.tools || [];
    let markdown = `# Workspace Tools (${tools.length})\n\n`;
    if (tools.length === 0) markdown += "No tools found.\n";
    for (const tool of tools) {
      const config = tool.tool_config || {};
      markdown += `## ${String(config.name ?? "(unnamed)")}\n`;
      markdown += `- **ID**: ${tool.id}\n`;
      markdown += `- **Type**: ${String(config.type ?? "unknown")}\n`;
      if (config.description) markdown += `- **Description**: ${String(config.description)}\n`;
      markdown += `\n`;
    }
    if (response.has_more && response.next_cursor) {
      markdown += `More results available. Use cursor="${response.next_cursor}" to fetch the next page.\n`;
    }
    return textResult(truncateIfNeeded(markdown));
  }
};

/**
 * Gets a workspace tool record by ID
 */
export const elevenlabs_get_workspace_tool = {
  name: "elevenlabs_get_workspace_tool",
  description: `Retrieve one tool record from the workspace by ID.

Args:
  - tool_id (string): ID of the tool record
  - response_format ('markdown' | 'json'): Output format

Returns:
  The full tool record: id, tool_config, response_mocks, access_info and usage_stats.

Examples:
  - Use when: "Show me the configuration of tool tool_abc123"

Error Handling:
  - Returns "Error: Resource not found" if tool_id doesn't exist`,

  zodSchema: GetWorkspaceToolSchema,

  annotations: {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: true
  },

  handler: async (args: unknown) => {
    const parsed = GetWorkspaceToolSchema.parse(args);
    const tool = await getRequest<Record<string, unknown>>(`/convai/tools/${parsed.tool_id}`);
    // Tool records are deeply nested unions; JSON is the most faithful rendering.
    return textResult(formatResponse(tool, ResponseFormat.JSON, "generic"));
  }
};

// ============================================================================
// Agent tests
// ============================================================================

/**
 * Creates an agent test
 */
export const elevenlabs_create_agent_test = {
  name: "elevenlabs_create_agent_test",
  description: `Create an automated agent test in the workspace.

Tests are not tied to one agent: run them against any agent (or branch) with elevenlabs_run_agent_tests. Three types:
  - llm: given chat_history, judge the agent's next response with success_condition and optional success_examples / failure_examples
  - tool: given chat_history, check the agent's next tool call with tool_call_parameters
  - simulation: a simulated user follows simulation_scenario for up to simulation_max_turns turns, judged by success_conditions. Tools can be mocked with tool_mock_config and tool_mock_overrides

Args:
  - type ('llm' | 'tool' | 'simulation'): Test type
  - name (string): Test name
  - chat_history (array): Turns so far: [{"role": "user", "time_in_call_secs": 0, "message": "Hi"}]
  - dynamic_variables (object): Dynamic variable values used during the test
  - parent_folder_id, environment, conversation_initiation_source, from_conversation_metadata: optional
  - llm: success_condition, success_examples [{"response": "..."}], failure_examples [{"response": "..."}] (max 5 each)
  - tool: tool_call_parameters (object, passed through), check_any_tool_matches (boolean)
  - simulation: success_conditions (string[], max 30), simulation_scenario, simulation_max_turns (1-50), simulation_environment, tool_mock_config {"mocking_strategy": "all"|"selected"|"none", "fallback_strategy": "call_real_tool"|"raise_error", "mocked_tool_ids": [...]}, tool_mock_overrides {"<tool_id>": [{"mock_result": "..."}]}, evaluation_model, simulated_user_model
  - response_format ('markdown' | 'json'): Output format

Returns:
  The new test's id.

Examples:
  - Use when: "Add a test that the agent asks for an order number before looking anything up"
  - Use when: "Create a simulation where a caller wants to reschedule, with all tools mocked"

Error Handling:
  - Rejects fields that belong to a different test type
  - Returns "Error: Invalid request" if the API rejects the definition`,

  zodSchema: CreateAgentTestSchema,

  annotations: {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: true
  },

  handler: async (args: unknown) => {
    const parsed = CreateAgentTestSchema.parse(args);
    const record = parsed as unknown as Record<string, unknown>;

    // Reject fields that belong only to other test types rather than silently dropping them.
    const allowed = new Set<string>(AGENT_TEST_TYPE_FIELDS[parsed.type]);
    const foreign = Object.entries(AGENT_TEST_TYPE_FIELDS)
      .filter(([type]) => type !== parsed.type)
      .flatMap(([, fields]) => fields)
      .filter((field) => !allowed.has(field) && record[field] !== undefined);
    if (foreign.length > 0) {
      throw new Error(
        `Fields not valid for test type '${parsed.type}': ${[...new Set(foreign)].join(", ")}`
      );
    }
    if (parsed.type === "simulation" &&
        parsed.success_condition === undefined && parsed.success_conditions === undefined) {
      throw new Error("Simulation tests require success_conditions (or the deprecated success_condition)");
    }

    // Body: CreateResponseUnitTestRequest | CreateToolCallUnitTestRequest | CreateSimulationTestRequest
    const body: Record<string, unknown> = {
      type: parsed.type,
      ...pickDefined(record, AGENT_TEST_COMMON_FIELDS),
      ...pickDefined(record, AGENT_TEST_TYPE_FIELDS[parsed.type])
    };

    const result = await postRequest<{ id: string }>("/convai/agent-testing/create", body);

    if (parsed.response_format === ResponseFormat.JSON) {
      return textResult(formatResponse(result, parsed.response_format, "generic"));
    }
    return textResult(
      `# Agent Test Created\n\n` +
      `- **Test ID**: ${result.id}\n` +
      `- **Name**: ${parsed.name}\n` +
      `- **Type**: ${parsed.type}\n\n` +
      `Run it with elevenlabs_run_agent_tests.\n`
    );
  }
};

/**
 * Lists agent tests
 */
export const elevenlabs_list_agent_tests = {
  name: "elevenlabs_list_agent_tests",
  description: `List agent tests (and optionally folders) in the workspace.

Uses cursor pagination: pass next_cursor from one call as cursor in the next.

Args:
  - search (string): Filter by name
  - page_size (number): 1-100 (API default 30)
  - cursor (string): Cursor from a previous call
  - parent_folder_id (string): Only items in this folder ('root' for the root folder)
  - types (array): llm, tool, simulation, folder
  - response_format ('markdown' | 'json'): Output format

Returns:
  Test summaries (id, name, type, timestamps) plus has_more and next_cursor.

Examples:
  - Use when: "What tests exist?" or "Find the greeting tests"

Error Handling:
  - Returns "Error: Invalid API key" if authentication fails`,

  zodSchema: ListAgentTestsSchema,

  annotations: {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: true
  },

  handler: async (args: unknown) => {
    const parsed = ListAgentTestsSchema.parse(args);
    const query = buildQueryString({
      search: parsed.search,
      page_size: parsed.page_size,
      cursor: parsed.cursor,
      parent_folder_id: parsed.parent_folder_id,
      types: parsed.types
    });

    const response = await getRequest<{
      tests: Array<Record<string, unknown>>;
      has_more: boolean;
      next_cursor?: string | null;
    }>(`/convai/agent-testing${query}`);

    if (parsed.response_format === ResponseFormat.JSON) {
      return textResult(formatResponse(response, parsed.response_format, "generic"));
    }

    const tests = response.tests || [];
    let markdown = `# Agent Tests (${tests.length})\n\n`;
    if (tests.length === 0) markdown += "No tests found.\n";
    for (const test of tests) {
      markdown += `- **${String(test.name ?? "(unnamed)")}** (${String(test.type ?? "unknown")}) ID: ${String(test.id)}\n`;
    }
    if (response.has_more && response.next_cursor) {
      markdown += `\nMore results available. Use cursor="${response.next_cursor}" to fetch the next page.\n`;
    }
    return textResult(truncateIfNeeded(markdown));
  }
};

/**
 * Gets an agent test by ID
 */
export const elevenlabs_get_agent_test = {
  name: "elevenlabs_get_agent_test",
  description: `Retrieve the full definition of one agent test.

Args:
  - test_id (string): ID of the test
  - response_format ('markdown' | 'json'): Output format

Returns:
  The complete test definition (type llm, tool or simulation) as JSON.

Examples:
  - Use when: "Show me what test test_abc123 checks"

Error Handling:
  - Returns "Error: Resource not found" if test_id doesn't exist`,

  zodSchema: GetAgentTestSchema,

  annotations: {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: true
  },

  handler: async (args: unknown) => {
    const parsed = GetAgentTestSchema.parse(args);
    const test = await getRequest<Record<string, unknown>>(`/convai/agent-testing/${parsed.test_id}`);
    // Test definitions are a discriminated union; JSON keeps every field.
    return textResult(formatResponse(test, ResponseFormat.JSON, "generic"));
  }
};

/**
 * Summarises a test invocation in Markdown.
 */
export function formatTestInvocationMarkdown(invocation: Record<string, unknown>): string {
  const runs = Array.isArray(invocation.test_runs)
    ? (invocation.test_runs as Array<Record<string, unknown>>)
    : [];
  const counts: Record<string, number> = {};
  for (const run of runs) {
    const status = String(run.status ?? "unknown");
    counts[status] = (counts[status] ?? 0) + 1;
  }

  let markdown = `# Test Invocation ${String(invocation.id)}\n\n`;
  if (invocation.name) markdown += `- **Name**: ${String(invocation.name)}\n`;
  if (invocation.agent_id) markdown += `- **Agent**: ${String(invocation.agent_id)}\n`;
  if (invocation.branch_id) markdown += `- **Branch**: ${String(invocation.branch_id)}\n`;
  if (invocation.ran_against_draft !== undefined) {
    markdown += `- **Ran Against Draft**: ${String(invocation.ran_against_draft)}\n`;
  }
  if (invocation.cancelled) markdown += `- **Cancelled**: true\n`;
  markdown += `- **Runs**: ${runs.length}` +
    (runs.length ? ` (${Object.entries(counts).map(([s, n]) => `${s}: ${n}`).join(", ")})` : "") +
    `\n\n`;

  for (const run of runs) {
    markdown += `## ${String(run.test_name ?? run.test_id)}: ${String(run.status ?? "unknown")}\n`;
    markdown += `- **Test ID**: ${String(run.test_id)}\n`;
    const condition = run.condition_result as Record<string, unknown> | null | undefined;
    if (condition && condition.rationale !== undefined) {
      const rationale = typeof condition.rationale === "string"
        ? condition.rationale
        : JSON.stringify(condition.rationale);
      markdown += `- **Rationale**: ${rationale}\n`;
    }
    markdown += `\n`;
  }

  if (counts.pending) {
    markdown += `Some runs are still pending. Call elevenlabs_get_test_invocation again later.\n`;
  }
  return truncateIfNeeded(markdown);
}

/**
 * Runs tests against an agent
 */
export const elevenlabs_run_agent_tests = {
  name: "elevenlabs_run_agent_tests",
  description: `Run existing agent tests against an agent, a branch of it, or a temporary config override.

Starts a test invocation and returns immediately; runs are usually still 'pending'. Poll elevenlabs_get_test_invocation with the returned id for results. Running tests does not change the agent, but each run consumes LLM usage.

Args:
  - agent_id (string): Agent to test
  - tests (array): [{"test_id": "..."}] with optional workflow_node_id, root_folder_id, root_folder_name
  - branch_id (string): Branch to test (default: main branch)
  - name (string): Optional invocation name (max 256 chars)
  - repeat_count (number): Run each test 1-50 times (API default 1)
  - agent_config_override (object): {"conversation_config": {...}, "platform_settings": {...}, "workflow": {...}} applied for this run only, e.g. {"conversation_config": {"agent": {"prompt": {"prompt": "new prompt"}}}}
  - response_format ('markdown' | 'json'): Output format

Returns:
  The test invocation: id, agent_id, branch_id, and test_runs with status pending/passed/failed/cancelled.

Examples:
  - Use when: "Run the regression tests against the candidate agent"
  - Use when: "Test this prompt change without saving it" (agent_config_override)

Error Handling:
  - Returns "Error: Agent not found" if agent_id doesn't exist
  - Returns "Error: Resource not found" if a test_id doesn't exist`,

  zodSchema: RunAgentTestsSchema,

  annotations: {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: true
  },

  handler: async (args: unknown) => {
    const parsed = RunAgentTestsSchema.parse(args);

    // Body: RunAgentTestsRequestModel
    const body: Record<string, unknown> = {
      tests: parsed.tests,
      ...(parsed.branch_id !== undefined && { branch_id: parsed.branch_id }),
      ...(parsed.name !== undefined && { name: parsed.name }),
      ...(parsed.repeat_count !== undefined && { repeat_count: parsed.repeat_count }),
      ...(parsed.agent_config_override !== undefined && { agent_config_override: parsed.agent_config_override })
    };

    const invocation = await postRequest<Record<string, unknown>>(
      `/convai/agents/${parsed.agent_id}/run-tests`,
      body
    );

    if (parsed.response_format === ResponseFormat.JSON) {
      return textResult(formatResponse(invocation, parsed.response_format, "generic"));
    }
    return textResult(formatTestInvocationMarkdown(invocation));
  }
};

/**
 * Gets the results of a test run
 */
export const elevenlabs_get_test_invocation = {
  name: "elevenlabs_get_test_invocation",
  description: `Read the results of a test run (a test invocation).

Args:
  - test_invocation_id (string): The id returned by elevenlabs_run_agent_tests
  - response_format ('markdown' | 'json'): Output format. Use 'json' for full per-run detail (agent_responses, condition_result, metadata)

Returns:
  The invocation with each test run's status (pending, passed, failed, cancelled) and evaluation rationale.

Examples:
  - Use when: "Did the tests pass?" after elevenlabs_run_agent_tests

Error Handling:
  - Returns "Error: Resource not found" if the invocation doesn't exist`,

  zodSchema: GetTestInvocationSchema,

  annotations: {
    readOnlyHint: true,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: true
  },

  handler: async (args: unknown) => {
    const parsed = GetTestInvocationSchema.parse(args);
    const invocation = await getRequest<Record<string, unknown>>(
      `/convai/test-invocations/${parsed.test_invocation_id}`
    );

    if (parsed.response_format === ResponseFormat.JSON) {
      return textResult(formatResponse(invocation, parsed.response_format, "generic"));
    }
    return textResult(formatTestInvocationMarkdown(invocation));
  }
};

// ============================================================================
// Conversation simulation
// ============================================================================

/**
 * Simulates a conversation with an agent
 */
export const elevenlabs_simulate_conversation = {
  name: "elevenlabs_simulate_conversation",
  description: `Run a text conversation between an agent and an AI-simulated user, and return the transcript and analysis.

Uses the non-streaming endpoint and waits for the whole simulation, which can take a while. ElevenLabs marks this endpoint deprecated (removal announced for 31 Oct 2026) in favour of simulation tests: elevenlabs_create_agent_test with type 'simulation' plus elevenlabs_run_agent_tests. No phone call is placed and the agent is not changed.

Args:
  - agent_id (string): Agent to simulate
  - simulation_specification (object):
    - simulated_user_config (object, required): the simulated user's agent config, e.g. {"first_message": "Hi", "prompt": {"prompt": "You are a customer who wants to ..."}}
    - tool_mock_config (object): mocked tool results keyed by tool name: {"lookup_order": {"default_return_value": "{\\"status\\": \\"shipped\\"}", "default_is_error": false}}
    - partial_conversation_history (array): turns to start from
    - dynamic_variables (object): dynamic variable values
  - extra_evaluation_criteria (array): [{"id": "...", "name": "...", "conversation_goal_prompt": "..."}]
  - new_turns_limit (number): Max new turns (max 100, API default 100)
  - response_format ('markdown' | 'json'): Output format

Returns:
  simulated_conversation (transcript) and analysis (call_successful, transcript_summary, evaluation results).

Examples:
  - Use when: "Simulate a caller who wants a refund and see how the candidate agent handles it"

Error Handling:
  - Returns "Error: Agent not found" if agent_id doesn't exist
  - May time out for long simulations; lower new_turns_limit or use a simulation test`,

  zodSchema: SimulateConversationSchema,

  annotations: {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: false,
    openWorldHint: true
  },

  handler: async (args: unknown) => {
    const parsed = SimulateConversationSchema.parse(args);

    // Body: Body_Simulates_a_conversation_v1_convai_agents__agent_id__simulate_conversation_post
    const body: Record<string, unknown> = {
      simulation_specification: parsed.simulation_specification,
      ...(parsed.extra_evaluation_criteria !== undefined && {
        extra_evaluation_criteria: parsed.extra_evaluation_criteria
      }),
      ...(parsed.new_turns_limit !== undefined && { new_turns_limit: parsed.new_turns_limit })
    };

    const result = await postRequest<{
      simulated_conversation?: Array<Record<string, unknown>>;
      analysis?: Record<string, unknown>;
    }>(`/convai/agents/${parsed.agent_id}/simulate-conversation`, body);

    if (parsed.response_format === ResponseFormat.JSON) {
      return textResult(formatResponse(result, parsed.response_format, "generic"));
    }

    const turns = result.simulated_conversation || [];
    const analysis = result.analysis || {};
    let markdown = `# Simulated Conversation (${turns.length} turns)\n\n`;
    if (analysis.call_successful !== undefined) {
      markdown += `- **Call Successful**: ${String(analysis.call_successful)}\n`;
    }
    if (analysis.transcript_summary) {
      markdown += `- **Summary**: ${String(analysis.transcript_summary)}\n`;
    }
    markdown += `\n## Transcript\n\n`;
    for (const turn of turns) {
      const toolCalls = Array.isArray(turn.tool_calls) && turn.tool_calls.length > 0
        ? ` [tool calls: ${(turn.tool_calls as Array<Record<string, unknown>>).map((c) => String(c.tool_name ?? "?")).join(", ")}]`
        : "";
      markdown += `**${String(turn.role)}**: ${String(turn.message ?? "")}${toolCalls}\n\n`;
    }
    if (analysis.evaluation_criteria_results) {
      markdown += `## Evaluation Results\n\n\`\`\`json\n${JSON.stringify(analysis.evaluation_criteria_results, null, 2)}\n\`\`\`\n`;
    }
    return textResult(truncateIfNeeded(markdown));
  }
};

// ============================================================================
// Conversation feedback
// ============================================================================

/**
 * Sends feedback for a conversation
 */
export const elevenlabs_send_conversation_feedback = {
  name: "elevenlabs_send_conversation_feedback",
  description: `Send 'like' or 'dislike' feedback for a conversation.

Records a rating on the conversation in ElevenLabs. This writes to the conversation record but does not change the agent.

Args:
  - conversation_id (string): Conversation to rate
  - feedback ('like' | 'dislike'): The rating

Returns:
  Confirmation message.

Examples:
  - Use when: "Mark conversation conv_abc123 as a bad conversation"

Error Handling:
  - Returns "Error: Resource not found" if conversation_id doesn't exist`,

  zodSchema: SendConversationFeedbackSchema,

  annotations: {
    readOnlyHint: false,
    destructiveHint: false,
    idempotentHint: true,
    openWorldHint: true
  },

  handler: async (args: unknown) => {
    const parsed = SendConversationFeedbackSchema.parse(args);
    // Body: ConversationFeedbackRequestModel
    await postRequest(`/convai/conversations/${parsed.conversation_id}/feedback`, {
      feedback: parsed.feedback
    });
    return textResult(
      `Recorded feedback "${String(parsed.feedback)}" for conversation ${parsed.conversation_id}`
    );
  }
};
