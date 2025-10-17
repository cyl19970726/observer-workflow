# @workflow-mcp/mcp-server

MCP Server for workflow-mcp project.

## Installation

```bash
pnpm install
pnpm build
```

## Usage

### Standalone Mode

```bash
node dist/index.js
```

### Claude Desktop Integration

1. Build the project:
   ```bash
   pnpm build
   ```

2. Copy `claude-desktop-config.example.json` to Claude Desktop config:
   - macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`
   - Windows: `%APPDATA%\Claude\claude_desktop_config.json`
   - Linux: `~/.config/Claude/claude_desktop_config.json`

3. Update paths in the config file:
   - Replace `/absolute/path/to/observer-workflow` with your actual project path
   - Example: `/Users/username/projects/observer-workflow`

4. Restart Claude Desktop

5. Test connection by asking Claude: "Can you call the ping tool?"

## Development

```bash
pnpm dev      # Watch mode
pnpm test     # Run tests
pnpm build    # Build for production
```

## Architecture

```
packages/mcp-server/
├── src/
│   ├── index.ts              # MCP Server entry point
│   ├── tools/                # MCP Tools registration
│   │   ├── index.ts         # ToolRegistry
│   │   └── ping.ts          # Example: ping tool
│   ├── resources/            # MCP Resources provider
│   │   ├── index.ts         # ResourceRegistry
│   │   └── version.ts       # Example: version resource
│   ├── core/                 # Business logic
│   │   ├── status-manager.ts
│   │   ├── dependency-resolver.ts
│   │   └── event-bus.ts
│   └── db/                   # Database layer
│       ├── index.ts          # WorkflowDatabase
│       └── schema.sql        # Database schema
└── tests/
    └── integration/          # Integration tests
```

## Available Tools

- `ping` - Test MCP connection (returns "pong" with timestamp)

## Available Resources

- `workflow://version` - Current workflow-mcp version

## Testing

### Unit Tests

```bash
pnpm test
```

### Integration Tests

```bash
pnpm test tests/integration/
```

### Manual Testing with Claude Desktop

1. Configure Claude Desktop (see "Claude Desktop Integration" above)
2. Open Claude Desktop
3. Test the connection:
   - Ask: "Can you call the ping tool?"
   - Expected: Claude should return a pong response with timestamp
4. Test resources:
   - Ask: "Can you read the workflow://version resource?"
   - Expected: Claude should return the version string

## Troubleshooting

### Server fails to start

- Check that `dist/db/schema.sql` exists after build
- Verify database path permissions if using file-based DB
- Check Node.js version (requires >= 18.0.0)

### Claude Desktop cannot connect

- Verify config file path is correct
- Check that paths in config are absolute (not relative)
- Ensure `dist/index.js` exists and is executable
- Check Claude Desktop logs for connection errors
- Restart Claude Desktop after config changes

## Environment Variables

- `WORKFLOW_DB_PATH` - Database file path (default: `:memory:`)
  - Use `:memory:` for in-memory database (testing)
  - Use file path for persistent storage (production)

## License

MIT
