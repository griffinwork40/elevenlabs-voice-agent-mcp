/**
 * @fileoverview Zod validation schemas for agent-related operations
 * @description Provides strict input validation for creating, updating, and managing agents.
 * These schemas define the expected input structure for agent CRUD operations.
 * @module schemas/agent-schemas
 */

import { z } from "zod";
import {
  SUPPORTED_LLMS,
  SUPPORTED_VOICE_MODELS,
  SUPPORTED_LANGUAGES,
  DEFAULT_LLM,
  DEFAULT_VOICE_MODEL,
  DEFAULT_VOICE_ID,
  DEFAULT_LANGUAGE,
  MAX_PROMPT_LENGTH
} from "../constants.js";
import {
  ResponseFormatSchema,
  LimitSchema,
  OffsetSchema,
  AgentIdSchema,
  VoiceIdSchema,
  ColorSchema,
  URLSchema
} from "./common-schemas.js";

/**
 * Schema for creating a new voice agent.
 * @description Validates all input parameters for the elevenlabs_create_agent tool.
 * Includes agent configuration, voice settings, and widget customization.
 * @type {z.ZodObject}
 */
export const CreateAgentSchema = z.object({
  name: z.string()
    .min(1, "Agent name is required")
    .max(100, "Name must not exceed 100 characters")
    .describe("Display name for the agent (e.g., 'Customer Support Bot')"),

  prompt: z.string()
    .min(10, "Prompt must be at least 10 characters")
    .max(MAX_PROMPT_LENGTH, `Prompt must not exceed ${MAX_PROMPT_LENGTH} characters`)
    .describe("System prompt defining agent behavior and personality"),

  llm: z.string()
    .min(1, "LLM model name is required")
    .default(DEFAULT_LLM)
    .describe(`LLM model identifier (default: ${DEFAULT_LLM}). Common options: ${SUPPORTED_LLMS.join(", ")}. Any valid ElevenLabs model identifier is accepted.`),

  voice_id: VoiceIdSchema
    .default(DEFAULT_VOICE_ID)
    .describe(`ElevenLabs voice ID (default: ${DEFAULT_VOICE_ID} - Rachel)`),

  voice_model: z.enum(SUPPORTED_VOICE_MODELS, {
    errorMap: () => ({ message: `Voice model must be one of: ${SUPPORTED_VOICE_MODELS.join(", ")}` })
  })
    .default(DEFAULT_VOICE_MODEL)
    .describe(`Voice model to use (default: ${DEFAULT_VOICE_MODEL})`),

  first_message: z.string()
    .max(500, "First message must not exceed 500 characters")
    .optional()
    .describe("Optional greeting message the agent will say first"),

  language: z.enum(SUPPORTED_LANGUAGES, {
    errorMap: () => ({ message: `Language must be one of: ${SUPPORTED_LANGUAGES.join(", ")}` })
  })
    .default(DEFAULT_LANGUAGE)
    .describe(`Primary language code (default: ${DEFAULT_LANGUAGE})`),

  temperature: z.number()
    .min(0, "Temperature must be between 0 and 2")
    .max(2, "Temperature must be between 0 and 2")
    .optional()
    .describe("LLM temperature for response randomness (0-2, higher = more creative)"),

  max_tokens: z.number()
    .int("Max tokens must be an integer")
    .min(1, "Max tokens must be at least 1")
    .max(4096, "Max tokens must not exceed 4096")
    .optional()
    .describe("Maximum tokens for LLM responses"),

  stability: z.number()
    .min(0, "Stability must be between 0 and 1")
    .max(1, "Stability must be between 0 and 1")
    .optional()
    .describe("Voice stability (0-1, higher = more consistent)"),

  similarity_boost: z.number()
    .min(0, "Similarity boost must be between 0 and 1")
    .max(1, "Similarity boost must be between 0 and 1")
    .optional()
    .describe("Voice similarity boost (0-1, higher = closer to original voice)"),

  speed: z.number()
    .min(0.5, "Speed must be between 0.5 and 2.0")
    .max(2.0, "Speed must be between 0.5 and 2.0")
    .optional()
    .describe("Speech rate (0.5-2.0, default 1.0)"),

  turn_eagerness: z.enum(['patient', 'normal', 'eager'])
    .optional()
    .describe("How quickly agent responds to user (default: normal)"),

  turn_timeout: z.number()
    .min(1, "Turn timeout must be between 1 and 30")
    .max(30, "Turn timeout must be between 1 and 30")
    .optional()
    .describe("Seconds to wait for user response (1-30, default: 10)"),

  silence_end_call_timeout: z.number()
    .min(1, "Silence timeout must be between 1 and 600")
    .max(600, "Silence timeout must be between 1 and 600")
    .optional()
    .describe("Seconds of silence before ending call (1-600, default: 15)"),

  widget_color: ColorSchema.optional().describe("Widget theme color"),

  widget_avatar_url: URLSchema.optional().describe("Widget avatar image URL"),

  response_format: ResponseFormatSchema
}).passthrough();

