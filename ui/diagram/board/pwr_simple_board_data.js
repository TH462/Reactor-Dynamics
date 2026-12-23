/* pwr_simple_board_data.js — the Simplified PWR board document, layout A (#950 Phase 1b).
 *
 * OWNER, 2026-12-16 (Blueprint/RULINGS.md, #950): "A new simpler board based off of today's board at
 * least we could reuse some of the components"; "Layout A. I'm thinking we should keep the control
 * rods as a button"; "instead of filling out a field with a number, those will get sliders".
 *
 * HAND-AUTHORED, not generated: the full board's document comes from the diagram builder
 * (tools/gen_board_data.js); this one is small enough to read. It names WHERE things go. The
 * renderer (pwr_simple_board.js) mounts the real RD.BoardComps for every `comp` row and takes each
 * one's props from RD.PwrBoardDriver.compProps — the SAME prop builder the full board uses, so a
 * vessel, a tile or a pump reads exactly as it does there. `ref` is the full board's item id (its
 * geometry and authored fields come from window.RD_PWR_BOARD_DOC).
 *
 * World units. The tiles row and the trip button sit above the mimic stage; the stage is the
 * approved mockup's 1660 x 560 drawing (inbox/mockup, simple_board_A_final.png) scaled into its band;
 * the reactivity strip sits under it, directly above the shell's trend chart.
 */
