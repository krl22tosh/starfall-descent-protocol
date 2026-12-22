# STARFALL 5.0.0 — The Civilization Era Update

## The civilization is the main game
- Added four civilization eras: Frontier, Industrial, Stellar, and Ascendant. Era advancement requires a combination of owned technology, cities, population, and territory; eras also grant economic bonuses.
- Expanded civilization supremacy scoring to include city population, districts, specializations, territorial control, fleets, technology, era advancement, and treasury strength.
- Added five timed, influence-funded civilization edicts: Industrial Mobilization, Research Consortium, Frontier Charter, Public Works, and Fortress Protocol. Edicts last three production cycles and cannot be stacked.
- Added seven city specializations: Balanced, Industrial, Science, Agriculture, Commerce, Fortress, and Extraction. Specializations change actual city output; reorganizing a city costs influence and is limited to once per cycle.
- Added five advanced city districts: Cognition Academy, Planetary Biosphere, Interstellar Trade Hub, Orbital Works, and Planetary Shield Dome.
- Increased district capacity as cities grow, so population and city tiers matter beyond border expansion.

## Rival civilizations and the living galaxy
- Rival city growth can reach larger populations; rivals expand to more settlements and receive faction-specific city specializations.
- Rival colonies continue building and researching independently; their expanding cities recalculate territorial control.
- Era and specialization data are derived or migrated safely for existing saves; existing campaign state, player identity, cities, alliances, fleets, and exploration are preserved.

## Phone and Android
- Added an era advancement meter, active edict status, edict selection, and city specialization controls to the player console.
- Added viewport-fitted styles for the civilization command screen and compact city controls for phone displays.
- Android phone and Android TV source projects are versioned 5.0.0 / versionCode 500. The ZIP retains legacy debug APK binaries; fresh APKs require a local Android SDK / Gradle build.

## Validation
- 38 automated tests pass, including the full prior 4.2 suite plus era progression, edict spending/duration, city specialization, and production output.
- Node syntax checks pass for the server, engine, turn resolver, and phone client.
- ZIP integrity is checked at packaging time. Live Docker deployment, physical-device viewport validation, and Android APK rebuild remain environment-dependent and are not claimed as completed.
