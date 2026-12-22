# STARFALL 5.7.0

## Easier play and city production
- Replaced the brief tutorial with a practical, nine-step flight school covering the core loop, map movement, colonization, city production, research, combat, diplomacy, missions, and ending a cycle.
- Tapping an owned city on the map now opens its City Production window. The map inspector and radial menu also provide a direct **City · Train Units** action.
- City Production shows the active queue and every available ground/space unit, with clear reasons when an option is locked or unaffordable. Queueing production does not require moving the captain to the city.
- Kept district construction and ship refits in the existing Develop City flow.

## Home Assistant integration reliability
- Initial server polling no longer blocks integration setup when STARFALL is temporarily offline during a Home Assistant reboot. The device and panels load while the coordinator retries in the background.
- Clarified the exact custom_components folder layout and the correct **Add integration** workflow (not Add device), including the default Docker host URL.

## Validation
- JavaScript syntax, Python compilation, tests, JSON/YAML, and ZIP integrity are checked in this release. A live Home Assistant runtime is still required to verify the panel APIs on the target HA version.