(function () {
  'use strict';
  window.RD_PWR_SIMPLE_BOARD_DOC = {
    world: { w: 1120, h: 640 },
    tilesBand: { x: 0, y: 0, w: 836, h: 96 },
    trip: { x: 844, y: 0, w: 276, h: 96 },
    stageBand: { x: 0, y: 102, w: 1120, h: 380 },
    rxBand: { x: 0, y: 488, w: 1120, h: 152 },
    stage: { w: 1660, h: 560 },

    // The six vital tiles, in reading order (full-board Indicator Panel ids).
    tiles: ['imrzl4b7g9m', 'ims2immk7ks', 'ims2immsvn6', 'ims2immxl2s', 'ims2immon9z', 'ims2imn1nny'],

    // Equipment on the stage: [ref, left, top, scale, item overrides]. Left to right: core,
    // pressurizer, SG, RCP, turbine valve, turbine-generator, condenser, feed pump.
    comps: [
      ['reactorVessel',    316,  70, 1.10, null],
      ['pressurizer',      640,  40, 1.00, null],
      ['steamGenerator',   960,  50, 1.15, null],
      // its outlet leaves along the casing's top edge on the cold leg's line (y 506); the suction runs to the shaft, 15 lower
      ['imrobpq4a70',      746, 495, 1.00, { suctionAngle: 0, dischargeAngle: 180, mirror: true, showControls: false, width: 80, height: 52 }],
      ['imrr45syy4v',     1160,  16, 1.00, { showControls: false }],
      ['turbineGenerator', 1258,  14, 1.08, null],   // 1.30 ran under the TURBINE card (owner, 2026-12-22: "Shrink to fit")
      // The condenser carries the hotwell level scale (#950), the full board's own component and props.
      // This plant's relief water is put back at once, so its level hardly moves (50 to 49 % with the MSIV shut).
      ['condenser',        1187, 200, 1.10, null],
      ['imrobph7xrq',      1226, 445, 1.00, { showControls: false, width: 60, height: 60 }]   // shaft (1256,475), outlet at y 457
    ],

    // Pipes between component ports: [from ref, port, to ref, port, size px, phase, route kind, flow key].
    // Route kinds are interpreted by the renderer (an elbow at a fixed x, or straight); the flow
    // key names which plant flow animates the dashes (primary, steam, feed, surge).
    pipes: [
      ['reactorVessel', 'hot-out', 'steamGenerator', 'hot-in', 12, 'water', { via: 'x', x: 580 }, 'primary', 'thot'],
      ['pressurizer', 'surge', 'steamGenerator', 'hot-in', 8, 'water', { via: 'drop' }, 'surge', 'thot'],
      ['steamGenerator', 'cold-out', 'imrobpq4a70', 'suction', 12, 'water', { via: 'down' }, 'primary', 'tcold'],
      ['imrobpq4a70', 'discharge', 'reactorVessel', 'cold-in', 12, 'water', { via: 'x', x: 535 }, 'primary', 'tcold'],
      ['steamGenerator', 'steam-out', 'imrr45syy4v', 'a', 8, 'steam', { via: 'up' }, 'steam', 'steam'],
      ['imrr45syy4v', 'b', 'turbineGenerator', 'steam-in', 8, 'steam', { via: 'line' }, 'steam', 'steam'],
      ['turbineGenerator', 'exhaust-out', 'condenser', 'steam-in', 8, 'steam', { via: 'line' }, 'steam', 'exhaust'],
      ['condenser', 'condensate-out', 'imrobph7xrq', 'suction', 8, 'water', { via: 'loop', dy: 44 }, 'feed', 'condensate'],
      ['imrobph7xrq', 'discharge', 'steamGenerator', 'fw-in', 8, 'water', { via: 'x', x: 1160 }, 'feed', 'feedwater']
    ],

    // Control panels on the stage, each beside the equipment it moves. Every setpoint is a SLIDER
    // (owner 2026-12-16): thumb = what you set, white triangle = where the plant actually is, the
    // tick = mid-range. Rods are hold-to-move buttons with a read-only position bar (owner, same day).
    panels: [
      { id: 'rods', title: 'CONTROL RODS', x: 12, y: 16, w: 290, h: 170, rows: [
        { kind: 'rodbar', y: 36 },
        { kind: 'rodbtns', y: 112 }
      ] },
      { id: 'boron', title: 'BORON', x: 12, y: 200, w: 290, h: 190, rows: [
        { kind: 'slider', y: 36, ctl: 'boron' },
        { kind: 'readout', y: 132, label: 'COOLANT', read: 'boron' },
        { kind: 'word', y: 160, read: 'boronState' }
      ] },
      { id: 'pzr', title: 'PRESSURIZER', x: 760, y: 30, w: 200, h: 236, rows: [
        { kind: 'slider', y: 36, ctl: 'heaters' },
        { kind: 'slider', y: 136, ctl: 'spray' }
      ] },
      { id: 'turbine', title: 'TURBINE', x: 1440, y: 8, w: 210, h: 190, rows: [
        { kind: 'slider', y: 36, ctl: 'load' },
        { kind: 'sep', y: 126 },
        { kind: 'readout', y: 140, label: 'OUTPUT', read: 'mwe' },
        { kind: 'readout', y: 166, label: 'STEAM', read: 'steamGpm' }
      ] },
      // FEEDWATER: the AUTO/MAN row is ONE row — delete it (and `feedAuto` below) to drop AUTO
      // and the panel stays whole (owner 2026-12-16: "if it's not too much of a pain leave out the
      // automatic mode").
      { id: 'feed', title: 'FEEDWATER', x: 1360, y: 290, w: 290, h: 262, rows: [
        { kind: 'feedmode', y: 30 },
        { kind: 'slider', y: 76, ctl: 'feed' },
        { kind: 'sep', y: 164 },
        { kind: 'readout', y: 176, label: 'FEED FLOW', read: 'feedGpm' },
        { kind: 'readout', y: 202, label: 'STEAM FLOW', read: 'steamGpm', warnMismatch: true },
        { kind: 'readout', y: 228, label: 'SG PRESSURE', read: 'sgPsi' }
      ] }
    ],
    // ONE "RELIEF OPEN" lamp (stage units), under the pressurizer panel: lit while any relief path is
    // open — PORV, pressurizer safeties, SG safeties, steam ADV (#950 vent plus instant makeup,
    // coordinator proposal 2026-12-16 on the owner's words; read from instruments, HR1).
    reliefLamp: { x: 760, y: 280, w: 200, h: 44 },
    // PRIMARY AUTO-FILL switch (#950, coordinator proposal 2026-12-16 on the owner's words: "Don't we
    // want an auto fill for the primary loop that has an on off toggle?"): ON / OFF, stage units.
    autoFill: { x: 12, y: 404, w: 290, h: 64 },
    // COOLANT PUMPS ON / OFF beside the pump (owner 2026-12-16: "The coolant pumps should have the on/off
    // controls"); reads the breaker, sends set_rcp.
    pumpCtl: { x: 880, y: 430, w: 190, h: 64 },
    // Loop temperature tags on the legs.
    tags: [
      { x: 770, y: 350, label: 'THOT', read: 'thot' },
      { x: 550, y: 520, label: 'TCOLD', read: 'tcold' }
    ],

    // Feedwater AUTO/MANUAL offered (owner may drop AUTO after trying both).
    feedAuto: true,
    // Pressurizer heaters and spray: MANUAL ONLY (coordinator's pick 2026-12-16; owner not yet
    // ruled). Set true to offer AUTO/MAN on the panel and leave them in AUTO at start.
    pressurizerAuto: false,

    // Reactivity terms shown as bars (pcm, change since the player's mark). `excess` is a constant
    // of the core load and is folded out — it never moves, so a bar for it would only ever read 0.
    rxTerms: [
      // left column: what the operator moves (and xenon, the slow one); right: what the plant answers
      { key: 'rods',      label: 'Control rods',        cause: 'rods' },
      { key: 'boron',     label: 'Boron',               cause: 'boron' },
      { key: 'xenon',     label: 'Xenon',               cause: 'xenon' },
      { key: 'moderator', label: 'Moderator temp',      cause: 'tavg' },
      { key: 'doppler',   label: 'Fuel temp (Doppler)', cause: 'fuel' },
      { key: 'void',      label: 'Boiling (voids)',     cause: 'void' }
    ]
  };
})();
