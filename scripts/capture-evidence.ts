import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { DEFAULT_TUNING } from '../src/game/core/TuningConfig';
import { runPlaytestBatch } from '../src/game/playtest/ABTestRunner';
import { getRegisteredModes } from '../src/game/playtest/HeadlessSimulator';

const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.mp3': 'audio/mpeg',
  '.wav': 'audio/wav',
};

function readPngIhdr(filePath: string): { width: number; height: number } {
  const buf = fs.readFileSync(filePath);
  if (buf.length < 24 || buf.toString('ascii', 12, 16) !== 'IHDR') {
    throw new Error(`Invalid PNG file: ${filePath}`);
  }
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

function startStaticServer(rootDir: string): Promise<{ server: http.Server; url: string }> {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const reqPath = (req.url ?? '/').split('?')[0] ?? '/';
      const safePath = path.normalize(reqPath === '/' ? '/index.html' : reqPath).replace(/^(\.\.[/\\])+/, '');
      const resolvedRoot = path.resolve(rootDir);
      const fullPath = path.resolve(resolvedRoot, safePath.replace(/^[/\\]+/, ''));
      if (
        (!fullPath.startsWith(resolvedRoot + path.sep) && fullPath !== resolvedRoot) ||
        !fs.existsSync(fullPath) ||
        !fs.statSync(fullPath).isFile()
      ) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }
      const ext = path.extname(fullPath);
      res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] ?? 'application/octet-stream' });
      fs.createReadStream(fullPath).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 4173;
      resolve({ server, url: `http://127.0.0.1:${port}` });
    });
  });
}

function parseAuditFlag(argv: string[]): { auditId: string; distDir: string } {
  let auditId = '';
  let distDir = path.resolve('dist-audit');
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--audit' && argv[i + 1]) {
      auditId = argv[i + 1] as string;
      i += 1;
    } else if (arg === '--dist' && argv[i + 1]) {
      distDir = path.resolve(argv[i + 1] as string);
      i += 1;
    } else {
      throw new Error(`Unknown or incomplete flag "${arg}". Usage: capture-evidence.ts --audit <NNN> [--dist <dir>]`);
    }
  }
  if (!/^\d{3,}$/.test(auditId)) {
    throw new Error('Explicit --audit <NNN> is required (e.g. --audit 005) to prevent overwriting prior audits.');
  }
  return { auditId, distDir };
}

