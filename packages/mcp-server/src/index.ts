#!/usr/bin/env node
/**
 * MCP Server entry point
 */

import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
  ListResourcesRequestSchema,
  ReadResourceRequestSchema,
} from '@modelcontextprotocol/sdk/types.js';
import { WorkflowDatabase } from './db/index.js';
import { StatusManager } from './core/status-manager.js';
import { ToolRegistry } from './tools/index.js';
import { ResourceRegistry } from './resources/index.js';
import { pingTool } from './tools/ping.js';
import { getAllMvpMilestoneTools } from './tools/mvp-milestone.js';
import { getAllPlanCrudTools } from './tools/plan-crud.js';
import { getAllTaskCrudTools } from './tools/task-crud.js';
import { getAllListTools } from './tools/list.js';
import { getAllReadTools } from './tools/read.js';
import { getAllExportTools } from './tools/export.js';
import { versionResource } from './resources/version.js';
import { zodToJsonSchema } from 'zod-to-json-schema';

/**
 * Initialize and start the MCP Server
 */
async function main() {
  // 1. Initialize database
  const dbPath = process.env.WORKFLOW_DB_PATH || ':memory:';
  const db = new WorkflowDatabase(dbPath);
  db.initialize();

  // 2. Initialize StatusManager
  const statusManager = new StatusManager(db);

  // 3. Initialize Tools registry
  const toolRegistry = new ToolRegistry();
  toolRegistry.register(pingTool);

  // Register MVP & Milestone tools
  const mvpMilestoneTools = getAllMvpMilestoneTools(db);
  for (const tool of mvpMilestoneTools) {
    toolRegistry.register(tool);
  }

  // Register Plan CRUD tools
  const planCrudTools = getAllPlanCrudTools(db, statusManager);
  for (const tool of planCrudTools) {
    toolRegistry.register(tool);
  }

  // Register Task CRUD tools
  const taskCrudTools = getAllTaskCrudTools(db, statusManager);
  for (const tool of taskCrudTools) {
    toolRegistry.register(tool);
  }

  // Register List tools
  const listTools = getAllListTools(db);
  for (const tool of listTools) {
    toolRegistry.register(tool);
  }

  // Register Read tools
  const readTools = getAllReadTools(db);
  for (const tool of readTools) {
    toolRegistry.register(tool);
  }

  // Register Export tools
  const exportTools = getAllExportTools(db);
  for (const tool of exportTools) {
    toolRegistry.register(tool);
  }

  // 4. Initialize Resources registry
  const resourceRegistry = new ResourceRegistry();
  resourceRegistry.register(versionResource);

  // 5. Create MCP Server
  const server = new Server(
    {
      name: 'workflow-mcp',
      version: '0.1.0',
    },
    {
      capabilities: {
        tools: {},
        resources: {},
      },
    }
  );

  // 6. Register listTools handler
  server.setRequestHandler(ListToolsRequestSchema, async () => {
    const tools = toolRegistry.listTools();
    return {
      tools: tools.map((tool) => ({
        name: tool.name,
        description: tool.description,
        inputSchema: zodToJsonSchema(tool.inputSchema),
      })),
    };
  });

  // 7. Register callTool handler
  server.setRequestHandler(CallToolRequestSchema, async (request) => {
    const { name, arguments: args } = request.params;
    try {
      const result = await toolRegistry.callTool(name, args);
      return {
        content: [
          {
            type: 'text',
            text: JSON.stringify(result, null, 2),
          },
        ],
      };
    } catch (error) {
      return {
        content: [
          {
            type: 'text',
            text: `Error: ${error instanceof Error ? error.message : String(error)}`,
          },
        ],
        isError: true,
      };
    }
  });

  // 8. Register listResources handler
  server.setRequestHandler(ListResourcesRequestSchema, async () => {
    const resources = resourceRegistry.listResources();
    return { resources };
  });

  // 9. Register readResource handler
  server.setRequestHandler(ReadResourceRequestSchema, async (request) => {
    const { uri } = request.params;
    try {
      const content = await resourceRegistry.readResource(uri);
      return {
        contents: [
          {
            uri,
            mimeType: 'text/plain',
            text: content,
          },
        ],
      };
    } catch (error) {
      throw new Error(`Failed to read resource: ${error instanceof Error ? error.message : String(error)}`);
    }
  });

  // 10. Start Server (via stdio)
  const transport = new StdioServerTransport();
  await server.connect(transport);

  console.error('workflow-mcp server started');
}

main().catch((error) => {
  console.error('Failed to start server:', error);
  process.exit(1);
});
