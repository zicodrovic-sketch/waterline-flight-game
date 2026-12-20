// WATERLINE — 12 Fires, 4 Lakes, One Scoop Run.
// You fly "Pelican 9", an amphibious water bomber, over a pine valley.
// Skim any of the four lakes low and slow to scoop the tank full, climb to
// a wildfire and drop the water on it, thread smoke rings for bonuses,
// mind fuel, hull, heat and stall — then splash down home for your grade.

import {
  LAKES, RINGS, buildFires, buildTrees, lakeAt, nearestFire, nearestLake,
  onRunway, terrainHeight, mulberry32, WORLD_RADIUS,
} from './world.js';
import { Renderer } from './render.js';
import { drawHud, headingDeg } from './hud.js';
import { SoundBank } from './audio.js';

const canvas = document.getElementById('sky');
const renderer = new Renderer(canvas);
const sound = new SoundBank();
const keys = new Set();
const KT = 0.514; // knots to metres per second

const state = {
  mode: 'menu', time: 0, elapsed: 0, frozen: false, cockpit: false,
  plane: { x: -900, y: 150, z: -1900, heading: 0.2, pitch: 0.03, roll: 0,
           speed: 108, throttle: 0.62, vsi: 0 },
  tank: 0, fuel: 100, hull: 100, score: 0,
  fires: buildFires(), trees: buildTrees(),
  rings: RINGS.map(r => ({ ...r, taken: false })),
  particles: [], popups: [], clouds: [],
  wind: { x: 3, z: 1, speed: 9 },
  scooping: false, dropping: false, dropTimer: 0, dropScored: false,
  firesOut: 0, missionNo: 1, drops: 0, hits: 0, combo: 0, bestCombo: 0,
  ringsTaken: 0, lastOutAt: -99, grade: '—', crashReason: '',
  objective: { title: '', sub: '', tag: '', kind: 'lake', tx: null, tz: null, ty: 0 },
  warn: '', warnColour: '#ff5a4d', message: '', messageUntil: 0, muted: false,
};

{
  const rand = mulberry32(99173);
  for (let i = 0; i < 30; i++) {
    state.clouds.push({
      x: (rand() - 0.5) * 9000, z: (rand() - 0.5) * 9000,
      y: 430 + rand() * 260, r: 130 + rand() * 190,
    });
  }
}

function say(text, seconds = 2.6) {
  state.message = text;
  state.messageUntil = state.time + seconds;
}

function popup(text, colour = '#ffd94d') {
  state.popups.push({ text, colour, x: canvas.width / 2, y: 212, life: 1.6 });
}

function resetFlight() {
  Object.assign(state.plane, {
    x: -900, y: 150, z: -2050, heading: 0.15, pitch: 0.02, roll: 0,
    speed: 106, throttle: 0.62, vsi: 0,
  });
  state.tank = 0; state.fuel = 100; state.hull = 100; state.score = 0;
  state.fires = buildFires();
  state.rings = RINGS.map(r => ({ ...r, taken: false }));
  state.particles = []; state.popups = [];
  state.firesOut = 0; state.drops = 0; state.hits = 0;
  state.combo = 0; state.bestCombo = 0; state.ringsTaken = 0;
  state.elapsed = 0; state.scooping = false; state.dropping = false;
  state.warn = ''; state.grade = '—';
  updateObjective();
}

