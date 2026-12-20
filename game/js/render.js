// WATERLINE renderer: a small software 3D projector on canvas 2D.
// Chase camera behind the water bomber, terrain as a coloured height grid
// (lakes, pine forest, meadow, sand, burnt ground), billboard pines, flame
// cones with smoke columns, smoke rings, the home strip, particles, and a
// big hand-drawn amphibian in frame. No images, no libraries.

import { terrainHeight, groundKind, lakeAt, RUNWAY } from './world.js';

const GROUND = {
  water: ['#1a86a6', '#1d8cab', '#18809e', '#2092b2'],
  sand: ['#e6d29c', '#dcc48c'],
  forest: ['#2f6d35', '#33753a', '#2b6531', '#377c3e'],
  meadow: ['#7cab4a', '#84b350', '#76a445'],
  rock: ['#8d8577', '#7d7567'],
  burnt: ['#4a3a2e', '#413227', '#544236'],
  soaked: ['#4d443a', '#5a4f42'],
};

function hash2(x, z) {
  const s = Math.sin(x * 127.1 + z * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export class Renderer {
  constructor(canvas) {
    this.cv = canvas;
    this.ctx = canvas.getContext('2d');
    this.W = canvas.width;
    this.H = canvas.height;
    this.cam = { x: 0, y: 0, z: 0, heading: 0, pitch: 0 };
    this.focal = this.H * 0.92;
  }

  updateCamera(plane, cockpit) {
    const back = cockpit ? 6 : 58;
    const up = cockpit ? 4 : 17;
    this.cam.x = plane.x - Math.sin(plane.heading) * back;
    this.cam.z = plane.z - Math.cos(plane.heading) * back;
    this.cam.y = plane.y + up;
    this.cam.heading = plane.heading;
    this.cam.pitch = -0.16 + plane.pitch * 0.4;
    const cp = this.cam.pitch, h = plane.heading;
    this.fwd = [Math.sin(h) * Math.cos(cp), Math.sin(cp), Math.cos(h) * Math.cos(cp)];
    this.right = [Math.cos(h), 0, -Math.sin(h)];
    const f = this.fwd, r = this.right;
    this.upv = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]];
  }

  project(x, y, z) {
    const dx = x - this.cam.x, dy = y - this.cam.y, dz = z - this.cam.z;
    const cz = dx * this.fwd[0] + dy * this.fwd[1] + dz * this.fwd[2];
    if (cz < 6) return null;
    const cx = dx * this.right[0] + dy * this.right[1] + dz * this.right[2];
    const cy = dx * this.upv[0] + dy * this.upv[1] + dz * this.upv[2];
    const s = this.focal / cz;
    return { x: this.W / 2 + cx * s, y: this.H / 2 - cy * s, z: cz, s };
  }

  drawSky(state) {
    const { ctx, W, H } = this;
    const g = ctx.createLinearGradient(0, 0, 0, H * 0.72);
    g.addColorStop(0, '#2a7fb8');
    g.addColorStop(0.45, '#6fc3dd');
    g.addColorStop(0.78, '#cfe8d8');
    g.addColorStop(1, '#f6dfae');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    // Morning sun, fixed in the east so it slides as you turn.
    const sun = this.project(
      this.cam.x + 6000, this.cam.y + 1500, this.cam.z + 2600);
    if (sun) {
      const glow = ctx.createRadialGradient(sun.x, sun.y, 4, sun.x, sun.y, 190);
      glow.addColorStop(0, 'rgba(255,244,196,0.95)');
      glow.addColorStop(0.25, 'rgba(255,226,150,0.55)');
      glow.addColorStop(1, 'rgba(255,226,150,0)');
      ctx.fillStyle = glow;
      ctx.fillRect(sun.x - 200, sun.y - 200, 400, 400);
      ctx.fillStyle = '#fff6d8';
      ctx.beginPath(); ctx.arc(sun.x, sun.y, 30, 0, 7); ctx.fill();
    }
    // Two parallax ridge lines on the horizon.
    this.ridge(state.plane.heading, H * 0.545, 46, '#5d8a7d', 1.3);
    this.ridge(state.plane.heading, H * 0.575, 30, '#47755f', 2.1);
    // Drifting cumulus billboards.
    for (const cloud of state.clouds) {
      const p = this.project(cloud.x, cloud.y, cloud.z);
      if (!p || p.z > 6500) continue;
      const w = cloud.r * p.s;
      if (w < 8) continue;
      ctx.fillStyle = 'rgba(255,255,255,0.82)';
      for (const [ox, oy, rr] of [[0, 0, 1], [-0.55, 0.16, 0.68], [0.55, 0.14, 0.74], [0.1, -0.3, 0.62]]) {
        ctx.beginPath();
        ctx.ellipse(p.x + ox * w, p.y + oy * w * 0.4, w * rr, w * rr * 0.36, 0, 0, 7);
        ctx.fill();
      }
    }
  }

  ridge(heading, baseY, amp, colour, freq) {
    const { ctx, W } = this;
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.moveTo(0, baseY + amp + 60);
    for (let x = 0; x <= W; x += 32) {
      const a = heading + (x / W - 0.5) * 1.5;
      const y = baseY - Math.abs(Math.sin(a * freq * 3.1)) * amp
        - Math.abs(Math.sin(a * freq * 7.7 + 2)) * amp * 0.45;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, baseY + amp + 60);
    ctx.closePath(); ctx.fill();
  }

  drawTerrain(state) {
    const { ctx } = this;
    const plane = state.plane;
    const cell = 100, range = 2000;
    const x0 = Math.round((plane.x - range) / cell) * cell;
    const z0 = Math.round((plane.z - range) / cell) * cell;
    const quads = [];
    for (let gx = x0; gx < plane.x + range; gx += cell) {
      for (let gz = z0; gz < plane.z + range; gz += cell) {
        const cx = gx + cell / 2, cz = gz + cell / 2;
        const dist = Math.hypot(cx - this.cam.x, cz - this.cam.z);
        if (dist > range + 300) continue;
        const corners = [
          [gx, gz], [gx + cell, gz], [gx + cell, gz + cell], [gx, gz + cell],
        ].map(([x, z]) => this.project(x, terrainHeight(x, z), z));
        if (corners.some(c => !c)) continue;
        quads.push({ corners, cx, cz, dist });
      }
    }
    quads.sort((a, b) => b.dist - a.dist);
    for (const q of quads) {
      const kind = groundKind(q.cx, q.cz, state.fires);
      const palette = GROUND[kind];
      let colour = palette[Math.floor(hash2(q.cx, q.cz) * palette.length)];
      if (kind === 'water') {
        // Sun glitter: a few cells flash as time passes.
        const tw = Math.sin(state.time * 2.2 + hash2(q.cz, q.cx) * 40);
        if (tw > 0.93) colour = '#5fc2dc';
      }
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.moveTo(q.corners[0].x, q.corners[0].y);
      for (let i = 1; i < 4; i++) ctx.lineTo(q.corners[i].x, q.corners[i].y);
      ctx.closePath(); ctx.fill();
      // Aerial perspective: far ground melts into the horizon haze.
      const fog = Math.min(0.72, Math.max(0, (q.dist - 900) / 2400));
      if (fog > 0.02) {
        ctx.fillStyle = `rgba(205,232,216,${fog.toFixed(3)})`;
        ctx.fill();
      }
    }
  }

  drawRunway() {
    const { ctx } = this;
    const hw = RUNWAY.width / 2, hl = RUNWAY.length / 2;
    const quad = [
      [RUNWAY.x - hw, RUNWAY.z - hl], [RUNWAY.x + hw, RUNWAY.z - hl],
      [RUNWAY.x + hw, RUNWAY.z + hl], [RUNWAY.x - hw, RUNWAY.z + hl],
    ].map(([x, z]) => this.project(x, 3, z));
    if (quad.some(p => !p)) return;
    ctx.fillStyle = '#4c4f52';
    ctx.beginPath();
    ctx.moveTo(quad[0].x, quad[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(quad[i].x, quad[i].y);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = Math.max(1, quad[0].s * 1.6);
    for (let i = -4; i <= 4; i++) {
      const a = this.project(RUNWAY.x, 3.5, RUNWAY.z + i * 95 - 26);
      const b = this.project(RUNWAY.x, 3.5, RUNWAY.z + i * 95 + 26);
      if (a && b) { ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke(); }
    }
    // Threshold bars + edge lights so the strip reads from far off.
    ctx.fillStyle = '#ffd94d';
    for (let i = -5; i <= 5; i++) {
      for (const side of [-1, 1]) {
        const p = this.project(RUNWAY.x + side * hw, 4, RUNWAY.z + i * 88);
        if (p) { ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.4, p.s * 2.2), 0, 7); ctx.fill(); }
      }
    }
  }

  drawTrees(state) {
    const { ctx } = this;
    const visible = [];
    for (const tree of state.trees) {
      const d = Math.hypot(tree.x - this.cam.x, tree.z - this.cam.z);
      if (d > 1750) continue;
      const base = this.project(tree.x, terrainHeight(tree.x, tree.z), tree.z);
      if (!base) continue;
      visible.push({ tree, base, d });
    }
    visible.sort((a, b) => b.d - a.d);
    for (const { tree, base } of visible) {
      const h = tree.h * base.s;
      if (h < 4) continue;
      const w = h * 0.34;
      const dark = tree.tone > 0.5 ? '#1e4d26' : '#27632f';
      const lite = tree.tone > 0.5 ? '#2f7038' : '#388544';
      ctx.fillStyle = '#5a4030';
      ctx.fillRect(base.x - w * 0.06, base.y - h * 0.18, w * 0.12, h * 0.18);
      for (let layer = 0; layer < 3; layer++) {
        const ly = base.y - h * (0.12 + layer * 0.27);
        const lw = w * (1 - layer * 0.26);
        ctx.fillStyle = layer === 2 ? lite : dark;
        ctx.beginPath();
        ctx.moveTo(base.x - lw, ly);
        ctx.lineTo(base.x, ly - h * 0.42);
        ctx.lineTo(base.x + lw, ly);
        ctx.closePath(); ctx.fill();
      }
    }
  }

  drawFires(state) {
    const { ctx } = this;
    const sorted = [...state.fires].sort((a, b) =>
      Math.hypot(b.x - this.cam.x, b.z - this.cam.z) -
      Math.hypot(a.x - this.cam.x, a.z - this.cam.z));
    for (const fire of sorted) {
      const gy = terrainHeight(fire.x, fire.z);
      const base = this.project(fire.x, gy, fire.z);
      if (!base || base.z > 5200) continue;
      const strength = fire.hp / 100;
      if (fire.hp > 0) {
        // Smoke column leaning with the wind — the landmark you steer by.
        for (let i = 0; i < 17; i++) {
          const rise = (i / 17 + (state.time * 0.04 + fire.phase) % (1 / 17));
          const p = this.project(
            fire.x + state.wind.x * rise * 260,
            gy + 60 + rise * 560,
            fire.z + state.wind.z * rise * 260);
          if (!p) continue;
          const r = Math.min(86, (24 + rise * 105) * p.s * (0.5 + strength * 0.6));
          ctx.fillStyle = `rgba(58,54,56,${(0.26 - rise * 0.15).toFixed(3)})`;
          ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.fill();
        }
        // Flame cones, three flickering layers over a glowing scar.
        const glowR = 150 * base.s * (0.6 + strength * 0.5);
        const glow = ctx.createRadialGradient(base.x, base.y, 2, base.x, base.y, glowR);
        glow.addColorStop(0, 'rgba(255,140,30,0.55)');
        glow.addColorStop(1, 'rgba(255,90,0,0)');
        ctx.fillStyle = glow;
        ctx.fillRect(base.x - glowR, base.y - glowR, glowR * 2, glowR * 2);
        // Five leaning flame tongues over the scar, tallest in the middle.
        for (let tongue = -2; tongue <= 2; tongue++) {
          const lean = tongue * 34 * base.s + state.wind.x * 6 * base.s;
          const flick = 0.82 + 0.34 * Math.sin(state.time * 10 + fire.phase * 7 + tongue * 1.9);
          const fh = (122 - Math.abs(tongue) * 25) * base.s * strength * flick;
          const fw = 40 * base.s * (0.5 + strength * 0.6);
          const bx = base.x + tongue * 42 * base.s;
          for (let layer = 0; layer < 3; layer++) {
            const lh = fh * (1 - layer * 0.3), lw = fw * (1 - layer * 0.32);
            ctx.fillStyle = ['#e64d00', '#ff7d12', '#ffc21f'][layer];
            ctx.beginPath();
            ctx.moveTo(bx - lw, base.y);
            ctx.quadraticCurveTo(bx - lw * 0.3 + lean * 0.4, base.y - lh * 0.62, bx + lean, base.y - lh);
            ctx.quadraticCurveTo(bx + lw * 0.3 + lean * 0.4, base.y - lh * 0.62, bx + lw, base.y);
            ctx.closePath(); ctx.fill();
          }
        }
      } else if (fire.steam > 0) {
        // Freshly doused: a white steam plume where the fire was.
        for (let i = 0; i < 7; i++) {
          const rise = i / 7;
          const p = this.project(fire.x + state.wind.x * rise * 120,
            gy + 40 + rise * 300, fire.z + state.wind.z * rise * 120);
          if (!p) continue;
          ctx.fillStyle = `rgba(240,248,250,${(0.4 * fire.steam - rise * 0.22).toFixed(3)})`;
          ctx.beginPath(); ctx.arc(p.x, p.y, (30 + rise * 80) * p.s, 0, 7); ctx.fill();
        }
      }
    }
  }

  drawRings(state) {
    const { ctx } = this;
    for (const ring of state.rings) {
      if (ring.taken) continue;
      const p = this.project(ring.x, ring.y, ring.z);
      if (!p || p.z > 4200) continue;
      const r = 46 * p.s;
      const pulse = 1 + 0.05 * Math.sin(state.time * 3 + ring.x);
      ctx.save();
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = Math.max(2, r * 0.16);
      ctx.beginPath(); ctx.arc(p.x, p.y, r * pulse, 0, 7); ctx.stroke();
      ctx.strokeStyle = '#ff8c1a';
      ctx.setLineDash([r * 0.5, r * 0.32]);
      ctx.lineDashOffset = -state.time * 30;
      ctx.lineWidth = Math.max(2, r * 0.09);
      ctx.beginPath(); ctx.arc(p.x, p.y, r * pulse, 0, 7); ctx.stroke();
      ctx.restore();
      if (r > 14) {
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.font = `700 ${Math.max(11, r * 0.34)}px Trebuchet MS, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillText('SMOKE RING', p.x, p.y - r - 8);
      }
    }
  }

  drawParticles(state) {
    const { ctx } = this;
    const sorted = [...state.particles].sort((a, b) =>
      Math.hypot(b.x - this.cam.x, b.z - this.cam.z) -
      Math.hypot(a.x - this.cam.x, a.z - this.cam.z));
    for (const pt of sorted) {
      const p = this.project(pt.x, pt.y, pt.z);
      if (!p) continue;
      const r = Math.min(14, Math.max(1.2, pt.size * p.s));
      const a = Math.max(0, Math.min(1, pt.life));
      ctx.fillStyle = pt.kind === 'water' ? `rgba(150,220,250,${0.75 * a})`
        : pt.kind === 'spray' ? `rgba(245,252,255,${0.62 * a})`
        : pt.kind === 'steam' ? `rgba(240,248,250,${0.5 * a})`
        : `rgba(255,170,60,${0.9 * a})`;
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, 7); ctx.fill();
    }
  }

  drawPlaneShadow(state) {
    const plane = state.plane;
    const gy = lakeAt(plane.x, plane.z) ? 0 : terrainHeight(plane.x, plane.z);
    const p = this.project(plane.x, gy + 1, plane.z);
    if (!p) return;
    const alt = Math.max(0, plane.y - gy);
    const r = Math.max(6, 26 * p.s * Math.max(0.25, 1 - alt / 700));
    this.ctx.fillStyle = `rgba(10,30,20,${Math.max(0.05, 0.34 - alt / 1600)})`;
    this.ctx.beginPath();
    this.ctx.ellipse(p.x, p.y, r * 1.7, r * 0.5, 0, 0, 7);
    this.ctx.fill();
  }

  // The amphibian herself, drawn big in chase view: boat hull, high wing,
  // twin spinning props, orange-and-white fire-service paint.
  drawPlane(state) {
    const { ctx, W, H } = this;
    const plane = state.plane;
    if (state.cockpit) return;
    const cx = W / 2 - plane.roll * 46;
    const cy = H * 0.665 - plane.pitch * 130 + Math.sin(state.time * 2.1) * 3;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(plane.roll * 0.82);

    // Scoop spray streaming off the hull steps.
    if (state.scooping) {
      ctx.strokeStyle = 'rgba(245,252,255,0.8)';
      for (let i = 0; i < 9; i++) {
        const spread = (i - 4) * 26 + Math.sin(state.time * 31 + i * 2.4) * 9;
        ctx.lineWidth = 3.5 - Math.abs(i - 4) * 0.3;
        ctx.beginPath();
        ctx.moveTo(spread * 0.4, 44);
        ctx.quadraticCurveTo(spread, 96, spread * 1.9, 168);
        ctx.stroke();
      }
    }
    // Tailplane + fin (nearest the camera, drawn low and wide).
    ctx.fillStyle = '#f4f7f8';
    ctx.beginPath();
    ctx.moveTo(-118, 96); ctx.lineTo(-26, 74); ctx.lineTo(26, 74); ctx.lineTo(118, 96);
    ctx.lineTo(104, 112); ctx.lineTo(-104, 112); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f26522';
    ctx.fillRect(-118, 92, 26, 18); ctx.fillRect(92, 92, 26, 18);
    ctx.beginPath();
    ctx.moveTo(-13, 96); ctx.lineTo(0, 18); ctx.lineTo(15, 96); ctx.closePath();
    ctx.fillStyle = '#f26522'; ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 17px Trebuchet MS, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('9', 1, 78);

    // Main wing with orange tips and a dark walkway stripe.
    const wing = ctx.createLinearGradient(0, -46, 0, 6);
    wing.addColorStop(0, '#ffffff'); wing.addColorStop(1, '#cfdde3');
    ctx.fillStyle = wing;
    ctx.beginPath();
    ctx.moveTo(-252, -6); ctx.lineTo(-238, -40); ctx.lineTo(-44, -52);
    ctx.lineTo(44, -52); ctx.lineTo(238, -40); ctx.lineTo(252, -6);
    ctx.lineTo(196, 4); ctx.lineTo(-196, 4); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#f26522';
    ctx.beginPath();
    ctx.moveTo(-252, -6); ctx.lineTo(-238, -40); ctx.lineTo(-196, -43); ctx.lineTo(-196, 4);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(252, -6); ctx.lineTo(238, -40); ctx.lineTo(196, -43); ctx.lineTo(196, 4);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#20404f';
    ctx.font = '800 15px Trebuchet MS, sans-serif';
    ctx.fillText('WATER', -158, -20);
    ctx.fillText('LINE', 158, -20);
    // Wing floats on struts.
    for (const side of [-1, 1]) {
      ctx.strokeStyle = '#7d929c'; ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(side * 188, -2); ctx.lineTo(side * 196, 34); ctx.stroke();
      ctx.fillStyle = '#f26522';
      ctx.beginPath(); ctx.ellipse(side * 198, 42, 13, 24, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.ellipse(side * 198, 34, 13, 13, 0, Math.PI, 0); ctx.fill();
    }

    // Engine nacelles + blurred prop discs.
    for (const side of [-1, 1]) {
      const ex = side * 104;
      ctx.fillStyle = '#e8eff2';
      ctx.beginPath(); ctx.ellipse(ex, -38, 27, 34, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#f26522';
      ctx.beginPath(); ctx.ellipse(ex, -58, 27, 15, 0, Math.PI, 0); ctx.fill();
      ctx.fillStyle = 'rgba(30,45,55,0.26)';
      ctx.beginPath(); ctx.ellipse(ex, -66, 60, 20, 0, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(30,45,55,0.55)'; ctx.lineWidth = 4;
      for (let b = 0; b < 3; b++) {
        const a = state.time * 42 + b * 2.09 + (side > 0 ? 1 : 0);
        ctx.beginPath();
        ctx.moveTo(ex, -66);
        ctx.lineTo(ex + Math.cos(a) * 56, -66 + Math.sin(a) * 12);
        ctx.stroke();
      }
      ctx.fillStyle = '#20404f';
      ctx.beginPath(); ctx.arc(ex, -66, 7, 0, 7); ctx.fill();
    }

    // Boat hull: white topsides, orange belly, planing step.
    const hull = ctx.createLinearGradient(0, -96, 0, 96);
    hull.addColorStop(0, '#ffffff');
    hull.addColorStop(0.55, '#eef4f6');
    hull.addColorStop(0.78, '#f26522');
    hull.addColorStop(1, '#d14e14');
    ctx.fillStyle = hull;
    ctx.beginPath();
    ctx.moveTo(0, -108);
    ctx.bezierCurveTo(34, -96, 44, -52, 42, -6);
    ctx.bezierCurveTo(40, 42, 26, 82, 0, 98);
    ctx.bezierCurveTo(-26, 82, -40, 42, -42, -6);
    ctx.bezierCurveTo(-44, -52, -34, -96, 0, -108);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(32,64,79,0.35)'; ctx.lineWidth = 2; ctx.stroke();
    // Cockpit glass + side windows.
    ctx.fillStyle = '#17394a';
    ctx.beginPath(); ctx.ellipse(0, -82, 25, 17, 0, 0, 7); ctx.fill();
    ctx.fillStyle = 'rgba(160,225,250,0.85)';
    ctx.beginPath(); ctx.ellipse(-8, -88, 11, 6, -0.5, 0, 7); ctx.fill();
    ctx.fillStyle = '#2b5a72';
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        ctx.beginPath();
        ctx.ellipse(side * 34, -44 + i * 24, 6, 9, side * 0.25, 0, 7);
        ctx.fill();
      }
    }
    // Tank doors under the belly, lit while dropping.
    ctx.fillStyle = state.dropping ? '#9fe2ff' : '#a33d0e';
    ctx.fillRect(-24, 52, 20, 30); ctx.fillRect(4, 52, 20, 30);
    // Fin rising behind the hull, number readable from the chase camera.
    ctx.fillStyle = '#f26522';
    ctx.beginPath();
    ctx.moveTo(-14, 118); ctx.lineTo(0, 62); ctx.lineTo(16, 118); ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 18px Trebuchet MS, sans-serif';
    ctx.fillText('9', 1, 106);
    // Water leaving the belly doors.
    if (state.dropping) {
      const plume = ctx.createLinearGradient(0, 66, 0, 230);
      plume.addColorStop(0, 'rgba(120,205,248,0.95)');
      plume.addColorStop(1, 'rgba(80,180,235,0.5)');
      ctx.fillStyle = plume;
      ctx.beginPath();
      ctx.moveTo(-36, 66); ctx.lineTo(36, 66);
      ctx.lineTo(124, 226); ctx.lineTo(-124, 226);
      ctx.closePath(); ctx.fill();
    }

    ctx.restore();
  }

  drawWorld(state) {
    this.updateCamera(state.plane, state.cockpit);
    this.drawSky(state);
    this.drawTerrain(state);
    this.drawRunway();
    this.drawTrees(state);
    this.drawFires(state);
    this.drawRings(state);
    this.drawPlaneShadow(state);
    this.drawParticles(state);
    this.drawPlane(state);
  }
}
