/**
 * Tests for agent improvement lifecycle tools
 *
 * Covers duplication, workspace tool records, agent tests, test invocations,
 * conversation simulation and conversation feedback. HTTP is mocked via axios.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import axios, { AxiosRequestConfig } from "axios";
import {
  buildQueryString,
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
} from "../../tools/lifecycle-tools.js";
import { ResponseFormat } from "../../types.js";

vi.mock("axios");
const mockedAxios = vi.mocked(axios);

type Call = AxiosRequestConfig & { data?: Record<string, unknown> };
const lastCall = (): Call => mockedAxios.mock.calls[mockedAxios.mock.calls.length - 1][0] as unknown as Call;

function mockApiError(status: number, detail: string) {
  mockedAxios.mockRejectedValueOnce({ response: { status, data: { detail } }, isAxiosError: true });
  vi.mocked(axios.isAxiosError).mockReturnValue(true);
}

describe("Lifecycle Tools", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.ELEVENLABS_API_KEY = "test_api_key_12345";
  });

  describe("buildQueryString", () => {
    it("repeats array keys and skips undefined values", () => {
      expect(buildQueryString({ a: "x", b: undefined, types: ["client", "webhook"], n: 5 }))
        .toBe("?a=x&types=client&types=webhook&n=5");
    });

    it("returns an empty string when nothing is set", () => {
      expect(buildQueryString({ a: undefined })).toBe("");
    });
  });

  describe("elevenlabs_duplicate_agent", () => {
    it("has accurate annotations", () => {
      expect(elevenlabs_duplicate_agent.name).toBe("elevenlabs_duplicate_agent");
      expect(elevenlabs_duplicate_agent.annotations).toMatchObject({
        readOnlyHint: false, destructiveHint: false, idempotentHint: false
      });
    });

    it("POSTs to /duplicate with the name", async () => {
      mockedAxios.mockResolvedValueOnce({ data: { agent_id: "ag_copy" } });
      const result = await elevenlabs_duplicate_agent.handler({
        agent_id: "ag_source", name: "Support Agent (candidate)"
      });
      const call = lastCall();
      expect(call.method).toBe("POST");
      expect(call.url).toMatch(/\/convai\/agents\/ag_source\/duplicate$/);
      expect(call.data).toEqual({ name: "Support Agent (candidate)" });
      expect(result.content[0].text).toContain("ag_copy");
    });

    it("sends an empty body when no name is given and supports JSON", async () => {
      mockedAxios.mockResolvedValueOnce({ data: { agent_id: "ag_copy" } });
      const result = await elevenlabs_duplicate_agent.handler({
        agent_id: "ag_source", response_format: ResponseFormat.JSON
      });
      expect(lastCall().data).toEqual({});
      expect(JSON.parse(result.content[0].text)).toEqual({ agent_id: "ag_copy" });
    });

    it("propagates API errors", async () => {
      mockApiError(404, "Agent not found");
      await expect(elevenlabs_duplicate_agent.handler({ agent_id: "ag_missing" })).rejects.toThrow(/not found/i);
    });
  });

  describe("elevenlabs_create_client_tool", () => {
    it("has accurate annotations", () => {
      expect(elevenlabs_create_client_tool.annotations).toMatchObject({
        readOnlyHint: false, destructiveHint: false, idempotentHint: false
      });
    });

    it("POSTs a ToolRequestModel with a client tool_config", async () => {
      mockedAxios.mockResolvedValueOnce({ data: { id: "tool_new", tool_config: { type: "client", name: "show_card" } } });
      const result = await elevenlabs_create_client_tool.handler({
        name: "show_card",
        description: "Show a product card in the page",
        parameters: {
          properties: { sku: { type: "string", description: "Product SKU" } },
          required: ["sku"]
        },
        expects_response: true,
        response_timeout_secs: 30,
        response_mocks: [{ mock_result: "{\"shown\": true}" }]
      });
      const call = lastCall();
      expect(call.method).toBe("POST");
      expect(call.url).toMatch(/\/convai\/tools$/);
      expect(call.data).toEqual({
        tool_config: {
          type: "client",
          name: "show_card",
          description: "Show a product card in the page",
          parameters: {
            type: "object",
            properties: { sku: { type: "string", description: "Product SKU" } },
            required: ["sku"]
          },
          expects_response: true,
          response_timeout_secs: 30
        },
        response_mocks: [{ mock_result: "{\"shown\": true}" }]
      });
      expect(result.content[0].text).toContain("tool_new");
    });

    it("omits optional fields that were not given", async () => {
      mockedAxios.mockResolvedValueOnce({ data: { id: "tool_new" } });
      await elevenlabs_create_client_tool.handler({ name: "notify", description: "Notify the page" });
      expect(lastCall().data).toEqual({
        tool_config: { type: "client", name: "notify", description: "Notify the page" }
      });
    });

    it("rejects invalid names and timeouts", async () => {
      await expect(elevenlabs_create_client_tool.handler({ name: "bad name", description: "x" })).rejects.toThrow();
      await expect(elevenlabs_create_client_tool.handler({ name: "ok", description: "x", response_timeout_secs: 0 })).rejects.toThrow();
      await expect(elevenlabs_create_client_tool.handler({ name: "ok", description: "x", response_timeout_secs: 121 })).rejects.toThrow();
      expect(mockedAxios).not.toHaveBeenCalled();
    });

    it("propagates API errors", async () => {
      mockApiError(422, "Invalid tool");
      await expect(elevenlabs_create_client_tool.handler({ name: "ok", description: "x" })).rejects.toThrow();
    });
  });

  describe("elevenlabs_list_workspace_tools", () => {
    it("is read only", () => {
      expect(elevenlabs_list_workspace_tools.annotations).toMatchObject({
        readOnlyHint: true, destructiveHint: false, idempotentHint: true
      });
    });

    it("GETs /convai/tools with filters as query parameters", async () => {
      mockedAxios.mockResolvedValueOnce({
        data: {
          tools: [{ id: "tool_1", tool_config: { type: "client", name: "show_card", description: "Shows a card" } }],
          has_more: true,
          next_cursor: "cur_2"
        }
      });
      const result = await elevenlabs_list_workspace_tools.handler({
        search: "show", page_size: 10, types: ["client", "webhook"], used_by_agent_id: "ag_1", cursor: "cur_1"
      });
      const call = lastCall();
      expect(call.method).toBe("GET");
      expect(call.url).toMatch(/\/convai\/tools\?search=show&page_size=10&cursor=cur_1&types=client&types=webhook&used_by_agent_id=ag_1$/);
      expect(result.content[0].text).toContain("show_card");
      expect(result.content[0].text).toContain("tool_1");
      expect(result.content[0].text).toContain("cur_2");
    });

    it("returns raw JSON", async () => {
      const data = { tools: [], has_more: false };
      mockedAxios.mockResolvedValueOnce({ data });
      const result = await elevenlabs_list_workspace_tools.handler({ response_format: ResponseFormat.JSON });
      expect(lastCall().url).toMatch(/\/convai\/tools$/);
      expect(JSON.parse(result.content[0].text)).toEqual(data);
    });

    it("propagates API errors", async () => {
      mockApiError(401, "Unauthorized");
      await expect(elevenlabs_list_workspace_tools.handler({})).rejects.toThrow();
    });
  });

  describe("elevenlabs_get_workspace_tool", () => {
    it("GETs /convai/tools/{tool_id}", async () => {
      const data = { id: "tool_1", tool_config: { type: "client", name: "show_card" } };
      mockedAxios.mockResolvedValueOnce({ data });
      const result = await elevenlabs_get_workspace_tool.handler({ tool_id: "tool_1" });
      expect(lastCall().method).toBe("GET");
      expect(lastCall().url).toMatch(/\/convai\/tools\/tool_1$/);
      expect(JSON.parse(result.content[0].text)).toEqual(data);
      expect(elevenlabs_get_workspace_tool.annotations.readOnlyHint).toBe(true);
    });

    it("propagates API errors", async () => {
      mockApiError(404, "Tool not found");
      await expect(elevenlabs_get_workspace_tool.handler({ tool_id: "tool_x" })).rejects.toThrow(/not found/i);
    });
  });

  describe("elevenlabs_create_agent_test", () => {
    it("has accurate annotations", () => {
      expect(elevenlabs_create_agent_test.annotations).toMatchObject({
        readOnlyHint: false, destructiveHint: false, idempotentHint: false
      });
    });

    it("creates an llm test", async () => {
      mockedAxios.mockResolvedValueOnce({ data: { id: "test_1" } });
      const result = await elevenlabs_create_agent_test.handler({
        type: "llm",
        name: "Asks for order number",
        chat_history: [{ role: "user", time_in_call_secs: 0, message: "Where is my order?" }],
        success_condition: "The agent asks for the order number.",
        success_examples: [{ response: "Could you share your order number?" }],
        failure_examples: [{ response: "It has shipped." }],
        dynamic_variables: { customer_name: "Alex" }
      });
      const call = lastCall();
      expect(call.method).toBe("POST");
      expect(call.url).toMatch(/\/convai\/agent-testing\/create$/);
      expect(call.data).toEqual({
        type: "llm",
        name: "Asks for order number",
        chat_history: [{ role: "user", time_in_call_secs: 0, message: "Where is my order?" }],
        dynamic_variables: { customer_name: "Alex" },
        success_condition: "The agent asks for the order number.",
        success_examples: [{ response: "Could you share your order number?", type: "success" }],
        failure_examples: [{ response: "It has shipped.", type: "failure" }]
      });
      expect(result.content[0].text).toContain("test_1");
    });

    it("creates a tool call test with passthrough evaluation", async () => {
      mockedAxios.mockResolvedValueOnce({ data: { id: "test_2" } });
      const evaluation = {
        referenced_tool: { id: "tool_1", type: "webhook" },
        parameters: [{ path: "order_id", eval: { type: "exact", expected_value: "A1" } }],
        verify_absence: false
      };
      await elevenlabs_create_agent_test.handler({
        type: "tool", name: "Calls lookup", tool_call_parameters: evaluation, check_any_tool_matches: true
      });
      expect(lastCall().data).toEqual({
        type: "tool", name: "Calls lookup", tool_call_parameters: evaluation, check_any_tool_matches: true
      });
    });

    it("creates a simulation test with tool mocks", async () => {
      mockedAxios.mockResolvedValueOnce({ data: { id: "test_3" } });
      await elevenlabs_create_agent_test.handler({
        type: "simulation",
        name: "Reschedule flow",
        simulation_scenario: "A caller wants to move an appointment to next week.",
        success_conditions: ["The agent confirms the new date."],
        simulation_max_turns: 10,
        tool_mock_config: { mocking_strategy: "selected", fallback_strategy: "raise_error", mocked_tool_ids: ["tool_1"] },
        tool_mock_overrides: { tool_1: [{ mock_result: "{\"ok\": true}", is_error: false }] },
        dynamic_variables: { timezone: "UTC" }
      });
      expect(lastCall().data).toEqual({
        type: "simulation",
        name: "Reschedule flow",
        dynamic_variables: { timezone: "UTC" },
        simulation_scenario: "A caller wants to move an appointment to next week.",
        success_conditions: ["The agent confirms the new date."],
        simulation_max_turns: 10,
        tool_mock_config: { mocking_strategy: "selected", fallback_strategy: "raise_error", mocked_tool_ids: ["tool_1"] },
        tool_mock_overrides: { tool_1: [{ mock_result: "{\"ok\": true}", is_error: false }] }
      });
    });

    it("rejects fields from another test type", async () => {
      await expect(elevenlabs_create_agent_test.handler({
        type: "llm", name: "x", success_condition: "ok", simulation_scenario: "nope"
      })).rejects.toThrow(/not valid for test type 'llm': simulation_scenario/);
      expect(mockedAxios).not.toHaveBeenCalled();
    });

    it("requires success conditions for simulation tests", async () => {
      await expect(elevenlabs_create_agent_test.handler({
        type: "simulation", name: "x", simulation_scenario: "s"
      })).rejects.toThrow(/success_conditions/);
    });

    it("propagates API errors", async () => {
      mockApiError(422, "Invalid test");
      await expect(elevenlabs_create_agent_test.handler({ type: "llm", name: "x" })).rejects.toThrow();
    });
  });

  describe("elevenlabs_list_agent_tests", () => {
    it("GETs /convai/agent-testing with query parameters", async () => {
      mockedAxios.mockResolvedValueOnce({
        data: { tests: [{ id: "test_1", name: "Greets", type: "llm" }], has_more: false, next_cursor: null }
      });
      const result = await elevenlabs_list_agent_tests.handler({
        search: "Greet", page_size: 50, types: ["llm", "simulation"], parent_folder_id: "root"
      });
      expect(lastCall().method).toBe("GET");
      expect(lastCall().url).toMatch(/\/convai\/agent-testing\?search=Greet&page_size=50&parent_folder_id=root&types=llm&types=simulation$/);
      expect(result.content[0].text).toContain("Greets");
      expect(result.content[0].text).toContain("test_1");
      expect(elevenlabs_list_agent_tests.annotations.readOnlyHint).toBe(true);
    });

    it("propagates API errors", async () => {
      mockApiError(500, "Server error");
      await expect(elevenlabs_list_agent_tests.handler({})).rejects.toThrow();
    });
  });

  describe("elevenlabs_get_agent_test", () => {
    it("GETs /convai/agent-testing/{test_id}", async () => {
      const data = { id: "test_1", name: "Greets", type: "llm", success_condition: "ok" };
      mockedAxios.mockResolvedValueOnce({ data });
      const result = await elevenlabs_get_agent_test.handler({ test_id: "test_1" });
      expect(lastCall().method).toBe("GET");
      expect(lastCall().url).toMatch(/\/convai\/agent-testing\/test_1$/);
      expect(JSON.parse(result.content[0].text)).toEqual(data);
      expect(elevenlabs_get_agent_test.annotations.readOnlyHint).toBe(true);
    });

    it("propagates API errors", async () => {
      mockApiError(404, "Test not found");
      await expect(elevenlabs_get_agent_test.handler({ test_id: "test_x" })).rejects.toThrow(/not found/i);
    });
  });

  describe("elevenlabs_run_agent_tests", () => {
    const invocation = {
      id: "inv_1",
      agent_id: "ag_1",
      branch_id: "br_1",
      test_runs: [
        { test_run_id: "r1", test_id: "test_1", test_name: "Greets", status: "passed", condition_result: { result: "success", rationale: "Greeted." } },
        { test_run_id: "r2", test_id: "test_2", test_name: "Asks", status: "pending" }
      ]
    };

    it("has accurate annotations", () => {
      expect(elevenlabs_run_agent_tests.annotations).toMatchObject({
        readOnlyHint: false, destructiveHint: false, idempotentHint: false
      });
    });

    it("POSTs a RunAgentTestsRequestModel", async () => {
      mockedAxios.mockResolvedValueOnce({ data: invocation });
      const override = { conversation_config: { agent: { prompt: { prompt: "Candidate prompt" } } } };
      const result = await elevenlabs_run_agent_tests.handler({
        agent_id: "ag_1",
        tests: [{ test_id: "test_1" }, { test_id: "test_2", workflow_node_id: "node_1" }],
        branch_id: "br_1",
        name: "Candidate run",
        repeat_count: 3,
        agent_config_override: override
      });
      const call = lastCall();
      expect(call.method).toBe("POST");
      expect(call.url).toMatch(/\/convai\/agents\/ag_1\/run-tests$/);
      expect(call.data).toEqual({
        tests: [{ test_id: "test_1" }, { test_id: "test_2", workflow_node_id: "node_1" }],
        branch_id: "br_1",
        name: "Candidate run",
        repeat_count: 3,
        agent_config_override: override
      });
      const text = result.content[0].text;
      expect(text).toContain("inv_1");
      expect(text).toContain("passed: 1");
      expect(text).toContain("pending: 1");
      expect(text).toContain("Greeted.");
    });

    it("sends only tests when nothing else is given", async () => {
      mockedAxios.mockResolvedValueOnce({ data: invocation });
      await elevenlabs_run_agent_tests.handler({ agent_id: "ag_1", tests: [{ test_id: "test_1" }] });
      expect(lastCall().data).toEqual({ tests: [{ test_id: "test_1" }] });
    });

    it("requires at least one test", async () => {
      await expect(elevenlabs_run_agent_tests.handler({ agent_id: "ag_1", tests: [] })).rejects.toThrow();
    });

    it("propagates API errors", async () => {
      mockApiError(404, "Agent not found");
      await expect(elevenlabs_run_agent_tests.handler({ agent_id: "ag_x", tests: [{ test_id: "t" }] })).rejects.toThrow(/not found/i);
    });
  });

  describe("elevenlabs_get_test_invocation", () => {
    it("GETs /convai/test-invocations/{id}", async () => {
      const data = { id: "inv_1", ran_against_draft: false, test_runs: [{ test_id: "test_1", status: "failed" }] };
      mockedAxios.mockResolvedValueOnce({ data });
      const result = await elevenlabs_get_test_invocation.handler({ test_invocation_id: "inv_1" });
      expect(lastCall().method).toBe("GET");
      expect(lastCall().url).toMatch(/\/convai\/test-invocations\/inv_1$/);
      expect(result.content[0].text).toContain("failed: 1");
      expect(elevenlabs_get_test_invocation.annotations.readOnlyHint).toBe(true);
    });

    it("returns raw JSON", async () => {
      const data = { id: "inv_1", test_runs: [] };
      mockedAxios.mockResolvedValueOnce({ data });
      const result = await elevenlabs_get_test_invocation.handler({ test_invocation_id: "inv_1", response_format: ResponseFormat.JSON });
      expect(JSON.parse(result.content[0].text)).toEqual(data);
    });

    it("propagates API errors", async () => {
      mockApiError(404, "Invocation not found");
      await expect(elevenlabs_get_test_invocation.handler({ test_invocation_id: "inv_x" })).rejects.toThrow(/not found/i);
    });
  });

  describe("elevenlabs_simulate_conversation", () => {
    it("has accurate annotations", () => {
      expect(elevenlabs_simulate_conversation.annotations).toMatchObject({
        readOnlyHint: false, destructiveHint: false, idempotentHint: false
      });
    });

    it("POSTs to the non-streaming simulate-conversation endpoint", async () => {
      mockedAxios.mockResolvedValueOnce({
        data: {
          simulated_conversation: [
            { role: "user", message: "Hi, I need to change my booking.", time_in_call_secs: 0 },
            { role: "agent", message: "Sure, let me check.", time_in_call_secs: 2, tool_calls: [{ tool_name: "lookup_booking" }] }
          ],
          analysis: { call_successful: "success", transcript_summary: "Booking changed." }
        }
      });
      const spec = {
        simulated_user_config: { first_message: "Hi", prompt: { prompt: "You want to change a booking." } },
        tool_mock_config: { lookup_booking: { default_return_value: "{\"found\": true}" } },
        dynamic_variables: { customer_name: "Alex" }
      };
      const criteria = [{ id: "c1", name: "Resolved", conversation_goal_prompt: "Was the booking changed?" }];
      const result = await elevenlabs_simulate_conversation.handler({
        agent_id: "ag_1", simulation_specification: spec, extra_evaluation_criteria: criteria, new_turns_limit: 8
      });
      const call = lastCall();
      expect(call.method).toBe("POST");
      expect(call.url).toMatch(/\/convai\/agents\/ag_1\/simulate-conversation$/);
      expect(call.data).toEqual({ simulation_specification: spec, extra_evaluation_criteria: criteria, new_turns_limit: 8 });
      const text = result.content[0].text;
      expect(text).toContain("Booking changed.");
      expect(text).toContain("lookup_booking");
    });

    it("requires simulated_user_config", async () => {
      await expect(elevenlabs_simulate_conversation.handler({
        agent_id: "ag_1", simulation_specification: {}
      })).rejects.toThrow();
    });

    it("propagates API errors", async () => {
      mockApiError(404, "Agent not found");
      await expect(elevenlabs_simulate_conversation.handler({
        agent_id: "ag_x", simulation_specification: { simulated_user_config: {} }
      })).rejects.toThrow(/not found/i);
    });
  });

  describe("elevenlabs_send_conversation_feedback", () => {
    it("has accurate annotations", () => {
      expect(elevenlabs_send_conversation_feedback.annotations).toMatchObject({
        readOnlyHint: false, destructiveHint: false, idempotentHint: true
      });
    });

    it("POSTs ConversationFeedbackRequestModel", async () => {
      mockedAxios.mockResolvedValueOnce({ data: {} });
      const result = await elevenlabs_send_conversation_feedback.handler({
        conversation_id: "conv_1", feedback: "dislike"
      });
      expect(lastCall().method).toBe("POST");
      expect(lastCall().url).toMatch(/\/convai\/conversations\/conv_1\/feedback$/);
      expect(lastCall().data).toEqual({ feedback: "dislike" });
      expect(result.content[0].text).toContain("dislike");
    });

    it("rejects invalid feedback values", async () => {
      await expect(elevenlabs_send_conversation_feedback.handler({
        conversation_id: "conv_1", feedback: "great"
      })).rejects.toThrow();
    });

    it("propagates API errors", async () => {
      mockApiError(404, "Conversation not found");
      await expect(elevenlabs_send_conversation_feedback.handler({
        conversation_id: "conv_x", feedback: "like"
      })).rejects.toThrow(/not found/i);
    });
  });
});
