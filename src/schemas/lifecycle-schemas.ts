/**
 * @fileoverview Zod validation schemas for the agent improvement lifecycle
 * @description Input schemas for duplicating agents, managing workspace tool records,
 * creating and running agent tests, simulating conversations and sending conversation
 * feedback. Field names, limits and enums follow the ElevenLabs OpenAPI specification
 * (https://api.elevenlabs.io/openapi.json). Where the API accepts a large nested union
 * (agent config overrides, tool call evaluation, chat history entries) the schema
 * validates the outer shape and passes the remaining fields through unchanged, so no
 * field the caller supplies is silently dropped.
 * @module schemas/lifecycle-schemas
 */

import { z } from "zod";
import {
  AgentIdSchema,
  ConversationIdSchema,
  ResponseFormatSchema
} from "./common-schemas.js";

// ============================================================================
// Shared building blocks
// ============================================================================

/**
 * Generic identifier schema for ElevenLabs resources (tests, tools, invocations, branches).
 * @type {z.ZodString}
 */
const ResourceIdSchema = (label: string) => z.string()
  .min(1, `${label} is required`)
  .regex(/^[a-zA-Z0-9_-]+$/, `${label} must contain only alphanumeric characters, hyphens, and underscores`);

/**
 * Cursor pagination page size (spec: integer 1-100).
 */
const PageSizeSchema = z.number()
  .int("page_size must be an integer")
  .min(1, "page_size must be at least 1")
  .max(100, "page_size must not exceed 100")
  .optional()
  .describe("Maximum number of items to return (1-100, API default 30)");

const CursorSchema = z.string()
  .min(1)
  .optional()
  .describe("Cursor returned as next_cursor by a previous call, used to fetch the next page");

/**
 * Dynamic variables map (spec: object with additionalProperties: true).
 */
export const DynamicVariablesSchema = z.record(z.string(), z.unknown())
  .describe("Dynamic variable values keyed by variable name, substituted into the agent config (e.g. {\"customer_name\": \"Alex\"})");

/**
 * One response mock for a tool (spec: ToolResponseMockConfig-Input).
 */
export const ToolResponseMockSchema = z.object({
  mock_result: z.string()
    .describe("The return value the LLM sees when this mock is active"),
  is_error: z.boolean()
    .optional()
    .describe("If true, the mock result is surfaced to the LLM as a tool error"),
  parameter_conditions: z.array(z.record(z.string(), z.unknown()))
    .optional()
    .describe("Conditions on the tool call parameters (spec: UnitTestToolCallParameter objects, passed through). Empty or omitted means the mock always activates")
}).passthrough();

/**
 * One transcript turn (spec: ConversationHistoryTranscriptCommonModel-Input).
 * Only the required fields are validated; every other field is passed through.
 */
export const TranscriptTurnSchema = z.object({
  role: z.enum(["user", "agent"]).describe("Who spoke this turn"),
  time_in_call_secs: z.number().describe("Seconds into the call when this turn happened"),
  message: z.string().nullable().optional().describe("Text of the turn")
}).passthrough();

// ============================================================================
// Agent duplication
// ============================================================================

/**
 * Schema for duplicating an agent.
 * @description Body: Body_Duplicate_Agent_v1_convai_agents__agent_id__duplicate_post.
 */
export const DuplicateAgentSchema = z.object({
  agent_id: AgentIdSchema.describe("ID of the agent to copy"),
  name: z.string()
    .min(1, "Name cannot be empty")
    .optional()
    .describe("Name for the new agent (e.g. 'Support Agent (candidate)'). Omit to let the API choose"),
  response_format: ResponseFormatSchema
}).passthrough();

// ============================================================================
// Workspace tool records
// ============================================================================

/**
 * JSON schema for client tool parameters (spec: ObjectJsonSchemaProperty-Input).
 * The top level must be an object schema; nested property schemas are passed through.
 */
