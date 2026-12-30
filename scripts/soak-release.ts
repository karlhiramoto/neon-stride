import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';

const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

function startServer(rootDir: string): Promise<{ server: http.Server; url: string }> {
  return new Promise((resolve) => {
    const resolvedRoot = path.resolve(rootDir);
    const server = http.createServer((req, res) => {
      const reqPath = (req.url ?? '/').split('?')[0] ?? '/';
      const safePath = path.normalize(reqPath === '/' ? '/index.html' : reqPath).replace(/^(\.\.[/\\])+/, '');
      const fullPath = path.resolve(resolvedRoot, safePath.replace(/^[/\\]+/, ''));
      let realPath = '';
      try {
        realPath = fs.realpathSync(fullPath);
        const realRoot = fs.realpathSync(resolvedRoot);
        if (
          (!realPath.startsWith(realRoot + path.sep) && realPath !== realRoot) ||
          !fs.statSync(realPath).isFile()
        ) {
          res.writeHead(404);
          res.end('Not found');
          return;
        }
      } catch {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      res.writeHead(200, { 'Content-Type': MIME_TYPES[path.extname(realPath)] ?? 'application/octet-stream' });
      const stream = fs.createReadStream(realPath);
      stream.on('error', () => {
        if (!res.headersSent) res.writeHead(500);
        res.end('Read error');
      });
      stream.pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({ server, url: `http://127.0.0.1:${typeof addr === 'object' && addr ? addr.port : 4174}` });
    });
  });
}

function computeOlsSlopePerMin(samples: Array<{ t: number; mb: number }>): number | null {
  if (samples.length < 2) return null;
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;
  for (const s of samples) {
    const x = s.t / 60;
    sumX += x;
    sumY += s.mb;
    sumXY += x * s.mb;
    sumXX += x * x;
  }
  const denom = samples.length * sumXX - sumX * sumX;
  if (Math.abs(denom) < 1e-9) return 0;
  return Math.round(((samples.length * sumXY - sumX * sumY) / denom) * 100) / 100;
}

async function main(): Promise<void> {
  const argv = process.argv.slice(2);
  let distDir = path.resolve('dist');
  let durationSec = 25; // compact CI-friendly smoke soak; pass --seconds 300 for full 5m soak
  let outFile = '';
  let mode: 'cardio' | 'figure' = 'cardio';
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--dist' && argv[i + 1]) {
      distDir = path.resolve(argv[++i] as string);
    } else if (argv[i] === '--mode' && (argv[i + 1] === 'figure' || argv[i + 1] === 'cardio')) {
      mode = argv[++i] as 'cardio' | 'figure';
    } else if (argv[i] === '--seconds' && argv[i + 1]) {
      const raw = Number(argv[++i]);
      if (!Number.isFinite(raw) || raw <= 0) {
        throw new Error('Invalid --seconds value: expected positive number');
      }
      durationSec = Math.max(5, Math.floor(raw));
    } else if (argv[i] === '--out' && argv[i + 1]) {
      outFile = path.resolve(argv[++i] as string);
    }
  }

  if (!fs.existsSync(path.join(distDir, 'index.html'))) {
    throw new Error(`Missing build entrypoint: ${path.join(distDir, 'index.html')}`);
  }
  if (!fs.existsSync(CHROME_PATH)) {
    throw new Error(`Chrome binary not found at ${CHROME_PATH}`);
  }

  const repoDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  let gitSha = 'unknown';
  try {
    gitSha =
      execFileSync('git', ['rev-parse', '--short', 'HEAD'], {
        encoding: 'utf8',
        cwd: repoDir,
        stdio: ['ignore', 'pipe', 'ignore'],
      }).trim() || 'unknown';
  } catch {
    gitSha = 'unknown';
  }

  const { server, url } = await startServer(distDir);
  const errors: string[] = [];
  let browser: Awaited<ReturnType<typeof chromium.launch>> | null = null;

  try {
    browser = await chromium.launch({
      executablePath: CHROME_PATH,
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--use-gl=angle',
        '--use-angle=swiftshader',
        '--enable-unsafe-swiftshader',
        '--ignore-gpu-blocklist',
      ],
    });
    const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
    const page = await context.newPage();
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('requestfailed', (req) => errors.push(`requestfailed: ${req.url()} (${req.failure()?.errorText ?? 'unknown'})`));
    page.on('response', (res) => {
      if (res.status() >= 400) errors.push(`HTTP ${res.status()}: ${res.url()}`);
    });

    await page.addInitScript(() => {
      const w = window as unknown as { __neonStrideCtxLost?: boolean };
      w.__neonStrideCtxLost = false;
      window.addEventListener(
        'webglcontextlost',
        () => {
          w.__neonStrideCtxLost = true;
        },
        true,
      );
    });

    await page.goto(url, { waitUntil: 'networkidle' });
    const debugHooksExposed = await page.evaluate(
      () => Boolean((window as unknown as Record<string, unknown>)['__NEON_STRIDE_AGENT__']),
    );
    await page.click(mode === 'figure' ? '#btn-play-figure' : '#btn-play-cardio');

    const heapSamples: Array<{ t: number; mb: number }> = [];
    const startMs = Date.now();
    const endMs = startMs + durationSec * 1000;
    let contextLost = false;
    while (Date.now() < endMs) {
      if (mode === 'figure') {
        await page.keyboard.press('KeyA');
        await page.waitForTimeout(300);
        await page.keyboard.press('KeyD');
        await page.waitForTimeout(300);
        await page.keyboard.press('KeyW');
        await page.waitForTimeout(300);
        await page.keyboard.down('KeyS');
        await page.waitForTimeout(450);
        await page.keyboard.up('KeyS');
        await page.waitForTimeout(1200);
      } else {
        // Simulate light player weaving + push taps in clean Release build (zero debug APIs!)
        await page.keyboard.down('KeyA');
        await page.waitForTimeout(450);
        await page.keyboard.up('KeyA');
        await page.keyboard.press('KeyF');
        await page.keyboard.down('KeyD');
        await page.waitForTimeout(450);
        await page.keyboard.up('KeyD');
        await page.waitForTimeout(1600);
      }

      const probe = await page.evaluate(() => {
        const mem = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
        const w = window as unknown as { __neonStrideCtxLost?: boolean };
        return {
          mb: mem ? mem.usedJSHeapSize / (1024 * 1024) : null,
          lost: Boolean(w.__neonStrideCtxLost),
        };
      });
      if (probe.lost) contextLost = true;
      if (probe.mb !== null) {
        heapSamples.push({ t: (Date.now() - startMs) / 1000, mb: Math.round(probe.mb * 100) / 100 });
      }
    }

    const firstMb = heapSamples.length > 0 ? (heapSamples[0]?.mb ?? null) : null;
    const lastMb = heapSamples.length > 0 ? (heapSamples[heapSamples.length - 1]?.mb ?? null) : null;
    const heapPeakMB = heapSamples.length > 0 ? Math.max(...heapSamples.map((s) => s.mb)) : null;
    const actualDurationSec = Math.round((Date.now() - startMs) / 1000);
    const survived = !debugHooksExposed && errors.length === 0 && !contextLost && actualDurationSec >= Math.min(durationSec, 5);
    const report = {
      gitSha,
      mode,
      build: path.basename(distDir),
      soakTier: durationSec >= 300 ? 'full' : 'smoke',
      durationSec: actualDurationSec,
      debugHooksExposed,
      contextLost,
      consoleErrorCount: errors.length,
      errors,
      survived,
      sampleCount: heapSamples.length,
      heapStartMB: firstMb,
      heapEndMB: lastMb,
      heapPeakMB,
      heapSlopeMBPerMin: computeOlsSlopePerMin(heapSamples),
    };
    console.log(JSON.stringify(report, null, 2));
    if (outFile) {
      fs.mkdirSync(path.dirname(outFile), { recursive: true });
      fs.writeFileSync(outFile, JSON.stringify(report, null, 2) + '\n');
    }
    if (!survived) {
      process.exitCode = 1;
    }
  } finally {
    await browser?.close();
    server.closeAllConnections?.();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
