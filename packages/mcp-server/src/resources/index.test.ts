import { describe, it, expect } from 'vitest';
import { ResourceRegistry } from './index.js';
import { versionResource } from './version.js';

describe('ResourceRegistry', () => {
  it('should register and list resources', () => {
    const registry = new ResourceRegistry();
    registry.register(versionResource);

    const resources = registry.listResources();
    expect(resources).toHaveLength(1);
    expect(resources[0].uri).toBe('workflow://version');
    expect(resources[0].name).toBe('Version');
    expect(resources[0].mimeType).toBe('text/plain');
  });

  it('should read resource', async () => {
    const registry = new ResourceRegistry();
    registry.register(versionResource);

    const content = await registry.readResource('workflow://version');
    expect(content).toMatch(/workflow-mcp v\d+\.\d+\.\d+/);
  });

  it('should throw error if resource not found', async () => {
    const registry = new ResourceRegistry();
    await expect(registry.readResource('unknown://uri')).rejects.toThrow(
      'Resource "unknown://uri" not found'
    );
  });

  it('should throw error if resource already registered', () => {
    const registry = new ResourceRegistry();
    registry.register(versionResource);
    expect(() => registry.register(versionResource)).toThrow(
      'Resource "workflow://version" already registered'
    );
  });
});
