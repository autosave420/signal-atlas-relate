const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const port = 18791;
const testStoreDir = fs.mkdtempSync(path.join(os.tmpdir(), 'signal-atlas-test-'));
const testStorePath = path.join(testStoreDir, 'atlas.rl');
let server;

function request(route, options = {}) {
  return new Promise((resolve, reject) => {
    const req = http.request({ hostname: '127.0.0.1', port, path: route, method: options.method || 'GET', headers: options.body ? { 'content-type': 'application/json' } : {} }, res => {
      let data = '';
      res.setEncoding('utf8');
      res.on('data', chunk => data += chunk);
      res.on('end', () => resolve({ status: res.statusCode, body: data ? JSON.parse(data) : null }));
    });
    req.on('error', reject);
    if (options.body) req.write(JSON.stringify(options.body));
    req.end();
  });
}

before(async () => {
  server = spawn(process.execPath, ['server.js'], { cwd: root, env: { ...process.env, PORT: String(port), RELATE_STORE_PATH: testStorePath }, stdio: 'ignore' });
  for (let i = 0; i < 40; i++) {
    try { await request('/api/graph'); return; } catch { await new Promise(resolve => setTimeout(resolve, 100)); }
  }
  throw new Error('Test server did not start');
});

after(() => {
  if (server && !server.killed) server.kill();
  try { fs.rmSync(testStoreDir, { force: true, recursive: true }); } catch {}
});

test('opens a persistent Relate graph with connected demo data', async () => {
  const result = await request('/api/graph');
  assert.equal(result.status, 200);
  assert.ok(result.body.nodes.length >= 11);
  assert.ok(result.body.edges.length >= 15);
  assert.equal(result.body.version, '1.6.0');
  assert.ok(result.body.nodes.some(node => node.label === 'Urban shade'));
});

test('search uses topic relationships and returns matching sources', async () => {
  const result = await request('/api/search?q=shade');
  assert.equal(result.status, 200);
  assert.ok(result.body.rows.length >= 1);
  assert.ok(result.body.rows.some(row => row.topicName === 'Urban shade'));
});

test('adds a source and topic to the graph with validation', async () => {
  const invalid = await request('/api/source', { method: 'POST', body: { title: 'x', topic: '' } });
  assert.equal(invalid.status, 422);
  const created = await request('/api/source', { method: 'POST', body: { title: 'A test source about night buses', host: 'transit.example', topic: 'Night transit', note: 'Synthetic test record.' } });
  assert.equal(created.status, 201);
  const graph = await request('/api/graph');
  assert.ok(graph.body.nodes.some(node => node.key === created.body.key));
  assert.ok(graph.body.nodes.some(node => node.label === 'Night transit'));
  assert.ok(graph.body.edges.some(edge => edge.from === created.body.key && edge.type === 'MENTIONS'));
});

test('serves the actual app and rejects path traversal', async () => {
  const home = await fetch(`http://127.0.0.1:${port}/`);
  assert.equal(home.status, 200);
  assert.match(await home.text(), /Signal Atlas/);
  const traversal = await fetch(`http://127.0.0.1:${port}/%2e%2e%2fpackage.json`);
  assert.equal(traversal.status, 403);
});
