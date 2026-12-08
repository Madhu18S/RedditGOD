Conversation Log
gimme a compelte in detail explanation of the game createed so far

Here is a complete breakdown of DOOMSDAY CONTRAPTION 3D, how its three levels connect, and how the codebase is structured.

1. Core Architecture & Tech Stack

The game is built with Three.js (^0.170.0) and Vite (^6.0.0), running all three levels inside a single unified 3D grid engine so art, camera controls, and data flow seamlessly from stage to stage.

Entry & Shell: index.html and style.css render the full-viewport WebGL canvas flanked by a top Reddit-style navigation bar, a Doomsday Forecast banner, left/right glassmorphic HUD panels, a bottom action bar, and modals.
Game Loop & State Manager: main.js (GameApp) manages the THREE.WebGLRenderer (with PCFSoftShadowMap), PerspectiveCamera (45° FOV), OrbitControls (drag to orbit, scroll to zoom), Raycaster tile picking, inventory state, localStorage persistence (doomsday_contraption_3d_v1), and stage switching (maze → machine → apocalypse).
3D Models & VFX: meshes.js procedurally builds all 3D geometry (TILE_SIZE = 1.6, mapped via gridToWorld) and handles 3D burst particles (ParticleFX).
Procedural Audio: audio.js (SoundFX) synthesizes 10 Web Audio sound effects (step, pickup, brew, place, spring, fan, zap, boom, win, fail) with zero external audio files.
Seeds & 3-Day Cycle: constants.js uses mulberry32(hashString(...)) so Daily Seed mode (YYYY-MM-DD) generates the exact same maze and machine chamber for every player each day. A Practice Seed toggle lets you roll new seeds anytime, and getCycleDayFromDate() tracks the 3-day apocalypse cycle (with a ⚡ Jump to Apocalypse Test button to jump straight to Day 3).
2. Level 1 — The Daily Seeded Lab Maze (mazeLevel.js)

Level 1 is a stamina-limited route-planning puzzle where you scavenge the parts and chemicals you will need later.

Maze Generation: A 9×9 grid carved with a recursive backtracker starting at (1, 1), then braided (28% wall-removal chance on internal dividers) to create loops and strategic route trade-offs. The Exit Airlock sits at (7, 7).
Fog of War & Stamina: You start with 28 moves (maxStamina = 28). Moving costs 1 stamina and reveals tiles within Manhattan distance ≤ 2. Adjacent walkable tiles highlight blue, while the Exit Airlock glows green.
Deterministic Loot & Ghosts: Each seeded maze places:
10 Machine Parts: 3 Conveyor Belts, 3 Coil Springs, 2 Turbo Fans, 1 Pulse Magnet, 1 Tesla Switch.
7 Chemical Vials: 2 Nitro, 2 Cryo, 2 Bouncy Goo, 1 Acid.
3 Reddit Ghost Markers: u/RubeGoldbergFan, u/NitroJunkie, u/GridWizard99 placed on maze corridors.
Controls & Soft-Lock Guard: Move with WASD, Arrow keys, or by clicking adjacent glowing 3D tiles. Reaching (7, 7)—or running out of battery—extracts you to the next stage. ensureStarterKit() guarantees you always enter Level 2 with at least 4–5 usable parts (3 Conveyors, 1 Spring, 1 Fan if < 4 parts) and 1 Nitro + 1 Acid if you have zero vials/brews.
3. Catalyst Alchemy Bench (constants.js & main.js)

Available in Level 1 and Level 2, the 2-slot Catalyst Flask lets you mix any two collected vials into 10 unique Chemical Infusions (BREW_RECIPES):

Vial Pair	Brewed Infusion	Chaos Bonus	Machine / Apocalypse Effect
Nitro + Nitro	💥 Hyper-Nitro	+90	+2 tile rocket launch & 3×3 blast
Cryo + Nitro	🌋 Thermal Shock	+110	Propels +2 tiles & freezes zombies
Goo + Nitro	🧪 Plasma Slime	+105	Super-bounce + AoE splash damage
Acid + Nitro	☢️ Melter Bomb	+120	Shatters cracked walls + high damage
Cryo + Cryo	🧊 Absolute Zero	+85	Core glides +2 extra tiles on ice
Cryo + Goo	💎 Shatter Gel	+100	Reflects + freezes entire lane
Acid + Cryo	🟣 Frost Bite	+100	Melts walls & slows zombies
Goo + Goo	🪀 Mega Polymer	+85	+2 extra bounce range
Acid + Goo	🟩 Corrosive Tar	+110	Melts hazards & traps zombies
Acid + Acid	☠️ Apex Solvent	+95	Vaporizes blockers & Brute armor
4. Level 2 — Machine Duel (machineLevel.js)