export const ToolParametersObjectSchema = z.object({
  type: z.literal("object").optional().describe("Always 'object' for the top level"),
  properties: z.record(z.string(), z.record(z.string(), z.unknown()))
    .describe("Property schemas keyed by parameter name, e.g. {\"order_id\": {\"type\": \"string\", \"description\": \"Order ID\"}}"),
  required: z.array(z.string()).optional().describe("Names of required parameters"),
  description: z.string().optional().describe("Optional description of the parameter object")
}).passthrough();

/**
 * Schema for creating a client tool record.
 * @description Body: ToolRequestModel with tool_config of type ClientToolConfig-Input.
 */
export const CreateClientToolSchema = z.object({
  name: z.string()
    .regex(/^[a-zA-Z0-9_-]{1,64}$/, "Tool name must be 1-64 characters: letters, digits, hyphens, underscores")
    .describe("Tool name the LLM calls (e.g. 'show_product_card')"),
  description: z.string()
    .min(1, "Description is required")
    .describe("When the tool should be used and what it does"),
  parameters: ToolParametersObjectSchema
    .optional()
    .describe("JSON schema for the parameters the LLM provides"),
  expects_response: z.boolean()
    .optional()
    .describe("If true, the conversation waits for the client to return a result that is passed to the LLM (API default false)"),
  response_timeout_secs: z.number()
    .int("response_timeout_secs must be an integer")
    .min(-1, "response_timeout_secs must be between -1 and 120")
    .max(120, "response_timeout_secs must be between -1 and 120")
    .refine((v) => v !== 0, "response_timeout_secs must be 1-120, or -1 to wait indefinitely")
    .optional()
    .describe("Seconds to wait for the client result, 1-120, or -1 to wait indefinitely (requires expects_response). API default 20"),
  response_mocks: z.array(ToolResponseMockSchema)
    .optional()
    .describe("Mock responses used when this tool is mocked in tests and simulations. Evaluated top to bottom; first match wins"),
  response_format: ResponseFormatSchema
}).passthrough();

/**
 * Tool type filter values (spec: ToolTypeFilter).
 */
export const TOOL_TYPE_FILTERS = ["webhook", "client", "api_integration_webhook"] as const;

/**
 * Schema for listing workspace tool records.
 * @description Query parameters of GET /v1/convai/tools.
 */
export const ListWorkspaceToolsSchema = z.object({
  search: z.string().optional().describe("Return only tools whose names start with this string"),
  page_size: PageSizeSchema,
  cursor: CursorSchema,
  types: z.array(z.enum(TOOL_TYPE_FILTERS))
    .optional()
    .describe("Return only tools of these types"),
  used_by_agent_id: AgentIdSchema
    .optional()
    .describe("Return only tools referenced by this agent's main branch"),
  response_format: ResponseFormatSchema
}).passthrough();

/**
 * Schema for fetching one workspace tool record.
 */
export const GetWorkspaceToolSchema = z.object({
  tool_id: ResourceIdSchema("Tool ID").describe("ID of the tool record"),
  response_format: ResponseFormatSchema
}).passthrough();

// ============================================================================
// Agent tests
// ============================================================================

/**
 * Test types that can be created (spec: CreateResponseUnitTestRequest type "llm",
 * CreateToolCallUnitTestRequest type "tool", CreateSimulationTestRequest type "simulation").
 */
export const AGENT_TEST_TYPES = ["llm", "tool", "simulation"] as const;

/**
 * Mock behaviour for a simulation test (spec: SimulationToolMockBehaviorConfig).
 */
export const SimulationToolMockBehaviorSchema = z.object({
  mocking_strategy: z.enum(["all", "selected", "none"])
    .optional()
    .describe("'all' mocks every mockable tool, 'selected' mocks only mocked_tool_ids, 'none' disables mocking (API default)"),
  fallback_strategy: z.enum(["call_real_tool", "raise_error"])
    .optional()
    .describe("What happens when no mock matches a tool call (API default raise_error)"),
  mocked_tool_ids: z.array(z.string().min(1))
    .optional()
    .describe("Tool IDs to mock when mocking_strategy is 'selected'")
}).passthrough();

