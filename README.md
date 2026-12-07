# ElevenLabs Voice Agent MCP Server

A Model Context Protocol (MCP) server for developing and managing ElevenLabs Voice Agents. This server provides 34 specialized tools for creating, configuring, testing, monitoring, and deploying voice agents through Claude and other MCP clients.

## Features

### Core Agent Management (Tier 1)
- **elevenlabs_create_agent**: Create new voice agents with full configuration
- **elevenlabs_get_agent**: Retrieve agent details and configuration
- **elevenlabs_update_agent**: Modify existing agent settings
- **elevenlabs_delete_agent**: Permanently remove agents
- **elevenlabs_list_agents**: Browse all agents with pagination
- **elevenlabs_duplicate_agent**: Copy an agent (for example a live agent into a candidate)
- **elevenlabs_update_agent_privacy**: Change privacy and retention settings without touching anything else

### Knowledge Base & Tools (Tier 2)
- **elevenlabs_add_knowledge_base**: Add documents or URLs to agent knowledge
- **elevenlabs_create_webhook_tool**: Create webhook integrations for agents
- **elevenlabs_list_tools**: View the tools an agent uses (resolves `tool_ids`, falls back to legacy inline tools)
- **elevenlabs_delete_tool**: Remove tools from agents
- **elevenlabs_create_client_tool**: Create a client tool record in the workspace
- **elevenlabs_list_workspace_tools**: List workspace tool records
- **elevenlabs_get_workspace_tool**: Get one workspace tool record

### Testing & Monitoring (Tier 3)
- **elevenlabs_get_conversation**: Retrieve conversation transcripts and analysis
- **elevenlabs_list_conversations**: Browse conversations with filtering
- **elevenlabs_send_conversation_feedback**: Rate a conversation with like or dislike
- **elevenlabs_generate_widget_code**: Generate HTML embed code for testing
- **elevenlabs_create_agent_test**: Create an automated test (llm response, tool call or simulation)
- **elevenlabs_list_agent_tests**: List agent tests
- **elevenlabs_get_agent_test**: Get one test definition
- **elevenlabs_run_agent_tests**: Run tests against an agent, a branch or a temporary config override
- **elevenlabs_get_test_invocation**: Read the results of a test run
- **elevenlabs_simulate_conversation**: Simulate a text conversation with an AI user (deprecated upstream, see below)

### Utilities (Tier 4)
- **elevenlabs_list_voices**: Browse available voices with filtering

### Outbound Calling & Phone Management (Tier 5)
- **elevenlabs_start_outbound_call**: Initiate single outbound calls via Twilio
- **elevenlabs_submit_batch_call**: Submit batch calling jobs for multiple recipients
- **elevenlabs_list_batch_calls**: Browse all batch calling jobs
- **elevenlabs_get_batch_call**: Get detailed batch call status with recipient info
- **elevenlabs_list_phone_numbers**: List all connected phone numbers
- **elevenlabs_get_phone_number**: Get phone number details and configuration
- **elevenlabs_import_phone_number**: Import Twilio phone numbers
- **elevenlabs_update_phone_number**: Update phone number settings (assign agents)
- **elevenlabs_delete_phone_number**: Remove phone numbers from workspace

## Installation

