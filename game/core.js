// EMBER SKY COURIER — pure game logic (no DOM, no rendering).
// Runs in the browser (window.EmberCore) and in Node (module.exports).
// Pilot Mara Vela flies a courier plane over a volcanic archipelago at
// sunset. Fly through the storm gates in order, drop cargo on the marked
// strips, mind the fuel, and beat the sunset. Beware The Ash Wall.
'use strict';

const WORLD = {
  size: 2400,          // playable square, x/z in [-1200, 1200]
  maxSpeed: 95,        // m/s at full throttle
  minSpeed: 18,
  maxAlt: 420,
  fuelMax: 100,
  fuelDrain: 1.15,     // per second at full throttle
  fuelRefuel: 55,      // refuel ring restores this much
  sunsetSeconds: 300,  // 5-minute sunset deadline
  ringRadius: 26,
  dropRadius: 55,
  crashMargin: 2,
};

// Volcanic islands: deterministic gaussian bumps {x, z, height, radius}.
const ISLANDS = [
  { x: 0,    z: 0,    h: 150, r: 320 },  // Ember Isle (home runway)
  { x: 620,  z: -380, h: 210, r: 300 },  // Cinder Peak (volcano)
  { x: -640, z: -420, h: 120, r: 280 },  // Ashfall Rock
  { x: 480,  z: 620,  h: 95,  r: 260 },   // Turtle Back
  { x: -560, z: 540,  h: 170, r: 290 },  // Widow's Cone
  { x: 980,  z: 240,  h: 80,  r: 220 },   // Lantern Reef
  { x: -980, z: 60,   h: 110, r: 240 },  // Gull Spire
  { x: 180,  z: -900, h: 130, r: 250 },  // North Vent
  { x: -220, z: 980,  h: 70,  r: 230 },   // South Shoal
  { x: 900,  z: -880, h: 160, r: 260 },  // Far Cinder
  { x: -900, z: -900, h: 90,  r: 230 },   // Pale Tooth
  { x: 60,   z: 1080, h: 60,  r: 200 },   // Last Light
];

// Terrain height at (x, z). Sea level is 0; islands rise above it.
function terrainHeight(x, z) {
  let h = 0;
  for (let i = 0; i < ISLANDS.length; i++) {
    const isl = ISLANDS[i];
    const dx = x - isl.x, dz = z - isl.z;
    const d2 = dx * dx + dz * dz;
    const r2 = isl.r * isl.r;
    if (d2 < r2 * 4) h += isl.h * Math.exp(-d2 / r2);
  }
  // Gentle rolling noise so the ground is never perfectly flat.
  h += 6 * Math.sin(x * 0.011) * Math.cos(z * 0.013)
     + 4 * Math.sin(x * 0.031 + z * 0.017);
  return Math.max(0, h);
}

// 9 storm gates in a fixed chain across the archipelago.
const GATES = [
  { x: 180,  y: 120, z: -260, refuel: false },
  { x: 430,  y: 200, z: -420, refuel: false },
  { x: 620,  y: 260, z: -380, refuel: true  },  // refuel ring over Cinder Peak
  { x: 420,  y: 130, z: 120,  refuel: false },
  { x: -60,  y: 110, z: 420,  refuel: false },
  { x: -560, y: 220, z: 540,  refuel: true  },  // refuel ring over Widow's Cone
  { x: -820, y: 140, z: 120,  refuel: false },
  { x: -420, y: 160, z: -480, refuel: false },
  { x: 60,   y: 160, z: -880, refuel: false },  // final gate, North Vent
];

