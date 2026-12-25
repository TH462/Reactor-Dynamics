# NS Savannah: source data for the next plant

**Status: RECORD of sources (issue #975). Nothing is built, and work starts only after the current PWR is finished.**

*(OWNER RULING, 2026-12-24: "Add it as an issue and save info on the Savannah. This will be the next plant after we finish
the current plant. This might be a good candidate to copy completely with two loops and fewer simplifications than our current
plant.")*

The NS Savannah was a US cargo and passenger ship built to demonstrate nuclear power for merchant shipping: one PWR by
Babcock & Wilcox, two loops, geared steam turbines on one propeller. Fuel was removed in 1971.

**Rule for this file:** every number names its document and section. A number with no source is written "not found", never estimated.

## Sources

| Code | Document | Where |
|---|---|---|
| U | *Updated Final Safety Analysis Report*, STS-004-002 Rev VI (166 pages; the plant as preserved, with historical design data) | NRC ADAMS [ML111290258](https://www.nrc.gov/docs/ML1112/ML111290258.pdf) |
| S | *NS Savannah Safeguards Report for 80-MW Operation*, BAW-1264, 1963 | [OSTI 4096526](https://www.osti.gov/servlets/purl/4096526) |
| M | *Response to Severe Changes of Load on the Reactor System of Nuclear Ship Mutsu*, J. Nucl. Sci. Technol. 30(2), 116–130, 1993 | [J-STAGE](https://www.jstage.jst.go.jp/article/jnst1964/30/2/30_2_116/_pdf) |

Local copies (PDF and text) are in `inbox/sources/`, which is not in git.

## Reactor and primary loop

| Item | Value | Source |
|---|---|---|
| Rated thermal power | 80 MW; raised from 69 MW | U §7.1.1; S §1 |
| Fuel elements | 32: 16 in the second pass (flow down), 16 in the third pass (flow up) | U §6.1.1 |
| Flow path | through the thermal shields, down the second-pass elements, up the third-pass elements | U §6.1 |
| Control rods | 21, cross-shaped, on a square pitch; electric drive for normal motion, hydraulic scram | U §6.1.2, §10.3.2, §10.5 |
| Coolant flow | 9.2 million lb/hr (1159 kg/s), the same at all power levels | U §7.1.1 |
| Reactor inlet / outlet, 80 MW | 494.6 / 521.4 °F (257.0 / 271.9 °C) | U §7.1.1 |
| Average temperature | 508 °F (264 °C), "normally held constant at all power levels" | U §7.1.1, §8.1.1 |
| Primary volume | 1290 to 1375 ft³ (36.5 to 38.9 m³) | U §7.1.1 |
| Heatup / cooldown limit | 40 / 50 °F per hour (22 / 28 °C per hour), set by the vessel flange | U §7.1.1 |
| Vessel | 98 in (2.49 m) inside diameter, 6.5 in (165 mm) wall | U §7.2 |
| Loops | 2; each has 2 pumps, 1 steam generator, 2 check valves, 2 motor-operated stop valves | U §7.1 |
| Pumps | 4 canned-motor, 5000 gpm (0.315 m³/s) each, 70 psi (0.48 MPa) head; half-speed winding for decay heat | U §7.5 |
| Stop valve speed | 12 in/min (reactor outlet), 3 in/min (reactor inlet) | U §7.6 |

**The two sources disagree on the 80 MW temperatures:** S §2.3 gives 495.7 / 520.3 °F (257.6 / 271.3 °C). At 69 MW it gives
497.4 / 518.6 °F (258.6 / 270.3 °C). The averages agree at 508 °F.

## Pressurizer

| Item | Value | Source |
|---|---|---|
| Normal pressure | 1750 psia (12.07 MPa) | U §7.4 |
| Range during load changes | 1695 to 1800 psia (11.69 to 12.41 MPa) | U §7.4 |
| Steam / water volume | 92 / 62 ft³ (2.61 / 1.76 m³) | U §7.4 |
| Size | 18 ft 11 in (5.77 m) high, 4 ft 6 in (1.37 m) inside diameter | U §7.4 |
| Pilot-actuated relief valve | opens above 1930 psia (13.31 MPa); remote isolation valve in series | U §7.4 |
| Spring-loaded relief valves | 2; a three-way valve can isolate one of them, never both | U §7.4 |
| Design pressure | 2000 psig (13.89 MPa) | U §7.4 |
| Design load change | 100 to 20 % power in 3 seconds, no rod motion and no spray, stays within 2000 psig | U §7.4 |

## Steam generators (each of two, U Table 8-1)

| Item | Value |
|---|---|
| Type | horizontal U-tube heat exchanger below a separate steam drum, natural circulation, 20 cyclone separators |
| Heat load | 126.3 million Btu/hr (37.0 MW) |
| Primary flow | 4.6 million lb/hr (580 kg/s) |
| Primary inlet / outlet | 521.3 / 494.7 °F (271.8 / 257.1 °C) |
| Primary volume / pressure drop | 87 ft³ (2.46 m³) / 17.5 psi (0.12 MPa) |
| Feedwater temperature | 345 °F (174 °C) |
| Steam pressure | 455 psig (3.24 MPa), saturated |
| Secondary water, operating / full | 227 / 355 ft³ (6.43 / 10.05 m³) |
| Tubes | 812, 3/4 in (19 mm) outside diameter, 0.072 in (1.8 mm) minimum wall, type 304 stainless steel |
| Relief valves | 2 on each drum, 800 psig (5.62 MPa), 108,000 lb/hr (13.6 kg/s) in total |

Steam flow at 37 MW is 142,170 lb/hr (17.9 kg/s) each, and 153,700 lb/hr (19.4 kg/s) at 40 MW (S §2.2.1).

## Steam plant and propulsion

| Item | Value | Source |
|---|---|---|
| Total steam, design load | 303,000 lb/hr (38.2 kg/s) | U §7.1.1 |
| Shaft power / speed | 22,000 shp (16.4 MW), 22 knots; 20,000 shp (14.9 MW) at 20.25 knots cruising | U §1 |
| Turbines | high-pressure turbine crossed over to a low-pressure turbine; a separate astern section on the low-pressure rotor | U §8.3 |
| Reduction gear | 42.3 to 1 | U §8.3.3 |
| Main steam pressure | falls as power rises, because average temperature is held constant | U §8.2.1 |
| Main steam dump | manual, 190,000 lb/hr (23.9 kg/s), "used only during the initial testing" | U §8.2.1 |
| Condenser cooling | pump 20,000 gpm (1.26 m³/s), or a hull scoop 32,600 gpm (2.06 m³/s) | U §8.3.5 |
| Feed pumps | 2 steam-driven at 735 gpm (0.046 m³/s); 1 electric at 125 gpm (0.008 m³/s) for port and about half speed | U §8.3.2.1 |
| Emergency propulsion | 750 hp (560 kW) electric motor | U §8.4 |
| Electrical | 2 × 1500 kW turbine generators, 2 × 750 kW diesels, 300 kW emergency diesel (500 kW in another section) | U §8.5 |

## Control and safety

- **Reactor control** used manual rod movement together with the core's own negative feedback, with average temperature constant in
  steady state (U §10.4.1). The same section also names "the control system" as a source of rod movement.
- **No boron at power.** A soluble poison system could add boric acid as "an alternate means of reactivity control for reactor
  shutdown", worth about 11 % (U §9.1.2.1).
- **Containment:** designed for a peak accident pressure of 186 psig (1.38 MPa); later analyses gave 173 psig (1.29 MPa), then
  160 psig (1.20 MPa) (U §4.2.2.2).

## Data to check a model against

The Mutsu (Japan, 36 MW thermal, two-loop PWR) also held average temperature constant and used rods alone, with no boron (M §II).
Raising steam flow from 25 to 70 % of rated in 13 seconds took steam generator pressure from about 750 to 620 psi (5.2 to 4.3 MPa).
Mild load changes needed no rod movement (M, conclusions). She is a check on behaviour, not a source of Savannah's design numbers.

## Still missing

Operating procedures, alarm and level settings, the trip settings used at 80 MW, rod bank C, D and E worths, pressure and void
coefficients, feed temperature against load, actual electrical load, and ship records of a scram, natural circulation or a crash
astern. The tables at the end name the documents likely to hold them and who to ask.

---

# Part 2: the 1958 to 1968 engineering reports (collected 2026-12-24)

Units are the sources' own (US customary). Where this part and Part 1 differ, see "Where sources disagree".

Page numbers are PDF pages of the file in hand. "IMG" = checked against the page image; "OCR" = text layer only, check before use.
Quotes have obvious scan errors repaired. "Curve" = read by eye from a plotted curve.
No new constants from memory. "Derived" marks arithmetic done here.

Short names (local copies in `inbox/sources/savannah/`, named by OSTI number):
- **1260** = BAW-1260, Upgrading Analog Computer Analysis, B&W, Nov 1962 (`o4741092`). Printed page = PDF page - 13. **Best single source.**
- **1264** = BAW-1264, 80 MW safeguards report, Feb 1963 (OSTI 4096526)
- **1249-I** = BAW-1249 Vol I, replacement rod drives, Oct 1962 (`o4524567`)
- **1124** = BAW-1124, B&W quarterly, Jul-Sep 1958 (`o4212571`): DESIGN stage
- **3261 / 3261S / 3476** = ORNL-3261, its Supplement, ORNL-3476 (`o4818689`, `o4735242`, `o4164274`): CALCULATED, 63 MW
- **3238 / 3416** = ORNL Maritime annual reports 1961 / 1962 (`o4785484`, `o4735241`)
- **BMI** = AECU-4494 / BMI-B&W-639, control simulation, Jan 1958 (`o4080875`): early design, superseded by 1260
- **UFSAR** = Rev VI (ML111290258); **HAER** = HAER DC-64 written report (Library of Congress)

### 0. BAW-1260 parameter list, complete transcription (pp 30-34, all IMG)

Footnote: "This parameter list applies to the analog study. Slightly revised data became available toward the end of the study."

| Parameter | Beginning of life | Middle | End |
|---|---|---|---|
| Power split, 2nd pass / 3rd pass | 43.6 / 56.4 % | 37.8 / 62.2 % | 35.9 / 64.1 % |
| Moderator coeff, 2nd pass (dk/F) | -0.856e-4 | -0.564e-4 | -0.434e-4 |
| Moderator coeff, 3rd pass | -1.080e-4 | -1.275e-4 | -1.315e-4 |
| Moderator total (isothermal) | -1.936e-4 | -1.839e-4 | -1.749e-4 |
| Doppler, 2nd pass (dk/F) | -0.33e-5 | -0.26e-5 | -0.17e-5 |
| Doppler, 3rd pass | -0.81e-5 | -0.81e-5 | -0.82e-5 |
| Doppler total | -1.14e-5 | -1.07e-5 | -0.99e-5 |
| lambda 1 (1/s) | 3.0890 | 3.0702 | 3.0555 |
| lambda 2 | 1.1566 | 1.1556 | 1.1540 |
| lambda 3 | 0.3057 | 0.3070 | 0.3081 |
| lambda 4 | 0.1134 | 0.1141 | 0.1147 |
| lambda 5 | 0.0306 | 0.0306 | 0.0306 |
| lambda 6 | 0.0125 | 0.0125 | 0.0125 |
| beta 1 | 0.000354 | 0.000343 | 0.000334 |
| beta 2 | 0.001000 | 0.000965 | 0.000937 |
| beta 3 | 0.002958 | 0.002843 | 0.002754 |
| beta 4 | 0.001431 | 0.001381 | 0.001342 |
| beta 5 | 0.001543 | 0.001496 | 0.001459 |
| beta 6 | 0.000223 | 0.000215 | 0.000208 |
| beta total | 0.007509 | 0.007243 | 0.007034 |
| Neutron lifetime l* (s) | 2.7e-5 | 2.7e-5 | 2.7e-5 |
| Gap conductivity, 2nd pass (printed unit Btu/hr-ft2-F) | 0.15 | 0.131 | 0.091 |
| Gap conductivity, 3rd pass | 0.15 | 0.113 | 0.037 |
| Water film coeff, 4 pumps, 2nd / 3rd pass (Btu/hr-ft2-F) | 2838 / 2582 | same | same |

Per pass: fuel heat capacity 540 Btu/F, clad 297 Btu/F, pin surface 1889 ft2 (same for 2nd and 3rd).

| Transit time (s), from-to | 1 pump | 2 pumps | 4 pumps |
|---|---|---|---|
| Boiler outlet - 1st pass inlet | 2.22 | 2.27 | 1.36 |
| 1st pass inlet - 1st pass outlet | 13.52 | 6.92 | 4.15 |
| 2nd pass | 2.02 | 1.03 | 0.62 |
| 2nd pass outlet - 3rd pass inlet | 11.01 | 5.63 | 3.38 |
| 3rd pass | 2.51 | 1.28 | 0.77 |
| 3rd pass outlet - reactor outlet | 23.85 | 12.20 | 7.32 |
| Reactor outlet - boiler tube inlet | 2.71 | 2.77 | 1.66 |
| Boiler tubes | 2.90 | 2.97 | 1.78 |
| Boiler tube outlet - boiler outlet | 2.54 | 2.60 | 1.56 |
| Total | 63.28 | 37.67 | 22.60 |

| Item | 1 pump | 1 pump each loop | 4 pumps |
|---|---|---|---|
| Total primary flow (million lb/hr) | 2.65 | 5.18 | 8.63 |
| Core by-pass | 0.32 | 0.63 | 1.03 |
| 2nd pass element | 2.16 | 4.22 | 7.05 |
| 2nd pass leakage | 0.17 | 0.33 | 0.55 |
| 3rd pass element | 1.93 | 3.77 | 6.30 |
| Control rod channel | 0.23 | 0.45 | 0.75 |
| Overall boiler U (Btu/hr-ft2-F) | 452 | 445 | 650 |
| Boiler area, "Total area / 1.1" (ft2) | 3682 | 7364 | 7364 |
| Primary boiler water mass, weighted for tubes (lb) | 3338 | 6675 | 6675 |
| Secondary coolant mass (lb) | 9688 | 19,375 | 19,375 |
| Specific heat, primary / secondary | 1.18 / 1.15 | same | same |

| Valves, instruments, controller | Value |
|---|---|
| Pressurizer code valve | opens 2000 psig, 18,000 lb steam/hr |
| Secondary relief | opens 800 psig (520 F), 224,000 lb/hr |
| Steam by-pass (dump) valve | opens in 16 s, 190,000 lb/hr at 460 psia |
| Steam stop valves | close in 1 s |
| Throttle, normal positioning | ahead 27 s, astern 19 s |
| Throttle, emergency positioning | ahead 9 s, astern 9 s; ahead trip 3 s |
| Time constants | Th safety 2.0 s; Th and Tc indication/control 20 s; steam flow 3 s |
| Controller dead band / full speed | error 1/63 / error 3/63 |
| Rod speed in auto | "Jump height" 5 in/min at 1/63 error, 5 to 15 in/min |
| Scram delay | 240 ms |
| Steam signal gain / Tavg gain / integral time | 1.0 / 2000 Btu/s/F / 200 s |

### 1. Rods and control

| Item | Value | Source | Quote / note |
|---|---|---|---|
| Total rod worth | ~16 % dk | 3476 p14 (OCR) | "The worth of all control rods in the reference core was about 16%" |
| Total rod worth, 1958 estimate | 0.140 dk | 1124 p26 | "Estimated Total Movable Rod Worth (21 rods)" |
| Shutdown margin, cold clean | "something over 2%"; 1.4 % with central rod out | 3476 p14 | "the one-stuck-rod shutdown margin was 1.4%". Reference core is single-zone 4.2 % |
| A bank (4 rods) hot worth | ~4.35 % dk, S-curve | 3261S p37 Fig 22 (IMG, curve) | in the lifetime rod pattern only |
| B bank (4 rods) | ~3.3 % | same | X and A in; C, D, E out |
| X rod (centre) | ~1.65 % | same | asymmetric, worth more in the bottom half |
| Highest single rod | 1.2 % | 1260 p87 (OCR reads "1.270") | "the highest worth assigned to any rod is 1.2% for the central rod" |
| C, D, E bank worths, core I | **not found** | - | - |
| Programme | outer banks first (C, D, E out), then B, A, X over life | 3261S p36 (IMG) | "critical B-rod bank position at 24 in. withdrawn; X and A rods fully inserted" |
| Linearized programme slope, replacement drives | 1.32e-3 dk/in; 4.1e-5 dk per 1/32 in step | 1260 p91 (IMG) | "The computed linearized rod worth is 1.32 x 10^-3 dk per inch" |
| Stroke | 58 in | 1260 p24; 1124 p32 | "The total rod stroke is 58 inches" |
| Max speed, installed GE drives | ~15 in/min | 1260 p24 | "approximately 15 inches per minute" |
| Scram, installed GE drives | < 1 s after 240 ms delay | 1260 p27 | "full insertion of all control rods in less than 1 second" |
| Fast insertion | ~4 min full travel | 1260 p28 | "approximately 4 minutes" |
| Replacement drives (Marvel-Schebler) | 2, 6, 13.5 in/min manual; 0.375 in/rev | 1249-I pp 36, 40 | "fixed speeds of 2, 6 or 13.5 inches per minute" |
| Capsize scram, replacement drives | list > 45 deg, 13.5 in/min | 1249-I p43 | "exceeds 45 degrees in roll, pitch or combination" |
| Auto control | power error = steam load + Tavg proportional + integral; holds 508 F | 1260 p28 | "maintain the steady state temperature of the primary coolant system at 508 F" |
| Auto to manual | 6.9 MW | 1260 p88 | "the plant is automatically switched to manual control at 6.9 MW-t" |
| Temperature-only control | unstable | 1260 p91 | "temperature control alone is unstable" |

**Which drives were on the ship?** The UFSAR (pp 135-137) describes "electromechanical, hydraulic control rod drives" and scram "by hydraulic pressure", i.e. the GE type. No page opened shows the Marvel-Schebler gravity-scram set was ever fitted. Model the GE drives.

### 2. Reactivity

| Item | Value | Source | Note |
|---|---|---|---|
| Moderator coeff, MEASURED ("NSS 110") | -3.4 cents/F | 1260 p95 (IMG) | Derived with beta 0.007509: -2.55e-4 dk/F, 32 % stronger than the design list |
| Power coeff, MEASURED | -1.3 cents/MW | 1260 p95 (IMG) | Model 1: -1.00; Model 2: -1.2 |
| Primary flow, MEASURED | 9.38e6 lb/hr | 1260 p95 (IMG; last digit faint) | HAER 2 x 4.69e6 agrees |
| k clean, rods out | 1.112 (68 F), 1.080 (500 F, zero power), 1.067 (500 F, full power) | 1124 p25 | design |
| Deficits | temp 0.032; power 0.013; Xe+Sm 0.020; burnup 0.047 | 1124 p26 | design |
| Zero-to-full power deficit assumed for the rod programme | 1.32 % dk (OCR) | 3238 p34 | "power reactivity deficit of 1.32%" |
| Equilibrium xenon | 1.2 % dk | 3261 p61 | "equilibrium xenon (1.2% dk)" |
| Peak xenon over equilibrium | 0.08 % dk, ~4 h after shutdown | 3261 p61; 3238 p68 | very small: xenon hardly limits restart |
| Cold coefficient | positive to ~150 F, zero ~62.4 C on the critical experiment | 1124 pp 26, 29 | "slightly positive up to about 150 F" |
| Moderator coeff vs plutonium | ~10 % weaker after 3 yr | 3261S p43 | matches the 1260 trend |
| Burnup slope | 0.036 dk per full-power year at 63 MW | 3261S p26 | - |
| Core life | ~1.7 full-power years | 3261S p30 | calculated |
| Pressure coeff, void coeff, samarium alone | **not found** | - | - |

### 3. Trips, interlocks, valves

Installed on the ship, Nov 1962 (1260 pp 27-28, "The safety system causes a scram when any of the following events" occurs):

| Scram | Setting |
|---|---|
| Overpower, OPERATE mode | 90 MW (130 % of 69 MW) |
| Overpower, START mode | 21 MW (30 %) |
| Reactor outlet temperature | 540 F |
| Low pressurizer pressure | 1485 psig |
| All primary pumps lost | running pumps = 0 |
| Period, below 10 % power | 8.7 s |
| Rod-drive hydraulic pressure | < 2900 psig |
| Other | loss of 2-phase drive power; nuclear instrument failure; cubicle doors; rod test switches; manual |
| Fast insertion (not a scram) | period 13 s below 10 %; group demand unit failure; rod off carriage |

**The 104 MW and 2000 psia trips were proposals.** 1264 studied 104 MW, then rejected it: "the overpower scram should be set at 96 MW for all cases" (p21). Its required changes (p37) are: Run <= 96 MW, Start <= 22.4 MW, ADD a 2000 psi high-pressure scram, emergency cooler flow 40 to 80 gpm. 1260 (p22) lists high pressure under "Actions to be Added". So neither was installed in early 1963. **No page found shows what was fitted for later 80 MW operation.** UFSAR Rev V and VI give no setpoints.

| Valve / limit | Value | Source |
|---|---|---|
| Pilot-operated relief | ~1915 psig (UFSAR: > 1930 psia, same number) | 1260 p26; UFSAR p81 |
| Code valves | 2000 psig; two fitted, one lined up; 200 gpm on water | 1260 pp 26, 85 |
| Pressurizer | 1750 psia; 62 ft3 water, 92 ft3 steam; 222 kW heaters (160 in groups of 12, 12, 24, 40, 72) | 1260 p25; UFSAR p128 |
| Pressure swing in normal load changes | 1695 to 1800 psia | UFSAR p81 |
| Heatup / cooldown limit | 40 / 50 F per hour | UFSAR p74 |
| Containment isolation | > 5 psig | UFSAR |
| Alarm setpoints | **not found** | - |

### 4. Core

| Item | Value | Source |
|---|---|---|
| Elements | 32 (16 per pass), 164 pins each, 9.73 in pitch, 66.0 in active | 3261 pp 10-12 |
| Enrichment | 4.2 % inner (3rd pass), 4.6 % outer (2nd pass) | 1124 p25; 3261S p26 |
| Pin | clad OD 0.500 in, ID 0.430 in, pellet 0.4245 in, 9.974 g/cc | 1124 p31 (OCR, 1958 design) |
| Loading | UO2 8055 kg, U 7099.9 kg, U-235 312.4 kg | 1124 p26 |
| Burnable poison | none | 1124 p24: "Burnable poison has been eliminated from the NMSR core design" |
| Heat-transfer area | ~3780 ft2 | 1260 p25; HAER 3778 |
| Average 3rd-pass heat flux at 69 MW | 70,500 Btu/hr-ft2 | 1260 p15 |
| Radial peaking, two-zone | no rods 1.98; X 1.60; A+X 1.44; A+B+X 1.49; all 1.44 | 3261S p39 (OCR) |
| Overall peaking | 2.9 calculated; 3.75 design | 3261S p39 |
| Fuel melt limit | 5000 F, at ~140,000 Btu/hr-ft2 3rd-pass average | 1260 p16 (IMG) |

Burnout limits (1260 p16, IMG), 3rd-pass average flux Btu/hr-ft2 and power:

| Pumps | 1750 psia | 1500 psia |
|---|---|---|
| 4 | 190,000 / 186 MW | 179,000 / 175 MW |
| 3 | 173,000 / 169 | 160,000 / 157 |
| 2 (2 loops) | 152,000 / 148 | 138,000 / 135 |
| 1 | 120,000 / 118 | 107,000 / 105 |

### 5. Steam side

| Item | Value | Source |
|---|---|---|
| Steam pressure | 730 psia zero load; ~460 psia at 69 MW | 1260 p27 |
| Steam pressure, turbine inlet, SEA TRIAL | 482 psi at 70.3 MW; 450 psi at 76.1 MW | HAER p30 |
| Steam flow per generator | 142,170 lb/hr at 37 MW; 153,700 at 40 MW | 1264 p12 |
| Level programme | constant mass 20 to 80 % power | 1260 p44: "the boiler level is programmed to make Ms a constant" |
| Level setpoints in inches | **not found** | - |
| Water volume, operating | 227 ft3 per generator | UFSAR p86 |
| Tubes | 812 per generator, 3/4 in OD, 0.072 in wall | UFSAR p87 |
| Feed temperature | 345 F at design load; vs load **not found** | UFSAR pp 74, 86 |
| Main feed pumps | 2 turbine-driven 735 gpm; port pump 125 gpm | UFSAR p90 |
| Dump | 190,000 lb/hr; "used only during the initial testing" | UFSAR p88 |
| Turbine full load | HP 4,565 rpm, LP 2,989 rpm, shaft 108 rpm, 20,240 hp, 21 kn | HAER p30 |
| Turbine 110 % | 4,635 / 3,073 / 112 rpm, 22,320 hp, 24 kn, 76.1 MW | HAER p30 |
| Astern turbine | 8,000 shp at 53.5 shaft rpm; guard valve blocks ahead and astern together | HAER pp 20, 22 |
| Vacuum | 29.00 in Hg (full), 28.93 (110 %) | HAER p30 |
| Take-home motor | 750 hp, 440 V | UFSAR p91 |
| Generators | 2 x 1500 kW turbine, 2 x 750 kW diesel, emergency diesel (see disagreements) | UFSAR p92 |
| Actual electrical load | **not found**; analysis uses 10 MW reactor power for the turbine generators | 1260 p88 |

HAER Table A: "Data obtained during sea trials. See NS Savannah Safety Assessment, Rev. 3, B-7 - B-9."

### 6. Tests we can check against

**Yorktown dockside runs, April 1962** (1260 pp 93-94, 170-173; IMG, curve). Load set with the dump valve, feed by hand, makeup in manual. Ship traces:

| Run 3D, 45 MW to base load | 0 | 1 min | 2 min | 3 min | 5 min |
|---|---|---|---|---|---|
| Reactor power (MW) | 45 | ~30 | ~18.5 | ~13.5 | ~11 |
| Steam pressure (psig) | ~540 | ~660 | ~700 | ~718 | ~725 |
| (Th+Tc)/2 (F) | 508 | ~510 | ~514.5 | ~517 | ~517.5 |

Steam flow falls ~175,000 to ~20,000 lb/hr in ~0.8 min.

| Run 4D, base load to 45 MW | 0 | 1 min | 2 min | 3 min |
|---|---|---|---|---|
| Reactor power (MW) | ~13 | ~40 | ~42 | ~42.5 |
| Steam pressure (psig) | ~655 | ~570 | ~567 | ~560 |
| (Th+Tc)/2 (F) | 508 | ~507.5 | ~508 | ~508 |

In 4D "the rods are manually moved at the very beginning". For 3D the text does not say whether rods moved. The ship's steam-flow meter was doubtful at low flow (p94).

Calculated, not tests:
- 20 to 100 % steam demand in 9 s, auto rods at 1 %/min: Tavg +-6 F, power peaks ~78 MW (1260 pp 87, 166).
- Turbine trip 69 to 10 MW in 1 s: no rods, steam relief lifts at 65 s, power levels at 20 MW (p88).
- Capsize, no scram: 12 MW at 60 s, 3 MW at 2 min, 508 to 544 F (pp 83-84).
- Design manoeuvres: 20 to 85 % in 10 s; 100 to 20 % in 3 s (BMI p28).
- Decay heat, all power lost, emergency cooler at 40 gpm from 80 MW: safety valve lifts at ~30 min (1264 p14).
- Natural circulation carries 94,000 Btu/hr-ft2 without burnout (1264 pp 26-27).

Milestones (3416 p15): first critical 21 Dec 1961; first full power 3-6 Apr 1962.
**Not found:** scram traces from the ship, a natural-circulation test, a crash-astern test, zero-power physics results on board.

### 7. Operating procedures
No startup, shutdown or manoeuvring procedure in hand. BAW-1164 Vol III (catalog only) reproduces a startup procedure and a loss-of-AC procedure.

### Where sources disagree
1. **Moderator coefficient**: design -2.58 cents/F, ship -3.4. Use the ship's. (1260 p95)
2. **Primary flow**: 8.63e6 (1260 list), 9.2e6 (UFSAR), 9.38e6 lb/hr (measured, HAER and 1260). Use 9.38e6.
3. **Secondary water mass**: ~17,000 lb (1260 p26) vs 19,375 lb (1260 p33), same report.
4. **High-pressure trip unit**: 2000 psia (1264 p21) vs 2000 psig (1264 p37), same report.
5. **Rated power**: 69 MW (1960-62) vs 80 MW (UFSAR). HAER p7 doubts more than 77 MW was ever needed.
6. **Emergency diesel**: 300 kW (UFSAR p92) vs 500 kW (UFSAR p100).
7. **Rod worth**: 14 % (1958 B&W) vs 16 % (ORNL).
8. **Scram drive**: hydraulic (UFSAR, 1260, HAER report) vs "by gravity" (HAER drawing sheet text).
9. **Pump flow**: 5,000 gpm rated (UFSAR) vs 2,000 gpm (HAER drawing sheet text). Trust 5,000.
10. **Steam relief**: 224,000 lb/hr total (1260) vs 108,000 lb/hr, apparently per drum (UFSAR p87).
11. **Kinetics**: BMI 1958 used beta 0.00786 and pass split 27.5/72.5; 1260 says design values were re-evaluated. Use 1260.

### Documents
**Text in hand** (OSTI: https://www.osti.gov/servlets/purl/ID)
- 4741092 BAW-1260; 4524567 BAW-1249 Vol I; 4096526 BAW-1264; 4212571 BAW-1124; 4063851 BAW-1203 Vol I (zero-power flux maps, stuck-rod result)
- 4080875 AECU-4494 control simulation; 4305338 BMI-1269 accident simulation
- 4818689 ORNL-3261; 4735242 Suppl; 4164274 ORNL-3476; annual reports 4271766 (1958), 4196901 (1959), 4106795 (1960), 4785484 (1961), 4735241 (1962)
- 4801494 ORNL-2867; 4027498 TID-11250 Ebasco design review; 1143686 AEC booklet; 4302454 bibliography
- UFSAR Rev VI ML111290258; Rev V https://www.nrc.gov/docs/ML0912/ML091280436.pdf
- HAER DC-64 report: https://tile.loc.gov/storage-services/master/pnp/habshaer/dc/dc1000/dc1047/data/dc1047data.pdf ; drawings https://www.loc.gov/pictures/item/dc1047/ (31 sheets; I read only the archive.org text layer, ma55haer2007, not the images)
- In hand with no text layer, not read: 4585219 (maintenance and repair experience, 16 pp), 4013878 (patent 2,982,713, 16 pp)

**Catalog only** (OSTI ID, no digital text)
- BAW-1164 Final Safeguards Report: Vol I 4644743, III 4644742, IV 4673603, V 4662102, VII 4673601, VIII 4649737
- NP-8565 test and startup 4167905; BAW-1187 Reactivity Manual 4014913; BAW-1202 Zero Power Test 4785752; BAW-1203 Vols II-IV 4840009, 4832791, 4824068; BAW-1249 Vol II 4700692; BAW-1208 4026238; BAW-1206 kinetic stability 4014721; TODD/SML-NSS-6 4059622; EUR-1621.e 4040207; TID-21054 4014815
- TRID (site refused connections; known from search listings only): 3435-3437 Operating Manual Vols 1-3; 3233-3234 Training Manual; 3184 Operating Specifications; 3443, 3445, 3151 Safety Assessment; 3192 "500 Full Power Hour Tests"; 3246 "Propulsion System Performance"; 2949 test and trials; 2255 BAW-1122; 2859 BMI-B&W-650; 3804 Operating Experience. Holding libraries not established.
- BAW-1044 status report 4274457: no text at OSTI; a copy is listed at UNT.

**Not obtained:** OSTI ETDE 10170720 "Civilian nuclear ships" (server error 500). No paywalled item was opened.

**Sites that refuse automated access, not used:** UNT Digital Library and its web archive (robots.txt bars Claude's crawler; one request there returned 404 before I read that file), MARAD (access denied). A person can open them in a browser.

### Still missing, best place to ask
| Missing | Document likely to hold it | Ask |
|---|---|---|
| 80 MW trip and alarm settings, startup and manoeuvring procedures | Operating Manual Vols 1-3; Technical Specifications Oct 1962 and later; Operating Specifications | MARAD N.S. Savannah programme (HAER says vendor manuals are kept in the ship's library), FOIA if needed; NRC Public Document Room, docket 50-238, pre-1976 |
| Bank worths, on-board physics, pressure and void coefficients | Reactivity Manual BAW-1187; 500 Full Power Hour Tests; Safety Assessment Rev III (1968) ch 6 | same, plus OSTI "request document" |
| Sea-trial traces, scram, natural circulation, crash astern | Safety Assessment Vol 5 Part 2; Propulsion System Performance (1965) | same |
| Feed temperature vs load, level setpoints, electrical load | Safety Assessment Rev III pp B-7 to B-9; Training Manual Vol 2 | same |
