// multiplayer.js — online slither.io-style mode for Durr Durr Juan Snake.
//
// How rooms work: there's no game server. The person who creates a room runs
// the game in their own browser, and friends connect straight to them
// (WebRTC, through the free PeerJS service) using the 4-letter room code.
// If the room creator closes the page, the room ends.

(() => {
// ---------- tuning ----------
const ARENA = 1500;            // arena radius in pixels
const HZ = 60, DT = 1 / HZ;    // simulation rate (room creator only)
const SEND_HZ = 20;            // how often the room creator sends updates
const SPACING = 6;             // pixels of body per unit of length
const START_LEN = 14;
const MAX_PLAYERS = 8;
const MIN_SNAKES = 7;          // bots top the room up to this many snakes
const SPEED = 135, BOOST = 280, TURN = 3.8;
const FOOD_TARGET = 380;
const PEER_PREFIX = 'durrjuansnake-v1-';
const PEERJS_URL = 'https://cdn.jsdelivr.net/npm/peerjs@1.5.4/dist/peerjs.min.js';
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
const COLORS = ['#4e7cf6','#ff5b3a','#35d42d','#ffc61a','#c35cf0','#22d3ee','#ff7ab6','#f97316','#a3e635','#f1f5f9'];
const FOOD_COLORS = ['#ff5b5b','#ffd23f','#3ee07a','#4fc3ff','#c77dff','#ff8fd1','#ffa94d'];
const BOT_NAMES = ['Durr Bot','Juanito','Noodle','Sir Hiss','Spaghetti','Zigzag','Lil Juan','Slinky','Wormy','Señor Snek'];

const cv = document.getElementById('game');
const g = cv.getContext('2d');
const $ = id => document.getElementById(id);

// ---------- state ----------
let role = null;               // 'host' | 'client' | 'solo'
let running = false, ended = '';
let peer = null, hostConn = null, connectTimer = null;
const clients = new Map();     // conn -> {sid}
let code = '', myId = 0, myName = 'Juan';
const snakes = new Map(), foods = new Map();
let nextId = 1, nextFood = 1, acc = 0, sendAcc = 0, inAcc = 0, hudAcc = 0;
let pend = {fe: [], fa: [], ev: []};
const input = {a: 0, b: false};
const keys = {};
const cam = {x: 0, y: 0, z: 0.85};
let feed = [], pops = [], deathPos = null, deathMsg = '', myBest = 0, lastTime = 0;

// ---------- helpers ----------
const rnd = (a, b) => a + Math.random() * (b - a);
const dist2 = (a, b) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2;
const radius = len => 9 + Math.min(16, Math.sqrt(len) * 0.9);
const angDiff = (a, b) => ((a - b + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI;
function circle(x, y, r){ g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill(); }
function shade(hex, amt){
  const n = parseInt(hex.slice(1), 16);
  const c = v => Math.max(0, Math.min(255, v + amt));
  return `rgb(${c(n >> 16)},${c((n >> 8) & 255)},${c(n & 255)})`;
}
function setStatus(msg){ const el = $('mpStatus'); if (el) el.textContent = msg; }
function bestKey(){ return 'mp'; }

// points along a path, every `step` pixels, up to maxLen pixels
function sample(path, step, maxLen){
  const out = [];
  if (!path.length) return out;
  out.push({x: path[0].x, y: path[0].y});
  let carry = 0, total = 0;
  for (let i = 1; i < path.length; i++){
    const a = path[i - 1], b = path[i];
    const seg = Math.hypot(b.x - a.x, b.y - a.y);
    let pos = step - carry;
    while (pos <= seg){
      if (total + pos > maxLen) return out;
      const k = pos / seg;
      out.push({x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k});
      pos += step;
    }
    carry = seg - (pos - step);
    total += seg;
    if (total > maxLen) return out;
  }
  return out;
}
function trim(s){
  const max = s.len * SPACING;
  let tot = 0;
  for (let i = 1; i < s.path.length; i++){
    tot += Math.hypot(s.path[i].x - s.path[i-1].x, s.path[i].y - s.path[i-1].y);
    if (tot > max){ s.path.length = i + 1; return; }
  }
}
function headOf(s){ return role === 'client' ? s.disp : s.path[0]; }
function angleOf(s){
  const p = s.path;
  if (p.length < 2) return s.a || 0;
  const b = p[Math.min(4, p.length - 1)];
  return Math.atan2(p[0].y - b.y, p[0].x - b.x);
}

// ================= room creator: the actual game =================
function makeSnake(name, bot){
  const id = nextId++;
  const s = {id, name, bot, color: COLORS[(id - 1) % COLORS.length], len: START_LEN, alive: false,
             path: [], a: 0, ta: 0, boost: false, bAcc: 0, kills: 0, r: radius(START_LEN), respawnAt: 0};
  snakes.set(id, s);
  spawn(s);
  return s;
}

function spawn(s){
  let best = {x: 0, y: 0}, bestD = -1;
  for (let i = 0; i < 25; i++){
    const ang = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * ARENA * 0.75;
    const p = {x: Math.cos(ang) * rr, y: Math.sin(ang) * rr};
    let d = 1e12;
    for (const o of snakes.values()){
      if (o === s || !o.alive) continue;
      for (let j = 0; j < o.path.length; j += 8) d = Math.min(d, dist2(p, o.path[j]));
    }
    if (d > bestD){ bestD = d; best = p; }
  }
  s.a = s.ta = Math.atan2(-best.y, -best.x) + rnd(-0.6, 0.6);
  s.len = START_LEN; s.kills = 0; s.boost = false; s.bAcc = 0; s.r = radius(s.len);
  s.path = [];
  for (let i = 0; i <= s.len * SPACING; i += 2.25)
    s.path.push({x: best.x - Math.cos(s.a) * i, y: best.y - Math.sin(s.a) * i});
  s.alive = true;
}

function addFood(x, y, v, c, apple){
  const f = {i: nextFood++, x, y, v, c: c || FOOD_COLORS[Math.floor(Math.random() * FOOD_COLORS.length)], a: apple ? 1 : 0};
  foods.set(f.i, f);
  pend.fa.push([f.i, Math.round(x), Math.round(y), v, f.c, f.a]);
}
function randomFood(){
  const ang = Math.random() * Math.PI * 2, rr = Math.sqrt(Math.random()) * (ARENA - 30);
  const apple = Math.random() < 0.05;
  addFood(Math.cos(ang) * rr, Math.sin(ang) * rr, apple ? 6 : (Math.random() < 0.15 ? 2 : 1), null, apple);
}

function kill(s, killer, left){
  if (!s.alive) return;
  s.alive = false;
  if (!left){
    const pts = sample(s.path, 12, s.len * SPACING);
    const v = Math.max(1, Math.round(s.len * 0.75 / Math.max(1, pts.length)));
    for (const p of pts) addFood(p.x + rnd(-6, 6), p.y + rnd(-6, 6), v, s.color);
  }
  if (killer) killer.kills++;
  if (!(left && s.bot)) pend.ev.push(left ? ['l', s.name] : ['k', killer ? killer.name : '', s.name, s.id]);
  if (s.bot) s.respawnAt = performance.now() + 2500;
}

function botThink(s){
  const h = s.path[0];
  s.think = (s.think || 0) - DT;
  const look = s.r + 45;
  const ahead = {x: h.x + Math.cos(s.a) * look, y: h.y + Math.sin(s.a) * look};
  let danger = ahead.x ** 2 + ahead.y ** 2 > (ARENA - 40) ** 2;
  if (!danger){
    for (const o of snakes.values()){
      if (o === s || !o.alive) continue;
      if (dist2(h, o.path[0]) > (o.len * SPACING + 150) ** 2) continue;
      const lim = (o.r + s.r + 8) ** 2;
      for (let i = 0; i < o.path.length; i += 4) if (dist2(ahead, o.path[i]) < lim){ danger = true; break; }
      if (danger) break;
    }
  }
  if (danger){ s.ta = s.a + (s.turnDir || 1) * 1.6; s.boost = false; return; }
  if (s.think <= 0){
    s.think = rnd(0.3, 0.8);
    s.turnDir = Math.random() < 0.5 ? -1 : 1;
    let best = null, bd = 380 * 380;
    for (const f of foods.values()){
      const d = dist2(h, f) / f.v;
      if (d < bd){ bd = d; best = f; }
    }
    s.ta = best ? Math.atan2(best.y - h.y, best.x - h.x) : s.a + rnd(-1, 1);
    s.boost = !!best && best.v >= 3 && Math.random() < 0.3;
  }
}

function simTick(now){
  const list = [...snakes.values()];
  // move
  for (const s of list){
    if (!s.alive){ if (s.bot && now > s.respawnAt) spawn(s); continue; }
    if (s.bot) botThink(s);
    const maxT = TURN * DT;
    s.a += Math.max(-maxT, Math.min(maxT, angDiff(s.ta, s.a)));
    const boosting = s.boost && s.len > START_LEN;
    const sp = boosting ? BOOST : SPEED;
    const h = s.path[0];
    const nh = {x: h.x + Math.cos(s.a) * sp * DT, y: h.y + Math.sin(s.a) * sp * DT};
    s.path.unshift(nh);
    if (boosting){
      s.bAcc += DT * 4;
      while (s.bAcc >= 1){
        s.bAcc--; s.len--;
        const t = s.path[s.path.length - 1];
        addFood(t.x + rnd(-5, 5), t.y + rnd(-5, 5), 1, s.color);
      }
    }
    trim(s);
    s.r = radius(s.len);
    if (nh.x ** 2 + nh.y ** 2 > (ARENA - s.r * 0.5) ** 2) kill(s, null);
  }
  // eat
  for (const s of list){
    if (!s.alive) continue;
    const h = s.path[0], rr = (s.r + 7) ** 2;
    for (const f of foods.values()){
      if ((f.x - h.x) ** 2 + (f.y - h.y) ** 2 < rr){
        foods.delete(f.i); pend.fe.push(f.i); s.len += f.v;
        if (f.a) pend.ev.push(['d', s.id, Math.round(f.x), Math.round(f.y)]);
      }
    }
  }
  // crash into other snakes
  const bodies = new Map();
  for (const o of list) if (o.alive) bodies.set(o.id, sample(o.path, Math.max(6, o.r * 0.7), o.len * SPACING));
  for (const s of list){
    if (!s.alive) continue;
    const h = s.path[0];
    for (const o of list){
      if (o === s || !o.alive) continue;
      const pts = bodies.get(o.id);
      if (dist2(h, pts[0]) > (o.len * SPACING + 60) ** 2) continue;
      const lim = (s.r * 0.6 + o.r * 0.85) ** 2;
      let hit = false;
      for (let i = 0; i < pts.length; i++) if (dist2(h, pts[i]) < lim){ hit = true; break; }
      if (hit){ kill(s, o); break; }
    }
  }
  while (foods.size < FOOD_TARGET) randomFood();
}

function manageBots(){
  const humans = [...snakes.values()].filter(s => !s.bot).length;
  const bots = [...snakes.values()].filter(s => s.bot);
  const want = Math.max(0, MIN_SNAKES - humans);
  while (bots.length < want){
    const used = new Set(bots.map(b => b.name));
    const name = BOT_NAMES.find(n => !used.has(n)) || 'Bot';
    bots.push(makeSnake(name, true));
  }
  while (bots.length > want){
    const b = bots.pop();
    kill(b, null, true); snakes.delete(b.id);
  }
}

function snapshot(){
  return {t: 's',
    s: [...snakes.values()].map(s => [s.id, s.alive ? Math.round(s.path[0].x) : 0, s.alive ? Math.round(s.path[0].y) : 0,
         s.len, s.alive ? 1 : 0, s.boost ? 1 : 0, s.name, s.color, s.kills, s.bot ? 1 : 0]),
    fe: pend.fe, fa: pend.fa, ev: pend.ev};
}
function initMessage(sid){
  return {t: 'init', you: sid, code,
    f: [...foods.values()].map(f => [f.i, Math.round(f.x), Math.round(f.y), f.v, f.c, f.a]),
    s: [...snakes.values()].map(s => [s.id, s.name, s.color, s.len, s.alive ? 1 : 0, s.bot ? 1 : 0, s.kills,
         s.alive ? sample(s.path, 6, s.len * SPACING).flatMap(p => [Math.round(p.x), Math.round(p.y)]) : []])};
}

function broadcast(){
  const msg = snapshot();
  for (const [conn, c] of clients) if (c.sid && conn.open){ try { conn.send(msg); } catch(e){} }
  applyEvents(msg.ev);
  pend = {fe: [], fa: [], ev: []};
}

function onClientData(conn, d){
  const c = clients.get(conn);
  if (!c || !d || typeof d !== 'object') return;
  if (d.t === 'hi' && !c.sid){
    const humans = [...snakes.values()].filter(s => !s.bot).length;
    if (humans >= MAX_PLAYERS){ conn.send({t: 'full'}); setTimeout(() => conn.close(), 300); return; }
    const name = String(d.name || 'Juan').replace(/[<>]/g, '').slice(0, 14) || 'Juan';
    const s = makeSnake(name, false);
    c.sid = s.id;
    manageBots();
    conn.send(initMessage(s.id));
    pend.ev.push(['j', name]);
  } else if (d.t === 'in' && c.sid){
    const s = snakes.get(c.sid);
    if (s && Number.isFinite(d.a)){ s.ta = d.a; s.boost = !!d.b; }
  } else if (d.t === 're' && c.sid){
    const s = snakes.get(c.sid);
    if (s && !s.alive) spawn(s);
  }
}
function dropClient(conn){
  const c = clients.get(conn);
  if (c && c.sid){
    const s = snakes.get(c.sid);
    if (s){ kill(s, null, true); snakes.delete(c.sid); }
    manageBots();
  }
  clients.delete(conn);
}

function hostFrame(dt, now){
  const me = snakes.get(myId);
  acc += dt;
  let steps = 0;
  while (acc >= DT && steps < 6){
    acc -= DT; steps++;
    if (me){ me.ta = input.a; me.boost = input.b; }
    simTick(now);
  }
  if (steps === 6) acc = 0;
  sendAcc += dt;
  if (sendAcc >= 1 / SEND_HZ){ sendAcc = 0; broadcast(); }
}

// ================= joiner: show what the room creator sends =================
function onHostData(d){
  if (!d || typeof d !== 'object') return;
  if (d.t === 'full'){ setStatus('That room is full (8 players max).'); cleanup(); return; }
  if (d.t === 'init'){
    clearTimeout(connectTimer);
    snakes.clear(); foods.clear();
    myId = d.you;
    for (const f of d.f) foods.set(f[0], {i: f[0], x: f[1], y: f[2], v: f[3], c: f[4], a: f[5]});
    for (const [id, name, color, len, alive, bot, kills, flat] of d.s){
      const path = [];
      for (let i = 0; i < flat.length; i += 2) path.push({x: flat[i], y: flat[i + 1]});
      snakes.set(id, {id, name, color, len, alive: !!alive, bot: !!bot, kills, r: radius(len), path,
                      disp: path[0] ? {...path[0]} : null, tx: path[0]?.x, ty: path[0]?.y});
    }
    begin();
    return;
  }
  if (d.t === 's' && running) applySnapshot(d);
}

function applySnapshot(m){
  const seen = new Set();
  for (const [id, x, y, len, alive, boost, name, color, kills, bot] of m.s){
    seen.add(id);
    let s = snakes.get(id);
    if (!s){ s = {id, path: [], disp: null, alive: false}; snakes.set(id, s); }
    const was = s.alive;
    Object.assign(s, {name, color, len, boost: !!boost, kills, bot: !!bot, r: radius(len), alive: !!alive});
    if (s.alive){
      if (!was || !s.disp){ s.path = [{x, y}]; s.disp = {x, y}; }
      s.tx = x; s.ty = y;
    }
  }
  for (const id of [...snakes.keys()]) if (!seen.has(id)) snakes.delete(id);
  for (const i of m.fe) foods.delete(i);
  for (const f of m.fa) foods.set(f[0], {i: f[0], x: f[1], y: f[2], v: f[3], c: f[4], a: f[5]});
  applyEvents(m.ev);
}

function clientFrame(dt){
  const k = 1 - Math.exp(-dt * 18);
  for (const s of snakes.values()){
    if (!s.alive || !s.disp) continue;
    s.disp.x += (s.tx - s.disp.x) * k;
    s.disp.y += (s.ty - s.disp.y) * k;
    const p0 = s.path[0];
    if (!p0 || dist2(p0, s.disp) >= 4) s.path.unshift({x: s.disp.x, y: s.disp.y});
    trim(s);
  }
  inAcc += dt;
  if (inAcc >= 1 / SEND_HZ && hostConn && hostConn.open){
    inAcc = 0;
    try { hostConn.send({t: 'in', a: input.a, b: input.b}); } catch(e){}
  }
}

// ================= shared =================
function applyEvents(ev){
  const now = performance.now();
  for (const e of ev || []){
    if (e[0] === 'd' && e[1] === myId)
      pops.push({x: e[2], y: e[3], t: now, rot: rnd(-0.25, 0.25), c: ['#3db8ff','#35d42d','#ffc61a','#c35cf0','#ff5a5a'][Math.floor(Math.random()*5)]});
    else if (e[0] === 'k'){
      feed.push({t: now, text: e[1] ? `${e[1]} ate ${e[2]}` : `${e[2]} crashed into the wall`});
      if (e[3] === myId){
        const me = snakes.get(myId); if (me && me.path[0]) deathPos = {...me.path[0]};
        deathMsg = e[1] ? e[1] + ' ate you!' : 'You hit the wall!';
      }
    }
    else if (e[0] === 'j') feed.push({t: now, text: `${e[1]} joined`});
    else if (e[0] === 'l') feed.push({t: now, text: `${e[1]} left`});
  }
  feed = feed.slice(-5);
}

function respawn(){
  const me = snakes.get(myId);
  if (!me || me.alive) return;
  if (role === 'client'){ if (hostConn && hostConn.open) hostConn.send({t: 're'}); }
  else spawn(me);
}

function myAngle(){
  const me = snakes.get(myId);
  return me ? (role === 'client' ? angleOf(me) : me.a) : input.a;
}

// ================= drawing =================
function render(now){
  const W = cv.width, H = cv.height;
  g.fillStyle = '#3a1616'; g.fillRect(0, 0, W, H);
  g.save();
  g.translate(W / 2, H / 2); g.scale(cam.z, cam.z); g.translate(-cam.x, -cam.y);

  // grass inside the arena
  const vw = W / 2 / cam.z, vh = H / 2 / cam.z, C = 64;
  g.save();
  g.beginPath(); g.arc(0, 0, ARENA, 0, Math.PI * 2); g.clip();
  const x0 = Math.floor((cam.x - vw) / C), x1 = Math.ceil((cam.x + vw) / C);
  const y0 = Math.floor((cam.y - vh) / C), y1 = Math.ceil((cam.y + vh) / C);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++){
    g.fillStyle = (x + y) & 1 ? '#2c5a1b' : '#326421';
    g.fillRect(x * C, y * C, C, C);
  }
  g.restore();
  g.strokeStyle = '#ff4d4d'; g.lineWidth = 10;
  g.beginPath(); g.arc(0, 0, ARENA, 0, Math.PI * 2); g.stroke();

  // food
  const inView = (x, y, m) => Math.abs(x - cam.x) < vw + m && Math.abs(y - cam.y) < vh + m;
  for (const f of foods.values()){
    if (!inView(f.x, f.y, 30)) continue;
    // every piece of food is a real-looking apple: bigger value = bigger apple
    const sz = (f.a ? 34 : Math.min(30, 13 + f.v * 3)) * (1 + 0.06 * Math.sin(now / 250 + f.i));
    g.drawImage(appleSprite, f.x - sz / 2, f.y - sz / 2, sz, sz);
  }

  // snakes (yours on top)
  const order = [...snakes.values()].filter(s => s.alive && s.path.length).sort((a, b) => (a.id === myId) - (b.id === myId));
  for (const s of order) drawSnake(s, now, inView);

  // "durr" when you eat an apple
  pops = pops.filter(p => now - p.t < 900);
  for (const p of pops){
    const k = (now - p.t) / 900;
    const sc = (k < 0.15 ? 0.4 + (k / 0.15) * 0.9 : 1.3 - (k - 0.15) * 0.35) / cam.z;
    g.save();
    g.globalAlpha = k < 0.6 ? 1 : 1 - (k - 0.6) / 0.4;
    g.translate(p.x, p.y - k * 55 / cam.z); g.rotate(p.rot); g.scale(sc, sc);
    g.font = '30px "Luckiest Guy", Impact, "Arial Black", sans-serif';
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.lineWidth = 6; g.strokeStyle = 'rgba(0,0,0,.75)';
    g.strokeText('durr', 3, 3); g.strokeText('durr', 0, 0);
    g.fillStyle = p.c; g.fillText('durr', 0, 0);
    g.restore();
  }
  g.restore();
  drawHud(now);
}

function drawSnake(s, now, inView){
  const r = s.r;
  const pts = sample(s.path, Math.max(3, r * 0.45), s.len * SPACING);
  if (!pts.length) return;
  const h = pts[0];
  if (!inView(h.x, h.y, s.len * SPACING + 50)) return;
  const dark = shade(s.color, -45), mid = shade(s.color, -18);
  if (s.boost && s.len > START_LEN){
    g.globalAlpha = 0.22; g.fillStyle = s.color;
    for (let i = pts.length - 1; i >= 0; i -= 2) circle(pts[i].x, pts[i].y, r * 1.55);
    g.globalAlpha = 1;
  }
  g.fillStyle = dark;
  for (let i = pts.length - 1; i >= 0; i--) circle(pts[i].x, pts[i].y + 1.5, r + 1.5);
  for (let i = pts.length - 1; i >= 0; i--){
    g.fillStyle = Math.floor(i / 4) % 2 ? s.color : mid;
    circle(pts[i].x, pts[i].y, r);
  }
  const ang = pts.length > 1 ? Math.atan2(h.y - pts[1].y, h.x - pts[1].x) : 0;
  if (!s.bot && headReady){
    const sz = r * 2.9;
    g.drawImage(headImg, h.x - sz / 2, h.y - sz / 2, sz, sz);
  } else {
    g.fillStyle = s.color; circle(h.x, h.y, r * 1.08);
    const px = -Math.sin(ang), py = Math.cos(ang);
    for (const side of [-1, 1]){
      const ex = h.x + Math.cos(ang) * r * 0.35 + px * side * r * 0.45;
      const ey = h.y + Math.sin(ang) * r * 0.35 + py * side * r * 0.45;
      g.fillStyle = '#fff'; circle(ex, ey, r * 0.36);
      g.fillStyle = '#111'; circle(ex + Math.cos(ang) * r * 0.14, ey + Math.sin(ang) * r * 0.14, r * 0.18);
    }
  }
  g.font = `bold ${Math.round(13 / cam.z)}px "Segoe UI", Arial, sans-serif`;
  g.textAlign = 'center'; g.textBaseline = 'bottom';
  g.lineWidth = 3 / cam.z; g.strokeStyle = 'rgba(0,0,0,.6)';
  const ny = h.y - r * 1.6 - 4;
  g.strokeText(s.name, h.x, ny);
  g.fillStyle = s.id === myId ? '#ffd60a' : '#fff'; g.fillText(s.name, h.x, ny);
}

function roundBox(x, y, w, h, r){
  g.beginPath();
  if (g.roundRect) g.roundRect(x, y, w, h, r); else g.rect(x, y, w, h);
  g.fill();
}

function drawHud(now){
  const W = cv.width, H = cv.height;
  const me = snakes.get(myId);
  // leaderboard
  const top = [...snakes.values()].filter(s => s.alive).sort((a, b) => b.len - a.len).slice(0, 8);
  g.fillStyle = 'rgba(0,0,0,.4)'; roundBox(W - 168, 10, 158, 30 + top.length * 18, 8);
  g.font = 'bold 14px "Segoe UI", Arial'; g.textBaseline = 'top'; g.textAlign = 'left';
  g.fillStyle = '#ffd60a'; g.fillText('🏆 Leaderboard', W - 158, 16);
  g.font = '13px "Segoe UI", Arial';
  top.forEach((s, i) => {
    g.fillStyle = s.id === myId ? '#ffd60a' : '#fff';
    g.textAlign = 'left'; g.fillText(`${i + 1}. ${s.name}`.slice(0, 17), W - 158, 36 + i * 18);
    g.textAlign = 'right'; g.fillText(s.len, W - 18, 36 + i * 18);
  });
  // minimap
  const mx = W - 60, my = H - 60, mr = 48;
  g.fillStyle = 'rgba(0,0,0,.45)'; circle(mx, my, mr + 3);
  g.strokeStyle = '#ff4d4d'; g.lineWidth = 2; g.beginPath(); g.arc(mx, my, mr, 0, Math.PI * 2); g.stroke();
  for (const s of snakes.values()){
    if (!s.alive) continue;
    const h = headOf(s); if (!h) continue;
    g.fillStyle = s.id === myId ? '#fff' : s.color;
    circle(mx + h.x / ARENA * mr, my + h.y / ARENA * mr, s.id === myId ? 4 : 2.5);
  }
  // your length
  if (me){
    g.fillStyle = 'rgba(0,0,0,.4)'; roundBox(10, H - 42, 190, 32, 8);
    g.fillStyle = '#fff'; g.font = 'bold 15px "Segoe UI", Arial'; g.textAlign = 'left'; g.textBaseline = 'middle';
    g.fillText(`🐍 Length ${me.len}   💀 Kills ${me.kills || 0}`, 20, H - 26);
  }
  // kill feed
  g.font = 'bold 13px "Segoe UI", Arial'; g.textAlign = 'left'; g.textBaseline = 'top';
  feed = feed.filter(f => now - f.t < 5000);
  feed.forEach((f, i) => {
    g.globalAlpha = Math.min(1, (5000 - (now - f.t)) / 800);
    g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,.6)';
    g.strokeText(f.text, 12, 12 + i * 18); g.fillStyle = '#fff'; g.fillText(f.text, 12, 12 + i * 18);
  });
  g.globalAlpha = 1;
  // overlays
  let title = '', sub = '';
  if (ended){ title = ended; sub = 'Press Esc for the menu'; }
  else if (!me){ title = 'Joining…'; sub = ''; }
  else if (!me.alive){ title = deathMsg || 'You got eaten!'; sub = 'Length ' + me.len + ' · Press Space or click to play again'; }
  if (title){
    g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(0, 0, W, H);
    g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.font = '40px "Luckiest Guy", Impact, "Arial Black", sans-serif';
    g.fillText(title, W / 2, H / 2 - 20);
    g.font = '17px "Segoe UI", Arial'; g.fillText(sub, W / 2, H / 2 + 22);
  }
}

function updateBar(){
  const me = snakes.get(myId);
  const humans = [...snakes.values()].filter(s => !s.bot).length;
  $('title').textContent = role === 'solo' ? '🤖 Juan.io (bots)' : '🌐 Room ' + code;
  $('scoreTxt').textContent = '🐍 ' + (me ? me.len : 0);
  $('bestTxt').textContent = role === 'solo' ? '🏆 ' + myBest : '👥 ' + humans + '/' + MAX_PLAYERS;
  if (me && me.len > myBest){ myBest = me.len; store.set(bestKey(), myBest); }
}

// ================= main per-frame =================
function frame(now, dt){
  if (!running) return;
  if (!ended){
    if (keys.left)  input.a -= 3.6 * dt;
    if (keys.right) input.a += 3.6 * dt;
    if (role === 'client') clientFrame(dt); else hostFrame(dt, now);
  }
  const me = snakes.get(myId);
  const h = me && me.alive ? headOf(me) : deathPos;
  if (h){
    const k = 1 - Math.exp(-dt * 8);
    cam.x += (h.x - cam.x) * k; cam.y += (h.y - cam.y) * k;
  }
  const zt = Math.max(0.5, Math.min(0.9, 0.9 - ((me ? me.len : START_LEN) - START_LEN) / 1200));
  cam.z += (zt - cam.z) * Math.min(1, dt * 2);
  render(now);
  hudAcc += dt;
  if (hudAcc > 0.25){ hudAcc = 0; updateBar(); }
}

// ================= starting / joining / leaving =================
function loadPeerJS(){
  return new Promise((res, rej) => {
    if (window.Peer) return res();
    const s = document.createElement('script');
    s.src = PEERJS_URL;
    s.onload = () => res();
    s.onerror = () => rej(new Error('Couldn\'t load the multiplayer library. Are you online?'));
    document.head.appendChild(s);
  });
}

function randomCode(){
  let c = '';
  for (let i = 0; i < 4; i++) c += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  return c;
}

function readName(){
  myName = ($('mpName').value || '').trim().replace(/[<>]/g, '').slice(0, 14) || 'Juan';
  try { localStorage.setItem('juanSnake_name', myName); } catch(e){}
}

function resetWorld(){
  snakes.clear(); foods.clear();
  nextId = 1; nextFood = 1; acc = sendAcc = inAcc = 0;
  pend = {fe: [], fa: [], ev: []};
  feed = []; pops = []; deathPos = null; deathMsg = ''; ended = '';
  myBest = store.get(bestKey());
}

function startLocalWorld(){
  resetWorld();
  const me = makeSnake(myName, false);
  myId = me.id;
  for (let i = 0; i < FOOD_TARGET; i++) randomFood();
  manageBots();
  pend = {fe: [], fa: [], ev: []};
  cam.x = me.path[0].x; cam.y = me.path[0].y;
  input.a = me.a; input.b = false;
}

// hide the menus and hand the canvas to the online game
function begin(){
  running = true;
  ['main', 'info', 'menu', 'over', 'mp'].forEach(id => { const el = $(id); if (el) el.hidden = true; });
  $('wrap').classList.remove('onmain');
  state = 'mp';
  $('shareBtn').hidden = role === 'solo';
  const me = snakes.get(myId);
  if (me && me.path[0]){ cam.x = me.path[0].x; cam.y = me.path[0].y; input.a = myAngle(); }
  lastTime = performance.now();
  updateBar();
}

async function host(){
  readName();
  setStatus('Creating room…');
  try { await loadPeerJS(); } catch(e){ setStatus(e.message + ' You can still play with bots.'); return; }
  let tries = 0;
  const attempt = () => {
    code = randomCode();
    peer = new Peer(PEER_PREFIX + code.toLowerCase(), {debug: 0});
    peer.on('open', () => {
      role = 'host';
      startLocalWorld();
      begin();
      setStatus('');
    });
    peer.on('connection', conn => {
      clients.set(conn, {sid: null});
      conn.on('data', d => onClientData(conn, d));
      conn.on('close', () => dropClient(conn));
      conn.on('error', () => dropClient(conn));
    });
    peer.on('error', err => {
      if (err.type === 'unavailable-id' && tries++ < 5){ peer.destroy(); attempt(); return; }
      if (!running) setStatus('Couldn\'t create a room (' + err.type + '). Check your internet and try again.');
    });
    peer.on('disconnected', () => { if (running && peer && !peer.destroyed) peer.reconnect(); });
  };
  attempt();
}

async function join(raw){
  readName();
  const c = String(raw || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (c.length !== 4){ setStatus('Room codes are 4 letters/numbers.'); return; }
  code = c;
  setStatus('Joining room ' + code + '…');
  try { await loadPeerJS(); } catch(e){ setStatus(e.message); return; }
  role = 'client';
  resetWorld();
  peer = new Peer({debug: 0});
  peer.on('open', () => {
    hostConn = peer.connect(PEER_PREFIX + code.toLowerCase(), {serialization: 'json', reliable: true});
    hostConn.on('open', () => hostConn.send({t: 'hi', name: myName}));
    hostConn.on('data', onHostData);
    hostConn.on('close', () => { if (running) ended = 'The room closed'; else setStatus('Couldn\'t join room ' + code + '.'); });
  });
  peer.on('error', err => {
    clearTimeout(connectTimer);
    const msg = err.type === 'peer-unavailable' ? 'Room ' + code + ' wasn\'t found. Check the code, or the room may have closed.'
                                                 : 'Connection problem (' + err.type + ').';
    if (running) ended = 'Lost connection to the room'; else { setStatus(msg); cleanup(); }
  });
  clearTimeout(connectTimer);
  connectTimer = setTimeout(() => { if (!running){ setStatus('Couldn\'t reach room ' + code + '. Try again.'); cleanup(); } }, 12000);
}

function solo(){
  readName();
  role = 'solo';
  startLocalWorld();
  begin();
}

function cleanup(){
  clearTimeout(connectTimer);
  for (const conn of clients.keys()){ try { conn.close(); } catch(e){} }
  clients.clear();
  if (hostConn){ try { hostConn.close(); } catch(e){} hostConn = null; }
  if (peer){ try { peer.destroy(); } catch(e){} peer = null; }
}

function leave(){
  running = false;
  cleanup();
  resetWorld();
  role = null;
  $('shareBtn').hidden = true;
}

function shareLink(){
  const base = location.href.split('#')[0].split('?')[0];
  return base + '?room=' + code;
}
function copyLink(){
  const link = shareLink();
  const done = () => { feed.push({t: performance.now(), text: '🔗 Link copied! Send it to a friend.'}); };
  if (location.protocol === 'file:')
    feed.push({t: performance.now(), text: 'Tip: links only work once the game is online (e.g. GitHub Pages). Code: ' + code});
  if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(link).then(done, () => prompt('Copy this link:', link));
  else prompt('Copy this link:', link);
}

// ================= controls =================
function canvasPoint(clientX, clientY){
  const r = cv.getBoundingClientRect();
  return {x: (clientX - r.left) * cv.width / r.width, y: (clientY - r.top) * cv.height / r.height};
}
cv.addEventListener('mousemove', e => {
  if (!running) return;
  const p = canvasPoint(e.clientX, e.clientY);
  input.a = Math.atan2(p.y - cv.height / 2, p.x - cv.width / 2);
});
cv.addEventListener('mousedown', e => {
  if (!running) return;
  const me = snakes.get(myId);
  if (me && !me.alive){ respawn(); return; }
  input.b = true;
});
window.addEventListener('mouseup', () => { input.b = false; });

cv.addEventListener('touchstart', e => {
  if (!running) return;
  const me = snakes.get(myId);
  if (me && !me.alive){ respawn(); return; }
  steerTouch(e);
}, {passive: true});
cv.addEventListener('touchmove', e => { if (running) steerTouch(e); }, {passive: true});
cv.addEventListener('touchend', e => { if (running && e.touches.length < 2) input.b = false; }, {passive: true});
function steerTouch(e){
  const t = e.touches[0]; if (!t) return;
  const p = canvasPoint(t.clientX, t.clientY);
  input.a = Math.atan2(p.y - cv.height / 2, p.x - cv.width / 2);
  input.b = e.touches.length >= 2;      // second finger = boost
}

const LEFT = ['ArrowLeft', 'a', 'A'], RIGHT = ['ArrowRight', 'd', 'D'], BOOSTK = ['ArrowUp', 'w', 'W', ' ', 'Shift'];
document.addEventListener('keydown', e => {
  if (!running || e.key === 'Escape') return;
  if (LEFT.includes(e.key) || RIGHT.includes(e.key) || BOOSTK.includes(e.key)) e.preventDefault();
  const me = snakes.get(myId);
  if (e.key === ' ' && me && !me.alive){ respawn(); return; }
  if (LEFT.includes(e.key)){ if (!keys.left && !keys.right) input.a = myAngle(); keys.left = true; }
  if (RIGHT.includes(e.key)){ if (!keys.left && !keys.right) input.a = myAngle(); keys.right = true; }
  if (BOOSTK.includes(e.key)) input.b = true;
});
document.addEventListener('keyup', e => {
  if (LEFT.includes(e.key)) keys.left = false;
  if (RIGHT.includes(e.key)) keys.right = false;
  if (BOOSTK.includes(e.key)) input.b = false;
});

window.MP = {host, join, solo, leave, frame, copyLink, isRunning: () => running};
})();