// Sunset Flare — v2 named event: a golden flare sweeping the
// archipelago. While active, gate-combo points are DOUBLED.
const FLARE = { firstIn: 30, duration: 18, cooldown: 45 };
// Ember Gale — v3 named event #2: a periodic ash-storm gust front.
// First gust ~40s in, blows ~10s, then roughly every 40s. While active
// a fixed lateral push shoves the plane sideways (real physics effect).
const GALE = { firstIn: 40, duration: 10, cooldown: 40, pushX: 14, pushZ: 8 };
// Beacon Spire — v3 set-piece: a lighthouse on Ember Isle (0, 0) whose
// warm beam sweeps the sky. Flying through the beam scores +25, at most
// once per sweep (one full rotation).
const BEACON = { x: 0, z: 0, height: 88, period: 12, bonus: 25, maxDist: 500 };
// Ember Whale — v4 named event #3: a colossal glowing ember-whale that
// breaches across the sky on a timer. First breach ~50s in, visible arc
// ~12s, then roughly every 50s. Flying through its golden wake-ring
// scores +50 ("Whale Blessing"), at most once per breach, plus a brief
// speed boost (x1.35 for 6s).
const WHALE = { firstIn: 50, duration: 12, cooldown: 50, bonus: 50, boost: 1.35, boostSeconds: 6, wakeRadius: 70 };
// Ember Shards — v4 progression: 10 glowing shards strung along the
// route. +15 each; collecting all 10 earns the EMBER MASTER badge.
const SHARDS = [
  { x: 120,  y: 150, z: -180 },
  { x: 300,  y: 180, z: -340 },
  { x: 620,  y: 300, z: -380 },
  { x: 500,  y: 160, z: 0 },
  { x: 200,  y: 140, z: 300 },
  { x: -300, y: 180, z: 480 },
  { x: -700, y: 180, z: 300 },
  { x: -650, y: 200, z: -300 },
  { x: -200, y: 190, z: -650 },
  { x: 60,   y: 200, z: -880 },
];
const SHARD_VALUE = 15;
const SHARD_RADIUS = 40;
// v5: Golden Hour Finale — the closing showpiece. The moment the 5th
// (final) cargo drop lands, a golden corridor of 5 Golden Gates opens in
// a line toward the sunset (west, over the sea) and the volcano erupts.
// Each gate pays an escalating bonus, multiplied by the Delivery Streak.
const GOLDEN_GATES = [
  { x: 0,    y: 170, z: -880 },
  { x: -200, y: 165, z: -850 },
  { x: -400, y: 160, z: -820 },
  { x: -600, y: 155, z: -790 },
  { x: -800, y: 150, z: -760 },
];
const GOLDEN_PAYOUTS = [100, 150, 200, 250, 300];
const GOLDEN_RADIUS = 45;
// Harbor Rank — v2 progression, advances with cargo deliveries.
const HARBOR_RANKS = [
  { name: 'Rookie', minDeliveries: 0 },
  { name: 'Sky Runner', minDeliveries: 1 },
  { name: 'Ember Ace', minDeliveries: 2 },
];
function harborRank(state) {
  const d = state.contractsDone || 0;
  if (d >= 2) return 'Ember Ace';
  if (d >= 1) return 'Sky Runner';
  return 'Rookie';
}
function flareActive(state) {
  return !!(state.flare && state.flare.active);
}
// v3: Ember Gale active? Beacon beam helpers + Delivery Streak multiplier.
function galeActive(state) {
  return !!(state.gale && state.gale.active);
}
function streakMult(state) {
  // x1 after the first delivery, x2 after the second, x3 from the third on.
  const s = state.streak || 0;
  return s <= 1 ? 1 : s >= 3 ? 3 : 2;
}
function beaconAngleAt(time) {
  return ((time * 2 * Math.PI) / BEACON.period) % (2 * Math.PI);
}
function beaconInBeam(state) {
  const p = state.plane;
  const dx = p.x - BEACON.x, dz = p.z - BEACON.z;
  const dist = Math.hypot(dx, dz);
  if (dist < 80 || dist > BEACON.maxDist) return false;
  if (p.y < 100 || p.y > 320) return false;
  const toPlane = Math.atan2(dx, dz);
  let diff = Math.abs(toPlane - state.beacon.angle);
  if (diff > Math.PI) diff = 2 * Math.PI - diff;
  return diff < 0.25;
}

// v4: Ember Whale helpers.
function whaleActive(state) {
  return !!(state.whale && state.whale.active);
}
// Whale position along its breach arc: sweeps west -> east across the
// sky, rising then falling. The golden wake-ring trails slightly behind it.
function whalePos(state) {
  const w = state.whale || { arc: 0 };
  const a = w.arc || 0;
  const x = -1100 + a * 2200;
  const y = 280 + Math.sin(a * Math.PI) * 160;
  const z = -200;
  const wa = Math.max(0, a - 0.06);
  return {
    x, y, z,
    wake: { x: -1100 + wa * 2200, y: 280 + Math.sin(wa * Math.PI) * 160, z: -200 },
  };
}
function whaleInWake(state) {
  const wp = whalePos(state);
  const p = state.plane;
  return dist3(p.x, p.y, p.z, wp.wake.x, wp.wake.y, wp.wake.z) < WHALE.wakeRadius;
}
// v4: Ember Shards helpers.
function shardsTaken(state) {
  return (state.shards || []).filter(Boolean).length;
}
function emberMaster(state) {
  return shardsTaken(state) >= SHARDS.length;
}

