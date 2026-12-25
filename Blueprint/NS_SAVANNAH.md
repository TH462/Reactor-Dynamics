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

## Not found yet

- Rod worth, rod speed and sequence, scram time, shutdown margin.
- Moderator temperature, Doppler and pressure coefficients; delayed neutron fraction; xenon worth. U §6.2 to §6.4 read "[Deleted]".
- Trip and alarm settings. S finds 90 MW overpower and 540 °F (282 °C) reactor outlet adequate, and says that with a 104 MW
  overpower setting a 2000 psia (13.79 MPa) pressure scram "should be added". Which were installed is not confirmed.
- Steam pressure and steam generator level against load; turbine performance; rod control logic.
- Operating procedures and voyage or startup test records.

Best lead: *Nuclear Merchant Ship Reactor, Final Safeguards Report*, eight volumes, about 1960 to 1962.