/**
 * Schema for retrieving an agent by ID.
 * @description Validates input for the elevenlabs_get_agent tool.
 * @type {z.ZodObject}
 */
export const GetAgentSchema = z.object({
  agent_id: AgentIdSchema,
  response_format: ResponseFormatSchema
}).passthrough();

/**
 * Schema for updating an existing agent.
 * @description Validates input for the elevenlabs_update_agent tool.
 * All fields except agent_id are optional - only provided fields are updated.
 * @type {z.ZodObject}
 */
export const UpdateAgentSchema = z.object({
  agent_id: AgentIdSchema,

  name: z.string()
    .min(1, "Agent name cannot be empty")
    .max(100, "Name must not exceed 100 characters")
    .optional()
    .describe("New display name for the agent"),

  prompt: z.string()
    .min(10, "Prompt must be at least 10 characters")
    .max(MAX_PROMPT_LENGTH, `Prompt must not exceed ${MAX_PROMPT_LENGTH} characters`)
    .optional()
    .describe("Updated system prompt"),

  llm: z.string()
    .min(1, "LLM model name cannot be empty")
    .optional()
    .describe(`Updated LLM model identifier. Common options: ${SUPPORTED_LLMS.join(", ")}. Any valid ElevenLabs model identifier is accepted.`),

  voice_id: VoiceIdSchema
    .optional()
    .describe("Updated voice ID"),

  voice_model: z.enum(SUPPORTED_VOICE_MODELS)
    .optional()
    .describe("Updated voice model"),

  first_message: z.string()
    .max(500, "First message must not exceed 500 characters")
    .optional()
    .describe("Updated first message"),

  language: z.enum(SUPPORTED_LANGUAGES)
    .optional()
    .describe("Updated language"),

  temperature: z.number()
    .min(0)
    .max(2)
    .optional()
    .describe("Updated temperature"),

  max_tokens: z.number()
    .int("Max tokens must be an integer")
    .min(1, "Max tokens must be at least 1")
    .max(4096, "Max tokens must not exceed 4096")
    .optional()
    .describe("Updated max tokens"),

  stability: z.number()
    .min(0, "Stability must be between 0 and 1")
    .max(1, "Stability must be between 0 and 1")
    .optional()
    .describe("Updated voice stability"),

  similarity_boost: z.number()
    .min(0, "Similarity boost must be between 0 and 1")
    .max(1, "Similarity boost must be between 0 and 1")
    .optional()
    .describe("Updated similarity boost"),

  speed: z.number()
    .min(0.5, "Speed must be between 0.5 and 2.0")
    .max(2.0, "Speed must be between 0.5 and 2.0")
    .optional()
    .describe("Speech rate (0.5-2.0, default 1.0)"),

  turn_eagerness: z.enum(['patient', 'normal', 'eager'])
    .optional()
    .describe("How quickly agent responds to user"),

  turn_timeout: z.number()
    .min(1, "Turn timeout must be between 1 and 30")
    .max(30, "Turn timeout must be between 1 and 30")
    .optional()
    .describe("Seconds to wait for user response (1-30)"),

  silence_end_call_timeout: z.number()
    .min(1, "Silence timeout must be between 1 and 600")
    .max(600, "Silence timeout must be between 1 and 600")
    .optional()
    .describe("Seconds of silence before ending call (1-600)"),

  tool_ids: z.array(
    z.string()
      .min(1, "Tool ID cannot be empty")
      .regex(/^[a-zA-Z0-9_-]+$/, "Tool ID must contain only alphanumeric characters, hyphens, and underscores")
  )
    .optional()
    .describe("Complete list of workspace tool record IDs the agent may use (sets conversation_config.agent.prompt.tool_ids, replacing the current list). Pass [] to detach all tools. See elevenlabs_list_workspace_tools"),

  dynamic_variable_placeholders: z.record(
    z.string().min(1, "Dynamic variable name cannot be empty"),
    z.union([z.string(), z.number(), z.boolean()])
  )
    .optional()
    .describe("Default values for dynamic variables keyed by variable name (sets conversation_config.agent.dynamic_variables.dynamic_variable_placeholders, merged over the current defaults). Example: {\"customer_name\": \"there\"}"),

  widget_color: ColorSchema.optional().describe("Updated widget color"),

  widget_avatar_url: URLSchema.optional().describe("Updated widget avatar URL"),

  response_format: ResponseFormatSchema
}).passthrough();

