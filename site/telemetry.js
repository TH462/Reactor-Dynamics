/* telemetry.js — the client half of "what do people actually do in the sim".
 *
 * Two SEPARATE paths, and keeping them separate is the whole design:
 *
 *   1. AGGREGATE EVENTS  — small, named, declared below, sent automatically unless
 *      the visitor opts out. Counts and durations. No free text, ever.
 *   2. SESSION BUNDLE    — the full diagnostic recording (ui/app.js buildDiagBundle),
 *      sent ONLY when a human presses a button in the feedback form. It carries a
 *      note they typed, so it is the one path that may contain their words.
 *
 * They are separate because they answer to different rules. Path 1 is passive, so it
 * must be boring: it never says WHO a visitor is and carries no code of theirs, which is
 * what invariants c/d/e are for. Path 2 is an act — the user is
 * deliberately sending a bug report — so it may carry much more. Merging them would
 * drag path 2's richness into path 1's silence, which is how analytics turns into
 * surveillance.
 *
 * ------------------------------------------------- why there is no consent prompt
 * There was one, at first launch, and it was REMOVED 2026-08-09 *(OWNER, 2026-08-09:
 * "Can we get rid of the convent popup and just divulge that we collect telemetry in
 * the privacy tab?")*. Two reasons, and the second is the one that settles it:
 *
 *   - It did not work. Ad-blocker cosmetic filter lists target consent dialogs by
 *     element name, and the overlay was `id="consentOverlay"` — about as obvious a
 *     target as exists. Reported symptom: it "pops up for about half a second then
 *     disappears", and the diagnostic read `hidden:false, display:none` — our code
 *     never hid it; an extension did. A prompt a filter list can silently delete is
 *     not a consent mechanism, it is a way to collect nothing from blocked users and
 *     believe you asked them.
 *   - It was incoherent. The site already serves Cloudflare Web Analytics with no
 *     prompt at all, and that beacon carries MORE identifying signal than this does.
 *
 * So path 1 is now on by default and DISCLOSED on privacy.html, which is the posture
 * every cookieless analytics product takes. What makes that defensible is not the
 * disclosure but invariants c/d/e below: no persistent id, no free text, no cookies,
 * and an IP used only as a rate-limit key and never stored. There is no switch for it in
 * the interface since 2026-08-11 (owner); setConsent stays and is honoured. The play counters
 * have theirs on privacy.html. This file writes two things to localStorage: that choice, and since 1.12.5 the
 * play counters (`rd_play`, see THE PLAY COUNTERS below). The
 * simulator's other localStorage keys are UI state, not telemetry, and none is ever sent:
 * panel layout, progress, autosave, coach marks, the feedback nudge's once-per-browser flag
 * (`rd_seen_fbnudge`, ui/app.js), and the two device-local visit stamps
 * (`rd_first_seen` / `rd_last_seen`, of which only a derived yes/no and a day count are sent).
 *
 * NOTE the limit honestly: EU/UK ePrivacy asks for consent before ANY non-essential
 * storage on the device, sessionStorage included. The consent-free reading rests on
 * the data being anonymous and session-scoped, AND SINCE 1.12.5 IT IS NOT QUITE EITHER: the play
 * counters stay in the browser between visits, and from the second visit on they often show
 * which visits are one player's. So the argument is weaker than it was. No pop-up is the owner's
 * ruling (2026-12-31: "I don't want any type of consent pop-up"); what is owed for it is that
 * privacy.html says all this plainly and the counters have a button to stop them. It was never a
 * settled position — if that call is ever revisited, restore a prompt that a filter list
 * cannot delete (inline in the page body, neutrally named), not the overlay.
 *
 * -------------------------------------------------------------------- invariants
 * These are gated by test/run_telemetry.js. Do not relax one without moving it:
 *
 *   a. Nothing is sent once the visitor has opted OUT, and opting out DROPS what was
 *      queued rather than flushing it — a queue that survives an opt-out is a record
 *      of someone who just asked you not to keep one. This covers the command-run
 *      COALESCING BUFFER too (see `openRun` below): it is never a second copy outside
 *      `queue`, so the same drop already clears it, and setConsent/flush both null the
 *      reference so nothing is left for a later repeat to mutate into nothing.
 *   b. Nothing is sent when there is no endpoint. A local checkout and the offline
 *      single-file build both have none, by construction (see the note below).
 *   c. Event names come from the EVENTS allowlist. An undeclared name is dropped.
 *      Same idiom as site/flags.js: the registry is the spec, and a gate reads it.
 *   d. Property VALUES may only be number | boolean | short enum string. No free
 *      text on path 1 — enforced here, not by convention.
 *   e. The session id lives in sessionStorage and is regenerated per session, so
 *      there is no identifier that follows anyone between visits. The play counters are
 *      numbers about use, never a code. They can still show which visits belong together,
 *      from the second visit on, and privacy.html says so.
 *
 * ------------------------------------------------------------------- the endpoint
 * `window.RD_TELEMETRY_ENDPOINT` is GENERATED at deploy, exactly like RD_CHANNEL —
 * the repo copy is empty, so a clone sends nothing without anyone remembering to
 * switch it off.
 *
 * THE OFFLINE BUILD IS THE TRAP HERE. tools/make_portable.js runs AFTER the deploy
 * stamp, so without an explicit step it would inline the production endpoint into a
 * file whose entire promise is that it never touches the network. It must blank the
 * endpoint the same way it DROPs the analytics beacons — deliberately, not by luck.
 *
 * Plain global-namespace script (CLAUDE.md, "Code conventions"): browser via
 * <script>, Node via require() into the shared global for the gate.
 */
