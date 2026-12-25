/*
 * flags.js — feature flags: what the public website OFFERS vs what is still
 * being vetted on `develop` (GitHub #241).
 *
 * The problem this solves: content ships in one bundle with the sim, so a
 * half-checked scenario or campaign mission is live the moment `develop` merges
 * to `main`. This lets a feature be finished-in-the-build but not-yet-offered:
 * it stays fully playable on the development channel while the public site shows
 * a "coming soon" panel in its place, until the owner has personally played it
 * through and flips one line here.
 *
 * ---- how a flag resolves ------------------------------------------------
 *   1. an explicit override (the in-app Features panel / ?flags=) wins outright
 *   2. stage 'public'  → on, everywhere
 *   3. stage 'off'     → off, everywhere
 *   4. otherwise ('preview', or an id nobody registered) → on unless the
 *      channel is 'public'
 *
 * Unregistered ids therefore fail CLOSED on the public site: new content is
 * invisible to visitors until someone writes it down here. test/run_flags.js
 * turns that into a gate failure rather than a surprise — it fails when a
 * scenario, procedure or campaign mission exists with no entry below, and when
 * an entry exists for content that has been renamed or deleted.
 *
 * The CHANNEL comes from site/channel.js, stamped at deploy time from Vercel's
 * environment (production = `main` = 'public', preview = `develop`). Nothing
 * here is hand-edited per branch — a `develop → main` merge carries the same
 * file and gets a different answer, which is the whole point.
 *
 * ---- gating is not secrecy ---------------------------------------------
 * Gated content is still IN the bundle and still reachable by anyone who
 * overrides a flag by hand (that is how the owner checks a preview feature on
 * the live site). This hides unfinished work from the ordinary visitor; it is
 * not an access control, and must never be used as one.
 *
 * Loaded as a plain global-namespace script (CLAUDE.md, "Code conventions"):
 * browser via <script> in index.html + ui/shell.html, Node via require() in
 * test/run_flags.js. It touches window/localStorage only behind guards so the
 * Node load is clean.
 */