/**
 * Schema for creating an agent test.
 * @description Body: one of CreateResponseUnitTestRequest, CreateToolCallUnitTestRequest,
 * CreateSimulationTestRequest, selected by `type`. Fields that belong to another test type
 * are rejected by the handler.
 */
export const CreateAgentTestSchema = z.object({
  type: z.enum(AGENT_TEST_TYPES)
    .describe("'llm' judges the next agent response, 'tool' checks the next tool call, 'simulation' runs a multi-turn simulated conversation"),
  name: z.string().min(1, "Test name is required").describe("Test name"),

  // Common to all test types
  chat_history: z.array(TranscriptTurnSchema)
    .optional()
    .describe("Conversation so far; the agent's next turn is evaluated (llm/tool) or the simulation continues from it"),
  dynamic_variables: DynamicVariablesSchema.optional(),
  parent_folder_id: z.string().min(1).optional().describe("Folder to create the test in (default: root)"),
  environment: z.string().min(1).optional().describe("Environment used to resolve environment-specific values (default 'production')"),
  conversation_initiation_source: z.string().min(1)
    .optional()
    .describe("Simulate the test as if the conversation originated from this channel (spec enum ConversationInitiationSource, e.g. 'widget', 'twilio', 'sip_trunk')"),
  from_conversation_metadata: z.record(z.string(), z.unknown())
    .optional()
    .describe("Metadata of a conversation this test was created from (spec: TestFromConversationMetadata-Input, passed through)"),

  // type "llm"
  success_condition: z.string()
    .optional()
    .describe("llm and simulation: prompt that decides whether the response succeeded (for simulation this is the deprecated single criterion; prefer success_conditions)"),
  success_examples: z.array(z.object({
    response: z.string(),
    type: z.literal("success").default("success")
  }).passthrough())
    .max(5, "At most 5 success examples")
    .optional()
    .describe("llm only: example responses that should pass (max 5)"),
  failure_examples: z.array(z.object({
    response: z.string(),
    type: z.literal("failure").default("failure")
  }).passthrough())
    .max(5, "At most 5 failure examples")
    .optional()
    .describe("llm only: example responses that should fail (max 5)"),

  // type "tool"
  tool_call_parameters: z.record(z.string(), z.unknown())
    .optional()
    .describe("tool only: how to evaluate the agent's tool call (spec: UnitTestToolCallEvaluationModel-Input with parameters, referenced_tool, verify_absence, workflow_node_transition, guardrail_trigger; passed through)"),
  check_any_tool_matches: z.boolean()
    .optional()
    .describe("tool only: pass if any returned tool call matches, instead of failing when more than one tool is called"),

  // type "simulation"
  success_conditions: z.array(z.string())
    .max(30, "At most 30 success conditions")
    .optional()
    .describe("simulation only: prompts that decide whether the simulation succeeded (all are evaluated)"),
  simulation_scenario: z.string()
    .optional()
    .describe("simulation only: scenario and persona for the simulated user"),
  simulation_max_turns: z.number().int().min(1).max(50)
    .optional()
    .describe("simulation only: maximum conversation turns (1-50, API default 5)"),
  simulation_environment: z.string().min(1)
    .optional()
    .describe("simulation only: environment to run the simulation in (default 'production')"),
  tool_mock_config: SimulationToolMockBehaviorSchema
    .optional()
    .describe("simulation only: which tools to mock and what happens when no mock matches"),
  tool_mock_overrides: z.record(z.string(), z.array(ToolResponseMockSchema))
    .optional()
    .describe("simulation only: test-specific response mocks keyed by tool ID, applied ahead of the tool's shared response_mocks. Only affect mocked tools"),
  evaluation_model: z.string().min(1).optional().describe("simulation only: LLM used to evaluate the result"),
  simulated_user_model: z.string().min(1).optional().describe("simulation only: LLM that plays the user"),

  response_format: ResponseFormatSchema
}).passthrough();