function updateObjective() {
  const p = state.plane, o = state.objective;
  state.missionNo = Math.min(12, state.firesOut + 1);
  if (state.firesOut >= 12) {
    const { lake } = nearestLake(p.x, p.z);
    o.kind = 'land'; o.tag = 'SPLASH DOWN';
    o.title = 'All fires out — come home';
    o.sub = `Splash down gently on ${lake.name} or the home strip`;
    o.tx = lake.x; o.tz = lake.z; o.ty = 10;
  } else if (state.tank < 35) {
    const { lake } = nearestLake(p.x, p.z);
    o.kind = 'lake'; o.tag = 'SCOOP';
    o.title = `Scoop water — ${lake.name}`;
    o.sub = 'Skim the lake under 90 ft at 65–145 kt to fill the tank';
    o.tx = lake.x; o.tz = lake.z; o.ty = 12;
  } else {
    const near = nearestFire(state.fires, p.x, p.z);
    o.kind = 'fire'; o.tag = 'FIRE';
    o.title = `Drop on the fire — ${state.firesOut}/12 out`;
    o.sub = 'Line up into the smoke, then SPACE to open the doors';
    o.tx = near.fire.x; o.tz = near.fire.z;
    o.ty = terrainHeight(near.fire.x, near.fire.z) + 60;
  }
}

function spawnParticles(kind, count, spread = 8, back = 0) {
  const p = state.plane;
  for (let i = 0; i < count; i++) {
    if (state.particles.length > 950) state.particles.shift();
    state.particles.push({
      kind,
      x: p.x + (Math.random() - 0.5) * spread - Math.sin(p.heading) * back,
      y: p.y - 4 + (Math.random() - 0.5) * 4,
      z: p.z + (Math.random() - 0.5) * spread - Math.cos(p.heading) * back,
      vx: Math.sin(p.heading) * p.speed * KT * 0.82 + (Math.random() - 0.5) * 9,
      vy: kind === 'spray' ? 7 + Math.random() * 9 : -3 - Math.random() * 5,
      vz: Math.cos(p.heading) * p.speed * KT * 0.82 + (Math.random() - 0.5) * 9,
      size: kind === 'water' ? 5 + Math.random() * 6 : 3 + Math.random() * 4,
      life: 1,
    });
  }
}

function tryDrop() {
  if (state.mode !== 'fly' || state.dropping) return;
  if (state.tank < 8) { say('Tank is dry — scoop a lake first!'); sound.alarm(); return; }
  state.dropping = true;
  state.dropTimer = 1.15;
  state.dropScored = false;
  state.drops++;
  sound.dropWhoosh();
}

function gradeFlight() {
  const points = state.hull + state.fuel + state.ringsTaken * 7
    + state.hits * 4 - state.elapsed / 11;
  state.grade = points > 155 ? 'S' : points > 118 ? 'A' : points > 82 ? 'B' : 'C';
  state.score += Math.round(state.hull * 6 + state.fuel * 4);
}

function endFlight(mode, reason = '') {
  state.mode = mode;
  state.crashReason = reason;
  state.scooping = false; state.dropping = false;
  sound.setEngine(0, 0, false); sound.setSpray(0);
  if (mode === 'win') { gradeFlight(); sound.chime(); }
  if (mode === 'crash') sound.thud();
}

