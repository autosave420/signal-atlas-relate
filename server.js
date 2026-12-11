const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { Database, RelateError } = require('@relate/relate');

const root = __dirname;
const db = Database.open(process.env.RELATE_STORE_PATH || path.join(root, 'atlas.rl'));
const conn = db.connect();
const mime = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml' };

function seed() {
  const count = conn.query('MATCH (n) RETURN count(n) AS n').single().n;
  if (count) return;
  conn.query(`
    CREATE (s1:Source {key:'src-city', title:'A cooler walk through the city', host:'fieldnotes.example', note:'A synthetic sample about shade, crossings, and walking routes.'}),
           (s2:Source {key:'src-library', title:'Libraries after dark', host:'community.example', note:'A synthetic sample about opening hours and shared spaces.'}),
           (s3:Source {key:'src-repair', title:'Repair before replace', host:'circular.example', note:'A synthetic sample about neighborhood repair events.'}),
           (s4:Source {key:'src-garden', title:'The small garden map', host:'commons.example', note:'A synthetic sample about gardens and public access.'}),
           (t1:Topic {key:'topic-shade', name:'Urban shade'}),
           (t2:Topic {key:'topic-access', name:'Public access'}),
           (t3:Topic {key:'topic-reuse', name:'Repair and reuse'}),
           (t4:Topic {key:'topic-community', name:'Community spaces'}),
           (c1:Claim {key:'claim-route', text:'A route feels safer when rest points are visible.'}),
           (c2:Claim {key:'claim-hours', text:'Later opening hours make shared spaces easier to use.'}),
           (c3:Claim {key:'claim-repair', text:'Repair events can keep useful items in circulation.'}),
           (s1)-[:MENTIONS]->(t1), (s1)-[:MENTIONS]->(t2), (s1)-[:SUPPORTS]->(c1),
           (s2)-[:MENTIONS]->(t2), (s2)-[:MENTIONS]->(t4), (s2)-[:SUPPORTS]->(c2),
           (s3)-[:MENTIONS]->(t3), (s3)-[:MENTIONS]->(t4), (s3)-[:SUPPORTS]->(c3),
           (s4)-[:MENTIONS]->(t1), (s4)-[:MENTIONS]->(t4),
           (c1)-[:ABOUT]->(t2), (c2)-[:ABOUT]->(t4), (c3)-[:ABOUT]->(t3),
           (t1)-[:OVERLAPS_WITH]->(t2), (t2)-[:OVERLAPS_WITH]->(t4), (t3)-[:OVERLAPS_WITH]->(t4)
  `);
}

function graph() {
  const nodes = conn.query('MATCH (n) RETURN n.key AS key, labels(n) AS labels, coalesce(n.title,n.name,n.text) AS label, coalesce(n.host,\'\') AS detail ORDER BY label').rows;
  const edges = conn.query('MATCH (a)-[r]->(b) RETURN a.key AS from, type(r) AS type, b.key AS to').rows;
  return { nodes, edges, version: require('@relate/relate/package.json').version };
}

function respond(res, status, payload, type = 'application/json; charset=utf-8') {
  const body = typeof payload === 'string' ? payload : JSON.stringify(payload);
  res.writeHead(status, { 'content-type': type, 'content-length': Buffer.byteLength(body), 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => { body += chunk; if (body.length > 12_000) reject(new Error('Request too large')); });
    req.on('end', () => { try { resolve(JSON.parse(body || '{}')); } catch { reject(new Error('Invalid JSON')); } });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  try {
    if (req.method === 'GET' && url.pathname === '/api/graph') return respond(res, 200, graph());
    if (req.method === 'GET' && url.pathname === '/api/search') {
      const term = (url.searchParams.get('q') || '').trim().slice(0, 100);
      const rows = conn.query(`MATCH (s:Source)-[:MENTIONS]->(t:Topic) WHERE toLower(s.title) CONTAINS toLower($term) OR toLower(t.name) CONTAINS toLower($term) RETURN s.key AS source, s.title AS title, t.key AS topic, t.name AS topicName ORDER BY title`, { term }).rows;
      return respond(res, 200, { rows });
    }
    if (req.method === 'GET' && url.pathname === '/api/path') {
      const from = (url.searchParams.get('from') || '').slice(0, 100);
      const to = (url.searchParams.get('to') || '').slice(0, 100);
      const result = conn.query('MATCH p=shortestPath((a {key:$from})-[*..5]-(b {key:$to})) RETURN [n IN nodes(p) | coalesce(n.title,n.name,n.text)] AS labels, [r IN relationships(p) | type(r)] AS links', { from, to }).rows;
      return respond(res, 200, { path: result[0] || null });
    }
    if (req.method === 'POST' && url.pathname === '/api/source') {
      const input = await readBody(req);
      const title = String(input.title || '').trim().slice(0, 120);
      const topic = String(input.topic || '').trim().slice(0, 60);
      const note = String(input.note || '').trim().slice(0, 400);
      let host = String(input.host || '').trim().toLowerCase().replace(/[^a-z0-9.-]/g, '').slice(0, 100);
      if (title.length < 3 || topic.length < 2) return respond(res, 422, { error: 'Add a title and a topic.' });
      const key = `src-${crypto.randomUUID()}`;
      const topicKey = `topic-${topic.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || crypto.randomUUID()}`;
      conn.query('MERGE (t:Topic {key:$topicKey}) ON CREATE SET t.name=$topic MERGE (s:Source {key:$key}) SET s.title=$title, s.host=$host, s.note=$note MERGE (s)-[:MENTIONS]->(t)', { key, title, topic, note, host, topicKey });
      return respond(res, 201, { key });
    }
    if (req.method === 'GET' && url.pathname === '/') {
      const html = fs.readFileSync(path.join(root, 'index.html'));
      res.writeHead(200, { 'content-type': mime['.html'], 'content-length': html.length, 'cache-control': 'no-store' });
      return res.end(html);
    }
    const file = path.resolve(root, `.${decodeURIComponent(url.pathname)}`);
    if (!file.startsWith(root + path.sep)) return respond(res, 403, { error: 'Forbidden' });
    const ext = path.extname(file);
    if (!mime[ext] || !fs.existsSync(file)) return respond(res, 404, { error: 'Not found' });
    const body = fs.readFileSync(file);
    res.writeHead(200, { 'content-type': mime[ext], 'content-length': body.length, 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' });
    return res.end(body);
  } catch (error) {
    const status = error.message === 'Request too large' ? 413 : 400;
    return respond(res, status, { error: error instanceof RelateError ? error.message : error.message || 'Request failed' });
  }
});

seed();
const port = Number(process.env.PORT || 8791);
server.listen(port, '127.0.0.1', () => console.log(`Signal Atlas on http://127.0.0.1:${port}`));
