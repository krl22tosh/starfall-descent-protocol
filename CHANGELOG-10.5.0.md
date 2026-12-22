# STARFALL 10.5.0 — The 3D Galaxy

## Graphics
- Introduced a shared lightweight WebGL scene renderer across browser player, Android WebView player and Android TV/Shield bridge.
- Converted the strategic galaxy surface to raised 3D hex terrain with depth shading and terrain-specific colors.
- Added 3D planetary spheres, orbital rings, singularity geometry, asteroid clusters and beacon markers.
- Added 3D colony pads/building silhouettes, strongholds and fleet ship meshes.
- Added persistent 3D/2D view switching and graceful 2D fallback for unsupported/lost WebGL contexts.
- Retained the existing 2D input layer so all map selection and touch gestures continue to work.
- Limited the WebGL drawing cadence and uses low-power GPU preference for mobile and TV devices.

## Platform and release
- Updated Node, server health endpoint, Android phone and Android TV version metadata to 10.5.0.
- No save schema change; existing campaigns and `data/` are preserved.
