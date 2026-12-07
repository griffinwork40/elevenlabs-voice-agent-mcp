/**
 * Tests for agent management tools
 *
 * Tests CRUD operations for voice agents.
 */

import { describe, it, expect, vi, beforeEach } from "vitest";
import axios, { AxiosRequestConfig } from "axios";
import {
  elevenlabs_create_agent,
  elevenlabs_get_agent,
  elevenlabs_update_agent,
  elevenlabs_delete_agent,
  elevenlabs_list_agents,
  elevenlabs_update_agent_privacy
} from "../../tools/agent-tools.js";
import { mockAgent, mockAgentMinimal, mockAgentWithLegacyTools, validCreateAgentInput } from "../mocks/fixtures.js";
import { ResponseFormat } from "../../types.js";

// Mock axios
vi.mock("axios");
const mockedAxios = vi.mocked(axios);

describe("Agent Tools", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    process.env.ELEVENLABS_API_KEY = "test_api_key_12345";
  });

  describe("elevenlabs_create_agent", () => {
    it("should have correct tool metadata", () => {
      expect(elevenlabs_create_agent.name).toBe("elevenlabs_create_agent");
      expect(elevenlabs_create_agent.description).toContain("Create a new ElevenLabs Voice Agent");
      expect(elevenlabs_create_agent.annotations?.readOnlyHint).toBe(false);
      expect(elevenlabs_create_agent.annotations?.destructiveHint).toBe(false);
    });

    it("should create an agent successfully with all parameters", async () => {
      mockedAxios.mockResolvedValueOnce({ data: mockAgent });

      const result = await elevenlabs_create_agent.handler({
        name: "Test Support Agent",
        prompt: "You are a helpful customer support agent.",
        llm: "claude-sonnet-4-5@20250929",
        voice_id: "21m00Tcm4TlvDq8ikWAM",
        voice_model: "eleven_turbo_v2_5",
        first_message: "Hello! How can I help you today?",
        language: "en",
        temperature: 0.7,
        max_tokens: 1024,
        stability: 0.5,
        similarity_boost: 0.75,
        speed: 1.0,
        turn_eagerness: "normal",
        turn_timeout: 10,
        silence_end_call_timeout: 15,
        widget_color: "#FF5733",
        widget_avatar_url: "https://example.com/avatar.png",
        response_format: ResponseFormat.MARKDOWN
      });

      expect(result.content).toHaveLength(1);
      expect(result.content[0].type).toBe("text");
      expect(result.content[0].text).toContain("Test Support Agent");

      // Verify the request was made with correct data
      expect(mockedAxios).toHaveBeenCalledWith(
        expect.objectContaining({
          method: "POST",
          data: expect.objectContaining({
            name: "Test Support Agent",
            conversation_config: expect.objectContaining({
              agent: expect.objectContaining({
                prompt: expect.objectContaining({
                  prompt: "You are a helpful customer support agent.",
                  llm: "claude-sonnet-4-5@20250929"
                }),
                language: "en"
              }),
              tts: expect.objectContaining({
                voice_id: "21m00Tcm4TlvDq8ikWAM",
                model_id: "eleven_turbo_v2_5"
              })
            })
          })
        })
      );
    });

    it("should create agent with minimal parameters using defaults", async () => {
      mockedAxios.mockResolvedValueOnce({ data: mockAgentMinimal });

      const result = await elevenlabs_create_agent.handler({
        name: "Minimal Agent",
        prompt: "A simple test agent prompt."
      });

      expect(result.content[0].text).toContain("Minimal Agent");
    });

    it("should return JSON format when specified", async () => {
      mockedAxios.mockResolvedValueOnce({ data: mockAgent });

      const result = await elevenlabs_create_agent.handler({
        name: "Test Agent",
        prompt: "Test prompt for agent.",
        response_format: ResponseFormat.JSON
      });

      const parsed = JSON.parse(result.content[0].text);
      expect(parsed.agent_id).toBe("ag_test123");
    });

    it("should validate required fields", async () => {
      await expect(
        elevenlabs_create_agent.handler({
          name: "",
          prompt: "Valid prompt"
        })
      ).rejects.toThrow();
    });

    it("should validate prompt minimum length", async () => {
      await expect(
        elevenlabs_create_agent.handler({
          name: "Valid Name",
          prompt: "Short"
        })
      ).rejects.toThrow();
    });
  });

  describe("elevenlabs_get_agent", () => {
    it("should have correct tool metadata", () => {
      expect(elevenlabs_get_agent.name).toBe("elevenlabs_get_agent");
      expect(elevenlabs_get_agent.annotations?.readOnlyHint).toBe(true);
    });

    it("should retrieve agent by ID", async () => {
      mockedAxios.mockResolvedValueOnce({ data: mockAgent });

      const result = await elevenlabs_get_agent.handler({
        agent_id: "ag_test123",
        response_format: ResponseFormat.MARKDOWN
      });

      expect(result.content[0].text).toContain("Test Support Agent");
      expect(mockedAxios).toHaveBeenCalledWith(
        expect.objectContaining({
          method: "GET",
          url: expect.stringContaining("/convai/agents/ag_test123")
        })
      );
    });

    it("should return JSON when format specified", async () => {
      mockedAxios.mockResolvedValueOnce({ data: mockAgent });

      const result = await elevenlabs_get_agent.handler({
        agent_id: "ag_test123",
        response_format: ResponseFormat.JSON
      });

      const parsed = JSON.parse(result.content[0].text);
      expect(parsed.agent_id).toBe("ag_test123");
    });

    it("should handle API error for non-existent agent", async () => {
      const error = {
        response: { status: 404, data: { detail: "Agent not found" } },
        isAxiosError: true
      };
      mockedAxios.mockRejectedValueOnce(error);
      vi.mocked(axios.isAxiosError).mockReturnValue(true);

      await expect(
        elevenlabs_get_agent.handler({
          agent_id: "ag_nonexistent",
          response_format: ResponseFormat.MARKDOWN
        })
      ).rejects.toThrow("not found");
    });

    it("should validate agent_id format", async () => {
      await expect(
        elevenlabs_get_agent.handler({
          agent_id: "",
          response_format: ResponseFormat.MARKDOWN
        })
      ).rejects.toThrow();
    });
  });

  describe("elevenlabs_update_agent", () => {
    it("should have correct tool metadata", () => {
      expect(elevenlabs_update_agent.name).toBe("elevenlabs_update_agent");
      expect(elevenlabs_update_agent.annotations?.destructiveHint).toBe(false);
      expect(elevenlabs_update_agent.annotations?.idempotentHint).toBe(true);
    });

    it("should update agent name", async () => {
      // First call to get current agent
      mockedAxios.mockResolvedValueOnce({ data: mockAgent });
      // Second call to update
      mockedAxios.mockResolvedValueOnce({
        data: { ...mockAgent, name: "Updated Name" }
      });

      const result = await elevenlabs_update_agent.handler({
        agent_id: "ag_test123",
        name: "Updated Name",
        response_format: ResponseFormat.MARKDOWN
      });

      expect(result.content[0].text).toContain("Updated Name");
    });

    it("should update prompt and LLM", async () => {
      mockedAxios.mockResolvedValueOnce({ data: mockAgent });
      mockedAxios.mockResolvedValueOnce({
        data: {
          ...mockAgent,
          conversation_config: {
            ...mockAgent.conversation_config,
            agent: {
              ...mockAgent.conversation_config.agent,
              prompt: {
                ...mockAgent.conversation_config.agent.prompt,
                prompt: "New prompt",
                llm: "gpt-4o"
              }
            }
          }
        }
      });

      const result = await elevenlabs_update_agent.handler({
        agent_id: "ag_test123",
        prompt: "New prompt",
        llm: "gpt-4o",
        response_format: ResponseFormat.MARKDOWN
      });

      expect(result.content[0].text).toContain("gpt-4o");
    });

    it("should update TTS settings", async () => {
      mockedAxios.mockResolvedValueOnce({ data: mockAgent });
      mockedAxios.mockResolvedValueOnce({
        data: {
          ...mockAgent,
          conversation_config: {
            ...mockAgent.conversation_config,
            tts: {
              ...mockAgent.conversation_config.tts,
              voice_id: "new_voice_id",
              stability: 0.8
            }
          }
        }
      });

      const result = await elevenlabs_update_agent.handler({
        agent_id: "ag_test123",
        voice_id: "new_voice_id",
        stability: 0.8,
        response_format: ResponseFormat.JSON
      });

      expect(result.content[0].text).toContain("new_voice_id");
    });

    it("should update turn configuration", async () => {
      mockedAxios.mockResolvedValueOnce({ data: mockAgent });
      mockedAxios.mockResolvedValueOnce({ data: mockAgent });

      await elevenlabs_update_agent.handler({
        agent_id: "ag_test123",
        turn_eagerness: "eager",
        turn_timeout: 5,
        response_format: ResponseFormat.MARKDOWN
      });

      expect(mockedAxios).toHaveBeenCalledTimes(2);
    });

    it("should update widget settings", async () => {
      mockedAxios.mockResolvedValueOnce({ data: mockAgent });
      mockedAxios.mockResolvedValueOnce({ data: mockAgent });

      await elevenlabs_update_agent.handler({
        agent_id: "ag_test123",
        widget_color: "#00FF00",
        response_format: ResponseFormat.MARKDOWN
      });

      expect(mockedAxios).toHaveBeenNthCalledWith(
        2,
        expect.objectContaining({
          method: "PATCH",
          data: expect.objectContaining({
            platform_settings: expect.objectContaining({
              widget: expect.objectContaining({
                color: "#00FF00"
              })
            })
          })
        })
      );
    });

    it("should exclude legacy tools array from PATCH request to avoid API conflict", async () => {
      // Agent has legacy tools in prompt - simulates agents using tool_ids system
      mockedAxios.mockResolvedValueOnce({ data: mockAgentWithLegacyTools });
      mockedAxios.mockResolvedValueOnce({ data: mockAgentWithLegacyTools });

      await elevenlabs_update_agent.handler({
        agent_id: "ag_legacy456",
        prompt: "Updated prompt text",
        response_format: ResponseFormat.MARKDOWN
      });

      // Verify the PATCH request does NOT include tools in the prompt
      const patchCall = mockedAxios.mock.calls[1][0] as unknown as AxiosRequestConfig & { data: Record<string, unknown> };
      expect(patchCall.method).toBe("PATCH");
      const patchData = patchCall.data as { conversation_config?: { agent?: { prompt?: { tools?: unknown; prompt?: string; llm?: string } } } };
      expect(patchData.conversation_config?.agent?.prompt?.tools).toBeUndefined();
      // But other prompt fields should still be present
      expect(patchData.conversation_config?.agent?.prompt?.prompt).toBe("Updated prompt text");
      expect(patchData.conversation_config?.agent?.prompt?.llm).toBe("claude-sonnet-4-5@20250929");
    });

    it("should exclude tools even when only updating non-prompt fields", async () => {
      // Agent has legacy tools - updating just the name should still exclude tools
      mockedAxios.mockResolvedValueOnce({ data: mockAgentWithLegacyTools });
      mockedAxios.mockResolvedValueOnce({ data: { ...mockAgentWithLegacyTools, name: "New Name" } });

      await elevenlabs_update_agent.handler({
        agent_id: "ag_legacy456",
        name: "New Name",
        response_format: ResponseFormat.MARKDOWN
      });

      const patchCall2 = mockedAxios.mock.calls[1][0] as unknown as AxiosRequestConfig & { data: Record<string, unknown> };
      expect(patchCall2.method).toBe("PATCH");
      const patchData2 = patchCall2.data as { name?: string; conversation_config?: { agent?: { prompt?: { tools?: unknown } } } };
      expect(patchData2.name).toBe("New Name");
      // conversation_config should not be in the payload for name-only updates
      // but if it were, tools should be excluded
      if (patchData2.conversation_config?.agent?.prompt) {
        expect(patchData2.conversation_config.agent.prompt.tools).toBeUndefined();
      }
    });
  });

  describe("elevenlabs_delete_agent", () => {
    it("should have correct tool metadata", () => {
      expect(elevenlabs_delete_agent.name).toBe("elevenlabs_delete_agent");
      expect(elevenlabs_delete_agent.annotations?.destructiveHint).toBe(true);
    });

    it("should delete agent successfully", async () => {
      mockedAxios.mockResolvedValueOnce({ data: {} });

      const result = await elevenlabs_delete_agent.handler({
        agent_id: "ag_test123"
      });

      expect(result.content[0].text).toContain("Successfully deleted");
      expect(result.content[0].text).toContain("ag_test123");
      expect(mockedAxios).toHaveBeenCalledWith(
        expect.objectContaining({
          method: "DELETE",
          url: expect.stringContaining("/convai/agents/ag_test123")
        })
      );
    });

    it("should handle deletion of non-existent agent", async () => {
      const error = {
        response: { status: 404, data: { detail: "Agent not found" } },
        isAxiosError: true
      };
      mockedAxios.mockRejectedValueOnce(error);
      vi.mocked(axios.isAxiosError).mockReturnValue(true);

      await expect(
        elevenlabs_delete_agent.handler({ agent_id: "ag_nonexistent" })
      ).rejects.toThrow("not found");
    });
  });

  describe("elevenlabs_list_agents", () => {
    it("should have correct tool metadata", () => {
      expect(elevenlabs_list_agents.name).toBe("elevenlabs_list_agents");
      expect(elevenlabs_list_agents.annotations?.readOnlyHint).toBe(true);
    });

    it("should list agents with default pagination", async () => {
      mockedAxios.mockResolvedValueOnce({
        data: { agents: [mockAgent, mockAgentMinimal] }
      });

      const result = await elevenlabs_list_agents.handler({
        response_format: ResponseFormat.MARKDOWN
      });

      expect(result.content[0].text).toContain("Agents");
      expect(result.content[0].text).toContain("Test Support Agent");
      expect(result.content[0].text).toContain("Minimal Agent");
    });

    it("should list agents with custom pagination", async () => {
      mockedAxios.mockResolvedValueOnce({
        data: { agents: [mockAgent] }
      });

      await elevenlabs_list_agents.handler({
        limit: 10,
        offset: 5,
        response_format: ResponseFormat.MARKDOWN
      });

      expect(mockedAxios).toHaveBeenCalledWith(
        expect.objectContaining({
          params: { limit: 10, offset: 5 }
        })
      );
    });

    it("should return JSON format", async () => {
      mockedAxios.mockResolvedValueOnce({
        data: { agents: [mockAgent] }
      });

      const result = await elevenlabs_list_agents.handler({
        limit: 20,
        offset: 0,
        response_format: ResponseFormat.JSON
      });

      const parsed = JSON.parse(result.content[0].text);
      expect(parsed.items).toHaveLength(1);
      expect(parsed.total).toBe(1);
    });

    it("should handle empty agent list", async () => {
      mockedAxios.mockResolvedValueOnce({
        data: { agents: [] }
      });

      const result = await elevenlabs_list_agents.handler({
        response_format: ResponseFormat.MARKDOWN
      });

      expect(result.content[0].text).toContain("No agents found");
    });

    it("should indicate when more agents are available", async () => {
      // Return exactly 20 agents to indicate there may be more
      const manyAgents = Array(20).fill(mockAgent);
      mockedAxios.mockResolvedValueOnce({
        data: { agents: manyAgents }
      });

      const result = await elevenlabs_list_agents.handler({
        limit: 20,
        offset: 0,
        response_format: ResponseFormat.JSON
      });

      const parsed = JSON.parse(result.content[0].text);
      expect(parsed.has_more).toBe(true);
      expect(parsed.next_offset).toBe(20);
    });
  });

  describe("elevenlabs_update_agent narrow PATCH shape", () => {
    const agentWithExtraSettings = {
      ...mockAgent,
      conversation_config: {
        ...mockAgent.conversation_config,
        agent: {
          ...mockAgent.conversation_config.agent,
          prompt: {
            ...mockAgent.conversation_config.agent.prompt,
            tools: [],
            tool_ids: ["tool_existing_1"]
          }
        },
        conversation: {
          client_events: ["audio", "agent_response", "user_transcript"]
        }
      },
      platform_settings: {
        ...mockAgent.platform_settings,
        privacy: { record_voice: false, retention_days: 30 }
      }
    };

    it("sends neither conversation nor platform_settings for a prompt-only update", async () => {
      mockedAxios.mockResolvedValueOnce({ data: agentWithExtraSettings });
      mockedAxios.mockResolvedValueOnce({ data: agentWithExtraSettings });

      await elevenlabs_update_agent.handler({
        agent_id: "ag_test123",
        prompt: "A new and improved system prompt for the agent.",
        response_format: ResponseFormat.JSON
      });

      const patchCall = mockedAxios.mock.calls[1][0] as unknown as AxiosRequestConfig & { data: Record<string, unknown> };
      expect(patchCall.method).toBe("PATCH");
      expect(patchCall.url).toContain("/convai/agents/ag_test123");
      const data = patchCall.data;
      expect(Object.keys(data)).toEqual(["conversation_config"]);
      expect(data).not.toHaveProperty("platform_settings");
      const conversationConfig = data.conversation_config as Record<string, unknown>;
      expect(Object.keys(conversationConfig).sort()).toEqual(["agent", "tts"]);
      expect(conversationConfig).not.toHaveProperty("conversation");
      const prompt = (conversationConfig.agent as { prompt: Record<string, unknown> }).prompt;
      expect(prompt.prompt).toBe("A new and improved system prompt for the agent.");
      expect(prompt).not.toHaveProperty("tools");
      expect(prompt.tool_ids).toEqual(["tool_existing_1"]);
    });

    it("sets prompt.tool_ids and never sends inline tools", async () => {
      mockedAxios.mockResolvedValueOnce({ data: agentWithExtraSettings });
      mockedAxios.mockResolvedValueOnce({ data: agentWithExtraSettings });

      await elevenlabs_update_agent.handler({
        agent_id: "ag_test123",
        tool_ids: ["tool_a", "tool_b"],
        response_format: ResponseFormat.JSON
      });

      const patchCall = mockedAxios.mock.calls[1][0] as unknown as AxiosRequestConfig & { data: Record<string, unknown> };
      const conversationConfig = patchCall.data.conversation_config as Record<string, unknown>;
      expect(Object.keys(conversationConfig).sort()).toEqual(["agent", "tts"]);
      const prompt = (conversationConfig.agent as { prompt: Record<string, unknown> }).prompt;
      expect(prompt.tool_ids).toEqual(["tool_a", "tool_b"]);
      expect(prompt).not.toHaveProperty("tools");
      expect(prompt.prompt).toBe(mockAgent.conversation_config.agent.prompt.prompt);
      expect(patchCall.data).not.toHaveProperty("platform_settings");
    });

    it("accepts an empty tool_ids list to detach all tools", async () => {
      mockedAxios.mockResolvedValueOnce({ data: agentWithExtraSettings });
      mockedAxios.mockResolvedValueOnce({ data: agentWithExtraSettings });

      await elevenlabs_update_agent.handler({
        agent_id: "ag_test123",
        tool_ids: [],
        response_format: ResponseFormat.JSON
      });

      const patchCall = mockedAxios.mock.calls[1][0] as unknown as AxiosRequestConfig & { data: Record<string, unknown> };
      const conversationConfig = patchCall.data.conversation_config as Record<string, unknown>;
      const prompt = (conversationConfig.agent as { prompt: Record<string, unknown> }).prompt;
      expect(prompt.tool_ids).toEqual([]);
    });

    it("accepts prompts longer than 5000 characters", async () => {
      mockedAxios.mockResolvedValueOnce({ data: mockAgent });
      mockedAxios.mockResolvedValueOnce({ data: mockAgent });
      const longPrompt = "Be helpful. ".repeat(1000);

      await elevenlabs_update_agent.handler({
        agent_id: "ag_test123",
        prompt: longPrompt,
        response_format: ResponseFormat.JSON
      });

      const patchCall = mockedAxios.mock.calls[1][0] as unknown as AxiosRequestConfig & { data: Record<string, unknown> };
      const conversationConfig = patchCall.data.conversation_config as Record<string, unknown>;
      const prompt = (conversationConfig.agent as { prompt: Record<string, unknown> }).prompt;
      expect(prompt.prompt).toBe(longPrompt);
    });
  });

  describe("elevenlabs_update_agent dynamic_variable_placeholders", () => {
    const agentWithPlaceholders = {
      ...mockAgent,
      conversation_config: {
        ...mockAgent.conversation_config,
        agent: {
          ...mockAgent.conversation_config.agent,
          dynamic_variables: {
            dynamic_variable_placeholders: { customer_name: "there", plan_tier: "basic" }
          }
        },
        conversation: { client_events: ["audio"] }
      },
      platform_settings: {
        ...mockAgent.platform_settings,
        privacy: { record_voice: false, retention_days: 30 }
      }
    };

    it("merges new placeholders over the current ones and keeps the narrow shape", async () => {
      mockedAxios.mockResolvedValueOnce({ data: agentWithPlaceholders });
      mockedAxios.mockResolvedValueOnce({ data: agentWithPlaceholders });

      await elevenlabs_update_agent.handler({
        agent_id: "ag_test123",
        dynamic_variable_placeholders: { plan_tier: "premium", visit_count: 3, is_returning: true },
        response_format: ResponseFormat.JSON
      });

      const patchCall = mockedAxios.mock.calls[1][0] as unknown as AxiosRequestConfig & { data: Record<string, unknown> };
      expect(patchCall.method).toBe("PATCH");
      expect(Object.keys(patchCall.data)).toEqual(["conversation_config"]);
      const conversationConfig = patchCall.data.conversation_config as Record<string, unknown>;
      expect(Object.keys(conversationConfig).sort()).toEqual(["agent", "tts"]);
      const agent = conversationConfig.agent as Record<string, unknown>;
      expect(agent.dynamic_variables).toEqual({
        dynamic_variable_placeholders: {
          customer_name: "there",
          plan_tier: "premium",
          visit_count: 3,
          is_returning: true
        }
      });
      const prompt = agent.prompt as Record<string, unknown>;
      expect(prompt.prompt).toBe(mockAgent.conversation_config.agent.prompt.prompt);
      expect(prompt).not.toHaveProperty("tools");
    });

    it("creates the placeholders object when the agent has none", async () => {
      mockedAxios.mockResolvedValueOnce({ data: mockAgent });
      mockedAxios.mockResolvedValueOnce({ data: mockAgent });

      await elevenlabs_update_agent.handler({
        agent_id: "ag_test123",
        dynamic_variable_placeholders: { customer_name: "there" },
        response_format: ResponseFormat.JSON
      });

      const patchCall = mockedAxios.mock.calls[1][0] as unknown as AxiosRequestConfig & { data: Record<string, unknown> };
      const agent = (patchCall.data.conversation_config as Record<string, unknown>).agent as Record<string, unknown>;
      expect(agent.dynamic_variables).toEqual({ dynamic_variable_placeholders: { customer_name: "there" } });
    });

    it("rejects non-scalar placeholder values", async () => {
      await expect(
        elevenlabs_update_agent.handler({
          agent_id: "ag_test123",
          dynamic_variable_placeholders: { nested: { a: 1 } }
        })
      ).rejects.toThrow();
      expect(mockedAxios).not.toHaveBeenCalled();
    });
  });

  describe("elevenlabs_update_agent_privacy", () => {
    const currentPrivacy = {
      record_voice: true,
      retention_days: -1,
      delete_transcript_and_pii: false,
      delete_audio: false,
      apply_to_existing_conversations: false,
      zero_retention_mode: false,
      encrypt_conversations: true,
      conversation_history_redaction: { enabled: true, entities: ["email_address"] },
      user_memory: { enabled: false }
    };
    const agentWithPrivacy = {
      ...mockAgent,
      conversation_config: {
        ...mockAgent.conversation_config,
        conversation: { client_events: ["audio"] }
      },
      platform_settings: {
        ...mockAgent.platform_settings,
        auth: { type: "public" },
        privacy: currentPrivacy
      }
    };

    it("should have correct tool metadata", () => {
      expect(elevenlabs_update_agent_privacy.name).toBe("elevenlabs_update_agent_privacy");
      expect(elevenlabs_update_agent_privacy.annotations).toEqual({
        readOnlyHint: false,
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true
      });
      expect(elevenlabs_update_agent_privacy.description).toContain("apply_to_existing_conversations");
    });

    it("PATCHes only platform_settings.privacy with the merged privacy object", async () => {
      const updatedPrivacy = { ...currentPrivacy, retention_days: 30, record_voice: false };
      mockedAxios.mockResolvedValueOnce({ data: agentWithPrivacy });
      mockedAxios.mockResolvedValueOnce({
        data: { ...agentWithPrivacy, platform_settings: { ...agentWithPrivacy.platform_settings, privacy: updatedPrivacy } }
      });

      const result = await elevenlabs_update_agent_privacy.handler({
        agent_id: "ag_test123",
        retention_days: 30,
        record_voice: false,
        response_format: ResponseFormat.JSON
      });

      const getCall = mockedAxios.mock.calls[0][0] as unknown as AxiosRequestConfig;
      expect(getCall.method).toBe("GET");
      expect(getCall.url).toContain("/convai/agents/ag_test123");

      const patchCall = mockedAxios.mock.calls[1][0] as unknown as AxiosRequestConfig & { data: Record<string, unknown> };
      expect(patchCall.method).toBe("PATCH");
      expect(patchCall.url).toContain("/convai/agents/ag_test123");
      expect(Object.keys(patchCall.data)).toEqual(["platform_settings"]);
      const platformSettings = patchCall.data.platform_settings as Record<string, unknown>;
      expect(Object.keys(platformSettings)).toEqual(["privacy"]);
      expect(patchCall.data).not.toHaveProperty("conversation_config");

      // Unrelated current privacy fields are carried through unchanged
      expect(platformSettings.privacy).toEqual(updatedPrivacy);

      const parsed = JSON.parse(result.content[0].text);
      expect(parsed.agent_id).toBe("ag_test123");
      expect(parsed.before).toEqual(currentPrivacy);
      expect(parsed.sent).toEqual(updatedPrivacy);
      expect(parsed.after).toEqual(updatedPrivacy);
    });

    it("does not send apply_to_existing_conversations: true unless asked", async () => {
      mockedAxios.mockResolvedValueOnce({ data: agentWithPrivacy });
      mockedAxios.mockResolvedValueOnce({ data: agentWithPrivacy });

      await elevenlabs_update_agent_privacy.handler({
        agent_id: "ag_test123",
        retention_days: 7
      });

      const patchCall = mockedAxios.mock.calls[1][0] as unknown as AxiosRequestConfig & { data: Record<string, unknown> };
      const privacy = (patchCall.data.platform_settings as { privacy: Record<string, unknown> }).privacy;
      expect(privacy.apply_to_existing_conversations).toBe(false);
      expect(privacy.retention_days).toBe(7);
    });

    it("sends only the given fields when the agent has no privacy object", async () => {
      mockedAxios.mockResolvedValueOnce({ data: mockAgent });
      mockedAxios.mockResolvedValueOnce({ data: mockAgent });

      const result = await elevenlabs_update_agent_privacy.handler({
        agent_id: "ag_test123",
        zero_retention_mode: true
      });

      const patchCall = mockedAxios.mock.calls[1][0] as unknown as AxiosRequestConfig & { data: Record<string, unknown> };
      expect(patchCall.data).toEqual({ platform_settings: { privacy: { zero_retention_mode: true } } });
      expect(result.content[0].text).toContain("Agent Privacy Updated");
      expect(result.content[0].text).toContain("zero_retention_mode");
    });

    it("requires at least one privacy field and makes no request otherwise", async () => {
      await expect(
        elevenlabs_update_agent_privacy.handler({ agent_id: "ag_test123" })
      ).rejects.toThrow("At least one privacy field is required");
      expect(mockedAxios).not.toHaveBeenCalled();
    });

    it("rejects retention_days below -1 and non-integers", async () => {
      await expect(
        elevenlabs_update_agent_privacy.handler({ agent_id: "ag_test123", retention_days: -2 })
      ).rejects.toThrow();
      await expect(
        elevenlabs_update_agent_privacy.handler({ agent_id: "ag_test123", retention_days: 1.5 })
      ).rejects.toThrow();
      expect(mockedAxios).not.toHaveBeenCalled();
    });
  });
});