Level 2 is a 7×7 3D Rube Goldberg test chamber where your scavenged parts and brewed infusions are tested—and saved for Level 3.

Board Setup: Seeded Start Emitter on x = 0 (launching East) and Gold Vault Goal on x = 6, with up to 2 solid walls, 2 purple cracked walls (meltable with Acid or Nitro infusions), and up to 2 Bonus Chaos Orbs (+100 chaos points each).
Building & Infusing:
Click a part in the left palette and click an empty tile to place it; click again or press R to rotate (N/E/S/W); right-click (or use the Remove tool) to pick it back up with a full refund.
Select a brewed infusion in the left HUD and click any placed part on the board to give it a glowing chemical aura ring and mutated behavior.
Machine Parts (PARTS):
Conveyor Belt (25 chaos pts): Redirects the Power Core and moves it 1 tile.
Coil Spring (40 chaos pts): Launches the core 2 tiles and can jump over 1 solid wall if the landing tile is open.
Turbo Fan (35 chaos pts): Blows the core 2 tiles in its facing direction.
Pulse Magnet (45 chaos pts): Pulls the core onto itself from up to 2 unobstructed tiles along cardinal lines and redirects it.
Tesla Switch (65 chaos pts): Zaps for an extra +65 chaos bonus when triggered.
Simulation & Dual Competition Scoring:
Pressing RUN MACHINE (or Space) steps the blue Power Core every 230ms (up to 28 ticks).
Reaching the Gold Vault awards two scores:
Minimalist Efficiency: max(100, 1000 - partsUsed * 85) (rewards fewer parts).
Mad Scientist Chaos: combines part points, infusion bonuses, +55 per melted cracked wall, +100 per Bonus Orb, +30 per part triggered, and +60 per unique chemical used.
Your score posts to the Daily Reddit Duel leaderboard, generates a Copy Reddit Comment Card, and saves your machine blueprint to localStorage for Level 3.
5. Level 3 — Day-3 Apocalypse (apocalypseLevel.js)

Level 3 is a 7×9 3D Bunker Courtyard defense where your saved Level-2 contraptions become automated zombie defenses.