;(function (G) {
  'use strict';
  var RD = G.RD = G.RD || {};

  /* THE SITE PAGES, as a CLOSED set (#764). A raw `location.pathname` is unbounded free
   * text and invariant (d) rejects it — correctly: a path can carry a query, a fragment,
   * a typo'd URL someone was sent, and none of that is a usage fact. So the path is mapped
   * to one of these here, and anything unrecognised becomes 'other' rather than travelling.
   *
   * 'shell' is in the list because `pageId()` must be able to NAME the shell in order to
   * skip it (see the auto-init at the foot of this file); no page_view is ever sent for it.
   * The shell's arrival is `session_start`, which it already sends and which carries more. */
  var PAGES = ['home', 'about', 'physics', 'roadmap', 'changelog', 'download',
               'privacy', 'legal', 'notfound', 'shell', 'other', 'changelog-archive', 'known-issues',
               // the four pages for people who come from a search (named by their file)
               'how-to-start-up-a-nuclear-reactor', 'pwr-simulator-for-students', 'three-mile-island-simulator', 'xenon-and-decay-heat', 'sls-100', 'ns-savannah', 'nss-booklet'];

  // ============================================================ the event registry
  // Every automatic event, declared. `props` lists the keys it may carry and the
  // shape each is allowed to take: 'num', 'bool', or an array of permitted strings.
  // Anything not listed is dropped. Adding a row here is the deliberate act of
  // deciding to collect something.
  var EVENTS = {
    // --- shape of the visit -------------------------------------------------
    session_start: { props: { plant: ['pwr', 'rbmk', 'bwr'], initial_state: 'enum', channel: ['public', 'preview', 'dev'],
                             /* #816 — had this DEVICE been here before, and how many whole days
                              * since (capped at 365). Computed in ui/app.js from two device-local
                              * timestamps that are never sent; a first visit is false / 0. Not
                              * an identifier. The play counters below are what can link two visits. */
                             returning: 'bool', days_since_last: 'num',
                             /* 1.12.5 (owner, 2026-12-31): the play counters, see `play` below. `passed` is the
                              * list of marks passed since the last report ('new.d2.t10'), or 'none'. */
                             days_played: 'num', minutes_played: 'num', walkthroughs_done: 'num',
                             first_kind: ['none', 'walkthrough', 'scenario', 'free_play', 'earlier'], passed: 'enum' } },
    // The single most useful row here: WHERE PEOPLE STOP. `last_panel` and the two
    // durations together answer "did they bounce, or did they get stuck somewhere".
    // `sim_seconds` doubles as "did they ever press play" — the sim clock only advances
    // while running, so > 0 is the answer and a separate reached_play flag was both
    // redundant and WRONG: play does not route through the command dispatcher, so the
    // first implementation reported false on a session that had plainly run. Measured
    // against the live board before it was cut.
    session_end:   { props: { seconds: 'num', sim_seconds: 'num', last_panel: 'enum',
                             active_minutes: 'num', passed: 'enum' } },

    // --- what they touch ----------------------------------------------------
    // Action NAME only. Never the value — "set_rod_position" is a usage fact,
    // "set_rod_position 143" is a recording of what someone did.
    //
    // `count` is NOT free text and is not the value either: these controls are number
    // boxes with up/down arrows, not sliders, so "it took 18 presses to reach the
    // setpoint" is a usability fact about the CONTROL, never about what the player set
    // it to. It is populated by the coalescing in event() below, never by a caller —
    // see COALESCE_MS for why a run of repeats collapses to one row with a count
    // instead of either one undifferentiated row or hundreds of identical ones.
    command:       { props: { action: 'enum', blocked: 'bool', count: 'num' } },
    panel_open:    { props: { panel: 'enum' } },

    /* --- saving, loading and Continue (owner, 2026-12-26 asked whether saves were counted) ---
     * One closed word per press, never a file name, its text or a value from the plant. `saved`: the
     * browser was handed the file (it does not say whether a save dialog was then cancelled).
     * `loaded`: a chosen file was accepted. `file_*` / `continue_*`: it could not be opened
     * (`continue_unreadable` is also a broken automatic save dropped before Continue was offered).
     * `continue_<walkthrough|free>_<age>`: Continue restored the automatic save. Automatic saves
     * themselves are not counted. NOT a `command`: nothing here operates the plant, and every
     * "how many played" and "most used control" read counts commands. */
    save_use:      { props: { what: ['saved', 'loaded', 'file_unreadable', 'file_other_plant', 'file_refused',
                                     'continue_unreadable', 'continue_other_plant', 'continue_refused',
                                     'continue_walkthrough_hour', 'continue_walkthrough_day', 'continue_walkthrough_week', 'continue_walkthrough_older',
                                     'continue_free_hour', 'continue_free_day', 'continue_free_week', 'continue_free_older'] } },

    // --- what they learn ----------------------------------------------------
    mission_start:    { props: { id: 'enum' } },
    mission_complete: { props: { id: 'enum', seconds: 'num' } },
    mission_abandon:  { props: { id: 'enum', seconds: 'num', beat: 'num' } },

    /* --- the walkthroughs (#674) --------------------------------------------
     * WHERE PEOPLE GET STUCK, AND HOW FAR THEY GET BEFORE THEY STOP. The
     * walkthroughs are the guided content and until now they reported NOTHING —
     * `start_checklist` went to the service and no event followed it, so a leg
     * nobody finishes and a leg everybody finishes looked identical from here.
     *
     * `id` is the PROCEDURE id (`pwr_heatup`, `pwr_tmi2_incident`) and not the
     * plant: the same id exists in both the retired-PWR and the PWR2 procedure
     * sets, so which engine ran it is recovered by joining on the session's own
     * `session_start.plant` row rather than by duplicating the plant here.
     */
    walkthrough_start: { props: { id: 'enum', steps: 'num' } },
    /* ONE ROW PER CHECK-OFF, which is what makes a drop-off funnel possible at
     * all: the highest `step` a session reaches IS how far they got. `seconds` is
     * WALL time on that one step — getting stuck is a wall-clock experience, not a
     * sim one, and a step can burn 20 s of a player's life and an hour of plant
     * time at 600x. `by` is the instructor's own verdict rather than an inference
     * made here: `overtaken` means the plant moved past a step the player could no
     * longer satisfy, `caught_up` means it was already true when they arrived.
     * Those two are the direct stuck-signal and neither is visible in a count. */
    walkthrough_step:  { props: { id: 'enum', step: 'num', seconds: 'num',
                                  by: ['auto', 'manual', 'observed', 'caught_up', 'overtaken'] } },
    // A step someone backs INTO is a step they got wrong. The WALKTHROUGH's own
    // Rewind button only, not the checkpoint picker — a general rewind is a
    // decision about the plant and says nothing about the guidance.
    walkthrough_rewind: { props: { id: 'enum', step: 'num' } },
    /* HOW IT ENDED, and the four ways are four different facts: `complete` is the
     * whole leg walked, `stopped` is the player closing it, `switched` is them
     * leaving for another one, `left` is the tab going away mid-leg. `step` is
     * where they were when it ended, so the completion rate and the depth people
     * abandon at both come out of this one row. */
    walkthrough_end:   { props: { id: 'enum', step: 'num', steps: 'num', seconds: 'num',
                                  reason: ['complete', 'stopped', 'switched', 'left'] } },

    /* --- the guided scenarios (owner, 2026-12-15) ----------------------------
     * "Are you also going to include a section for the scenarios some can see how far
     * people get in them?" A guided start (RD.FREE_PLAY_STARTS, scenarios/start_*.js)
     * reported only its session_start and a bare command{begin_start_script}: its list's
     * rows check themselves off from the plant (simulation_service _checkStartRows) and
     * nothing followed. SIBLINGS OF walkthrough_*, NOT REUSES: a start's rows are not a
     * sequence (a row can check in any order, a `live` row un-checks), there is no Rewind
     * button or done_by verdict, and the clock that matters is the PLANT's since the
     * accident — the list prints plant times.
     *
     * `guided_start` is the press of the start button, not the load: the load is already
     * session_start{initial_state}. `guided_row` fires the FIRST time a row is checked in
     * a run (un-checked and re-checked is not a second row). `guided_complete` fires once
     * every row of the list has been checked in the run. Ids and indices only. `step` is
     * the ROW's number down the whole list and `steps` the list's length, named for the
     * walkthrough columns they share (doubles[8]/[9] at the Worker). */
    guided_start:    { props: { id: 'enum', steps: 'num' } },
    guided_row:      { props: { id: 'enum', step: 'num', sim_seconds: 'num' } },
    guided_complete: { props: { id: 'enum', sim_seconds: 'num' } },

    /* --- failures the PLAYER injects (owner, 2026-12-15: "Add the failures injected
     * table.") — from the Inject Failure tab's toggle only, so a failure a guided start or
     * a walkthrough fires (both go to the service directly, never through that button) is
     * not counted. `id` is the failure id (layers/control/pwr_control.js PWR_FAILURES):
     * an OPEN enum like every other content id here, because this file loads on site
     * pages that never load the control layer, and a hand-copied closed list would drop a
     * newly authored failure without a sound. `start` is the guided start, walkthrough or
     * scenario running at the time, 'none' in plain free play; `mode` the plant mode. */
    failure_inject:  { props: { id: 'enum', start: 'enum', mode: 'num' } },

    /* --- the feedback form (owner, 2026-12-15: "Has anybody actually clicked on the feedback
     * button and seen that screen? If we don't know, we should probably track that."). NEVER
     * the message: `from` is which button opened it (closed list — every caller of
     * openFeedback), `attached` whether the session recording rode along, `ok` whether the
     * POST came back accepted, `sent` whether an accepted send happened before the close.
     * Closing with sent:false is the drop-off. */
    feedback_open:   { props: { from: ['header', 'settings', 'level_complete', 'nudge', 'rating', 'step_rating'] } },
    feedback_send:   { props: { attached: 'bool', ok: 'bool' } },
    feedback_close:  { props: { sent: 'bool' } },

    /* --- the feedback NUDGE (owner, 2026-12-15: "Implement your three
     * suggestions"). The one-tap rating (event `rating`) is gone since 2026-12-26 with the thumbs; the worker and the dashboard still read the rows filed before. `feedback_nudge` is the once-per-browser callout pointing at the header
     * Feedback button: `act` is shown, how it went away (timeout | x | outside), or clicked
     * (which then files feedback_open{from:'nudge'}). A player who opted out never sees the nudge:
     * ui/app.js nudgeOff() requires enabled() AND granted(), so its shown -> clicked counts only players
     * whose events are sent anyway. */
    feedback_nudge:  { props: { act: ['shown', 'timeout', 'x', 'outside', 'clicked'] } },

    // --- the funnel ---------------------------------------------------------
    // THE MODE IS THE FUNNEL, and it is the engine's own answer rather than a
    // threshold invented here. `true_state.plant_mode` is the DERIVED commercial
    // mode 1-6, computed from power, reactivity and Tavg (CONTEXT.md §6.3), so
    // "how far did they get" is Mode 5 -> 3 -> 2 -> 1 with no judgement of mine in
    // it. An analytics threshold picked by eye would have been a plant-dynamics
    // claim wearing a product-metric hat, and wrong thresholds make wrong funnels.
    plant_mode:    { props: { mode: 'num', sim_seconds: 'num' } },
    // The three that are latched flags or recorded events already, not inferences:
    // on_grid from mwe_output first going positive, scram from the existing recorder,
    // core_damage from true_state.fuel_damaged, which the engine latches itself.
    milestone:     { props: { name: ['on_grid', 'scram', 'core_damage'], sim_seconds: 'num' } },

    /* --- the way in (#764) --------------------------------------------------
     * THE QUESTION THESE TWO ANSWER, and why neither existed: `/` is the landing
     * door and `/ui/shell` pageloads roughly equal homepage pageloads, but a VISIT
     * is attributed by Cloudflare to the page a session STARTED on — so an internal
     * hop into the sim is a pageload with zero visits, and the console could not
     * distinguish "nobody goes in" from "nobody LANDS on the shell". It reported the
     * first, and it was the second.
     *
     * `page_view` fires on every site page but NEVER on the shell, whose arrival is
     * already `session_start` and carries more. Since the session id lives in
     * sessionStorage and survives same-tab navigation, a session holding
     * `page_view{home}` and then `session_start` IS the click-through, with no cookie,
     * no new identifier and nothing that links two visits (invariant e untouched). */
    page_view:     { props: { page: PAGES } },

    /* DID THEY PRESS THE BUTTON. The homepage says "desktop or laptop only" and leaves
     * the button enabled, so "mobile visitors click and give up" is a plausible story
     * we have never been able to test — mobile is only about 5 of about 35 weekly
     * landing visits, so the disclaimer cannot explain the gap on its own.
     *
     * EVERY PROP IS A CLOSED ENUM, including the width. A raw viewport width in pixels
     * is a number invariant (d) would happily accept, and it is also a fingerprinting
     * surface that buys nothing over the bucket: the question is "was this a phone",
     * not "was this 393 pixels". Deciding that here rather than at the query end is the
     * point — what is not collected cannot leak. */
    /* #816 adds the shell's own ways in: the Main Menu's Continue, lesson and Next-part buttons
     * (`continue`, `start_opener`, `start_leg`) and its three category rows (`menu_free`,
     * `menu_walkthroughs`, `menu_lessons`). Still a closed enum; ui/app.js menuCta().
     * `news_*`: the Announcements over that list (2026-12-27). They were a `command` for a day, and
     * a visitor who only pressed Hide counted as one who had played. */
    cta_click:     { props: { to: ['shell', 'download', 'github', 'other', 'continue', 'start_opener', 'start_leg',
                                   'menu_free', 'menu_walkthroughs', 'menu_lessons',
                                   'news_fold', 'news_unfold', 'news_link', 'news_all_changes', 'news_tour'],
                              device: ['fine', 'coarse'],
                              width: ['xs', 'sm', 'md', 'lg'] } },
  };

  var CONSENT_KEY = 'rd_telemetry_consent';   // 'granted' | 'denied' — localStorage
  var SESSION_KEY = 'rd_telemetry_session';   // random, sessionStorage ONLY (invariant e)
  var MAX_STR = 48;                           // an enum that long is a mistake, not a value
  // 15s -> 60s (2026-09-20+3): the timer only ARMS when something is queued, so an idle
  // session already costs nothing — this cuts requests from an ACTIVE session roughly
  // fourfold. MAX_QUEUE (200) already sits under the Worker's MAX_EVENTS_PER_BATCH (250)
  // per broadcast, and command-run coalescing below cuts the dominant source of volume
  // further, so a busier queue over the longer window does not get near either cap.
  var BATCH_MS = 60000;
  var MAX_QUEUE = 200;
  /* THE COMMAND-RUN COALESCE WINDOW (2026-09-20+3). set_pressure_setpoint, _steam_dump
   * and set_load_target are number boxes with up/down arrows, not sliders — held-down
   * auto-repeat AND deliberate multi-click "dial it in" both fire one `command` event per
   * press, and at 93 % of all traffic (12,214 of 13,181 events, 72 sessions) they were the
   * load driver this change exists to cut, while ALSO ranking the "Most-used controls"
   * dashboard by press count instead of by interaction.
   *
   * MEASURED (server-side, 1-second resolution — sub-second timing is not in the data):
   * over 318 real set_pressure_setpoint presses, 41.3 % of consecutive pairs land in the
   * SAME second, and the busiest seconds hold 6, 5, 5, 5, 5 presses — six a second is a
   * ~167 ms auto-repeat gap. 111 of 187 active seconds hold exactly one press, so
   * deliberate single clicks are in the same stream and must not be merged into a
   * neighbour a second away.
   *
   * 250 ms is chosen from that, not measured directly (no client ran this window against
   * real presses): comfortably above the ~167 ms auto-repeat gap so a held arrow never
   * straddles two rows even with jitter, and short enough that two genuinely separate
   * presses — the 111-of-187 seconds case, typically hundreds of ms apart at the closest —
   * stay distinct. If this proves too tight or too loose once real count values are in,
   * that is a number to revisit with THIS client's own sub-second data, not the 1-second
   * server figures above. */
  var COALESCE_MS = 250;

  function store(which) {
    try { return G[which] || null; } catch (e) { return null; }   // blocked cookies/storage
  }
  function endpoint() {
    var e = G.RD_TELEMETRY_ENDPOINT;
    return (typeof e === 'string' && e) ? e : null;
  }

  // ================================================================== consent
  function consent() {
    var s = store('localStorage');
    if (!s) return null;
    try {
      var v = s.getItem(CONSENT_KEY);
      return (v === 'granted' || v === 'denied') ? v : null;
    } catch (e) { return null; }
  }
  function setConsent(v) {
    var s = store('localStorage');
    if (!s) return;
    try {
      if (v === 'granted' || v === 'denied') s.setItem(CONSENT_KEY, v);
      else s.removeItem(CONSENT_KEY);
    } catch (e) { /* nothing persists; treated as undecided, which sends nothing */ }
    // Only an OPT-OUT drops the queue (invariant a). Under the old tri-state this read
    // `!== 'granted'`, which also fired for the back-to-default case — now that default
    // means "collecting", clearing there would silently bin events we are allowed to send.
    // The open command run is the SAME object as its row in `queue` (see `openRun`
    // above), so dropping the queue already deletes it — this line is what stops a
    // later repeat mutating that now-detached object into nothing instead of starting
    // a fresh, correctly-counted run. Without it the run does not survive the opt-out
    // either (nothing sends it), it just goes silently missing rather than restarting.
    if (v === 'denied') { queue.length = 0; openRun = null; play.forget(); }
  }
  // ON BY DEFAULT, off only on an explicit opt-out (see the header for why the launch
  // prompt was removed). `null` means the visitor never touched the Settings toggle, so
  // nothing was ever written to localStorage for them — which is the common case, and
  // the reason this reads `!== 'denied'` rather than `=== 'granted'`.
  function granted() { return consent() !== 'denied'; }

  function sessionId() {
    var s = store('sessionStorage');
    if (!s) return null;
    try {
      var v = s.getItem(SESSION_KEY);
      if (!v) {
        // Not a user id. Scoped to one browser session so events from one visit can
        // be grouped, and deliberately unable to link two visits together.
        v = String(Date.now().toString(36)) + '-' + Math.random().toString(36).slice(2, 10);
        s.setItem(SESSION_KEY, v);
      }
      return v;
    } catch (e) { return null; }
  }

  /* ========================================================= THE PLAY COUNTERS (1.12.5)
   * How many days and minutes this BROWSER has used the simulator (owner, 2026-12-31: "how many
   * minutes or hours players rack up while playing"; "not you know exactly who the person"). The
   * browser adds up its own numbers and sends the totals; there is no player code, and no pop-up
   * asks about it (owner, same day). Started by ui/app.js only, so the site pages count nothing and
   * the offline file, which has neither this file nor an endpoint, counts nothing either.
   *
   *   rd_play        localStorage: { days, last, ms, at, first, done, rep, rd, rm }, or 'off'
   *   rd_play_visit  sessionStorage: this visit's own time and what it began with, so that a
   *                  reload is the same visit
   *
   * ACTIVE TIME: the tab is in view and there was a key, pointer, wheel or touch within 5 minutes.
   * TWO TABS share `at`, the moment up to which time is already counted, so no moment counts twice.
   * A CLOCK SET BACK leaves `at` or `last` in the future: `at` is moved back, and `last` too when it
   * is more than a day ahead (one day ahead is a flight west).
   *
   * `passed` is what makes a count of PLAYERS possible without linking visits: the browser says once,
   * at the first report after it, that it passed a mark (d5 = its 5th day, t60 = one hour in all;
   * 'new' = its first report ever). Adding up the reports is then a count of players. `rep`, `rd` and
   * `rm` remember what was reported and stay in the browser. */
  var PLAY_KEY = 'rd_play', PLAY_VISIT = 'rd_play_visit';
  var DAY_MARKS = [2, 3, 5, 10, 20, 30], MINUTE_MARKS = [10, 30, 60, 180, 600];
  /* PRESSES THAT ARE NOT PLAYING THE PLANT, so they are not "began with free play". The Worker has the same list
   * for old rows (worker/src/players.js, NOT_PLAY); test/run_players.js keeps the two equal. */
  var NOT_PLAY = ['play', 'pause', 'reset', 'set_speed', 'set_attention_stops', 'set_instructor_rules', 'set_windows', 'set_register',
    'save_state', 'load_state', 'set_retry_mark', 'try_again', 'rewind', 'rewind_to_step', 'begin_start_script', 'remove_start_tag',
    'start_scenario', 'stop_scenario', 'start_follow', 'stop_follow', 'start_checklist', 'stop_checklist', 'checklist_check',
    'instructor_continue', 'instructor_interact', 'acknowledge_alarm', 'acknowledge_all_alarms', 'plot_1m_point', 'plot_1m_clear', 'rod_stop'];
  var DAYS_CAP = 365, MINUTES_CAP = 60000, IDLE_MS = 300000, TICK_MS = 15000, GAP_MS = 30000;
  var play = (function () {
    var visit = null, prev = 0, input = -Infinity, seen = true, wired = false;
    function mono() { return (G.performance && G.performance.now) ? G.performance.now() : Date.now(); }
    function day(ms) {
      var d = new Date(ms), z = function (n) { return ('0' + n).slice(-2); };
      return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate());
    }
    function raw() { try { return store('localStorage').getItem(PLAY_KEY); } catch (e) { return null; } }
    function gpc() { try { return !!(G.navigator && G.navigator.globalPrivacyControl === true); } catch (e) { return false; } }
    function allowed() { return !!endpoint() && granted() && !gpc() && raw() !== 'off'; }
    function whole(v, cap) { return (typeof v === 'number' && isFinite(v) && v > 0) ? Math.min(cap, Math.floor(v)) : 0; }
    function read() {
      var r = null;
      try { r = JSON.parse(raw()); } catch (e) { r = null; }
      if (!r || typeof r !== 'object' || !/^\d{4}-\d\d-\d\d$/.test(r.last)) return null;
      return { days: whole(r.days, DAYS_CAP), last: r.last, ms: whole(r.ms, MINUTES_CAP * 60000), at: whole(r.at, 8e15),
        first: EVENTS.session_start.props.first_kind.indexOf(r.first) === -1 ? 'none' : r.first, done: whole(r.done, 999),
        rep: r.rep === true, rd: whole(r.rd, DAYS_CAP), rm: whole(r.rm, MINUTES_CAP) };
    }
    // false: the browser refuses storage, so nothing is counted and nothing is sent.
    function write(r) { try { store('localStorage').setItem(PLAY_KEY, JSON.stringify(r)); return true; } catch (e) { return false; } }
    function keepVisit() { try { store('sessionStorage').setItem(PLAY_VISIT, JSON.stringify(visit)); } catch (e) { /* this page still counts */ } }
    function countDay(r) {
      var t = day(Date.now());
      if (!r.last || t > r.last) { r.days = Math.min(DAYS_CAP, r.days + 1); r.last = t; }
      else if (Date.parse(r.last) - Date.parse(t) > 86400000) r.last = t;
    }
    // Adds the active time since the last look. `wasSeen`: the tab was in view until now.
    function settle(wasSeen) {
      if (!visit) return;
      if (!allowed()) { forget(); return; }
      var m = mono(), add = wasSeen ? Math.min(m, input + IDLE_MS) - prev : 0;
      prev = m;
      if (!(add > 0)) return;
      var r = read(), now = Date.now();
      if (!r) { visit = null; return; }                       // the player cleared it: this visit stops counting
      add = Math.min(add, GAP_MS);
      if (r.at && r.at <= now) add = Math.min(add, now - r.at);
      countDay(r);
      r.at = now; r.ms = Math.min(MINUTES_CAP * 60000, r.ms + add);
      if (write(r)) { visit.ms += add; keepVisit(); }
    }
    function minutes(r) { return Math.min(MINUTES_CAP, Math.floor(r.ms / 60000)); }
    function passed(r) {
      var out = r.rep ? [] : ['new'];
      DAY_MARKS.forEach(function (n) { if (r.days >= n && r.rd < n) out.push('d' + n); });
      MINUTE_MARKS.forEach(function (n) { if (minutes(r) >= n && r.rm < n) out.push('t' + n); });
      return out.join('.') || 'none';
    }
    function change(fn) { if (!visit || !allowed()) return; var r = read(); if (r) { fn(r); write(r); } }
    function begun(kind) { change(function (r) { if (r.first === 'none') r.first = kind; }); }
    function forget() {
      visit = null;
      try { if (raw() !== 'off') store('localStorage').removeItem(PLAY_KEY); } catch (e) { /* nothing kept */ }
      try { store('sessionStorage').removeItem(PLAY_VISIT); } catch (e) { /* nothing kept */ }
    }
    function wire(win) {
      var doc = win && win.document;
      if (wired || !win || !win.addEventListener || !doc) return;
      wired = true; seen = doc.visibilityState !== 'hidden';
      var touched = function () {
        var m = mono();
        if (m - input > IDLE_MS) { settle(seen); prev = m; }   // back from a pause: the pause is not play
        input = m;
      };
      ['keydown', 'pointerdown', 'pointermove', 'wheel', 'touchstart', 'touchmove'].forEach(function (n) {
        win.addEventListener(n, touched, { capture: true, passive: true });
      });
      doc.addEventListener('visibilitychange', function () {
        var was = seen; seen = doc.visibilityState !== 'hidden';
        settle(was); prev = mono();
      });
      if (win.setInterval) win.setInterval(function () { settle(seen); }, TICK_MS);
    }
    return {
      // `returning`: this browser was here before (rd_last_seen). With no counters yet, its first days
      // were never counted, and it says 'earlier' instead of looking new.
      begin: function (returning, win) {
        if (visit) return true;
        if (!allowed()) { if (endpoint()) forget(); return false; }
        var r = read() || { days: 0, last: '', ms: 0, at: 0, first: returning ? 'earlier' : 'none', done: 0, rep: false, rd: 0, rm: 0 };
        countDay(r);
        if (!write(r)) return false;
        var v = null;
        try { v = JSON.parse(store('sessionStorage').getItem(PLAY_VISIT)); } catch (e) { v = null; }
        visit = v && typeof v.ms === 'number' && v.start ? v
          : { ms: 0, start: { days_played: r.days, minutes_played: minutes(r), walkthroughs_done: r.done, first_kind: r.first } };
        keepVisit(); prev = mono(); input = -Infinity;
        wire(win || G);
        return true;
      },
      // What session_start carries: how things stood when the visit began, and the marks not said yet.
      startProps: function () {
        if (!visit || !allowed()) return {};
        var r = read(), o = {}, k;
        if (!r) return {};
        for (k in visit.start) o[k] = visit.start[k];
        o.passed = passed(r);
        return o;
      },
      endProps: function () {
        settle(seen);
        var r = visit && allowed() ? read() : null;
        return r ? { active_minutes: Math.min(MINUTES_CAP, Math.round(visit.ms / 60000)), passed: passed(r) } : {};
      },
      // The event was accepted: its marks are not said again.
      reported: function () { change(function (r) { r.rep = true; r.rd = r.days; r.rm = minutes(r); }); },
      first: begun,
      // A control was pressed outside any walkthrough or scenario.
      pressed: function (action) { if (NOT_PLAY.indexOf(action) === -1) begun('free_play'); },
      finished: function () { change(function (r) { r.done = Math.min(999, r.done + 1); }); },
      forget: forget,
      // The switch on privacy.html. Off deletes the counters and keeps the one word.
      setOff: function (off) {
        try {
          // Full storage refuses even the short word: the count goes first, which makes room for it.
          if (off) { forget(); store('localStorage').setItem(PLAY_KEY, 'off'); }
          else if (raw() === 'off') store('localStorage').removeItem(PLAY_KEY);
        } catch (e) { /* storage refused: nothing is counted anyway */ }
      },
      state: function () { return gpc() ? 'browser' : raw() === 'off' ? 'off' : store('localStorage') ? 'on' : 'none'; },
      DAY_MARKS: DAY_MARKS, MINUTE_MARKS: MINUTE_MARKS, NOT_PLAY: NOT_PLAY,
      _settle: function () { settle(seen); },
    };
  }());

  // ================================================================ validation
  // Invariant (d), enforced rather than documented. Returns a cleaned props object,
  // or null if the event may not be sent at all.
  function clean(name, props) {
    var spec = EVENTS[name];
    if (!spec) return null;                                   // invariant (c)
    var out = {}, k, want, v;
    for (k in spec.props) {
      if (!Object.prototype.hasOwnProperty.call(spec.props, k)) continue;
      if (!props || !Object.prototype.hasOwnProperty.call(props, k)) continue;
      want = spec.props[k];
      v = props[k];
      if (want === 'num') {
        if (typeof v === 'number' && isFinite(v)) out[k] = v;
      } else if (want === 'bool') {
        if (typeof v === 'boolean') out[k] = v;
      } else if (want === 'enum') {
        // An open enum — any short identifier-shaped string. Bounded in LENGTH and
        // CHARACTER SET, which is what stops a note, a filename or a URL riding in.
        if (typeof v === 'string' && v.length <= MAX_STR && /^[A-Za-z0-9_.:-]+$/.test(v)) out[k] = v;
      } else if (Object.prototype.toString.call(want) === '[object Array]') {
        if (want.indexOf(v) !== -1) out[k] = v;               // closed enum
      }
    }
    return out;
  }

  // ==================================================================== queue
  var queue = [];
  var timer = null;
  /* THE OPEN COMMAND RUN, if one is in progress — { key, row, raw, count } or null.
   * `row` is a REFERENCE to an object already sitting in `queue`, never a value held
   * outside it: coalescing extends that row in place instead of buffering a second copy
   * anywhere, which is what keeps it inside invariant (a) for free — `queue.length = 0`
   * on opt-out and `queue.splice(...)` on flush both already remove the only copy of the
   * row, so both places also null this out below rather than leave it pointing at a
   * detached object a later repeat would silently mutate into nothing. */
  var openRun = null;

  // Coalescing IDENTITY for a `command` row — same action, same blocked (and any future
  // scalar the schema adds), because a differing flag is the single most interesting
  // event in a run and must never fold into the ones around it. `count` is deliberately
  // EXCLUDED: it is the thing being counted, not part of what makes two rows "the same
  // run", and a caller never supplies it anyway (event() writes it, below).
  function runKey(p) {
    var ks = [], k;
    for (k in p) { if (Object.prototype.hasOwnProperty.call(p, k) && k !== 'count') ks.push(k); }
    ks.sort();
    var out = [];
    for (var i = 0; i < ks.length; i++) out.push(ks[i] + '=' + p[ks[i]]);
    return out.join('&');
  }

  /* Seconds since THE SESSION ID WAS MINTED, derived from the id itself — its first
   * segment is `Date.now().toString(36)` (see sessionId above). Nothing new is
   * stored, so invariant (e) is untouched, and it is correct even for an id minted
   * by an older client still alive in a tab.
   *
   * This exists because `t` below is relative to PAGE LOAD while the session id
   * lives in sessionStorage and survives a reload — so within one session id, `t`
   * goes backwards at every reload. Both are kept rather than one being redefined:
   * a drop in `t` across two rows is a positive detection of a reload, which is
   * what lets the dashboard show the discontinuity instead of smoothing over it.
   *
   * Date.now() is wall-clock, so a clock step can make this non-monotonic. The
   * clamp handles the common direction; the rest is not worth machinery.
   */
  function sessionElapsed() {
    var id = sessionId();
    if (!id) return null;
    var minted = parseInt(String(id).split('-')[0], 36);
    if (!isFinite(minted)) return null;
    return Math.max(0, Math.round((Date.now() - minted) / 1000));
  }

  function event(name, props) {
    if (!granted() || !endpoint()) return false;              // invariants (a) and (b)
    var p = clean(name, props);
    if (!p) return false;

    var perfMs = (G.performance && G.performance.now ? G.performance.now() : 0);
    var t = Math.round(perfMs / 1000);
    var st = sessionElapsed();

    /* COALESCE A REPEATED `command`. Only this event name: it is the one that fires once
     * per press/tick from a live control, and nothing else here is emitted that fast. A
     * DIFFERENT action, a DIFFERENT `blocked` (or any future scalar the schema grows) or a
     * gap over COALESCE_MS all fall through to "start a new run" below — never folded in. */
    if (name === 'command') {
      var key = runKey(p);
      if (openRun && openRun.key === key && (perfMs - openRun.raw) <= COALESCE_MS) {
        // Extend the run IN PLACE. `row` is already the object sitting in `queue`, so
        // this is the only copy anywhere — no second buffer for an opt-out to miss.
        // TRAILING EDGE: t/st move forward with every repeat, so whichever batch ships
        // the row reports when the run last repeated, not when it started.
        openRun.raw = perfMs;
        openRun.row.t = t;
        if (st !== null) openRun.row.st = st; else delete openRun.row.st;
        openRun.row.p.count = ++openRun.count;
        return true;
      }
      openRun = null;                                          // window closed / different run
    }

    if (queue.length >= MAX_QUEUE) return false;              // never grow without bound
    var row = { e: name, t: t, p: p };
    if (st !== null) row.st = st;                             // omitted rather than faked
    queue.push(row);
    if (name === 'command') {
      p.count = 1;
      openRun = { key: runKey(p), row: row, raw: perfMs, count: 1 };
    }
    if (!timer && G.setTimeout) timer = G.setTimeout(flush, BATCH_MS);
    return true;
  }

  /* THE REFERRING HOST -- AND NOTHING ELSE OF THE URL (2026-09-20).
   *
   * Cloudflare's injected RUM beacon already reports a referrer and a country, and
   * privacy.html discloses both. What it does not do is survive a content blocker, and a
   * blocked beacon is not a missing visitor -- it is a missing ROW, which is the one
   * failure an analytics stream cannot see in itself. Recording the same two facts on
   * this path, which is not blocked, is what lets the site's own stream answer the
   * question at all *(OWNER RULING, 2026-09-20: "We don't need to change privacy.html.
   * We are just doing what cloudflare already does.")*.
   *
   * HOST ONLY. `document.referrer` is a full URL -- path, query and fragment included --
   * and a search page's query string is the visitor's own words. The hostname is the
   * entire answer to "where did they come from", so the rest never leaves this page.
   * `URL.hostname` drops the scheme, any userinfo, the port, the path and the query in
   * one step; the regex below is the fallback for a runtime without `URL` and applies
   * the same cuts by hand. The final shape test is the load-bearing line: a hostname
   * cannot contain '/', '?', '#', ':' or a space, so a value carrying one is dropped
   * WHOLE rather than trimmed into something host-shaped.
   *
   * IT IS AN ENVELOPE FIELD, NOT A PROP, on two counts. It is a fact about the PAGE
   * LOAD and is constant for every event in the batch -- the same shape as `release`,
   * `channel` and `build`, which are already envelope fields -- and invariant (d)
   * governs prop VALUES, which this is not. The receiver re-applies the identical
   * host-only cut on arrival (worker/src/index.js `hostOf`), because anything can POST
   * to that endpoint and the sanitiser that the promise rests on is the one at the far
   * end, not this one.
   */
  function refHost() {
    var r = '';
    try { r = (G.document && G.document.referrer) || ''; } catch (e) { return ''; }
    if (!r) return '';
    var h = '';
    try { if (G.URL) h = new G.URL(String(r)).hostname || ''; } catch (e) { h = ''; }
    if (!h) {
      var m = /^[A-Za-z][A-Za-z0-9+.-]*:\/\/([^/?#]*)/.exec(String(r));
      h = m ? String(m[1]).replace(/^[^@]*@/, '').replace(/:\d+$/, '') : '';
    }
    h = String(h).toLowerCase();
    // 253 is DNS's own limit on a hostname, so nothing real is refused by it; the bound
    // is there to stop an absurd value being stored at all, and the character class on
    // the same line is what stops a path or a query riding in.
    if (!h || h.length > 253 || !/^[a-z0-9.-]+$/.test(h)) return '';
    return h;
  }

  function flush(useBeacon) {
    if (timer && G.clearTimeout) { G.clearTimeout(timer); timer = null; }
    var url = endpoint();
    if (!url || !queue.length || !granted()) { queue.length = 0; openRun = null; return false; }
    var body = JSON.stringify({
      v: 1, session: sessionId(),
      release: (typeof G.RD_RELEASE === 'string') ? G.RD_RELEASE : null,
      build: (typeof G.RD_VERSION === 'string') ? G.RD_VERSION : null,
      channel: (typeof G.RD_CHANNEL === 'string') ? G.RD_CHANNEL : null,
      // The HOST of document.referrer and never the URL -- see refHost() above.
      ref: refHost(),
      events: queue.splice(0, queue.length),
    });
    // The run in flight, if any, just left in that splice — a repeat arriving after this
    // must start a fresh, correctly-counted row, not extend an object no longer anywhere
    // (a drag spanning a batch boundary becomes two rows, which is correct: the first
    // is what actually shipped).
    openRun = null;
    try {
      // sendBeacon survives the page going away, which is exactly when session_end
      // fires — a normal fetch there is routinely cancelled and that event is the
      // most valuable one in the list.
      if (useBeacon && G.navigator && G.navigator.sendBeacon) {
        return G.navigator.sendBeacon(url, body);
      }
      if (G.fetch) {
        var sent = G.fetch(url, { method: 'POST', body: body, keepalive: true, mode: 'no-cors' });
        // Offline or blocked, the promise rejects later, outside this try: a page error for nothing.
        if (sent && sent.catch) sent.catch(function () { /* lost; privacy and the Visitors page allow for it */ });
        return true;
      }
    } catch (e) { /* telemetry must never break the sim */ }
    return false;
  }

  // ============================================================= session bundle
  // PATH 2. Explicit: only ever called from the feedback form's send button, and
  // it deliberately does NOT consult `granted()` — pressing send is the consent,
  // and someone who declined passive collection may still want to report a bug.
  //
  // Returns a promise so the form can show success or fall back to the mailto.
  //
  // ------------------------------------------------------------------ THE WIRE BUDGET (#681)
  // The Worker refuses a body over `MAX_BUNDLE_BYTES` (worker/src/index.js) with a 413, and
  // nothing on this side ever measured. A 4-plant-hour session posted 3,006,146 bytes and was
  // rejected; from 2 h 45 min of plant time onward every report in that session was rejected.
  //
  // The fix is in two halves and the FIRST one is the whole fix: ui/diag_recorder.js rounds
  // the timeseries at build() (4-hour bundle 2,939 KB -> 646 KB, all rows kept). This half is
  // the BACKSTOP the owner asked for — measure what is actually about to go on the wire, and
  // drop OLDEST rows until it fits *(OWNER, 2026-09-09, #675: "When we hit the max length we
  // can send for feedback we should trim older data. Usually the most recent data is the most
  // relevant.")*.
  //
  // MEASURE THE POSTED BODY, NOT THE JSON. A raw-JSON budget would have trimmed half the
  // history off a 4-hour report that gzips to 32 % of the cap — the server counts the gzipped
  // bytes, so that is what is counted here. It also means the un-gzipped path an older browser
  // takes (no CompressionStream) is protected too, and that path is the one still over the cap
  // after rounding: 3.54 MB raw.
  var WIRE_CAP = 4 * 1024 * 1024;              // worker/src/index.js MAX_BUNDLE_BYTES, verbatim (2 -> 4 MB 2026-12-18)
  // 128 KiB of headroom under it. The measurement here IS the body handed to fetch, so in
  // principle none is needed; what it buys is (a) the request line and headers the server also
  // reads, (b) the trim's granularity — each pass drops whole rows and cannot land on an exact
  // byte, and (c) somewhere to grow for a future non-timeseries part of the bundle before this
  // constant has to move. 4,063,232 bytes = 97 % of the Worker's cap (1,966,080 = 94 % at the old 2 MB).
  var WIRE_BUDGET = WIRE_CAP - 128 * 1024;
  var MAX_TRIM_PASSES = 12;

  function byteLength(str) {
    try { if (G.TextEncoder) return new G.TextEncoder().encode(str).length; } catch (e) { /* fall through */ }
    return str.length;                          // ASCII-only fallback; only ever an under-count
  }

  /* Player-facing status text for a sendBundle result — SUCCESS AND EVERY FAILURE. It lives
   * here, not in ui/app.js, for one reason: app.js is browser-only, so a string chosen there
   * is a string no Node gate can prove is ever reached, and "a source scan for a rendered
   * string cannot tell you the string is reachable" is this project's own standing lesson.
   * test/run_telemetry.js feeds this real results from real (stubbed) posts.
   *
   * The three failures are three different things for the player to DO, which is the whole
   * point of telling them apart: the attachment is too big (untick it — measured, the note-only
   * path sends fine at 165 bytes), the network never answered (try again), or the server said
   * no (email instead). */
  function sendResultMessage(r) {
    if (r && r.ok) return r.id ? ('Sent — thank you. Reference ' + r.id) : 'Sent — thank you.';
    if (r && (r.tooLarge || r.status === 413)) {
      return 'Could not send — the attached recording is too large. Untick ' +
             '"Attach this session\'s recording" and send just your message, or email it instead.';
    }
    if (r && r.network) {
      return 'Could not send — no reply from the server. Check your connection and press ' +
             'Send again, or email instead.';
    }
    return 'Could not send — please email instead.';
  }

  function sendBundle(bundle, note, opts) {
    var url = (opts && opts.endpoint) || endpoint();
    if (!url || !bundle) return Promise.resolve({ ok: false, reason: 'no endpoint' });
    var budget = (opts && opts.maxBytes) || WIRE_BUDGET;
    // Soft dependency, deliberately: ui/diag_recorder.js is loaded by the control room and by
    // nothing else on the site, and a note-only report has no timeseries to trim. Absent it,
    // this behaves exactly as it did before — encode and post.
    var trim = (opts && opts.trim) || ((G.RD && G.RD.DiagRecorder && G.RD.DiagRecorder.trimOldest) || null);
    // build/channel ride along so a report from develop's preview site is not
    // indistinguishable from one off the production build — see worker/src/index.js
    // handleBundle, which also stamps the Origin header server-side as the harder-to-spoof copy.
    var payload = {
      v: 1, kind: 'session_bundle', note: (note || '').slice(0, 4000), bundle: bundle,
      build: (typeof G.RD_VERSION === 'string') ? G.RD_VERSION : null,
      channel: (typeof G.RD_CHANNEL === 'string') ? G.RD_CHANNEL : null,
      release: (typeof G.RD_RELEASE === 'string') ? G.RD_RELEASE : null,   // the version the analytics page prints beside the report
    };
    // A 30-minute session is ~0.7 MB of JSON and ~63 KB gzipped (measured), so
    // compressing is the difference between a reasonable request and a rude one.
    // CompressionStream is absent on older browsers — send raw there rather than fail.
    function post(body, encoded) {
      var h = { 'Content-Type': 'application/json' };
      if (encoded) h['Content-Encoding'] = 'gzip';
      return G.fetch(url + '?kind=bundle', { method: 'POST', headers: h, body: body })
        .then(function (r) {
          // READ THE ID BACK (#431). The Worker answers `{ok:true, id}` and names the stored
          // object after it, precisely so a reporter can quote it — and this line used to
          // return `{ok, status}` and drop it on the floor, which left the id existing
          // nowhere a human could see. Not personal data: a base-36 timestamp plus eight
          // random characters, generated server-side, and already the R2 object key.
          //
          // The body read must not be able to REJECT, and must not assume there is one to
          // read. An error response is not necessarily JSON (an edge can answer HTML), an
          // opaque response has no readable body at all, and a rejected promise here would
          // turn a report that ARRIVED into "could not send" in the form.
          var base = { ok: r.ok, status: r.status };
          if (typeof r.json !== 'function') return base;
          return r.json().then(
            function (j) { return { ok: r.ok, status: r.status, id: (j && j.id) || undefined }; },
            function () { return base; }
          );
        });
    }
    // Encode once, and report the byte count of the thing that will actually be posted.
    function encode(json) {
      if (G.CompressionStream && G.Response && G.Blob) {
        try {
          var cs = new G.CompressionStream('gzip');
          return new G.Response(new G.Blob([json]).stream().pipeThrough(cs)).blob()
            .then(function (b) { return { body: b, encoded: true, bytes: b.size }; },
                  function () { return { body: json, encoded: false, bytes: byteLength(json) }; });
        } catch (e) { /* fall through to raw */ }
      }
      return Promise.resolve({ body: json, encoded: false, bytes: byteLength(json) });
    }

    function rows() {
      var ts = bundle && bundle.timeseries;
      return (ts && ts.t && ts.t.length) || 0;
    }

    var dropped = 0;
    function attempt(pass) {
      var json;
      try { json = JSON.stringify(payload); }
      catch (e) { return Promise.resolve({ ok: false, reason: String(e) }); }
      return encode(json).then(function (enc) {
        if (enc.bytes <= budget) {
          return post(enc.body, enc.encoded).then(function (r) {
            if (dropped) r.trimmed_rows = dropped;
            r.bytes = enc.bytes;
            return r;
          });
        }
        // Over budget. Size the drop off the OVERSHOOT rather than a fixed fraction — the
        // timeseries is 99.6 % of the payload, so bytes are near-linear in rows and this
        // converges in one or two passes instead of a dozen gzips of a 3 MB body.
        var n = rows();
        var want = n ? Math.ceil(n * Math.min(0.5, Math.max(0.02, 1 - budget / enc.bytes) + 0.02)) : 0;
        var got = (trim && want) ? trim(bundle, want) : 0;
        if (!got || pass >= MAX_TRIM_PASSES) {
          // Nothing left to give. Do NOT post it: the server would answer 413 after reading
          // the whole body off the wire, and the player gets the same answer either way —
          // except this one can say WHICH failure it was, and the attachment box is the fix.
          return { ok: false, status: 413, reason: 'too large', tooLarge: true,
                   bytes: enc.bytes, budget: budget, trimmed_rows: dropped };
        }
        dropped += got;
        return attempt(pass + 1);
      });
    }

    // THE TERMINAL CATCH (#682). Without it a fetch REJECTION — a dropped connection, offline,
    // DNS, CORS — resolved neither branch of the caller's .then, and the feedback form read
    // "Sending…" for ever with the Send button disabled and no way out but a reload. Measured:
    // still "Sending…" at 45 s, two `TypeError: Failed to fetch` in the page log. The result
    // shape is the one this function already returns for `no endpoint`, plus `network: true`
    // so the form can say which failure it was.
    return attempt(0).catch(function (e) {
      return { ok: false, reason: String(e), network: true };
    });
  }

  /* WHY THERE IS A DIAGNOSTIC AT ALL. Every way this feature can fail looks identical
   * from outside: nothing is sent. Consent undecided, endpoint unset, storage refused, the
   * prompt hidden by a content blocker — all four produce silence, and silence is also what
   * correct operation looks like for a visitor who said no. Without a way to tell them
   * apart, "the prompt vanished" is unanswerable, which is exactly where this started.
   *
   * IS STORAGE WRITABLE, not just present. `localStorage` can exist and still throw on
   * write — Safari private mode, a quota, a locked-down profile. When that happens the
   * consent answer is accepted, never stored, and reads back as null for ever: the prompt
   * returns every visit and nothing is ever collected, with no error anywhere. Presence is
   * not the question; writability is. */
  function storageWritable() {
    var s = store('localStorage');
    if (!s) return false;
    try {
      s.setItem('rd_storage_probe', '1');
      var ok = s.getItem('rd_storage_probe') === '1';
      s.removeItem('rd_storage_probe');
      return ok;
    } catch (e) { return false; }
  }

  function diagnose() {
    return {
      channel: (typeof G.RD_CHANNEL === 'string') ? G.RD_CHANNEL : null,
      release: (typeof G.RD_RELEASE === 'string') ? G.RD_RELEASE : null,
      endpoint_set: !!endpoint(),
      consent: consent(),                 // 'granted' | 'denied' | null (never answered)
      collecting: granted() && !!endpoint(),
      storage_writable: storageWritable(),
      declared_events: Object.keys(EVENTS).length,
      queued: queue.length,
    };
  }

  RD.Telemetry = {
    EVENTS: EVENTS,
    diagnose: diagnose,
    storageWritable: storageWritable,
    consent: consent,
    setConsent: setConsent,
    granted: granted,
    enabled: function () { return !!endpoint(); },
    event: event,
    flush: flush,
    sendBundle: sendBundle,
    sendResultMessage: sendResultMessage,
    WIRE_CAP: WIRE_CAP,
    WIRE_BUDGET: WIRE_BUDGET,
    play: play,
    pageId: pageId,
    widthBucket: widthBucket,
    // Test seams. Not for production callers.
    _clean: clean,
    _refHost: refHost,
    _queue: function () { return queue; },
    _autoInit: autoInit,
    PAGES: PAGES,
  };

  /* ======================================================== the site pages (#764)
   *
   * Everything below runs on the SITE pages and is skipped on the shell, which has its
   * own lifecycle in ui/app.js — `session_start`, `session_end` and a `pagehide` beacon.
   * Adding a second set there would double-wire the one page that was already correct.
   */

  // Path -> one of PAGES. Closed by construction: an unlisted page is 'other', never its
  // own path. Matching on the BASENAME so a sub-path deployment or a preview host does not
  // reclassify every page as 'other' — and the empty basename (a bare '/') is 'home'.
  function pageId(pathname) {
    var p = String(pathname == null ? ((G.location && G.location.pathname) || '') : pathname);
    var base = p.replace(/[?#].*$/, '').split('/').pop().toLowerCase();
    if (/(^|\/)shell\.html$/.test(base) || base === 'shell.html') return 'shell';
    if (base === '' || base === 'index.html') return 'home';
    if (base === '404.html') return 'notfound';
    var name = base.replace(/\.html$/, '');
    return PAGES.indexOf(name) !== -1 && name !== 'shell' ? name : 'other';
  }

  /* Viewport width as a BUCKET, never the pixel count — see the cta_click comment. The
   * edges are the ordinary responsive ones and nothing downstream depends on their exact
   * values; what matters is that 'xs' means a phone held upright. */
  function widthBucket(w) {
    var n = (typeof w === 'number' && isFinite(w)) ? w
      : (G.innerWidth || (G.document && G.document.documentElement && G.document.documentElement.clientWidth) || 0);
    if (n < 600) return 'xs';
    if (n < 900) return 'sm';
    if (n < 1280) return 'md';
    return 'lg';
  }

  function coarsePointer() {
    try {
      return !!(G.matchMedia && G.matchMedia('(pointer: coarse)').matches);
    } catch (e) { return false; }   // no matchMedia, or a UA that throws on the query
  }

  // Where a link goes, as a closed enum. Read off the href rather than off markup the
  // page author has to remember to add, so a new call-to-action is classified the day it
  // ships instead of the day someone notices it was never tagged.
  function linkTarget(href) {
    var h = String(href || '').toLowerCase();
    if (h.indexOf('shell.html') !== -1) return 'shell';
    if (h.indexOf('download') !== -1) return 'download';
    if (h.indexOf('github.com') !== -1) return 'github';
    return 'other';
  }

  // `win` is a parameter so the pagehide/visibility wiring is TESTABLE: globalThis in Node
  // is not an EventTarget, so a handler registered on it can be neither observed nor
  // proved, and deleting the pagehide flush reddened nothing until this became an argument.
  function autoInit(doc, win) {
    doc = doc || G.document;
    win = win || G;
    if (!doc) return false;
    if (pageId() === 'shell') return false;      // ui/app.js owns that page
    /* THE OFFLINE BUILD. tools/make_portable.js collapses the control room into one file
     * whose whole promise is that it never touches the network, and it blanks the endpoint
     * to keep that true. The filename is not `shell.html`, so the guard above does not
     * catch it — without this one, that build would wire listeners and queue events it can
     * never send. Invariant (b) already makes them silent; this makes them absent. */
    if (!endpoint()) return false;

    event('page_view', { page: pageId() });

    /* A DELEGATED listener, not one per element: the nav is injected by site/nav.js after
     * this file runs, so anything bound to the elements present at load would miss every
     * link in it. Capture phase, because a handler elsewhere may stop propagation. */
    doc.addEventListener('click', function (ev) {
      var el = ev && ev.target;
      while (el && el !== doc && !(el.tagName === 'A' && el.getAttribute)) el = el.parentNode;
      if (!el || el === doc || !el.getAttribute) return;
      // Only the ways IN to the product. An ordinary navigation link is a page_view
      // already, and counting it twice would make the funnel's denominator meaningless.
      var to = linkTarget(el.getAttribute('href'));
      if (to === 'other') return;
      event('cta_click', { to: to, device: coarsePointer() ? 'coarse' : 'fine', width: widthBucket() });
      /* FLUSH IMMEDIATELY, WITH A BEACON. The click navigates away inside the 15-second
       * batch window, so a queued cta_click would die with the page — which would report
       * zero clicks on a button people press, the most confidently wrong number this
       * whole change could produce. sendBeacon is the only transport that survives it. */
      flush(true);
    }, true);

    /* The site pages have no session_end, so without this a visitor who reads the
     * homepage and closes the tab inside 15 seconds sends nothing at all — and a bounce
     * is exactly the visitor this event exists to count. `flush` empties the queue, so a
     * second call is a no-op rather than a duplicate. */
    if (win && win.addEventListener) win.addEventListener('pagehide', function () { flush(true); });
    if (doc.addEventListener) {
      doc.addEventListener('visibilitychange', function () {
        if (doc.visibilityState === 'hidden') flush(true);
      });
    }
    return true;
  }

  // Fire on load. Guarded so a page that loads this file twice does not double-count.
  if (!G.__rdTelemetryAutoInit) {
    G.__rdTelemetryAutoInit = true;
    if (G.document && G.document.readyState === 'loading' && G.document.addEventListener) {
      G.document.addEventListener('DOMContentLoaded', function () { autoInit(); });
    } else if (G.document) {
      autoInit();
    }
  }
}(typeof globalThis !== 'undefined' ? globalThis : this));