function stepPhysics(dt) {
  const p = state.plane;
  state.elapsed += dt;

  // Controls: arrows pitch/bank (arcade: up climbs), W/S throttle.
  const pitchIn = (keys.has('ArrowUp') ? 1 : 0) - (keys.has('ArrowDown') ? 1 : 0);
  const rollIn = (keys.has('ArrowRight') || keys.has('KeyD') ? 1 : 0)
    - (keys.has('ArrowLeft') || keys.has('KeyA') ? 1 : 0);
  if (keys.has('KeyW')) p.throttle = Math.min(1, p.throttle + dt * 0.55);
  if (keys.has('KeyS')) p.throttle = Math.max(0, p.throttle - dt * 0.55);

  const stalled = p.speed < 58;
  p.pitch += pitchIn * dt * 0.62;
  p.pitch += (0.015 - p.pitch) * dt * (pitchIn ? 0.25 : 1.1);
  if (stalled) p.pitch -= dt * 0.85; // nose drops through the stall
  p.pitch = Math.max(-0.48, Math.min(0.46, p.pitch));
  p.roll += rollIn * dt * 2.5;
  p.roll += (0 - p.roll) * dt * (rollIn ? 0.35 : 1.7);
  p.roll = Math.max(-1.05, Math.min(1.05, p.roll));
  p.heading += p.roll * dt * 0.62 * (95 / Math.max(55, p.speed));

  // Energy: throttle drives speed, climbing bleeds it, diving gains it.
  const target = state.fuel > 0 ? 42 + p.throttle * 128 : 38;
  p.speed += (target - p.speed) * dt * 0.34;
  p.speed -= Math.sin(p.pitch) * dt * 26;
  if (state.scooping) p.speed -= dt * 5.5; // scoop drag
  if (state.tank > 60) p.speed -= dt * 1.6; // heavy with water
  p.speed = Math.max(30, Math.min(185, p.speed));

  p.vsi = Math.sin(p.pitch) * p.speed * KT - (stalled ? 9 : 0);
  p.x += (Math.sin(p.heading) * p.speed * KT + state.wind.x * 0.35) * dt;
  p.z += (Math.cos(p.heading) * p.speed * KT + state.wind.z * 0.35) * dt;
  p.y += p.vsi * dt;
  p.y = Math.min(1150, p.y);

  // Wind veers slowly; the smoke columns show where it pushes.
  const windAngle = 0.8 + Math.sin(state.elapsed * 0.021) * 0.9;
  state.wind.speed = 9 + Math.sin(state.elapsed * 0.05) * 5;
  state.wind.x = Math.sin(windAngle) * state.wind.speed * KT;
  state.wind.z = Math.cos(windAngle) * state.wind.speed * KT;

  state.fuel = Math.max(0, state.fuel - dt * (0.07 + p.throttle * 0.17));

  // Scooping: low over water at planing speed fills the tank.
  const overLake = lakeAt(p.x, p.z);
  const wasScooping = state.scooping;
  state.scooping = Boolean(overLake) && p.y < 27 && p.speed > 64 && p.speed < 148
    && state.tank < 100;
  if (state.scooping) {
    state.tank = Math.min(100, state.tank + dt * 27);
    spawnParticles('spray', 7, 14, 16);
    if (state.tank >= 100 && wasScooping) {
      say('Tank full — climb for the smoke!'); sound.chime();
    }
  }

  // Dropping: water leaves the belly and falls onto whatever is below.
  if (state.dropping) {
    state.dropTimer -= dt;
    state.tank = Math.max(0, state.tank - dt * 58);
    spawnParticles('water', 11, 17, 4);
    for (const fire of state.fires) {
      if (fire.hp <= 0) continue;
      const d = Math.hypot(p.x - fire.x, p.z - fire.z);
      const reach = 265;
      if (d < reach) {
        const wasAlive = fire.hp > 0;
        fire.hp -= dt * 128 * (1 - d / (reach * 1.35));
        if (!state.dropScored && d < 185) {
          state.dropScored = true; state.hits++;
          state.score += 350; popup('DIRECT HIT +350', '#7fe3ff');
        }
        if (wasAlive && fire.hp <= 0) {
          fire.hp = 0; fire.steam = 1; state.firesOut++;
          state.combo = state.elapsed - state.lastOutAt < 50 ? state.combo + 1 : 1;
          state.bestCombo = Math.max(state.bestCombo, state.combo);
          state.lastOutAt = state.elapsed;
          const bonus = 1000 + (state.combo - 1) * 250;
          state.score += bonus;
          popup(`FIRE OUT +${bonus}${state.combo > 1 ? ` · COMBO ×${state.combo}` : ''}`);
          say(state.firesOut >= 12 ? 'That was the last one — splash down home!'
            : `${state.firesOut}/12 fires out — back to a lake!`);
          sound.chime();
        }
      }
    }
    if (state.dropTimer <= 0 || state.tank <= 0) state.dropping = false;
  }

  // Smoke rings: optional gates worth score and a splash of fuel.
  for (const ring of state.rings) {
    if (ring.taken) continue;
    const d = Math.hypot(p.x - ring.x, p.y - ring.y, p.z - ring.z);
    if (d < 58) {
      ring.taken = true; state.ringsTaken++;
      state.score += 400; state.fuel = Math.min(100, state.fuel + 4);
      popup('SMOKE RING +400', '#ffb35c'); sound.ringBell();
    }
  }

  // Hazards: fire heat, treetops, the valley rim, an empty tank of fuel.
  state.warn = ''; state.warnColour = '#ff5a4d';
  const gy = overLake ? 0 : terrainHeight(p.x, p.z);
  const near = nearestFire(state.fires, p.x, p.z);
  if (near && near.dist < 280 && p.y < terrainHeight(near.fire.x, near.fire.z) + 190) {
    state.hull -= dt * 3.4;
    state.warn = '⚠ HEAT — CLIMB AWAY';
    if (Math.random() < dt * 14) spawnParticles('spark', 2, 20);
  } else if (stalled) {
    state.warn = '⚠ STALL — NOSE DOWN, ADD POWER';
    if (Math.floor(state.time * 2) !== Math.floor((state.time - dt) * 2)) sound.alarm();
  } else if (!overLake && !onRunway(p.x, p.z) && p.y < gy + 34 && p.speed > 60) {
    state.warn = '⚠ TREETOPS';
    state.warnColour = '#ffd94d';
    if (p.y < gy + 24) {
      state.hull -= dt * 16;
      p.y = gy + 24; p.pitch = Math.max(p.pitch, 0.12);
      if (Math.random() < dt * 20) spawnParticles('spark', 3, 16);
    }
  } else if (state.fuel <= 0) {
    state.warn = '⚠ FUEL EMPTY — GLIDE TO WATER';
  } else if (state.hull < 30) {
    state.warn = '⚠ HULL CRITICAL';
  }
  if (Math.hypot(p.x, p.z) > WORLD_RADIUS) {
    state.warn = '⚠ TURN BACK — VALLEY RIM';
    state.warnColour = '#ffd94d';
    p.heading += dt * 0.5;
  }
  if (state.hull <= 0) {
    endFlight('crash', 'Heat and pine tops chewed through the hull.');
    return;
  }

  // Touchdown: gentle on water or the strip is a splashdown, else wreckage.
  if (p.y <= gy + 3) {
    const gentle = p.speed < 128 && p.vsi > -10 && Math.abs(p.roll) < 0.55;
    if ((overLake || onRunway(p.x, p.z)) && gentle) {
      if (state.firesOut >= 12) { endFlight('win'); return; }
      p.y = gy + 9; p.pitch = 0.16; p.speed = Math.max(p.speed, 82);
      state.fuel = Math.min(100, state.fuel + 18);
      say('Splashdown! Topped up fuel — fires still burning, back up!');
      sound.chime();
    } else if (overLake && p.speed >= 128) {
      endFlight('crash', 'You hit the lake too fast and cartwheeled.');
      return;
    } else {
      endFlight('crash', overLake ? 'A hard arrival broke the hull on the water.'
        : 'You flew into the forest floor.');
      return;
    }
  }

  updateObjective();
  sound.setEngine(p.throttle, p.speed, true);
  sound.setSpray(state.scooping ? 0.3 : state.dropping ? 0.16 : p.speed / 900);
}