### Prerequisites
- Node.js 18 or higher
- ElevenLabs API key ([Get one here](https://elevenlabs.io))

### Setup

1. **Clone or navigate to the project directory:**
   ```bash
   cd elevenlabs-voice-agent-mcp
   ```

2. **Install dependencies:**
   ```bash
   npm install
   ```

3. **Set up environment variables:**
   ```bash
   cp .env.example .env
   # Edit .env and add your ElevenLabs API key
   ```

4. **Build the project:**
   ```bash
   npm run build
   ```

## Configuration

### Environment Variables

Create a `.env` file in the project root:

```bash
ELEVENLABS_API_KEY=your_elevenlabs_api_key_here
```

Get your API key from [ElevenLabs Settings](https://elevenlabs.io/app/settings/api-keys).

### Restricting Tools (Allowlist)

By default every tool is registered. Set `ELEVENLABS_MCP_ALLOWED_TOOLS` to a comma-separated list of tool names to register only those tools. Whitespace around names is ignored. An unset or empty value registers every tool. An unknown name stops the server at startup with a message listing the valid names. The number of registered tools is logged to stderr.

This matters when an autonomous agent drives the server: several tools delete resources, place real phone calls or change phone routing. A recommended safe list for an improvement cycle on an existing agent leaves out every delete tool, outbound and batch calling, and phone number management:

```bash
ELEVENLABS_MCP_ALLOWED_TOOLS="elevenlabs_get_agent,elevenlabs_list_agents,elevenlabs_duplicate_agent,elevenlabs_update_agent,elevenlabs_update_agent_privacy,elevenlabs_list_tools,elevenlabs_list_workspace_tools,elevenlabs_get_workspace_tool,elevenlabs_create_client_tool,elevenlabs_get_conversation,elevenlabs_list_conversations,elevenlabs_send_conversation_feedback,elevenlabs_create_agent_test,elevenlabs_list_agent_tests,elevenlabs_get_agent_test,elevenlabs_run_agent_tests,elevenlabs_get_test_invocation,elevenlabs_simulate_conversation,elevenlabs_list_voices"
```

`elevenlabs_update_agent` and `elevenlabs_update_agent_privacy` can still change any agent they are given, including a live one. Leave them out as well if the agent should only work on copies through `agent_config_override` in `elevenlabs_run_agent_tests`, or keep a human in the loop for updates to the live agent.

### Claude Code Configuration

Install the MCP server directly using the Claude Code CLI:

```bash
claude mcp add --transport stdio elevenlabs-voice-agents \
  -e ELEVENLABS_API_KEY=your_key_here \
  -- npx -y elevenlabs-voice-agent-mcp
```

This command:
- Adds the MCP server with the name `elevenlabs-voice-agents`
- Sets your ElevenLabs API key as an environment variable
- Uses `npx` to automatically download and run the latest version

### Claude Desktop Configuration

Add this to your Claude Desktop configuration file:

**macOS**: `~/Library/Application Support/Claude/claude_desktop_config.json`
**Windows**: `%APPDATA%\Claude\claude_desktop_config.json`

```json
{
  "mcpServers": {
    "elevenlabs-voice-agents": {
      "command": "node",
      "args": [
        "/absolute/path/to/elevenlabs-voice-agent-mcp/dist/index.js"
      ],
      "env": {
        "ELEVENLABS_API_KEY": "your_elevenlabs_api_key_here"
      }
    }
  }
}
```

After adding the configuration:
1. Save the file
2. Restart Claude Desktop
3. Look for the 🔌 icon to verify the server is connected

## MCP Client Configuration (common clients)

The server uses **stdio transport**. Below are ready-to-use configs for popular clients. Always use **absolute paths** for local builds and set `ELEVENLABS_API_KEY` via env (never commit it).

### Quick reference

| Client           | Config path (macOS/Linux)                            | Config path (Windows)                          | Transport | Recommended |
| ---------------- | ---------------------------------------------------- | ---------------------------------------------- | --------- | ----------- |
| Cursor           | `~/.cursor/mcp.json`                                | `%USERPROFILE%\.cursor\mcp.json`               | stdio     | `npx`       |
| Claude Desktop   | `~/Library/Application Support/Claude/claude_desktop_config.json` | `%APPDATA%\Claude\claude_desktop_config.json`  | stdio     | `npx`       |
| Claude Code CLI  | n/a (CLI command)                                   | n/a                                            | stdio     | `npx`       |
| Codex CLI        | n/a (CLI command)                                   | n/a                                            | stdio     | `npx`       |
| VS Code (user/workspace) | `.vscode/mcp.json`                          | `.vscode/mcp.json`                             | stdio     | `npx`       |
| Hosted (Railway) | Env vars in Railway dashboard                       | Env vars in Railway dashboard                  | http/stdio bridge | hosted URL |

### Common snippets

- **Stdio via npx (auto-updates)**
```json
{
  "mcpServers": {
    "elevenlabs-voice-agents": {
      "command": "npx",
      "args": ["-y", "elevenlabs-voice-agent-mcp"],
      "env": { "ELEVENLABS_API_KEY": "your_key_here" }
    }
  }
}
```

- **Stdio via local build (for development)**
```json
{
  "mcpServers": {
    "elevenlabs-voice-agents": {
      "command": "node",
      "args": ["/absolute/path/to/elevenlabs-voice-agent-mcp/dist/index.js"],
      "env": { "ELEVENLABS_API_KEY": "your_key_here" }
    }
  }
}
```

- **Hosted HTTP (if you wrap stdio with an HTTP bridge such as mcp-remote)**  
Use only if you front the stdio server with an HTTP transport:
```json
{
  "mcpServers": {
    "elevenlabs-voice-agents": {
      "url": "https://your-hosted-mcp.example.com/mcp",
      "type": "http"
    }
  }
}
```

### Cursor IDE

Config file: `~/.cursor/mcp.json` (macOS/Linux) or `%USERPROFILE%\.cursor\mcp.json` (Windows).

- **Method 1 (recommended, npx stdio):** use the **Stdio via npx** snippet above.
- **Method 2 (local build):** use the **Stdio via local build** snippet.
- Restart Cursor after saving. Verify via wrench icon or run an MCP command.
- Troubleshooting: ensure absolute paths, check `ELEVENLABS_API_KEY`, and confirm Node 18+.

### Claude Desktop

Config file: `~/Library/Application Support/Claude/claude_desktop_config.json` (macOS) or `%APPDATA%\Claude\claude_desktop_config.json` (Windows).

- **Method 1 (npx stdio):**
```json
{
  "mcpServers": {
    "elevenlabs-voice-agents": {
      "command": "npx",
      "args": ["-y", "elevenlabs-voice-agent-mcp"],
      "env": { "ELEVENLABS_API_KEY": "your_key_here" }
    }
  }
}
```
- **Method 2 (local build):** use the local build snippet and point to your `dist/index.js`.
- Restart Claude Desktop. In a new chat, ask “What tools do you have?” to verify.

### Claude Code CLI

Run (stdio via npx):
```bash
claude mcp add --transport stdio elevenlabs-voice-agents \
  -e ELEVENLABS_API_KEY=your_key_here \
  -- npx -y elevenlabs-voice-agent-mcp
```

For local builds, replace the `npx` portion with `node /absolute/path/to/dist/index.js`.

### Codex CLI

Codex CLI also supports stdio MCP servers. Configure similarly:
```bash
codex mcp add --transport stdio elevenlabs-voice-agents \
  -e ELEVENLABS_API_KEY=your_key_here \
  -- npx -y elevenlabs-voice-agent-mcp
```
If using a local build, swap `npx -y elevenlabs-voice-agent-mcp` with `node /absolute/path/to/dist/index.js`.

### VS Code (via mcp.json)

Add `.vscode/mcp.json` to your workspace:
```json
{
  "servers": {
    "elevenlabs-voice-agents": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "elevenlabs-voice-agent-mcp"],
      "env": { "ELEVENLABS_API_KEY": "your_key_here" }
    }
  }
}
```
Restart VS Code after saving.

### Remote hosting (Railway example)

The MCP server is stdio-first. To host it, deploy the Node app and, if you need HTTP, wrap it with an MCP HTTP bridge such as `mcp-remote`.

1) Deploy to Railway (Node 18):
- Repo: this project
- Env vars: `ELEVENLABS_API_KEY`
- Start command: `npm run build && npm start`

2) Expose for HTTP MCP clients (optional):
- Add a process running `npx -y mcp-remote http://0.0.0.0:3000` (or your chosen bridge) pointing to the stdio server, or use an MCP HTTP wrapper you control. Adjust health checks/ports accordingly.

3) Client config (HTTP):
- Use the **Hosted HTTP** snippet with your Railway URL.

