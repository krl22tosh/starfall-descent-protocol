# STARFALL troubleshooting

## Server will not start
Check docker compose ps and docker compose logs --tail=200 starfall. Confirm Docker/Compose, port 8090 availability, writable ./data storage, and rebuild with docker compose up -d --build after source/dependency changes.

## Browser cannot connect
Check /healthz from the affected device. Use the host LAN IP, not localhost. Check VLAN/firewall/guest Wi-Fi client isolation. Set PUBLIC_URL to the address clients can reach if QR codes point to the wrong host. Inspect server logs for Socket.IO errors.

## Wrong QR destination
/api/join-qr is the player QR and opens /mobile. /api/app-qr is for Android app downloads. Set PUBLIC_URL when auto-detection is unsuitable.

## Missing or reset campaign
Confirm Compose is running from the intended project directory because ./data is relative to it. Check data/campaign.json exists and is readable. Preserve current data before attempting a restore. Never use docker compose down -v or delete data during diagnosis.

## Command rejected
Check unit selection, destination, movement/action capacity, unit condition and target eligibility. The server validates actions; a visible UI button does not guarantee a command is legal.

## AI or narration unavailable
AI is optional. Check endpoint reachability from inside the container, model name, API key and API compatibility. Disable optional AI if the model service is overloaded. TTS and browser narration are separate paths.

## Home Assistant lighting unavailable
Check HA URL reachability, long-lived token validity and exact light entity IDs. Disable the feature if unwanted changes occur.

## Android / Shield connection
Use the server LAN URL, never localhost. Ensure the device can reach port 8090. Compare APK and server release versions. Test the browser route to distinguish server issues from native-app issues.

## Bug report
Include server release/commit, device/browser, route, player count, reproducible steps, expected/actual behavior and sanitized logs. Never publish API keys, HA tokens, private player tokens or campaign files containing credentials.
