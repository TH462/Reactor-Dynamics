# A day on the grid

**Walkthrough id: `pwr_grid_day`  ·  8 steps** (#529, 2026-12-28, for 1.12.2)

> The step text is in the pool (`ui/manual_procedures.js`), not copied here. This file holds the measured numbers and why the steps are as they are.
> Owner, 2026-12-28: "529: this would probably be a partnofnanscenerio or walkthrough." and "Let's build that a day on the grid scenario".
> The dark turbine FOLLOW mode is not part of it and stays dark. No new control and no automatic load following.

## The day (typical route, `run_walkthrough_routes --leg=pwr_grid_day`, seeds 42 / 7 / 3, rods at MED)

| Step | Plant-minutes | Holds | Rods at its end | Coolant temp, °F (°C) | ΔREF at most, °F |
|---|---|---|---|---|---|
| 2 Load 50 | 25 | 4 | 478 to 480 | 563 to 584 (295 to 307) | +6.9 |
| 3 Watch xenon | 30 | 1 | 500 to 504 | 558 to 567 (292 to 297) | +3.8 |
| 4 Boron 533 | 77 | 3 to 4 | 402 to 422 | 560 to 569 (293 to 298) | +6.2 |
| 5 The night | 210 | 1 to 2 | 444 to 446 | 558 to 568 (292 to 298) | +4.2 |
| 6 Load 100 | 25 | 4 | 554 to 559 | 561 to 579 (294 to 304) | +2.9 |
| 7 Boron 573 | 55 | 3 | 572 to 575 | 574 to 585 (301 to 307) | +6.1 |
| 8 The day | 150 | 3 | 495 to 497 | 577 to 586 (303 to 308) | +6.3 |

Measured on the plant of 1.12.2 (hot water in the top of the vessel, #976). About 9½ plant-hours. No alarm on three seeds, no watchdog message, lowest Primary pressure 2164 to 2173 psi (14.92 to 14.98 MPa); its low warning comes at 2150 (14.82).
A player who lets go and presses 5 s late: 4 1 5 2 3 3 3 holds, ΔREF +7.8 at most, 2155 psi (14.86 MPa) at the lowest, no alarm. Pressurizer Pressure Low comes when the rods are left alone for 45 minutes in step 2 and then pushed in: 2089 psi (14.40 MPa). It is on the expected list of steps 2 to 4.

Xenon (calculated, chart only): 100 % at the start, 128 % at 5.7 to 5.9 plant-hours, −707 pcm against the start, 100 % again about 2½ to 3 hours into the day, 94 % after 4, lowest 90 % after 7½, 96 to 98 % a day later (constants). 707 pcm is about 110 rod steps here.

## Why it is so

- **MED, not SLOW.** At SLOW the rods move about 55 plant-minutes in the day, at 10× more than 5 minutes of a held button. At MED it is about 10 plant-minutes, one minute. The clock comes down to 10× by itself when a rule asks for the rods.
- **±5.0, let go at ±3.0.** Let go at ±2.0 the water swings on to 558 °F (292 °C) and pressure to 2161 psi (14.90 MPa), once under 2150; 18 holds, not 21. At ±4.0, 22 holds.
- **50 MW.** At 70 MW xenon reaches 115 %, not 128, and the lesson is weak.
- **80 ppm down, 40 up.** 80 up by day puts the rods at the top for an hour. 140 down leaves them at 350 with rod limit warnings.
- **Its own start.** Xenon has to be settled, which it is not at the end of Hold Full Power.
- **Load is checked in every step.** "Load left alone" counts only at the step's own load (`at`), and steps 4 and 7 have a Load row. Without it step 3 ended after 38 plant-minutes and step 5 after 218 at 60 MW.
- **The boron messages start with the step that gives the order**, 4 and 7 (`from: 'open'`). `from: 'step'` on steps 3 and 6 meant "when that step is done", so they did not come before the order, only possibly before Continue.
- **With the rods at the top in the morning** (night against xenon with rods only, seeds 42, 7, 3): 100 MW after 105 to 109 plant-minutes, not 25, with xenon down from 128 to about 109 %. Step 6 says so.
- **Iodine.** Stepped through this day with the plant's constants (half-lives 6.57 and 9.21 h), iodine is at 78 % of its full-power value at the xenon peak and in the morning. So the peak is not "iodine used up": removal has met production. By day less xenon arrives than after days at full power, and removal is larger.
- **No check reads xenon.** The text says that a real control room has no such gauge.
- **Not modelled: power moving between the top and the bottom of the core.** The manual says so, ch4 §4.4 (it stood in step 5's More information until 2026-12-28).

## After the newcomer's play-through (2026-12-28)

The tables of this section and "Why it is so" were measured on the 1.13 lane before #976 and not repeated here, except where 1.12.2 is named. On this plant, seeds 42 / 7 / 3: first WITHDRAW 7 / 7 / 8 plant-minutes after 573, first INSERT 46 / 47 / 58.

**Typing 573 in step 7**, rods at the usual limits (±5.0, let go at ±3.0), seeds 42 / 7 / 3:

| | 42 | 7 | 3 |
|---|---|---|---|
| ΔREF when 573 is typed, °F | +3.7 | +0.9 | +3.6 |
| First −5.0 after, plant-minutes | 9 | 7 | 9 |
| WITHDRAW holds in step 7 | 2 | 3 | 2 |
| First +5.0 again, plant-minutes after 573 | 56 | 48 | 56 |
| INSERT holds after that, to the end | 3 | 4 | 4 |
| Rods at the end of step 7 / of the day | 564 / 511 | 570 / 506 | 566 / 505 |

The boron reads HOLD after about 15 plant-minutes; xenon falls from about 116 to 112 % in that time. So the water cools first, the rods come out, and about an hour later they go back in. Step 7 says so.

**Why step 7 waits 40 plant-minutes.** The full day on the full stack with a plain rod controller at the card's limits, 573 typed so long after 100 MW was reached (1.12.2 plant, seeds 42 / 7; 90 minutes seed 42 only):

| 573 typed after | Rods at most (627 is the top) | Holds from there on, out and in | Rods 4 plant-hours after 100 MW |
|---|---|---|---|
| 0 min | 624 / 625 | 11 / 11 | 499 / 503 |
| 40 min | 572 / 568 | 8 / 7 | 491 / 504 |
| 90 min | 552 | 9 | 498 |

Typed at once, the boron rises while the xenon has hardly begun to fall, and the rods have to come almost all the way out to keep the water warm. The card says so.

**The water left too cool in the night.** 693 left standing and the rods at the top: −69 °F (−38 °C) at the end of the night, and 69.8 MW, not 100, four plant-hours after Load was typed. Rods left alone in the morning: 100 MW after 165 minutes. Rods left alone at night only (−9 °F) and worked in the morning: 100 MW after 25 minutes, as usual. So the message says "if this goes on into the morning".

**Without the boron of step 7** (one ride): the rods reach the insertion limit about 3½ plant-hours after the load went up (margin 13 steps at 9 h, 0 at 10 h) and the plant warns. With 573 ppm the margin is 56 at 10 h, no alarm.

**Pressurizer Pressure Low in step 5.** On the usual route never. With WITHDRAW held on too long and an INSERT to put it right: up to +8.3 °F and back, no alarm (1.13 plant); up to +14.1 and back, 2117 psi (14.60 MPa), the alarm stands 4 plant-minutes. Step 5 says why it comes.

**The first row of step 7 is a wait** and its command belongs to the second row: without `wait_first` the clock stood at 1x for the whole 40 plant-minutes.

## Mistakes (seed 42)

| Mistake | What the player is told, and when | How it ends |
|---|---|---|
| Load 50 typed in step 1, before its step | "Load reads less than 100 MW. That comes in the next step, so it is too early.", 21 plant-seconds later, and the marked line says "Type 100 in Load" | typed back after 6 / 25 / 45 plant-minutes, Continue lights after 21 / 50 / 112, no rods needed; left alone, trip after 57 to 63 |
| Rods left alone in step 2 | "The water is more than 10 °F too warm for this load.", 7 plant-minutes after the load | trip after 76 plant-minutes (steam generator level low) |
| The same, rods after 45 minutes | the same, then "Fixed" | goes on; ΔREF had been +32 °F |
| 693 typed, not 533, put right after 20 minutes | "Boron target is higher than before, not lower.", 20 plant-seconds later, then "Fixed" | step 4 takes 130 minutes, the day ends as usual |
| 693 left standing | the same, after 22 minutes also "more than 10 °F too cool" | no trip, 67 °F (37 °C) too cool after 6 hours; the step does not end |
| Rods left alone in step 4 | "too warm", 27 minutes into the step | trip about 100 minutes after the message on 3 of 5 seeds (7, 3, 5); on 42 and 123 no trip in six hours, the water at about 579 °F (304 °C) and the message up |
| Rods left alone in step 5 | "too cool", 69 minutes into the step | no trip; the step ends after 7 h 50 min. If step 4 ended with the water warm (+4.9 °F), it stays within 6 °F, needs no message and ends after 4½ hours |
| Rods left alone in step 6 | "too cool" | 100 MW after 165 minutes, not 25 |
| Rods left alone in step 7 | "too warm" | trip 69 minutes after the message |

After a trip the trip notice offers Rewind, as everywhere.

## Real plants

OECD Nuclear Energy Agency, *Technical and Economic Aspects of Load Following with Nuclear Power Plants*, June 2011 (`inbox/sources/OECD_NEA_2011_Load_Following_Nuclear.pdf`; printed pages, the PDF counts two more):

- p. 8, executive summary: some units in France and Germany "follow a variable load programme with one or two large power changes per day"; "fuel costs represent a small fraction of the electricity generating cost".
- p. 15, section 1: "slow ramps of ≤1.5% Pr per minute are most often used in France"; "18 hours at rated power and 6 hours at low power" is a named operating mode.
- p. 31 and 32, section 3.2.1.2, the older French mode A: the boron comes out at night ("Removal of boron to compensate the xenon peak") and goes back in by day ("Boron addition to compensate the reduction of the xenon" effect).
- p. 32 and 33, section 3.2.1.3, mode G: grey rods, made because boron is slow and leaves water to be treated.

DOE-HDBK-1019/2-93 p. 40: the xenon peak comes "roughly 7 to 8 hours" after a cut from 100 to 50 %; ours after 5.7 to 5.9. Not sourced, measured on our plant: ±5 °F, the 80 and 40 ppm.