async function main(): Promise<void> {
  const { auditId, distDir } = parseAuditFlag(process.argv.slice(2));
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
  const outRoot = path.resolve('/Users/karlh/Work/skating/artifacts/ship-audits', auditId);
  const dirs = ['stills', 'motion', 'parity', 'perf', 'playtest', 'audio'];
  for (const d of dirs) {
    fs.mkdirSync(path.join(outRoot, d), { recursive: true });
  }

  if (!fs.existsSync(CHROME_PATH)) {
    throw new Error(`Google Chrome not found at ${CHROME_PATH}`);
  }
  if (!fs.existsSync(path.join(distDir, 'index.html'))) {
    throw new Error(`Built app not found in ${distDir}. Run npm run build:audit first.`);
  }

  const { server, url } = await startStaticServer(distDir);
  const consoleErrors: string[] = [];
  const manifestShots: Array<{ file: string; viewport: string; width: number; height: number; tag: string }> = [];

  const browser = await chromium.launch({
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

  try {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('pageerror', (err) => {
      consoleErrors.push(err.message);
    });

    await page.goto(`${url}/?seed=20261229`, { waitUntil: 'networkidle' });
    await page.waitForFunction(() => Boolean(window.__NEON_STRIDE_AGENT__), undefined, { timeout: 15000 });
    await page.evaluate(() => window.__NEON_STRIDE_AGENT__?.stepFrames(6));

    const captureShot = async (relPath: string, tag: string, saveParity = false) => {
      const fullPath = path.join(outRoot, relPath);
      await page.screenshot({ path: fullPath, animations: 'allow' });
      const ihdr = readPngIhdr(fullPath);
      manifestShots.push({
        file: relPath,
        viewport: `${ihdr.width}x${ihdr.height}`,
        width: ihdr.width,
        height: ihdr.height,
        tag,
      });
      if (saveParity) {
        const state = await page.evaluate(() => window.__NEON_STRIDE_AGENT__?.getState());
        const jsonPath = path.join(outRoot, 'parity', `${path.basename(relPath, '.png')}.json`);
        fs.writeFileSync(jsonPath, JSON.stringify(state, null, 2));
      }
    };

    // 1. Desktop (1280x800) Hub + Cardio Action + Powerslide Motion Strip
    await captureShot('stills/desktop-hub.png', 'desktop_hub', true);

    // 1b. Live 3D Skate Garage dialog preview
    await page.click('#btn-open-garage');
    await page.evaluate(() => window.__NEON_STRIDE_AGENT__?.stepFrames(24));
    await page.waitForSelector('#garage-dialog[open]', { state: 'visible', timeout: 5000 });
    await page
      .waitForFunction(
        () => {
          const el = document.querySelector('#garage-dialog');
          return el instanceof HTMLElement && parseFloat(getComputedStyle(el).opacity) >= 0.98;
        },
        undefined,
        { timeout: 4000 },
      )
      .catch(() => console.warn('[capture-evidence] #garage-dialog did not reach opacity >= 0.98 in time'));
    await page.waitForTimeout(160);
    await captureShot('stills/desktop-garage.png', 'desktop_garage');
    await page.click('#btn-close-garage');
    await page.waitForTimeout(300);

    // 1c. Career & Achievements dialog preview
    await page.click('#btn-open-career');
    await page.waitForTimeout(280);
    await captureShot('stills/desktop-career.png', 'desktop_career');
    await page.click('#btn-close-career');
    await page.waitForTimeout(280);

    // 1d. Post-run Results + Share Scorecard + Ghost Link still (fast Figure finish)
    await page.evaluate(() => {
      const ag = window.__NEON_STRIDE_AGENT__;
      ag?.startRun('figure', 20261229);
      ag?.setAutopilot('skilled_arcade');
      ag?.stepFrames(2400);
      ag?.stepFrames(2400);
    });
    const resState = await page.evaluate(() => window.__NEON_STRIDE_AGENT__?.getState().screen);
    if (resState === 'results') {
      await page.waitForSelector('#results-dialog[open]', { state: 'visible', timeout: 5000 });
      await page.evaluate(() => window.__NEON_STRIDE_AGENT__?.stepFrames(6));
      await page
        .waitForFunction(
          () => {
            const el = document.querySelector('#results-dialog');
            return el instanceof HTMLElement && parseFloat(getComputedStyle(el).opacity) >= 0.98;
          },
          undefined,
          { timeout: 4000 },
        )
        .catch(() => console.warn('[capture-evidence] #results-dialog did not reach opacity >= 0.98 in time'));
      await page.waitForTimeout(200);
      await captureShot('stills/desktop-results.png', 'desktop_results');
      await page.click('#btn-back-hub');
      await page.waitForTimeout(200);
    }

    await page.evaluate(() => {
      const ag = window.__NEON_STRIDE_AGENT__;
      ag?.startRun('cardio', 20261229);
      ag?.setAutopilot('skilled_arcade');
      ag?.stepFrames(180);
    });
    await captureShot('stills/desktop-cardio-action.png', 'desktop_cardio_action', true);

    // 6-frame Powerslide -> Snap Boost motion strip
    await page.evaluate(() => {
      const ag = window.__NEON_STRIDE_AGENT__;
      ag?.setAutopilot(null);
      ag?.injectInput({ steer: 0.9, powerslideHeld: true, duckHeld: false, spinDir: 0 });
    });
    for (let f = 0; f < 6; f += 1) {
      await page.evaluate((idx) => {
        const ag = window.__NEON_STRIDE_AGENT__;
        if (idx === 4) {
          ag?.injectInput({ steer: 0.25, powerslideHeld: false });
        }
        ag?.stepFrames(14);
      }, f);
      await captureShot(`motion/powerslide-0${f + 1}.png`, `motion_powerslide_${f + 1}`, f === 3 || f === 5);
    }

    // 2. Clean steady-state performance sample (capture-overhead free)
    await page.evaluate(() => {
      const ag = window.__NEON_STRIDE_AGENT__;
      ag?.injectInput(null);
      ag?.setAutopilot('skilled_arcade');
      ag?.resetPerfStats();
    });
    await page.waitForTimeout(1400);
    const perfStats = await page.evaluate(() => window.__NEON_STRIDE_AGENT__?.getPerfStats());
    const finalDesktopState = await page.evaluate(() => window.__NEON_STRIDE_AGENT__?.getState());

    // 3. Mobile Portrait (390x844) Hub + Active Run
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => {
      const ag = window.__NEON_STRIDE_AGENT__;
      ag?.resizeNow(390, 844);
      ag?.stepFrames(6);
    });
    await captureShot('stills/portrait-cardio-action.png', 'portrait_cardio_action', true);

    // 3b. Portrait Arcade Thumb Pads overlay capture
    await page.evaluate(() => {
      window.__NEON_STRIDE_AGENT__?.setControlMode('pads');
    });
    await captureShot('stills/portrait-pads-action.png', 'portrait_pads_action', true);
    await page.evaluate(() => {
      window.__NEON_STRIDE_AGENT__?.setControlMode('gesture');
    });

    await page.click('#btn-pause-toggle');
    await page.waitForTimeout(300);
    await page.evaluate(() => window.__NEON_STRIDE_AGENT__?.stepFrames(2));
    await captureShot('stills/portrait-paused.png', 'portrait_paused');
    await page.click('#btn-resume');
    await page.waitForTimeout(300);

    // 4. Mid-run Mobile Rotation: Portrait -> Landscape (844x390)
    await page.setViewportSize({ width: 844, height: 390 });
    await page.evaluate(() => {
      const ag = window.__NEON_STRIDE_AGENT__;
      ag?.resizeNow(844, 390);
      ag?.stepFrames(12);
    });
    await captureShot('stills/landscape-cardio-rotated.png', 'landscape_cardio_rotated', true);

    // 4a. Live Interactive Tutorial stills (Cardio desktop, Figure desktop & portrait)
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.evaluate(() => {
      const ag = window.__NEON_STRIDE_AGENT__;
      ag?.resizeNow(1280, 800);
      ag?.startTutorial('cardio');
      ag?.setAutopilot(null);
      ag?.stepFrames(18);
    });
    await captureShot('stills/desktop-tutorial-cardio.png', 'desktop_tutorial_cardio', true);

    await page.evaluate(() => {
      const ag = window.__NEON_STRIDE_AGENT__;
      ag?.startTutorial('figure');
      ag?.setAutopilot(null);
      ag?.stepFrames(90);
    });
    await captureShot('stills/desktop-tutorial-figure.png', 'desktop_tutorial_figure', true);

    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => {
      const ag = window.__NEON_STRIDE_AGENT__;
      ag?.resizeNow(390, 844);
      ag?.stepFrames(12);
    });
    await captureShot('stills/portrait-tutorial-figure.png', 'portrait_tutorial_figure', true);

    // 4b. Desktop Figure & Freestyle Jam Rhythm-Dance captures (Action, Motion Strip, Spin Burst, Finale, Portrait, Landscape)
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.evaluate(() => {
      const ag = window.__NEON_STRIDE_AGENT__;
      ag?.resizeNow(1280, 800);
      ag?.startRun('figure', 20261229, 'midnight_waltz', 'showcase');
      ag?.setAutopilot('skilled_arcade');
      ag?.stepFrames(340);
    });
    await captureShot('stills/desktop-figure-action.png', 'desktop_figure_action', true);

    // 6-frame Figure Rhythm & Dance motion strip (approaching cues -> execution -> air/sparks)
    for (let f = 0; f < 6; f += 1) {
      await page.evaluate(() => window.__NEON_STRIDE_AGENT__?.stepFrames(18));
      await captureShot(`motion/figure-dance-0${f + 1}.png`, `motion_figure_dance_${f + 1}`, f === 2 || f === 5);
    }

    // Mobile Portrait (390x844) Figure Rhythm Highway + Bottom Receptors
    await page.setViewportSize({ width: 390, height: 844 });
    await page.evaluate(() => {
      const ag = window.__NEON_STRIDE_AGENT__;
      ag?.resizeNow(390, 844);
      ag?.stepFrames(12);
    });
    await captureShot('stills/portrait-figure-action.png', 'portrait_figure_action', true);

    // Mobile Landscape (844x390) Figure Rhythm Compact Highway + Split Thumb Pads
    await page.setViewportSize({ width: 844, height: 390 });
    await page.evaluate(() => {
      const ag = window.__NEON_STRIDE_AGENT__;
      ag?.resizeNow(844, 390);
      ag?.stepFrames(12);
    });
    await captureShot('stills/landscape-figure-action.png', 'landscape_figure_action', true);

    // Desktop Spotlight Spin Burst climax (~50% of 72s = ~2180 frames)
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.evaluate(() => {
      const ag = window.__NEON_STRIDE_AGENT__;
      ag?.resizeNow(1280, 800);
      ag?.startRun('figure', 20261229, 'neon_disco', 'freestyle');
      ag?.setAutopilot('pro_speedrunner');
      ag?.stepFrames(2180);
    });
    await captureShot('stills/desktop-figure-spin.png', 'desktop_figure_spin', true);

    // Desktop Golden Finale Pose (~97% of 72s = ~4190 frames)
    await page.evaluate(() => {
      const ag = window.__NEON_STRIDE_AGENT__;
      ag?.stepFrames(2010);
    });
    await captureShot('stills/desktop-figure-finale.png', 'desktop_figure_finale', true);

    // 4c. Desktop Downhill Powerslide Bomb preview shot
    await page.evaluate(() => {
      const ag = window.__NEON_STRIDE_AGENT__;
      ag?.startRun('downhill', 20261229);
      ag?.setAutopilot('pro_speedrunner');
      ag?.stepFrames(320);
    });
    await captureShot('stills/desktop-downhill-action.png', 'desktop_downhill_action', true);

    // 5. Return to Hub in Portrait for mobile hub check
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`${url}/?seed=20261229`, { waitUntil: 'networkidle' });
    await page.evaluate(() => {
      const ag = window.__NEON_STRIDE_AGENT__;
      ag?.resizeNow(390, 844);
      ag?.stepFrames(4);
    });
    await captureShot('stills/portrait-hub.png', 'portrait_hub', true);

    // 5b. Render runtime Web Audio WAV clips (Cardio baseline + all 3 Figure routine themes) & run objective DSP analyzer
    const grooveClip = await page.evaluate(() =>
      window.__NEON_STRIDE_AGENT__?.renderAudioClipB64(118, 2, 2, 'default'),
    );
    const overdriveClip = await page.evaluate(() =>
      window.__NEON_STRIDE_AGENT__?.renderAudioClipB64(146, 2, 4, 'default'),
    );
    const figWarehouse = await page.evaluate(() =>
      window.__NEON_STRIDE_AGENT__?.renderAudioClipB64(96, 2, 3, 'midnight_waltz'),
    );
    const figBerlin = await page.evaluate(() =>
      window.__NEON_STRIDE_AGENT__?.renderAudioClipB64(112, 2, 3, 'neon_disco'),
    );
    const figReactor = await page.evaluate(() =>
      window.__NEON_STRIDE_AGENT__?.renderAudioClipB64(126, 2, 4, 'hyper_gala'),
    );
    if (grooveClip) {
      fs.writeFileSync(
        path.join(outRoot, 'audio', 'groove-118bpm-l2.wav'),
        Buffer.from(grooveClip.b64, 'base64'),
      );
    }
    if (overdriveClip) {
      fs.writeFileSync(
        path.join(outRoot, 'audio', 'overdrive-146bpm-l4.wav'),
        Buffer.from(overdriveClip.b64, 'base64'),
      );
    }
    if (figWarehouse) {
      fs.writeFileSync(
        path.join(outRoot, 'audio', 'figure-warehouse-96bpm.wav'),
        Buffer.from(figWarehouse.b64, 'base64'),
      );
    }
    if (figBerlin) {
      fs.writeFileSync(
        path.join(outRoot, 'audio', 'figure-berlin-112bpm.wav'),
        Buffer.from(figBerlin.b64, 'base64'),
      );
    }
    if (figReactor) {
      fs.writeFileSync(
        path.join(outRoot, 'audio', 'figure-reactor-126bpm.wav'),
        Buffer.from(figReactor.b64, 'base64'),
      );
    }
    const dspScript = path.resolve('scripts/analyze-audio.py');
    if (fs.existsSync(dspScript) && grooveClip) {
      execFileSync(
        'python3',
        [dspScript, path.join(outRoot, 'audio'), '--out', path.join(outRoot, 'audio', 'audio_dsp_report.json')],
        { stdio: 'inherit' },
      );
    }

    // Save perf report
    fs.writeFileSync(
      path.join(outRoot, 'perf', 'perf.json'),
      JSON.stringify(
        {
          ...perfStats,
          rendererMode: 'headless-chrome-swiftshader',
          consoleErrorCount: consoleErrors.length,
          consoleErrors,
          webglErrors: finalDesktopState?.webglErrors ?? 0,
        },
        null,
        2,
      ),
    );

    // 6. Run headless AI playtest summary + Figure 3x3 routine/difficulty matrix into evidence pack
    const playtest = runPlaytestBatch(
      DEFAULT_TUNING,
      getRegisteredModes(),
      Array.from({ length: 10 }, (_, i) => 1001 + i * 37),
    );
    fs.writeFileSync(
      path.join(outRoot, 'playtest', 'summary.json'),
      JSON.stringify(playtest, null, 2),
    );
    execFileSync(
      'npx',
      ['tsx', 'scripts/playtest.ts', 'figure-matrix', '--seeds', '6', '--out', path.join(outRoot, 'playtest', 'figure-matrix.json')],
      { stdio: 'inherit', cwd: repoDir },
    );

    fs.writeFileSync(
      path.join(outRoot, 'manifest.json'),
      JSON.stringify(
        {
          gitSha,
          shots: manifestShots,
          consoleErrorCount: consoleErrors.length,
          playtestComposite: playtest.overallComposite,
          playtestHardGate: playtest.hardGatePassed,
        },
        null,
        2,
      ),
    );

    console.log(`Captured evidence pack: ${outRoot}`);
    console.log(`Shots verified: ${manifestShots.length}, consoleErrors: ${consoleErrors.length}`);
    console.log(`Perf (SwiftShader): p50=${perfStats?.p50Ms}ms p95=${perfStats?.p95Ms}ms fps=${perfStats?.avgFps} coldLoad=${perfStats?.coldLoadMs}ms`);
    if (consoleErrors.length > 0) {
      console.error('Console errors:', consoleErrors);
      process.exitCode = 1;
    }
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