function stepParticles(dt) {
  for (const pt of state.particles) {
    pt.life -= dt * (pt.kind === 'water' ? 0.55 : 0.8);
    pt.vy -= (pt.kind === 'water' ? 24 : 13) * dt;
    pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt;
    const gy = lakeAt(pt.x, pt.z) ? 0 : terrainHeight(pt.x, pt.z);
    if (pt.y < gy + 1) { pt.y = gy + 1; pt.vy = 0; pt.life -= dt * 2.4; }
  }
  state.particles = state.particles.filter(pt => pt.life > 0);
  for (const pop of state.popups) { pop.y -= dt * 34; pop.life -= dt; }
  state.popups = state.popups.filter(pop => pop.life > 0);
  for (const fire of state.fires) {
    if (fire.steam > 0) fire.steam = Math.max(0, fire.steam - dt * 0.05);
  }
}

// Attract mode behind the menu: a lazy circuit over Lake Sora.
function stepMenu(dt) {
  const p = state.plane;
  p.heading += dt * 0.11;
  p.roll = 0.34; p.pitch = 0.03; p.speed = 112; p.throttle = 0.62;
  p.x += Math.sin(p.heading) * p.speed * KT * dt;
  p.z += Math.cos(p.heading) * p.speed * KT * dt;
  p.y = 165 + Math.sin(state.time * 0.4) * 14;
  p.vsi = 0;
}

