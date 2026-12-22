from __future__ import annotations

from pathlib import Path
import voluptuous as vol
import logging

from homeassistant.core import HomeAssistant, ServiceCall
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import Platform
from homeassistant.components import panel_custom
from homeassistant.components.http import StaticPathConfig
from homeassistant.helpers import config_validation as cv

from .const import DOMAIN, PLATFORMS, SERVICE_GM_ACTION, SERVICE_DELETE_PLAYER, SERVICE_REFRESH, SERVICE_NEW_GALAXY
from .coordinator import StarfallCoordinator

_LOGGER = logging.getLogger(__name__)


async def async_setup(hass: HomeAssistant, config: dict) -> bool:
    return True


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    # Drop the legacy STARFALL bearer token from existing Home Assistant config entries.
    if "token" in entry.data:
        hass.config_entries.async_update_entry(entry, data={"url": entry.data["url"]})
    coordinator = StarfallCoordinator(hass, entry)
    # Do not let a temporarily-offline game server prevent the integration,
    # device, and sidebar panels from loading after a Home Assistant reboot.
    # The coordinator keeps retrying on its normal polling interval.
    await coordinator.async_refresh()
    if not coordinator.last_update_success:
        _LOGGER.warning("STARFALL server is not reachable yet; loading the integration offline and retrying in the background")
    hass.data.setdefault(DOMAIN, {})[entry.entry_id] = coordinator
    await hass.config_entries.async_forward_entry_setups(entry, [Platform.SENSOR])

    if not hass.data[DOMAIN].get("services_registered"):
        async def handle_action(call: ServiceCall):
            action = call.data["action"]
            text = call.data.get("text")
            for coord in hass.data.get(DOMAIN, {}).values():
                if isinstance(coord, StarfallCoordinator):
                    await coord.action(action, text)
                    return

        async def handle_delete(call: ServiceCall):
            for coord in hass.data.get(DOMAIN, {}).values():
                if isinstance(coord, StarfallCoordinator):
                    await coord.delete_player(call.data["player_id"])
                    return

        async def handle_refresh(call: ServiceCall):
            for coord in hass.data.get(DOMAIN, {}).values():
                if isinstance(coord, StarfallCoordinator):
                    await coord.async_request_refresh()
                    return

        hass.services.async_register(
            DOMAIN, SERVICE_GM_ACTION, handle_action,
            schema=vol.Schema({vol.Required("action"): vol.In([
                "pause", "resume", "advance", "restart_same", "restart_new",
                "quick", "standard", "end", "grant", "set_objective", "difficulty",
                "doom", "timer", "traitor", "surge", "leviathan", "spawn", "scene"
            ]), vol.Optional("text"): cv.string}),
        )
        hass.services.async_register(
            DOMAIN, SERVICE_DELETE_PLAYER, handle_delete,
            schema=vol.Schema({vol.Required("player_id"): cv.string}),
        )
        async def handle_new_galaxy(call: ServiceCall):
            for coord in hass.data.get(DOMAIN, {}).values():
                if isinstance(coord, StarfallCoordinator):
                    await coord.new_galaxy(
                        call.data["map_id"], call.data.get("seed"),
                        call.data.get("randomize_contents", False),
                    )
                    return

        hass.services.async_register(DOMAIN, SERVICE_REFRESH, handle_refresh)
        hass.services.async_register(
            DOMAIN, SERVICE_NEW_GALAXY, handle_new_galaxy,
            schema=vol.Schema({
                vol.Required("map_id"): cv.string,
                vol.Optional("seed"): vol.Coerce(int),
                vol.Optional("randomize_contents", default=False): cv.boolean,
            }),
        )
        hass.data[DOMAIN]["services_registered"] = True

    # Register the websocket command independently: panel registration can fail or
    # already exist after a reload, but the map endpoint must still be available.
    if not hass.data[DOMAIN].get("websocket_registered"):
        try:
            from .websocket import async_setup_websocket
            async_setup_websocket(hass)
            hass.data[DOMAIN]["websocket_registered"] = True
        except Exception:
            _LOGGER.exception("STARFALL websocket command registration failed")

    if not hass.data[DOMAIN].get("panel_registered"):
        panel_dir = Path(__file__).parent / "www"
        try:
            await hass.http.async_register_static_paths([
                StaticPathConfig("/starfall_static", str(panel_dir), cache_headers=False)
            ])
            await panel_custom.async_register_panel(
                hass,
                webcomponent_name="starfall-command-panel",
                frontend_url_path="starfall",
                sidebar_title="STARFALL",
                sidebar_icon="mdi:space-station",
                module_url="/starfall_static/starfall-panel.js",
                embed_iframe=False,
                trust_external=False,
                require_admin=True,
            )
            await panel_custom.async_register_panel(
                hass,
                webcomponent_name="starfall-player-panel",
                frontend_url_path="starfall-player",
                sidebar_title="STARFALL Player",
                sidebar_icon="mdi:controller-classic",
                module_url="/starfall_static/starfall-player-panel.js",
                embed_iframe=False,
                trust_external=False,
                require_admin=False,
            )
            hass.data[DOMAIN]["panel_registered"] = True
        except Exception:
            # The sensor/device and services should still load if a frontend
            # panel API differs between Home Assistant releases.
            _LOGGER.exception("STARFALL device loaded, but sidebar panel registration failed")
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    unload_ok = await hass.config_entries.async_unload_platforms(entry, [Platform.SENSOR])
    if unload_ok:
        hass.data[DOMAIN].pop(entry.entry_id, None)
    return unload_ok
