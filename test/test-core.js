// EMBER SKY COURIER — Node tests for game/core.js (pure logic).
// Run: node test/test-core.js   (exit 0 = PASS)
'use strict';
const C = require('../game/core.js');

let passed = 0, failed = 0;
function check(name, cond) {
  if (cond) { passed++; console.log('  PASS ' + name); }
  else { failed++; console.log('  FAIL ' + name); }
}
function approx(a, b, eps) { return Math.abs(a - b) <= eps; }

const S = () => { const s = C.createState(); s.phase = 'playing'; return s; };

// --- terrain ---
check('terrain: sea level is 0 far from islands', C.terrainHeight(0, -1400) === 0 || C.terrainHeight(0, -1400) < 12);
check('terrain: Cinder Peak is high', C.terrainHeight(620, -380) > 150);
check('terrain: deterministic', C.terrainHeight(123, -456) === C.terrainHeight(123, -456));
check('terrain: 12 islands defined', C.ISLANDS.length === 12);

// --- gates & scoring ---
check('gates: 9 in the chain', C.GATES.length === 9);
check('gateScore: combo multiplies', C.gateScore(0) === 100 && C.gateScore(2) === 300 && C.gateScore(4) === 500);
{
  const s = S();
  const g = C.GATES[0];
  s.plane.x = g.x; s.plane.y = g.y; s.plane.z = g.z;
  C.update(s, {}, 0.016);
  check('gate: flying through ring 1 scores +100', s.score === 100 && s.gatesPassed === 1 && s.nextGate === 1);
  check('gate: combo increments', s.combo === 1);
  const g2 = C.GATES[1];
  s.plane.x = g2.x; s.plane.y = g2.y; s.plane.z = g2.z;
  C.update(s, {}, 0.016);
  check('gate: ring 2 pays combo price 200', s.score === 300 && s.combo === 2);
}
{
  // Refuel ring (gate 3, index 2) restores fuel.
  const s = S();
  s.fuel = 20; s.nextGate = 2; s.gatesPassed = 2;
  const g = C.GATES[2];
  s.plane.x = g.x; s.plane.y = g.y; s.plane.z = g.z;
  C.update(s, {}, 0.016);
  check('gate: refuel ring restores fuel', s.fuel > 20 && s.fuel <= 100);
}

// --- fuel ---
{
  const s = S();
  s.plane.throttle = 1;
  const f0 = s.fuel;
  for (let i = 0; i < 60; i++) C.update(s, {}, 0.016);
  check('fuel: full throttle drains fuel', s.fuel < f0);
  const s2 = S();
  s2.fuel = 0.01; s2.plane.throttle = 1; s2.plane.y = 200;
  C.update(s2, {}, 0.5);
  check('fuel: empty tank ends the run outoffuel', s2.phase === 'outoffuel');
}

// --- contracts / cargo drop ---
check('contracts: 5 tiers parcel->medicine->beacon->crystals->mail (v5)',
  C.CONTRACTS.length === 5 && C.CONTRACTS[0].id === 'parcel' && C.CONTRACTS[2].id === 'beacon' &&
  C.CONTRACTS[3].id === 'crystals' && C.CONTRACTS[4].id === 'mail');
{
  const s = S();
  const c = C.CONTRACTS[0];
  s.plane.x = c.drop.x; s.plane.z = c.drop.z;
  s.plane.y = C.terrainHeight(c.drop.x, c.drop.z) + 40;
  C.update(s, { drop: true }, 0.016);
  check('drop: on-strip low drop delivers parcel +250', s.score === 250 && s.contractsDone === 1);
  check('drop: next contract is medicine', C.activeContract(s).id === 'medicine');
}
{
  const s = S();
  s.plane.x = 0; s.plane.z = 0; s.plane.y = 200; // nowhere near the strip
  C.update(s, { drop: true }, 0.016);
  check('drop: off-strip drop scores nothing', s.score === 0 && s.contractsDone === 0);
}

