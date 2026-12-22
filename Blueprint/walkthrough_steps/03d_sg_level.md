# Steam generator level control

**Walkthrough id: `pwr_sg_level`  ·  6 steps** (#878, 2026-12-22)

> Same format as `03b_hold_power.md`. Stands alone: no leg hands over to it and it hands over to none.

---

1. Take the feed pumps in hand and match feed to steam.

*First hold the level still by hand. Then you can move it.*

()1a. Press MAN on the SG FEED card.

()1b. Type 500 in the SG FEED box and press Enter. Check FEED FLOW settles near 500 gpm, the same as STEAM FLOW.

Note: The box starts at whatever the pumps were doing when you pressed MAN, so it may not read 500.

Background

Water goes into the steam generator as feed and leaves as steam. Level is what is left over. When FEED FLOW equals STEAM FLOW, the level holds still, whatever level that is.


2. Feed less and let the level fall.

*A small mismatch adds up.*

()2a. Type 450 in the SG FEED box and press Enter.

()2b. Wait until STEAM GENERATOR LEVEL reads 60 % or lower: about 2 plant-minutes.

Suggested time warp: 5×.

Background

You are 50 gpm short, so the level falls about 4 points a plant-minute. A low level trips the reactor at 17 %, because the steam generator is what carries the core heat away.


3. Feed more to bring it back, then stop it at 65 %.

*More feed fills it. Matched feed holds it.*

()3a. Type 550 in the SG FEED box and press Enter.

()3b. Wait until STEAM GENERATOR LEVEL reads 65 %: about 2 plant-minutes.

Suggested time warp: 5×.

()3c. Type 500 and press Enter. The level stops climbing.

Note: A level near 70 % is fine. The Steam Generator Level High alarm lights at 75 %: if it does, type 450 until the level is back near 65 %, then 500.

Background

Extra feed raises the level, but putting it back to 500 is what stops it. Match the flows first, then ask whether the level is where you want it.


4. Raise the load and watch the level go the wrong way first.

*The gauge shows froth before it shows water.*

()4a. Type 30 in the RATE box on the TURBINE-GENERATOR card and press Enter.

()4b. Set LOAD to 60 MW. Leave the feed alone and watch STEAM GENERATOR LEVEL: it rises a point or two for about half a plant-minute.

()4c. Now watch it fall. Wait until STEAM GENERATOR LEVEL reads 60 % or lower, then go straight on to the next step.

Note: STEAM FLOW is 600 gpm and FEED FLOW is still 500, so the level drops about 9 points a plant-minute. Left alone, the reactor trips about 6 plant-minutes after the load change.

Background

More steam drawn lowers the pressure in the steam generator. The boiling water froths up and the level gauge climbs, though there is less water inside. That is swell. A minute later the missing water shows and the level drops fast. An operator who cuts feed on the swell makes the drop worse.


5. Give the feed pumps back to AUTO.

*AUTO does what you did, sooner.*

()5a. Press AUTO on the SG FEED card.

()5b. Watch FEED FLOW jump above 600 gpm and ease back as the level recovers. Wait until STEAM GENERATOR LEVEL settles near 65 %: about 3 plant-minutes.

Suggested time warp: 5×.

Background

AUTO watches three things: level, steam flow and feed flow. It matches feed to steam at once, then adds a little more to win back the lost level. It leans on the two flows, so swell does not fool it.


6. Lower the load and leave AUTO to it.

*Same kind of load change, no hands on the feed.*

()6a. Set LOAD to 50 MW. Watch STEAM GENERATOR LEVEL dip about 3 points, then climb back.

()6b. Wait until STEAM GENERATOR LEVEL settles near 65 % and FEED FLOW holds near 500 gpm: about 4 plant-minutes.

Suggested time warp: 5×.

()6c. Type 5 in the RATE box and press Enter. That is where it started.

Background

This is the same trick backwards. Less steam drawn raises the pressure, the froth collapses and the gauge dips, though the water has not gone anywhere. That is shrink. AUTO cuts the feed to match and the level comes back.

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
- **Typical ride:** 12.7 to 13.4 plant-minutes, no alarm, seeds 42 / 7 / 123 / 1 / 99 / 2024. AVG COOLANT TEMPERATURE goes 563 to 555 °F at 60 MW with the rods untouched, and returns.