### Other hosting (Render, Fly.io, etc.)

- Build on deploy: `npm run build` then `npm start`.
- Set `ELEVENLABS_API_KEY` in the platform’s env settings.
- If the platform only fronts HTTP, add an MCP HTTP bridge (e.g., `mcp-remote`) in front of the stdio server and use the hosted HTTP snippet.

### Troubleshooting (all clients)

- Server won’t start: ensure `ELEVENLABS_API_KEY` is set; Node 18+; run `npm run build`.
- Tools not appearing: check absolute paths in config, restart client, verify stdio transport.
- Auth errors: confirm the API key in env; avoid placing the key in config files.
- Path issues: always use absolute paths for `dist/index.js`.
- Hosted mode: ensure your HTTP bridge points to the stdio server and the URL is reachable.

## Quick Start: Outbound Calling

### 1. Import a Twilio Phone Number

```typescript
elevenlabs_import_phone_number({
  phone_number: "+14155551234",
  label: "Sales Line",
  sid: "ACxxxxxxxxxxxxxxxxxxxxxxxxxxxx",  // Your Twilio Account SID
  token: "your_twilio_auth_token",
  provider: "twilio",
  supports_inbound: true,
  supports_outbound: true
})
// Returns: { phone_number_id: "pn_abc123" }
```

