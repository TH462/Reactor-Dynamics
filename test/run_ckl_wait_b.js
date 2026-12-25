/* run_ckl_wait_b.js -- run_ckl_wait.js, Raise Power and Hold Power, and waits of up to five plant-hours before Raise Power 4. Its header says what is checked. */
var W = require('./run_ckl_wait.js');
W.part(['pwr_raise_power', 'pwr_hold_power'], 'run_ckl_wait_b', function () {
  /* MEASURED before (review of 1.12.0-rc1): dark after 80 plant-minutes, and from 180 on never finished: the rods stood at 627 and the card went on asking for WITHDRAW */
  var id = 'pwr_raise_power', st = globalThis.RD.MANUAL_PROCEDURES.pwr2.filter(function (p) { return p.id === id; })[0].steps[2], L = [90, 180, 300], w = W.waits(id, [3], L);
  W.ck('Raise Power 3, left for 90, 180 and 300 plant-minutes: Continue is lit, or the card brings it back', w.steps.length === 1 && !W.bad(w).length, w.steps.map(function (r) { return r.marks.join(', ') + '; dark at ' + r.dark; }).join());
  var was = st.accs.map(function (e) { return e.overtaken; }); st.accs.forEach(function (e) { delete e.overtaken; }); w = W.waits(id, [3], L); st.accs.forEach(function (e, i) { if (was[i]) e.overtaken = was[i]; });
  W.ck('   red when broken: no way on with the rods at the top', W.bad(w).length === 1, w.steps.map(function (r) { return r.marks.join(', '); }).join());
});
