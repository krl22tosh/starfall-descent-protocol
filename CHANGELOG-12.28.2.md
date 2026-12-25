# STARFALL 12.28.2 — Shield High-End Graphics Profile

Karl (2026-12-24 evening): "Can we make use of the Nvidia Shields graphics
card" — with the projector staying lean.

## Why

12.28.0 rightly made the Android TV app lean (2D default, MEDIUM start,
gated layers) for the HY300 Pro projector (720p, ~1 GB RAM). The same
defaults held back the NVIDIA Shield (Tegra GPU, 1080p): the WebView and
the two WebGL layers (spacefx backdrop, 3D overlay) already run on its
GPU, but the 3D layer's backing store was capped at DPR 1.5 (upscaled =
blur at the Shield's DPR 2), the backdrop at DPR 1.0, and quality started
at MEDIUM with the 3D overlay off.

## Device profiles (`public/device-profile.js`)

Classified once at page load; profiles set defaults only — a stored user
choice (graphics quality, 2D/3D toggle) always wins.

- **high (Shield-class)** — HIGH quality start, 3D overlay on, 3D layer
  DPR cap 2 (native), spacefx cap 1.5, stage dim under 3D softened
  0.42 → 0.62 so the map stays readable. Detection: TV-app bridge
  `deviceInfo()` (model/manufacturer/device/hardware/board, memory class,
  total RAM, cores — new in the Android TV app), with user-agent and
  WebGL-renderer (Tegra) fallbacks; a strong unknown TV box (≥2.5 GB RAM)
  also earns high.
- **lean (projector / unknown TV)** — unchanged 12.28.0 behaviour:
  MEDIUM start, 2D default, caps 1.5/1.0.
- **browser** — unchanged: HIGH, 3D.

Adaptive quality still steps down under load on every profile; dropping
below HIGH also sheds the raised WebGL DPR caps. The display panel now
shows profile + live fps (e.g. `SHIELD · HIGH-END · GRAPHICS AUTO · HIGH
· 58 FPS`) so Shield vs projector is verifiable from the couch.

Note: if 2D was toggled on the Shield before, that stored choice wins —
tap 3D VIEW once. Same for a stored graphics quality.

## Validation

New `test/12-28-2-shield-profile.test.js` (classification, defaults,
user-override, wiring, versions). Full suite, parse-check, boot routes in
the PR. Real fps/sharpness on Shield/projector is Karl's couch test.
