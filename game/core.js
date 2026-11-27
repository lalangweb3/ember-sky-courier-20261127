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

// 3 cargo contracts, tiered: parcel -> medicine -> rescue beacon.
const CONTRACTS = [
  { id: 'parcel',  name: 'Parcel — Ember Isle',   tier: 1, reward: 250,
    drop: { x: 480, z: 620 }, label: 'TURTLE BACK STRIP' },
  { id: 'medicine', name: 'Medicine — Widow\'s Cone', tier: 2, reward: 500,
    drop: { x: -560, z: 540 }, label: 'WIDOW STRIP' },
  { id: 'beacon',  name: 'Rescue Beacon — North Vent', tier: 3, reward: 900,
    drop: { x: 180, z: -900 }, label: 'NORTH VENT STRIP' },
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

function update(state, input, dt) {
  if (state.phase !== 'playing') return state;
  if (dt <= 0) return state;
  dt = Math.min(dt, 0.05);
  const p = state.plane;
  state.time += dt;
  state.timeLeft = Math.max(0, state.timeLeft - dt);

  // --- v2: Sunset Flare cycle ---
  updateFlare(state, dt);

  // --- wind & The Ash Wall ---
  state.wind = windAt(state.time);
  state.ashWall.x += state.ashWall.speed * dt;
  if (state.ashWall.x > 1300) state.ashWall.x = -1300; // wall sweeps, then returns
  state.inAsh = Math.abs(p.x - state.ashWall.x) < state.ashWall.width / 2;

  // --- throttle / speed ---
  if (input.throttleUp) p.throttle = clamp(p.throttle + dt * 0.45, 0, 1);
  if (input.throttleDown) p.throttle = clamp(p.throttle - dt * 0.45, 0, 1);
  const targetSpeed = WORLD.minSpeed + p.throttle * (WORLD.maxSpeed - WORLD.minSpeed);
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
    if (dist3(p.x, p.y, p.z, g.x, g.y, g.z) < WORLD.ringRadius) {
      const flareOn = flareActive(state);
      const pts = gateScore(state.combo, flareOn);
      state.score += pts;
      state.combo += 1;
      state.bestCombo = Math.max(state.bestCombo, state.combo);
      state.gatesPassed += 1;
      state.nextGate += 1;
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
      state.score += c.reward;
      state.contractsDone += 1;
      state.dropsDone += 1;
      state.contractIndex += 1;
      state.message = 'Cargo delivered: ' + c.name + '  +' + c.reward;
      state.messageTimer = 3.5;
      state.events.push(state.message);
      if (state.contractIndex >= CONTRACTS.length) {
        state.phase = 'complete';
        state.events.push('All contracts delivered before sunset. Harbor Control salutes you, Mara Vela.');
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
    '/3  ·  Best combo x' + state.bestCombo + '  ·  Rank ' + harborRank(state) +
    '  ·  Score ' + state.score;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    WORLD, ISLANDS, GATES, CONTRACTS, FLARE, HARBOR_RANKS,
    createState, update, terrainHeight, windAt, gateScore,
    headingDegrees, formatTime, activeContract, nearestIslandName, clamp,
    sunsetProgress, resetRun, scoreBreakdown, harborRank, flareActive, updateFlare,
  };
}
if (typeof window !== 'undefined') window.EmberCore = {
  WORLD, ISLANDS, GATES, CONTRACTS, FLARE, HARBOR_RANKS,
  createState, update, terrainHeight, windAt, gateScore,
  headingDegrees, formatTime, activeContract, nearestIslandName, clamp,
  sunsetProgress, resetRun, scoreBreakdown, harborRank, flareActive, updateFlare,
};
