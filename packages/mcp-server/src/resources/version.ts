import type { ResourceDefinition } from './index.js';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

/**
 * Version resource for testing Resources functionality
 */
export const versionResource: ResourceDefinition = {
  uri: 'workflow://version',
  name: 'Version',
  description: 'Current workflow-mcp version',
  mimeType: 'text/plain',
  handler: async () => {
    const packageJsonPath = join(__dirname, '../../package.json');
    const packageJson = JSON.parse(readFileSync(packageJsonPath, 'utf-8'));
    return `workflow-mcp v${packageJson.version}`;
  },
};