### 2. Assign Phone Number to Agent

```typescript
elevenlabs_update_phone_number({
  phone_number_id: "pn_abc123",
  agent_id: "ag_xyz789"
})
```

### 3. Make a Single Outbound Call

```typescript
elevenlabs_start_outbound_call({
  agent_id: "ag_xyz789",
  agent_phone_number_id: "pn_abc123",
  to_number: "+19175551234",
  conversation_initiation_client_data: {
    dynamic_variables: {
      customer_name: "John Smith",
      account_balance: 1500
    }
  }
})
```

### 4. Submit a Batch Calling Job

```typescript
elevenlabs_submit_batch_call({
  call_name: "Q4 Customer Survey",
  agent_id: "ag_xyz789",
  agent_phone_number_id: "pn_abc123",
  recipients: [
    {
      phone_number: "+14155551234",
      conversation_initiation_client_data: {
        dynamic_variables: {
          name: "Alice Johnson",
          account_id: "A123"
        }
      }
    },
    {
      phone_number: "+19175555678",
      conversation_initiation_client_data: {
        dynamic_variables: {
          name: "Bob Williams",
          account_id: "B456"
        }
      }
    }
  ]
})
```

### 5. Monitor Batch Progress

```typescript
elevenlabs_get_batch_call({
  batch_id: "batch_abc123"
})
// Shows status for each recipient: completed, in_progress, failed, voicemail, etc.
```

## Usage

### Creating a Voice Agent

```typescript
// Create a basic customer service agent
elevenlabs_create_agent({
  name: "Customer Support Bot",
  prompt: "You are a helpful customer service agent for TechCorp. Be friendly, professional, and solve customer issues efficiently.",
  llm: "gpt-4o-mini",
  voice_id: "21m00Tcm4TlvDq8ikWAM",
  first_message: "Hi! How can I help you today?",
  language: "en"
})
```

### Adding Knowledge Base

```typescript
// Add company documentation
elevenlabs_add_knowledge_base({
  agent_id: "ag_abc123",
  documents: [
    {
      type: "url",
      content: "https://example.com/company-policies"
    },
    {
      type: "text",
      content: "Our support hours are Monday-Friday, 9 AM to 6 PM EST."
    }
  ]
})
```

### Creating Webhook Tools

```typescript
// Add order status checking capability
elevenlabs_create_webhook_tool({
  agent_id: "ag_abc123",
  name: "check_order_status",
  description: "Check the status of a customer order by order ID",
  url: "https://api.example.com/orders/status",
  method: "POST",
  parameters: [
    {
      name: "order_id",
      type: "string",
      description: "The unique order identifier",
      required: true
    }
  ]
})
```

### Testing Your Agent

```typescript
// Generate widget code for testing
elevenlabs_generate_widget_code({
  agent_id: "ag_abc123",
  color: "#4A90E2",
  avatar_url: "https://example.com/avatar.png"
})
```

### Improving an Existing Agent Safely

```typescript
// 1. Copy the live agent into a candidate
elevenlabs_duplicate_agent({ agent_id: "ag_live", name: "Support Agent (candidate)" })
// Returns: { agent_id: "ag_candidate" }

// 2. Change the candidate's prompt (and optionally its tools)
elevenlabs_update_agent({
  agent_id: "ag_candidate",
  prompt: "You are a friendly support agent...",
  tool_ids: ["tool_abc123"],
  dynamic_variable_placeholders: { customer_name: "there" }
})

// Optionally set the candidate's privacy and retention settings
elevenlabs_update_agent_privacy({ agent_id: "ag_candidate", record_voice: false, retention_days: 30 })

// 3. Create a test once, then run it against the candidate
elevenlabs_create_agent_test({
  type: "simulation",
  name: "Caller wants to reschedule",
  simulation_scenario: "A caller wants to move an appointment to next week.",
  success_conditions: ["The agent confirms the new date and time."],
  tool_mock_config: { mocking_strategy: "all", fallback_strategy: "raise_error" },
  dynamic_variables: { customer_name: "Alex" }
})
elevenlabs_run_agent_tests({ agent_id: "ag_candidate", tests: [{ test_id: "test_abc123" }] })
// Returns an invocation id; runs start as "pending"
elevenlabs_get_test_invocation({ test_invocation_id: "inv_abc123" })

// 4. Review real conversations and rate them
elevenlabs_send_conversation_feedback({ conversation_id: "conv_xyz789", feedback: "dislike" })

// 5. Only then apply the same change to the live agent
elevenlabs_update_agent({ agent_id: "ag_live", prompt: "You are a friendly support agent..." })
```

