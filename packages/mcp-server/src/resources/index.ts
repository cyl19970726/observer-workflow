/**
 * MCP Resource definition
 */
export interface ResourceDefinition {
  uri: string;
  name: string;
  description: string;
  mimeType: string;
  handler: () => Promise<string>;
}

/**
 * Resources registry for managing MCP resources
 */
export class ResourceRegistry {
  private resources: Map<string, ResourceDefinition> = new Map();

  /**
   * Register a new resource
   */
  register(resource: ResourceDefinition): void {
    if (this.resources.has(resource.uri)) {
      throw new Error(`Resource "${resource.uri}" already registered`);
    }
    this.resources.set(resource.uri, resource);
  }

  /**
   * Get all registered resources
   */
  listResources(): Array<{ uri: string; name: string; description: string; mimeType: string }> {
    return Array.from(this.resources.values()).map((resource) => ({
      uri: resource.uri,
      name: resource.name,
      description: resource.description,
      mimeType: resource.mimeType,
    }));
  }

  /**
   * Read a resource by URI
   */
  async readResource(uri: string): Promise<string> {
    const resource = this.resources.get(uri);
    if (!resource) {
      throw new Error(`Resource "${uri}" not found`);
    }

    return resource.handler();
  }
}
