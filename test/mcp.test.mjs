import assert from 'node:assert/strict';
import test from 'node:test';
import { TOOLS, handleMcp } from '../src/mcp.mjs';

const URL_ = 'https://demo.example/api/mcp';
const NOW = new Date('2027-01-04T09:30:00Z');
const post = (body, headers = {}) =>
  handleMcp(new Request(URL_, { method: 'POST', headers, body: typeof body === 'string' ? body : JSON.stringify(body) }), NOW);
const rpc = async (method, params) => (await post({ jsonrpc: '2.0', id: 1, method, params })).json();

test('initialize answers with a version both sides know', async () => {
  assert.equal((await rpc('initialize', { protocolVersion: '2025-06-18' })).result.protocolVersion, '2025-06-18');
  assert.equal((await rpc('initialize', { protocolVersion: '1999-01-01' })).result.protocolVersion, '2025-11-25');
});

test('only request_booking is marked as a tool that writes', async () => {
  const { result } = await rpc('tools/list');
  assert.deepEqual(result.tools.filter((tool) => !tool.annotations.readOnlyHint).map(({ name }) => name), ['request_booking']);
  assert.equal(result.tools.length, TOOLS.length);
});

test('a tool call returns its data as text', async () => {
  const { result } = await rpc('tools/call', { name: 'find_free_times', arguments: { days: 3 } });
  assert.equal(JSON.parse(result.content[0].text).today, '2027-01-04');
});

test('a bad argument is a tool error the model can read', async () => {
  const { result } = await rpc('tools/call', { name: 'find_free_times', arguments: { from: 'Friday' } });
  assert.equal(result.isError, true);
  assert.match(result.content[0].text, /YYYY-MM-DD/);
});

test('an unknown tool, an inherited name and an unknown method are protocol errors', async () => {
  assert.equal((await rpc('tools/call', { name: 'drop_table' })).error.code, -32602);
  assert.equal((await rpc('tools/call', { name: 'toString' })).error.code, -32602);
  assert.equal((await rpc('tools/call', { name: 'list_sessions', arguments: [] })).error.code, -32602);
  assert.equal((await rpc('server/discover')).error.code, -32601);
});

test('HTTP edges', async () => {
  assert.equal((await post({ jsonrpc: '2.0', method: 'notifications/initialized' })).status, 202);
  assert.equal((await post('{')).status, 400);
  assert.equal((await post('[]')).status, 400);
  assert.equal((await post('x'.repeat(20_001))).status, 413);
  const get = await handleMcp(new Request(URL_));
  assert.equal(get.status, 405);
  assert.equal(get.headers.get('allow'), 'POST');
});

test('a browser on another site is refused, the page itself is not', async () => {
  const ping = { jsonrpc: '2.0', id: 1, method: 'ping' };
  assert.equal((await post(ping, { origin: 'https://other.example' })).status, 403);
  assert.equal((await post(ping, { origin: 'https://demo.example' })).status, 200);
});
