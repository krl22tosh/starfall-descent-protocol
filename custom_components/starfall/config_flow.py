from __future__ import annotations

import voluptuous as vol
from aiohttp import ClientError, ClientTimeout
from homeassistant import config_entries
from homeassistant.core import HomeAssistant
from homeassistant.helpers.aiohttp_client import async_get_clientsession
from homeassistant.data_entry_flow import FlowResult

from .const import DOMAIN, CONF_URL


def _schema(defaults=None):
    defaults = defaults or {}
    return vol.Schema({
        vol.Required(CONF_URL, default=defaults.get(CONF_URL, "http://192.168.1.182:8090")): str,
    })


async def _validate(hass: HomeAssistant, url: str) -> None:
    session = async_get_clientsession(hass)
    base = url.rstrip("/")
    async with session.get(
        f"{base}/api/admin/state",
        timeout=ClientTimeout(total=8),
    ) as response:
        if response.status != 200:
            raise ValueError("cannot_connect")
        payload = await response.json()
        if not payload.get("ok") or "state" not in payload:
            raise ValueError("cannot_connect")


class StarfallConfigFlow(config_entries.ConfigFlow, domain=DOMAIN):
    VERSION = 1

    async def async_step_user(self, user_input=None) -> FlowResult:
        errors = {}
        if user_input is not None:
            url = user_input[CONF_URL].strip().rstrip("/")
            try:
                await _validate(self.hass, url)
                await self.async_set_unique_id(url.lower())
                self._abort_if_unique_id_configured()
                return self.async_create_entry(
                    title=f"STARFALL ({url})",
                    data={CONF_URL: url},
                )
            except ValueError as err:
                errors["base"] = str(err)
            except (ClientError, TimeoutError):
                errors["base"] = "cannot_connect"
        return self.async_show_form(
            step_id="user", data_schema=_schema(user_input), errors=errors
        )
