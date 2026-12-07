const KEY = 'supportHero.v1';
const COLORS = ['#0078d4','#8764b8','#038387','#c239b3','#ca5010','#498205','#005b70','#a4262c','#986f0b','#4f6bed'];

// Udviklere tilføjes manuelt i appen
const DEFAULT_DEVS = [];

let state = { devs: DEFAULT_DEVS.map(d => ({ ...d })), history: [] };
let pending = null;
let angle = 0;
let spinning = false;
let remote = false; // true når Netlify-API'et svarer (delt lager)
const API = '/api/state';

function normalize(s) {
  if (!s || !Array.isArray(s.devs) || !Array.isArray(s.history)) return null;
  return { devs: s.devs, history: s.history };
}
function loadLocal() {
  try { return normalize(JSON.parse(localStorage.getItem(KEY))); } catch (e) { return null; }
}
function save() {
  localStorage.setItem(KEY, JSON.stringify(state));
  if (remote) {
    fetch(API, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(state) })
      .then(r => { if (!r.ok) throw 0; })
      .catch(() => alert('Kunne ikke gemme på serveren. Prøv igen.'));
  }
}

// På Netlify gemmes data i en Netlify Blob via /api/state (delt på tværs af browsere og maskiner)
async function initRemote() {
  try {
    const r = await fetch(API, { cache: 'no-store' });
    if (!r.ok || !(r.headers.get('content-type') || '').includes('json')) return;
    const doc = normalize(await r.json());
    remote = true;
    if (doc) { state = doc; localStorage.setItem(KEY, JSON.stringify(state)); }
    else { state = loadLocal() || state; save(); }
  } catch (e) {}
}

const $ = id => document.getElementById(id);
const lastHero = () => state.history.length ? state.history[state.history.length - 1].hero : null;
const count = n => state.history.filter(h => h.hero === n).length;
const eligible = () => state.devs.filter(d => d.active && d.name !== lastHero());

function render() {
  const ul = $('devs'); ul.innerHTML = '';
  state.devs.forEach((d, i) => {
    const li = document.createElement('li');
    if (!d.active || d.name === lastHero()) li.className = 'off';
    const cb = document.createElement('input'); cb.type = 'checkbox'; cb.checked = d.active;
    cb.onchange = () => { d.active = cb.checked; save(); render(); };
    const nm = document.createElement('span'); nm.className = 'name'; nm.textContent = d.name;
    const meta = document.createElement('span'); meta.className = 'meta';
    meta.textContent = (d.name === lastHero() ? 'Seneste hero · ' : '') + count(d.name) + '× hero';
    const rm = document.createElement('button'); rm.textContent = '✕'; rm.title = 'Slet udvikler';
    rm.onclick = () => { if (confirm('Slet ' + d.name + '?')) { state.devs.splice(i, 1); save(); render(); } };
    li.append(cb, nm, meta, rm); ul.append(li);
  });
  const tb = $('history'); tb.innerHTML = '';
  state.history.slice().reverse().forEach((h, ri) => {
    const idx = state.history.length - 1 - ri;
    const tr = document.createElement('tr');
    tr.innerHTML = '<td></td><td></td><td></td>';
    tr.children[0].textContent = h.sprint; tr.children[1].textContent = h.hero;
    const del = document.createElement('button'); del.textContent = '✕';
    del.onclick = () => { state.history.splice(idx, 1); save(); render(); };
    tr.children[2].append(del); tb.append(tr);
  });
  drawWheel();
}

