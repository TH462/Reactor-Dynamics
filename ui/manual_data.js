;(function (RD) {
  "use strict";
  RD.MANUAL = {
    "_generated": "by tools/gen_manual_reference.js — do not hand-edit; re-run after engine/config changes",
    "pwr": {
      "id": "pwr",
      "plant": "pwr",
      "design_version": null,
      "name": "Pressurized Water Reactor (PWR)",
      "reference_only": true,
      "indications": [
        {
          "id": "power_range",
          "name": "Reactor Power",
          "measures": "Reactor power (from neutron flux), as a percent of rated.",
          "unit": "%",
          "range": [
            0,
            200
          ],
          "lag_s": 0.1,
          "derived": false,
          "boolean": false,
          "alarms": [
            "high_flux"
          ]
        },
        {
          "id": "tavg",
          "name": "Average Coolant Temp (Tavg)",
          "measures": "Average primary-coolant temperature.",
          "unit": "°C",
          "range": [
            30,
            343
          ],
          "lag_s": 4,
          "derived": false,
          "boolean": false,
          "alarms": [
            "high_tavg",
            "low_tavg"
          ]
        },
        {
          "id": "thot",
          "name": "Hot-Leg Temp (Thot)",
          "measures": "Coolant temperature leaving the core.",
          "unit": "°C",
          "range": [
            30,
            343
          ],
          "lag_s": 4,
          "derived": false,
          "boolean": false,
          "alarms": []
        },
        {
          "id": "tcold",
          "name": "Cold-Leg Temp (Tcold)",
          "measures": "Coolant temperature returning to the core.",
          "unit": "°C",
          "range": [
            30,
            343
          ],
          "lag_s": 4,
          "derived": false,
          "boolean": false,
          "alarms": []
        },
        {
          "id": "primary_pressure",
          "name": "Primary Pressure",
          "measures": "Primary-loop (Reactor Coolant System, RCS) pressure — kept high to prevent boiling.",
          "unit": "MPa",
          "range": [
            0,
            20.7
          ],
          "lag_s": 0.5,
          "derived": false,
          "boolean": false,
          "alarms": [
            "pzr_pressure_high",
            "pzr_pressure_low",
            "pzr_pressure_lolo",
            "accum_aligned"
          ]
        },
        {
          "id": "pzr_level",
          "name": "Pressurizer Level",
          "measures": "Water level in the Pressurizer (PZR). Can rise misleadingly during a loss-of-coolant (the TMI trap).",
          "unit": "%",
          "range": [
            0,
            100
          ],
          "lag_s": 2,
          "derived": false,
          "boolean": false,
          "alarms": [
            "pzr_level_high",
            "pzr_level_cutoff",
            "pzr_level_lolo"
          ]
        },
        {
          "id": "sg_level",
          "name": "Steam Generator Level",
          "measures": "Water level in the Steam Generators (SG). Briefly moves the \"wrong way\" on fast power changes (shrink/swell).",
          "unit": "%",
          "range": [
            0,
            100
          ],
          "lag_s": 3,
          "derived": false,
          "boolean": false,
          "alarms": [
            "sg_level_hihi",
            "sg_level_high",
            "sg_level_low",
            "sg_level_lolo"
          ]
        },
        {
          "id": "steam_flow",
          "name": "Steam Flow",
          "measures": "Steam flow to the turbine (1.0 = rated).",
          "unit": "×rated",
          "range": [
            0,
            1.2
          ],
          "lag_s": 1,
          "derived": false,
          "boolean": false,
          "alarms": []
        },
        {
          "id": "fw_flow",
          "name": "Feedwater Flow",
          "measures": "Feedwater flow (1.0 = rated).",
          "unit": "×rated",
          "range": [
            0,
            1.2
          ],
          "lag_s": 1,
          "derived": false,
          "boolean": false,
          "alarms": []
        },
        {
          "id": "mwe_output",
          "name": "Electrical Output",
          "measures": "Gross electrical power to the grid.",
          "unit": "MWe",
          "range": [
            0,
            130
          ],
          "lag_s": 0.2,
          "derived": false,
          "boolean": false,
          "alarms": []
        },
        {
          "id": "turbine_rpm",
          "name": "Turbine Speed",
          "measures": "Turbine/generator speed; locked to the grid when synchronized.",
          "unit": "RPM",
          "range": [
            0,
            2000
          ],
          "lag_s": 0.5,
          "derived": false,
          "boolean": false,
          "alarms": []
        },
        {
          "id": "condenser_vacuum",
          "name": "Condenser Vacuum",
          "measures": "Condenser vacuum — needed for the turbine to run.",
          "unit": "kPa",
          "range": [
            0,
            102
          ],
          "lag_s": 5,
          "derived": false,
          "boolean": false,
          "alarms": [
            "cond_vac_low",
            "cond_vac_trip"
          ]
        },
        {
          "id": "charging_flow",
          "name": "Charging Flow",
          "measures": "CVCS flow being pumped INTO the primary (make-up). Balanced against letdown to hold pressurizer level.",
          "unit": "×rated",
          "range": [
            0,
            0.000267
          ],
          "lag_s": 2,
          "derived": false,
          "boolean": false,
          "alarms": [
            "charging_high"
          ]
        },
        {
          "id": "letdown_flow",
          "name": "Letdown Flow",
          "measures": "CVCS flow being drawn OUT of the primary through the letdown orifices. Balanced against charging.",
          "unit": "×rated",
          "range": [
            0,
            0.000267
          ],
          "lag_s": 2,
          "derived": false,
          "boolean": false,
          "alarms": []
        },
        {
          "id": "steam_pressure",
          "name": "Steam Generator Pressure",
          "measures": "Secondary steam pressure at the steam generator. It sets the temperature the primary is rejecting its heat into, so it is what average coolant temperature ultimately rides on — open the turbine valves, this falls, the gradient across the tubes widens, and the reactor follows without a rod moving.",
          "unit": "MPa",
          "range": [
            0,
            8.5
          ],
          "lag_s": 0.5,
          "derived": false,
          "boolean": false,
          "alarms": [
            "sg_press_high"
          ]
        },
        {
          "id": "boron_analyzer",
          "name": "Boron Concentration (lab sample)",
          "measures": "Boron concentration in the primary coolant, from a chemistry sample — NOT a live board indication. Real plants sample; they do not trust an online boronometer. Take a sample to refresh it.",
          "unit": "ppm",
          "range": [
            0,
            2500
          ],
          "lag_s": 45,
          "derived": false,
          "boolean": false,
          "alarms": []
        },
        {
          "id": "governor_valve",
          "name": "Turbine Governor Valve",
          "measures": "Position of the turbine governor valve — how much steam the turbine is being allowed to take.",
          "unit": "%",
          "range": [
            0,
            100
          ],
          "lag_s": 0.3,
          "derived": false,
          "boolean": false,
          "alarms": []
        },
        {
          "id": "hpi_flow",
          "name": "Emergency Injection Flow",
          "measures": "Flow delivered by the merged HPI/LPI emergency injection system.",
          "unit": "×rated",
          "range": [
            0,
            1.2
          ],
          "lag_s": 1,
          "derived": false,
          "boolean": false,
          "alarms": []
        },
        {
          "id": "accumulator_flow",
          "name": "Accumulator Flow",
          "measures": "Flow from the passive safety-injection accumulators, which discharge on their own once primary pressure falls below their cover-gas pressure.",
          "unit": "×rated",
          "range": [
            0,
            1.2
          ],
          "lag_s": 0.5,
          "derived": false,
          "boolean": false,
          "alarms": []
        },
        {
          "id": "steam_dump_valve",
          "name": "Steam Dump Valve",
          "measures": "Position of the steam dump (turbine bypass) to the condenser — the heat sink when the turbine cannot take the steam.",
          "unit": "%",
          "range": [
            0,
            100
          ],
          "lag_s": 0.3,
          "derived": false,
          "boolean": false,
          "alarms": []
        },
        {
          "id": "primary_leak_flow",
          "name": "Primary Leak Rate",
          "measures": "Indicated leakage out of the primary system.",
          "unit": "×rated",
          "range": [
            0,
            0.06
          ],
          "lag_s": 0.2,
          "derived": false,
          "boolean": false,
          "alarms": []
        },
        {
          "id": "startup_rate",
          "name": "Startup Rate (SUR)",
          "measures": "How fast power is changing, in decades per minute — positive is rising. The rate indication the approach to criticality is flown on.",
          "unit": "DPM",
          "range": [
            -5,
            10
          ],
          "lag_s": 2,
          "derived": false,
          "boolean": false,
          "alarms": [
            "sur_high"
          ]
        },
        {
          "id": "porv_tailpipe_temp",
          "name": "PORV Tailpipe Temperature",
          "measures": "Temperature of the relief-valve discharge line. Runs warm (~80 °C) on normal seat leakage; a HOT line (~150 °C) behind a \"closed\" PORV means the valve is passing steam — the indication that finally revealed TMI.",
          "unit": "°C",
          "range": [
            0,
            250
          ],
          "lag_s": 10,
          "derived": false,
          "boolean": false,
          "alarms": []
        },
        {
          "id": "source_range",
          "name": "Source Range (SR) Counts",
          "measures": "Startup neutron counter, counts per second on a log scale — the shutdown/startup flux indication. Reads the range floor when de-energized.",
          "unit": "cps",
          "range": [
            1,
            1000000
          ],
          "lag_s": 0.5,
          "derived": false,
          "boolean": false,
          "alarms": [
            "sr_high_flux",
            "hi_flux_shutdown"
          ]
        },
        {
          "id": "intermediate_range",
          "name": "Intermediate Range (IR) Current",
          "measures": "Compensated ion chamber current, amperes on a log scale — carries the indication from the SR handoff up to ~10 % power.",
          "unit": "A",
          "range": [
            1e-11,
            0.0025
          ],
          "lag_s": 0.5,
          "derived": false,
          "boolean": false,
          "alarms": []
        },
        {
          "id": "afw_flow",
          "name": "Auxiliary Feedwater Flow",
          "measures": "Flow delivered by the auxiliary feedwater (AFW) pumps — the post-trip heat sink when main feed is gone.",
          "unit": "×rated",
          "range": [
            0,
            1.2
          ],
          "lag_s": 1,
          "derived": false,
          "boolean": false,
          "alarms": []
        },
        {
          "id": "afw_discharge_pressure",
          "name": "AFW Discharge Pressure",
          "measures": "Auxiliary-feedwater pump discharge pressure. Pumps can run against shut valves: pressure up, flow zero (the TMI-2 trap).",
          "unit": "MPa",
          "range": [
            0,
            12
          ],
          "lag_s": 0.5,
          "derived": false,
          "boolean": false,
          "alarms": []
        },
        {
          "id": "hpi_discharge_pressure",
          "name": "Emergency Injection Discharge Pressure",
          "measures": "HPI/LPI pump discharge pressure — read with flow to tell \"running but blocked\" from \"running and delivering\".",
          "unit": "MPa",
          "range": [
            0,
            18
          ],
          "lag_s": 0.5,
          "derived": false,
          "boolean": false,
          "alarms": []
        },
        {
          "id": "condensate_flow",
          "name": "Condensate Flow",
          "measures": "Flow from the condensate pump feeding the main feedwater pump suction. No condensate, no main feed.",
          "unit": "×rated",
          "range": [
            0,
            1.2
          ],
          "lag_s": 1,
          "derived": false,
          "boolean": false,
          "alarms": []
        },
        {
          "id": "sg_level_wide",
          "name": "Steam Generator Level (wide range)",
          "measures": "Steam-generator level on the WIDE-range scale — stays on scale during heatup, cooldown and post-trip drain, where the narrow range pegs.",
          "unit": "%",
          "range": [
            0,
            100
          ],
          "lag_s": 4,
          "derived": false,
          "boolean": false,
          "alarms": []
        },
        {
          "id": "sg_steam_flow",
          "name": "Total Steam Flow",
          "measures": "TOTAL flow leaving the steam generator on the main steam line — turbine plus dump plus safeties. This is the number feedwater must match; the turbine-only Steam Flow reads ~0 when the dump is carrying the plant.",
          "unit": "×rated",
          "range": [
            0,
            2
          ],
          "lag_s": 1,
          "derived": false,
          "boolean": false,
          "alarms": []
        },
        {
          "id": "cw_inlet_temp",
          "name": "Circulating-Water Inlet Temperature",
          "measures": "Temperature of the cooling water entering the condenser from the tower/river. Sets the achievable condenser vacuum, so it is the outside-world input to how much power the turbine can make on a given day.",
          "unit": "°C",
          "range": [
            0,
            45
          ],
          "lag_s": 20,
          "derived": false,
          "boolean": false,
          "alarms": []
        },
        {
          "id": "rcs_flow",
          "name": "RCS Loop Flow",
          "measures": "Reactor coolant flow through the loop, percent of rated, from the elbow taps on the crossover-leg elbow (a differential-pressure measurement — nothing is inserted into the flow path). This is the channel the low-flow reactor trip reads, so it can lag, drift or fail like any other transmitter.",
          "unit": "%",
          "range": [
            0,
            120
          ],
          "lag_s": 1,
          "derived": false,
          "boolean": false,
          "alarms": []
        },
        {
          "id": "pzr_spray_flow",
          "name": "Pressurizer Spray Flow",
          "measures": "Flow through the pressurizer spray line, percent of the line's maximum — cold-leg water sprayed into the steam space to condense steam and lower pressure. Zero with the valve shut; pinned at zero when the RCPs that drive it are off.",
          "unit": "%",
          "range": [
            0,
            110
          ],
          "lag_s": 1,
          "derived": false,
          "boolean": false,
          "alarms": []
        },
        {
          "id": "containment_pressure",
          "name": "Containment Pressure",
          "measures": "Containment building pressure. Sits at atmospheric on a healthy plant; rises when a break or open relief valve discharges into the building — the direct evidence that primary inventory is leaving through a containment-side hole (a tube rupture bypasses it into the steam generator instead).",
          "unit": "MPa",
          "range": [
            0,
            0.8
          ],
          "lag_s": 1,
          "derived": false,
          "boolean": false,
          "alarms": [
            "ctmt_press_hi",
            "ctmt_press_hihi"
          ]
        },
        {
          "id": "containment_temp",
          "name": "Containment Temperature",
          "measures": "Containment atmosphere temperature. A steam release drives it with pressure (the atmosphere runs at the steam's saturation temperature); the channel is slow — a building RTD, not a pipe probe.",
          "unit": "°C",
          "range": [
            0,
            200
          ],
          "lag_s": 10,
          "derived": false,
          "boolean": false,
          "alarms": []
        },
        {
          "id": "containment_sump_level",
          "name": "Containment Sump Level",
          "measures": "Water level in the containment sump, from a float gauge. Break liquid and condensed spray drain here, so a rising sump with falling pressurizer level is the inventory-balance confirmation of a containment-side leak.",
          "unit": "%",
          "range": [
            0,
            100
          ],
          "lag_s": 5,
          "derived": false,
          "boolean": false,
          "alarms": []
        },
        {
          "id": "core_exit_temp",
          "name": "Core-Exit Temperature",
          "measures": "Core-exit thermocouple reading — the post-TMI inadequate-core-cooling channel. Equals the bulk hot-leg reading on a covered core; climbs above it when the core uncovers and the exit reads superheated steam instead of water.",
          "unit": "°C",
          "range": [
            93,
            982
          ],
          "lag_s": 4,
          "derived": false,
          "boolean": false,
          "alarms": []
        },
        {
          "id": "ctmt_h2",
          "name": "Containment Hydrogen Concentration",
          "measures": "Hydrogen concentration in the containment atmosphere, volume percent, from a slow sampling analyzer. Nonzero only when an overheated core has been oxidizing AND the primary is discharging into the building. The lower flammability limit is 4.1 volume percent.",
          "unit": "% vol",
          "range": [
            0,
            10
          ],
          "lag_s": 30,
          "derived": false,
          "boolean": false,
          "alarms": [
            "ctmt_h2_hi"
          ]
        },
        {
          "id": "seal_injection_flow",
          "name": "RCP Seal Injection Flow",
          "measures": "Seal-injection water actually delivered to the Reactor Coolant Pump seals, as read by its flow instrument. Zero when the charging pump is stopped, power is lost or CVCS is isolated, so it reads what the seals receive, not what the charging demand asks for.",
          "unit": "×rated",
          "range": [
            0,
            0.000044
          ],
          "lag_s": 2,
          "derived": false,
          "boolean": false,
          "alarms": []
        },
        {
          "id": "prt_pressure",
          "name": "Relief Tank Pressure",
          "measures": "Pressurizer relief tank pressure, measured above containment. About 3 psig normally; it climbs while the PORV or a code safety valve discharges into the tank and holds after, until the automatic spray starts at 200 °F (93.3 °C). The rupture disc blows at 100 psig and the tank then vents to containment, so a sudden drop with containment pressure rising means the disc has gone. A sealed tank in a pressurized building reads negative.",
          "unit": "MPa",
          "range": [
            -0.1034,
            1.0342
          ],
          "lag_s": 1,
          "derived": false,
          "boolean": false,
          "alarms": []
        },
        {
          "id": "hotwell_level",
          "name": "Hotwell Level",
          "measures": "Water in the condenser hotwell, as a percent of the gauge span. Condensed turbine and dump steam fill it and main feed draws from it; steam the safeties, the relief valve or a break vent leaves the plant. Normal is 50 %, the band 43.75-58.3 %. Below 5 % the feed pumps lose suction.",
          "unit": "%",
          "range": [
            0,
            100
          ],
          "lag_s": 1,
          "derived": false,
          "boolean": false,
          "alarms": [
            "hotwell_lvl_lo",
            "hotwell_lvl_hi"
          ]
        },
        {
          "id": "cst_level",
          "name": "CST Level",
          "measures": "Water in the condensate storage tanks, as a percent of their capacity. Aux feed draws from them, hotwell makeup comes from them and hotwell reject goes back to them. CST LVL LO comes in at 40.6 %, the technical-specification minimum kept for aux feed.",
          "unit": "%",
          "range": [
            0,
            100
          ],
          "lag_s": 1,
          "derived": false,
          "boolean": false,
          "alarms": [
            "cst_lvl_lo"
          ]
        },
        {
          "id": "prt_temp",
          "name": "Relief Tank Temp",
          "measures": "Pressurizer relief tank water temperature. 120 °F (48.9 °C) at every start; it rises with every PORV or safety lift. PRT HI TEMP comes in at 200 °F (93.3 °C), the end of one design discharge, and the automatic spray starts with it and runs until 120 °F (48.9 °C).",
          "range": [
            0,
            250
          ],
          "lag_s": 10,
          "derived": false,
          "boolean": false,
          "alarms": [
            "prt_temp_hi"
          ]
        },
        {
          "id": "subcooling_margin",
          "name": "Subcooling Margin",
          "measures": "How far the coolant is from boiling (from indicated pressure & temperature). The truth-teller at TMI.",
          "unit": "°C",
          "range": [
            -28,
            83
          ],
          "lag_s": 0,
          "derived": false,
          "boolean": false,
          "alarms": [
            "subcooling_low",
            "subcooling_lost"
          ]
        },
        {
          "id": "pzr_level_dev",
          "name": "Pressurizer Level Deviation",
          "measures": "Indicated pressurizer level MINUS the programmed level for the current Tavg. Load changes move level and program together, so this stays near zero through them — a sustained deviation is an inventory signal (leak or unmatched charging/letdown), which an absolute level alarm cannot separate from a load swing.",
          "unit": "%",
          "range": [
            -40,
            40
          ],
          "lag_s": 0,
          "derived": false,
          "boolean": false,
          "alarms": [
            "pzr_level_low",
            "pzr_level_dev_low",
            "pzr_level_dev_high"
          ]
        },
        {
          "id": "tavg_tref_dev",
          "name": "Tavg − Tref (ΔREF)",
          "measures": "Indicated Tavg minus its program. Zero is on program; positive means the coolant is hotter than the load calls for, which is what the steam dump and your rod moves act on. A failed Tavg transmitter moves it. TAVG DEV LO / HI come in at 20 °F (11.1 °C) either side, Mode 1/2 with the turbine latched.",
          "unit": "°C",
          "range": [
            -60,
            60
          ],
          "lag_s": 0,
          "derived": false,
          "boolean": false,
          "alarms": [
            "tavg_dev_low",
            "tavg_dev_high"
          ]
        },
        {
          "id": "tref",
          "name": "Tref (Tavg Program)",
          "measures": "The average coolant temperature the plant is programmed to hold at the present turbine load: 547 °F with no load, rising to 580 °F at full load. Not a sensor — it follows the load.",
          "unit": "°C",
          "range": [
            250,
            350
          ],
          "lag_s": 0,
          "derived": false,
          "boolean": false,
          "alarms": []
        },
        {
          "id": "rod_limit_margin",
          "name": "Rod Insertion Limit Margin",
          "measures": "Control-bank steps remaining above the rod insertion limit — the shutdown-authority-remaining signal the ROD LIMIT LO annunciator reads. Reads full scale when the limit does not apply.",
          "unit": "steps",
          "range": [
            0,
            912
          ],
          "lag_s": 0,
          "derived": false,
          "boolean": false,
          "alarms": [
            "rod_limit_approach"
          ]
        },
        {
          "id": "tavg_rate",
          "name": "Heatup/Cooldown Rate",
          "measures": "Rate of change of indicated Tavg, damped to the hourly scale the Tech-Spec-class 100 °F/hr limit is written in. After a trip from full power it reads past the alarm for about three minutes while the coolant really does cool fast; a sustained overcooling holds it there.",
          "unit": "°C/hr",
          "range": [
            -300,
            300
          ],
          "lag_s": 0,
          "derived": false,
          "boolean": false,
          "alarms": [
            "cooldown_rate_high",
            "heatup_rate_high"
          ]
        },
        {
          "id": "loop_delta_t",
          "name": "Loop ΔT",
          "measures": "Indicated hot-leg minus cold-leg temperature, percent of rated ΔT — the power-as-the-coolant-sees-it signal the OTΔT/OPΔT protection compares against its computed setpoints.",
          "unit": "%",
          "range": [
            -20,
            250
          ],
          "lag_s": 0,
          "derived": false,
          "boolean": false,
          "alarms": []
        },
        {
          "id": "otdt_setpoint",
          "name": "OTΔT Setpoint",
          "measures": "The overtemperature-ΔT trip line, computed live from indicated Tavg and pressure — it moves as the plant moves, which is the point: it protects the DNB limit wherever the plant currently sits.",
          "unit": "%",
          "range": [
            -400,
            1500
          ],
          "lag_s": 0,
          "derived": false,
          "boolean": false,
          "alarms": []
        },
        {
          "id": "opdt_setpoint",
          "name": "OPΔT Setpoint",
          "measures": "The overpower-ΔT trip line, computed live from indicated Tavg — the linear-power (fuel melt) companion to OTΔT.",
          "unit": "%",
          "range": [
            -400,
            1500
          ],
          "lag_s": 0,
          "derived": false,
          "boolean": false,
          "alarms": []
        },
        {
          "id": "otdt_margin",
          "name": "OTΔT Margin",
          "measures": "OTΔT setpoint minus loop ΔT, percent of rated ΔT. Trips at zero; rod stop at the 3 % offset. Because both sides are computed from indicated channels, a failed transmitter moves this exactly as it would in a real protection rack.",
          "unit": "%",
          "range": [
            -500,
            1500
          ],
          "lag_s": 0,
          "derived": false,
          "boolean": false,
          "alarms": [
            "otdt_approach"
          ]
        },
        {
          "id": "opdt_margin",
          "name": "OPΔT Margin",
          "measures": "OPΔT setpoint minus loop ΔT, percent of rated ΔT. Trips at zero; rod stop at the 3 % offset.",
          "unit": "%",
          "range": [
            -500,
            1500
          ],
          "lag_s": 0,
          "derived": false,
          "boolean": false,
          "alarms": [
            "opdt_approach"
          ]
        },
        {
          "id": "adv_valve",
          "name": "Atmospheric Dump Valve Position",
          "measures": "Position of the atmospheric dump valve (ADV) — the steam path to atmosphere that carries decay heat when the condenser is unavailable. The board's indication of where the secondary heat sink actually is.",
          "unit": "%",
          "range": [
            0,
            100
          ],
          "lag_s": 0.3,
          "derived": false,
          "boolean": false,
          "alarms": []
        },
        {
          "id": "porv_indicator",
          "name": "PORV Position Light",
          "measures": "Relief-valve indicator. Shows the COMMANDED position, which can differ from reality (TMI).",
          "unit": "",
          "range": null,
          "lag_s": null,
          "derived": false,
          "boolean": true,
          "alarms": [
            "porv_open",
            "ltop_porv_lift"
          ]
        }
      ]
    }
  };
})(globalThis.RD || (globalThis.RD = {}));
