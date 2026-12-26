# Reactor⚛️Dynamics

A nuclear power plant you can run in your browser. You operate one plant, a pressurized water
reactor (PWR) called the SLS-100, from cold shutdown to full power and back. It is free, and
there is nothing to install.

**▶ Play it: [reactordynamics.com](https://reactordynamics.com)**

> ⚠️ **This is an educational simulation — not engineering software.** It must never be
> used to operate, design, train for, or make any decision about a real nuclear
> facility, and is no substitute for licensed operator training. See
> [`legal.html`](legal.html).

---

## What you can do

- **Run the plant.** Rods, boron, pressurizer, feedwater, steam and turbine, all live. The diagram
  shows the plant, and one control panel beside it holds every control, under seven tabs.
- **Follow a walkthrough.** Startup in three parts, shutdown in three parts, and two short ones to
  begin with. They explain the plant terms as they come up.
- **Play an accident.** Three Mile Island in 1979, Davis-Besse in 1977, a small pipe break, and a
  steam pipe break inside or outside containment.
- **Break something.** Pipe breaks, stuck valves, pump trips, failed sensors, loss of feedwater.
- **Read the manual.** Eight chapters, in the simulator and on the website.

The simulator works on a phone too, with the same diagram and the same tabs. A desktop or laptop
shows more of the plant at once.

## What it teaches

The parts of a power plant affect each other. Raise the turbine load by 25 MWe and reactor power
climbs 25 points before you touch a rod: the turbine takes more steam, the coolant cools, and
cooler water strengthens the reaction. The simulator calculates that response, so you can try
things and see why the plant responds the way it does.

It models six-group delayed neutrons, Doppler and moderator feedback, boron, xenon, decay heat,
boiling anywhere in the coolant loop, natural circulation, a non-equilibrium pressurizer, steam
generator shrink and swell, and the steam side through to the condenser. The
[Physics page](https://reactordynamics.com/physics) has the full list.

The SLS-100 is invented. It behaves much as a real PWR does, but its exact temperatures and times
are its own. The manual says what was simplified.

## Running it

No build step and no server. Open `index.html`, or go straight to the control room at
`ui/shell.html?engine=pwr2`. It also runs from any static file server.

### Offline, in one file

The simulator can be packed into a single file that runs without an internet connection:

```
node tools/make_portable.js      # -> dist/Reactor_Dynamics_<version>.html  (~2.5 MB)
```

On Windows you can also just **double-click `tools\make_portable.cmd`**, which runs the
above and zips the result for email. Do *not* double-click the `.js` — Windows hands a
`.js` file to Windows Script Host rather than Node, which fails with the misleading
`Syntax error, Code: 800A03EA`.

Either route inlines every script and stylesheet into one self-contained page you can
double-click on a machine with no network, no Node, and no install. (Send the `.zip`, not
the `.html` — some mail providers strip `.html` attachments.) `test/run_portable.js` is the
gate that keeps it buildable.

## How it's built

A layered stack — **snapshots flow up, commands flow down**; each layer talks only to
the one directly below it:

```
User Interface
        │  commands ↓   snapshots ↑
Instructor Layer   (walkthroughs, accident scenarios)
Control & Failure Layer   (trips, protection, ESF logic, injected failures)
Physics Engine
```

A simulation service drives the step loop and assembles each snapshot. The control layer
owns instrument-based *actuations*; the engines own pure hydraulics and physics. It's
all plain global-namespace JavaScript loaded via `<script>` tags — the same files the
Node test runners execute for the test suite.

## Repository layout

```
├── *.html       the website
├── engines/     physics engines (pwr2/ is the plant you play; the others are older or on hold)
├── layers/      control, simulation service, instructor, test runner
├── scenarios/   walkthrough and accident scenarios
├── ui/          the control-room interface (diagram, panels, manuals)
├── test/        Node CLI test runners + harnesses
├── tools/       build tooling
├── Blueprint/   the authoritative design specification
└── Manuals/     the PWR operator manual (also rendered in-app)
```

> **Note for contributors:** `Blueprint/` is a dense internal engineering specification
> and design log, and `Diagnostic/` holds the candid tuning/audit/playtest reports it
> references. A few notes and code comments also point to an `inbox/` working directory
> (design-import scratch) that isn't published — you can safely ignore those breadcrumbs.

## License

Reactor Dynamics is dual-licensed, © 2026 Timothy Holt:

- **Code** — the physics engines, control/simulation/instructor layers, UI, tooling,
  and tests — is licensed under the **GNU Affero General Public License v3.0**
  ([`LICENSE`](LICENSE)). AGPL is copyleft with a network clause: anyone who
  distributes the code **or hosts a modified version as a network service** must make
  their complete corresponding source available under the same license.
- **Operator manuals & training prose** — the material under `Manuals/` and the
  walkthrough, scenario and instructor text — is licensed under **Creative Commons
  Attribution 4.0** ([`LICENSE-CONTENT`](LICENSE-CONTENT)): reuse freely, including
  commercially, with attribution.

The full public terms — safety disclaimer, no-warranty, and limitation of liability —
are on the [legal page](legal.html).

**Source:** https://github.com/TH462/Reactor-Dynamics — this is also the AGPL §13
network-source offer referenced in [legal.html](legal.html) §5.

## Contact

Questions, bug reports, or notes on the physics? Email **reactordynamics@gmail.com**,
or press **Feedback** in the simulator to send a report with your session attached.