/**
 * Fields accepted by each test type in addition to the common fields.
 */
export const AGENT_TEST_TYPE_FIELDS: Record<typeof AGENT_TEST_TYPES[number], readonly string[]> = {
  llm: ["success_condition", "success_examples", "failure_examples"],
  tool: ["tool_call_parameters", "check_any_tool_matches"],
  simulation: [
    "success_condition", "success_conditions", "simulation_scenario", "simulation_max_turns",
    "simulation_environment", "tool_mock_config", "tool_mock_overrides",
    "evaluation_model", "simulated_user_model"
  ]
};

/**
 * Fields accepted by every test type.
 */
export const AGENT_TEST_COMMON_FIELDS = [
  "name", "chat_history", "dynamic_variables", "parent_folder_id", "environment",
  "conversation_initiation_source", "from_conversation_metadata"
] as const;

/**
 * Schema for listing agent tests.
 * @description Query parameters of GET /v1/convai/agent-testing.
 */
export const ListAgentTestsSchema = z.object({
  search: z.string().optional().describe("Filter tests and folders by name"),
  page_size: PageSizeSchema,
  cursor: CursorSchema,
  parent_folder_id: z.string().min(1).optional().describe("Only items in this folder; use 'root' for the root folder"),
  types: z.array(z.enum(["llm", "tool", "simulation", "folder"]))
    .optional()
    .describe("Only return tests or folders of these types"),
  response_format: ResponseFormatSchema
}).passthrough();

/**
 * Schema for fetching one agent test.
 */
export const GetAgentTestSchema = z.object({
  test_id: ResourceIdSchema("Test ID").describe("ID of the test"),
  response_format: ResponseFormatSchema
}).passthrough();

/**
 * One test to run (spec: SingleTestRunRequestModel).
 */
export const SingleTestRunSchema = z.object({
  test_id: ResourceIdSchema("Test ID").describe("ID of the test to run"),
  workflow_node_id: z.string().min(1).optional().describe("Workflow node to run the test on (default: the agent's default node)"),
  root_folder_id: z.string().min(1).optional().describe("Root folder to run the test on"),
  root_folder_name: z.string().min(1).optional().describe("Root folder name to run the test on")
}).passthrough();

/**
 * Schema for running tests on an agent.
 * @description Body: RunAgentTestsRequestModel.
 */
export const RunAgentTestsSchema = z.object({
  agent_id: AgentIdSchema.describe("Agent to run the tests against"),
  tests: z.array(SingleTestRunSchema)
    .min(1, "At least one test is required")
    .max(5000, "At most 5000 tests")
    .describe("Tests to run, e.g. [{\"test_id\": \"test_abc\"}]"),
  branch_id: z.string().min(1)
    .optional()
    .describe("Branch to run the tests on (default: the agent's main branch)"),
  name: z.string().min(1).max(256)
    .optional()
    .describe("Optional name for this test invocation"),
  repeat_count: z.number().int().min(1).max(50)
    .optional()
    .describe("Run each test this many times (1-50, API default 1); results are grouped when above 1"),
  agent_config_override: z.object({
    conversation_config: z.record(z.string(), z.unknown()).optional()
      .describe("Conversation config fields to change for this run only (spec: ConversationalConfigAPIModel-Input, passed through)"),
    platform_settings: z.record(z.string(), z.unknown()).optional()
      .describe("Platform settings fields to change for this run only (spec: AgentPlatformSettingsRequestModel, passed through)"),
    workflow: z.record(z.string(), z.unknown()).nullable().optional()
      .describe("A workflow that replaces the agent's workflow for this run (spec: AgentWorkflowRequestModel, passed through)")
  }).passthrough()
    .optional()
    .describe("Config overrides for this run only. Fields left out keep the agent's values; the agent itself is not changed"),
  response_format: ResponseFormatSchema
}).passthrough();