// Screenshot staging (?shot=cover|scoop|drop|win|menu): real game state,
// frozen physics, particles kept alive so the frame shows the mechanic.
function stageShot(name) {
  resetFlight();
  state.frozen = true;
  const p = state.plane;
  const markOut = (n) => {
    for (let i = 0; i < n; i++) {
      const f = state.fires[(i * 5 + 3) % 12];
      f.hp = 0; f.steam = 0.7;
    }
    state.firesOut = n;
  };
  if (name === 'cover') {
    // Fires behind and beside her are already out; the one ahead is next.
    for (const i of [1, 8, 11]) { state.fires[i].hp = 0; state.fires[i].steam = 0.7; }
    state.firesOut = 3;
    Object.assign(p, { x: -880, y: 128, z: -1520, heading: 0.42, pitch: 0.04,
      roll: 0.2, speed: 118, throttle: 0.68, vsi: 420 / 60 });
    state.tank = 72; state.fuel = 84; state.hull = 96; state.score = 3450;
    state.elapsed = 187;
    say('Tank 72% — fire ahead, ring on the way!', 99);
  } else if (name === 'scoop') {
    markOut(2);
    Object.assign(p, { x: -900, y: 17, z: -1380, heading: 0.3, pitch: 0.01,
      roll: -0.08, speed: 94, throttle: 0.74, vsi: 0 });
    state.tank = 33; state.fuel = 88; state.hull = 100; state.score = 2100;
    state.elapsed = 96; state.scooping = true;
    say('SCOOPING — tank filling, hold her steady…', 99);
  } else if (name === 'drop') {
    markOut(5);
    Object.assign(p, { x: -438, y: 96, z: -618, heading: 0.4, pitch: -0.05,
      roll: 0.1, speed: 104, throttle: 0.58, vsi: -180 / 60 });
    state.fires[0].hp = 38;
    state.tank = 41; state.fuel = 71; state.hull = 89; state.score = 5980;
    state.elapsed = 274; state.dropping = true; state.drops = 7; state.hits = 5;
    popup('DIRECT HIT +350', '#7fe3ff');
    say('Doors open — water away!', 99);
  } else if (name === 'win') {
    markOut(12);
    Object.assign(p, { x: -900, y: 42, z: -1250, heading: 0.24, pitch: 0.02,
      roll: 0.06, speed: 88, throttle: 0.4, vsi: -120 / 60 });
    state.tank = 12; state.fuel = 46; state.hull = 87; state.score = 13950;
    state.elapsed = 512; state.ringsTaken = 6; state.drops = 15;
    state.hits = 11; state.bestCombo = 4; state.grade = 'A';
    state.rings.forEach((r, i) => { r.taken = i < 6; });
    updateObjective();
    state.mode = 'win';
    return;
  } else {
    state.frozen = false;
    state.mode = 'menu';
    return;
  }
  state.mode = 'fly';
  updateObjective();
  for (let i = 0; i < 46; i++) stepParticles(1 / 30);
}