function drawWheel() {
  const c = $('wheel'), g = c.getContext('2d'), R = c.width / 2;
  const list = eligible();
  g.clearRect(0, 0, c.width, c.height);
  if (!list.length) {
    g.fillStyle = '#667'; g.font = '18px Segoe UI'; g.textAlign = 'center';
    g.fillText('Ingen udviklere til rådighed', R, R); $('spinBtn').disabled = true; return;
  }
  $('spinBtn').disabled = spinning;
  const seg = 2 * Math.PI / list.length;
  list.forEach((d, i) => {
    g.beginPath(); g.moveTo(R, R);
    g.arc(R, R, R - 10, angle + i * seg, angle + (i + 1) * seg); g.closePath();
    g.fillStyle = COLORS[i % COLORS.length]; g.fill();
    g.save(); g.translate(R, R); g.rotate(angle + (i + .5) * seg);
    g.fillStyle = '#fff'; g.font = 'bold 15px Segoe UI'; g.textAlign = 'right';
    g.fillText(d.name.slice(0, 18), R - 24, 5); g.restore();
  });
  g.fillStyle = '#1b1b1b'; g.beginPath(); g.arc(R, R, 18, 0, 7); g.fill();
  g.strokeStyle = '#1b1b1b'; g.lineWidth = 2;
  g.fillStyle = '#f0f0f0'; g.beginPath();
  g.moveTo(R - 12, 0); g.lineTo(R + 12, 0); g.lineTo(R, 28); g.fill();
}

function pickWinner(list) {
  if (!$('fair').checked) return Math.floor(Math.random() * list.length);
  const w = list.map(d => 1 / (count(d.name) + 1));
  let r = Math.random() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < w.length; i++) { r -= w[i]; if (r <= 0) return i; }
  return w.length - 1;
}

function spin() {
  const list = eligible();
  if (!list.length || spinning) return;
  spinning = true; pending = null;
  $('spinBtn').disabled = true; $('confirmBtn').hidden = true;
  $('result').textContent = '🎲 …'; $('result').className = 'result';
  const win = pickWinner(list), seg = 2 * Math.PI / list.length;
  const target = -Math.PI / 2 - (win + .5) * seg;
  const start = angle, turns = 5 + Math.floor(Math.random() * 3);
  let delta = (target - start) % (2 * Math.PI); if (delta > 0) delta -= 2 * Math.PI;
  const total = delta - turns * 2 * Math.PI, dur = 4500, t0 = performance.now();
  (function frame(t) {
    const p = Math.min((t - t0) / dur, 1), e = 1 - Math.pow(1 - p, 4);
    angle = start + total * e; drawWheel();
    if (p < 1) return requestAnimationFrame(frame);
    spinning = false; pending = list[win].name;
    $('result').textContent = '🎉 ' + pending + ' er Support Hero!';
    $('result').className = 'result win';
    $('confirmBtn').hidden = false; $('spinBtn').disabled = false;
  })(t0);
}

$('spinBtn').onclick = spin;
$('confirmBtn').onclick = () => {
  if (!pending) return;
  state.history.push({ sprint: $('sprintName').value.trim() || 'Sprint ' + (state.history.length + 1), hero: pending, date: new Date().toISOString() });
  pending = null; $('confirmBtn').hidden = true; $('sprintName').value = '';
  save(); render();
};
$('addDev').onclick = () => {
  const n = $('newDev').value.trim();
  if (!n || state.devs.some(d => d.name.toLowerCase() === n.toLowerCase())) return;
  state.devs.push({ name: n, active: true }); $('newDev').value = ''; save(); render();
};
$('newDev').onkeydown = e => { if (e.key === 'Enter') $('addDev').click(); };
$('exportBtn').onclick = () => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' }));
  a.download = 'supporthero-data.json'; a.click();
};
$('importBtn').onclick = () => $('importFile').click();
$('importFile').onchange = e => {
  const f = e.target.files[0]; if (!f) return;
  f.text().then(t => {
    const s = JSON.parse(t);
    if (!s.devs || !s.history) throw 0;
    state = s; save(); render();
  }).catch(() => alert('Ugyldig fil'));
};

function showStorage() {
  $('storageInfo').textContent = remote
    ? 'Data gemmes på serveren (Netlify) og deles på tværs af browsere og maskiner. Eksport/import kan bruges til backup.'
    : 'Data gemmes kun i denne browser (ingen server fundet). Brug eksport/import til at flytte data.';
}

loadLocalInto();
render();
initRemote().then(() => { showStorage(); render(); });

function loadLocalInto() { state = loadLocal() || state; }