`elevenlabs_run_agent_tests` also accepts `branch_id` to test a branch, and `agent_config_override` to test a change without saving it. `elevenlabs_simulate_conversation` calls an endpoint that ElevenLabs marks deprecated (removal announced for 31 Oct 2026); simulation tests are the replacement.

`elevenlabs_update_agent` only sends `conversation_config.agent` and `conversation_config.tts` (plus `turn` and `platform_settings.widget` when those inputs are given). Settings such as `conversation_config.conversation` and privacy settings are never sent, so an update cannot reset them. Prompts may be up to 100000 characters. `dynamic_variable_placeholders` sets default values for dynamic variables and is merged over the current defaults.

`elevenlabs_update_agent_privacy` reads the agent, overlays the given fields on its current `platform_settings.privacy`, and sends a PATCH whose body is only `{ "platform_settings": { "privacy": { ... } } }`. Privacy fields that are not named are carried through unchanged, and the result shows the privacy settings before and after. Lowering `retention_days` can delete stored conversations when `apply_to_existing_conversations` is true, so that field is only sent when you set it.

### Monitoring Conversations

```typescript
// List recent conversations
elevenlabs_list_conversations({
  agent_id: "ag_abc123",
  limit: 10,
  status: "completed"
})

// Get full transcript
elevenlabs_get_conversation({
  conversation_id: "conv_xyz789"
})
```

## Tool Details

### Response Formats

All tools support two response formats:

- **markdown** (default) - Human-readable formatted output
- **json** - Structured data for programmatic use

Example:
```typescript
elevenlabs_get_agent({
  agent_id: "ag_abc123",
  response_format: "json"
})
```

### Pagination

List endpoints support pagination:

```typescript
elevenlabs_list_agents({
  limit: 20,      // Items per page (1-100)
  offset: 0       // Skip this many items
})
```

The response includes:
- `has_more` - Whether more items exist
- `next_offset` - Offset value for next page
- `total` - Total number of items

### Supported LLM Models

The MCP server accepts any valid ElevenLabs model identifier. Common options include:

- `gpt-4o`
- `gpt-4o-mini` (default)
- `claude-3-5-sonnet-20241022`
- `claude-3-5-haiku-20241022`
- `gemini-2.0-flash-exp`

**Note:** ElevenLabs may add new models over time. You can use any model identifier without needing to update the MCP server code - the validation accepts any string value.

### Supported Voice Models

- `eleven_turbo_v2_5` - Fastest, lowest latency
- `eleven_flash_v2_5` (default) - Balanced speed and quality
- `eleven_multilingual_v2` - Best for multiple languages

### Supported Languages

`en`, `es`, `fr`, `de`, `it`, `pt`, `pl`, `nl`, `ja`, `zh`, `ko`, `ar`, `hi`

## API Reference

Complete reference for all 34 MCP tools organized by functionality.

### Tier 1: Core Agent Management

| Tool | Description | Key Parameters |
|------|-------------|----------------|
| `elevenlabs_create_agent` | Create a new voice agent | `name`, `prompt`, `llm`, `voice_id`, `first_message`, `language` |
| `elevenlabs_get_agent` | Retrieve agent configuration | `agent_id` |
| `elevenlabs_update_agent` | Modify agent settings | `agent_id`, `tool_ids`, `dynamic_variable_placeholders`, plus any fields to update |
| `elevenlabs_delete_agent` | Permanently delete an agent | `agent_id` |
| `elevenlabs_list_agents` | List all agents with pagination | `limit`, `offset` |
| `elevenlabs_duplicate_agent` | Copy an agent | `agent_id`, `name` |
| `elevenlabs_update_agent_privacy` | Change privacy and retention settings only | `agent_id`, `record_voice`, `retention_days`, `delete_transcript_and_pii`, `delete_audio`, `zero_retention_mode`, `apply_to_existing_conversations` |

### Tier 2: Knowledge Base & Tools