// --- wind & ash wall ---
{
  const w1 = C.windAt(10), w2 = C.windAt(10);
  check('wind: deterministic at same time', w1.x === w2.x && w1.z === w2.z);
  const s = S();
  const x0 = s.plane.x;
  C.update(s, {}, 1); // dt clamped to 0.05 inside update; wall still moves
  check('ash wall: moves over time', s.ashWall.x > -1100);
  check('ash wall: inAsh flag is boolean', typeof s.inAsh === 'boolean');
}

// --- crash & sunset ---
{
  const s = S();
  s.plane.x = 620; s.plane.z = -380; s.plane.y = 30; // inside Cinder Peak
  C.update(s, {}, 0.016);
  check('crash: flying into a volcano ends the run', s.phase === 'crashed');
}
{
  const s = S();
  s.timeLeft = 0.01; s.plane.y = 200;
  C.update(s, {}, 0.016);
  check('sunset: timer expiry ends the run', s.phase === 'sunset');
}
{
  const s = S();
  check('sunsetProgress: starts at 0', C.sunsetProgress(s) === 0);
  s.timeLeft = 150;
  check('sunsetProgress: halfway at 150s left', approx(C.sunsetProgress(s), 0.5, 0.001));
}

// --- helpers ---
check('heading: north is 0/360', C.headingDegrees({ plane: { heading: 0 } }) === 0);
check('formatTime: 5:00 at start', C.formatTime(300) === '5:00');
check('formatTime: 0:07 near the end', C.formatTime(7) === '0:07');
check('scoreBreakdown: mentions gates and score', C.scoreBreakdown(S()).includes('Gates 0/9'));
{
  const s = S(); s.score = 999; s.phase = 'crashed';
  const r = C.resetRun(s);
  check('resetRun: fresh playing state', r.phase === 'playing' && r.score === 0 && r.fuel === 100);
}

// --- v2: Sunset Flare ---
check('flare: inactive at start, first flare in 30s',
  C.flareActive(S()) === false && S().flare.nextIn === 30);
check('flare: activates after countdown and sweeps across the map', (() => {
  const s = S(); s.flare.nextIn = 0.01;
  C.update(s, {}, 0.016);
  const swept = s.flare.sweep;
  C.update(s, {}, 0.016);
  return s.flare.active === true && s.flare.sweep > swept;
})());
check('flare: gate points double while active',
  C.gateScore(1, true) === 400 && C.gateScore(1, false) === 200 && C.gateScore(0, true) === 200);
{
  const s = S(); s.flare.active = true; s.flare.timer = 10;
  const g = C.GATES[0];
  s.plane.x = g.x; s.plane.y = g.y; s.plane.z = g.z;
  C.update(s, {}, 0.016);
  check('flare: flying a gate during the flare scores +200 (x2)', s.score === 200 && s.message.includes('FLARE'));
}
check('flare: ends after its duration and schedules the next one', (() => {
  const s = S(); s.flare.active = true; s.flare.timer = 0.01; s.flare.nextIn = 0;
  C.update(s, {}, 0.016);
  return s.flare.active === false && s.flare.nextIn === C.FLARE.cooldown;
})());

// --- v2: Harbor Rank ---
check('rank: Rookie at 0 deliveries, Sky Runner at 1, Ember Ace at 2+',
  C.harborRank(S()) === 'Rookie' &&
  C.harborRank({ contractsDone: 1 }) === 'Sky Runner' &&
  C.harborRank({ contractsDone: 2 }) === 'Ember Ace' &&
  C.harborRank({ contractsDone: 3 }) === 'Ember Ace');
{
  const s = S();
  const c = C.CONTRACTS[0];
  s.plane.x = c.drop.x; s.plane.z = c.drop.z;
  s.plane.y = C.terrainHeight(c.drop.x, c.drop.z) + 40;
  C.update(s, { drop: true }, 0.016);
  check('rank: first delivery promotes Rookie to Sky Runner', C.harborRank(s) === 'Sky Runner');
  check('rank: score breakdown names the rank', C.scoreBreakdown(s).includes('Sky Runner'));
}

// --- v3: Ember Gale ---
check('gale: inactive at start, first gust in 40s, blows 10s, every 40s',
  C.galeActive(S()) === false && S().gale.nextIn === 40 &&
  C.GALE.firstIn === 40 && C.GALE.duration === 10 && C.GALE.cooldown === 40);
