// WATERLINE HUD: compass tape, big ALT / SPD / HDG readouts, mission card,
// minimap with lakes and fires, and a lit gauge panel whose star is the
// water-tank meter. Overlays for menu, pause, splashdown grade and crash.

import { LAKES, RUNWAY, WORLD_RADIUS } from './world.js';

const INK = '#eaf7ff';
const DIM = '#9fd8ef';
const PANEL = 'rgba(7,34,46,0.78)';
const EDGE = 'rgba(127,212,255,0.45)';

function panel(ctx, x, y, w, h, r = 12) {
  ctx.fillStyle = PANEL;
  ctx.strokeStyle = EDGE;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill(); ctx.stroke();
}

function bar(ctx, x, y, w, h, frac, colour, warnColour) {
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.beginPath(); ctx.roundRect(x, y, w, h, h / 2); ctx.fill();
  const f = Math.max(0, Math.min(1, frac));
  ctx.fillStyle = f < 0.22 && warnColour ? warnColour : colour;
  if (f > 0.01) {
    ctx.beginPath(); ctx.roundRect(x, y, Math.max(h, w * f), h, h / 2); ctx.fill();
  }
}

export function headingDeg(heading) {
  return ((Math.round(heading * 180 / Math.PI) % 360) + 360) % 360;
}

function drawCompass(ctx, W, plane) {
  const w = 470, x = W / 2 - w / 2, y = 12;
  panel(ctx, x, y, w, 40, 10);
  const deg = headingDeg(plane.heading);
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x, y, w, 40, 10); ctx.clip();
  ctx.textAlign = 'center';
  for (let cardDeg = Math.floor((deg - 60) / 5) * 5; cardDeg <= deg + 60; cardDeg += 5) {
    const d = cardDeg - deg;
    const card = ((cardDeg % 360) + 360) % 360;
    const px = W / 2 + d * 3.6;
    const major = card % 45 === 0;
    ctx.strokeStyle = major ? '#ffd94d' : DIM;
    ctx.lineWidth = major ? 2.4 : 1.2;
    ctx.beginPath(); ctx.moveTo(px, y + 26); ctx.lineTo(px, y + (major ? 14 : 20)); ctx.stroke();
    if (major) {
      const label = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' }[card];
      ctx.fillStyle = card === 0 ? '#ff8c1a' : INK;
      ctx.font = '800 15px Trebuchet MS, sans-serif';
      ctx.fillText(label, px, y + 15);
    }
  }
  ctx.restore();
  ctx.fillStyle = '#ff8c1a';
  ctx.beginPath();
  ctx.moveTo(W / 2 - 8, y + 40); ctx.lineTo(W / 2 + 8, y + 40); ctx.lineTo(W / 2, y + 50);
  ctx.closePath(); ctx.fill();
}

function drawReadouts(ctx, state) {
  const plane = state.plane;
  const altFt = Math.max(0, Math.round(plane.y * 3.281));
  const rows = [
    ['SPD', `${Math.round(plane.speed)}`, 'kt', plane.speed < 62 ? '#ff5a4d' : INK],
    ['ALT', `${altFt.toLocaleString('en-US')}`, 'ft', altFt < 160 ? '#ffd94d' : INK],
    ['HDG', `${String(headingDeg(plane.heading)).padStart(3, '0')}°`, '', INK],
    ['VSI', `${plane.vsi >= 0 ? '+' : ''}${Math.round(plane.vsi * 60)}`, 'fpm',
      plane.vsi < -14 ? '#ff5a4d' : DIM],
  ];
  panel(ctx, 16, 196, 168, 208);
  ctx.textAlign = 'left';
  rows.forEach(([label, value, unit, colour], i) => {
    const y = 196 + 34 + i * 50;
    ctx.fillStyle = DIM;
    ctx.font = '800 15px Trebuchet MS, sans-serif';
    ctx.fillText(label, 32, y);
    ctx.fillStyle = colour;
    ctx.font = '800 31px Trebuchet MS, sans-serif';
    ctx.fillText(value, 76, y + 2);
    const valueWidth = ctx.measureText(value).width;
    ctx.fillStyle = DIM;
    ctx.font = '700 13px Trebuchet MS, sans-serif';
    ctx.fillText(unit, 76 + valueWidth + 5, y + 2);
  });
  // Attitude ball under the readouts, lit like the rest of the panel.
  const bx = 100, by = 478, br = 52;
  ctx.save();
  ctx.beginPath(); ctx.arc(bx, by, br, 0, 7); ctx.clip();
  ctx.translate(bx, by); ctx.rotate(-plane.roll);
  ctx.fillStyle = '#2a7fb8'; ctx.fillRect(-br, -br + plane.pitch * 90, br * 2, br * 2);
  ctx.fillStyle = '#7a5a34'; ctx.fillRect(-br, plane.pitch * 90, br * 2, br);
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-br, plane.pitch * 90); ctx.lineTo(br, plane.pitch * 90); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = EDGE; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(bx, by, br, 0, 7); ctx.stroke();
  ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 3.4;
  ctx.beginPath();
  ctx.moveTo(bx - 30, by); ctx.lineTo(bx - 9, by); ctx.lineTo(bx, by + 7);
  ctx.lineTo(bx + 9, by); ctx.lineTo(bx + 30, by); ctx.stroke();
}