| Tool | Description | Key Parameters |
|------|-------------|----------------|
| `elevenlabs_add_knowledge_base` | Add documents to agent knowledge | `agent_id`, `documents[]` |
| `elevenlabs_create_webhook_tool` | Create webhook integration | `agent_id`, `name`, `url`, `method`, `parameters[]` |
| `elevenlabs_list_tools` | List an agent's tools | `agent_id` |
| `elevenlabs_delete_tool` | Remove a webhook tool | `agent_id`, `tool_name` |
| `elevenlabs_create_client_tool` | Create a client tool record | `name`, `description`, `parameters`, `expects_response`, `response_timeout_secs`, `response_mocks` |
| `elevenlabs_list_workspace_tools` | List workspace tool records | `search`, `types`, `used_by_agent_id`, `page_size`, `cursor` |
| `elevenlabs_get_workspace_tool` | Get one tool record | `tool_id` |

### Tier 3: Testing & Monitoring

| Tool | Description | Key Parameters |
|------|-------------|----------------|
| `elevenlabs_get_conversation` | Get conversation transcript | `conversation_id` |
| `elevenlabs_list_conversations` | List conversations with filtering | `agent_id`, `status`, `limit`, `offset` |
| `elevenlabs_send_conversation_feedback` | Rate a conversation | `conversation_id`, `feedback` |
| `elevenlabs_generate_widget_code` | Generate HTML embed code | `agent_id`, `color`, `avatar_url` |
| `elevenlabs_create_agent_test` | Create an llm, tool or simulation test | `type`, `name`, `chat_history`, `dynamic_variables`, `tool_mock_config`, `tool_mock_overrides` |
| `elevenlabs_list_agent_tests` | List tests | `search`, `types`, `page_size`, `cursor` |
| `elevenlabs_get_agent_test` | Get one test | `test_id` |
| `elevenlabs_run_agent_tests` | Run tests on an agent | `agent_id`, `tests[]`, `branch_id`, `agent_config_override`, `repeat_count` |
| `elevenlabs_get_test_invocation` | Read test run results | `test_invocation_id` |
| `elevenlabs_simulate_conversation` | Simulate a text conversation | `agent_id`, `simulation_specification`, `new_turns_limit` |

### Tier 4: Utilities

| Tool | Description | Key Parameters |
|------|-------------|----------------|
| `elevenlabs_list_voices` | Browse available voices | `language`, `gender`, `age`, `limit` |

### Tier 5: Outbound Calling & Phone Management

| Tool | Description | Key Parameters |
|------|-------------|----------------|
| `elevenlabs_start_outbound_call` | Initiate single call | `agent_id`, `agent_phone_number_id`, `to_number` |
| `elevenlabs_submit_batch_call` | Submit batch calling job | `call_name`, `agent_id`, `recipients[]` |
| `elevenlabs_list_batch_calls` | List batch jobs | `limit`, `last_doc` |
| `elevenlabs_get_batch_call` | Get batch details | `batch_id` |
| `elevenlabs_list_phone_numbers` | List connected phone numbers | - |
| `elevenlabs_get_phone_number` | Get phone number details | `phone_number_id` |
| `elevenlabs_import_phone_number` | Import Twilio number | `phone_number`, `label`, `sid`, `token` |
| `elevenlabs_update_phone_number` | Assign agent to number | `phone_number_id`, `agent_id` |
| `elevenlabs_delete_phone_number` | Remove phone number | `phone_number_id` |

### Tool Annotations

All tools include MCP annotations for client guidance:

- `readOnlyHint`: Whether the tool only reads data (no side effects)
- `destructiveHint`: Whether the tool performs destructive actions (delete)
- `idempotentHint`: Whether repeated calls have the same effect
- `openWorldHint`: Whether the tool interacts with external systems

## Development

### Project Structure

