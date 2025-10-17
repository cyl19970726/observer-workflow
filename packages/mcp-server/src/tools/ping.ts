import { z } from 'zod';
import type { ToolDefinition } from './index.js';

/**
 * Ping tool for testing MCP connection
 */
export const pingTool: ToolDefinition = {
  name: 'ping',
  description: 'Test MCP connection',
  inputSchema: z.object({
    message: z.string().optional(),
  }),
  handler: async (input) => {
    const { message = 'ping' } = input as { message?: string };
    return {
      response: `pong: ${message}`,
      timestamp: new Date().toISOString(),
    };
  },
};