// v5: Golden Hour Finale helpers + Courier's Log tally.
function finaleActive(state) {
  return !!(state.finale && state.finale.active);
}
function goldenGateScore(index, streakMultiplier) {
  const base = GOLDEN_PAYOUTS[index] || 0;
  return base * (streakMultiplier || 1);
}
function sunsetLegend(state) {
  return !!(state.finale && state.finale.done);
}
function finalRank(state) {
  return sunsetLegend(state) ? 'Sunset Legend' : harborRank(state);
}
// Full run tally for the Courier's Log end screen. Every system the run
// touched, in one place — counts are read straight off the live state so
// the log can never disagree with the run it describes.
function courierLog(state) {
  const c = state.counters || { flareGates: 0, beaconBonuses: 0, galesSurvived: 0, whaleBlessings: 0 };
  return {
    gates: state.gatesPassed + '/9',
    flareBonuses: c.flareGates || 0,
    drops: state.dropsDone + '/' + CONTRACTS.length,
    bestStreak: 'x' + streakMult({ streak: state.bestStreak || 0 }),
    shards: shardsTaken(state) + '/' + SHARDS.length,
    whaleBlessings: c.whaleBlessings || 0,
    beaconBonuses: c.beaconBonuses || 0,
    galesSurvived: c.galesSurvived || 0,
    goldenGates: (state.finale ? state.finale.goldenPassed : 0) + '/' + GOLDEN_GATES.length,
    rank: finalRank(state),
    legend: sunsetLegend(state),
  };
}

// 5 cargo contracts, tiered: parcel -> medicine -> rescue beacon ->
// ember crystals -> sunset mail. The 5th drop is the final delivery:
// it opens the Golden Hour Finale instead of ending the run outright.
const CONTRACTS = [
  { id: 'parcel',  name: 'Parcel — Ember Isle',   tier: 1, reward: 250,
    drop: { x: 480, z: 620 }, label: 'TURTLE BACK STRIP' },
  { id: 'medicine', name: 'Medicine — Widow\'s Cone', tier: 2, reward: 500,
    drop: { x: -560, z: 540 }, label: 'WIDOW STRIP' },
  { id: 'beacon',  name: 'Rescue Beacon — North Vent', tier: 3, reward: 900,
    drop: { x: 180, z: -900 }, label: 'NORTH VENT STRIP' },
  { id: 'crystals', name: 'Ember Crystals — Lantern Reef', tier: 4, reward: 700,
    drop: { x: 980, z: 240 }, label: 'LANTERN STRIP' },
  { id: 'mail',  name: 'Sunset Mail — Last Light', tier: 5, reward: 1100,
    drop: { x: 60, z: 1080 }, label: 'LAST LIGHT STRIP' },
];

