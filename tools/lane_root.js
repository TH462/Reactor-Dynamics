/*
 * tools/lane_root.js — WHERE THE LANES LIVE, in one place.
 *
 * The lanes (Blueprint/LANES.md) are sibling directories under one root:
 *   <root>/Reactor_Dynamics  develop     <root>/RD_workbench  workbench
 *   <root>/RD_backshop       backshop    <root>/RD_Audit      audit (checkout at tree/)
 *
 * Root: $RD_LANE_ROOT if set; else C:/grok_build on Windows (the original box) and ~/dev
 * everywhere else (the Mac, development moved there 2026-11-29 — owner: "i plan to do all
 * development here on this mac from now on"). Every tool that names a lane path reads it from
 * here, so moving the lanes is one edit, not a grep across five tools.
 */
'use strict';
var os = require('os');
var path = require('path');

var ROOT = (process.env.RD_LANE_ROOT ||
  (process.platform === 'win32' ? 'C:/grok_build' : path.join(os.homedir(), 'dev'))).replace(/\\/g, '/');

function lane(name) { return ROOT + '/' + name; }

module.exports = {
  ROOT: ROOT,
  DEVELOP: lane('Reactor_Dynamics'),
  WORKBENCH: lane('RD_workbench'),
  BACKSHOP: lane('RD_backshop'),
  AUDIT: lane('RD_Audit'),
};