Auto-Deployed Blueprints: Up to your last 2 saved Level-2 machines deploy onto the courtyard aimed North toward the spawn line (or a 4-part Emergency Prototype Defense Grid deploys if you jumped straight to Level 3). You can click deployed parts to rotate them or place leftover inventory parts between/during waves.
3 Escalating Zombie Waves (Bunker HP: 5 / 5):
Wave 1: 3 Shamblers (3 HP) + 1 Runner (2 HP, moves 2 tiles/tick).
Wave 2: 2 Runners + 1 Shambler + 2 Armored Brutes (5 HP, reduces incoming hits by 1 until armor is melted by Acid).
Wave 3: 3 Armored Brutes + 2 Runners + 2 Shamblers.
How Your Machine Fights (0.85s ticks):
Automated Defense Core: Each tick, the Defense Core hops to the next deployed part and pulses its damage/knockback/freeze/armor-melt effect onto zombies within range (1 tile, or 2 tiles for Fans and Magnets).
Direct Traps: Zombies stepping onto a contraption tile take direct trap damage (2 base, 3 for Tesla Switch, +2 if infused), get pushed back (2 tiles by Springs, 1 by Fans/Conveyors), frozen (1 turn by Cryo), or stripped of armor (Acid).
Emergency Chemical Drops (Active Ability): During waves, choose Nitro Blast (3 DMG + knockback), Cryo Freeze (2-turn stun + 1 DMG), or Acid Rain (melts Brute armor + 2 DMG) on a 5s cooldown and click any courtyard tile to strike within Manhattan distance ≤ 2.
Outcome: Surviving all 3 waves (or losing all 5 Bunker HP) opens the Apocalypse summary modal with kills, remaining HP, and a copyable Reddit Share Card.
2. Let's improve each level
Level 1: The Maze — scavenging and experimentation
[Game levels: top-down verses bottom-up design strategy - 2D and 3D Art - GameDev.net](https://images.openai.com/static-rsc-4/-tDVjGT7bWkJ-b8DNjwANhEbd3irBs82nprQEN0odqX7ZEQLaPdxues7DwUsWm0Ls-cWhM82vK4zqQdhQ2iM4R4KKlcSt9CAB6iViF1PMKloXK8F2G7uW9l5xEMLESnXRwRXZuceGmoRzFTD6btoaokv2NgKqvNfwCx1GDEcUwM?purpose=inline)
[Abandoned laboratory Photos - Download Free High-Quality Pictures | Magnific (formerly Freepik)](https://images.openai.com/static-rsc-4/diUIrHJ-PAdkvD8Ajq3B5JT0i9lik9Z6NdN3fSRMTMoGsvZuGE1_ermkmdxgcyOxUgRkVneqf0iK0WIdOeHTed7jUcsFzX9Idsi86ALSGKYhGZUS5mHZk2yN1MEgNpbKivxb-xrrWL-s6kHygxNfYNRZddS0tCfMxUBHdqB-7f4?purpose=inline)
[Just the FOV - ReShade Forum](https://images.openai.com/static-rsc-4/1l7kwM2W79BGy8S_C5I79Mi-0qxC6Na_UL7tbSLZpWYD-nsqhiG-nDhwKbut3QxJi0DHeSbjVYcxAjXdPvRayubnr8u8DrqsurG5LzMBjqNLNr-9yV6LB20poGwxucfoKg30cXOp-QfItsX_D9dBueoq4C_2CbdOrYd3nOeqDWk?purpose=inline)
17
I wouldn't make this a conventional maze where players simply find the exit.
I'd make it an interactive physics-based exploration level.
The maze contains rooms, obstacles, hidden passages, locked laboratories and resource caches.
Players can find:
A. Mechanical components
[Steel Compression Coil Spring 4cm 3D Model - TurboSquid 2403017](https://images.openai.com/static-rsc-4/ZJanU4yt9Ln_W04vU5vD801INdWaf8kcQMJk7mcvChnXSf8VsnHpku6h0Dif3AkPrXWfE5lLVPlGJNV0thRBP4-CFUJv4bYlaJFJHHDctphcyMwCRQSjqH7xoFII-ouB5y6PmMq2IlLQLaUnB7qWKVHvJmBLdrPxpepR-fBznTM?purpose=inline)
Springs
Store and release mechanical energy.
[Detail of a domestic table fan motor, representing the concept of maintenance and parts replacement. Concept of the need to replace damaged parts.](https://images.openai.com/static-rsc-4/IW8vX6dNxyjk6YTQIfYsN9hfDVpyE6zbhz_JlmVqGD6-5aWwlBN0ljsvw_-PTpviOz8DOULA6Bk6LRKsvks0x5bCO-CZ8WFRhOufDrR7WvaByARsNJztnzKMDT0Ar-5-twZWvcc-9yJ2o2w22OwtLlR9S_zSg6p9R5VrpZSTwaPdAqbb-NfKHr1CxLXPM_yF?purpose=inline)
Fans
Generate airflow and move objects.
[General Conveyor Inspection Checklist Ulan West CV003 | Free Template](https://images.openai.com/static-rsc-4/SoYYsLHTRsxjHsIRExky_fPweOwc6yPUR2GFxYQjgjU3TBEE5eA2H--KWWQ9N3cObANeWm6UeVyfvj3ErF1V-LCFPpFWR9hDo1DVrBl5AiFOdNZFUFXHNOsYwdAdzCmxKEXeB8fMlj56mBHeM0IWo-icBirqJlJRq6jsxPJQtN0?purpose=inline)
Conveyor belts
Transport objects continuously.
[Horseshoe Electromagnetic](https://images.openai.com/static-rsc-4/Y31kJAs0bFtT1f2ooKo1M3OljHNi_1TxmLuBYr-ib2Rn7oVOB-bzg4yc-y3rx4FxneOQd7_e7VtxlRL-6ZshAQn2AqsipZpnHqnC8AeZ7yBdTBsvBKtn27X2RlgoEnUstTbYcdxl2Eaij0Z40EYUqQh1tF4VdRybHyXJOo0HyVs?purpose=inline)
Magnets
Attract or repel compatible objects.
[Infinity Precimax](https://images.openai.com/static-rsc-4/NE-O9nJmR6nHxDUhMbfuQJFPQPUQiS3s3lzy5zk8Q1hesVp9nmTSeA_DQLthyWpYD5rNxPrIEwFzg3XPWQu4ZUQMT1vWtLfcXjlj-U7Q1DP_Oqgl0bEP9huuIYrFG3CIpr_NMmxKvNO57WArAJBY8tvpbUA08eIRPqRjNyEUlGA?purpose=inline)
Gears
Transfer rotational motion.
[KC868-E16v2 DIN Rail Relay Module – KinCony IoT](https://images.openai.com/static-rsc-4/90hXq7JUYWJNECVzFXoY55XVlGD7fbeQ0Bn-0Yr7CoZdIDDbILNsvSeStyBgx_Z_-lgydZ7M-XB5xbepEbRlbGc5CwV3oAFsQDpFNtazn2Ivrw8YKwo0jWxkIVN0potdPIDRtRvnxh_Q9FCDvFmd_P5AFXhlU7up2UUBuRal58Q?purpose=inline)
Switches
Control electrical and mechanical sequences.
B. Chemical components
This is where I think we can make the game particularly interesting.
[Sample Vial Testing – Wholesale Supplies Plus](https://images.openai.com/static-rsc-4/U5khnupNUmi9oCExBIyOhiLQLb8ryeSmwdZCebWqMSJXcnrchzU9SW9ccGQljDX2Jh5GFBVLgMzuECx4cYkVq1Ym5vEQ8wQMFRsStbSgQ6jPqeMf28-1x49j1P7Hr_0ogFg8l6o1z0WLahTS2ip2w5xkXh3bp8ziz9qCO_fNk4M?purpose=inline)
[Beaker science glass drink | Free Photo - rawpixel](https://images.openai.com/static-rsc-4/p0Rp6i0vS_-vmDWRZA3euwm28Srk3UZAVmcTRtpeIdojYeLRFNH8UqKGB3WVXhzcReBzSd933222k7xVM7wzZu5CC7d9QMRxryssnjQkN2g6a_VjoefU7AVQjB6fWvsoR1aPpfCSpcD0lTkyBF-vJf7fo1e7YD-WPWBZSWO7M1A?purpose=inline)
[Test tubes with colorful chemicals](https://images.openai.com/static-rsc-4/RYd0VXQfsyTTqQji5CdUZTGbIbc0lMYzdhwT5w4hKgvirUnL7sHuHTxoxHEzTJ-SXHPZYBSGGI6D1WzV7QrYAXXu23Pdx-iYXho6Tk8BNVlX0Q3tNRK-BX-i17O7NubE3Mhyin0SzrwV6ySvnqFLYTN9pXbSJAOK8RDv9pupOYWh6ATF4zMbwhiBtpv5NkRI?purpose=inline)
12
Instead of collecting finished potions, players collect individual chemical substances.
For example:
Chemical
Fictional property
Volt-9
Produces an electrical charge
Cryogel
Rapidly cools nearby surfaces
Pyrofluid
Produces intense heat
Flexium
Creates elastic material
Aerogel-X
Reduces object weight
Catalyst-7
Accelerates certain reactions
Players can combine substances to discover new properties.
For example:
Volt-9 + conductive metal = temporary electromagnetic power source.
Cryogel + water = slippery surface.
Flexium + spring = enhanced bouncing mechanism.
Aerogel-X + fan = lightweight floating platform.
These should be fictional game mechanics, with visual reactions and consistent rules.
C. Environmental puzzles
The maze should require actual use of the objects players discover.
Examples:
A locked door needs an electrical charge.
A corridor is blocked by a heavy metal gate.
A pressure plate needs a sufficiently heavy object.
A broken bridge needs a makeshift mechanism.
A laboratory contains a chemical combination hidden behind a puzzle.
One important improvement: give players limited inventory capacity.
They cannot collect everything. They have to decide which resources will be useful in the machine competition.
That creates strategic replayability.
Level 2: The Machine Arena — the main attraction
[Rhyming Couplets Of Bad Technology Get Funding From Bill Gates | by Michael Barnard | The Future is Electric | Medium](https://images.openai.com/static-rsc-4/kaUEvr3qPIpyNOt0sdDkr-u4U1hzPxrqWcWg6t6mf1rTgggN0fgk3ZCatz2xvPsd2IjAsu2CfFZ88KmcAH3GKOhLWZNZQI2FTynrBDWW0pLnWLXuN6Li4bvMQaVIAlropExQK9qNnKKXOOThgOmO1WyAAr9kzQYmb9lcBX42tPE?purpose=inline)
[medium.com](https://medium.com/the-future-is-electric/rhyming-couplets-of-bad-technology-get-funding-from-bill-gates-cb21f38eef69?utm_source=chatgpt.com)
This is where the original idea comes alive.
Players enter an engineering arena with:
A starting position.
An objective.
A fixed building area.
A limited number of components.
The resources they collected in Level 1.
They must build a machine that accomplishes a specific task.
Example challenges
Challenge 01 — The Impossible Basket
[How To Build A Trick Shot Machine For A Harlem Globetrotter | College of Design](https://images.openai.com/static-rsc-4/ybcT0DO2el8wvsMm1KtZXWOjGUc5hE5-IoliUb2JpXdB4AVYeSB43iUl6BJ6DjUOy4qd1m2lekKqEzTeY-ZWfG5Tz7KZe5pqUnIGHlkZCBfwN_inaajASb48z0BUZhJ7KAYiJdIA62GXzLXK0cSBh66le8Ca7iM2JxaePwiq7IQ?purpose=inline)
[design.gatech.edu](https://design.gatech.edu/feature/how-build-trick-shot-machine-harlem-globetrotter?utm_source=chatgpt.com)
Get a ball into a basket using no more than 8 components.
Possible solution: ramp → spring launcher → fan → angled platform → basket.
Challenge 02 — Chemical Chaos
[Квест «Тайна подземной лаборатории» в Иркутске от «Атмосфера»](https://images.openai.com/static-rsc-4/cz7OQktv6wzbpBdfJWbgGE9rCdmuT_CtRjz_rel1CKzxiBOJdfY55ppUSZo2OXGgcDFnNN2mA0uBl-Zzc4yrnF0FP-n3dypfbf1V2iCFWuXSqGQgQp9Cw-pwm7LPQi8N1F5nrL9Np3CuvLRjAB731Ojrc_osga3kr59IbnsEmC0?purpose=inline)
[irk.mir-kvestov.ru](https://irk.mir-kvestov.ru/quests/atmosphera-tajna-podzemnoj-laboratorii?utm_source=chatgpt.com)
Activate three switches using a chain reaction involving at least one chemical mixture.
Possible solution: chemical reaction → pressure release → gear rotation → switches.
Challenge 03 — The Great Escape
[Steampunk Vault scene (Cycles Material Vault testing) - Finished Projects - Blender Artists Community](https://images.openai.com/static-rsc-4/fOQs1JK4puhR2O2lMCdav9Z2yetKG3E82cA-L-5Wh6aubcJTdnXuMotaD4Qqww_DSUQM8YGVPcGmNJl2q9hVDQIT24N3tBdjKBwHEjkm9-QHxOnwLRJT8s-kYtOB4PUgEEHYxqFPhGIgywE3oZtCK4bJvC9-GUuohaQXFaVSFa8?purpose=inline)
[blenderartists.org](https://blenderartists.org/t/steampunk-vault-scene-cycles-material-vault-testing/663520?utm_source=chatgpt.com)
Open a massive vault door using only 10 components.
Possible solution: weight transfer → pulley → gear system → hydraulic piston.
The actual machine builder
This needs to be a proper 3D interactive environment.
Players should be able to:
Pick up components from their inventory.
Drag them into the 3D building environment.
Rotate and position them.
Connect components through attachment points.
Adjust parameters such as fan speed, spring tension and gear ratios.
Connect electrical components using wires.
Mix chemicals in containers and attach the resulting mixtures to mechanisms.
Press PLAY and watch the entire machine operate.
The most important technical feature: actual physics.
A spring should compress and release. A fan should generate force. A conveyor belt should transport objects. Gears should rotate and transfer motion. Switches should respond to physical contact.
We should not make these objects decorative 3D models.
They need functional physics and interactions.
How players compete
I'd introduce four scoring metrics:
Metric
What it rewards
Efficiency
Fewest components used
Reliability
Successful completion
Creativity
Unusual combinations and solutions
Resource conservation
Fewest rare resources consumed
Players can publish their machine, share a replay and challenge other players to beat their solution.
This is particularly important for the Reddit Game of the Day concept.
3. Level 3: The Apocalypse — the reason to keep playing
This is my favourite addition.
[Decaying zombie horde shambling through a | Horror Art](https://images.openai.com/static-rsc-4/RBCoE1FIO88LHmpwBJyfCa8_XNkRhEPocPVaF2e9tM1cuePZ9g5MaUh6G2QtMUB7gUn9RQhLy5xFOhNrHtg9YMLk7ou7p7uiIQzGmU8ypCfiAyi_ZufRc_GgwYQokeDodEDzRs_9IZcxUTXagp7ee4h6cJSQRGIKeoMyh5KW6OU?purpose=inline)
[Military Bunker Construction Pack](https://images.openai.com/static-rsc-4/HiggNGT8_V3SFMHqf0RWfeVky6mB6pS5U3H-myXnASEIBmvvEsZuxl3IvpJqDm4Roq3e_m6Ulgvrt3XLTLcYOY82RhAxcxWLtwr7U7skHHlF5a4desdRsTtmigpO3b-sgkD29juF-RdQEOberBadvyv56f61O3cOpLrvGdwkumE?purpose=inline)
[«Horde» HD wallpapers](https://images.openai.com/static-rsc-4/PghJTHNMIuIagN1aYhZ3p5n5m977e9-hhns33zwS5I9s1xar_sRk4DmfdVxlCkP13ThTjbhY1g07bdIStKeU6L43bysvVzEq_QzvpohjY5QGhWHKJRXXJg7TI0gKkARrcyTjSeVozItoC61FC15cjv0DoVSw5sebYF9ZR-DmfYk?purpose=inline)
15
Rather than making this another unrelated level, make it the ultimate test of everything the player has learned.
Every three in-game days, an apocalypse event occurs.
Players must use their existing machines and resources to survive.
Apocalypse events
[The dark horse of Steam Next Fest is this open-world zombie survival game that feels like an homage to the best game in the genre, but you'll have to be patient with it | GamesRadar+](https://images.openai.com/static-rsc-4/6QuvH1GM9biGZiBrOKOYGFe8AX_UDOxT5_72FM1TtlGXPc7lhKFptLSlqPgML6ODQgdLBB71NxEjH_zrRoJWtmp3PJoqzbQ0EY7p8yLipSk6ZHXy_EmsfTCBzlKhT6RyQdYL0RA2LX3gI6m8hHPKRYh35b17rWpa7nR9uu49c08?purpose=inline)
Zombie invasion
Build automated barriers, traps, alarms and defensive mechanisms.
[Drowning Predictions: Yearly 100-Year Floods Loom on the Horizon](https://images.openai.com/static-rsc-4/BMKcWhFR9B9jcEyZKhFCInnJa1Kxe3ZAqRTsk6x_cK5ayp3l4FSguprMOXjsCfZJUcDOQaKMzSTeaCIH9oBv0GdJNR0-o1Y4iNaSHHxBkApl9ZH63WUyeynuQ_TJsgsRwnfXo-HLZXbJZDtZoc-aOznd9uv7HKXP8S7hhAfvRe8?purpose=inline)
The Great Flood
Construct floating platforms, water pumps and emergency transport systems.
[Metro Exodus : Winter Key Art :: Behance](https://images.openai.com/static-rsc-4/ZYc7e18vMOa5U6hkJSR5v7e3z4qpEm9C1s-PClDeAy-RaX5y4gkyltxhlusqAGh7JXx3gTPR8k133klvsjcTNLNT57BqfTb9yyCy6fT9O11WsBqi2okYSL4J4m9lMf3vhxKFm-JVdZnizF54umJt4oPcreqsnN-J_KTptdbqyqQ?purpose=inline)
The Freeze
Create heating systems, insulated shelters and energy generators.
[アメリカ人の3人に1人が「自分が生きている間に世界が終わる」と考えている - エキサイトニュース](https://images.openai.com/static-rsc-4/sgl1haGuZRHD803dUiNFudbsUC8w2-lRK0hLzO1w-YlNTzw9iaWMXd_M9N4CvXBECaIHs8NQQMdpBp1Jab3OhUockOPX1cWZ-BFQBehKMSnJS4ypMy34ZVRpjdRFOEDY2R1zRz4fgp-AEs7jgzCQnCdAJ2EgqyQjknV41Ycrfso?purpose=inline)
Meteor Storm
Build reinforced shelters and automated warning systems.
How the three-day cycle works
The survival calendar
DAY 1
Explore maze
DAY 2
Build machines
DAY 3
Prepare defenses
DAY 4 — APOCALYPSE
SURVIVE
Deploy your machines. Your preparation determines your fate.
The cycle repeats with increasing difficulty and new environmental hazards.
I'd also add permanent consequences:
Machines that survive can be retained.
Destroyed machines require rebuilding.
Rare components become increasingly difficult to find.
Surviving unlocks new component categories.
Players can earn blueprints from successful challenges.
This gives players a reason to return every day.
4. The feature that could make this genuinely addictive
I'd add something called The Black Box.
Every machine has a recording of how it was constructed and how it performed.
When someone shares a machine on Reddit, other players can:
Watch its operation.
Inspect its component arrangement.
Copy the design if they have the resources.
Modify it.
Try to make it more efficient.
Use it in their own apocalypse survival.
Imagine someone builds a ridiculous 37-component contraption that somehow launches a ball into a basket using three chemical reactions.
Someone else recreates it with 11 components.
Someone else discovers that the original machine can be repurposed to defend an entire bunker.
That's the community loop I'd aim for.
5. How we're going to build the actual 3D game
Now, importantly, I want to distinguish the visual quality from the actual functionality.
We're going to create a proper playable 3D game, not a collection of static screenshots or a mockup.
[Model & Texture A Cinematic Grand Scene With Rich Props & Details](https://images.openai.com/static-rsc-4/uZGnCN0OB8O2nunkbnq7vAfQvgatfFw39ZzfAfm3I1x5QiTwz4g-vnOFlk8T_6WzrIFft6_CzBQmZQ1wGAMMjorVvRLDX5GF8a6hueHMpiMG3WEJmOYLP55MGAlSJPpfyMcNgxXH-785N6Aa5RY7ikzQ-XLkIP609oLbPLBIVwQ?purpose=inline)
[Applications of Mechanics of Machines in Engineering](https://images.openai.com/static-rsc-4/bC6qknllHB6fHYusTXyAGFbwROcGfXeRETzPn6A9WTuEtk8cu80qbbz-8GRiZzOXeJ98KeOJgKZdCMK2CJEb8Up0xZOA0iwOXRlNyzBUPFDpHxXBhPausbh5Icx-gPD-tC3zVcdyeDqR1XuRyXXvsX1SUB1UAQaiW4uMlrwofpk?purpose=inline)
[Chemical Glass Bottles - Features and Fashion Design](https://images.openai.com/static-rsc-4/9IcVILRFmkwMMb9ICey0edzZPrttPuvikUmcghQpj4sSQxtxGTm4cP65y4NlXxrAEwVS1Pg2113xlJHb9NRTKU0UFuXUim8WAFW1-HSkY4-dPV3vEt5tIsEwDeiE8U3AcIy8eNRZ3904tFGXTwZLdh9xUMSmCLy_Hy3cBkyXG0s?purpose=inline)
15
My recommended technology stack:
Component
Technology
3D rendering
Three.js
Game framework
React + React Three Fiber
Physics
Rapier physics
Interface
React
Component models
Blender-created GLB assets
Machine logic
Custom component interaction system
Persistence
Local storage initially
Multiplayer
Backend integration in a later phase
What I want the actual components to look like
Not primitive boxes representing machinery.
Realistic steel springs with visible coils.
Fans with rotating blades and motor housings.
Conveyors with rollers and moving belts.
Magnets with visible magnetic effects.
Transparent glass chemical vials with coloured liquid.
Mechanical gears with interlocking teeth.
Switches with moving levers and electrical connections.
Pipes with fluid flowing through them.
The physics and visuals should match what the objects are doing.

dont need ot sue the exact images above

I upgraded DOOMSDAY CONTRAPTION 3D with the Rapier3D physics engine (@dimforge/rapier3d-compat), detailed multi-part 3D machinery, environmental lab puzzles, 6 interactive chemicals, 3 Machine Arena challenges, The Black Box recording/replay system, and the 4-Day Apocalypse Survival Cycle.

1. Real 3D Physics & Detailed Machinery
Rapier3D Integration (physics.js): Runs rigid-body dynamics (PhysicsWorld) for the player, pushable crates, rolling Power Cores, kinematic gates/bridges/vault doors, falling meteors, and zombie hordes.
Engineered 3D Components (meshes.js):
Coil Spring: True helical 3D TubeGeometry spiral coil + plunger cap that stretches/compresses on launch.
Turbo Fan: Cylindrical shroud, rear motor, 5 pitched blades, and animated 3D airflow streaks.
Conveyor Belt: Steel side rails, rotating cylindrical rollers, and moving tread slats.
Steel Ramp: Sloped steel deck with guardrails and support struts.
Pulse Magnet: U-shaped yoke with copper windings, pole shoes, and pulsing magnetic field rings.
Mech Gear: Extruded 12-tooth gear wheel with central axle.
Relay Switch & 3D Wires: Pivoting physical lever arm, red/green indicator LED, and curved TubeGeometry electrical wires.
Glass Chemical Vials: Translucent glass shells with glowing colored liquid cores inside.
2. Level 1 — Interactive Physics Lab (mazeLevel.js)
Multi-Room Exploration & Puzzles:
Pressure Plate & Heavy Metal Gate: Physically push the Rapier steel crate onto the amber Pressure Plate to lower the gate into the South-West vault.
Locked Electrolab Door: Collect Volt-9 and approach the red relay terminal to power open the East laboratory.
Broken Bridge Chasm: Trigger the cyan Winch Switch to extend the kinematic bridge across the chasm toward the Exit Airlock.
8-Slot Inventory Limit (INVENTORY_CAPACITY = 8): Forces strategic choices between common and rare parts/chemicals (includes - drop buttons in the left panel to swap items).
6 Chemical Substances (constants.js): Volt-9, Cryogel, Pyrofluid, Flexium, Aerogel-X, and Catalyst-7, which can also be synthesized in pairs at the Chemical Mixer (Cryo-Cloud, Superconductor, Thermal Surge, Feather Bounce, etc.).
3. Level 2 — 3D Machine Arena & The Black Box (machineLevel.js, blackbox.js)
3 Playable Challenges:
Challenge 01 — The Impossible Basket (launch the core over the central barrier into an elevated hoop, par ≤ 8).
Challenge 02 — Chemical Chaos (trip 3 physical Relay Switches using at least 1 chemical attachment).
Challenge 03 — The Great Escape (trip the Vault Switch to slide open the kinematic Vault Door and reach the pad, par ≤ 10).
Full Builder Controls: Place parts, rotate (R), adjust elevation (Q / E, Y: 0–2.4), tune parameters in the Component Inspector (Spring Tension, Fan Speed, Conveyor Speed, Ramp Slope, Gear Ratio, Magnet Attract/Repel Polarity), draw 3D Wires from Relay Switches to mechanisms, and attach chemicals to alter friction, restitution, gravity lift, or impulse force.
4 Scoring Metrics: Efficiency, Reliability, Creativity, and Conservation.
The Black Box (📦 Black Box): Records machine blueprints, parameters, wires, and trajectory frames on every solved run. Includes 3 pre-loaded community Black Boxes (e.g., u/MinimalistSnoo's 3-Part Basket Sniper), Watch playback, Load & Optimize in the editor, Import/Export Share Code, and Use in Apocalypse.
4. Level 3 — 4-Day Apocalypse Survival (apocalypseLevel.js)
4-Day Survival Calendar: Tracks Day 1 (Explore Maze) → Day 2 (Build Machines) → Day 3 (Prepare Defenses) → Day 4 (APOCALYPSE) with a ⚡ Jump to Day 4 Apocalypse shortcut for testing.
4 Physics-Driven Disasters:
🧟 Zombie Invasion: Shamblers, Runners, and Armored Brutes physically flung/blown/ground by your deployed machines.
🌊 The Great Flood: Rising 3D floodwater plane + sweeping debris barrels countered by Fans/Aerogel-X lift and Conveyors.
🥶 The Freeze: Sub-zero weather freezes unheated traps unless warmed by Pyrofluid/Volt-9 infusions or Emergency Drops.
☄️ Meteor Storm: Dynamic Rapier meteors fall from the sky—Repel Magnets, Springs, Ramps, and Switch shields deflect them while unblocked hits can destroy deployed machines.
Permanent Consequences: Surviving advances your Cycle # and retains surviving parts; destroyed parts are lost and require rebuilding.
Verification Results
Production Build: npm run build succeeded cleanly (vite build, 15 modules transformed).
Live Browser QA (http://localhost:5173/): Verified with zero console or page errors across all 3 levels:
Level 1 movement & conveyor pickup (Bag Capacity updated 1/8 → 2/8).
Level 2 Black Box load (u/MinimalistSnoo's 3-Part Basket Sniper) + ▶ PLAY PHYSICS cleared the barrier, scored the basket, and opened the 🏆 Challenge Solved & Recorded in Black Box! modal (Efficiency: 100 | Reliability: 100 | Creativity: 36 | Conservation: 100).
Level 3 🚨 START APOCALYPSE WAVE spawned physics zombie threats and ran the survival timer cleanly.
1. resettgin is an issue. its too slow to reset the game or removing an item and palcing in level 2 is too ocmplex. give like simple wasd based keys. in level 1, make the maze harder. ave it run a solver like BFS or A* on its own output and score the maze using these metrics:
   
   Metric	What It Measures	Why It Adds Complexity
   Solution Path Length	Steps from start to finish	Forces the solver to travel further without shortcuts.
   Decision Points (Junctions)	Number of 3-way or 4-way intersections along the path	Increases the number of wrong turns possible.
   Dead-End Ratio	Percentage of total cells that are dead ends	Creates more false paths to explore and backtrack from.
   Braid Factor (Loops)	Percentage of dead ends connected to adjacent paths	Defeats simple wall-following logic.
   Exploration-to-Solution Ratio	Total cells visited by an algorithm (like DFS) vs. optimal path length	High ratios mean the maze actively misleads standard search strategies.
   
okie les push the entire working code into github
Your AI credits balance is too low to continue.
Working
import * as THREE from 'three';
import { DIRS, PARTS, CHEMICALS, INVENTORY_CAPACITY, mulberry32, hashString } from './constants.js';
import { PhysicsWorld } from './physics.js';
import {
  TILE_SIZE,
  gridToWorld,
  createTileMesh,
  createWallMesh,
  createScientistMesh,
  createLootMesh,
  animateMachineMesh,
} from './meshes.js';
import { sfx } from './audio.js';
export class MazeLevel {
  constructor(app) {
    this.app = app;
    this.cols = 13;
    this.rows = 13;
    this.group = new THREE.Group();
    this.physics = null;
    this.keys = {};
    this.clickTarget = null;
    this.lootNodes = [];
    this.animated = [];
    this.gateOpened = false;
    this.doorUnlocked = false;
    this.bridgeExtended = false;
    this.extracted = false;
    this.metrics = null;
    this.solverPathMeshes = [];
    this.showSolverPath = false;
  }
  init(seedStr) {
    this.clear();
    this.seedStr = seedStr;
    this.rng = mulberry32(hashString('maze-hard-v2:' + seedStr));
    this.physics = new PhysicsWorld(-18);
    this.gateOpened = false;
    this.doorUnlocked = false;
    this.bridgeExtended = false;
    this.extracted = false;
    this.clickTarget = null;
    this.lootNodes = [];
    this.animated = [];
    this.showSolverPath = false;
    const best = this.generateHardestMaze(16);
    this.layout = best.grid;
    this.metrics = best.metrics;
    this.solutionPath = best.path;
    this.build3DAndPhysics();