check('gale: activates after countdown', (() => {
  const s = S(); s.gale.nextIn = 0.01;
  C.update(s, {}, 0.016);
  return s.gale.active === true && s.gale.timer > 0;
})());
check('gale: ends after its duration and schedules the next one', (() => {
  const s = S(); s.gale.active = true; s.gale.timer = 0.01; s.gale.nextIn = 0;
  C.update(s, {}, 0.016);
  return s.gale.active === false && s.gale.nextIn === C.GALE.cooldown;
})());
check('gale: pushes the plane sideways vs calm air', (() => {
  const run = (galeOn) => {
    const s = S();
    s.plane.x = 0; s.plane.z = 0; s.plane.y = 200; s.plane.heading = 0;
    s.plane.throttle = 0.55; s.plane.speed = 42;
    s.gale.active = galeOn; s.gale.timer = 5;
    for (let i = 0; i < 60; i++) C.update(s, {}, 0.016);
    return { x: s.plane.x, z: s.plane.z };
  };
  const calm = run(false), gust = run(true);
  // Same wind, same heading — the gale's lateral push must show up.
  return (gust.x - calm.x) > 8 && (gust.z - calm.z) > 4;
})());

// --- v3: Beacon Spire ---
check('beacon: beam angle advances with time, one sweep per 12s',
  C.beaconAngleAt(0) === 0 && approx(C.beaconAngleAt(6), Math.PI, 0.001) &&
  approx(C.beaconAngleAt(12), 0, 0.001) && C.BEACON.period === 12 &&
  C.BEACON.bonus === 25);
check('beacon: flying through the beam scores +25 once per sweep', (() => {
  const s = S();
  // Beam angle pi/2 points along +x; park the plane on that bearing.
  s.time = 3.0; // angle = 3 * 2pi / 12 = pi/2
  s.plane.x = 200; s.plane.z = 0; s.plane.y = 200;
  s.plane.heading = 0; s.plane.throttle = 0.55;
  C.update(s, {}, 0.016);
  const first = s.score;
  C.update(s, {}, 0.016);
  const second = s.score;
  return first === 25 && second === 25;
})());
check('beacon: bonus fires again on the next sweep', (() => {
  const s = S();
  s.time = 3.0;
  s.plane.x = 200; s.plane.z = 0; s.plane.y = 200;
  C.update(s, {}, 0.016);
  s.time = 15.0; // next sweep, same bearing (angle pi/2 again)
  s.plane.x = 200; s.plane.z = 0; s.plane.y = 200;
  C.update(s, {}, 0.016);
  return s.score === 50;
})());
check('beacon: plane off the beam scores nothing', (() => {
  const s = S();
  s.time = 3.0; // beam points +x, plane sits on -x
  s.plane.x = -200; s.plane.z = 0; s.plane.y = 200;
  C.update(s, {}, 0.016);
  return s.score === 0;
})());

// --- v3: Delivery Streak ---
check('streak: multiplier x1 -> x2 -> x3 with consecutive deliveries',
  C.streakMult({ streak: 0 }) === 1 && C.streakMult({ streak: 1 }) === 1 &&
  C.streakMult({ streak: 2 }) === 2 && C.streakMult({ streak: 3 }) === 3 &&
  C.streakMult({ streak: 9 }) === 3);
{
  const s = S();
  const drop = (idx) => {
    const c = C.CONTRACTS[idx];
    s.plane.x = c.drop.x; s.plane.z = c.drop.z;
    s.plane.y = C.terrainHeight(c.drop.x, c.drop.z) + 40;
    C.update(s, { drop: true }, 0.016);
  };
  drop(0);
  check('streak: 1st delivery pays x1 (250) and popup names the streak',
    s.score === 250 && s.streak === 1 && s.message.includes('STREAK x1'));
  drop(1);
  check('streak: 2nd delivery pays x2 (500 x 2 = 1000)',
    s.score === 1250 && s.streak === 2 && s.message.includes('STREAK x2'));
  drop(2);
  check('streak: 3rd delivery pays x3 (900 x 3 = 2700)',
    s.score === 3950 && s.streak === 3 && s.message.includes('STREAK x3'));
}
check('streak: missing a gate resets it to x1', (() => {
  const s = S();
  s.streak = 2;
  const g = C.GATES[0];
  // Brush past the gate: inside 90m but outside the 26m ring...
  s.plane.x = g.x + 60; s.plane.y = g.y; s.plane.z = g.z;
  C.update(s, {}, 0.016);
  if (s.streak !== 2) return false;
  // ...then fly away beyond 140m without ever clearing it.
  s.plane.x = g.x + 200; s.plane.z = g.z;
  C.update(s, {}, 0.016);
  return s.streak === 0 && s.message.includes('streak reset');
})());
check('streak: flying straight through a gate keeps the streak', (() => {
  const s = S();
  s.streak = 2;
  const g = C.GATES[0];
  s.plane.x = g.x; s.plane.y = g.y; s.plane.z = g.z;
  C.update(s, {}, 0.016);
  return s.streak === 2 && s.gatesPassed === 1;
})());

