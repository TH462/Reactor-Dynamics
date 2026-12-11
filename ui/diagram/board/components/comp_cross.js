/* comp_cross.js — pipe cross / four-way fitting, ported from the Claude Design project's
 * "Cross.dc.html" (project 6ad9a164, read 2026-07-27). The drawing is comp_tee.js's: A and B on the
 * horizontal run, C (up) and D (down) on the vertical. psize/size sizes the run, branchSize the
 * vertical; a cross is symmetric, so unlike the Tee it has no orientation prop.
 *
 * The V2 board uses exactly one, on the cold-leg header: the pressurizer spray line up (leg C) and
 * the ECCS pump discharge in (leg D).
 */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {};
  RD.BoardComps = RD.BoardComps || {};
  RD.BoardComps['Cross'] = { build: function (cfg, env) {
    var run = cfg.psize || cfg.size || 'medium', branch = cfg.branchSize || 'medium';
    return RD.BoardFitting(cfg, env, [
      { id: 'c', v: [0, -1], size: branch, def: 'out' },
      { id: 'd', v: [0, 1], size: branch, def: 'out' },
      { id: 'a', v: [-1, 0], size: run, def: 'in' },
      { id: 'b', v: [1, 0], size: run, def: 'out' }
    ]);
  } };
})();
