# STARFALL 5.4.0 — Living Galaxy Operations

## Dynamic missions and contracts

- Added a rotating board of three faction contracts. Contracts include frontier survey, station assault, pirate bounty, nemesis assassination, refugee rescue, archive recovery, beacon defense, supply escort and derelict salvage.
- Captains may hold one active contract at a time. Contracts track progress and an optional objective, expire from the board, and pay individual civilization resources, research and captain XP.
- Rival AI civilizations can claim an offered contract, progress it over multiple cycles and win a strategic reinforcement reward before a human captain claims it.

## Exploration expeditions

- Dedicated explorers, scouts and ranger teams can start a three-stage expedition at a discovered anomaly or derelict.
- Expeditions progress one stage per cycle while the expedition team remains at the site and hostile forces do not contest the area.
- Derelict wrecks can unlock the Precursor Interceptor ship blueprint. Other precursor archives can unlock the unique Precursor Archive district (+6 research and +2 crystals per cycle).

## Living galactic conflicts

- Pirate blockade raiders periodically appear near active trade lanes. Hostile ships near a route endpoint suspend that route's income until the threat is removed.
- Hostile orbital stations complete defensive refits every five cycles if left intact, increasing armor, hull, attack and range.
- Refugee distress calls spawn visible noncombatant convoy ships near player colonies. Captains can rescue them by reaching the convoy and spending 30 food and one action; a nearby colony gains population.
- Strategic resource rushes temporarily double the stockpile output of a mine on the affected deposit.
- The adaptive director compares civilization strength. It escalates against a leading empire with coordinated hostile strike groups and offers periodic emergency supplies to a struggling civilization.

## Logistics and commanders

- Supply Convoys can be launched from one owned colony to another. They autonomously move one hex per cycle, can be intercepted, and earn escort progress when a friendly warship stays within one hex.
- Commander ships now carry persistent personalities, specializations, commendations, rivalries, scars and legend. Personalities and specializations grant passive stat bonuses.
- At commander level 8, a commander can spend an ability point on Legendary Protocol for +2 attack, +1 movement and +1 sensor range.

## Player and TV presentation

- Phone Intel tab now includes contract offers/progress, expedition stages, convoy status, refugee distress calls and commander biography.
- The phone action panel adds expedition start, refugee rescue and supply convoy launch actions where applicable.
- TV operations card now includes active contracts, expedition stages, convoy status, refugee alerts and adaptive director pressure.
- Resource rush and refugee locations are marked on both galaxy maps.

## Compatibility and verification

- Existing saves are migrated by initializing the new galactic state and commander biography fields without replacing existing campaign data.
- Browser-first build. Android and Android TV Gradle metadata is updated to version 5.4.0 / versionCode 540; existing APK binaries are retained unchanged and were not compiled or tested.
