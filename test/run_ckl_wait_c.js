/* run_ckl_wait_c.js -- run_ckl_wait.js, Heatup, Pressure Control and SG Level. Its header says what is checked. */
var W = require('./run_ckl_wait.js');
W.part(['pwr_heatup', 'pwr_pressure_control', 'pwr_sg_level'], 'run_ckl_wait_c');