```
elevenlabs-voice-agent-mcp/
├── src/
│   ├── index.ts                 # Server initialization & tool registration
│   ├── types.ts                 # TypeScript interfaces for all entities
│   ├── constants.ts             # API URLs, limits, and defaults
│   ├── schemas/                 # Zod validation schemas
│   │   ├── agent-schemas.ts     # Agent CRUD schemas
│   │   ├── tool-schemas.ts      # Webhook tool & knowledge base schemas
│   │   ├── conversation-schemas.ts
│   │   ├── outbound-schemas.ts  # Single call schemas
│   │   ├── batch-calling-schemas.ts
│   │   ├── phone-number-schemas.ts
│   │   ├── lifecycle-schemas.ts # Duplication, tool records, tests, simulation
│   │   └── common-schemas.ts    # Shared schemas (pagination, etc.)
│   ├── services/                # API clients and utilities
│   │   ├── elevenlabs-api.ts    # HTTP client with auth
│   │   └── formatters.ts        # Response formatting (Markdown/JSON)
│   ├── tools/                   # MCP tool implementations
│   │   ├── agent-tools.ts       # CRUD for agents
│   │   ├── knowledge-tools.ts   # Knowledge base management
│   │   ├── tool-tools.ts        # Webhook tool management
│   │   ├── conversation-tools.ts
│   │   ├── utility-tools.ts     # Voices, widgets
│   │   ├── outbound-tools.ts    # Single outbound calls
│   │   ├── batch-calling-tools.ts
│   │   ├── phone-number-tools.ts
│   │   └── lifecycle-tools.ts   # Duplication, tool records, tests, simulation, feedback
│   └── utils/                   # Helper functions
│       ├── error-handlers.ts    # Error parsing & messages
│       ├── truncation.ts        # Response size management
│       ├── tool-allowlist.ts    # ELEVENLABS_MCP_ALLOWED_TOOLS selection
│       └── phone-normalizer.ts  # E.164 format conversion
├── dist/                        # Compiled JavaScript (gitignored)
├── test/                        # Test files
└── CLAUDE.md                    # AI assistant guidance
```

### Scripts

| Command | Description |
|---------|-------------|
| `npm run build` | Compile TypeScript to JavaScript in `dist/` |
| `npm run dev` | Run with auto-reload using `tsx watch` |
| `npm start` | Run compiled server from `dist/` |
| `npm run clean` | Remove build artifacts |
| `npm test` | Run unit tests (vitest) |

### Environment Variables

| Variable | Required | Description |
|----------|----------|-------------|
| `ELEVENLABS_API_KEY` | Yes | Your ElevenLabs API key |
| `ELEVENLABS_MCP_ALLOWED_TOOLS` | No | Comma-separated tool names to register (default: all tools) |

### Testing

The project includes a comprehensive test suite with **469 unit tests** achieving **88%+ code coverage**.

#### Running Tests

```bash
# Run all unit tests
npm test

# Run tests in watch mode (re-runs on file changes)
npm run test:watch

# Run tests with coverage report
npm run test:coverage

# Run tests with UI (browser-based test runner)
npm run test:ui

# TypeScript type checking for test files
npm run test:types

# Run integration tests (requires API key)
npm run test:integration
```

#### Test Structure

```
src/__tests__/
├── mocks/
│   └── fixtures.ts          # Mock data and test fixtures
├── schemas/
│   └── schemas.test.ts      # Zod schema validation tests
├── services/
│   ├── elevenlabs-api.test.ts  # API client tests
│   └── formatters.test.ts      # Response formatter tests
├── tools/
│   ├── agent-tools.test.ts        # Agent CRUD tests
│   ├── batch-calling-tools.test.ts
│   ├── conversation-tools.test.ts
│   ├── knowledge-tools.test.ts
│   ├── lifecycle-tools.test.ts
│   ├── outbound-tools.test.ts
│   ├── phone-number-tools.test.ts
│   ├── tool-tools.test.ts
│   └── utility-tools.test.ts
├── utils/
│   ├── error-handlers.test.ts
│   ├── tool-allowlist.test.ts
│   └── truncation.test.ts
└── setup.ts                 # Test environment setup
```

#### Coverage Thresholds

The test suite enforces minimum coverage thresholds:
- **Statements**: 85%
- **Branches**: 75%
- **Functions**: 85%
- **Lines**: 85%

### Adding New Tools

1. **Create schema** in `src/schemas/`:
   ```typescript
   export const MyToolSchema = z.object({
     param: z.string().describe("Parameter description"),
     response_format: ResponseFormatSchema
   }).passthrough();
   ```

2. **Create tool definition** in `src/tools/`:
   ```typescript
   export const elevenlabs_my_tool = {
     name: "elevenlabs_my_tool",
     description: `Tool description with examples...`,
     zodSchema: MyToolSchema,
     annotations: { readOnlyHint: true, ... },
     handler: async (args: unknown) => {
       const parsed = MyToolSchema.parse(args);
       // Implementation
       return { content: [{ type: "text", text: result }] };
     }
   };
   ```

3. **Register in `src/index.ts`**:
   ```typescript
   import { elevenlabs_my_tool } from "./tools/my-tools.js";
   // Add to tools array
   ```

4. **Rebuild**: `npm run build`

### Code Style

- TypeScript strict mode enabled
- ESM modules with `.js` extension in imports
- Zod schemas for runtime validation
- Consistent error handling via `handleElevenLabsError`
- Response formatting supports both Markdown and JSON

