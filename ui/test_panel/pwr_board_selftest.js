/* pwr_board_selftest.js — the board driver's acceptance checks, run by board_check.html. They used to sit inside
 * pwr_board_wiring.js, where every player downloaded them. The driver hands over its module scope as `__dev()`. */
(function () {
  'use strict';
  var RD = window.RD;
  RD.PwrBoardDriver.selfTest = function (ck, svc, sent) {
    var dev = RD.PwrBoardDriver.__dev();
    var { BD_OK, BD_WARN, BUTTONS, COMPPROPS, CONTROL_LABEL_MAP, DOC_PATCHES, EXTRA_ITEMS, ITEM_CHANNEL,
      NIS_IDLE_COLOR, NIS_TRIP_COLOR, NUMBERS, PIPE_TEMP, SR_HANDOFF_COLOR, SR_NORMAL_COLOR, TILE_BANDS, VALUES,
      feedStatus, liveNoteFor, rodDriving, rodDrivingSpeed, surAlarmDpm, surBlockDpm } = dev;
    var s = svc.assembleSnapshot();
    ck('driver: value map covers all value items', (function () {
      var miss = [];
      (window.RD_PWR_BOARD_DOC.items || []).forEach(function (it) {
        // `readout` is a labelled value (see buildReadout) and is driven through VALUES
        // exactly like `value`, so it has to be covered by the same assertion.
        if ((it.kind === 'value' || it.kind === 'readout') && !VALUES[it.id]) miss.push(it.id);
      });
      return miss.length === 0 ? true : miss.join(',');
    })() === true);
    // PIPE_TEMP is keyed by PIPE id, and a pipe id changes whenever its run is re-drawn
    // in the diagram builder. An orphaned key fails silently — the pipe just goes back to
    // its authored temp — which is exactly what happened to 12 of them in the V2 export.
    ck('driver: every PIPE_TEMP key is a live pipe id', (function () {
      var live = {};
      (window.RD_PWR_BOARD_DOC.pipes || []).forEach(function (p) { live[p.id] = 1; });
      var miss = Object.keys(PIPE_TEMP).filter(function (k) { return !live[k]; });
      return miss.length === 0 ? true : miss.join(',');
    })() === true);
    // ---- live channel status for the scanner (#214) ------------------------------------
    // ITEM_CHANNEL is keyed by diagram item id, the same fragile contract as PIPE_TEMP
    // above: an item the owner deletes or re-draws leaves an orphan key that fails
    // SILENTLY — the control simply stops reporting its channel, which looks exactly
    // like a channel with nothing to say.
    ck('driver: every ITEM_CHANNEL key is a live item id', (function () {
      var live = {};
      (window.RD_PWR_BOARD_DOC.items || []).forEach(function (it) { live[it.id] = 1; });
      (EXTRA_ITEMS || []).forEach(function (it) { live[it.id] = 1; });
      var miss = Object.keys(ITEM_CHANNEL).filter(function (k) { return !live[k]; });
      return miss.length === 0 ? true : miss.join(',');
    })() === true);
    // …and every channel it names is a real channel, or the control reports nothing
    // while looking perfectly wired.
    ck('driver: every ITEM_CHANNEL target is a live channel', (function () {
      var have = {};
      ((s.automation && s.automation.channels) || []).forEach(function (c) { have[c.id] = 1; });
      // PWR2 runs its feed controller in the engine and publishes `feed_coupled` in place of a channel.
      if (s.control_state && s.control_state.feed_coupled !== undefined) have.feed_sg = 1;
      var miss = Object.keys(ITEM_CHANNEL).filter(function (k) { return !have[ITEM_CHANNEL[k]]; });
      return miss.length === 0 ? true : miss.join(',');
    })() === true);
    // The note that MATTERS belongs to a channel that has just stood itself down —
    // 'off — main feedwater isolated (AFW has the SGs)' is the only account of why the
    // AUTO lamp went dark. The deleted Automate-tab line guarded on `engaged && note`,
    // which would have hidden precisely that case; this pins the disengaged branch.
    ck('driver: liveNote reports a DISENGAGED channel, not just an engaged one', (function () {
      var fake = { automation: { channels: [
        { id: 'feed_sg', engaged: false, note: 'off — main feedwater isolated (AFW has the SGs)' } ] } };
      var r = liveNoteFor('imrsgjmrjfg', fake);
      return r && r.text === 'MANUAL — off — main feedwater isolated (AFW has the SGs)'
        ? true : JSON.stringify(r);
    })() === true);
    ck('driver: liveNote is null for an item that owns no channel', liveNoteFor('imrppeh5hkb', s) === null);
    // ---- the SCRAM button's RESET half (#75) --------------------------------------------
    // The button drew "PRESS TO RESET" from the day it was built while onScramReset was an
    // empty stub, so an operator pressed it and nothing happened at all — no reset, no
    // refusal, no message. Nothing anywhere caught that, because a handler that does
    // nothing looks exactly like a handler that works. This pin is the one that would have.
    ck('driver: the SCRAM reset actually sends reset_rps', (function () {
      var sent = [], ctx = dev.ctx, saved = ctx.cmd;
      ctx.cmd = function (c) { sent.push(c && c.action); };
      try { RD.PwrBoardDriver.onScramReset({}); } finally { ctx.cmd = saved; }
      return sent.length === 1 && sent[0] === 'reset_rps' ? true : JSON.stringify(sent);
    })() === true);
    // The caption is read off the kernel's permissive, never re-derived here. Three
    // states, and the blocked ones must say WHICH condition — "RESET BLOCKED" alone
    // tells the operator nothing they cannot already see.
    function srn(rpsState) { return RD.PwrBoardDriver.scramResetNote({ rps_state: rpsState }); }
    ck('driver: no reset caption on an unscrammed plant', srn({ scrammed: false }) === null);
    ck('driver: caption invites the reset when the permissive is satisfied', (function () {
      var n = srn({ scrammed: true, reset_permitted: true, reset_block: null });
      return n && n.ready === true && n.text === 'PRESS TO RESET' ? true : JSON.stringify(n);
    })() === true);
    ck('driver: caption names the condition holding the reset off', (function () {
      var a = srn({ scrammed: true, reset_block: { reason: 'RODS_NOT_INSERTED' } });
      var b = srn({ scrammed: true, reset_block: { reason: 'TRIP_SIGNAL_PRESENT' } });
      return a && a.ready === false && a.text === 'RODS NOT AT BOTTOM' &&
             b && b.ready === false && b.text === 'TRIP SIGNAL STANDING'
        ? true : JSON.stringify([a, b]);
    })() === true);
    // An unrecognised code must degrade to plain English, not render a raw enum at the
    // operator — the kernel may grow a reason this map has not learned yet.
    ck('driver: an unknown reset-block code falls back rather than leaking the enum', (function () {
      var n = srn({ scrammed: true, reset_block: { reason: 'SOMETHING_NEW' } });
      return n && n.ready === false && n.text === 'RESET BLOCKED' ? true : JSON.stringify(n);
    })() === true);
    // ---- the SG FEED corner status word (#214) -----------------------------------------
    // Switched on CODES, never on the note's English. These pin the mapping, including
    // the one that matters most: SAT reads AUTO on the lamp while the controller has no
    // authority left, so a green HOLDING there would be the board vouching for a
    // controller that has stopped controlling (#210).
    function fs(engaged, standDown, saturated, pumpPct, condFlow) {
      return feedStatus({ automation: { channels: [ { id: 'feed_sg', engaged: engaged,
                            stand_down: standDown || null, saturated: saturated || null } ] },
                          control_state: { feed_pump_speed_pct: pumpPct == null ? 100 : pumpPct },
                          instruments: { condensate_flow: condFlow == null ? 1.0 : condFlow } });
    }
    ck('driver: feed status HOLDING when engaged and off the rails', fs(true).text === 'HOLDING', fs(true).text);
    ck('driver: feed status is GREEN only when holding',
      fs(true).color === BD_OK && fs(true, null, 'hi').color === BD_WARN &&
      fs(false, 'condition').color === BD_WARN);
    ck('driver: feed status SAT HI / SAT LO at a rail while still ENGAGED',
      fs(true, null, 'hi').text === 'SAT HI' && fs(true, null, 'lo').text === 'SAT LO',
      fs(true, null, 'hi').text + '/' + fs(true, null, 'lo').text);
    ck('driver: feed status ISOLATED on a plant-condition stand-down',
      fs(false, 'condition').text === 'ISOLATED', fs(false, 'condition').text);
    ck('driver: feed status MANUAL when the operator has it and the pump is running',
      fs(false, 'manual', null, 100).text === 'MANUAL', fs(false, 'manual', null, 100).text);
    ck('driver: feed status OFF, not MANUAL, when the pump is actually stopped',
      fs(false, null, null, 0).text === 'OFF', fs(false, null, null, 0).text);
    // #358: the delivery predicate. NO FLOW is the engaged case where the channel is
    // commanding real speed and measured MAIN feed (condensate_flow — not fw_flow,
    // which AFW would mask) delivers nothing: the ten silent blackout minutes where
    // the lamp read AUTO, the corner read HOLDING and the gpm box climbed 238 → 794
    // against delivery of 1e-129.
    ck('driver: feed status NO FLOW — commanding real speed, main feed delivering nothing (#358)',
      fs(true, null, null, 100, 0.0).text === 'NO FLOW', fs(true, null, null, 100, 0.0).text);
    ck('driver: NO FLOW outranks SAT HI — a dead train is sharper than a railed controller',
      fs(true, null, 'hi', 120, 0.0).text === 'NO FLOW', fs(true, null, 'hi', 120, 0.0).text);
    ck('driver: healthy delivery under the same command still reads HOLDING',
      fs(true, null, null, 100, 1.0).text === 'HOLDING', fs(true, null, null, 100, 1.0).text);
    ck('driver: a commanded-zero pump is not NO FLOW — no demand, nothing undelivered',
      fs(true, null, null, 0, 0.0).text === 'HOLDING', fs(true, null, null, 0, 0.0).text);
    // The shape the plant publishes: no feed_sg channel, `feed_pump_speed_pct` is DELIVERED.
    function fs2(asked, can, cond, auto, iso) {
      return feedStatus({ automation: { channels: [] }, instruments: { condensate_flow: cond },
        control_state: { feed_coupled: auto !== false, mfw_isolated: iso === true, feed_asked_pct: asked,
                         feed_demand_pct: can, feed_pump_speed_pct: cond * 100 } }).text;
    }
    ck('driver: NO FLOW on the plant\'s own fields — asked 120 %, pumps dead, nothing delivered (#358)',
      fs2(120, 0, 0.0) === 'NO FLOW', fs2(120, 0, 0.0));
    ck('driver: a pump spinning up, an idle controller and an isolated train are none of them NO FLOW',
      fs2(18, 18, 0.004) === 'HOLDING' && fs2(0, 0, 0.0) === 'HOLDING' && fs2(0, 0, 0.0, true, true) === 'ISOLATED',
      [fs2(18, 18, 0.004), fs2(0, 0, 0.0), fs2(0, 0, 0.0, true, true)].join('/'));
    // The number-box half: the gpm DEMAND box goes amber on the same predicate, in
    // every mode including MANUAL (the LOOP case — corner reads ISOLATED while the
    // box still shows the 355 gpm the operator last had).
    ck('driver: numberWarn marks the gpm box amber on the predicate, and only then (#358)', (function () {
      var item = { id: 'imro8xhy2me' };
      function sn(pct, cond) {
        return { automation: { channels: [{ id: 'feed_sg', engaged: false, stand_down: 'condition' }] },
                 control_state: { feed_pump_speed_pct: pct }, instruments: { condensate_flow: cond } };
      }
      return RD.PwrBoardDriver.numberWarn(item, sn(35.5, 0.0)) === BD_WARN &&
             RD.PwrBoardDriver.numberWarn(item, sn(35.5, 0.5)) == null &&
             RD.PwrBoardDriver.numberWarn({ id: 'imro8rmka2y' }, sn(35.5, 0.0)) == null
        ? true : 'predicate/scoping mismatch';
    })() === true);
    // The corner only exists because the card title was shortened. If a re-export or an
    // owner edit restores the long title, the status word overlaps it — silently, since
    // both still render. Pin the patch that makes the room.
    ck('driver: DOC_PATCHES shortened the SG FEED card title', (function () {
      var it = (window.RD_PWR_BOARD_DOC.items || []).filter(function (x) { return x.id === 'imrqxsodu5j'; })[0];
      return it && it.title === 'SG FEED' ? true : (it ? it.title : 'card missing');
    })() === true);
    // ---- the IN-OUT lamps and rod speed indication (#306) --------------------------------
    // The nine ROD STATUS WORD checks that stood here went with the word itself on
    // 2026-08-03 (owner: redundant against these lamps). They are NOT re-homed onto
    // anything: each state they covered is asserted where it actually lives now — the ROD
    // AUTO lamp, the ROD LIMIT annunciators in `run_m4`, the OTΔT/OPΔT rod stops in
    // `run_otdt`, and the interlock refusals in `run_m4`. Re-adding a driver check here
    // for a thing the board no longer draws would be a test with no subject.
    //
    // What survives is the pair that is genuinely load-bearing, and the SCRAM one is the
    // reason: the lamps are now the ONLY indication of automatic rod motion, so the
    // failure mode they guard got more consequential, not less.
    // The IN-OUT lamps. A SCRAM must leave them DARK: the rods fall on gravity with the
    // drive de-energized, and a lit IN lamp there would say the drive is running when it
    // has just been dropped. This is the check that fails if someone "simplifies"
    // rodDriving to `g.moving && g.direction === dir`.
    function rd(opts, dir) {
      return rodDriving({ control_state: { rod_groups: [{ id: 'control_rods',
        moving: !!opts.moving, direction: opts.direction || 0, scrammed: !!opts.scrammed }] } }, dir);
    }
    ck('driver: IN-OUT lamps follow the commanded direction',
      rd({ moving: true, direction: -1 }, -1) === true && rd({ moving: true, direction: -1 }, 1) === false &&
      rd({ moving: true, direction: 1 }, 1) === true);
    ck('driver: IN-OUT lamps stay DARK on a scram — gravity is not a drive demand',
      rd({ moving: true, direction: -1, scrammed: true }, -1) === false);
    ck('driver: rod speed indication reports the DRIVE speed, and nothing while stopped',
      (function () {
        function sp(o) { return rodDrivingSpeed({ control_state: { rod_groups: [{ id: 'control_rods',
          moving: !!o.moving, scrammed: !!o.scrammed, speed: o.speed }] } }); }
        return sp({ moving: true, speed: 'fast' }) === 'fast' &&
               sp({ moving: false, speed: 'fast' }) === null &&
               sp({ moving: true, scrammed: true, speed: 'fast' }) === null;
      })());
    // The corner only exists because the card title was shortened — same trap as SG FEED.
    // MEASURED: at the authored 'REACTOR/ROD CONTROL' (161 px in a 195 px card) the widest
    // status word overlaps the title by 34 px and BOTH still render, so nothing else fails.
    ck('driver: DOC_PATCHES shortened the ROD CONTROL card title', (function () {
      var it = (window.RD_PWR_BOARD_DOC.items || []).filter(function (x) { return x.id === 'ims14ylw4az'; })[0];
      return it && it.title === 'ROD CONTROL' ? true : (it ? it.title : 'card missing');
    })() === true);
    // The bottom of the rod card is evenly spaced by a patch, so a re-export silently
    // un-spaces it (owner, 2026-08-02). Pin the RELATIONSHIP, not the numbers: the three
    // gaps below INSERT — to the speed row, to the AUTO row, and to the card's bottom edge —
    // must stay within a pixel of each other. That survives any of the five items moving
    // and states the thing that was actually asked for. As authored the first gap is 0 and
    // the last is 10, so this fails on the shipped board_data without the patch.
    ck('driver: the rod card bottom is evenly spaced (gaps equal within 1 px)', (function () {
      function it(id) { return (window.RD_PWR_BOARD_DOC.items || []).filter(function (x) { return x.id === id; })[0]; }
      var card = it('ims14ylw4az'), ins = it('imrpk79mwng');
      var spd = ['imrpk8169ds', 'imrpk8grvcz', 'imrpk8kjsjs'].map(it);
      /* 1/M PLOT sits where ROD AUTO used to (#598 items 9/10) — the row is still two
       * buttons and this check still states the thing that was asked for, against the ids
       * actually on the card. Naming the departed id here would have failed as "item
       * missing" and read like a layout regression. */
      var aut = ['bdOneOverM', 'imrsk4xz2dm'].map(it);
      if (!card || !ins || spd.concat(aut).some(function (r) { return !r; })) return 'item missing';
      function level(row, name) {
        return row.every(function (r) { return r.top === row[0].top; }) ? null
          : name + ' not level: ' + row.map(function (r) { return r.top; }).join('/');
      }
      var bad = level(spd, 'speed row') || level(aut, 'auto row');
      if (bad) return bad;
      var g1 = spd[0].top - (ins.top + ins.height);
      var g2 = aut[0].top - (spd[0].top + spd[0].height);
      var g3 = (card.top + card.height) - (aut[0].top + aut[0].height);
      var lo = Math.min(g1, g2, g3), hi = Math.max(g1, g2, g3);
      return (hi - lo) <= 1 ? true : 'gaps ' + g1 + '/' + g2 + '/' + g3;
    })() === true);
    /* THE NIS CARD ROWS (owner, 2026-09-05 — see the DOC_PATCHES block). Three row-pairs,
     * each pair level, 5 px gutters throughout, filling the card's content band from its
     * 220 top to 5 px above the card bottom. Reads the patched doc, so it fails on the shipped
     * pwr_board_data.js without the patches (gutters 5/30/5) — INJECTION-VERIFIED 2026-09-05:
     * moving row 3 to 345/65 (a 10 px gutter) reddened exactly this check, 1 of 242 — and it
     * would fail again if a re-export or a neighbour's nudge reopened the hole. */
    ck('driver: the NIS card rows are level pairs with uniform 5 px gutters and no hole', (function () {
      function it(id) { return (window.RD_PWR_BOARD_DOC.items || []).filter(function (x) { return x.id === id; })[0]; }
      var card = it('ims175lciah');
      var rows = [['ims175ay22g', 'ims175yp3k8'], ['ims176nions', 'ims176t4e8s'], ['ims2hvqbvee', 'ims2hvv0wgo']].map(function (p) { return p.map(it); });
      if (!card || rows.some(function (r) { return r.some(function (x) { return !x; }); })) return 'item missing';
      for (var i = 0; i < rows.length; i++) {
        if (rows[i][0].top !== rows[i][1].top || rows[i][0].height !== rows[i][1].height)
          return 'row ' + (i + 1) + ' not level: ' + rows[i].map(function (r) { return r.top + '+' + r.height; }).join(' / ');
      }
      var gaps = [rows[1][0].top - (rows[0][0].top + rows[0][0].height),
                  rows[2][0].top - (rows[1][0].top + rows[1][0].height),
                  (card.top + card.height) - (rows[2][0].top + rows[2][0].height)];
      if (gaps.some(function (g) { return g !== 5; })) return 'gutters ' + gaps.join('/');
      // and every caption/value sits inside its own box (the re-layout moved all twelve)
      var inside = [['ims175ay22g', 'imrsho1qu6t', 'imro6qpci2d'], ['ims175yp3k8', 'imrshos9w20', 'imro6qsncb9'],
                    ['ims176nions', 'imrshofh36b', 'imro6qutiht'], ['ims176t4e8s', 'imrshosegml', 'imro6rctcgm'],
                    ['ims2hvqbvee', 'ims15i4eyhf', 'ims2hnpzc1t', 'imrpk4pjcpd'], ['ims2hvv0wgo', 'ims15i60dd8', 'ims2hnyt0jk', 'imrpnzfsfcx']];
      for (var j = 0; j < inside.length; j++) {
        var box = it(inside[j][0]);
        for (var k = 1; k < inside[j].length; k++) {
          var el = it(inside[j][k]);
          if (!el) return inside[j][k] + ' missing';
          if (el.top < box.top || el.top > box.top + box.height - 15) return inside[j][k] + ' top ' + el.top + ' outside box ' + box.top + '..' + (box.top + box.height);
        }
      }
      return true;
    })() === true);
    // ---- the board's AUTO colour convention (2026-08-01) --------------------------------
    // `buildButton` uses the authored item colour AS the lit colour, so an off-convention
    // author value is invisible until the control is engaged. The ROD AUTO half of this pair
    // retired with the button (#598 items 9/10) — it pinned one item's colour, and the item
    // is gone. THE CONVENTION CHECK BELOW IS THE ONE THAT MATTERED and is untouched: it
    // quantifies over EVERY AUTO button, so a re-export that authors any of them pale still
    // fails here instead of shipping a board with two meanings for "green".
    ck('driver: every AUTO button on the board shares that green', (function () {
      var bad = (window.RD_PWR_BOARD_DOC.items || []).filter(function (x) {
        return x.kind === 'button' && /\bAUTO\b/.test(String(x.label || '')) && x.color !== '#5aad7c';
      }).map(function (x) { return x.id + '=' + x.color; });
      return bad.length ? bad.join(',') : true;
    })() === true);
    // ---- tile red edges are the running plant's ARMED trip lines (#267, #270, #556, #916) --------
    // `rps_state.trip_setpoints` is the only source: a side with no armed row draws no red.
    function tileProps(id, rows, extra) {
      var t = { instruments: { plant_mode: 1 }, control_state: {}, true_state: { plant_mode: 1 }, metadata: { sim_time: 100 },
                rps_state: { trip_blocks: {}, scrammed: false, trip_setpoints: rows,
                             trip_block_status: { pr_low_setpoint: { permissive_pct: 8 } } } };
      for (var k in extra) t[k] = extra[k];
      return COMPPROPS[id](t);
    }
    function trip(id, instrument, direction, setpoint, armed) {
      return { id: id, instrument: instrument, direction: direction, setpoint: setpoint, armed: armed };
    }
    var PLO = trip('hi_flux_lo', 'power_range', 'high', 35, true), PHI = trip('hi_flux_hi', 'power_range', 'high', 115, true);
    var pArmed = tileProps('imrzl4b7g9m', [PLO, PHI]),
        pBlocked = tileProps('imrzl4b7g9m', [Object.assign({}, PLO, { armed: false }), PHI]),
        pBare = tileProps('imrzl4b7g9m', [], { rps_state: undefined });
    // Armed (every startup): green to P-10, amber to the 35 % trip, and the window closes down so
    // the low-power ascent is legible on a linear meter.
    ck('driver: power tile draws the armed low trip, the P-10 window, its own scale and the note',
      pArmed.tripHi === 35 && pArmed.alarmHi === 8 && pArmed.normHi === 8 && Math.round(pArmed.max) === 38 &&
      pArmed.note === 'TRIP 35%', JSON.stringify([pArmed.tripHi, pArmed.alarmHi, pArmed.normHi, pArmed.max, pArmed.note]));
    ck('driver: power tile goes to the 115 % trip, and drops the note, when the low one is blocked',
      pBlocked.tripHi === 115 && pBlocked.alarmHi === 108 && pBlocked.normHi === 100 && pBlocked.note === '',
      JSON.stringify([pBlocked.tripHi, pBlocked.alarmHi, pBlocked.normHi, pBlocked.note]));
    ck('driver: power tile draws no red at all with no trip lines published',
      pBare.tripHi === 130 && pBare.note === '', pBare.tripHi + '/' + JSON.stringify(pBare.note));

    // ---- pressure tile follows the ARMED low trip (#270) -------------------------------
    // MEASURED at `cold_shutdown` before the fix, with the plant correctly holding 363 psi:
    // the marker sat at −192.6 % of scale and `normLo` clamped to 2149 while `normHi` tracked
    // the setpoint at 413 — an INVERTED band, so a correct reading painted TRIP RED.
    var tCold = tileProps('ims2immk7ks', [], { instruments: { plant_mode: 5 }, true_state: { plant_mode: 5 } });   // the board reads the instrument (#923 review)
    ck('driver: Tavg tile is green up to 200 F in Mode 5 (it read amber: the LO TAVG edge clamped the band away)',
      tCold.alarmLo === 50 && tCold.normLo === 50 && tCold.normHi === 200, JSON.stringify([tCold.alarmLo, tCold.normLo, tCold.normHi]));
    function pressTile(spMPa, lowArmed) {
      return tileProps('ims2immsvn6', lowArmed === null ? undefined : [
        trip('hi_pzr_press', 'primary_pressure', 'high', 16.203, true), trip('lo_pzr_press', 'primary_pressure', 'low', 12.238, lowArmed)
      ], { control_state: { pressure_setpoint: spMPa } });
    }
    var qCold = pressTile(2.5, false);
    var qHeat = pressTile(15.41, false);   // setpoint at NOP, still blocked
    var qHot = pressTile(15.41, true);
    var qBare = pressTile(15.41, null);
    // Cold: no armed low boundary, so the low regions collapse and the NORMAL band is the
    // live control band — not the at-power one clamped on top of it.
    ck('driver: pressure tile collapses the low trip band when P-11 has blocked it',
      qCold.tripLo === 0 && qCold.alarmLo === 0, 'tripLo ' + qCold.tripLo + ', alarmLo ' + qCold.alarmLo);
    ck('driver: pressure tile shows the COLD control band, not the at-power one',
      qCold.normLo === 333 && qCold.normHi === 413, qCold.normLo + '..' + qCold.normHi + ' psi');
    ck('driver: pressure tile puts a Mode 5 plant on scale', Math.round(qCold.max) === 475,
      'window ' + qCold.min.toFixed(0) + '..' + qCold.max.toFixed(0) + ' psi (363 psi reads ' +
      (100 * (363 - qCold.min) / (qCold.max - qCold.min)).toFixed(0) + ' %)');
    // `ok`, not `trip`: bypassed-for-the-mode is a status indication, and the low pressure
    // alarms already reclassify to `status` priority in cold modes.
    ck('driver: pressure tile says the low trip is blocked, in the status colour',
      qCold.note === 'LO TRIP BLKD' && qCold.noteKind === 'ok', JSON.stringify(qCold.note) + '/' + qCold.noteKind);
    // Mid-heatup: the setpoint is at NOP but P-11 is not satisfied yet, so the reading must
    // still be on scale — this is the case a setpoint-keyed window would have got wrong.
    ck('driver: pressure tile keeps a depressurized plant on scale after the setpoint goes to NOP',
      qHeat.min === 0 && Math.round(qHeat.max) === 2628, 'window ' + qHeat.min + '..' + qHeat.max.toFixed(0));
    // Armed (at power, and through a LOCA — measured, the trips never block on the way down):
    // authored bands, red intact, no note. Pegged low IN RED is the correct LOCA reading.
    ck('driver: pressure tile keeps its red band while the low trip is ARMED',
      Math.round(qHot.tripLo) === 1775 && Math.round(qHot.tripHi) === 2350 && Math.round(qHot.alarmLo) === 2149 && qHot.note === '',
      qHot.tripLo.toFixed(0) + '/' + qHot.alarmLo.toFixed(0) + '/' + JSON.stringify(qHot.note));
    ck('driver: pressure tile draws no red, and claims no block, with no trip lines published',
      qBare.tripLo === 0 && qBare.note === '',
      qBare.tripLo.toFixed(0) + '/' + JSON.stringify(qBare.note));
    var HI87 = trip('hi_pzr_level', 'pzr_level', 'high', 87, true);
    var zArmed = tileProps('ims2immon9z', [HI87]), zBelowP7 = tileProps('ims2immon9z', [Object.assign({}, HI87, { armed: false })]);
    ck('driver: pzr level tile draws the armed 87 % trip and no low one; below P-7, neither',
      zArmed.tripHi === 87 && zArmed.tripLo === 0 && zBelowP7.tripHi === 100 && zBelowP7.tripLo === 0,
      JSON.stringify([zArmed.tripHi, zArmed.tripLo, zBelowP7.tripHi, zBelowP7.tripLo]));
    // ---- NIS readouts show their thresholds (#271) --------------------------------------
    // The startup net is P-10 (10 %) < IR high (~20 %) < PR low setpoint (25 %). #267 made the
    // PR rung visible; these are the other two. Before this, SR went amber at its handoff
    // caution and NOTHING marked either trip — so on the channel whose whole job is to catch a
    // missed block, the caution and the scram looked identical, and IR looked like nothing.
    /* `ils` is the LIVE interlock list the kernel publishes (#572) — the SUR readout's block
     * band is drawn from it and from nothing else, so a plant without the interlock must be
     * expressible here. Defaults to EMPTY, which is PWR2's real state. */
    function nis(id, ins, blocks, ils) {
      return RD.PwrBoardDriver.valueFor({ id: id }, {
        instruments: Object.assign({ plant_mode: 2 }, ins), control_state: {}, true_state: { plant_mode: 2 },
        interlocks: ils || [],
        metadata: { sim_time: 10 }, rps_state: { trip_blocks: blocks || {}, scrammed: false }
      });
    }
    ck('driver: SR readout goes RED at its 1e5 cps trip, not just amber at the caution',
      nis('imro6qutiht', { source_range: 1.2e5, sr_energized: true }).color === NIS_TRIP_COLOR &&
      nis('imro6qutiht', { source_range: 6e4, sr_energized: true }).color === SR_HANDOFF_COLOR,
      'trip ' + nis('imro6qutiht', { source_range: 1.2e5, sr_energized: true }).color +
      ', caution ' + nis('imro6qutiht', { source_range: 6e4, sr_energized: true }).color);
    // `sr_high` is condition: 'sr_energized' — after the handoff there is no live limit here.
    ck('driver: SR readout goes neutral once the detector is secured',
      nis('imro6qutiht', { source_range: 6e4, sr_energized: false }).color === NIS_IDLE_COLOR,
      nis('imro6qutiht', { source_range: 6e4, sr_energized: false }).color);
    /* #757: a secured channel must not draw the log instrument's range-floor reading as a
     * live count. `source_range: 1` here is exactly what `pwr_instruments.js` publishes for
     * a de-energized SR (`Math.max(trueVal, spec.range[0])`, floor 1 cps) — MEASURED live on
     * `hot_full_power`: before this fix the tile drew "1.0e0 cps", after it draws "—". A
     * `dead`-instrument FAILURE (any channel, `sr_energized` unaffected) still shows its
     * floor — that is the taught HR1 deception, not this defect, so it is deliberately not
     * asserted here. */
    ck('driver: SR readout blanks the fabricated floor reading once secured (#757)',
      nis('imro6qutiht', { source_range: 1, sr_energized: false }).text === '—' &&
      nis('imro6qutiht', { source_range: 1, sr_energized: false }).unit === '',
      'text ' + JSON.stringify(nis('imro6qutiht', { source_range: 1, sr_energized: false }).text) +
      ', unit ' + JSON.stringify(nis('imro6qutiht', { source_range: 1, sr_energized: false }).unit));
    ck('driver: IR readout marks its trip and warns within half a decade',
      nis('imro6rctcgm', { intermediate_range: 2e-3 }).color === NIS_TRIP_COLOR &&
      nis('imro6rctcgm', { intermediate_range: 8e-4 }).color === SR_HANDOFF_COLOR &&
      nis('imro6rctcgm', { intermediate_range: 1e-8 }).color === SR_NORMAL_COLOR,
      [2e-3, 8e-4, 1e-8].map(function (v) { return nis('imro6rctcgm', { intermediate_range: v }).color; }).join(' '));
    // Blocked above P-10 by the startup net's own procedure — colouring a defeated trip would
    // teach the opposite of what the block accomplished.
    ck('driver: IR readout goes neutral once ir_high is blocked',
      nis('imro6rctcgm', { intermediate_range: 2e-3 }, { ir_high: true }).color === NIS_IDLE_COLOR,
      nis('imro6rctcgm', { intermediate_range: 2e-3 }, { ir_high: true }).color);
    // SUR has no trip: red means the ROD WITHDRAWAL BLOCK is on, amber the alarm (1.0). The
    // block band is drawn from the LIVE interlock list and from nothing else (#572).
    var SUR_IL = [{ instrument: 'startup_rate', direction: 'high', setpoint: 1.5,
                    blocks: ['rod_start', 'rod_nudge'], withdrawal_only: true }];
    ck('driver: SUR readout marks the 1.0 alarm and, on a plant that HAS the interlock, its ' +
       'withdrawal block',
      nis('imro6qsncb9', { startup_rate: 0.3 }, null, SUR_IL).color === SR_NORMAL_COLOR &&
      nis('imro6qsncb9', { startup_rate: 1.1 }, null, SUR_IL).color === SR_HANDOFF_COLOR &&
      nis('imro6qsncb9', { startup_rate: 1.6 }, null, SUR_IL).color === NIS_TRIP_COLOR,
      [0.3, 1.1, 1.6].map(function (v) { return nis('imro6qsncb9', { startup_rate: v }, null, SUR_IL).color; }).join(' '));
    // THE #572 CHECK, and the one that would have caught it. PWR2 publishes NO interlocks —
    // its rod stops are flux and delta-T functions inside the engine, and no startup-rate stop
    // exists in the corpus at all. The readout must not promise a block that is not there:
    // measured before the fix, the plant ran to 10.00 DPM (6.7x the band it was painting)
    // across 90 consecutive withdrawals with none refused.
    ck('driver: with NO startup-rate interlock published, SUR never paints the block colour — ' +
       'the band follows the plant, not a module-load table (#572)',
      surBlockDpm({ interlocks: [] }) === null &&
      surBlockDpm({}) === null &&
      nis('imro6qsncb9', { startup_rate: 9.9 }).color === SR_HANDOFF_COLOR,
      'blk ' + surBlockDpm({ interlocks: [] }) + ', 9.9 DPM -> ' +
      nis('imro6qsncb9', { startup_rate: 9.9 }).color);
    // The alarm setpoint still comes from the protection table — a retune must move it.
    ck('driver: the SUR alarm threshold is read from the alarm table, not a literal',
      surAlarmDpm() === 1.0 && surBlockDpm(null) === null,
      surAlarmDpm() + ' / ' + surBlockDpm(null));

    // The clamps in bandsFor are one-sided and CAN cross a moved band over itself.
    ck('driver: no tile can emit an inverted normal band', (function () {
      var bad = [];
      [qCold, qHeat, qHot, qBare, pArmed, pBlocked, pBare].forEach(function (p, i) {
        if (p.normHi < p.normLo) bad.push(i + ':' + p.normLo + '>' + p.normHi);
      });
      return bad.length === 0 ? true : bad.join(',');
    })() === true);
    // Same failure mode for the highlight vocabulary: a dead target silently stops
    // glowing, and the campaign/checklist gates only cover part of the label set.
    ck('driver: every highlight target exists', (function () {
      var live = {};
      (window.RD_PWR_BOARD_DOC.items || []).forEach(function (it) { live[it.id] = 1; });
      ['porv'].forEach(function (k) { live[k] = 1; });   // component singletons
      var miss = [];
      Object.keys(CONTROL_LABEL_MAP).forEach(function (label) {
        if (!live[CONTROL_LABEL_MAP[label]]) miss.push(label + '→' + CONTROL_LABEL_MAP[label]);
      });
      return miss.length === 0 ? true : miss.join(',');
    })() === true);
    // A DOC_PATCHES entry that no longer resolves is a silently-dropped correction: the
    // pipe just goes back to being crooked. Same failure mode as an orphaned PIPE_TEMP key.
    ck('driver: every DOC_PATCHES target resolves', (function () {
      var doc = window.RD_PWR_BOARD_DOC, miss = [];
      var livePipes = {}; (doc.pipes || []).forEach(function (p) { livePipes[p.id] = 1; });
      Object.keys(DOC_PATCHES.pipes).forEach(function (k) { if (!livePipes[k]) miss.push('pipe ' + k); });
      Object.keys(DOC_PATCHES.items).forEach(function (k) {
        var it = (doc.items || []).filter(function (i) { return i.id === k; })[0];
        if (!it) { miss.push('item ' + k); return; }
        Object.keys(DOC_PATCHES.items[k].ports || {}).forEach(function (pid) {
          if (!(it.ports || []).some(function (p) { return p.id === pid; })) miss.push(k + '/' + pid);
        });
      });
      return miss.length === 0 ? true : miss.join(',');
    })() === true);
    ck('driver: every button wired', (function () {
      var miss = [];
      (window.RD_PWR_BOARD_DOC.items || []).forEach(function (it) {
        if (it.kind === 'button' && !BUTTONS[it.id]) miss.push(it.id);
      });
      return miss.length === 0 ? true : miss.join(',');
    })() === true);
    ck('driver: every number wired', (function () {
      var miss = [];
      (window.RD_PWR_BOARD_DOC.items || []).forEach(function (it) {
        if (it.kind === 'number' && !NUMBERS[it.id]) miss.push(it.id);
      });
      return miss.length === 0 ? true : miss.join(',');
    })() === true);
    // Inspection registry (#96). Same silent-failure mode as PIPE_TEMP and the
    // highlight vocabulary: an orphaned key just stops describing anything, and
    // a NEW item nobody wrote copy for reads as its card's summary — which looks
    // deliberate. Assert both directions.
    ck('driver: every inspect key is a live item', (function () {
      var I = RD.PwrBoardInspect;
      if (!I) return 'RD.PwrBoardInspect not loaded';
      var live = {};
      (window.RD_PWR_BOARD_DOC.items || []).forEach(function (it) { live[it.id] = 1; });
      (EXTRA_ITEMS || []).forEach(function (it) { live[it.id] = 1; });   // empty today — see EXTRA_ITEMS
      var miss = I.ids().filter(function (k) { return !live[k] && !/^(pv[A-Z]|pms3)/.test(k); });   // the parts and pipes of the 1.13 board stand in its own layout, not in this list: test/run_inspect.js holds those
      var al = I.aliases();
      Object.keys(al).forEach(function (k) { if (!live[k]) miss.push('alias ' + k); });
      return miss.length === 0 ? true : miss.join(',');
    })() === true);
    ck('driver: every board item inspects to something', (function () {
      var I = RD.PwrBoardInspect;
      if (!I) return 'RD.PwrBoardInspect not loaded';
      var miss = [];
      (window.RD_PWR_BOARD_DOC.items || []).forEach(function (it) {
        if (!I.entry(it.id)) miss.push(it.kind + ':' + it.id);
      });
      return miss.length === 0 ? true : miss.join(',');
    })() === true);
    // Every INTERACTIVE item gets copy of its own: inheriting the card's summary
    // is right for a caption, wrong for a control the player can press.
    ck('driver: every control has its own inspect entry', (function () {
      var I = RD.PwrBoardInspect;
      if (!I) return 'RD.PwrBoardInspect not loaded';
      var miss = [];
      (window.RD_PWR_BOARD_DOC.items || []).forEach(function (it) {
        if (['button', 'number', 'scram'].indexOf(it.kind) < 0) return;
        if (!I.own(it.id)) miss.push(it.kind + ':' + it.id);
      });
      return miss.length === 0 ? true : miss.join(',');
    })() === true);
    ck('driver: control-bearing components wired', (function () {
      var miss = [];
      (window.RD_PWR_BOARD_DOC.items || []).forEach(function (it) {
        if (it.kind !== 'component') return;
        if (!COMPPROPS[it.id] && !COMPPROPS[it.comp === undefined ? '' : it.id]) {
          // singletons keyed by their fixed id
          if (['steamGenerator','turbineGenerator','reactorVessel','pressurizer','porv','condenser','coolingTower'].indexOf(it.id) < 0) miss.push(it.id);
        }
      });
      return miss.length === 0 ? true : miss.join(',');
    })() === true);
  };
})();
