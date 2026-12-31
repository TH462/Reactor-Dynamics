/* nss_reactor_data.js: the shape of the NS Savannah's reactor and rod drives, for the cutaway. Data only.
 * UNIT: inches. x from the center line, z up from the lowest point of the vessel, outside.
 * FIG: measured on SA1 Figure 24 (Babcock & Wilcox, 1960; scans 197, 198, 200), scale set by its printed height of 26 ft 10 1/2 in.
 *   The same scale gives 90 in between the grid plates (SA1 p 56: about 90), 9.7 in from rod to rod (pp 57-58: 9.723) and 66.7 in for
 *   the part of a rod that stands in the core when it is in (p 53: core 66); the 22 in above it is drawn as dark, as on the picture in the ship. Good to about 1 in. EST: no dimensioned source; order of parts from SA4 Figure 14.
 * The cut goes through the middle row of rods, as on the full size picture that hangs in the reactor's place in the ship. */
(function (root) {
  'use strict';
  var RD = root.RD = root.RD || {}, NSS = RD.nss = RD.nss || {};
  /* Seen from above, as the dials on the left wing: NS_SAVANNAH.md 27.1. Row 3 is the cut; rows 2 and 1 stand behind it, rows 4 and 5 are cut away. */
  var MAP = [[null, 'E1', 'C1', 'D1', null], ['D2', 'B1', 'A1', 'B2', 'E2'], ['C2', 'A2', 'X', 'A3', 'C3'], ['E3', 'B3', 'A4', 'B4', 'D3'], [null, 'D4', 'C4', 'E4', null]];
  NSS.reactorShape = {
    MAP: MAP, ROWS: [MAP[2], MAP[1], MAP[0]], ORDER: ['A', 'E', 'D', 'C', 'B', 'X'],            /* pull order: NSS_CUTAWAY_SPEC 4.1 */
    pitch: 9.723, stroke: 58,                                                                    /* SA1 p 57; engine spec 5.3 */
    behind: 9.723 / 3,                                                                           /* EST: how far a row behind is drawn to the right, so that all 13 show */
    vessel: { r: 49, wall: 6.5, head: 6, bottom: 0, top: 316, flangeR: 65, join: 262, flangeLo: 238, flangeHi: 289, spring: 62 },   /* U 7.2; FIG */
    stud: { r: 58, w: 5, lo: 246, hi: 316 },                                                     /* U 7.2: 48 of 5 in; FIG */
    hot: { z: 206, r: 6.5 }, cold: { z: 34.5, r: 6.5 },                                          /* FIG */
    shield: { fixed: [45.7, 73, 187], core: [40, 34, 187] },                                     /* FIG: radius, from, to */
    grid: { lo: 89, hi: 183.5, hiTop: 199 }, core: { lo: 104.5, hi: 171, element: 8.2 },         /* FIG */
    tubes: { lo: 199, hi: 267.5, r: 28 }, plenum: { lo: 34, hi: 87, r: 37 }, snub: { lo: 15, hi: 34 },       /* FIG */
    rod: { tip: 193, lo: 104.5, follower: 45.5, end: 14, w: 7.6 },                               /* FIG, rod all in: top of the upper part, lower end of the absorber, of the follower, of its shaft */
    nozzle: { top: 333, seal: [275, 283] }, mount: { r: 45, lo: 319.5, hi: 322.5, leg: 36 },     /* FIG: the seals under the head, and the 7 ft 6 in flange that carries the drives */
    drive: { seal: 355, platform: 361, carriage: 372, plate: 434, cylinder: 446, flange: 449, motor: 460 }   /* EST, but for the 58 in the carriage travels; the real drives are about 21 1/2 ft high (U 7.2), so the part above the plate is drawn short */
  };
})(typeof globalThis !== 'undefined' ? globalThis : this);
