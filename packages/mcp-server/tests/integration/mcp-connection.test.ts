import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { spawn, ChildProcess } from 'child_process';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

describe('MCP Server Integration', () => {
  let serverProcess: ChildProcess | null = null;
  let serverStarted = false;

  beforeAll(async () => {
    // Start MCP Server
    const serverPath = join(__dirname, '../../dist/index.js');
    serverProcess = spawn('node', [serverPath], {
      env: { ...process.env, WORKFLOW_DB_PATH: ':memory:' },
    });

    // Wait for server to start
    await new Promise<void>((resolve) => {
      const timeout = setTimeout(() => {
        serverStarted = false;
        resolve();
      }, 3000);

      serverProcess?.stderr?.on('data', (data) => {
        const message = data.toString();
        if (message.includes('workflow-mcp server started')) {
          serverStarted = true;
          clearTimeout(timeout);
          resolve();
        }
      });
    });
  });

  afterAll(() => {
    if (serverProcess) {
      serverProcess.kill();
    }
  });

  it('should start without errors', () => {
    expect(serverProcess).not.toBeNull();
    expect(serverProcess?.exitCode).toBeNull();
    expect(serverStarted).toBe(true);
  });

  it('server process should be alive', () => {
    expect(serverProcess?.killed).toBe(false);
  });

  // Note: Complete MCP protocol testing requires @modelcontextprotocol/sdk test utilities
  // These tests verify that the server can start and maintain a connection
  // Manual testing with Claude Desktop is required for full protocol validation
});
