# Steam generator level control

**Walkthrough id: `pwr_sg_level`  ·  6 steps** (#878, 2026-12-22)

> Same format as `03b_hold_power.md`. Stands alone: no leg hands over to it and it hands over to none.

> **#969 (2026-12-22):** the step text below was written out from the shipped pool (`ui/manual_procedures.js`)
> after the plain-language pass (`Blueprint/RULINGS.md`, `CHECKLIST_WRITING_GUIDE.md` §5 W8). Older step numbers
> and wording in the records at the end are in git history.

---

1. Control the feed pumps by hand and match feed to steam.

*First hold the level still by hand. Then you can change it.*

()1a. Press MAN on the SG FEED card.

()1b. Type 500 in the SG FEED box and press Enter. Check FEED FLOW settles near 500 gpm, the same as STEAM FLOW.

Note: The box starts at whatever the pumps were doing when you pressed MAN, so it may not read 500.

Suggested time warp: 1×.

Background

The steam generator is a boiler. Water goes in as feed and leaves as steam, and the level shows how much is left inside. When FEED FLOW equals STEAM FLOW, the level holds still, whatever that level is.

[HIGHLIGHTED: SG Feed MAN, SG Feed Rate (pulsing); Feed Pumps, Feed Flow, Steam Flow (steady)]


2. Feed less and let the level fall.

*A small difference between the flows adds up.*

()2a. Type 450 in the SG FEED box and press Enter.

Suggested time warp: 1×.

()2b. Wait until STEAM GENERATOR LEVEL reads 60 % or lower: about 2 plant-minutes.

Suggested time warp: 5×.

Note: If the level is not falling, type 450 again.

Background

You are 50 gpm short, so the level falls about 4 points a plant-minute. A low level trips the reactor (an automatic shutdown) at 17 %, because the steam generator is what carries the core heat away.

[HIGHLIGHTED: SG Feed Rate (pulsing); SG Level, Feed Flow, Steam Flow (steady)]


3. Feed more to raise the level, then stop it at 65 %.

*More feed raises the level. Matched feed holds it still.*

()3a. Type 550 in the SG FEED box and press Enter.

Suggested time warp: 1×.

()3b. Wait until STEAM GENERATOR LEVEL reads 65 %: about 2 plant-minutes.

Suggested time warp: 5×.

Note: If the level is not rising, type 550 again.

()3c. Type 500 and press Enter. The level stops rising once FEED FLOW settles.

Suggested time warp: 1×.

Note: A level near 70 % is fine. If the level reaches 75 %, an alarm lights: Steam Generator Level High. Type 450 until the level is back near 65 %, then 500.

Background

Extra feed raises the level. Setting the feed back to 500 is what stops the rise. Match the flows first, then check whether the level is where you want it.

[HIGHLIGHTED: SG Feed Rate (pulsing); SG Level, Feed Flow, Steam Flow (steady)]


4. Raise the load and watch the level gauge go the wrong way first.

*At first the gauge shows the extra bubbles, not the amount of water.*

()4a. Type 30 in the RATE box on the TURBINE-GENERATOR card and press Enter.

()4b. Type 60 in the LOAD box and press Enter. Leave the feed alone and watch STEAM GENERATOR LEVEL: it rises a point or two for about half a plant-minute.

Note: The SG Level line on the chart is the true water level. It falls while the gauge rises.

()4c. Now watch it fall. Wait until STEAM GENERATOR LEVEL reads 60 % or lower, then go straight on to the next step.

Note: With STEAM FLOW at 600 gpm and FEED FLOW left at 500, the level drops about 9 points a plant-minute. Left alone, the reactor trips about 6 plant-minutes after the load change.

Suggested time warp: 1×.

Background

The turbine draws more steam, which lowers the pressure in the steam generator. More steam bubbles form in the boiling water and take up room, so the level gauge rises even though there is less water inside. Operators call this swell. Within a plant-minute the missing water shows and the level drops fast. If you cut the feed while the gauge rises, the drop is worse.

[HIGHLIGHTED: Load Rate, Load Setpoint (pulsing); Turbine Load, SG Level, Feed Flow, Steam Flow (steady)]


5. Switch the feed pumps back to AUTO.

*AUTO does the same job you did, but sooner.*

()5a. Press AUTO on the SG FEED card. The level keeps falling until you do.

Suggested time warp: 1×.

()5b. Watch FEED FLOW jump above 600 gpm, then fall back as the level recovers. Wait until STEAM GENERATOR LEVEL settles near 65 %: about 3 plant-minutes. It may reach 69 % first and then fall back.

Suggested time warp: 5×.

Note: If the level is not rising, press AUTO again.

Background

AUTO watches three things: level, steam flow and feed flow. It matches feed to steam at once, then adds a little more to bring the level back. It depends mostly on the two flows, so a false rise in the level does not mislead it.

[HIGHLIGHTED: SG Feed AUTO (pulsing); Feed Pumps, SG Level, Feed Flow, Steam Flow (steady)]


6. Lower the load and let AUTO control the feed.

*This is the same kind of load change, but this time AUTO controls the feed.*

()6a. Type 50 in the LOAD box and press Enter. Watch STEAM GENERATOR LEVEL fall about 3 points.

Suggested time warp: 1×.

Note: On the chart, the true level rises while the gauge falls.

()6b. The level then rises again. Wait until it settles near 65 % and FEED FLOW holds near 500 gpm: about 4 plant-minutes.

Suggested time warp: 5×.

Note: The count runs while FEED FLOW reads 480 to 520 gpm. If the level stays away from 65 %, press AUTO again.

()6c. Type 5 in the RATE box and press Enter. That is the rate it had at the start.

Suggested time warp: 1×.

Background

This is the same effect in reverse. The turbine draws less steam, so pressure in the steam generator rises. The bubbles collapse and the gauge falls, even though the water is still there. Operators call this shrink. AUTO lowers the feed to match, and the level comes back.

[HIGHLIGHTED: Load Setpoint, Load Rate (pulsing); Turbine Load, SG Level, Feed Flow, Steam Flow (steady)]


---

## Agent notes

- **Every number here is full stack, `50_percent`, seeds 42 / 7 / 123** (2026-12-22, #878) unless it says otherwise.
- **Start:** level 65 %, steam 500 gpm. Feed is still finding its level in AUTO: MAN takes the pump speed as it stands, 63 % if pressed at 2 plant-seconds, 65 to 66 % at 5, 48 % at 20, 50 % at 90 (the box read 614 gpm right after MAN). If it happens to stand near 50 %, 1b ticks before 500 is typed, and FEED FLOW does read near 500. SG FEED: 1 % of pump speed is 10 gpm.
- **Feed 450:** the level falls about 4 points a plant-minute, 65 to 60 in 1.6 to 1.7 plant-minutes. **Feed 550:** back to 65 in 1.3 to 1.5. **Feed 500:** it stops.
- **Feed left at 450:** Steam Generator Level Low 535 to 537 plant-seconds after the press, reactor trip on low-low level at 726 to 728 (route `feed_left_short`).
- **Feed left at 550 (seed 42):** Steam Generator Level High 123 plant-seconds after the press, turbine trip on high-high level at 360, reactor trip at 507. Not a gated route: the feed isolation sweeps FEED FLOW through 500 gpm after the turbine has tripped, and 3c ticks for 3 s on a plant already lost.
- **Swell:** LOAD 50 to 60 at RATE 30 with the feed left at 500. The gauge rises 1.5 to 2.3 points for 20 to 30 plant-seconds while the true level falls about 3; gauge noise is 0.5 to 1 point. So no row grades the rise. 4c grades the later fall to 60 %, reached 66 to 75 plant-seconds into the step (seeds 42 / 7 / 123 / 1 / 99).
- **After it, left alone:** about 9 points a plant-minute, Steam Generator Level Low at 284 to 289 plant-seconds after the load change, reactor trip at 382 to 384 (route `auto_never`).
- **AUTO at 60 %:** feed goes to about 680 gpm, back above 63 % and settled 2.4 to 2.5 plant-minutes later. Ninety plant-seconds late (route `auto_late_90`): 4.1 plant-minutes, no alarm.
- **Settled is graded on FEED FLOW held, never on a steady level** (critic round 1). A steady level row counts the flat minutes before a late press: LOAD pressed 30 to 90 plant-seconds into step 6 lit Continue in mid-shrink and put it out again on 10 of 10 seeds, 4 of 10 at 20 and 6 of 10 at 150 (injections `level_steady_6_30`, `level_steady_6_150`). Feed stands at 500 until AUTO is pressed and at 600 until the load comes down, so nothing before the press can count. On FEED FLOW: 0 of 10 at delays 0 / 10 / 20 / 30 / 60 / 90 / 150, both steps (seeds 907, 42, 7, 123, 1, 99, 2024, 700, 713, 726; Continue noticed 60 s late).
- **Bands.** Step 6, 500 +/- 20 gpm for 90 s: on the way down feed crosses 520 to 480 in under 45 s, bottoms near 467 at 2 plant-minutes and comes back. Step 5, 600 +/- 30 gpm for 60 s and level 65 +/- 4.5: AUTO pressed 150 s late undershoots to 580 gpm and overshoots to 68.8 %.
- **Shrink under AUTO:** LOAD 60 to 50, the gauge dips from 65.5 to 62 and the true level rises to 68 (seed 42); FEED FLOW held 3.7 to 4.7 plant-minutes after the LOAD press (70 rides).
- **Order matters.** A cut first, 50 to 40 MW with the feed in hand, lights Steam Generator Level High at 75 plant-seconds and SG PRESS HIGH at 150, all three seeds. So the load goes up first and comes down last, in AUTO.
- **Early and wrong presses must not strand a healthy plant** (critic round 2). FEED FLOW follows the load, 10 gpm a MW, so step 5's 600 gpm row could never tick once LOAD left 60: 45 to 57, 65 and 70 MW stranded, 58 and 62 did not. It and the level row under it now stand down when LOAD is under 58 or over 62 MW. MEASURED, 8 seeds each (42 / 7 / 11 / 123 / 377 / 801 / 907 / 1): LOAD to 50 at 1 s or 90 s into step 5, or with Continue lit, and 65 or 70 MW typed at step 4, all complete.
- **4b has no upper bound on purpose.** With a 60 +/- 1.5 band, a player who typed 65 and did not look back stayed on step 4 with the feed at 500 and the reactor tripped at 262 to 265 s (3 of 3 seeds).
- **Every relief is `live`** (critic round 3): LOAD put back to 60, or AUTO tapped and put back to MAN 500, takes the relief down again. Without it both read Skipped after the player had corrected them, on 5 of 5 seeds.
- **4c stands down** when SG FEED is in AUTO or FEED FLOW is over 585 gpm: the level then holds at 61 to 65 % and never reads 60. **6a is a band**, 50 +/- 1.5 MW held 10 s: at 45 or 47 the 500 gpm row never ticked.
- **LOAD already at 50 when step 6 opens:** 6a ticks by itself, the 90 s hold runs from there, and the player types RATE 5. That player saw the shrink during step 5, not step 6.
- **Typical ride:** 12.7 to 13.4 plant-minutes, no alarm, seeds 42 / 7 / 123 / 1 / 99 / 2024. AVG COOLANT TEMPERATURE goes 563 to 555 °F at 60 MW with the rods untouched, and returns.
