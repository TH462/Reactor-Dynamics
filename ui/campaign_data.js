/*
 * campaign_data.js — training campaign definitions (Blueprint/pwr_training_campaign.md).
 *
 * A campaign is a progression wrapper over the existing content artifacts:
 * missions reference scenarios (RD.SCENARIOS) or walkthrough procedures
 * (RD.MANUAL_PROCEDURES) by id — titles and descriptions live on those
 * artifacts (single source of truth); `teaches` is the one-line curriculum
 * hook shown in the campaign syllabus. Every mission is playable from the
 * start (user direction, 2026-07-07) — the act ordering is a recommended
 * path with progress markers, not a gate. Completion state derives from the
 * rd_progress localStorage record written by recordCompletion() in app.js.
 */
;(function (RD) {
  'use strict';

  RD.CAMPAIGNS = RD.CAMPAIGNS || {};

  RD.CAMPAIGNS.rbmk = {
    id: 'rbmk',
    title: 'RBMK — The Other Path',
    tagline: 'The reactor that answered every question differently — and the night the answers came due.',
    acts: [
      { id: 'act1', title: 'Act I — The Other Machine', missions: [
        { kind: 'scenario', id: 'rbmk_tour', teaches: 'Pressure tubes, graphite, boiling channels — and the coefficient that points the wrong way.' },
        { kind: 'procedure', id: 'rbmk_startup', teaches: 'Approach to criticality — a familiar skill on an unfamiliar machine.' },
        { kind: 'scenario', id: 'rbmk_void', teaches: 'Cut the water, watch power RISE: the positive void coefficient, felt by hand.' },
      ] },
      { id: 'act2', title: 'Act II — The Knife\'s Edge', missions: [
        { kind: 'scenario', id: 'rbmk_ar', teaches: 'The Automatic Regulator: the rods that hold power for you — and what taking manual control means.' },
        { kind: 'procedure', id: 'rbmk_raise_power', teaches: 'Raise power the RBMK way — by reducing coolant flow.' },
        { kind: 'procedure', id: 'rbmk_mcp_trip', teaches: 'Losing a main circulation pump — the wrong-way physics under stress.' },
        { kind: 'procedure', id: 'rbmk_shutdown', teaches: 'A normal AZ-5 shutdown — the button, used the way it was meant.' },
      ] },
      { id: 'act3', title: 'Act III — 1986', missions: [
        { kind: 'scenario', id: 'rbmk_chernobyl', teaches: 'April 26, 01:23:40. Thirteen seconds of physics, six hours of decisions.' },
        { kind: 'scenario', id: 'rbmk_az5_fixed', teaches: 'The rebuilt machine: same trap, same button — you have seconds to prove the fix.' },
      ] },
    ],
    bonus: [],
  };

  RD.CAMPAIGNS.bwr = {
    id: 'bwr',
    title: 'BWR — One Loop',
    tagline: 'Boil it in the core, drive it with the pumps, defend one water line — through the longest night in nuclear history.',
    acts: [
      { id: 'act1', title: 'Act I — One Loop', missions: [
        { kind: 'scenario', id: 'bwr_tour', teaches: 'The direct cycle: radioactive steam, honest bubbles, and a level gauge that rules everything.' },
        { kind: 'procedure', id: 'bwr_startup', teaches: 'Approach to criticality, BWR style.' },
        { kind: 'scenario', id: 'bwr_recirc', teaches: 'Drive a gigawatt with pump speed — the flow throttle only a BWR has.' },
      ] },
      { id: 'act2', title: 'Act II — The Craft', missions: [
        { kind: 'procedure', id: 'bwr_raise_power', teaches: 'Power ascension on recirculation flow.' },
        { kind: 'scenario', id: 'bwr_isolation', teaches: 'MSIV slam at full power — and the level gauge\'s famous lie (shrink).' },
        { kind: 'procedure', id: 'bwr_shutdown', teaches: 'Normal shutdown; decay heat and the steam-driven systems.' },
      ] },
      { id: 'act3', title: 'Act III — 2011', missions: [
        { kind: 'scenario', id: 'bwr_fukushima', teaches: 'March 11: the accident of SUPPORT. One decision — the isolation condenser — buys hours.' },
        { kind: 'scenario', id: 'bwr_qualify', teaches: 'Final exam: a precision power maneuver on the pumps. No backstop, no hints.' },
      ] },
    ],
    bonus: [],
  };

})(globalThis.RD || (globalThis.RD = {}));
