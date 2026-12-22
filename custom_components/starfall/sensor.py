from __future__ import annotations

from homeassistant.components.sensor import SensorEntity
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import DOMAIN


class StarfallSensor(CoordinatorEntity, SensorEntity):
    _attr_has_entity_name = True
    _attr_suggested_object_id = "starfall_game"

    def __init__(self, coordinator, unique_suffix, name, value_fn, attrs_fn):
        super().__init__(coordinator)
        self._attr_unique_id = f"{DOMAIN}_{unique_suffix}"
        self._attr_name = name
        self._value_fn = value_fn
        self._attrs_fn = attrs_fn
        self._attr_device_info = {
            "identifiers": {(DOMAIN, coordinator.base_url)},
            "name": "STARFALL Game Server",
            "manufacturer": "STARFALL",
            "model": "Descent Protocol",
        }

    @property
    def native_value(self):
        return self._value_fn(self.coordinator.data or {})

    @property
    def extra_state_attributes(self):
        return self._attrs_fn(self.coordinator.data or {})


async def async_setup_entry(hass, entry, async_add_entities):
    coordinator = hass.data[DOMAIN][entry.entry_id]
    async_add_entities([
        StarfallSensor(
            coordinator, "game", "Game",
            lambda d: d.get("turn", 0),
            lambda d: {
                "player_url": f"{coordinator.base_url}/player",
                "phase": d.get("phase"), "paused": d.get("paused"),
                "resolving": d.get("resolving"), "mode": d.get("mode"),
                "turn_based": True,
                "scenario_count": d.get("scenario_count", 0),
                "scenario_catalog": [
                    {k: x.get(k) for k in ("id", "name", "category", "description")}
                    for x in (d.get("scenario_catalog") or [])[:100]
                ],
                "difficulty": d.get("diff"), "objective": d.get("objective"),
                "players": [
                    {k: x.get(k) for k in ("id", "name", "level", "class", "score", "xp", "kills", "fleets", "colonies", "territory", "down")}
                    for x in ((d.get("admin") or {}).get("players") or [])[:32]
                ],
                "stats": {
                    k: (d.get("admin") or {}).get(k)
                    for k in ("playerCount", "fleetCount", "colonyCount", "hostileCount", "beaconCount", "mapExplored", "mapTotal")
                },
            },
        ),

    ])
