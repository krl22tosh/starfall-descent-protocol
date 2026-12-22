# STARFALL 4.2.0 — Civilization Supremacy

## Core game direction
- Shifted the primary victory objective from the shared Descent storyline to becoming the largest civilization in the Reach. Ascension, faction conquest, and Galactic Concord are now milestones rather than alternate victory shortcuts.
- Human captains now command independent civilizations. Existing 4.1 shared resources are divided evenly on migration; each captain retains their own existing technology progress.
- Players begin neutral. Alliances require a proposal and acceptance; war can be declared directly. Player fleet and city attacks are legal only while at war. Player-versus-player tactical battles include only the declaring side, its allies, and its enemies.
- Trade routes can connect a civilization's own cities or allied civilizations. Routes become inactive, stop producing income, and disappear from the map if the alliance ends.

## Civilization systems
- Added government choices: Republic, Technocracy, Merchant League, Militarist Directorate, and Ecological Compact.
- Added civic policies: balanced, industrial, research, expansion, prosperity, and defense.
- Added city production queues with progress, cancellation, and persistent queued districts.
- Added Trade Exchange, Resource Refinery, and Quantum Data Center districts. Existing Foundry, Lab, Farm, Housing, Shipyard, Barracks, and defensive districts remain available.
- Strategic deposits now feed industrial supply chains: titanium to Refineries, helium to Trade Exchanges, xenocrystal to Refineries, and rare earths to Data Centers.
- City queues, population growth, district specialization, and population/housing territory growth are processed each cycle.

## Rival civilizations and galaxy
- The Choir, Syndicates, and Helix now start with cities in addition to their strongholds.
- Rival civilizations independently grow cities, build districts, research technologies, and establish new colonies. Their existing fleet AI continues to attack player settlements and fleets.
- Player and rival borders use distinct faction colors on both phone and TV maps. The TV displays a live civilization leaderboard with city, territory, and power scores.
- Supremacy checks compare human empires and AI rivals. The leading civilization must have substantial territorial control and a decisive power lead.

## Phone / Android layout
- Reworked the player controller for one-screen phone operation: compact map HUD, four-column action grid, hidden redundant inspector on small screens, and viewport-fitted Map / Empire / Log tabs.
- Added dropdowns for technology selection and city management so all research branches and all owned cities remain reachable without scrolling.
- Compacted the join screen into a 3×3 class grid and removed unnecessary vertical overflow.
- Updated Android phone and Android TV Gradle metadata to version 4.2.0 / versionCode 420.

## Validation
- 33 automated tests pass, including separate treasuries and tech trees, neutral trade restrictions, alliance acceptance, city queues, rival AI development, and player-vs-player tactical battle access.
- JavaScript syntax checks pass.
- A live Docker/browser multiplayer session was not available in this build environment. Android APK rebuild was blocked because the Gradle distribution could not be downloaded; the updated Android source projects are included.