/**
 * Privacy fields the privacy update tool may set (spec: PrivacyConfig-Input).
 * @constant
 */
export const AGENT_PRIVACY_FIELDS = [
  "record_voice",
  "retention_days",
  "delete_transcript_and_pii",
  "delete_audio",
  "zero_retention_mode",
  "apply_to_existing_conversations"
] as const;

/**
 * Schema for updating an agent's privacy settings.
 * @description Validates input for the elevenlabs_update_agent_privacy tool.
 * Field names and types follow PrivacyConfig-Input in the ElevenLabs OpenAPI spec.
 * The handler requires at least one privacy field.
 * @type {z.ZodObject}
 */
export const UpdateAgentPrivacySchema = z.object({
  agent_id: AgentIdSchema,

  record_voice: z.boolean()
    .optional()
    .describe("Whether to record the conversation audio"),

  retention_days: z.number()
    .int("retention_days must be an integer")
    .min(-1, "retention_days must be -1 (no limit) or a number of days >= 0")
    .optional()
    .describe("Days to retain conversations. -1 means no retention limit"),

  delete_transcript_and_pii: z.boolean()
    .optional()
    .describe("Whether to delete the transcript and PII"),

  delete_audio: z.boolean()
    .optional()
    .describe("Whether to delete the audio"),

  zero_retention_mode: z.boolean()
    .optional()
    .describe("Whether to enable zero retention mode (no PII data is stored)"),

  apply_to_existing_conversations: z.boolean()
    .optional()
    .describe("Whether to apply the privacy settings to existing conversations. When true, lowering retention can delete stored conversations. Omit to leave the current value unchanged"),

  response_format: ResponseFormatSchema
}).passthrough();

/**
 * Schema for deleting an agent.
 * @description Validates input for the elevenlabs_delete_agent tool.
 * This is a destructive operation that cannot be undone.
 * @type {z.ZodObject}
 */
export const DeleteAgentSchema = z.object({
  agent_id: AgentIdSchema
}).passthrough();

/**
 * Schema for listing agents with pagination.
 * @description Validates input for the elevenlabs_list_agents tool.
 * Supports pagination via limit and offset parameters.
 * @type {z.ZodObject}
 */
export const ListAgentsSchema = z.object({
  limit: LimitSchema,
  offset: OffsetSchema,
  response_format: ResponseFormatSchema
}).passthrough();
