# Upgrade to STARFALL 10.6.2

1. Back up the existing `data/` directory.
2. Extract this release over the existing project directory.
3. Preserve your existing `.env` and `data/` directory. Do not replace either with archive placeholders.
4. Rebuild and restart with `docker compose up -d --build`.
5. Open the Bridge and hard-refresh the browser (Ctrl+F5).
6. Confirm `/healthz` reports version `10.6.2`.

Tap any known distant hex and choose **PLOT LONG COURSE**. The planner displays the route cost and moves the unit along the first affordable leg. Continue the course in later cycles by selecting the same destination again.

The **ⓘ GUIDE** map control opens the tile and icon reference. Use zoom controls or pinch to enlarge hexes further.