;(function (RD) {
  'use strict';
  var G = globalThis;

  var CHANNELS = ['public', 'preview', 'dev'];
  var STAGES = ['public', 'preview', 'off'];

  // ================================================================= registry
  // AREAS — whole features. The UI asks about these to decide whether a tab
  // shows its content or a "coming soon" panel, so each one that can be gated
  // carries the sentence a visitor reads in its place.
  var AREAS = {
    free_play: {
      label: 'Free Play',
      stage: 'public',
      desc: 'The plant with no script: every start condition, every control live.',
    },
    manual: {
      label: "Operator's manual",
      stage: 'public',
      desc: 'Eight chapters: the board, how the plant works, running it, alarms and failures, and reference tables.',
    },
    campaign: {
      label: 'Training campaign',
      stage: 'preview',
      desc: 'The guided act-by-act progression (Plant & Mission → Campaign).',
      soon: 'The training campaign is in final review — every mission is being played end to end before it ships. Free Play and the operator\'s manual are open in the meantime.',
    },
    scenarios: {
      label: 'Scenarios',
      stage: 'preview',
      desc: 'Instructor-led situations, one lesson each (Plant & Mission → Scenarios).',
      soon: 'Instructor-led scenarios are in final review — each one is being played through before it ships. Free Play and the operator\'s manual are open in the meantime.',
    },
    /* PUBLIC since 2026-09-12 *(OWNER RULING, 2026-09-12: "A", on #722)*. The walkthroughs are
     * the headline of Alpha 1.7.4 and its changelog.html entry already describes them, so the
     * pair either ships or the entry comes out — CLAUDE.md's "a flag-gated feature is not
     * released and gets no changelog.html entry" cuts both ways and the owner chose to ship.
     *
     * The `soon` sentences STAY. They are not dead: ?flags=-walkthroughs and the Features
     * panel's own switch still resolve these to off, and verify_flags_ui drives exactly that
     * route ("only walkthroughs off (everything else on): the tab still says COMING SOON").
     * Deleting them would leave those paths on the generic fallback, which explains nothing. */
    walkthroughs: {
      label: 'Procedure walkthroughs',
      stage: 'public',
      desc: 'Follow-in-Instructor: a real procedure, step-gated off the instruments.',
      soon: 'Guided procedure walkthroughs are in final review. The procedures themselves are readable now in the operator\'s manual.',
    },
    /* The idle Instructor tab's guided opener for a starting condition (#811, prototype
     * 2026-09-28). PUBLIC since Alpha 1.8.0 (OWNER, 2026-09-29: "Do a full release and unlock the
     * walkthroughs (except the TMI2 one) and the hot full power preview."). PREVIEW again 2026-12-23 (coordinator default, reversible): Lesson 1 is new and no beginner has
     * tried it. Going public also means putting Lessons back into the texts a public reader sees: the manual (ch1 §1.4, ch3 §3.6, ch7 §7.2),
     *  the Main Menu tooltip and quick tour, about.html, README.md, changelog.html. */
    openers: {
      label: 'Lessons',
      stage: 'preview',
      desc: 'Main Menu, Lessons: short lessons answered by clicking the plant (scenarios/lesson_*.js; new design 2026-12-23).',
      soon: 'The first lesson is being tried out. The walkthroughs and Free Play are open now.',
    },
    checklists: {
      label: 'Live walkthroughs',
      stage: 'public',
      desc: 'The passive 📋 walkthrough: a procedure ticked off against the plant as it sits.',
      soon: 'Live walkthroughs are in final review. The procedures themselves are readable now in the operator\'s manual.',
    },
    /* The HOME-PAGE link to lab/ (the Atomic Sandbox, separately built; owner 2026-11-06: on the home page,
     * not in the simulator's Main Menu). Only the link is gated: /lab/ itself is served on every channel.
     * PUBLIC since 2026-12-09 (owner: "Leave the lab open with the link at the bottom of the main page but
     * add a short disclaimer that this is a very early work in progress"; flag flip chosen in session). */
    lab: {
      label: 'Atomic Sandbox',
      stage: 'public',
      desc: 'The home-page link (index.html) to the experimental neutron lab at /lab/.',
      soon: 'The Atomic Sandbox, an experimental neutron lab, is in review and is not yet linked from the home page.',
    },
    /* The HOME-PAGE card for the Simplified PWR (#950 Phase 1b, 2026-12-16): PREVIEW until the owner has
     * played it (coordinator's pick). Only the card is gated; ?engine=pwr_simple boots on every channel. */
    simple_pwr: {
      label: 'Simplified PWR',
      stage: 'preview',
      desc: 'The home-page card (index.html) for the all-manual Simplified PWR (ui/shell.html?engine=pwr_simple).',
      soon: 'The Simplified PWR, an all-manual plant for watching the dynamics, is in review.',
    },
    /* The Instructor's rules in the walkthroughs (layers/instructor_rules.js, 2026-12-23): it says what went wrong, pauses the step and
     * gives the one next thing to do. Replaces the walkthrough watchdog's messages while on. PREVIEW until the owner has played it. */
    instructor_rules: {
      label: 'Instructor in walkthroughs',
      stage: 'preview',
      desc: 'In a walkthrough the Instructor says what went wrong and what to do next, and can pause the step until it is fixed.',
      soon: 'The Instructor for walkthroughs is being tried out and is not yet part of the public simulator.',
    },
    /* Control room sound, a prototype (2026-12-23): ui/sound.js. On by default where the flag is on, with
     * an Off switch in Settings (owner, 2026-12-23: "an option in the settings to turn off sound"). PREVIEW until a release. */
    sound: {
      label: 'Sound',
      stage: 'preview',
      desc: 'The Sound switch and volume in Settings: alarm tones, the trip, the turbine, the pumps and steam valves.',
      soon: 'Control room sound is being tried out and is not yet part of the public simulator.',
    },
    /* THE ARCADE PLANT (P4 of Blueprint/pwr_arcade_engine_spec.md, 2026-12-17): its own engine, service plant_id
     * 'pwr_arcade'. A flag of its own, not simple_pwr: that card opens the PWR2 Simplified profile, which the
     * spec keeps (§9 item 6), so the two ship or stay dark independently. PREVIEW: dark on the public channel;
     * test_pwr_arcade.html (NOT_PUBLISHED) builds the plant only when this is on. */
    pwr_arcade: {
      label: 'Arcade PWR',
      stage: 'preview',
      desc: 'The Simplified PWR on its own faster arcade engine: the home-page card (index.html) and its board, ui/arcade.html (and the P4 smoke page, test_pwr_arcade.html).',
      soon: 'The Arcade PWR, a faster, simpler plant for tinkering, is being built.',
    },
  };

  // ITEMS — one entry per piece of playable content, `kind:id`. `kind` matters:
  // pwr_tmi is BOTH a scenario and a narrative procedure.
  //
  // Everything below is 'preview' as of 2026-07-28 by owner decision (#241):
  // "Most of the training campaign and scenarios and even the checklist I
  // haven't checked so I consider them placeholders until I have gone through
  // them". Flip an entry to 'public' as it is played through and accepted —
  // that is the vetting record. Titles are NOT duplicated here; the Features
  // panel reads them off the artifacts (single source of truth).
  var ITEMS = {
    // ---- PWR procedures (walkthrough + checklist) ----
    /* THE SIX OPERATING-CYCLE LEGS ARE PUBLIC *(OWNER RULING, 2026-09-12: "A", on #722)*.
     *
     * ENUMERATED FROM THE BUILT POOL, not from a list: RD.MANUAL_PROCEDURES.pwr2 holds the
     * non-narrative entries, and `run_checklist_pwr2` names the split — the six below are the
     * operating cycle, chained Mode 5 → full power → Mode 5 through `next`. Measured on the pool before flipping: every step of all six
     * carries an acceptance (17/17, 18/18, 10/10, 5/5, 3/3, 15/15), each leg carries purpose,
     * outcome, prerequisites and cautions, and `run_checklist_pwr2` drives all six end to end.
     *
     * THESE IDS ARE SHARED WITH THE RETIRED `pwr` POOL, which authors the same six names plus
     * eleven more. That is inert on the public channel and deliberately so: #523 strips the
     * retired engine from a published build and ui/app.js's boot falls back to `pwr2` when a
     * constructor is absent, so nothing public can reach the retired pool's copy. On preview
     * and dev every id is on anyway. The eleven ids that exist ONLY in the retired pool stay
     * preview below — flipping one would offer a walkthrough for a plant the site no longer
     * runs. */
    /* ONLY THE MODE 5 -> MODE 3 HEATUP IS OFFERED PUBLICLY *(OWNER DIRECTIVE, 2026-09-15:
     * "Release and unlock only the mode 5 to 3 walkthrough. I still need to test the mode 3
     * to 1 and other walkthroughs.")*. The other five go back to preview: still fully playable
     * on the tester channel, where he is testing them, and invisible to a public visitor.
     * They were 'public' and shipped that way in Alpha 1.7.3 — this is a DELIBERATE withdrawal,
     * not a new feature being held back, so it earns a changelog.html line even though a
     * flag-gated feature normally does not.
     * WHAT THIS ALSO WITHDRAWS, and is the reason it is not merely cautious: the counts-steady
     * acceptance and the ordered 1/M substeps shipped 2026-09-15 live in pwr_startup, and #761
     * is open on them — the replay harness and a live player disagree on the settle durations
     * by up to 4x, so the predicate's window was tuned against a fixture that may not be what a
     * player experiences. Gating pwr_startup takes that uncertainty out of the public build. */
    /* The five other cycle legs PUBLIC since Alpha 1.8.0 (OWNER, 2026-09-29: "Do a full release and
     * unlock the walkthroughs (except the TMI2 one) and the hot full power preview."). The TMI-2
     * walkthrough was removed 2026-12-22; Three Mile Island is the `three_mile_island` start. */
    'procedure:pwr_heatup': 'public',
    'procedure:pwr_startup': 'public',
    'procedure:pwr_raise_power': 'public',
    'procedure:pwr_hold_power': 'preview',         // #932 *(OWNER RULING, 2026-12-10: "Don't set the hold full power walkthrough public yet.")*
    'procedure:pwr_pressure_control': 'public',    // the two warm-ups open with the short steps (owner, 2026-12-24: "Offer the two short ones first"), after three newcomer rounds
    'procedure:pwr_sg_level': 'public',            // the same
    'procedure:pwr_lower_power': 'public',
    'procedure:pwr_shutdown': 'public',
    'procedure:pwr_cooldown': 'public',
    // ---- RBMK (plant on hold; its control room is not built) ----
    'scenario:rbmk_tour': 'preview',
    'scenario:rbmk_void': 'preview',
    'scenario:rbmk_ar': 'preview',
    'scenario:rbmk_chernobyl': 'preview',
    'scenario:rbmk_az5_fixed': 'preview',
    'procedure:rbmk_startup': 'preview',
    'procedure:rbmk_raise_power': 'preview',
    'procedure:rbmk_shutdown': 'preview',
    'procedure:rbmk_mcp_trip': 'preview',
    'procedure:rbmk_chernobyl': 'preview',
    // ---- BWR (plant on hold; its control room is not built) ----
    'scenario:bwr_tour': 'preview',
    'scenario:bwr_recirc': 'preview',
    'scenario:bwr_isolation': 'preview',
    'scenario:bwr_fukushima': 'preview',
    'scenario:bwr_qualify': 'preview',
    'procedure:bwr_startup': 'preview',
    'procedure:bwr_raise_power': 'preview',
    'procedure:bwr_shutdown': 'preview',
    'procedure:bwr_sbo_rcic': 'preview',
    'procedure:bwr_fukushima': 'preview',
  };

  // Merged, normalised registry: id -> { id, kind, stage, label?, desc?, soon? }
  var REG = {};
  Object.keys(AREAS).forEach(function (id) {
    var a = AREAS[id];
    REG[id] = { id: id, kind: 'area', stage: a.stage, label: a.label, desc: a.desc, soon: a.soon || null };
  });
  Object.keys(ITEMS).forEach(function (id) {
    REG[id] = { id: id, kind: id.split(':')[0], stage: ITEMS[id], soon: null };
  });

  // ================================================================== channel
  function search() { try { return (G.location && G.location.search) || ''; } catch (e) { return ''; } }
  function ls() { try { return G.localStorage || null; } catch (e) { return null; } }
  function readJson(key) {
    var s = ls(); if (!s) return null;
    try { return JSON.parse(s.getItem(key)); } catch (e) { return null; }
  }
  function writeJson(key, val) {
    var s = ls(); if (!s) return;
    try { if (val == null) s.removeItem(key); else s.setItem(key, JSON.stringify(val)); } catch (e) { /* no persistence */ }
  }
  function valid(ch) { return CHANNELS.indexOf(ch) !== -1 ? ch : null; }

  var K_OV = 'rd_flags';        // { id: true|false } — persistent, set from the panel
  var K_VIEW = 'rd_flags_view'; // "public" | "preview" | "dev" — persistent "view as"

  // The channel this build was stamped with — what a visitor actually gets.
  function baseChannel() { return valid(G.RD_CHANNEL) || 'dev'; }

  // ?channel=public is the one-page-load form (screenshots, harnesses); the
  // panel's "view as" is the persistent one. Both exist to answer the question
  // that matters before a release: what does the public actually see?
  var urlChannel = (function () { var m = /[?&]channel=([a-z]+)/.exec(search()); return m ? valid(m[1]) : null; })();
  function channel() { return urlChannel || valid(readJson(K_VIEW)) || baseChannel(); }
  function viewAs(ch) { writeJson(K_VIEW, valid(ch)); }

  // ================================================================ overrides
  // ?flags=+campaign,-scenario:pwr_tour — this page load only, never persisted,
  // so a deep link used for a screenshot cannot quietly reconfigure the browser.
  var urlOv = (function () {
    var m = /[?&]flags=([^&]*)/.exec(search());
    var out = {};
    if (!m) return out;
    decodeURIComponent(m[1]).split(',').forEach(function (tok) {
      tok = tok.trim(); if (!tok) return;
      if (tok === 'all') { out['*'] = true; return; }
      if (tok === 'none') { out['*'] = false; return; }
      var on = tok.charAt(0) !== '-';
      out[tok.replace(/^[+-]/, '')] = on;
    });
    return out;
  })();

  function saved() { var o = readJson(K_OV); return (o && typeof o === 'object') ? o : {}; }
  function override(id) {
    if (Object.prototype.hasOwnProperty.call(urlOv, id)) return !!urlOv[id];
    if (Object.prototype.hasOwnProperty.call(urlOv, '*')) return !!urlOv['*'];
    var s = saved();
    return Object.prototype.hasOwnProperty.call(s, id) ? !!s[id] : null;
  }
  function setOverride(id, val) {
    var s = saved();
    if (val == null) delete s[id]; else s[id] = !!val;
    writeJson(K_OV, Object.keys(s).length ? s : null);
  }
  function clearOverrides() { writeJson(K_OV, null); writeJson(K_VIEW, null); }

  // ================================================================= resolve
  /* THE FLOOR. free_play and manual are the sim and its manual; a build that hid them
   * would ship a site with nothing on it. run_flags.js already refuses to let the
   * literals below drop under 'public', and since the stamped layer can now set a
   * stage from outside this file, the same rule has to bind there — otherwise remote
   * control could do exactly what the gate forbids in source, and the gate would be
   * decorative. The dashboard refuses it too; this is the end that cannot be bypassed.
   */
  var FLOOR = { free_play: true, manual: true };

  /* Stages stamped into site/channel.js at BUILD time from the ops dashboard, which
   * override the literals above. Read lazily, so load order with channel.js does not
   * matter, and validated on the way through: this arrives as generated source and a
   * malformed value must fall back rather than resolve to something arbitrary.
   *
   * Note what this is NOT: a runtime fetch. The value is a literal in a script tag by
   * the time any browser sees it — test/run_portable.js requires that, and it is what
   * lets the offline single-file build carry the same answer as the website.
   */
  function stamped(id) {
    var m = G.RD_FLAG_STAGES;
    if (!m || typeof m !== 'object') return null;
    var v = m[id];
    if (STAGES.indexOf(v) === -1) return null;
    if (FLOOR[id] && v !== 'public') return null;   // cannot be lowered from outside
    return v;
  }

  function stage(id) {
    var s = stamped(id);
    if (s) return s;
    return REG[id] ? REG[id].stage : null;
  }

  function on(id) {
    var ov = override(id);
    if (ov != null) return ov;
    var st = stage(id);
    if (st === 'public') return true;
    if (st === 'off') return false;
    return channel() !== 'public';   // 'preview' and unregistered ids
  }

  // Convenience for the UI: content is offered only when BOTH its own entry and
  // the area that lists it are on. Kept explicit at the call sites for areas
  // that overlap (a campaign mission is gated by `campaign`, not `scenarios`).
  function onItem(kind, id) { return on(kind + ':' + id); }

  // ============================================================ DOM helper
  // Static pages (index.html) mark copy that promises a gated feature:
  //   <p data-flag="campaign" data-flag-off="…alternate sentence…">
  //   <div data-flag="campaign"></div>            ← hidden outright when off
  // Called once on load; there is nothing dynamic about a landing page.
  function applyDom(root) {
    var d = root || (G.document || null);
    if (!d || !d.querySelectorAll) return;
    var els = d.querySelectorAll('[data-flag]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      if (on(el.getAttribute('data-flag'))) continue;
      var alt = el.getAttribute('data-flag-off');
      if (alt != null) el.textContent = alt; else el.hidden = true;
    }
  }

  RD.FLAG_REGISTRY = REG;
  RD.Flags = {
    CHANNELS: CHANNELS,
    STAGES: STAGES,
    channel: channel,
    baseChannel: baseChannel,
    viewAs: viewAs,
    registry: function () { return REG; },
    entry: function (id) { return REG[id] || null; },
    ids: function () { return Object.keys(REG); },
    stage: stage,
    on: on,
    onItem: onItem,
    soon: function (id) { return (REG[id] && REG[id].soon) || 'This part of the simulator is still in review — it will open here when it is ready.'; },
    override: override,
    setOverride: setOverride,
    overrides: saved,
    // What ?flags= put in front of everything else this page load. The panel
    // says so: a URL override outranks its switches, and a switch that appears
    // not to work is worse than one that explains itself.
    urlOverrides: function () { return urlOv; },
    clearOverrides: clearOverrides,
    applyDom: applyDom,
  };

})(globalThis.RD || (globalThis.RD = {}));