// --- v4: Ember Whale ---
check('whale: inactive at start, first breach in 50s, arc 12s, every 50s',
  C.whaleActive(S()) === false && S().whale.nextIn === 50 &&
  C.WHALE.firstIn === 50 && C.WHALE.duration === 12 && C.WHALE.cooldown === 50 &&
  C.WHALE.bonus === 50);
check('whale: activates after countdown and the arc advances', (() => {
  const s = S(); s.whale.nextIn = 0.01;
  C.update(s, {}, 0.016);
  const a0 = s.whale.arc;
  C.update(s, {}, 0.016);
  return s.whale.active === true && s.whale.arc > a0;
})());
check('whale: ends after its duration and schedules the next one', (() => {
  const s = S(); s.whale.active = true; s.whale.timer = 0.01; s.whale.nextIn = 0;
  C.update(s, {}, 0.016);
  return s.whale.active === false && s.whale.nextIn === C.WHALE.cooldown;
})());
check('whale: flying through the golden wake scores +50 once per breach', (() => {
  const s = S();
  // timer 11 -> arc ~0.083, wake near (-1049, ~292, -200).
  s.whale.active = true; s.whale.timer = 11;
  const wk = C.whalePos(s).wake;
  s.plane.x = wk.x; s.plane.y = wk.y; s.plane.z = wk.z;
  C.update(s, {}, 0.016);
  const first = s.score;
  C.update(s, {}, 0.016); // still in the wake, same breach
  return first === 50 && s.score === 50 && s.message.includes('WHALE BLESSING');
})());
check('whale: wake bonus fires again on the next breach', (() => {
  const s = S();
  s.whale.active = true; s.whale.timer = 11;
  const wk = C.whalePos(s).wake;
  s.plane.x = wk.x; s.plane.y = wk.y; s.plane.z = wk.z;
  C.update(s, {}, 0.016);
  if (s.score !== 50) return false;
  // End the breach, then trigger the next one with the plane on the new wake.
  s.whale.active = false; s.whale.nextIn = 0.01;
  s.plane.x = -1100; s.plane.y = 280; s.plane.z = -200; // wake at arc 0
  C.update(s, {}, 0.016);
  return s.score === 100;
})());
check('whale: plane far from the wake scores nothing', (() => {
  const s = S();
  s.whale.active = true; s.whale.timer = 6;
  s.plane.x = 0; s.plane.y = 200; s.plane.z = 0;
  C.update(s, {}, 0.016);
  return s.score === 0 && s.whale.claimed === false;
})());
check('whale: wake position sweeps west to east as the arc advances', (() => {
  const s = S();
  s.whale.active = true; s.whale.arc = 0.1;
  const x0 = C.whalePos(s).x;
  s.whale.arc = 0.9;
  const x1 = C.whalePos(s).x;
  return x0 < -800 && x1 > 800 && C.whalePos(s).y > 280;
})());
check('whale: Whale Blessing grants a speed boost', (() => {
  const run = (boost) => {
    const s = S();
    s.plane.x = 0; s.plane.z = 0; s.plane.y = 200; s.plane.heading = 0;
    s.plane.throttle = 0.55; s.plane.speed = 42;
    s.whale.boostTimer = boost ? 6 : 0;
    for (let i = 0; i < 60; i++) C.update(s, {}, 0.016);
    return s.plane.speed;
  };
  return run(true) - run(false) > 8;
})());

