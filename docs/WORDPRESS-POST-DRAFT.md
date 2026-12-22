# STARFALL: Building a Living Galaxy With AI as a Development Team

STARFALL is a multiplayer science-fiction galactic strategy project built around a shared universe. Players connect from browser and mobile interfaces while a shared TV display presents the galaxy. The server keeps the campaign state authoritative so players are interacting with one world rather than separate local games.

The design brings together exploration, settlement, resource development, research, fleets, diplomacy, independent civilizations, galactic events, and a frontier that can grow as explorers push beyond mapped space. The project also includes a Game Master console for campaign setup and management, browser-based player controls, Android and Android TV client projects, and an optional Home Assistant command bridge.

## How to install it

The simplest deployment is Docker on a Linux host. Install Docker Engine and Docker Compose, clone the repository, create a persistent data directory, configure PUBLIC_URL to the server's LAN address, and start the stack:

```bash
git clone https://github.com/krl22tosh/starfall-descent-protocol.git
cd starfall-descent-protocol
mkdir -p data
docker compose up -d --build
```

The supplied Compose file publishes host port 8090 to container port 8080 and persists the campaign under ./data. Check the server at /healthz. The Game Master interface is /gm, the desktop player interface is /play, phone browser controls are /mobile, and the shared TV renderer is /tv. The /browsertv route provides a browser-based TV alternative.

Back up data/ and .env before updates. The Game Master API has no separate STARFALL application token, so the server should remain on a trusted LAN or private VPN rather than being exposed directly to the internet. Full installation, player, GM, Android/Shield, Home Assistant, configuration, and troubleshooting guides are in the repository.

## The way the game is played

Players join the same campaign, establish a civilization and captain, and begin with an expedition rather than a mature empire. The current project notes describe a flagship and Settler Convoy, nearby founding-site recommendations, and a process of choosing where to establish the first settlement. From there, players explore, develop colonies, manage resources and logistics, research technologies, build fleets, encounter independent powers, and respond to events and threats.

The Living Frontier is a core idea: exploration should not just uncover a fixed map. As the frontier expands, connected new geography can be generated and retained in the campaign. The galaxy should feel like a place worth discovering, including before other civilizations are encountered.

STARFALL is still an evolving project. The repository documents systems and features, but a feature list is not the same as proof that every mechanic is perfectly balanced or validated on every phone, browser, and TV device. The installation and player guides distinguish documented behavior from areas that need real-device testing.

## An honest account of the AI collaboration

I created and directed STARFALL, but I did not develop it by writing every line of code alone. I used Claude, ChatGPT, and Google AI tools, all on their free tiers. I would bounce ideas, code, and proposed solutions between the assistants: ask one to suggest an approach, take that answer to another for criticism or alternatives, compare their reasoning, and iterate when they disagreed.

That process was useful because each assistant could surface different possibilities, catch some mistakes, or challenge assumptions made by another. I supplied the creative vision, gameplay goals, platform requirements, priorities, feedback, and final decisions. The AI tools helped with research, architecture, programming, debugging, tests, and documentation. I reviewed the output, tried the builds, identified problems, and directed the next changes.

So the honest description is a human-led project built with AI assistance from multiple tools—not a solo hand-coded project, and not a product autonomously conceived, tested, and shipped by AI. The collaboration was iterative, and the free-tier tools were used as a kind of informal cross-review team.

Explore the source and documentation: https://github.com/krl22tosh/starfall-descent-protocol
