const svg = document.querySelector('#graph');
const wrap = document.querySelector('#canvas-wrap');
const state = { nodes: [], edges: [], filter: 'all', search: '', selected: null };
const palette = { Source: '#4d8a68', Topic: '#b08a30', Claim: '#bb6750' };
let toastTimer;

function escapeText(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}

function kind(node) { return Array.isArray(node.labels) ? node.labels.find(x => ['Source', 'Topic', 'Claim'].includes(x)) || 'Topic' : 'Topic'; }

function filtered() {
  const query = state.search.toLowerCase().trim();
  return state.nodes.filter(n => (state.filter === 'all' || kind(n) === state.filter) && (!query || `${n.label} ${n.detail}`.toLowerCase().includes(query)));
}

function layoutNodes(nodes, width, height) {
  const types = ['Source', 'Claim', 'Topic'];
  const centerX = width / 2, centerY = height / 2;
  const ring = Math.min(width * 0.37, height * 0.38, 240);
  const byType = Object.fromEntries(types.map(type => [type, nodes.filter(n => kind(n) === type)]));
  return nodes.map(n => {
    const type = kind(n), group = byType[type], index = group.indexOf(n);
    const ringIndex = types.indexOf(type);
    const baseAngle = -Math.PI / 2 + ringIndex * (Math.PI * 2 / 3);
    const angle = baseAngle + ((index - (group.length - 1) / 2) * Math.min(0.55, 2.5 / Math.max(group.length, 1)));
    const radius = ring + (type === 'Topic' ? -40 : type === 'Claim' ? 0 : 26);
    return { ...n, type, x: centerX + Math.cos(angle) * radius, y: centerY + Math.sin(angle) * radius };
  });
}

function render() {
  const nodes = filtered();
  const visible = new Set(nodes.map(n => n.key));
  const width = Math.max(320, wrap.clientWidth), height = Math.max(340, wrap.clientHeight);
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  const positioned = layoutNodes(nodes, width, height);
  const positions = new Map(positioned.map(n => [n.key, n]));
  const edges = state.edges.filter(e => visible.has(e.from) && visible.has(e.to));
  document.querySelector('#items').innerHTML = nodes.map(n => `<button class="item ${n.key === state.selected ? 'selected' : ''}" role="listitem" data-key="${escapeText(n.key)}"><span class="item-symbol ${kind(n)}">${kind(n)[0]}</span><span class="item-copy"><b>${escapeText(n.label)}</b><small>${escapeText(n.detail || kind(n))}</small></span></button>`).join('');
  document.querySelector('#count').textContent = String(nodes.length);
  document.querySelector('#empty').classList.toggle('hidden', nodes.length !== 0);
  const lines = edges.map(e => {
    const a = positions.get(e.from), b = positions.get(e.to);
    return `<g><line class="edge" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"/><text class="edge-label" x="${(a.x + b.x) / 2}" y="${(a.y + b.y) / 2 - 5}">${escapeText(e.type.replaceAll('_', ' ').toLowerCase())}</text></g>`;
  }).join('');
  const circles = positioned.map(n => {
    const active = n.key === state.selected;
    const radius = n.type === 'Source' ? 30 : n.type === 'Claim' ? 26 : 24;
    const label = n.label.length > 20 ? `${n.label.slice(0, 18)}…` : n.label;
    return `<g class="node ${n.type} ${active ? 'active' : ''}" data-key="${escapeText(n.key)}" tabindex="0" role="button" aria-label="${escapeText(n.label)}, ${n.type}" transform="translate(${n.x} ${n.y})"><circle r="${active ? radius + 3 : radius}"/><text y="-2">${escapeText(label)}</text><text class="node-sub" y="12">${n.type.toUpperCase()}</text></g>`;
  }).join('');
  svg.innerHTML = `<g>${lines}</g><g>${circles}</g>`;
  document.querySelectorAll('.item').forEach(btn => btn.addEventListener('click', () => select(btn.dataset.key)));
  document.querySelectorAll('.node').forEach(node => {
    node.addEventListener('click', () => select(node.dataset.key));
    node.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(node.dataset.key); } });
  });
}

function connections(key) {
  return state.edges.filter(e => e.from === key || e.to === key).map(e => ({ edge: e, key: e.from === key ? e.to : e.from }));
}

function showOverview() {
  state.selected = null;
  document.querySelector('#detail-title').textContent = 'Graph overview';
  document.querySelector('#detail-body').innerHTML = `<div class="overview-stat"><span>Nodes</span><b id="node-total">${state.nodes.length}</b></div><div class="overview-stat"><span>Relationships</span><b id="edge-total">${state.edges.length}</b></div><div class="callout"><span class="callout-icon">↗</span><p>Select a node in the map to inspect how it connects to other ideas.</p></div><div class="query-card"><span class="eyebrow">UNDER THE HOOD</span><code>MATCH (s:Source)-[:MENTIONS]-&gt;(t:Topic)<br>RETURN s, t</code><small>Cypher runs directly inside the app.</small></div>`;
  document.querySelector('#close-detail').classList.add('hidden');
  document.querySelector('#selection').textContent = 'Select a node to inspect its connections.';
  render();
}

