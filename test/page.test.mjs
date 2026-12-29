import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { TOOLS } from '../src/mcp.mjs';
import { SESSIONS } from '../src/studio.mjs';

const page = await readFile(new URL('../public/index.html', import.meta.url), 'utf8');

test('the page and the tools give the same names and prices', () => {
  for (const { name, price } of SESSIONS) {
    const row = page.split('<li>').find((part) => part.includes(`"name">${name}<`));
    assert.ok(row?.includes(`"price">${price === 0 ? 'Free' : `€${price}`}<`), name);
  }
});

test('the JSON attributes parse, and every tool has a label', () => {
  const attribute = (name) => JSON.parse(page.match(new RegExp(`${name}='([^']+)'`))[1]);
  assert.ok(attribute('suggestions').length > 0);
  assert.deepEqual(Object.keys(attribute('tool-labels')).sort(), TOOLS.map(({ name }) => name).sort());
});
