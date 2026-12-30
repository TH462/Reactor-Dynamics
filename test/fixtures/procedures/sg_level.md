### Control the steam generator level by hand

Hold the steam generator's water level by hand with the feed pumps. Then change the load, see the level rise first and then fall, and let AUTO do the job. About 15 plant-minutes.

**1 Prerequisites**

- 1.1 Near half load: Output 45 to 55 MW.
- 1.2 Steam gen. level near 65 %.
- 1.3 At pressure: Primary pressure above 2150 psi.

**2 Steps**

**2.1 Control the feed pumps by hand and match feed to steam.** (Secondary tab, diagram)

- 2.1.1 Press MANUAL under SG FEED.
- 2.1.2 Type 500 in the SG FEED box and press Enter.
- 2.1.3 Wait for Feed flow to stay near 500 gpm, the same as Steam flow, for 10 plant-seconds.

**2.2 Feed less and let the level fall.** (Secondary tab, diagram)

- 2.2.1 Type 450 in the SG FEED box and press Enter. Feed flow then falls below 465 gpm.
- 2.2.2 Wait for Steam gen. level to read 60 % or lower, then go on at once, because the level keeps falling.

**2.3 Feed more to raise the level, then stop it at 65 %.** (Secondary tab, diagram)

- 2.3.1 Type 550 in the SG FEED box and press Enter. Feed flow then rises above 535 gpm.
- 2.3.2 Wait for Steam gen. level to read 65 %. It dips a little first.
- 2.3.3 Type 500 in the SG FEED box and press Enter. Feed flow then falls to near 500 gpm and the level stops rising.
- 2.3.4 If Steam gen. level passes 75 %, type 450 in the SG FEED box. Near 65 %, type 500 in the SG FEED box.

**2.4 Raise the load and watch the level rise first, then fall.** (Secondary tab, top of the control panel, diagram)

- 2.4.1 Type 30 in RATE (how fast LOAD changes, in MW a minute) and press Enter.
- 2.4.2 Type 60 in LOAD and press Enter.
- 2.4.3 Leave Main feed alone while Output rises to near 60 MW. Steam gen. level first rises by 2 or 3 %. On the chart, the dashed line (the amount of water) falls.
- 2.4.4 Wait for Steam gen. level to read 60 % or lower, then go on at once, because the level keeps falling.

**2.5 Switch the feed pumps back to AUTO.** (Secondary tab, diagram)

- 2.5.1 Press AUTO under SG FEED.
- 2.5.2 Wait for Steam gen. level to read 63 % or higher.
- 2.5.3 Wait for Feed flow to stay near 600 gpm for a plant-minute.
- 2.5.4 Wait for Steam gen. level to read near 65 %. It may pass 65 % by a point or two first.

**2.6 Lower the load and let AUTO control the feed.** (Secondary tab, top of the control panel, diagram)

- 2.6.1 Type 50 in LOAD and press Enter. Wait for Output to stay near 50 MW for 10 plant-seconds.
- 2.6.2 Wait for Feed flow to stay near 500 gpm for 90 plant-seconds.
- 2.6.3 Check Steam gen. level reads near 65 %.
- 2.6.4 Type 2 in RATE and press Enter. That is the value it had at the start.

**3 If something goes wrong**

**3.1 If AUTO is not lit under SG FEED on the Secondary tab.** (In steps 2.5 and 2.6. Secondary tab)

- 3.1.1 Press AUTO.

**3.2 If the SHUTDOWN number is falling, or has stopped below 627.** (Reactor tab)

The shutdown rods must be all the way out, so they can drop in and stop the reactor at once. While they go in, the water cools, and the falling pressure can trip the reactor.

- 3.2.1 Reactor tab: press WITHDRAW under SHUTDOWN once. One press is enough: the rods move out until SHUTDOWN reads 627.

**3.3 If the reactor trips.**

- 3.3.1 Stop here. The steps need a reactor that runs. Go back to All procedures: the ones that fit the plant now are marked.

The plant is at half load again, with Main feed in AUTO and Steam gen. level near 65 %. The level holds when feed equals steam. After a load change the level moves the other way first: more steam lowers the pressure in the steam generator, so more bubbles form in the water and lift the level, although water is being lost. With less steam the bubbles collapse, and the level falls although no water is missing.
