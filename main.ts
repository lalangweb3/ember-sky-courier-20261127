// EMBER SKY COURIER — entrypoint / pipeline validator.
// Run: `node main.ts`  (Node 22.18+ / 24: erasable TypeScript only.)
// Verifies every file the game needs is present, runs the core-logic
// tests, and writes a build summary to out/summary.json.
// SPDX-License-Identifier: MIT
import { existsSync, statSync, mkdirSync, writeFileSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT: string = join(dirname(fileURLToPath(import.meta.url)));
const OUT_DIR: string = join(ROOT, 'out');

const REQUIRED: string[] = [
  'game/index.html',
  'game/game.js',
  'game/core.js',
  'game/style.css',
  'vendor/makefun-game.ts',
  'test/test-core.js',
  'scripts/shot.js',
  'README.md',
  'LICENSE',
  '.makefun/owner.json',
];

const SHOTS: string[] = [
  'screenshots/01-title.png',
  'screenshots/02-gates.png',
  'screenshots/03-drop.png',
  'screenshots/04-sunset.png',
];

interface CheckResult {
  file: string;
  ok: boolean;
  bytes: number;
}

function checkFiles(list: string[]): CheckResult[] {
  return list.map((rel: string): CheckResult => {
    const p: string = join(ROOT, rel);
    if (!existsSync(p)) return { file: rel, ok: false, bytes: 0 };
    return { file: rel, ok: true, bytes: statSync(p).size };
  });
}

function main(): void {
  console.log('EMBER SKY COURIER — pipeline check');
  const files: CheckResult[] = checkFiles(REQUIRED);
  let failed = 0;
  for (const f of files) {
    console.log((f.ok ? '  OK  ' : '  MISS') + ' ' + f.file + ' (' + f.bytes + ' bytes)');
    if (!f.ok) failed++;
  }
  if (failed > 0) {
    console.error('FAIL: ' + failed + ' required file(s) missing.');
    process.exit(1);
  }

  // No secrets may ever ship in the repo: refuse to pass if a game file
  // contains an API-key-shaped string or a private-key block.
  // (Patterns are built from parts so the literals never appear in this
  // file itself — otherwise the scan would flag its own source.)
  const SECRET_PATTERNS: RegExp[] = [
    new RegExp('af_' + '[A-Za-z0-9]{32,}'),
    new RegExp('-----BEG' + 'IN .' + '*PRIV' + 'ATE KEY-----'),
  ];
  for (const rel of ['game/game.js', 'game/core.js', 'main.ts']) {
    const text: string = readFileSync(join(ROOT, rel), 'utf8');
    for (const pat of SECRET_PATTERNS) {
      if (pat.test(text)) {
        console.error('FAIL: secret pattern found in ' + rel);
        process.exit(1);
      }
    }
  }
  console.log('  OK   no secrets in game files');

  // Core-logic tests must pass before anything else is trusted.
  console.log('Running core tests: node test/test-core.js');
  try {
    execFileSync(process.execPath, [join(ROOT, 'test/test-core.js')], { stdio: 'inherit' });
  } catch {
    console.error('FAIL: core tests did not pass.');
    process.exit(1);
  }

  // Screenshots: present and within the 256 KiB budget each.
  const shots: CheckResult[] = checkFiles(SHOTS);
  let shotBytes = 0;
  for (const s of shots) {
    const over = s.bytes > 256 * 1024;
    console.log((s.ok && !over ? '  OK  ' : '  BAD ') + ' ' + s.file + ' (' + s.bytes + ' bytes)');
    if (!s.ok || over) failed++;
    shotBytes += s.bytes;
  }

  const owner: { wallet?: string } = JSON.parse(
    readFileSync(join(ROOT, '.makefun/owner.json'), 'utf8'),
  );
  const summary = {
    game: 'EMBER SKY COURIER',
    version: 'v5 — Golden Hour Finale + Courier\'s Log',
    competition: 'best-flight-game-20261126-0057',
    pilot: 'Mara Vela',
    dispatcher: 'Harbor Control',
    filesChecked: files.length,
    screenshotsBytes: shotBytes,
    ownerWalletPresent: typeof owner.wallet === 'string' && owner.wallet.length > 0,
    v5Features: ['Golden Hour Finale (named event #4: triggers on the 5th/final cargo drop, 5 Golden Gates in a line toward the sunset paying +100/+150/+200/+250/+300 x streak multiplier, volcano eruption with ember rain, orange sky pulse, sun dips lower, all 5 earns the SUNSET LEGEND title)', 'Courier\'s Log end screen (full tally table: gates, flare bonuses, drops, best streak, shards x/10, whale blessings, beacon bonuses, gales survived, golden gates x/5, final rank Rookie/Sky Runner/Ember Ace/Sunset Legend)', '5 cargo contracts (new tiers: Ember Crystals +700, Sunset Mail +1100; the 5th drop opens the finale)'],
    v4Features: ['Ember Whale (colossal glowing whale breaches ~every 50s, wake-ring +50 Whale Blessing once per breach + 6s x1.35 speed boost)', 'Ember Shards (10 glowing shards along the route, +15 each, all 10 earns the EMBER MASTER badge)'],
    v3Features: ['Ember Gale (ash-storm gust front, sideways push, every ~40s)', 'Beacon Spire lighthouse + rotating beam (+25 once per sweep)', 'Delivery Streak multiplier x1/x2/x3, reset on a missed gate'],
    v2Features: ['Sunset Flare (gate points x2)', 'Harbor Rank Rookie/Sky Runner/Ember Ace', 'speed lines + smoother camera'],
    checksPassed: failed === 0,
    checkedAt: new Date().toISOString(),
  };
  mkdirSync(OUT_DIR, { recursive: true });
  writeFileSync(join(OUT_DIR, 'summary.json'), JSON.stringify(summary, null, 2) + '\n');
  console.log('Summary written to out/summary.json');
  if (failed > 0) {
    console.error('FAIL: ' + failed + ' check(s) failed.');
    process.exit(1);
  }
  console.log('ALL CHECKS PASSED — Ember Sky Courier is ready to fly.');
}

main();
