from homeassistant.components import websocket_api

from .const import DOMAIN
from .coordinator import StarfallCoordinator


@websocket_api.websocket_command({"type": "starfall/map"})
@websocket_api.async_response
async def websocket_map(hass, connection, msg):
    if not connection.user.is_admin:
        connection.send_error(msg["id"], websocket_api.ERR_UNAUTHORIZED, "Administrator access required")
        return
    coordinator = next(
        (item for item in hass.data.get(DOMAIN, {}).values() if isinstance(item, StarfallCoordinator)),
        None,
    )
    if coordinator is None or not coordinator.data:
        connection.send_error(msg["id"], "not_ready", "STARFALL has not supplied a map yet")
        return
    state = coordinator.data
    connection.send_result(msg["id"], {
        "width": state.get("W", 0),
        "height": state.get("H", 0),
        "tiles": state.get("tiles", {}),
        "fleets": state.get("adminFleets", state.get("fleets", [])),
        "colonies": state.get("colonies", []),
        "strongholds": state.get("adminStrongholds", state.get("strongholds", [])),
        "beacons": state.get("beacons", []),
        "turn": state.get("turn", 0),
    })


def async_setup_websocket(hass):
    websocket_api.async_register_command(hass, websocket_map)
