'use strict';

function normalizeHttpUrl(value) {
  try {
    const url = new URL(String(value || '').trim());
    if (!['http:', 'https:'].includes(url.protocol)) return null;
    if (!url.hostname || url.username || url.password) return null;
    return url.toString();
  } catch (_) {
    return null;
  }
}

function buildM3u({ streamUrl, baseUrl }) {
  const stream = normalizeHttpUrl(streamUrl);
  const base = normalizeHttpUrl(baseUrl);
  if (!stream) throw new TypeError('A valid HTTP(S) stream URL is required.');
  if (!base) throw new TypeError('A valid HTTP(S) STARFALL base URL is required.');
  const logo = new URL('/broadcast-logo.svg', base).toString();
  return [
    '#EXTM3U',
    '#EXTINF:-1 tvg-id="starfall-live" tvg-name="STARFALL — Galactic Network" tvg-chno="879" tvg-logo="' + logo + '" group-title="STARFALL",STARFALL — Galactic Network',
    stream,
    ''
  ].join('\n');
}

module.exports = { normalizeHttpUrl, buildM3u };
