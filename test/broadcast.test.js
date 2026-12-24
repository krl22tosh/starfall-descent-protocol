'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const Broadcast = require('../broadcast');
const fs = require('node:fs');
const path = require('node:path');

test('broadcast stream URL accepts only credential-free HTTP and HTTPS URLs', () => {
  assert.equal(Broadcast.normalizeHttpUrl('http://broadcast:8088/live/starfall/index.m3u8'), 'http://broadcast:8088/live/starfall/index.m3u8');
  assert.equal(Broadcast.normalizeHttpUrl('https://media.example/live.m3u8'), 'https://media.example/live.m3u8');
  assert.equal(Broadcast.normalizeHttpUrl('rtsp://media.example/live'), null);
  assert.equal(Broadcast.normalizeHttpUrl('file:///etc/passwd'), null);
  assert.equal(Broadcast.normalizeHttpUrl('not a URL'), null);
  assert.equal(Broadcast.normalizeHttpUrl('http://user:pass@example.com/live.m3u8'), null);
});

test('DirectCastTV playlist advertises the STARFALL channel and correct HLS URL', () => {
  const playlist = Broadcast.buildM3u({
    streamUrl: 'http://192.168.1.182:8088/live/starfall/index.m3u8',
    baseUrl: 'http://192.168.1.182:8090'
  });
  assert.match(playlist, /^#EXTM3U/m);
  assert.match(playlist, /tvg-id="starfall-live"/);
  assert.match(playlist, /tvg-chno="879"/);
  assert.match(playlist, /STARFALL — Galactic Network/);
  assert.match(playlist, /http:\/\/192\.168\.1\.182:8088\/live\/starfall\/index\.m3u8/);
  assert.match(playlist, /http:\/\/192\.168\.1\.182:8090\/broadcast-logo\.svg/);
});

test('invalid stream or base URLs cannot generate an M3U playlist', () => {
  assert.throws(() => Broadcast.buildM3u({ streamUrl: 'javascript:alert(1)', baseUrl: 'http://localhost:8090' }), /valid HTTP/);
  assert.throws(() => Broadcast.buildM3u({ streamUrl: 'http://localhost/live.m3u8', baseUrl: 'file:///tmp' }), /base URL/);
});

test('browser TV contains the dedicated broadcast presentation and styles', () => {
  const root = path.join(__dirname, '..');
  const html = fs.readFileSync(path.join(root, 'public/browsertv.html'), 'utf8');
  const css = fs.readFileSync(path.join(root, 'public/broadcast.css'), 'utf8');
  assert.match(html, /get\("broadcast"\)/);
  assert.match(html, /broadcastBug/);
  assert.match(css, /sf-broadcast-mode/);
  assert.match(css, /#joinPanel/);
  assert.match(css, /#lobby/);
});

test('broadcast renderer is included as a Docker Compose service', () => {
  const root = path.join(__dirname, '..');
  const compose = fs.readFileSync(path.join(root, 'docker-compose.yml'), 'utf8');
  assert.match(compose, /broadcast-renderer:/);
  assert.match(compose, /8088:8088/);
  assert.match(compose, /STARFALL_BROADCAST_STREAM_URL/);
  assert.ok(fs.existsSync(path.join(root, 'broadcast-renderer', 'index.js')));
  assert.ok(fs.existsSync(path.join(root, 'broadcast-renderer', 'Dockerfile')));
});