### Testing Locally

1. Build the project: `npm run build`
2. Set API key: `export ELEVENLABS_API_KEY=your_key`
3. Test with MCP inspector or Claude Desktop
4. Check server output on stderr for diagnostics

## Error Handling

The server provides clear, actionable error messages:

- **401 Unauthorized** - Invalid API key, check `ELEVENLABS_API_KEY`
- **404 Not Found** - Agent/conversation ID doesn't exist
- **429 Rate Limited** - Too many requests, wait 60 seconds
- **400 Bad Request** - Invalid parameters, check tool documentation

## Character Limits

Responses are automatically truncated at 25,000 characters with guidance for pagination or filtering.

## Best Practices

### Agent Creation
- Write clear, specific system prompts
- Test different LLM models for your use case
- Use appropriate voice models (flash for speed, multilingual for languages)
- Set reasonable temperature values (0-0.7 for consistent, 0.8-2.0 for creative)

### Knowledge Base
- Add focused, relevant documents
- Use URLs for content that updates frequently
- Include metadata for better organization
- Keep documents concise and well-structured

### Webhook Tools
- Provide clear, descriptive tool names
- Write detailed parameter descriptions
- Test webhook endpoints before adding
- Handle errors gracefully in your webhook responses

### Testing
- Generate widget code for easy browser testing
- Review conversation transcripts regularly
- Monitor conversation analysis metrics
- Test with various user inputs and edge cases

## Troubleshooting

### Server won't start
- Verify `ELEVENLABS_API_KEY` is set in environment
- Check Node.js version (18+ required)
- Run `npm install` to ensure dependencies are installed
- Check for port conflicts if running multiple MCP servers

### Tools not appearing in Claude
- Verify server is registered in `claude_desktop_config.json`
- Use absolute paths in configuration
- Restart Claude Desktop after config changes
- Check Claude Desktop logs for errors

### API errors
- Verify API key is valid at [ElevenLabs Settings](https://elevenlabs.io/app/settings/api-keys)
- Check ElevenLabs account has required permissions
- Ensure you're not exceeding rate limits
- Verify agent/conversation IDs are correct

## Support

- **ElevenLabs Documentation**: https://elevenlabs.io/docs
- **MCP Documentation**: https://modelcontextprotocol.io
- **Issues**: Report bugs or request features via GitHub issues

## License

MIT

## Contributing

Contributions welcome! Please:
1. Fork the repository
2. Create a feature branch
3. Make your changes with tests
4. Submit a pull request

## Use Cases

### Customer Outreach
```typescript
// Import leads from CSV and call them all
elevenlabs_submit_batch_call({
  call_name: "Lead Qualification Q1",
  agent_id: "ag_sales",
  recipients: [
    { phone_number: "+1...", conversation_initiation_client_data: { name: "...", company: "..." } },
    // ... up to 10,000 recipients
  ]
})
```

### Appointment Reminders
```typescript
// Call customers with personalized reminders
elevenlabs_start_outbound_call({
  agent_id: "ag_scheduler",
  agent_phone_number_id: "pn_main",
  to_number: "+14155551234",
  conversation_initiation_client_data: {
    dynamic_variables: {
      patient_name: "Sarah",
      appointment_time: "3:00 PM tomorrow",
      doctor_name: "Dr. Smith"
    }
  }
})
```

### Survey & Feedback Collection
```typescript
// Batch call for post-purchase surveys
elevenlabs_submit_batch_call({
  call_name: "Post-Purchase NPS Survey",
  agent_id: "ag_survey",
  recipients: recentCustomers.map(c => ({
    phone_number: c.phone,
    conversation_initiation_client_data: {
      dynamic_variables: {
        name: c.name,
        product: c.lastPurchase,
        order_id: c.orderId
      }
    }
  }))
})
```

## Changelog

### v2.0.0 (2025-01-24)
- Added 9 new tools for outbound calling and phone management
- Outbound calling via Twilio integration
- Batch calling for mass outreach (up to 10,000 recipients)
- Phone number management (import, assign, configure)
- Support for dynamic variables and call personalization
- Voicemail detection in batch calling
- Total tools: 23 (up from 14)

### v1.0.0 (2025-01-20)
- Initial release
- 14 tools for voice agent development
- Comprehensive agent management
- Knowledge base and webhook tool support
- Conversation monitoring and analytics
- Widget generation for testing
