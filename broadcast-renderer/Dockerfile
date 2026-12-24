FROM mcr.microsoft.com/playwright:v1.55.0-noble

ENV DEBIAN_FRONTEND=noninteractive \
    DISPLAY=:99 \
    XDG_RUNTIME_DIR=/tmp/runtime-pwuser \
    PORT=8088 \
    BROADCAST_WIDTH=1280 \
    BROADCAST_HEIGHT=720 \
    BROADCAST_FPS=20

RUN apt-get update && apt-get install -y --no-install-recommends \
      ffmpeg xvfb pulseaudio \
      fonts-liberation fonts-noto-color-emoji \
    && rm -rf /var/lib/apt/lists/*

WORKDIR /app
COPY package.json ./
RUN npm install --omit=dev --no-audit --no-fund
COPY index.js ./

RUN mkdir -p /data/live/starfall /tmp/runtime-pwuser && chmod 700 /tmp/runtime-pwuser && chown -R pwuser:pwuser /app /data /tmp/runtime-pwuser
USER pwuser

EXPOSE 8088
VOLUME ["/data"]
HEALTHCHECK --interval=15s --timeout=5s --start-period=90s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:8088/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"

CMD ["node", "index.js"]
