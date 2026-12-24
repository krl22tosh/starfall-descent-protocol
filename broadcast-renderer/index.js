'use strict';

const express = require('express');
const { chromium } = require('playwright-core');
const { spawn, execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const PORT = Math.max(1, Number(process.env.PORT) || 8088);
const STARFALL_URL = process.env.STARFALL_URL || 'http://starfall:8080/browsertv?broadcast=1';
const WIDTH = Math.max(640, Math.min(1920, Number(process.env.BROADCAST_WIDTH) || 1280));
const HEIGHT = Math.max(360, Math.min(1080, Number(process.env.BROADCAST_HEIGHT) || 720));
const FPS = Math.max(10, Math.min(30, Number(process.env.BROADCAST_FPS) || 20));
const BITRATE = process.env.BROADCAST_VIDEO_BITRATE || '2800k';
const SEGMENT_SECONDS = Math.max(2, Math.min(10, Number(process.env.HLS_SEGMENT_SECONDS) || 4));
const LIST_SIZE = Math.max(4, Math.min(20, Number(process.env.HLS_LIST_SIZE) || 8));
const AUDIO_ENABLED = !['0', 'false', 'no', 'off'].includes(String(process.env.AUDIO_ENABLED || 'true').toLowerCase());
const DATA_DIR = process.env.DATA_DIR || '/data';
const LIVE_DIR = path.join(DATA_DIR, 'live', 'starfall');
const PLAYLIST = path.join(LIVE_DIR, 'index.m3u8');
const DISPLAY = process.env.DISPLAY || ':99';

fs.mkdirSync(LIVE_DIR, { recursive: true });

const app = express();
app.disable('x-powered-by');
app.get('/healthz', (_req, res) => {
  const playlist = fs.existsSync(PLAYLIST) ? fs.statSync(PLAYLIST) : null;
  const fresh = !!playlist && Date.now() - playlist.mtimeMs < 20000;
  const ok = !!(browser && ffmpeg && ffmpeg.exitCode === null && fresh);
  res.status(ok ? 200 : 503).json({
    ok,
    service: 'STARFALL Galactic Network renderer',
    source: STARFALL_URL,
    resolution: WIDTH + 'x' + HEIGHT,
    fps: FPS,
    playlistFresh: fresh,
    generatedAt: playlist ? playlist.mtime.toISOString() : null
  });
});
app.use('/live', express.static(path.join(DATA_DIR, 'live'), {
  etag: false,
  maxAge: 0,
  setHeaders(res, filePath) {
    if (filePath.endsWith('.m3u8')) {
      res.setHeader('Content-Type', 'application/vnd.apple.mpegurl');
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    } else if (filePath.endsWith('.ts')) {
      res.setHeader('Content-Type', 'video/mp2t');
      res.setHeader('Cache-Control', 'public, max-age=30');
    }
  }
}));

let xvfb = null;
let browser = null;
let page = null;
let ffmpeg = null;
let restarting = false;
let stopping = false;
let pulseReady = false;

function startXvfb() {
  if (xvfb && xvfb.exitCode === null) return;
  xvfb = spawn('Xvfb', [DISPLAY, '-screen', '0', WIDTH + 'x' + HEIGHT + 'x24', '-ac', '-nolisten', 'tcp'], { stdio: 'ignore' });
  xvfb.on('exit', code => {
    if (!stopping) {
      console.error('[renderer] Xvfb exited:', code);
      scheduleRestart();
    }
  });
}

function startPulseAudio() {
  if (!AUDIO_ENABLED) { pulseReady = false; return; }
  try {
    execFileSync('pulseaudio', ['--start', '--exit-idle-time=-1'], { stdio: 'ignore' });
    const sinks = execFileSync('pactl', ['list', 'short', 'sinks'], { encoding: 'utf8' });
    if (!sinks.includes('starfall_broadcast')) {
      execFileSync('pactl', ['load-module', 'module-null-sink', 'sink_name=starfall_broadcast', 'sink_properties=device.description=STARFALL_Broadcast'], { stdio: 'ignore' });
    }
    execFileSync('pactl', ['set-default-sink', 'starfall_broadcast'], { stdio: 'ignore' });
    pulseReady = true;
  } catch (error) {
    pulseReady = false;
    console.warn('[renderer] PulseAudio unavailable; continuing with silent video:', error.message);
  }
}

async function waitForStarfall() {
  for (let attempt = 0; attempt < 120 && !stopping; attempt++) {
    try {
      const response = await fetch(STARFALL_URL, { signal: AbortSignal.timeout(4000) });
      if (response.ok) return;
    } catch (_) {}
    await new Promise(resolve => setTimeout(resolve, 3000));
  }
  throw new Error('STARFALL browser TV page did not become reachable: ' + STARFALL_URL);
}

function ffmpegArgs() {
  const args = [
    '-hide_banner', '-loglevel', 'warning', '-y',
    '-f', 'x11grab', '-draw_mouse', '0', '-framerate', String(FPS),
    '-video_size', WIDTH + 'x' + HEIGHT, '-i', DISPLAY + '.0+0,0'
  ];
  if (pulseReady) args.push('-f', 'pulse', '-i', 'starfall_broadcast.monitor');
  args.push(
    '-map', '0:v:0',
    ...(pulseReady ? ['-map', '1:a:0'] : []),
    '-c:v', 'libx264', '-preset', 'veryfast', '-tune', 'zerolatency',
    '-profile:v', 'main', '-pix_fmt', 'yuv420p', '-r', String(FPS),
    '-g', String(FPS * 2), '-keyint_min', String(FPS * 2), '-sc_threshold', '0',
    '-b:v', BITRATE, '-maxrate', BITRATE, '-bufsize', '5600k'
  );
  if (pulseReady) args.push('-c:a', 'aac', '-b:a', '128k', '-ar', '44100', '-ac', '2');
  args.push(
    '-f', 'hls', '-hls_time', String(SEGMENT_SECONDS), '-hls_list_size', String(LIST_SIZE),
    '-hls_flags', 'delete_segments+append_list+independent_segments+program_date_time',
    '-hls_delete_threshold', '2',
    '-hls_segment_filename', path.join(LIVE_DIR, 'segment_%06d.ts'),
    PLAYLIST
  );
  return args;
}

async function startPipeline() {
  for (const name of fs.readdirSync(LIVE_DIR)) {
    if (name.endsWith('.m3u8') || name.endsWith('.ts')) {
      try { fs.unlinkSync(path.join(LIVE_DIR, name)); } catch (_) {}
    }
  }
  startXvfb();
  startPulseAudio();
  await new Promise(resolve => setTimeout(resolve, 1200));
  await waitForStarfall();

  browser = await chromium.launch({
    headless: false,
    args: [
      '--no-sandbox', '--disable-dev-shm-usage', '--autoplay-policy=no-user-gesture-required',
      '--window-size=' + WIDTH + ',' + HEIGHT, '--force-device-scale-factor=1',
      '--use-gl=angle', '--use-angle=swiftshader', '--enable-webgl', '--ignore-gpu-blocklist',
      '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
      '--disable-features=TranslateUI', '--no-first-run', '--kiosk'
    ]
  });
  browser.on('disconnected', () => {
    if (!stopping) scheduleRestart();
  });

  const context = await browser.newContext({
    viewport: { width: WIDTH, height: HEIGHT },
    deviceScaleFactor: 1,
    reducedMotion: 'reduce'
  });
  page = await context.newPage();
  page.on('pageerror', error => console.error('[renderer] browser page error:', error.message));
  page.on('crash', () => scheduleRestart());
  await page.goto(STARFALL_URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(3500);
  try {
    await page.locator('#enableSound').click({ timeout: 5000 });
    console.log('[renderer] browser audio unlocked');
  } catch (_) {
    console.log('[renderer] no audio gate found; continuing');
  }
  // Never let an autoplay-permission prompt become the channel's picture.
  await page.locator('#soundGate').evaluate(el => el.classList.add('off')).catch(() => {});

  // Read-only: this process visits the shared TV presentation only. It does
  // not issue player, GM, or campaign mutation commands.
  ffmpeg = spawn('ffmpeg', ffmpegArgs(), { stdio: ['ignore', 'ignore', 'pipe'] });
  ffmpeg.stderr.on('data', chunk => {
    const line = String(chunk).trim();
    if (line) console.log('[ffmpeg]', line);
  });
  ffmpeg.on('exit', code => {
    if (!stopping) {
      console.error('[renderer] FFmpeg exited:', code);
      scheduleRestart();
    }
  });
  console.log('[renderer] STARFALL spectator capture started at ' + WIDTH + 'x' + HEIGHT + ' ' + FPS + 'fps');
}

async function stopPipeline() {
  if (ffmpeg && ffmpeg.exitCode === null) ffmpeg.kill('SIGTERM');
  ffmpeg = null;
  if (browser) {
    try { await browser.close(); } catch (_) {}
  }
  browser = null;
  page = null;
}

function scheduleRestart() {
  if (restarting || stopping) return;
  restarting = true;
  setTimeout(async () => {
    await stopPipeline();
    try {
      await startPipeline();
    } catch (error) {
      console.error('[renderer] restart failed:', error.message);
      setTimeout(() => {
        restarting = false;
        scheduleRestart();
      }, 10000);
      return;
    }
    restarting = false;
  }, 2500);
}

const httpServer = app.listen(PORT, '0.0.0.0', () => {
  console.log('[renderer] HLS server listening on ' + PORT);
  startPipeline().catch(error => {
    console.error('[renderer] startup failed:', error.message);
    scheduleRestart();
  });
});

async function shutdown() {
  if (stopping) return;
  stopping = true;
  await stopPipeline();
  if (xvfb && xvfb.exitCode === null) xvfb.kill('SIGTERM');
  httpServer.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 3000).unref();
}
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
