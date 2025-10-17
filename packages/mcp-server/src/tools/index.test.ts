import { describe, it, expect } from 'vitest';
import { ToolRegistry } from './index.js';
import { pingTool } from './ping.js';

describe('ToolRegistry', () => {
  it('should register and list tools', () => {
    const registry = new ToolRegistry();
    registry.register(pingTool);

    const tools = registry.listTools();
    expect(tools).toHaveLength(1);
    expect(tools[0].name).toBe('ping');
    expect(tools[0].description).toBe('Test MCP connection');
  });

  it('should call tool with valid input', async () => {
    const registry = new ToolRegistry();
    registry.register(pingTool);

    const result = await registry.callTool('ping', { message: 'test' });
    expect(result).toMatchObject({
      response: 'pong: test',
    });
    expect(result).toHaveProperty('timestamp');
  });

  it('should call tool with default message', async () => {
    const registry = new ToolRegistry();
    registry.register(pingTool);

    const result = await registry.callTool('ping', {});
    expect(result).toMatchObject({
      response: 'pong: ping',
    });
  });

  it('should throw error if tool not found', async () => {
    const registry = new ToolRegistry();
    await expect(registry.callTool('unknown', {})).rejects.toThrow('Tool "unknown" not found');
  });

  it('should throw error if tool already registered', () => {
    const registry = new ToolRegistry();
    registry.register(pingTool);
    expect(() => registry.register(pingTool)).toThrow('Tool "ping" already registered');
  });

  it('should validate input schema', async () => {
    const registry = new ToolRegistry();
    registry.register(pingTool);

    // Invalid input (message must be string)
    await expect(registry.callTool('ping', { message: 123 })).rejects.toThrow();
  });
});
