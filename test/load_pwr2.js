/* load_pwr2.js — the shipped PWR for a Node runner: the reused PWR tables and the pwr2 modules,
 * in ui/shell.html's order, then the control kernel. NOT the instructor or the service: a runner
 * that wants them requires them itself, because run_m5 must run part of its suite without the
 * instructor. Requiring twice is a no-op. */
'use strict';
var path = require('path');
['engines/load_mode', 'engines/pwr/pwr_config', 'layers/control/pwr_control', 'engines/pwr/pwr_instruments']
  .concat(['water', 'vtable', 'geometry', 'core', 'loop', 'kinetics', 'fuel', 'reactor', 'sources', 'sg', 'turbine',
    'relief', 'condenser', 'cvcs', 'eccs', 'afw', 'damage', 'protection', 'pressurizer', 'dumpctl', 'break',
    'containment', 'rhr', 'true_state', 'instruments', 'feedwater', 'engine', 'shell'].map(function (m) { return 'engines/pwr2/pwr2_' + m; }))
  .concat(['layers/control/control_kernel'])
  .forEach(function (f) { require(path.join(__dirname, '..', f + '.js')); });
module.exports = globalThis.RD;