async function select(key) {
  const node = state.nodes.find(n => n.key === key);
  if (!node) return;
  state.selected = key;
  const related = connections(key);
  const type = kind(node);
  const note = type === 'Source' ? (node.note || 'This source was added to your local reading graph.') : type === 'Claim' ? node.label : node.detail || 'A topic in the reading graph.';
  document.querySelector('#detail-title').textContent = node.label;
  document.querySelector('#close-detail').classList.remove('hidden');
  document.querySelector('#selection').textContent = `${related.length} direct connection${related.length === 1 ? '' : 's'}`;
  document.querySelector('#detail-body').innerHTML = `<span class="detail-type ${type}">${type}</span><p class="detail-text">${escapeText(note)}</p><div class="detail-section"><h3>CONNECTED TO</h3>${related.length ? related.map(({ edge, key: otherKey }) => { const other = state.nodes.find(n => n.key === otherKey); return other ? `<div class="connection"><i style="background:${palette[kind(other)]}"></i><span>${escapeText(edge.type.replaceAll('_', ' ').toLowerCase())} · ${escapeText(other.label)}</span></div>` : ''; }).join('') : '<p class="detail-text">No linked items yet.</p>'}</div>${type === 'Source' ? `<div class="detail-section"><h3>TRACE A PATH</h3><div class="path-form"><select id="path-target" aria-label="Choose a destination">${state.nodes.filter(n => n.key !== key).map(n => `<option value="${escapeText(n.key)}">${escapeText(n.label)}</option>`).join('')}</select><button id="find-path" class="secondary-button">Find shortest path</button><div id="path-result"></div></div></div>` : ''}`;
  document.querySelector('#close-detail').onclick = showOverview;
  const find = document.querySelector('#find-path');
  if (find) find.onclick = async () => {
    const to = document.querySelector('#path-target').value;
    const result = await fetch(`/api/path?from=${encodeURIComponent(key)}&to=${encodeURIComponent(to)}`).then(r => r.json());
    document.querySelector('#path-result').innerHTML = result.path ? `<div class="path-result">${result.path.labels.map(escapeText).join(' <b>→</b> ')}<br><small>${result.path.links.map(escapeText).join(' · ')}</small></div>` : '<div class="path-result">No path found in five hops.</div>';
  };
  render();
}

async function refresh() {
  const data = await fetch('/api/graph').then(r => { if (!r.ok) throw new Error('Could not read the local graph.'); return r.json(); });
  state.nodes = data.nodes;
  state.edges = data.edges;
  document.querySelector('#db-version').textContent = data.version;
  document.querySelector('#db-status').textContent = 'Local graph ready';
  document.querySelector('#node-total').textContent = state.nodes.length;
  document.querySelector('#edge-total').textContent = state.edges.length;
  render();
  if (state.selected) select(state.selected);
}

function toast(message) {
  const el = document.querySelector('#toast');
  el.textContent = message;
  el.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove('show'), 2300);
}

function openDialog() { document.querySelector('#form-error').textContent = ''; document.querySelector('#source-dialog').showModal(); }
function closeDialog() { document.querySelector('#source-dialog').close(); }

document.querySelectorAll('[data-filter]').forEach(button => button.addEventListener('click', () => {
  document.querySelectorAll('[data-filter]').forEach(item => item.classList.toggle('active', item === button));
  state.filter = button.dataset.filter;
  render();
}));
document.querySelector('#search').addEventListener('input', e => { state.search = e.target.value; render(); });
document.querySelector('#search').addEventListener('keydown', e => { if (e.key === 'Enter') { const first = filtered()[0]; if (first) select(first.key); } });
document.addEventListener('keydown', e => { if (e.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) { e.preventDefault(); document.querySelector('#search').focus(); } if (e.key === 'Escape' && document.querySelector('#source-dialog').open) closeDialog(); });
document.querySelector('#refresh').addEventListener('click', () => refresh().catch(showError));
document.querySelector('#fit').addEventListener('click', render);
document.querySelector('#new-source').addEventListener('click', openDialog);
document.querySelector('#add-open').addEventListener('click', openDialog);
document.querySelector('#cancel-source').addEventListener('click', closeDialog);
document.querySelector('#cancel-source-text').addEventListener('click', closeDialog);
document.querySelector('#source-form').addEventListener('submit', async event => {
  event.preventDefault();
  const form = new FormData(event.currentTarget);
  const payload = Object.fromEntries(form.entries());
  const response = await fetch('/api/source', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(payload) });
  const data = await response.json();
  if (!response.ok) { document.querySelector('#form-error').textContent = data.error || 'Could not save this source.'; return; }
  closeDialog();
  event.currentTarget.reset();
  await refresh();
  select(data.key);
  toast('Source saved in your Relate graph.');
});
function showError(error) { document.querySelector('#db-status').textContent = 'Graph unavailable'; toast(error.message); }
new ResizeObserver(render).observe(wrap);
refresh().catch(showError);
