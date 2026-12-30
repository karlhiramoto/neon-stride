import fs from 'node:fs';
import path from 'node:path';

/**
 * Copies two evidence packs into anonymized Alpha/ and Beta/ directories
 * so blind critics receive zero audit IDs, timestamps, SHAs, or "new vs old" hints.
 */
function copyAnonymized(srcDir: string, dstDir: string): void {
  fs.rmSync(dstDir, { recursive: true, force: true });
  fs.mkdirSync(dstDir, { recursive: true });
  const entries = fs.readdirSync(srcDir, { withFileTypes: true });
  for (const e of entries) {
    // Strip audit meta reports that might reveal iteration numbers or deltas
    if (e.name === 'AUDIT_REPORT.md' || e.name === 'OWNER_PLAYTEST_NOTE.md') continue;
    const src = path.join(srcDir, e.name);
    const dst = path.join(dstDir, e.name);
    if (e.isDirectory()) {
      copyAnonymized(src, dst);
    } else if (e.name === 'manifest.json' || e.name === 'soak.json') {
      const parsed = JSON.parse(fs.readFileSync(src, 'utf8')) as Record<string, unknown>;
      delete parsed['gitSha'];
      fs.writeFileSync(dst, JSON.stringify(parsed, null, 2));
    } else {
      fs.copyFileSync(src, dst);
    }
  }
}

function main(): void {
  const argv = process.argv.slice(2);
  let alphaSrc = '';
  let betaSrc = '';
  let outDir = '/tmp/neon-stride-blind/latest';
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--alpha' && argv[i + 1]) alphaSrc = path.resolve(argv[++i] as string);
    else if (argv[i] === '--beta' && argv[i + 1]) betaSrc = path.resolve(argv[++i] as string);
    else if (argv[i] === '--out' && argv[i + 1]) outDir = path.resolve(argv[++i] as string);
  }
  if (!alphaSrc || !betaSrc) {
    throw new Error('Usage: tsx scripts/stage-blind-ab.ts --alpha <dir> --beta <dir> [--out <dir>]');
  }
  if (!fs.existsSync(alphaSrc) || !fs.statSync(alphaSrc).isDirectory()) {
    throw new Error(`Alpha evidence directory not found: ${alphaSrc}`);
  }
  if (!fs.existsSync(betaSrc) || !fs.statSync(betaSrc).isDirectory()) {
    throw new Error(`Beta evidence directory not found: ${betaSrc}`);
  }
  copyAnonymized(alphaSrc, path.join(outDir, 'Alpha'));
  copyAnonymized(betaSrc, path.join(outDir, 'Beta'));
  console.log(`Staged blind packs in ${outDir} (Alpha & Beta)`);
}

main();
