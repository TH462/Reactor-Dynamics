# What the Savannah teaches: her couplings

One page, written 2026-12-30 before the first code, as `NSS_ENGINE_SPEC.md` 12 asks. It sets what must be right first. **A proposal: Tim has not ruled on it.** It is not a curriculum; that comes before lessons.
"E" is the engine spec. A coupling counts when the player can move one side and watch the other.

| # | Coupling | What the player sees | First true in | Proved by |
|---|---|---|---|---|
| 1 | **Load moves the reactor by itself** | shut the throttle, touch no rod: temperature rises, power follows the load down | step 1 | T1, T15, T3b |
| 2 | **Rods set temperature, load sets power** | pull group A at steady load: temperature climbs, power comes back | step 1 | S9, T2 |
| 3 | **Steam pressure falls as load rises** | 731 psia at no load, near 480 psig at full power | step 1 | S2, S3, T11 |
| 4 | **Coolant temperature moves pressurizer level and pressure** | a load cut swells the water into the pressurizer | step 1 | T6, T7 |
| 5 | **Boiler level swells the wrong way first** | steam up: level rises, then falls. Hand feeding is the ship's hard job | step 1 swell, step 2 feed | level program, E 5.6 |
| 6 | **Two loops share one reactor** | stop one pump: its boiler gives less, the other more; the reactor sees the mix | step 1 | S4, S5, T12, T5 |
| 7 | **A shut loop is its own system** | shut both valves: its pressure goes its own way; opened, it takes water from the pressurizer | step 2 | Z1 to Z4 |
| 8 | **Without pumps the core turns itself over** | outer elements reverse; decay heat still leaves | paths in step 1, reversal in step 2 | R6, N1 |
| 9 | **The bridge drives the reactor** | a bell order becomes steam, temperature, then power; astern too | step 2 | V1 to V5 |
| 10 | **Seal water, letdown and makeup hold the level between them** | stop letdown and level climbs, since seal water keeps coming | step 2 | false isolation, EOP 7 |
| 11 | **Losing air blinds the gauges, not the plant** | needles fall, alarms lie, true level rises | step 2 | EOP 4 |
| 12 | **Electric power, cooling water and air hold each other up** | one main section lost takes two pumps and nothing more: the motor boards change over. **Both lost, or one lost with a stuck transfer switch,** takes pumps, then cooling, then air | step 2 | EOP 2, 5 |
| 13 | **Xenon barely matters here** | critical again 23 minutes after a scram at sea | step 1 physics, step 2 trip | R2, V5 |

**Order of the auxiliaries in step 2, from this list:** pressure zones (7); steam, feed, condenser and shaft (5, 9); seal water, letdown, makeup (10); electrical, cooling water, air (12, 11); emergency cooling (8); then containment and radiation, which only report.
