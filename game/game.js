// EMBER SKY COURIER — software 3D renderer + game loop.
// Vanilla JS, no libraries, no network. Projects 3D points onto a 2D
// canvas, painter's algorithm, flat shading. Chase camera behind Mara's
// courier plane over a volcanic archipelago at sunset.
'use strict';

(function () {
  const C = window.EmberCore;
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const W = canvas.width, H = canvas.height;

  const params = new URLSearchParams(location.search);
  const shot = params.get('shot') || '';

  let state = C.createState();
  let particles = [];
  let emberSeed = 0; // v3: Gale ember scatter counter (see frame loop)
  let clouds = [];
  for (let i = 0; i < 26; i++) {
    clouds.push({
      x: (Math.sin(i * 12.9898) * 43758.5453 % 1) * 2200 - 1100,
      y: 240 + (i % 5) * 22,
      z: (Math.sin(i * 78.233) * 12543.1234 % 1) * 2200 - 1100,
      s: 60 + (i % 4) * 28,
    });
  }

  // ---- shot presets (deterministic states for screenshots) ----
  // v3: each shot shows a v3 element — Beacon beam on the title, the
  // Ember Gale blowing mid-flight, the Delivery Streak on the drop shot,
  // Gale ember particles at sunset.
  function applyShot() {
    if (shot === 'title') {
      state.phase = 'title';
      // v3: offset the camera (plane x=350) so the Beacon Spire on Ember
      // Isle projects left-of-centre, clear of the title text, with its
      // beam sweeping horizontally across the lower frame.
      state.plane.x = 350; state.plane.y = 215; state.plane.z = 520;
      state.plane.heading = Math.PI; state.plane.speed = 40;
      state.beacon.angle = 1.57; // beam due +x, square to the camera
      state.gale.active = false; state.gale.nextIn = 12;
      // v4: Ember Whale mid-breach across the sky behind the title —
      // the showpiece: golden body, ember trail, wake-ring visible.
      state.whale.active = true; state.whale.timer = 6; state.whale.arc = 0.45;
      // v5: the Golden Hour Finale corridor glints on the title — 5
      // golden gates in a line toward the sunset, volcano erupting.
      state.finale.active = true; state.finale.eruption = 1;
      state.finale.goldenPassed = 0; state.finale.nextGolden = 0;
    } else if (shot === 'mid') {
      state.phase = 'playing';
      state.plane.x = 280; state.plane.y = 250; state.plane.z = -300;
      state.plane.heading = 1.70; state.plane.speed = 78; // aimed at the green refuel gate over Cinder Peak
      state.plane.throttle = 0.9;
      state.gatesPassed = 2; state.nextGate = 2; state.combo = 2;
      state.bestCombo = 2; state.score = 300; state.fuel = 78;
      state.timeLeft = 212; state.time = 88;
      // v2: Sunset Flare LIVE in the action shot — golden sweep + x2 banner.
      state.flare.active = true; state.flare.timer = 12; state.flare.sweep = 280;
      // v3: Ember Gale ALSO blowing — amber wash + warning banner.
      state.gale.active = true; state.gale.timer = 6;
      state.beacon.angle = 2.0;
      // v4: Ember Whale ALSO breaching + 2 shards already collected.
      state.whale.active = true; state.whale.timer = 7; state.whale.arc = 0.55;
      state.shards[0] = true; state.shards[1] = true;
      // v5: Golden Hour Finale LIVE mid-flight — eruption + ember rain,
      // 1 golden gate already flown, banner up, sun dipping.
      state.finale.active = true; state.finale.eruption = 1;
      state.finale.goldenPassed = 1; state.finale.nextGolden = 1;
      state.counters.flareGates = 2; state.counters.beaconBonuses = 1;
      state.message = '🌅 THE FINAL DELIVERY — FLY THE GOLDEN GATES!  🌋 VOLCANO ERUPTING  🐋 EMBER WHALE — FLY THE WAKE!  Gate 2/9 cleared! +400  COMBO x2  FLARE x2';
      state.messageTimer = 9;
    } else if (shot === 'drop') {
      state.phase = 'playing';
      state.plane.x = 430; state.plane.y = 150; state.plane.z = 560;
      state.plane.heading = Math.PI * 1.05; state.plane.speed = 62;
      state.plane.throttle = 0.7;
      state.gatesPassed = 4; state.nextGate = 4; state.combo = 4;
      state.bestCombo = 4; state.score = 1250; state.fuel = 61;
      state.dropsDone = 1; state.contractsDone = 1; state.contractIndex = 1;
      state.timeLeft = 148; state.time = 152;
      // v2: 1 delivery = Sky Runner rank, visible in the HUD.
      state.flare.active = false; state.flare.nextIn = 9;
      // v3: streak x2 after back-to-back deliveries — big in the HUD.
      state.streak = 2;
      state.beacon.angle = 0.7;
      // v4: 4 shards collected on the way to the drop — HUD shows 4/10.
      state.shards[0] = true; state.shards[1] = true;
      state.shards[2] = true; state.shards[3] = true;
      state.message = 'Cargo delivered: Parcel — Ember Isle  +250  STREAK x2  ◆ SHARD 4/10  ★ SKY RUNNER!';
      state.messageTimer = 9;
    } else if (shot === 'end') {
      state.phase = 'sunset';
      state.plane.x = -120; state.plane.y = 170; state.plane.z = 300;
      state.plane.heading = Math.PI * 0.8; state.plane.speed = 30;
      state.gatesPassed = 7; state.nextGate = 7; state.combo = 0;
      state.bestCombo = 4; state.score = 2140; state.dropsDone = 2;
      state.contractsDone = 2; state.contractIndex = 2;
      state.fuel = 22; state.timeLeft = 0; state.time = 300;
      // v2: 2 deliveries = Ember Ace, the top Harbor Rank.
      state.events.push('The sun set over the archipelago. Score kept: 2140. Rank: Ember Ace.');
      // v3: Gale blowing at sunset + streak x2 kept on the end screen.
      state.gale.active = true; state.gale.timer = 5;
      state.streak = 2;
      state.beacon.angle = 0.6;
      // v4: whale breaching at sunset + ALL 10 shards — EMBER MASTER
      // badge on the end screen (score breakdown names it).
      state.whale.active = true; state.whale.timer = 5; state.whale.arc = 0.6;
      for (let i = 0; i < 10; i++) state.shards[i] = true;
      state.events.push('★ EMBER MASTER — all 10 Ember Shards collected!');
      // v5: SUNSET LEGEND — all 5 drops, all 5 Golden Gates, finale
      // complete. The Courier's Log tallies the whole run on the end
      // screen (see updateHUD: it fills #courier-log from C.courierLog).
      state.dropsDone = 5; state.contractsDone = 5; state.contractIndex = 5;
      state.score = 4865; state.bestStreak = 3;
      state.finale.active = false; state.finale.done = true;
      state.finale.goldenPassed = 5; state.finale.nextGolden = 5;
      state.finale.eruption = 42;
      state.counters = { flareGates: 3, beaconBonuses: 2, galesSurvived: 2, whaleBlessings: 1 };
      state.events.push('🌅 SUNSET LEGEND! All 5 Golden Gates flown!');
      state.events.push('Courier\'s Log — Gates 7/9 · Drops 5/5 · Golden Gates 5/5 · Shards 10/10 · Rank Sunset Legend.');
      state.message = 'The sun set over the archipelago. Score kept: 4865. 🌅 SUNSET LEGEND!';
    }
  }
  applyShot();

  // ---- input ----
  const input = { left: false, right: false, up: false, down: false,
    throttleUp: false, throttleDown: false, drop: false };
  const KEYMAP = {
    ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right',
    ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down',
    ShiftLeft: 'throttleUp', ShiftRight: 'throttleUp',
    ControlLeft: 'throttleDown', KeyC: 'throttleDown',
  };
  addEventListener('keydown', (e) => {
    if (e.code === 'Space') { input.drop = true; e.preventDefault(); startIfNeeded(); return; }
    if (e.code === 'Enter') { startIfNeeded(); return; }
    const k = KEYMAP[e.code];
    if (k) { input[k] = true; e.preventDefault(); startIfNeeded(); }
  });
  addEventListener('keyup', (e) => {
    const k = KEYMAP[e.code];
    if (k) input[k] = false;
  });
  function bindTouch(id, key) {
    const el = document.getElementById(id);
    if (!el) return;
    const on = (e) => { e.preventDefault(); input[key] = true; startIfNeeded(); };
    const off = (e) => { e.preventDefault(); input[key] = false; };
    el.addEventListener('pointerdown', on);
    el.addEventListener('pointerup', off);
    el.addEventListener('pointerleave', off);
  }
  bindTouch('t-left', 'left'); bindTouch('t-right', 'right');
  bindTouch('t-up', 'up'); bindTouch('t-down', 'down');
  bindTouch('t-thr-up', 'throttleUp'); bindTouch('t-thr-dn', 'throttleDown');
  const dropBtn = document.getElementById('t-drop');
  if (dropBtn) dropBtn.addEventListener('pointerdown', (e) => {
    e.preventDefault(); input.drop = true; startIfNeeded();
  });
  const startBtn = document.getElementById('start-btn');
  if (startBtn) startBtn.addEventListener('click', startIfNeeded);

  function startIfNeeded() {
    if (state.phase === 'title' || state.phase === 'crashed' ||
        state.phase === 'outoffuel' || state.phase === 'sunset' ||
        state.phase === 'complete') {
      if (state.phase === 'title') { state.phase = 'playing'; }
      else { state = C.resetRun(state); }
      document.getElementById('overlay').classList.add('hidden');
    }
  }

  // ---- camera & projection ----
  const FOCAL = (H / 2) / Math.tan(0.5 * 1.05); // ~60 deg vertical fov
  let cam = { x: 0, y: 0, z: 0, fx: 0, fy: 0, fz: 0, rx: 0, ry: 0, rz: 0, ux: 0, uy: 0, uz: 1 };

  // v2: smoother camera — critically-damped-style follow with a
  // speed-aware look-ahead, so fast flight feels fast but never jerky.
  let camVel = { x: 0, y: 0, z: 0 };
  function updateCamera() {
    const p = state.plane;
    const back = 33, up = 11;
    const bx = -Math.sin(p.heading), bz = -Math.cos(p.heading);
    const tx = p.x + bx * back, tz = p.z + bz * back, ty = p.y + up;
    // Exponential smoothing (k ~ 0.07/frame at 60fps) + velocity damping.
    const k = 0.07;
    camVel.x = camVel.x * 0.82 + (tx - cam.x) * k;
    camVel.y = camVel.y * 0.82 + (ty - cam.y) * k;
    camVel.z = camVel.z * 0.82 + (tz - cam.z) * k;
    cam.x += camVel.x; cam.y += camVel.y; cam.z += camVel.z;
    // Look further ahead as speed rises (60m at cruise, ~110m flat out).
    const ahead = 60 + Math.max(0, p.speed - 40) * 1.1;
    const lx = p.x + Math.sin(p.heading) * ahead, ly = p.y + Math.sin(p.pitch) * 30, lz = p.z + Math.cos(p.heading) * ahead;
    let fx = lx - cam.x, fy = ly - cam.y, fz = lz - cam.z;
    const fl = Math.hypot(fx, fy, fz); fx /= fl; fy /= fl; fz /= fl;
    // Right = forward x world-up(0,1,0); up = right x forward.
    // (forward x up = (-fz, 0, fx); the mirrored sign flips the image.)
    let rx = -fz, ry = 0, rz = fx; const rl = Math.hypot(rx, ry, rz) || 1; rx /= rl; ry /= rl; rz /= rl;
    const ux = ry * fz - rz * fy, uy = rz * fx - rx * fz, uz = rx * fy - ry * fx;
    cam.fx = fx; cam.fy = fy; cam.fz = fz;
    cam.rx = rx; cam.ry = ry; cam.rz = rz;
    cam.ux = ux; cam.uy = uy; cam.uz = uz;
    // Roll the camera a little with the plane for feel.
    const roll = p.roll * 0.35, cr = Math.cos(roll), sr = Math.sin(roll);
    const nrx = cam.rx * cr + cam.ux * sr, nry = cam.ry * cr + cam.uy * sr, nrz = cam.rz * cr + cam.uz * sr;
    const nux = cam.ux * cr - cam.rx * sr, nuy = cam.uy * cr - cam.ry * sr, nuz = cam.uz * cr - cam.rz * sr;
    cam.rx = nrx; cam.ry = nry; cam.rz = nrz; cam.ux = nux; cam.uy = nuy; cam.uz = nuz;
  }

  function project(x, y, z) {
    const dx = x - cam.x, dy = y - cam.y, dz = z - cam.z;
    const cx = dx * cam.rx + dy * cam.ry + dz * cam.rz;
    const cy = dx * cam.ux + dy * cam.uy + dz * cam.uz;
    const cz = dx * cam.fx + dy * cam.fy + dz * cam.fz;
    if (cz < 1.5) return null;
    return { x: W / 2 + (cx * FOCAL) / cz, y: H / 2 - (cy * FOCAL) / cz, d: cz };
  }

  // ---- terrain colour by height / slope ----
  function terrainColor(h, slope) {
    if (h < 4) return '#c98f4e';            // beach sand
    if (h < 45) return slope > 0.35 ? '#5d7a3a' : '#6f8f43'; // grass
    if (h < 110) return '#4e6b34';           // high grass / scrub
    if (h < 170) return '#6b5a4a';           // rock
    return '#3d332c';                        // volcanic rock
  }

  // ---- scene assembly (painter's algorithm) ----
  let tris = []; // {pts:[[x,y,z]x3], color, depth, glow?}
  function pushTri(a, b, c, color) {
    const pa = project(a[0], a[1], a[2]), pb = project(b[0], b[1], b[2]), pc = project(c[0], c[1], c[2]);
    if (!pa || !pb || !pc) return;
    tris.push({ x1: pa.x, y1: pa.y, x2: pb.x, y2: pb.y, x3: pc.x, y3: pc.y,
      d: (pa.d + pb.d + pc.d) / 3, color });
  }

  function buildTerrain() {
    const step = 120, half = 1200;
    for (let gz = -half; gz < half; gz += step) {
      for (let gx = -half; gx < half; gx += step) {
        const h00 = C.terrainHeight(gx, gz), h10 = C.terrainHeight(gx + step, gz);
        const h01 = C.terrainHeight(gx, gz + step), h11 = C.terrainHeight(gx + step, gz + step);
        const mid = (h00 + h10 + h01 + h11) / 4;
        const slope = Math.abs(h10 - h00) / step + Math.abs(h01 - h00) / step;
        let col = terrainColor(mid, slope);
        // Lava glow on Cinder Peak's cone.
        const dc = Math.hypot(gx + step / 2 - 620, gz + step / 2 + 380);
        if (dc < 150 && mid > 120) col = '#7a2e12';
        pushTri([gx, h00, gz], [gx + step, h10, gz], [gx, h01, gz + step], col);
        pushTri([gx + step, h10, gz], [gx + step, h11, gz + step], [gx, h01, gz + step], col);
      }
    }
  }

  function buildSea() {
    // Sea as a grid of quads at y=0 under the terrain skirt. Dusky violet
    // so the water reads as water against the orange sunset sky. (Grid, not
    // one huge quad: quads behind the camera are culled one by one, so a
    // single quad spanning behind the camera would vanish entirely.)
    const prog = C.sunsetProgress(state);
    const col = prog > 0.8 ? '#4a2a4e' : '#6e3a5f';
    const step = 350, half = 1400;
    for (let gz = -half; gz < half; gz += step) {
      for (let gx = -half; gx < half; gx += step) {
        pushTri([gx, -1, gz], [gx + step, -1, gz], [gx, -1, gz + step], col);
        pushTri([gx + step, -1, gz], [gx + step, -1, gz + step], [gx, -1, gz + step], col);
      }
    }
  }

  function buildGates() {
    for (let i = 0; i < C.GATES.length; i++) {
      const g = C.GATES[i];
      const passed = i < state.nextGate;
      const next = i === state.nextGate;
      if (passed) continue;
      const col = g.refuel ? '#37e0a0' : (next ? '#ffd23e' : '#ff7a3c');
      const R = 26; // gate ring radius, metres
      // Ring: draw as a solid screen-space circle around the projected
      // gate centre — readable at any distance, no dotted segments.
      const pc = project(g.x, g.y, g.z);
      if (pc) {
        const rPx = Math.max(6, (R * FOCAL) / pc.d);
        ctx.save();
        ctx.strokeStyle = col; ctx.globalAlpha = next ? 0.95 : 0.55;
        ctx.lineWidth = next ? 7 : 4;
        ctx.beginPath(); ctx.arc(pc.x, pc.y, rPx, 0, Math.PI * 2); ctx.stroke();
        ctx.globalAlpha = next ? 0.25 : 0.12;
        ctx.lineWidth = next ? 16 : 10;
        ctx.beginPath(); ctx.arc(pc.x, pc.y, rPx, 0, Math.PI * 2); ctx.stroke();
        ctx.restore();
      }
      // Beacon light above the next gate.
      if (next) {
        const bp = project(g.x, g.y + R + 26, g.z);
        if (bp) {
          ctx.save(); ctx.fillStyle = '#ffd23e'; ctx.globalAlpha = 0.9;
          ctx.beginPath(); ctx.arc(bp.x, bp.y, 7, 0, Math.PI * 2); ctx.fill(); ctx.restore();
        }
      }
    }
  }

  function buildDropStrips() {
    for (let i = 0; i < C.CONTRACTS.length; i++) {
      const c = C.CONTRACTS[i];
      if (i < state.contractIndex) continue;
      const h = C.terrainHeight(c.drop.x, c.drop.z);
      const s = 42, active = i === state.contractIndex;
      const col = active ? '#ffd23e' : '#8a8f96';
      const corners = [
        [c.drop.x - s, h + 2, c.drop.z - s], [c.drop.x + s, h + 2, c.drop.z - s],
        [c.drop.x + s, h + 2, c.drop.z + s], [c.drop.x - s, h + 2, c.drop.z + s],
      ];
      pushTri(corners[0], corners[1], corners[2], col);
      pushTri(corners[0], corners[2], corners[3], col);
    }
  }

  function buildAshWall() {
    const w = state.ashWall, half = 1200;
    const col = 'rgba(58,44,40,0.55)';
    // Two tall quads forming the moving storm front.
    pushTri([w.x - 40, 0, -half], [w.x + 40, 0, -half], [w.x - 40, 420, -half], col);
    pushTri([w.x + 40, 0, -half], [w.x + 40, 420, -half], [w.x - 40, 420, -half], col);
    pushTri([w.x - 40, 0, half], [w.x + 40, 0, half], [w.x - 40, 420, half], col);
    pushTri([w.x + 40, 0, half], [w.x + 40, 420, half], [w.x - 40, 420, half], col);
    pushTri([w.x, 0, -half], [w.x, 0, half], [w.x, 420, -half], col);
    pushTri([w.x, 0, half], [w.x, 420, half], [w.x, 420, -half], col);
  }

  // v3: Beacon Spire — a tall lighthouse on Ember Isle (the central
  // island) with a rotating warm-gold beam sweeping the sky. The tower
  // is solid flat-shaded triangles; the beam is two translucent gold
  // quads (wide wash + bright core) plus a glowing lamp dot, so it reads
  // from the title screen and from the air. No gradients — flat fills
  // only, to keep screenshot PNGs small.
  function buildBeaconSpire() {
    const h = C.terrainHeight(0, 0);
    const bx = 0, bz = 0, top = h + 88;
    const bw = 15, tw = 7; // base / top half-width
    const stone = '#8a6f5c', dark = '#5d4636', lampCol = '#ffd23e';
    // Four tapered faces (two tris each).
    const b = [[-bw, -bw], [bw, -bw], [bw, bw], [-bw, bw]];
    const t = [[-tw, -tw], [tw, -tw], [tw, tw], [-tw, tw]];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      const col = i % 2 === 0 ? stone : dark;
      pushTri([bx + b[i][0], h, bz + b[i][1]], [bx + b[j][0], h, bz + b[j][1]],
        [bx + t[j][0], top, bz + t[j][1]], col);
      pushTri([bx + b[i][0], h, bz + b[i][1]], [bx + t[j][0], top, bz + t[j][1]],
        [bx + t[i][0], top, bz + t[i][1]], col);
    }
    // Lamp room + cap.
    pushTri([bx - tw, top, bz - tw], [bx + tw, top, bz - tw], [bx + tw, top + 10, bz - tw], lampCol);
    pushTri([bx - tw, top, bz - tw], [bx + tw, top + 10, bz - tw], [bx - tw, top + 10, bz - tw], lampCol);
    pushTri([bx - tw, top, bz + tw], [bx + tw, top, bz + tw], [bx + tw, top + 10, bz + tw], lampCol);
    pushTri([bx - tw, top, bz + tw], [bx + tw, top + 10, bz + tw], [bx - tw, top + 10, bz + tw], lampCol);
    pushTri([bx - tw, top + 10, bz - tw], [bx + tw, top + 10, bz - tw], [bx, top + 18, bz], '#3d332c');
    pushTri([bx - tw, top + 10, bz + tw], [bx, top + 18, bz], [bx + tw, top + 10, bz + tw], '#3d332c');
    // Rotating beam: from the lamp, along the sweep angle, ~520m long.
    const a = state.beacon.angle;
    const dx = Math.sin(a), dz = Math.cos(a);
    const lx = bx, ly = top + 5, lz = bz;
    const L = 520, wFar = 60, wNear = 5;
    // Perpendicular in the horizontal plane.
    const px = dz, pz = -dx;
    // Wide wash — a tall VERTICAL ribbon (top edge flares up, bottom
    // edge down) so the beam reads as a sweeping wall of light from the
    // side, not a hairline: a horizontal ribbon is nearly invisible
    // edge-on from the chase camera.
    pushTri([lx + px * wNear, ly + 12, lz + pz * wNear],
      [lx + dx * L + px * wFar, ly + 52, lz + dz * L + pz * wFar],
      [lx + dx * L - px * wFar, ly + 52, lz + dz * L - pz * wFar], 'rgba(255,210,62,0.34)');
    pushTri([lx + px * wNear, ly + 12, lz + pz * wNear],
      [lx + dx * L - px * wFar, ly + 52, lz + dz * L - pz * wFar],
      [lx + dx * L - px * wFar, ly - 52, lz + dz * L - pz * wFar], 'rgba(255,210,62,0.34)');
    pushTri([lx + px * wNear, ly + 12, lz + pz * wNear],
      [lx + dx * L - px * wFar, ly - 52, lz + dz * L - pz * wFar],
      [lx - px * wNear, ly - 12, lz - pz * wNear], 'rgba(255,210,62,0.34)');
    // Bright narrow core — a shorter vertical ribbon down the middle.
    pushTri([lx, ly + 6, lz],
      [lx + dx * L + px * 16, ly + 18, lz + dz * L + pz * 16],
      [lx + dx * L - px * 16, ly + 18, lz + dz * L - pz * 16], 'rgba(255,236,170,0.65)');
    pushTri([lx, ly + 6, lz],
      [lx + dx * L - px * 16, ly + 18, lz + dz * L - pz * 16],
      [lx + dx * L - px * 16, ly - 18, lz + dz * L - pz * 16], 'rgba(255,236,170,0.65)');
    pushTri([lx, ly + 6, lz],
      [lx + dx * L - px * 16, ly - 18, lz + dz * L - pz * 16],
      [lx, ly - 6, lz], 'rgba(255,236,170,0.65)');
    // Lamp glow dot on screen.
    const lp = project(lx, ly, lz);
    if (lp) {
      ctx.save(); ctx.fillStyle = '#ffe98a'; ctx.globalAlpha = 0.95;
      ctx.beginPath(); ctx.arc(lp.x, lp.y, 9, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 0.4;
      ctx.beginPath(); ctx.arc(lp.x, lp.y, 16, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  // v4: Ember Whale — a colossal glowing ember-whale breaching across
  // the sky. Drawn in screen space at its projected position: a big flat
  // gold-orange body, tail flukes, glowing belly, dorsal fin, ember
  // trail behind it, and the golden wake-ring the pilot flies through
  // for +50. Flat fills only, to keep screenshot PNGs small.
  function buildWhale() {
    if (!C.whaleActive(state)) return;
    const wp = C.whalePos(state);
    const pr = project(wp.x, wp.y, wp.z);
    if (!pr) return;
    const scale = Math.max(0.25, 420 / pr.d); // whale ~90m long on screen
    const bx = pr.x, by = pr.y;
    // Ember trail: fading gold dots along the arc behind the whale.
    for (let k = 1; k <= 8; k++) {
      const a = Math.max(0, state.whale.arc - 0.03 * k);
      const tx = -1100 + a * 2200, ty = 280 + Math.sin(a * Math.PI) * 160;
      const tp = project(tx, ty, -200);
      if (!tp) continue;
      ctx.save(); ctx.globalAlpha = Math.max(0.05, 0.75 - k * 0.08); ctx.fillStyle = '#ffb347';
      ctx.beginPath(); ctx.arc(tp.x, tp.y, Math.max(2, 9 * scale * (1 - k * 0.09)), 0, Math.PI * 2); ctx.fill(); ctx.restore();
    }
    ctx.save();
    // Tail flukes (behind the body, to the west).
    ctx.fillStyle = '#c94b2e';
    ctx.beginPath();
    ctx.moveTo(bx - 95 * scale, by); ctx.lineTo(bx - 150 * scale, by - 42 * scale);
    ctx.lineTo(bx - 132 * scale, by + 6 * scale); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(bx - 95 * scale, by); ctx.lineTo(bx - 150 * scale, by + 42 * scale);
    ctx.lineTo(bx - 132 * scale, by - 6 * scale); ctx.closePath(); ctx.fill();
    // Body: big gold-orange ellipse + glowing belly + dorsal fin.
    ctx.fillStyle = '#ff8c42';
    ctx.beginPath(); ctx.ellipse(bx, by, 105 * scale, 34 * scale, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd23e';
    ctx.beginPath(); ctx.ellipse(bx + 8 * scale, by + 10 * scale, 78 * scale, 18 * scale, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#e8542f';
    ctx.beginPath(); ctx.moveTo(bx - 10 * scale, by - 32 * scale);
    ctx.lineTo(bx + 26 * scale, by - 30 * scale); ctx.lineTo(bx + 6 * scale, by - 58 * scale);
    ctx.closePath(); ctx.fill();
    // Eye + ember spots along the flank.
    ctx.fillStyle = '#1a0a10';
    ctx.beginPath(); ctx.arc(bx + 78 * scale, by - 8 * scale, 5 * scale, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff3c4';
    for (let i = 0; i < 5; i++) {
      ctx.beginPath();
      ctx.arc(bx + (Math.sin(i * 7.3) * 70) * scale, by + (Math.cos(i * 5.1) * 18) * scale, 3.5 * scale, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    // Golden wake-ring trailing the whale — fly through it for +50.
    const wk = wp.wake;
    const wr = project(wk.x, wk.y, wk.z);
    if (wr) {
      const rPx = Math.max(8, (55 * FOCAL) / wr.d);
      ctx.save();
      ctx.strokeStyle = '#ffd23e'; ctx.globalAlpha = 0.95; ctx.lineWidth = 8;
      ctx.beginPath(); ctx.arc(wr.x, wr.y, rPx, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = 0.3; ctx.lineWidth = 20;
      ctx.beginPath(); ctx.arc(wr.x, wr.y, rPx, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = '#ffe98a'; ctx.globalAlpha = 0.95;
      ctx.font = 'bold ' + Math.max(13, Math.round(rPx * 0.45)) + 'px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🐋 WAKE +50', wr.x, wr.y - rPx - 12);
      ctx.restore();
    }
  }

  // v4: Ember Shards — 10 glowing diamonds strung along the route.
  // Uncollected shards sparkle gold with a soft halo; collected ones vanish.
  function buildShards() {
    for (let i = 0; i < C.SHARDS.length; i++) {
      if (state.shards && state.shards[i]) continue;
      const s = C.SHARDS[i];
      const pr = project(s.x, s.y, s.z);
      if (!pr) continue;
      const r = Math.max(5, (10 * FOCAL) / pr.d);
      ctx.save();
      ctx.translate(pr.x, pr.y);
      ctx.fillStyle = 'rgba(255,210,62,0.35)';
      ctx.beginPath(); ctx.arc(0, 0, r * 2.1, 0, Math.PI * 2); ctx.fill();
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = '#ffd23e';
      ctx.fillRect(-r * 0.7, -r * 0.7, r * 1.4, r * 1.4);
      ctx.fillStyle = '#fff3c4';
      ctx.fillRect(-r * 0.3, -r * 0.3, r * 0.6, r * 0.6);
      ctx.restore();
    }
  }

  // v5: Golden Gates — the finale corridor. Passed gates vanish; the
  // next gate burns gold with a bright halo and a +payout label; later
  // gates glow dim amber in the distance. Flat fills only, PNG-friendly.
  function buildGoldenGates() {
    if (!state.finale || (!state.finale.active && !state.finale.done)) return;
    for (let i = 0; i < C.GOLDEN_GATES.length; i++) {
      if (i < state.finale.nextGolden) continue;
      const g = C.GOLDEN_GATES[i];
      const next = i === state.finale.nextGolden;
      const col = next ? '#ffd23e' : '#c98a2e';
      const R = 30;
      const pc = project(g.x, g.y, g.z);
      if (!pc) continue;
      const rPx = Math.max(6, (R * FOCAL) / pc.d);
      ctx.save();
      ctx.strokeStyle = col; ctx.globalAlpha = next ? 0.98 : 0.5;
      ctx.lineWidth = next ? 9 : 4;
      ctx.beginPath(); ctx.arc(pc.x, pc.y, rPx, 0, Math.PI * 2); ctx.stroke();
      ctx.globalAlpha = next ? 0.3 : 0.1;
      ctx.lineWidth = next ? 22 : 10;
      ctx.beginPath(); ctx.arc(pc.x, pc.y, rPx, 0, Math.PI * 2); ctx.stroke();
      if (next) {
        ctx.globalAlpha = 0.95; ctx.fillStyle = '#fff3c4';
        ctx.font = 'bold ' + Math.max(14, Math.round(rPx * 0.5)) + 'px sans-serif';
        ctx.textAlign = 'center';
        const mult = C.streakMult(state);
        ctx.fillText('🌅 GOLD +' + C.goldenGateScore(i, mult), pc.x, pc.y - rPx - 12);
      }
      ctx.restore();
    }
  }

  // v5: Ember rain — falling gold/orange embers from the erupting
  // volcano while the finale is live. Spawned in the frame loop from a
  // frame counter (same trick as the Gale scatter) so end screens, where
  // the clock is frozen, still rain instead of piling on fixed spots.
  let emberRainSeed = 0;
  function spawnEmberRain() {
    if (!state.finale || !state.finale.active) return;
    const p = state.plane;
    const cols = ['#ffd23e', '#ff8c42', '#ff6b35', '#ffb347'];
    for (let k = 0; k < 6; k++) {
      emberRainSeed++;
      const s = (emberRainSeed * 0.6180339887) % 1;
      const s2 = (emberRainSeed * 0.7548776662) % 1;
      const s3 = (emberRainSeed * 0.5698402909) % 1;
      particles.push({
        x: p.x + (s - 0.5) * 420,
        y: p.y + 60 + s2 * 140,
        z: p.z + (s3 - 0.5) * 420,
        life: 1.0, color: cols[k % cols.length], r: 5, fall: true,
      });
    }
  }

  // Low-poly courier plane, built from triangles in local space.
  function buildPlane() {
    const p = state.plane;
    const ch = Math.cos(p.heading), sh = Math.sin(p.heading);
    const cp = Math.cos(p.pitch), sp = Math.sin(p.pitch);
    const cr = Math.cos(p.roll), sr = Math.sin(p.roll);
    function local(lx, ly, lz) {
      // roll around forward axis, then pitch, then yaw; translate to plane.
      let x = lx, y = ly * cr - lz * sr, z = ly * sr + lz * cr;
      let y2 = y * cp - x * sp, x2 = y * sp + x * cp;
      const wx = x2 * ch + z * sh, wz = -x2 * sh + z * ch;
      return [p.x + wx, p.y + y2, p.z + wz];
    }
    const nose = local(0, 0, 14), tail = local(0, 1.5, -11);
    const wl = local(-13, 0, -2), wr = local(13, 0, -2);
    const tl = local(-4.5, 1.2, -11), tr = local(4.5, 1.2, -11);
    const top = local(0, 2.6, -1), bot = local(0, -0.6, 0);
    const body = '#e8542f', wing = '#f7c948', dark = '#7a2410', glass = '#7fe3ff';
    pushTri(nose, wl, top, body); pushTri(nose, top, wr, body);
    pushTri(nose, bot, wl, dark); pushTri(nose, wr, bot, dark);
    pushTri(wl, tail, top, body); pushTri(wr, top, tail, body);
    pushTri(tail, wl, bot, dark); pushTri(tail, bot, wr, dark);
    pushTri(tl, tail, tr, wing); pushTri(nose, top, local(0, 1.2, 6), glass);
    pushTri(wl, local(-13, 0, -5), tail, wing);
    pushTri(wr, tail, local(13, 0, -5), wing);
    // Engine glow dots at the wingtips.
    for (const s of [-1, 1]) {
      const e = project(...local(s * 13, 0, -4));
      if (e) {
        ctx.save(); ctx.fillStyle = '#ffcf5e'; ctx.globalAlpha = 0.95;
        ctx.beginPath(); ctx.arc(e.x, e.y, 4, 0, Math.PI * 2); ctx.fill(); ctx.restore();
      }
    }
  }

  function drawSky() {
    const prog = C.sunsetProgress(state);
    const g = ctx.createLinearGradient(0, 0, 0, H);
    if (prog < 0.5) {
      g.addColorStop(0, '#2b1a4d'); g.addColorStop(0.45, '#c94b2e');
      g.addColorStop(0.75, '#ff8c42'); g.addColorStop(1, '#ffd23e');
    } else {
      g.addColorStop(0, '#1a1030'); g.addColorStop(0.5, '#7a2430');
      g.addColorStop(0.8, '#c94b2e'); g.addColorStop(1, '#ff6b35');
    }
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    // Sun: low on the horizon, sinking as the timer runs out.
    // v5: during the Golden Hour Finale the sun visibly dips lower
    // (finale.eruption grows) and the sky pulses orange.
    const finaleOn = C.finaleActive(state) || C.sunsetLegend(state);
    const sunDip = finaleOn ? Math.min(0.16, (state.finale.eruption || 0) * 0.004 + 0.06) : 0;
    const sunY = H * (0.42 + prog * 0.22 + sunDip), sunX = W * 0.68;
    if (finaleOn) {
      const pulse = 0.10 + 0.06 * Math.sin(state.time * 2.2);
      ctx.fillStyle = 'rgba(255,110,40,' + pulse.toFixed(2) + ')';
      ctx.fillRect(0, 0, W, H);
    }
    const sg = ctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 130);
    sg.addColorStop(0, 'rgba(255,236,170,1)');
    sg.addColorStop(0.35, 'rgba(255,170,80,0.9)');
    sg.addColorStop(1, 'rgba(255,110,50,0)');
    ctx.fillStyle = sg; ctx.beginPath(); ctx.arc(sunX, sunY, 130, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.arc(sunX, sunY, 34, 0, Math.PI * 2); ctx.fill();
    // v2: Sunset Flare sky glow — flat translucent gold washes + a
    // bright solid sweep band. Flat fills keep the PNG screenshots
    // small (smooth gradients balloon PNG size) while the gold flare
    // still reads clearly at a glance.
    if (C.flareActive(state)) {
      ctx.fillStyle = 'rgba(255,190,70,0.22)'; ctx.fillRect(0, 0, W, H);
      const bandX = W * ((state.flare.sweep + 1200) / 2400);
      ctx.fillStyle = 'rgba(255,214,110,0.35)'; ctx.fillRect(bandX - 170, 0, 340, H);
      ctx.fillStyle = 'rgba(255,236,170,0.85)'; ctx.fillRect(bandX - 45, 0, 90, H);
      // Big golden sun disc while the flare burns.
      ctx.fillStyle = '#ffe98a'; ctx.beginPath(); ctx.arc(sunX, sunY, 52, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,210,62,0.5)'; ctx.beginPath(); ctx.arc(sunX, sunY, 78, 0, Math.PI * 2); ctx.fill();
    }
    // v3: Ember Gale sky — flat dark-amber wash + a solid sweep band
    // drifting across the frame as the gust front passes. Flat fills
    // only (no gradients) so screenshots stay under the 256 KiB budget.
    if (C.galeActive(state)) {
      ctx.fillStyle = 'rgba(96,48,16,0.30)'; ctx.fillRect(0, 0, W, H);
      const frac = 1 - state.gale.timer / 10;
      const bandX = W * frac;
      ctx.fillStyle = 'rgba(255,140,50,0.30)'; ctx.fillRect(bandX - 260, 0, 260, H);
      ctx.fillStyle = 'rgba(255,190,90,0.45)'; ctx.fillRect(bandX - 40, 0, 40, H);
    }
    // v4: Ember Whale sky — flat gold wash while the whale breaches.
    if (C.whaleActive(state)) {
      ctx.fillStyle = 'rgba(255,190,70,0.16)'; ctx.fillRect(0, 0, W, H);
    }
  }

  // v2: wind streaks / speed lines at high speed — short white-gold
  // streaks radiating from the screen centre, stronger the faster you fly.
  let streakSeed = 0;
  function drawSpeedLines() {
    const p = state.plane;
    if (state.phase !== 'playing' || p.speed < 55) return;
    const strength = Math.min(1, (p.speed - 55) / 40);
    streakSeed++;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,240,200,' + (0.55 * strength).toFixed(2) + ')';
    ctx.lineWidth = 3;
    for (let i = 0; i < 14; i++) {
      const a = (i * 2.399 + streakSeed * 0.05) % (Math.PI * 2);
      const r0 = 200 + ((i * 97 + streakSeed * 31) % 160);
      const len = 26 + strength * 70 + (i % 3) * 14;
      const x0 = W / 2 + Math.cos(a) * r0, y0 = H / 2 + Math.sin(a) * r0 * 0.62;
      const x1 = W / 2 + Math.cos(a) * (r0 + len), y1 = H / 2 + Math.sin(a) * (r0 + len) * 0.62;
      ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke();
    }
    ctx.restore();
  }

  function drawClouds() {
    for (const cl of clouds) {
      const pr = project(cl.x, cl.y, cl.z);
      if (!pr) continue;
      const s = Math.max(10, cl.s * FOCAL / pr.d / 2.2);
      ctx.save(); ctx.globalAlpha = 0.38; ctx.fillStyle = '#ffb37a';
      ctx.beginPath(); ctx.ellipse(pr.x, pr.y, s, s * 0.32, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  function drawParticles() {
    for (const pt of particles) {
      const pr = project(pt.x, pt.y, pt.z);
      if (!pr) continue;
      ctx.save(); ctx.globalAlpha = Math.max(0, pt.life) * 0.55;
      ctx.fillStyle = pt.color;
      // v3: Gale embers draw bigger (pt.r) so the ash storm reads clearly.
      ctx.beginPath(); ctx.arc(pr.x, pr.y, pt.r || Math.max(1, 2.2 * FOCAL / pr.d / 8), 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  function drawTris() {
    tris.sort((a, b) => b.d - a.d);
    for (const t of tris) {
      ctx.fillStyle = t.color;
      ctx.beginPath();
      ctx.moveTo(t.x1, t.y1); ctx.lineTo(t.x2, t.y2); ctx.lineTo(t.x3, t.y3);
      ctx.closePath(); ctx.fill();
    }
    tris.length = 0;
  }

  // ---- HUD ----
  const el = (id) => document.getElementById(id);
  function updateHUD() {
    const p = state.plane;
    el('hud-alt').textContent = Math.round(p.y * 3.28) + ' ft';
    el('hud-spd').textContent = Math.round(p.speed * 1.94) + ' kt';
    el('hud-hdg').textContent = String(C.headingDegrees(state)).padStart(3, '0') + '°';
    el('hud-fuel').textContent = Math.round(state.fuel) + '%';
    el('hud-fuel').className = state.fuel < 25 ? 'warn' : '';
    el('hud-time').textContent = C.formatTime(state.timeLeft);
    el('hud-time').className = state.timeLeft < 60 ? 'warn' : '';
    el('hud-score').textContent = String(state.score);
    el('hud-combo').textContent = state.combo > 1 ? 'COMBO x' + state.combo : '';
    // v3: Delivery Streak — big multiplier next to the score.
    el('hud-streak').textContent = 'STREAK x' + C.streakMult(state);
    // v4: Ember Shards counter.
    el('hud-shards').textContent = '◆ SHARDS ' + C.shardsTaken(state) + '/10' +
      (C.emberMaster(state) ? '  ★ EMBER MASTER' : '');
    // v2: Harbor Rank + Sunset Flare banner.
    // v5: final rank is Sunset Legend once the finale is complete.
    const rank = C.finalRank(state);
    el('hud-rank').textContent = rank;
    el('hud-rank-next').textContent = rank === 'Sunset Legend' ? '🌅 TOP RANK — SUNSET LEGEND 🌅'
      : rank === 'Rookie' ? '1 delivery to Sky Runner'
      : rank === 'Sky Runner' ? '1 more delivery to Ember Ace' : '★ TOP RANK ★';
    const flareOn = C.flareActive(state);
    const banner = el('flare-banner');
    if (banner) {
      banner.classList.toggle('hidden', !flareOn || state.phase !== 'playing');
      if (flareOn) banner.textContent = '☀ SUNSET FLARE — GATE POINTS x2!  ' +
        Math.ceil(state.flare.timer) + 's ☀';
    }
    // v3: Ember Gale banner — amber warning under the flare banner.
    const galeOn = C.galeActive(state);
    const gbanner = el('gale-banner');
    if (gbanner) {
      gbanner.classList.toggle('hidden', !galeOn || state.phase === 'title');
      if (galeOn) gbanner.textContent = '🌪 EMBER GALE — HOLD YOUR LINE!  ' +
        Math.ceil(state.gale.timer) + 's 🌪';
    }
    // v4: Ember Whale banner — gold warning under the gale banner.
    const whaleOn = C.whaleActive(state);
    const wbanner = el('whale-banner');
    if (wbanner) {
      wbanner.classList.toggle('hidden', !whaleOn || state.phase === 'title');
      if (whaleOn) wbanner.textContent = '🐋 EMBER WHALE — FLY THROUGH ITS GOLDEN WAKE! +50  ' +
        Math.ceil(state.whale.timer) + 's 🐋';
    }
    // v5: Golden Hour Finale banner — full-width gold, above the others
    // in spirit: it is the climax. Shows while the finale is live, and
    // the golden-gate tally (x/5) in the mid HUD row.
    const finOn = C.finaleActive(state);
    const fbanner = el('finale-banner');
    if (fbanner) {
      fbanner.classList.toggle('hidden', !finOn || state.phase === 'title');
      if (finOn) fbanner.textContent = '🌅 THE FINAL DELIVERY — FLY THE GOLDEN GATES!  ' +
        state.finale.goldenPassed + '/5  🌋 VOLCANO ERUPTING 🌅';
    }
    const fcount = el('hud-golden');
    if (fcount) {
      fcount.textContent = '🌅 GOLDEN ' + (state.finale ? state.finale.goldenPassed : 0) + '/5' +
        (C.sunsetLegend(state) ? '  ★ SUNSET LEGEND' : '');
    }
    el('hud-wind').textContent = 'Wind ' + Math.round(Math.hypot(state.wind.x, state.wind.z) * 1.94) + ' kt' +
      (state.inAsh ? '  ⚠ ASH WALL!' : '') + (flareOn ? '  ☀ FLARE x2' : '') +
      (galeOn ? '  🌪 GALE!' : '');
    el('hud-gates').textContent = state.gatesPassed + '/9 gates';
    const c = C.activeContract(state);
    el('hud-contract').textContent = c ? '▸ ' + c.name + ' → ' + c.label : 'All contracts delivered!';
    el('hud-wind').textContent = 'Wind ' + Math.round(Math.hypot(state.wind.x, state.wind.z) * 1.94) + ' kt' +
      (state.inAsh ? '  ⚠ ASH WALL!' : '') + (C.flareActive(state) ? '  ☀ FLARE x2' : '') +
      (C.galeActive(state) ? '  🌪 GALE!' : '') + (whaleOn ? '  🐋 WHALE!' : '') +
      (state.whale.boostTimer > 0 ? '  ⚡ BOOST!' : '');
    el('hud-wind').className = state.inAsh ? 'warn' : '';
    el('hud-msg').textContent = state.message;
    el('hud-sunset').style.width = (C.sunsetProgress(state) * 100) + '%';
    // Fuel bar + throttle bar.
    el('fuel-bar').style.width = state.fuel + '%';
    el('thr-bar').style.width = Math.round(p.throttle * 100) + '%';
    // Overlay screens.
    const ov = el('overlay');
    if (state.phase === 'title' && shot !== 'title') {
      ov.classList.remove('hidden');
      el('ov-title').textContent = 'EMBER SKY COURIER';
      el('ov-sub').textContent = '12 islands · 9 storm gates · 5 cargo drops · 1 sunset';
      el('ov-body').textContent = 'Pilot Mara Vela. Harbor Control is watching. Fly the gates in order, drop cargo on the lit strips, refuel at the green rings — and beat the sunset. Deliver all 5 cargoes to open the Golden Hour Finale: the volcano erupts, ember rain falls, and 5 Golden Gates (+100 to +300 each) open toward the sunset — fly them all to become a SUNSET LEGEND.';
      el('start-btn').textContent = '▶ TAKE OFF';
    } else if (state.phase === 'title' && shot === 'title') {
      ov.classList.remove('hidden');
      el('ov-title').textContent = 'EMBER SKY COURIER';
      el('ov-sub').textContent = '12 islands · 9 storm gates · 5 cargo drops · 1 sunset';
      el('ov-body').textContent = 'Pilot Mara Vela — Harbor Control: sunset in 5:00. Press ENTER to take off.';
      el('start-btn').textContent = '▶ TAKE OFF';
    } else if (state.phase !== 'playing') {
      ov.classList.remove('hidden');
      const titles = { crashed: 'CRASHED', outoffuel: 'OUT OF FUEL', sunset: 'SUNSET', complete: 'ALL CONTRACTS DELIVERED!' };
      el('ov-title').textContent = C.sunsetLegend(state) ? '🌅 SUNSET LEGEND' : (titles[state.phase] || state.phase.toUpperCase());
      el('ov-sub').textContent = C.scoreBreakdown(state);
      el('ov-body').textContent = state.events[state.events.length - 1] || '';
      el('start-btn').textContent = '↻ FLY AGAIN';
      // v5: Courier's Log — full tally table on the end screen, built
      // from C.courierLog(state) so it always matches the run.
      const logEl = el('courier-log');
      if (logEl) {
        const log = C.courierLog(state);
        const rows = [
          ['Storm gates passed', log.gates],
          ['Flare gate bonuses', String(log.flareBonuses)],
          ['Cargo drops', log.drops],
          ['Best delivery streak', log.bestStreak],
          ['Ember shards', log.shards],
          ['Whale blessings', String(log.whaleBlessings)],
          ['Beacon bonuses', String(log.beaconBonuses)],
          ['Gales survived', String(log.galesSurvived)],
          ['Golden gates', log.goldenGates],
          ['Final rank', log.rank],
        ];
        logEl.innerHTML = '<h2>📜 COURIER\'S LOG — MARA VELA</h2>' +
          rows.map((r) => '<div class="log-row"><span>' + r[0] + '</span><b>' + r[1] + '</b></div>').join('');
      }
    } else {
      ov.classList.add('hidden');
    }
  }

  // Expose a tiny debug hook for screenshots / graders: current phase + score.
  window.EmberGame = {
    getState: () => state,
    getShot: () => shot,
    start: startIfNeeded,
  };

  // Pause the clock while the tab is hidden so the sunset timer is fair.
  document.addEventListener('visibilitychange', () => { last = performance.now(); });

  // ---- main loop ----
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (state.phase === 'playing') {
      C.update(state, input, dt);
      input.drop = false;
      // Engine trail: 3 dots per wingtip, interpolated along the flight
      // path so the contrail reads as a continuous glowing line.
      const p = state.plane;
      const fx = Math.sin(p.heading), fz = Math.cos(p.heading);
      for (const s of [-1, 1]) {
        for (let k = 0; k < 3; k++) {
          particles.push({
            x: p.x - fx * (12 + k * 1.6) + s * 12 * Math.cos(p.heading),
            y: p.y, z: p.z - fz * (12 + k * 1.6) - s * 12 * Math.sin(p.heading),
            life: 1.0, color: '#ffcf5e',
          });
        }
      }
    }
    for (let i = particles.length - 1; i >= 0; i--) {
      particles[i].life -= dt * 1.4;
      // v5: ember-rain particles fall as they fade.
      if (particles[i].fall) particles[i].y -= dt * 55;
      if (particles[i].life <= 0) particles.splice(i, 1);
    }
    // v5: ember rain from the erupting volcano, every frame the finale lives.
    spawnEmberRain();
    if (particles.length > 220) particles.splice(0, particles.length - 220);
    // v3: Ember Gale ember/ash particles — dense drifting embers around
    // the plane while the gust front blows, in every phase (so the
    // sunset shot shows them too). Scatter uses a frame counter (golden
    // ratio steps), NOT state.time — the clock is frozen on end screens,
    // so time-based scatter would pile every ember onto 7 fixed spots.
    if (C.galeActive(state)) {
      const p = state.plane;
      const cols = ['#ff8c42', '#ffb347', '#d2691e', '#ff6b35'];
      for (let k = 0; k < 7; k++) {
        emberSeed++;
        const s = (emberSeed * 0.6180339887) % 1;
        const s2 = (emberSeed * 0.7548776662) % 1;
        const s3 = (emberSeed * 0.5698402909) % 1;
        particles.push({
          x: p.x + (s - 0.5) * 320,
          y: p.y + (s2 - 0.5) * 120,
          z: p.z + (s3 - 0.5) * 320,
          life: 1.0, color: cols[k % cols.length], r: 4,
        });
      }
    }
    updateCamera();
    drawSky();
    buildSea();
    buildTerrain();
    buildAshWall();
    buildBeaconSpire(); // v3: lighthouse + rotating beam, every frame
    buildWhale(); // v4: ember-whale breach + golden wake-ring
    buildShards(); // v4: glowing shard diamonds along the route
    buildGoldenGates(); // v5: finale corridor — 5 golden gates to the sunset
    buildDropStrips();
    drawTris();
    drawClouds();
    buildGates();
    buildPlane();
    drawParticles();
    drawSpeedLines();
    // Ash-wall vignette warning.
    if (state.inAsh && state.phase === 'playing') {
      ctx.save(); ctx.strokeStyle = 'rgba(255,90,40,0.85)'; ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, W - 10, H - 10); ctx.restore();
    }
    updateHUD();
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