// --- v4: Ember Shards ---
check('shards: 10 along the route, none collected at start',
  C.SHARDS.length === 10 && C.shardsTaken(S()) === 0 && C.emberMaster(S()) === false);
check('shards: flying through one collects it for +15', (() => {
  const s = S();
  const sh = C.SHARDS[0];
  s.plane.x = sh.x; s.plane.y = sh.y; s.plane.z = sh.z;
  C.update(s, {}, 0.016);
  return s.score === 15 && s.shards[0] === true && C.shardsTaken(s) === 1 &&
    s.message.includes('EMBER SHARD') && s.message.includes('(1/10)');
})());
check('shards: the same shard cannot be collected twice', (() => {
  const s = S();
  const sh = C.SHARDS[0];
  s.plane.x = sh.x; s.plane.y = sh.y; s.plane.z = sh.z;
  C.update(s, {}, 0.016);
  C.update(s, {}, 0.016);
  return s.score === 15 && C.shardsTaken(s) === 1;
})());
check('shards: collecting all 10 pays 150 and earns EMBER MASTER', (() => {
  const s = S();
  for (let i = 0; i < C.SHARDS.length; i++) {
    const sh = C.SHARDS[i];
    s.plane.x = sh.x; s.plane.y = sh.y; s.plane.z = sh.z;
    C.update(s, {}, 0.016);
  }
  return s.score === 150 && C.shardsTaken(s) === 10 && C.emberMaster(s) === true &&
    s.message.includes('EMBER MASTER') &&
    C.scoreBreakdown(s).includes('Shards 10/10') &&
    C.scoreBreakdown(s).includes('EMBER MASTER');
})());
check('shards: score breakdown names the shard count mid-run', (() => {
  const s = S();
  s.shards[0] = true; s.shards[1] = true; s.shards[2] = true;
  return C.scoreBreakdown(s).includes('Shards 3/10') &&
    !C.scoreBreakdown(s).includes('EMBER MASTER');
})());

// --- v5: Golden Hour Finale ---
check('finale: 5 golden gates in a line toward the sunset, payouts escalate 100-300',
  C.GOLDEN_GATES.length === 5 && C.GOLDEN_PAYOUTS.join(',') === '100,150,200,250,300' &&
  C.GOLDEN_GATES[4].x < C.GOLDEN_GATES[0].x);
check('finale: golden gate score respects the streak multiplier',
  C.goldenGateScore(0, 1) === 100 && C.goldenGateScore(4, 1) === 300 &&
  C.goldenGateScore(0, 2) === 200 && C.goldenGateScore(4, 3) === 900);