const shot = new URLSearchParams(location.search).get('shot');
if (shot) stageShot(shot); else updateObjective();

addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
    e.preventDefault();
  }
  sound.unlock();
  if (e.repeat) return;
  keys.add(e.code);
  if (e.code === 'Enter') {
    if (state.mode === 'menu' || state.mode === 'win' || state.mode === 'crash') {
      resetFlight(); state.frozen = false; state.mode = 'fly';
      say('Skim Lake Sora to scoop your first tank!');
    }
  } else if (e.code === 'Space') tryDrop();
  else if (e.code === 'KeyP') {
    if (state.mode === 'fly') state.mode = 'pause';
    else if (state.mode === 'pause') state.mode = 'fly';
  } else if (e.code === 'KeyM') state.muted = sound.toggleMute();
  else if (e.code === 'KeyC') state.cockpit = !state.cockpit;
  else if (e.code === 'KeyR' && state.mode !== 'menu') {
    resetFlight(); state.frozen = false; state.mode = 'fly';
  }
});
addEventListener('keyup', (e) => keys.delete(e.code));

// Mouse: drag to bank/climb, click to start or drop.
let drag = null;
canvas.addEventListener('pointerdown', (e) => {
  sound.unlock();
  drag = { x: e.clientX, y: e.clientY, moved: false };
});
canvas.addEventListener('pointermove', (e) => {
  if (!drag || state.mode !== 'fly') return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (Math.abs(dx) + Math.abs(dy) > 6) drag.moved = true;
  state.plane.roll = Math.max(-1, Math.min(1, dx / 160));
  state.plane.pitch = Math.max(-0.45, Math.min(0.45, -dy / 220));
});
canvas.addEventListener('pointerup', () => {
  if (drag && !drag.moved) {
    if (state.mode === 'menu' || state.mode === 'win' || state.mode === 'crash') {
      resetFlight(); state.frozen = false; state.mode = 'fly';
    } else tryDrop();
  }
  drag = null;
});

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  state.time += dt;
  if (state.mode === 'fly' && !state.frozen) stepPhysics(dt);
  else if (state.mode === 'menu') stepMenu(dt);
  else if (state.frozen && state.mode === 'fly') {
    // Keep the staged mechanic alive for the camera.
    if (state.scooping) spawnParticles('spray', 6, 14, 16);
    if (state.dropping) spawnParticles('water', 10, 17, 4);
    updateObjective();
  }
  if (state.mode !== 'pause') stepParticles(dt);
  renderer.drawWorld(state);
  drawHud(renderer.ctx, canvas.width, canvas.height, state, renderer);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Small handle for automated playtests and curious pilots.
window.__waterline = {
  state: () => ({
    mode: state.mode,
    x: Math.round(state.plane.x), y: Math.round(state.plane.y),
    z: Math.round(state.plane.z),
    altFt: Math.round(state.plane.y * 3.281),
    speedKts: Math.round(state.plane.speed),
    headingDeg: headingDeg(state.plane.heading),
    roll: +state.plane.roll.toFixed(3),
    pitch: +state.plane.pitch.toFixed(3),
    tank: Math.round(state.tank), fuel: Math.round(state.fuel),
    hull: Math.round(state.hull), score: state.score,
    firesOut: state.firesOut, scooping: state.scooping,
    dropping: state.dropping, objective: state.objective.title,
  }),
  start: () => { resetFlight(); state.frozen = false; state.mode = 'fly'; },
  drop: tryDrop,
  // Playtest hooks: place the bomber and set the tank without flying there.
  place: (x, y, z, heading = 0, speed = 100) => {
    Object.assign(state.plane, { x, y, z, heading, speed, pitch: 0, roll: 0 });
    state.mode = 'fly'; state.frozen = false;
  },
  setTank: (pct) => { state.tank = pct; },
  lakes: LAKES.map(l => l.name),
};