function drawMission(ctx, state) {
  panel(ctx, 16, 14, 356, 96);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffd94d';
  ctx.font = '800 14px Trebuchet MS, sans-serif';
  ctx.fillText(`MISSION ${state.missionNo} · FIRES OUT ${state.firesOut}/12`, 32, 40);
  ctx.fillStyle = INK;
  ctx.font = '800 21px Trebuchet MS, sans-serif';
  ctx.fillText(state.objective.title, 32, 68);
  ctx.fillStyle = DIM;
  ctx.font = '600 14.5px Trebuchet MS, sans-serif';
  ctx.fillText(state.objective.sub, 32, 92);
}

function drawMinimap(ctx, W, state) {
  const size = 196, x = W - size - 16, y = 14;
  panel(ctx, x, y, size, size + 44);
  const cx = x + size / 2, cy = y + size / 2, scale = (size / 2 - 8) / WORLD_RADIUS;
  const px = (wx) => cx + wx * scale;
  const py = (wz) => cy - wz * scale;
  ctx.save();
  ctx.beginPath(); ctx.roundRect(x + 4, y + 4, size - 8, size - 8, 9); ctx.clip();
  ctx.fillStyle = '#1d4a2c'; ctx.fillRect(x, y, size, size);
  ctx.fillStyle = '#1b8cab';
  for (const lake of LAKES) {
    ctx.beginPath();
    ctx.ellipse(px(lake.x), py(lake.z), lake.rx * scale, lake.rz * scale, -lake.rot, 0, 7);
    ctx.fill();
  }
  ctx.fillStyle = '#cfd8dc';
  ctx.fillRect(px(RUNWAY.x) - 2, py(RUNWAY.z + RUNWAY.length / 2), 4, RUNWAY.length * scale);
  for (const ring of state.rings) {
    if (ring.taken) continue;
    ctx.strokeStyle = '#ffb35c'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(px(ring.x), py(ring.z), 4, 0, 7); ctx.stroke();
  }
  for (const fire of state.fires) {
    if (fire.hp <= 0) {
      ctx.fillStyle = 'rgba(190,230,240,0.8)';
      ctx.beginPath(); ctx.arc(px(fire.x), py(fire.z), 2.6, 0, 7); ctx.fill();
    } else {
      const pulse = 3.4 + Math.sin(state.time * 5 + fire.phase) * 1.1;
      ctx.fillStyle = '#ff6a00';
      ctx.beginPath(); ctx.arc(px(fire.x), py(fire.z), pulse, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffd94d';
      ctx.beginPath(); ctx.arc(px(fire.x), py(fire.z), 1.7, 0, 7); ctx.fill();
    }
  }
  // Objective diamond + the bomber herself, nose up the map.
  if (state.objective.tx !== null) {
    ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 2;
    const ox = px(state.objective.tx), oy = py(state.objective.tz);
    ctx.beginPath();
    ctx.moveTo(ox, oy - 8); ctx.lineTo(ox + 8, oy); ctx.lineTo(ox, oy + 8); ctx.lineTo(ox - 8, oy);
    ctx.closePath(); ctx.stroke();
  }
  ctx.save();
  ctx.translate(px(state.plane.x), py(state.plane.z));
  ctx.rotate(state.plane.heading);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#f26522'; ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -10); ctx.lineTo(7, 7); ctx.lineTo(0, 3); ctx.lineTo(-7, 7);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.restore();
  ctx.fillStyle = INK;
  ctx.font = '800 16.5px Trebuchet MS, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(`SCORE ${state.score.toLocaleString('en-US')}`, x + 12, y + size + 30);
  ctx.fillStyle = DIM;
  ctx.font = '700 14px Trebuchet MS, sans-serif';
  ctx.textAlign = 'right';
  const mm = String(Math.floor(state.elapsed / 60)).padStart(2, '0');
  const ss = String(Math.floor(state.elapsed % 60)).padStart(2, '0');
  ctx.fillText(`${mm}:${ss}`, x + size - 14, y + size + 30);
}

function drawGauges(ctx, W, H, state) {
  const y = H - 104;
  panel(ctx, 16, y, W - 32, 88, 14);
  ctx.textAlign = 'left';
  // The tank meter is the game: make it huge, blue and impossible to miss.
  ctx.fillStyle = state.scooping ? '#7fe3ff' : DIM;
  ctx.font = '800 16px Trebuchet MS, sans-serif';
  ctx.fillText(state.scooping ? '💧 SCOOPING — TANK' : 'WATER TANK', 36, y + 30);
  bar(ctx, 36, y + 40, 430, 30, state.tank / 100, '#29b6e8', '#29b6e8');
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 24px Trebuchet MS, sans-serif';
  ctx.fillText(`${Math.round(state.tank)}%`, 392, y + 64);
  ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 1.4;
  for (let i = 1; i < 4; i++) {
    const gx = 36 + i * 430 / 4;
    ctx.beginPath(); ctx.moveTo(gx, y + 42); ctx.lineTo(gx, y + 68); ctx.stroke();
  }
  const gauges = [
    ['FUEL', state.fuel, '#ffd94d'],
    ['HULL', state.hull, '#7ee787'],
    ['THR', state.plane.throttle * 100, '#ffb35c'],
  ];
  gauges.forEach(([label, value, colour], i) => {
    const gx = 510 + i * 196;
    ctx.fillStyle = DIM;
    ctx.font = '800 15px Trebuchet MS, sans-serif';
    ctx.fillText(label, gx, y + 30);
    ctx.fillStyle = INK;
    ctx.font = '800 20px Trebuchet MS, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(`${Math.round(value)}`, gx + 168, y + 30);
    ctx.textAlign = 'left';
    bar(ctx, gx, y + 42, 168, 17, value / 100, colour, '#ff5a4d');
  });
  ctx.fillStyle = DIM;
  ctx.font = '700 14px Trebuchet MS, sans-serif';
  const windDeg = headingDeg(Math.atan2(state.wind.x, state.wind.z));
  ctx.fillText(`WIND ${String(windDeg).padStart(3, '0')}° ${Math.round(state.wind.speed)}kt`, 510, y + 80);
  ctx.fillText(state.muted ? 'M SOUND OFF' : 'SPACE drop · P pause · M mute · C camera', 700, y + 80);
}

function drawTargetMarker(ctx, W, H, state, renderer) {
  if (state.objective.tx === null || state.mode !== 'fly') return;
  const p = renderer.project(state.objective.tx, state.objective.ty, state.objective.tz);
  const dist = Math.hypot(state.objective.tx - state.plane.x, state.objective.tz - state.plane.z);
  ctx.textAlign = 'center';
  if (p && p.x > 30 && p.x < W - 30 && p.y > 60 && p.y < H - 130) {
    const r = 20 + 4 * Math.sin(state.time * 4);
    ctx.strokeStyle = state.objective.kind === 'fire' ? '#ff7d12' : '#7fe3ff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - r); ctx.lineTo(p.x + r, p.y);
    ctx.lineTo(p.x, p.y + r); ctx.lineTo(p.x - r, p.y);
    ctx.closePath(); ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 15px Trebuchet MS, sans-serif';
    ctx.fillText(`${state.objective.tag} ${(dist / 1000).toFixed(1)}km`, p.x, p.y - r - 8);
  } else {
    // Off-screen: an arrow at the edge pointing the way to turn.
    const bearing = Math.atan2(state.objective.tx - state.plane.x,
      state.objective.tz - state.plane.z);
    let rel = bearing - state.plane.heading;
    while (rel > Math.PI) rel -= Math.PI * 2;
    while (rel < -Math.PI) rel += Math.PI * 2;
    const ax = W / 2 + Math.sin(rel) * (W / 2 - 90);
    const ay = 150 + Math.abs(Math.sin(rel)) * 40;
    ctx.save();
    ctx.translate(ax, ay);
    ctx.rotate(rel);
    ctx.fillStyle = state.objective.kind === 'fire' ? '#ff7d12' : '#7fe3ff';
    ctx.beginPath();
    ctx.moveTo(0, -22); ctx.lineTo(14, 12); ctx.lineTo(0, 4); ctx.lineTo(-14, 12);
    ctx.closePath(); ctx.fill();
    ctx.restore();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 15px Trebuchet MS, sans-serif';
    ctx.fillText(`${state.objective.tag} ${(dist / 1000).toFixed(1)}km`, ax, ay + 38);
  }
}

function drawWarnings(ctx, W, state) {
  ctx.textAlign = 'center';
  if (state.warn && state.mode === 'fly') {
    const blink = Math.sin(state.time * 10) > -0.4;
    if (blink) {
      ctx.font = '800 34px Trebuchet MS, sans-serif';
      ctx.fillStyle = state.warnColour || '#ff5a4d';
      ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 5;
      ctx.strokeText(state.warn, W / 2, 128);
      ctx.fillText(state.warn, W / 2, 128);
    }
  }
  if (state.message && state.time < state.messageUntil) {
    ctx.font = '800 25px Trebuchet MS, sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = 'rgba(0,0,0,0.55)'; ctx.lineWidth = 5;
    ctx.strokeText(state.message, W / 2, 168);
    ctx.fillText(state.message, W / 2, 168);
  }
  for (const pop of state.popups) {
    ctx.font = '800 24px Trebuchet MS, sans-serif';
    ctx.fillStyle = pop.colour;
    ctx.strokeStyle = 'rgba(0,0,0,0.5)'; ctx.lineWidth = 4;
    ctx.strokeText(pop.text, pop.x, pop.y);
    ctx.fillText(pop.text, pop.x, pop.y);
  }
}

function overlayCard(ctx, W, H, title, titleColour, lines, footer) {
  ctx.fillStyle = 'rgba(4,24,34,0.36)';
  ctx.fillRect(0, 0, W, H);
  const w = 640, h = 92 + lines.length * 34 + 58;
  const x = W / 2 - w / 2, y = H / 2 - h / 2 - 26;
  panel(ctx, x, y, w, h, 18);
  ctx.textAlign = 'center';
  ctx.fillStyle = titleColour;
  ctx.font = '800 52px Trebuchet MS, sans-serif';
  ctx.fillText(title, W / 2, y + 68);
  ctx.font = '600 20px Trebuchet MS, sans-serif';
  lines.forEach((line, i) => {
    ctx.fillStyle = line.startsWith('★') ? '#ffd94d' : INK;
    ctx.fillText(line, W / 2, y + 112 + i * 34);
  });
  ctx.fillStyle = '#7fe3ff';
  ctx.font = '800 21px Trebuchet MS, sans-serif';
  ctx.fillText(footer, W / 2, y + h - 26);
}

export function drawHud(ctx, W, H, state, renderer) {
  drawCompass(ctx, W, state.plane);
  drawMission(ctx, state);
  drawReadouts(ctx, state);
  drawMinimap(ctx, W, state);
  drawGauges(ctx, W, H, state);
  drawTargetMarker(ctx, W, H, state, renderer);
  drawWarnings(ctx, W, state);

  if (state.mode === 'menu') {
    overlayCard(ctx, W, H, 'WATERLINE', '#7fe3ff', [
      '12 fires · 4 lakes · one scoop run',
      'Skim a lake low and slow to fill the tank,',
      'then drop the water on the flames. Repeat.',
      '↑ ↓ pitch · ← → bank · W/S throttle · SPACE drop',
      'Thread smoke rings for bonus · splash down to finish',
    ], 'Press ENTER to fly');
  } else if (state.mode === 'pause') {
    overlayCard(ctx, W, H, 'PAUSED', '#ffd94d', [
      `Fires out ${state.firesOut}/12 · tank ${Math.round(state.tank)}% · hull ${Math.round(state.hull)}%`,
      '↑ ↓ pitch · ← → bank · W/S throttle · SPACE drop',
    ], 'P to resume · R to restart');
  } else if (state.mode === 'win') {
    overlayCard(ctx, W, H, `GRADE ${state.grade}`, '#7ee787', [
      '★ Every fire is out and the valley can breathe ★',
      `Score ${state.score.toLocaleString('en-US')} · time ${Math.floor(state.elapsed / 60)}:${String(Math.floor(state.elapsed % 60)).padStart(2, '0')}`,
      `Hull ${Math.round(state.hull)}% · fuel ${Math.round(state.fuel)}% · rings ${state.ringsTaken}/8`,
      `Drops ${state.drops} · direct hits ${state.hits} · best combo ×${state.bestCombo}`,
    ], 'Press ENTER to fly again');
  } else if (state.mode === 'crash') {
    overlayCard(ctx, W, H, 'DOWN IN THE PINES', '#ff5a4d', [
      state.crashReason,
      `Fires out ${state.firesOut}/12 · score ${state.score.toLocaleString('en-US')}`,
      'The lake crews will fish you out. The fires wait.',
    ], 'Press ENTER to try again');
  }
}
