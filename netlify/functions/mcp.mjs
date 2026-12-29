import { handleMcp } from '../../src/mcp.mjs';

export default (request) => handleMcp(request);

export const config = { path: '/api/mcp' };
