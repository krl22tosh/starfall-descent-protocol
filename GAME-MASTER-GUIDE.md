# STARFALL Game Master guide

## Responsibilities
The /gm console manages campaign setup, players, scenarios, simulation state, optional AI/audio services, narration and event tools. It controls the same authoritative server used by player and TV clients.

## Start a session
1. Start the server and verify /healthz.
2. Open /gm and inspect the loaded campaign.
3. Decide whether to continue the saved campaign or create a new one.
4. Review scenario, galaxy and victory settings.
5. Configure optional AI, narration, radio and HA lighting only if their services exist.
6. Open /tv on the shared display.
7. Invite players using the player QR or /mobile.

## Scenarios and galaxy generation
The HA integration documentation describes 41 named scenario IDs exposed through the scenario_catalog sensor attribute. The deployed GM UI and server are authoritative for the actual catalogue and options. Review map identity, seed, randomization, shape/size, resources, buildable locations, rivals, neutral powers, hazards, ancient sites, discoveries, threats and event settings when exposed. Do not rely on old parameter lists without checking the live build.

A numeric seed supports reproducibility with the same generator version and settings. Randomize-contents behavior depends on the selected scenario and current implementation.

## Campaign controls
The server/integration document GM actions including pause, resume, advance, restart same, restart new, quick/standard setup, difficulty, objectives, selected events, spawn, supply grants and scene controls. Use the live UI for exact options. Restart/new galaxy and delete-player actions are destructive. Back up data/ and warn players before using them.

## Players and QR
/api/join-qr creates the player QR and points to /mobile. /api/app-qr is for app downloads. Do not publish player private credentials.

## Optional AI
The server supports an OpenAI-compatible endpoint. Current source defaults include model label llama3.2:3b, hybrid empire AI, decision interval four cycles, timeout 6500 ms, visual AI disabled and vision model label moondream:v2. These are defaults, not proof a model is installed or reachable. Configure the endpoint and model in GM settings or environment variables, then test connectivity. Begin with AI disabled or limited on a modest homelab CPU and enable one feature at a time.

## Narration and radio
Optional server TTS uses a compatible /v1/audio/speech endpoint; Kokoro-compatible services are one example. The TV browser may require one OK/remote interaction to permit audio. SUB/WAVE radio has a separate stream URL setting; use the actual endpoint of your radio service.

## Home Assistant lighting
Optional game lighting uses the HA REST API and a Home Assistant long-lived access token. Configure the HA URL, token and selected light entities. Store the token securely and disable the feature if you do not want game events to control lights.

## Operations checklist
Verify loaded campaign, player roster, TV/phone reconnection, pause/readiness/cycle state and current backup. Keep GM access on a trusted LAN/VPN; the server does not have a separate STARFALL GM token.