function createState() {
  return {
    phase: 'title',           // title | playing | crashed | outoffuel | sunset | complete
    time: 0,
    timeLeft: WORLD.sunsetSeconds,
    score: 0,
    combo: 0,
    bestCombo: 0,
    gatesPassed: 0,
    nextGate: 0,
    contractIndex: 0,
    contractsDone: 0,
    dropsDone: 0,
    plane: {
      x: 0, y: 90, z: 320,
      heading: Math.PI,        // facing -z toward the first gates
      pitch: 0,
      roll: 0,
      speed: 42,
      throttle: 0.55,
    },
    fuel: WORLD.fuelMax,
    wind: { x: 0, z: 0 },
    ashWall: { x: -1100, speed: 14, width: 130 }, // moves +x across the map
    inAsh: false,
    // v2: Sunset Flare state. First flare 30s in, lasts 18s, then every 45s.
    flare: { active: false, timer: 0, nextIn: FLARE.firstIn, sweep: -1200 },
    // v3: Ember Gale state + Beacon Spire state + Delivery Streak.
    // Gale: first gust 40s in, blows 10s, then every 40s.
    gale: { active: false, timer: 0, nextIn: GALE.firstIn },
    beacon: { angle: 0, sweep: 0, claimedSweep: -1 },
    streak: 0,          // consecutive deliveries without missing a gate
    // v4: Ember Whale state + Ember Shards (10 booleans, false = uncollected).
    // Whale: first breach 50s in, visible arc 12s, then every 50s.
    whale: { active: false, timer: 0, nextIn: WHALE.firstIn, arc: 0, claimed: false, boostTimer: 0 },
    shards: SHARDS.map(() => false),
    // v5: Golden Hour Finale + Courier's Log counters. The finale stays
    // inert until the 5th (final) drop — finale.active is the only switch.
    finale: { active: false, done: false, nextGolden: 0, goldenPassed: 0, eruption: 0 },
    counters: { flareGates: 0, beaconBonuses: 0, galesSurvived: 0, whaleBlessings: 0 },
    bestStreak: 0, // best consecutive-delivery streak reached this run
    gateNear: false,    // plane is close to the next gate but not through it
    message: 'Harbor Control: Mara, sunset in 5:00. Gates are lit — fly safe.',
    messageTimer: 0,
    events: [],               // human-readable log for the HUD feed
  };
}

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function dist3(ax, ay, az, bx, by, bz) {
  const dx = ax - bx, dy = ay - by, dz = az - bz;
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

function windAt(time) {
  // Gusty crosswind that slowly swings direction; deterministic.
  const a = 0.6 * Math.sin(time * 0.05) + 0.4 * Math.sin(time * 0.13 + 1.7);
  const strength = 6 + 4 * Math.sin(time * 0.021 + 0.5);
  return { x: Math.cos(a) * strength, z: Math.sin(a) * strength };
}

function gateScore(combo, flareOn) {
  // Gate chain combo: each consecutive gate multiplies the payout.
  // v2: Sunset Flare doubles gate points while active.
  return 100 * (1 + combo) * (flareOn ? 2 : 1);
}

function updateFlare(state, dt) {
  const f = state.flare;
  if (!f) return;
  if (f.active) {
    f.timer -= dt;
    f.sweep += (2400 / FLARE.duration) * dt;
    if (f.timer <= 0) {
      f.active = false; f.timer = 0; f.nextIn = FLARE.cooldown; f.sweep = -1200;
      state.events.push('Sunset Flare faded — gate points back to normal.');
    }
  } else {
    f.nextIn -= dt;
    if (f.nextIn <= 0) {
      f.active = true; f.timer = FLARE.duration; f.sweep = -1200;
      state.message = '☀ SUNSET FLARE! Gate points DOUBLED for 18s!';
      state.messageTimer = 4;
      state.events.push('SUNSET FLARE swept in — gate points DOUBLED!');
    }
  }
}

// v3: Ember Gale cycle — same shape as the Flare, own timer.
function updateGale(state, dt) {
  const g = state.gale;
  if (!g) return;
  if (g.active) {
    g.timer -= dt;
    if (g.timer <= 0) {
      g.active = false; g.timer = 0; g.nextIn = GALE.cooldown;
      // v5: a finished gust counts as survived in the Courier's Log.
      if (state.counters) state.counters.galesSurvived += 1;
      state.events.push('Ember Gale passed — the air steadies again.');
    }
  } else {
    g.nextIn -= dt;
    if (g.nextIn <= 0) {
      g.active = true; g.timer = GALE.duration;
      state.message = '🌪 EMBER GALE — HOLD YOUR LINE!';
      state.messageTimer = 4;
      state.events.push('EMBER GALE swept in — ash wind shoving the plane sideways!');
    }
  }
}

// v3: Beacon beam sweeps once per BEACON.period seconds. Flying through
// the beam while it passes scores +25, at most once per sweep.
function updateBeacon(state) {
  const b = state.beacon;
  if (!b) return;
  b.angle = beaconAngleAt(state.time);
  b.sweep = Math.floor(state.time / BEACON.period);
  if (b.claimedSweep !== b.sweep && beaconInBeam(state)) {
    b.claimedSweep = b.sweep;
    state.score += BEACON.bonus;
    // v5: count the bonus for the Courier's Log.
    if (state.counters) state.counters.beaconBonuses += 1;
    state.message = '🔦 BEACON BONUS! Flew the Spire beam  +' + BEACON.bonus;
    state.messageTimer = 3;
    state.events.push(state.message);
  }
}

// v4: Ember Whale breach cycle — same shape as Flare/Gale, own timer.
// While breaching, the arc advances 0 -> 1 across the sky; flying
// through the golden wake-ring scores +50 once per breach and grants a
// 6s speed boost (x1.35 on target speed).
function updateWhale(state, dt) {
  const w = state.whale;
  if (!w) return;
  if (w.active) {
    w.timer -= dt;
    w.arc = 1 - Math.max(0, w.timer) / WHALE.duration;
    if (w.timer <= 0) {
      w.active = false; w.timer = 0; w.nextIn = WHALE.cooldown; w.arc = 0;
      state.events.push('The Ember Whale dove back into the ash clouds.');
    }
  } else {
    w.nextIn -= dt;
    if (w.nextIn <= 0) {
      w.active = true; w.timer = WHALE.duration; w.arc = 0; w.claimed = false;
      state.message = '🐋 EMBER WHALE! Fly through its golden wake for +50!';
      state.messageTimer = 4;
      state.events.push('EMBER WHALE breached the sky — its golden wake glows!');
    }
  }
  if (w.active && !w.claimed && whaleInWake(state)) {
    w.claimed = true;
    w.boostTimer = WHALE.boostSeconds;
    state.score += WHALE.bonus;
    // v5: count the blessing for the Courier's Log.
    if (state.counters) state.counters.whaleBlessings += 1;
    state.message = '🐋 WHALE BLESSING! +' + WHALE.bonus + '  Speed boost 6s!';
    state.messageTimer = 3.5;
    state.events.push(state.message);
  }
  if (w.boostTimer > 0) w.boostTimer -= dt;
}

// v4: Ember Shards — fly within 40m of a shard to collect it (+15).
// All 10 earns the EMBER MASTER badge.
function updateShards(state) {
  if (!state.shards) return;
  const p = state.plane;
  for (let i = 0; i < SHARDS.length; i++) {
    if (state.shards[i]) continue;
    const s = SHARDS[i];
    if (dist3(p.x, p.y, p.z, s.x, s.y, s.z) < SHARD_RADIUS) {
      state.shards[i] = true;
      state.score += SHARD_VALUE;
      const n = shardsTaken(state);
      state.message = '◆ EMBER SHARD +' + SHARD_VALUE + '  (' + n + '/10)' +
        (n >= SHARDS.length ? '  ★ EMBER MASTER!' : '');
      state.messageTimer = 3;
      state.events.push(state.message);
      if (n >= SHARDS.length) {
        state.events.push('EMBER MASTER — all 10 Ember Shards collected!');
      }
    }
  }
}

// v5: Golden Hour Finale — the volcano erupts (eruption timer runs
// while the finale is live) and the golden corridor pays out gate by
// gate. Flying through all 5 earns SUNSET LEGEND and ends the run.
function updateFinale(state, dt) {
  const f = state.finale;
  if (!f || !f.active || f.done) return;
  f.eruption += dt; // eruption state: >0 for the whole finale
  if (f.nextGolden >= GOLDEN_GATES.length) return;
  const g = GOLDEN_GATES[f.nextGolden];
  const p = state.plane;
  if (dist3(p.x, p.y, p.z, g.x, g.y, g.z) < GOLDEN_RADIUS) {
    const mult = streakMult(state);
    const paid = goldenGateScore(f.nextGolden, mult);
    state.score += paid;
    f.goldenPassed += 1;
    f.nextGolden += 1;
    state.message = '🌅 GOLDEN GATE ' + f.goldenPassed + '/5! +' + paid +
      (mult > 1 ? '  STREAK x' + mult + '!' : '');
    state.messageTimer = 3.5;
    state.events.push(state.message);
    if (f.goldenPassed >= GOLDEN_GATES.length) {
      f.done = true;
      f.active = false;
      state.phase = 'complete';
      state.message = '🌅 SUNSET LEGEND! All 5 Golden Gates flown!';
      state.events.push(state.message);
      state.events.push('All 5 Golden Gates flown — Mara Vela is a SUNSET LEGEND. Harbor Control salutes you.');
    }
  }
}

function update(state, input, dt) {
  if (state.phase !== 'playing') return state;
  if (dt <= 0) return state;
  dt = Math.min(dt, 0.05);
  const p = state.plane;
  state.time += dt;
  state.timeLeft = Math.max(0, state.timeLeft - dt);

  // --- v2: Sunset Flare cycle ---
  updateFlare(state, dt);

  // --- v3: Ember Gale cycle + Beacon beam sweep ---
  updateGale(state, dt);
  updateBeacon(state);

  // --- v4: Ember Whale breach + Ember Shards collection ---
  updateWhale(state, dt);
  updateShards(state);

  // --- v5: Golden Hour Finale (only live after the 5th drop) ---
  updateFinale(state, dt);
  if (state.phase !== 'playing') return state;

  // --- wind & The Ash Wall ---
  state.wind = windAt(state.time);
  state.ashWall.x += state.ashWall.speed * dt;
  if (state.ashWall.x > 1300) state.ashWall.x = -1300; // wall sweeps, then returns
  state.inAsh = Math.abs(p.x - state.ashWall.x) < state.ashWall.width / 2;

  // --- throttle / speed ---
  if (input.throttleUp) p.throttle = clamp(p.throttle + dt * 0.45, 0, 1);
  if (input.throttleDown) p.throttle = clamp(p.throttle - dt * 0.45, 0, 1);
  const targetSpeedBase = WORLD.minSpeed + p.throttle * (WORLD.maxSpeed - WORLD.minSpeed);
  // v4: Whale Blessing speed boost — x1.35 while the boost timer runs.
  const targetSpeed = (state.whale && state.whale.boostTimer > 0)
    ? targetSpeedBase * WHALE.boost : targetSpeedBase;
  p.speed += (targetSpeed - p.speed) * Math.min(1, dt * 0.9);

  // --- steering: yaw, pitch, roll ---
  const yawRate = 0.85, pitchRate = 0.55;
  if (input.left)  { p.heading += yawRate * dt; p.roll = clamp(p.roll + dt * 2.2, -0.9, 0.9); }
  if (input.right) { p.heading -= yawRate * dt; p.roll = clamp(p.roll - dt * 2.2, -0.9, 0.9); }
  if (!input.left && !input.right) p.roll += (0 - p.roll) * Math.min(1, dt * 3);
  if (input.up)   p.pitch = clamp(p.pitch + pitchRate * dt, -0.45, 0.45);
  if (input.down) p.pitch = clamp(p.pitch - pitchRate * dt, -0.45, 0.45);
  if (!input.up && !input.down) p.pitch += (0 - p.pitch) * Math.min(1, dt * 1.2);

  // --- move: forward + wind push; ash wall drags the plane sideways ---
  const fx = Math.sin(p.heading) * Math.cos(p.pitch);
  const fy = Math.sin(p.pitch);
  const fz = Math.cos(p.heading) * Math.cos(p.pitch);
  p.x += (fx * p.speed + state.wind.x) * dt;
  p.y += fy * p.speed * dt;
  p.z += (fz * p.speed + state.wind.z) * dt;
  if (state.inAsh) { p.x += 9 * dt; p.y -= 2.5 * dt; }
  // v3: Ember Gale shoves the plane sideways while it blows — a real
  // lateral push on top of the normal wind, so the pilot must correct.
  if (galeActive(state)) { p.x += GALE.pushX * dt; p.z += GALE.pushZ * dt; }
  p.x = clamp(p.x, -WORLD.size / 2, WORLD.size / 2);
  p.z = clamp(p.z, -WORLD.size / 2, WORLD.size / 2);
  p.y = clamp(p.y, 12, WORLD.maxAlt);

  // --- fuel ---
  const drain = WORLD.fuelDrain * (0.35 + p.throttle) * dt * (state.inAsh ? 1.6 : 1);
  state.fuel = Math.max(0, state.fuel - drain);
  if (state.fuel <= 0) {
    state.phase = 'outoffuel';
    state.events.push('Fuel exhausted — Mara glides down over the sea.');
    return state;
  }

  // --- gates ---
  if (state.nextGate < GATES.length) {
    const g = GATES[state.nextGate];
    const gateDist = dist3(p.x, p.y, p.z, g.x, g.y, g.z);
    // v3: gate miss — the plane brushed past the next gate (inside 90m
    // but outside the ring) and then flew away (>140m). The delivery
    // streak resets to x1. Flying straight through the ring clears it.
    if (gateDist < 90 && gateDist >= WORLD.ringRadius) state.gateNear = true;
    else if (state.gateNear && gateDist > 140) {
      state.gateNear = false;
      if (state.streak > 0) {
        state.streak = 0;
        state.message = 'Gate missed — delivery streak reset to x1.';
        state.messageTimer = 3;
        state.events.push(state.message);
      }
    }
    if (gateDist < WORLD.ringRadius) {
      const flareOn = flareActive(state);
      const pts = gateScore(state.combo, flareOn);
      // v5: a gate cleared under the flare counts in the Courier's Log.
      if (flareOn && state.counters) state.counters.flareGates += 1;
      state.score += pts;
      state.combo += 1;
      state.bestCombo = Math.max(state.bestCombo, state.combo);
      state.gatesPassed += 1;
      state.nextGate += 1;
      state.gateNear = false;
      if (g.refuel) {
        state.fuel = Math.min(WORLD.fuelMax, state.fuel + WORLD.fuelRefuel);
        state.events.push('Refuel ring! +' + WORLD.fuelRefuel + ' fuel.');
      }
      state.message = 'Gate ' + state.gatesPassed + '/9 cleared! +' + pts +
        (state.combo > 1 ? '  COMBO x' + state.combo : '') +
        (flareOn ? '  ☀ FLARE x2!' : '');
      state.messageTimer = 3;
      state.events.push(state.message);
      if (state.nextGate >= GATES.length) {
        state.events.push('All 9 storm gates cleared — the sky is yours, Mara.');
      }
    }
  }

  // --- cargo drop ---
  if (input.drop && state.contractIndex < CONTRACTS.length) {
    const c = CONTRACTS[state.contractIndex];
    const d = Math.sqrt((p.x - c.drop.x) ** 2 + (p.z - c.drop.z) ** 2);
    const lowEnough = p.y < terrainHeight(c.drop.x, c.drop.z) + 130;
    if (d < WORLD.dropRadius && lowEnough) {
      // v3: Delivery Streak — each consecutive delivery (no missed gate
      // since the last one) raises the multiplier x1 -> x2 -> x3, and the
      // drop reward is multiplied by it. The popup shows the streak.
      state.streak = (state.streak || 0) + 1;
      state.bestStreak = Math.max(state.bestStreak || 0, state.streak);
      const mult = streakMult(state);
      const paid = c.reward * mult;
      state.score += paid;
      state.contractsDone += 1;
      state.dropsDone += 1;
      state.contractIndex += 1;
      state.message = 'Cargo delivered: ' + c.name + '  +' + paid +
        (mult > 1 ? '  STREAK x' + mult + '!' : '  STREAK x1');
      state.messageTimer = 3.5;
      state.events.push(state.message);
      if (state.contractIndex >= CONTRACTS.length) {
        // v5: the 5th (final) drop does NOT end the run — it opens the
        // Golden Hour Finale: golden corridor, volcano eruption, sun dip.
        state.finale.active = true;
        state.finale.nextGolden = 0;
        state.finale.goldenPassed = 0;
        state.finale.eruption = 0.001;
        state.message = '🌅 THE FINAL DELIVERY — FLY THE GOLDEN GATES!';
        state.messageTimer = 5;
        state.events.push(state.message);
        state.events.push('The volcano erupts — ember rain falls as the sun dips. Fly the 5 Golden Gates!');
        return state;
      }
    } else {
      state.message = 'Drop missed — fly low over the lit strip (' + c.label + ').';
      state.messageTimer = 2.5;
    }
  }

  // --- crash into terrain / sea ---
  const ground = terrainHeight(p.x, p.z);
  if (p.y <= ground + WORLD.crashMargin) {
    state.phase = 'crashed';
    state.combo = 0;
    state.streak = 0; // v3: a crash also ends the delivery streak
    state.events.push('Mara clipped the terrain near ' + nearestIslandName(p.x, p.z) + '.');
    return state;
  }

  // --- sunset deadline ---
  if (state.timeLeft <= 0) {
    state.phase = 'sunset';
    state.events.push('The sun set over the archipelago. Score kept: ' + state.score + '.');
    return state;
  }

  if (state.messageTimer > 0) state.messageTimer -= dt;
  return state;
}

function nearestIslandName(x, z) {
  let best = ISLANDS[0], bd = Infinity;
  for (const isl of ISLANDS) {
    const d = (x - isl.x) ** 2 + (z - isl.z) ** 2;
    if (d < bd) { bd = d; best = isl; }
  }
  const names = ['Ember Isle', 'Cinder Peak', 'Ashfall Rock', 'Turtle Back',
    "Widow's Cone", 'Lantern Reef', 'Gull Spire', 'North Vent',
    'South Shoal', 'Far Cinder', 'Pale Tooth', 'Last Light'];
  return names[ISLANDS.indexOf(best)] || 'the islands';
}

function headingDegrees(state) {
  let deg = (-state.plane.heading * 180 / Math.PI) % 360;
  if (deg < 0) deg += 360;
  return Math.round(deg);
}

function formatTime(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
}

function activeContract(state) {
  return state.contractIndex < CONTRACTS.length
    ? CONTRACTS[state.contractIndex] : null;
}

// Fraction of the sunset already burned (0..1) — drives the sky gradient
// and the HUD sunset bar. 1.0 means the sun has touched the sea.
function sunsetProgress(state) {
  return 1 - state.timeLeft / WORLD.sunsetSeconds;
}

// Restart a fresh run from the same title screen state.
function resetRun(state) {
  const fresh = createState();
  fresh.phase = 'playing';
  return fresh;
}

// One-line score breakdown for the end screen / HUD feed.
function scoreBreakdown(state) {
  return 'Gates ' + state.gatesPassed + '/9  ·  Drops ' + state.dropsDone +
    '/' + CONTRACTS.length + '  ·  Best combo x' + state.bestCombo +
    '  ·  Best streak x' + streakMult({ streak: state.bestStreak || 0 }) +
    '  ·  Shards ' + shardsTaken(state) + '/10' +
    (emberMaster(state) ? '  ·  ★ EMBER MASTER' : '') +
    '  ·  Golden Gates ' + (state.finale ? state.finale.goldenPassed : 0) + '/5' +
    (sunsetLegend(state) ? '  ·  🌅 SUNSET LEGEND' : '') +
    '  ·  Rank ' + finalRank(state) + '  ·  Score ' + state.score;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    WORLD, ISLANDS, GATES, CONTRACTS, FLARE, HARBOR_RANKS,
    GALE, BEACON,
    WHALE, SHARDS, SHARD_VALUE, SHARD_RADIUS,
    GOLDEN_GATES, GOLDEN_PAYOUTS, GOLDEN_RADIUS,
    createState, update, terrainHeight, windAt, gateScore,
    headingDegrees, formatTime, activeContract, nearestIslandName, clamp,
    sunsetProgress, resetRun, scoreBreakdown, harborRank, flareActive, updateFlare,
    galeActive, updateGale, streakMult, beaconAngleAt, beaconInBeam, updateBeacon,
    whaleActive, whalePos, whaleInWake, updateWhale, updateShards,
    shardsTaken, emberMaster,
    finaleActive, goldenGateScore, sunsetLegend, finalRank, courierLog, updateFinale,
  };
}
if (typeof window !== 'undefined') window.EmberCore = {
  WORLD, ISLANDS, GATES, CONTRACTS, FLARE, HARBOR_RANKS,
  GALE, BEACON,
  WHALE, SHARDS, SHARD_VALUE, SHARD_RADIUS,
  GOLDEN_GATES, GOLDEN_PAYOUTS, GOLDEN_RADIUS,
  createState, update, terrainHeight, windAt, gateScore,
  headingDegrees, formatTime, activeContract, nearestIslandName, clamp,
  sunsetProgress, resetRun, scoreBreakdown, harborRank, flareActive, updateFlare,
  galeActive, updateGale, streakMult, beaconAngleAt, beaconInBeam, updateBeacon,
  whaleActive, whalePos, whaleInWake, updateWhale, updateShards,
  shardsTaken, emberMaster,
  finaleActive, goldenGateScore, sunsetLegend, finalRank, courierLog, updateFinale,
};