/**
 * Schema for reading a test invocation (the results of a run).
 */
export const GetTestInvocationSchema = z.object({
  test_invocation_id: ResourceIdSchema("Test invocation ID")
    .describe("ID returned as `id` by elevenlabs_run_agent_tests"),
  response_format: ResponseFormatSchema
}).passthrough();

// ============================================================================
// Conversation simulation
// ============================================================================

/**
 * Schema for simulating a conversation (non-streaming).
 * @description Body: Body_Simulates_a_conversation_v1_convai_agents__agent_id__simulate_conversation_post.
 */
export const SimulateConversationSchema = z.object({
  agent_id: AgentIdSchema.describe("Agent to simulate a conversation with"),
  simulation_specification: z.object({
    simulated_user_config: z.record(z.string(), z.unknown())
      .describe("Config of the simulated user (spec: AgentConfigAPIModel-Input, passed through), e.g. {\"first_message\": \"Hi\", \"prompt\": {\"prompt\": \"You are a customer who wants to ...\"}}"),
    tool_mock_config: z.record(z.string(), z.object({
      default_return_value: z.string().optional().describe("Value returned to the agent (API default 'Tool Called.')"),
      default_is_error: z.boolean().optional().describe("Return the value as a tool error")
    }).passthrough())
      .optional()
      .describe("Mocked tool results keyed by tool name (spec: ToolMockConfig)"),
    partial_conversation_history: z.array(TranscriptTurnSchema)
      .optional()
      .describe("Conversation to start the simulation from. Empty starts fresh"),
    dynamic_variables: DynamicVariablesSchema.optional()
  }).passthrough()
    .describe("How the conversation should be simulated (spec: ConversationSimulationSpecification)"),
  extra_evaluation_criteria: z.array(z.object({
    id: z.string().min(1).describe("Unique criterion ID"),
    name: z.string().min(1).describe("Criterion name"),
    conversation_goal_prompt: z.string().max(2000).describe("Prompt used to evaluate the conversation (max 2000 chars)")
  }).passthrough())
    .optional()
    .describe("Additional evaluation criteria (spec: PromptEvaluationCriteria)"),
  new_turns_limit: z.number().int().min(1).max(100)
    .optional()
    .describe("Maximum number of new turns to generate (max 100, API default 100)"),
  response_format: ResponseFormatSchema
}).passthrough();

// ============================================================================
// Conversation feedback
// ============================================================================

/**
 * Schema for sending conversation feedback.
 * @description Body: ConversationFeedbackRequestModel.
 */
export const SendConversationFeedbackSchema = z.object({
  conversation_id: ConversationIdSchema,
  feedback: z.enum(["like", "dislike"])
    .nullable()
    .describe("'like' or 'dislike'. The API also accepts null; its effect is not documented")
}).passthrough();

// Type exports
export type DuplicateAgentInput = z.infer<typeof DuplicateAgentSchema>;
export type CreateClientToolInput = z.infer<typeof CreateClientToolSchema>;
export type ListWorkspaceToolsInput = z.infer<typeof ListWorkspaceToolsSchema>;
export type GetWorkspaceToolInput = z.infer<typeof GetWorkspaceToolSchema>;
export type CreateAgentTestInput = z.infer<typeof CreateAgentTestSchema>;
export type ListAgentTestsInput = z.infer<typeof ListAgentTestsSchema>;
export type GetAgentTestInput = z.infer<typeof GetAgentTestSchema>;
export type RunAgentTestsInput = z.infer<typeof RunAgentTestsSchema>;
export type GetTestInvocationInput = z.infer<typeof GetTestInvocationSchema>;
export type SimulateConversationInput = z.infer<typeof SimulateConversationSchema>;
export type SendConversationFeedbackInput = z.infer<typeof SendConversationFeedbackSchema>;
