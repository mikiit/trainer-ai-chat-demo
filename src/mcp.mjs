// A small stateless MCP server over Streamable HTTP, written for a function that takes a web Request and returns a
// Response. It has no dependencies. Each POST carries one JSON-RPC message and gets one JSON answer.

import { DAYS_AHEAD, SESSIONS, ToolInputError, findFreeTimes, listSessions, requestBooking } from './studio.mjs';

const PROTOCOLS = ['2025-11-25', '2025-06-18', '2025-03-26'];
const MAX_BODY = 20_000;
const READS = { readOnlyHint: true, openWorldHint: false };

export const TOOLS = [
  {
    name: 'list_sessions',
    title: 'Sessions and prices',
    description: 'Every session type with its price in EUR, length and number of people, plus the cancellation rule, payment and address.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: READS,
  },
  {
    name: 'find_free_times',
    title: 'Free times',
    description: `Free start times on the studio's clock in Belgrade, up to ${DAYS_AHEAD} days ahead. It also returns today's date, so call it before you work out "tomorrow" or "Friday".`,
    inputSchema: {
      type: 'object',
      properties: {
        from: { type: 'string', description: 'First day, YYYY-MM-DD. Leave it out to start today.' },
        days: { type: 'integer', minimum: 1, maximum: DAYS_AHEAD, description: 'How many days to look at. 7 if left out.' },
        part_of_day: { type: 'string', enum: ['morning', 'afternoon', 'evening'], description: 'Leave it out for the whole day.' },
      },
      additionalProperties: false,
    },
    annotations: READS,
  },
  {
    name: 'request_booking',
    title: 'Request a booking',
    description: 'Request one free time for one session type. Call it only when the visitor has chosen both. This is a demo: the time is checked and nothing is stored.',
    inputSchema: {
      type: 'object',
      properties: {
        session: { type: 'string', enum: SESSIONS.map(({ id }) => id) },
        date: { type: 'string', description: 'YYYY-MM-DD' },
        time: { type: 'string', description: 'A start time that find_free_times returned, such as 17:00.' },
      },
      required: ['session', 'date', 'time'],
      additionalProperties: false,
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
  },
];

const RUN = { list_sessions: listSessions, find_free_times: findFreeTimes, request_booking: requestBooking };

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const json = (body, status = 200) => Response.json(body, { status, headers: { 'cache-control': 'no-store' } });
const failure = (id, code, message, status = 200) => json({ jsonrpc: '2.0', id, error: { code, message } }, status);

function callTool(params, now) {
  try {
    return { content: [{ type: 'text', text: JSON.stringify(RUN[params.name](params.arguments ?? {}, now)) }] };
  } catch (error) {
    if (!(error instanceof ToolInputError)) {
      throw error;
    }
    // The model reads the reason and can ask again with other values.
    return { isError: true, content: [{ type: 'text', text: error.message }] };
  }
}

function answer({ id, method, params }, now) {
  const result = (value) => json({ jsonrpc: '2.0', id, result: value });
  switch (method) {
    case 'initialize':
      return result({
        protocolVersion: PROTOCOLS.includes(params?.protocolVersion) ? params.protocolVersion : PROTOCOLS[0],
        capabilities: { tools: {} },
        serverInfo: { name: 'northside-demo-studio', version: '0.1.0' },
      });
    case 'ping':
      return result({});
    case 'tools/list':
      return result({ tools: TOOLS });
    case 'tools/call':
      if (!isObject(params) || !Object.hasOwn(RUN, params.name) || !isObject(params.arguments ?? {})) {
        return failure(id, -32602, 'Unknown tool, or arguments that are not an object.');
      }
      return result(callTool(params, now));
    default:
      return failure(id, -32601, `Method not found: ${method}`);
  }
}

/** The page and this server share one origin, so a browser on any other site is refused. */
function fromAnotherSite(request) {
  const origin = request.headers.get('origin');
  if (!origin || request.headers.get('sec-fetch-site') === 'same-origin') {
    return false;
  }
  return origin !== new URL(request.url).origin;
}

export async function handleMcp(request, now = new Date()) {
  if (fromAnotherSite(request)) {
    return new Response(null, { status: 403 });
  }
  if (request.method !== 'POST') {
    return new Response(null, { status: 405, headers: { allow: 'POST' } });
  }
  const body = await request.text();
  if (body.length > MAX_BODY) {
    return failure(null, -32600, 'The message is too long.', 413);
  }
  let message;
  try {
    message = JSON.parse(body);
  } catch {
    return failure(null, -32700, 'The message is not JSON.', 400);
  }
  if (!isObject(message) || message.jsonrpc !== '2.0' || typeof message.method !== 'string') {
    return failure(null, -32600, 'Send one JSON-RPC 2.0 message.', 400);
  }
  if (message.id === undefined) {
    return new Response(null, { status: 202 });
  }
  return answer(message, now);
}