check('finale: inactive at start, no eruption, no legend',
  C.finaleActive(S()) === false && S().finale.eruption === 0 && C.sunsetLegend(S()) === false &&
  C.finalRank(S()) === 'Rookie');
{
  // Delivering only 4 of 5 cargoes must NOT open the finale.
  const s = S();
  const drop = (idx) => {
    const c = C.CONTRACTS[idx];
    s.plane.x = c.drop.x; s.plane.z = c.drop.z;
    s.plane.y = C.terrainHeight(c.drop.x, c.drop.z) + 40;
    C.update(s, { drop: true }, 0.016);
  };
  drop(0); drop(1); drop(2); drop(3);
  check('finale: does NOT trigger before the 5th drop (4 drops in)',
    s.dropsDone === 4 && C.finaleActive(s) === false && s.phase === 'playing');
  drop(4);
  check('finale: triggers on the 5th drop — corridor opens, volcano erupts, run stays live',
    s.dropsDone === 5 && C.finaleActive(s) === true && s.finale.eruption > 0 &&
    s.phase === 'playing' && s.message.includes('FINAL DELIVERY'));
  check('finale: score after 5 streaked drops is 250+1000+2700+2100+3300',
    s.score === 250 + 1000 + 2700 + 2100 + 3300);
}
check('finale: flying the golden gates pays escalating bonuses', (() => {
  const s = S();
  s.finale.active = true; s.finale.eruption = 1;
  s.streak = 1; // x1 so payouts are the raw 100..300
  let total = 0;
  for (let i = 0; i < 5; i++) {
    const g = C.GOLDEN_GATES[i];
    s.plane.x = g.x; s.plane.y = g.y; s.plane.z = g.z;
    C.update(s, {}, 0.016);
    total += C.GOLDEN_PAYOUTS[i];
    if (s.score !== total) return false;
  }
  return s.finale.goldenPassed === 5;
})());
check('finale: streak multiplier applies to golden gates', (() => {
  const s = S();
  s.finale.active = true; s.finale.eruption = 1;
  s.streak = 3; // x3
  const g = C.GOLDEN_GATES[0];
  s.plane.x = g.x; s.plane.y = g.y; s.plane.z = g.z;
  C.update(s, {}, 0.016);
  return s.score === 300 && s.finale.goldenPassed === 1;
})());
check('finale: all 5 golden gates = SUNSET LEGEND and the run completes', (() => {
  const s = S();
  s.finale.active = true; s.finale.eruption = 1; s.dropsDone = 5;
  for (let i = 0; i < 5; i++) {
    const g = C.GOLDEN_GATES[i];
    s.plane.x = g.x; s.plane.y = g.y; s.plane.z = g.z;
    C.update(s, {}, 0.016);
  }
  return C.sunsetLegend(s) === true && C.finalRank(s) === 'Sunset Legend' &&
    s.phase === 'complete' && C.scoreBreakdown(s).includes('SUNSET LEGEND') &&
    C.scoreBreakdown(s).includes('Golden Gates 5/5');
})());
check('finale: volcano eruption state stays active while the finale lives', (() => {
  const s = S();
  s.finale.active = true; s.finale.eruption = 1;
  s.plane.x = 0; s.plane.y = 200; s.plane.z = 0; // far from any golden gate
  C.update(s, {}, 0.016);
  return s.finale.eruption > 1 && C.finaleActive(s) === true;
})());
check('finale: golden gates score nothing before the finale opens', (() => {
  const s = S(); // finale inactive
  const g = C.GOLDEN_GATES[0];
  s.plane.x = g.x; s.plane.y = g.y; s.plane.z = g.z;
  C.update(s, {}, 0.016);
  return s.score === 0 && s.finale.goldenPassed === 0;
})());

// --- v5: Courier's Log ---
check('log: tallies match the run', (() => {
  const s = S();
  s.gatesPassed = 7; s.dropsDone = 5; s.contractsDone = 5;
  s.bestStreak = 3; s.shards[0] = true; s.shards[1] = true;
  s.counters = { flareGates: 3, beaconBonuses: 2, galesSurvived: 2, whaleBlessings: 1 };
  s.finale.goldenPassed = 5; s.finale.done = true;
  const log = C.courierLog(s);
  return log.gates === '7/9' && log.flareBonuses === 3 && log.drops === '5/5' &&
    log.bestStreak === 'x3' && log.shards === '2/10' && log.whaleBlessings === 1 &&
    log.beaconBonuses === 2 && log.galesSurvived === 2 &&
    log.goldenGates === '5/5' && log.rank === 'Sunset Legend' && log.legend === true;
})());
check('log: rank is Ember Ace without the finale, Sunset Legend with it',
  C.courierLog({ gatesPassed: 0, dropsDone: 2, contractsDone: 2, bestStreak: 0,
    shards: [], counters: {}, finale: { goldenPassed: 0, done: false } }).rank === 'Ember Ace' &&
  C.finalRank({ contractsDone: 2, finale: { done: false } }) === 'Ember Ace' &&
  C.finalRank({ contractsDone: 5, finale: { done: true } }) === 'Sunset Legend');

console.log('\n' + passed + ' passed, ' + failed + ' failed');
if (failed > 0) process.exit(1);
console.log('CORE TESTS PASS');
