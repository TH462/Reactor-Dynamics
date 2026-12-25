/* RD.BoardCards: a prototype of a calmer desktop board, ?board=cards (owner, 2026-12-24: "a new desktop board with hidden controls for the
 * less used controls"; 2026-12-25: "The fixed panel design is best." and "I was thinking we put a panel behind each system and that's what you
 * click on for the relevant control panel ... It could fit the diagram outline. We could also draw the containment behind the parts in the
 * containment."). Without the parameter nothing here runs.
 *
 * CONTROLS are hidden, never the place of a measurement. Every reading of the plant has its own reserved place on the diagram (TAGS): some
 * always stand there, the rest while their system is open or while they read abnormal. Nothing on the diagram moves when a system opens.
 *
 * It draws no control and decides no rule: after the board's own mount it MOVES the finished tiles into groups, as the phone does
 * (ui/phone_view.js). A reading that stands twice, on the diagram and in the panel, is copied from the one finished tile (src), so the two
 * cannot differ in figure, unit, name or colour. A control that no group names lands in "Other controls" on the Reactor startup card. */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {}, NS = 'http://www.w3.org/2000/svg';
  var which = /[?&]board=cards(?=&|$)/.test(location.search || '');
  var TOP = -6, Y0 = 118, Y1 = 792, small = false, PANEL, BOUNDS, GW;
  /* A small window (1366x768) draws the same diagram at about 0.55: type that is 11 px there is 20 px here. The width such a window has to
   * spare goes to the panel, in two columns. Decided once, when the board is mounted: it never changes by itself. */
  function size() {
    small = window.innerHeight < 860 || window.innerWidth < 1440;
    var pw = small ? 690 : 300;
    PANEL = { x: 1466, y: Y0, w: pw, h: Y1 - Y0 }; BOUNDS = { x: 518, y: TOP - 8, w: 1478 + pw - 518, h: Y1 - TOP + 16 }; GW = (BOUNDS.w - 24 + 5) / 6;
  }
  var GAUGES = ['imrzl4b7g9m', 'ims2immk7ks', 'ims2immxl2s', 'ims2immsvn6', 'ims2immon9z', 'ims2imn1nny'];

  /* One name per reading, wherever it stands: 'long|short', the short one in a small window. */
  var NAME = {
    imrr4fnxhlc: 'Hot leg', imrr4g29a7c: 'Cold leg', imsgteavgid: 'Coolant flow|Pump flow', imsgt6qmdgx: 'Spray', ims5gprvl7n: 'Heaters', ims5gq44zgr: 'Water', imsgt98wjjc: 'Steam temperature|Steam temp', bdSgPress: 'Steam pressure',
    ims3wm0d0bu: 'Steam flow|Steam', imrsgkz4lq0: 'Feed flow|Feed', imrmstovyli: 'Auxiliary feed|Aux. feed', imrmsu1bl4r: 'Pump pressure|Pump', bdTurbRpm: 'Speed', imrppej8ulo: 'Governor', imsgupfprkp: 'Steam to the turbine|Steam to turbine', ims3xp168iy: 'Vacuum',
    imsgti1p0rm: 'Charging', imsgti0gnpf: 'Letdown', bdSealInjection: 'Seal water|Seals', ims3w1cb6jc: 'Injection|Inject', ims3w1lj7n6: 'Pressure|Press.', imrppyp0wfo: 'Pressure', imrpq0n2ujv: 'Water left|Left', bdCtmtPress: 'Pressure',
    imro6qutiht: 'Source range|Source', imro6rctcgm: 'Interm. range|Interm.', imro6qsncb9: 'Startup rate|Startup', ims2jf7fv7m: 'Relief valve|Relief', bdSafetyStatus: 'Safety valves|Safety', imrsgch20pv: 'Relief pipe|Pipe', bdPrtPress: 'Relief tank|Tank',
    imsgunuyvon: 'Steam dump|Dump', bdAdvPct: 'To air', imrqrouhrdr: 'Polisher', '=imrpp99kx2y': 'Valve', '=imrppb3kuav': 'Block valve', '=imrpp2g2m8k': 'Valve', '=imrppxt2aqd': 'Valve', '=temp': 'Temperature', '=fans': 'Cooling fans', '=cspray': 'Water spray',
    imro6qpci2d: 'Core temperature rise|Core temp rise', bdTrefDev: 'Coolant against program|Against program', bdDtMargin: 'Margin to trip', imrppq5r7kw: 'Works from', ims3xw3vue6: 'State', ims3w61jjbi: 'State', imrppztrng1: 'State', bdLetdownStatus: 'State', bdRhrCooldownRate: 'Cooldown rate',
    ims2jva1ff5: 'In the coolant|Coolant', imrppeh5hkb: 'Output', imrzl4b7g9m: 'Reactor power', ims2immk7ks: 'Average coolant temperature|Average coolant', ims2immxl2s: 'Subcooling margin', ims2immsvn6: 'Primary pressure', ims2immon9z: 'Pressurizer level', ims2imn1nny: 'Steam generator level|Steam gen. level'
  };
  function word(x) { var a = x.split('|'); return small && a[1] ? a[1] : a[0]; }
  function nm(id) { return word(NAME[id] || ''); }

  /* A reading's place: [x, y, group, always, line, how]. x, y = its top left ('r' in how: top right). line = [side it leaves from, points], the
   * last point on the part; null = level with the start. how: k the short name, 1 one line, r right-aligned, n no name (it stands inside its part), v a valve or
   * dump that also shows whenever it is open, s a valve that also shows whenever it is not open. */
  var TAGS; function places() { return {
    imrr4fnxhlc: [706, 480, 'primary', 1, ['b', [735, 535]]], imrr4g29a7c: [812, 545, 'primary', 1, ['b', [826, 575]], '1'],
    imsgteavgid: [922, small ? 630 : 632, 'primary', 1, ['t', [958, 606]]],
    bdPrtPress: [895, 307, 'primary', 0, ['t', [915, 282]]], imsgt6qmdgx: [895, small ? 347 : 342, 'primary', 1, ['l', [861, null], [848, 300]]], ims5gq44zgr: [895, small ? 387 : 378, 'primary', 0, ['l', [860, null]]], ims5gprvl7n: [895, small ? 427 : 414, 'primary', 1, ['l', [864, null]]],
    bdSafetyStatus: [small ? 828 : 824, 175, 'primary', 0, ['b', [858, 246]], 'v1'], ims2jf7fv7m: [small ? 840 : 850, small ? 155 : 157, 'primary', 0, ['b', [small ? 949 : 957, null], [945, 214]], 'v1'], imrsgch20pv: [small ? 950 : 960, small ? 227 : 224, 'primary', 0, ['l', [903, null]]],
    imsgt98wjjc: [1090, 271, 'secondary', 1, null, 'rn'], bdSgPress: [1090, 297, 'secondary', 1, null, 'rn'],
    ims3wm0d0bu: [small ? 957 : 982, 186, 'secondary', 1, ['b', [1050, 233]]], bdAdvPct: [1114, small ? 169 : 166, 'secondary', 0, ['l', [1101, null]], 'v'], '=imrpp99kx2y': [1118, small ? 262 : 266, 'secondary', 0, ['t', [1143, 246]], 's'], imsgunuyvon: [1179, 304, 'secondary', 0, ['r', [1190, null]], 'vrk'],
    imrsgkz4lq0: [small ? 1116 : 1118, small ? 345 : 342, 'secondary', 1, ['b', [1150, 394]]], imrqrouhrdr: [1350, 522, 'secondary', 0, ['l', [1316, null]]], imrmstovyli: [1118, small ? 548 : 545, 'secondary', 1, null], imrmsu1bl4r: [1118, small ? 590 : 582, 'secondary', 0, null, '1'],
    imrppej8ulo: [1212, 169, 'turbine', 0, ['b', [1238, 214]]], bdTurbRpm: [1354, 169, 'turbine', 1, ['b', [1364, 226]]], ims3xp168iy: [1370, 440, 'turbine', 1, ['l', [1344, 406]]],
    imsgti1p0rm: [898, small ? 691 : 716, 'inventory', 1, ['l', [881, null]], small ? undefined : '1'], bdSealInjection: [898, small ? 733 : 736, 'inventory', 0, null, '1'], imsgti0gnpf: [1050, small ? 640 : 641, 'inventory', 1, ['l', [1032, null]]], ims3w1cb6jc: [742, small ? 692 : 698, 'inventory', 1, null], ims3w1lj7n6: [742, 736, 'inventory', 0, null],
    imrppyp0wfo: [658, 744, 'inventory', 0, ['r', [688, null]], small ? 'rn' : 'r1'], imrpq0n2ujv: [658, small ? 766 : 765, 'inventory', 0, null, 'r1'],
    imro6qutiht: [540, 746, 'reactor', 0, ['t', [543, 610], [560, 610]]]
  }; }

  /* THE BACKING BEHIND EACH SYSTEM: one outline round its machines and pipes, with one margin and round corners, made from the list of parts in
   * tools/board_card_outlines.js. No two overlap, so a click is never ambiguous; a pipe that crosses runs over a backing. A reading never pushes
   * an outline out: it stands outside it on its line. SYS = where each name stands. */
  var SYS = { primary: [668, 424], secondary: [1056, 124], turbine: [1212, 124], inventory: [1112, 638] };
  /* OUTLINES, written by tools/board_card_outlines.js */
  var OUTLINE = {
    primary: 'M894.9 196.4L905.1 195.6L934.9 195.6L943.3 196.2L948.8 197.7L951.3 199.2L952.9 200.6L954.6 202.9L955.8 205.7L956.6 208.9L957.1 212.4L957.4 223L956.9 232.4L954.6 246.1L954 252.3L954.5 274L954.2 286.7L953.3 292.8L952.3 295.8L951.2 297.7L949.9 299.4L947.7 301.2L945 302.5L942 303.5L935.8 304.3L922.2 304.7L915.8 305.3L909.2 306.7L904.1 308.6L898.6 312.1L894.7 316.2L891.3 321.8L889.2 327.7L888 335.5L887.5 346L887.5 473L887.8 480.7L888.6 486.9L889.9 492.6L891.6 496.9L893.8 500.7L896.6 503.9L899.8 506.7L903.4 509.1L907.6 510.9L911.6 511.9L916.7 512.8L923.2 513.3L952.8 513.3L959.3 512.8L970.5 511.4L979.9 510.9L984 510L990.6 507.1L994.3 505.8L998.6 505.1L1004.1 504.6L1082.9 504.6L1090.4 505.1L1096 506.5L1098.5 508L1099.9 509.5L1101.1 511.3L1102.1 514.1L1102.6 517.3L1102.8 520.7L1102.1 532.7L1101.4 537.9L1100.3 542.8L1095.7 554.2L1094.2 558.7L1093.2 564.7L1091.5 579L1090.2 583.7L1088.3 587.8L1084.4 592.9L1075.4 601.9L1070.9 605.2L1067 606.6L1064.3 606.8L1060.9 606.2L1051.5 602L1046.9 600.6L1042.7 600L1037.3 600L1032.3 600.8L1027.9 602.4L1023.4 604.9L1017.4 609.9L1015 611.5L1012.3 612.8L1008.3 613.8L998 614.5L946 614.5L932.5 614L928.3 613.2L925.4 612.1L923.5 611L921.6 608.9L916.7 599.8L914.9 597.6L912.7 595.8L908.2 593.3L899.1 589.4L894.4 588.1L889.3 587.2L882.8 586.7L874 586.5L773.2 586.7L766.7 587.2L761.7 588.2L757.2 589.7L749.8 593L747.1 593.7L745 593.9L742.2 593.6L739.4 592.8L729.3 588.2L724 586.6L717.1 586L713.7 586.3L710.5 587L707.6 588.1L705.2 589.7L703.7 591.2L702.1 593.6L700.5 597L697.6 605.1L696 612.5L695.5 624L695.8 643.7L696.9 650.6L700.6 662.9L701.2 668.3L701.5 675L701.4 685.9L700.8 692.3L699.5 697L697.1 700.6L694.9 702.4L691.7 704.2L677 709.5L673.1 711.6L670.3 714.8L665.6 724.1L662.2 728.7L659.6 731.1L657.2 732.7L654.6 734.1L650.8 735.3L644.1 736.6L633.3 737.8L625.9 738.3L619.3 738.1L607.5 737L589.8 734.7L583.3 733.2L579.2 731.3L574.1 727.4L549.7 704.8L546.4 700.1L545.2 697.3L544.4 694.1L543.7 688.8L543.5 681L543.3 543.2L542.9 537.6L542.1 532.4L540.9 527.6L536.8 515.7L536.1 511.5L535.7 506L535.9 501.3L536.5 497L537.4 493.9L539.1 490.6L542.1 486.6L551.9 476.4L560.3 466.8L564 461.5L566.8 456.3L568.3 451.8L569.6 446.1L573.1 419.6L574.2 415.7L575.4 412.9L578.2 409.7L582 407.5L586.7 406.2L593.1 405.6L653.8 405.7L662 406.5L675.5 410L683.4 411.1L693 411.5L725 411.5L738.8 411.3L747.9 410.4L755.1 408.6L761.1 405.6L764.9 402.4L768.2 398.7L770.8 394.3L774.6 385.1L776.3 381.8L778.5 379L784.8 373.3L787.1 370.6L789.3 366.8L790.5 363L791.2 358.7L791.5 352L791.5 294L791.9 284.4L792.5 280L793.6 276.1L795.1 272.6L799.7 264.2L801.1 260.6L802 256.8L802.5 250.1L802.5 226L802.8 218.3L803.7 212.2L804.7 209.2L805.8 207.3L807.6 205.1L810.6 203.1L814.2 201.7L818.5 201L827 200.5L872.7 200.2L881.7 199.2Z',
    secondary: 'M1055 113.5L1060.3 112.8L1068 112.5L1164.9 112.6L1171.3 113.2L1175.3 114.2L1179.2 116.3L1181.5 119L1182.8 121.7L1183.8 125.7L1184.3 130.2L1184.5 138L1184.5 153L1184.1 160.6L1183.3 165.8L1181.2 175.6L1180.6 180.5L1180.8 186.2L1181.9 191.6L1183.9 196.6L1187.1 201.4L1190.6 204.9L1197.8 210.7L1201.4 214.1L1205.1 218.4L1207.9 222.6L1209.7 227.3L1210.1 231.7L1209.3 236.1L1206.1 245.1L1205.9 247.8L1206.5 250.5L1207.8 252.8L1209.8 254.7L1220.6 260.9L1223.3 263.2L1225.7 265.8L1227.7 268.8L1229.1 272.4L1229.9 276.6L1230.3 281.2L1230.5 292L1230.1 299.6L1229.3 304.8L1227.9 308.4L1225.7 311.2L1222.7 313.2L1219 314.5L1211.1 316.6L1207.6 318.1L1204.1 320.6L1200.3 324.8L1197.7 329.2L1196.3 333.8L1195.7 338.2L1195 352.5L1194.5 356L1193.5 359L1192.5 361L1190.7 363.2L1183 369L1181.9 370.3L1181.3 371.7L1181.2 373.2L1181.8 375.4L1188.9 387.6L1192 394.5L1193.8 399.7L1195 405.5L1195.8 419.7L1196.9 425.6L1198 428.5L1199.5 431L1201.7 433.8L1203.8 435.7L1208 438.4L1210.2 439.2L1213.4 439.8L1217.8 440L1232 439.5L1261 439.5L1280.9 440.5L1298 439.5L1331.9 439.6L1337.5 440L1341.7 440.8L1345.3 442.2L1347.5 444L1348.8 445.7L1350 448.5L1350.8 451.7L1351.3 456.2L1351.5 487L1350.8 497.3L1350.1 500.6L1349.1 503.6L1342.6 515.1L1341.1 518.6L1340.1 522.6L1338.8 532.3L1338.2 554.7L1337.1 561.6L1335.9 564.4L1333.9 567.4L1331.4 569.9L1327.8 572.3L1321.3 575.8L1316.4 577.9L1310.9 579.4L1305.7 580.2L1296 580.5L1257 580.5L1249.3 580.2L1243.3 579.2L1240.2 578.3L1237.4 577.1L1235 575.5L1232.9 573.6L1230.3 570.2L1224.2 559.3L1222 556.5L1219.5 554L1214.2 550.3L1207.8 547.7L1201.2 546.3L1191.9 545.6L1127.2 545.3L1120 544.5L1115.7 542.8L1113.9 541.6L1112.1 539.5L1111.1 537.7L1110.2 534.9L1109.5 528.5L1110.2 511.9L1109.9 504.5L1109.2 500.5L1108.3 497.8L1106.9 496.1L1105.6 495.4L1102.8 495.4L1093.5 497L1085.9 497.4L1002.2 497.3L995.8 496.7L991.1 495.4L987.3 493.2L984.5 490L982.7 485.8L981.9 480.6L981.3 457.2L980.6 448.9L979.4 443.1L975.7 429.8L974.7 420.8L974.5 325L974.9 315.4L975.8 308.3L978 298.5L981.1 286.6L983.1 281.6L985.3 277.8L991.7 270.2L1003.7 257.2L1008.1 253.6L1017.3 247.8L1022 243.5L1025.7 238.2L1030.7 228.2L1032.9 224.4L1036.6 220.1L1046.4 210.9L1049.3 206.8L1051.3 202.8L1052.5 199.1L1053.2 195.2L1053.4 191.9L1053.2 187.8L1052.7 184.7L1051.6 180.9L1046.1 169.4L1044.3 163.2L1043.6 153.9L1043.6 133.1L1044.4 124.9L1045.2 121.7L1046.1 119.6L1047.8 117.3L1049.4 115.9L1051.3 114.8Z',
    turbine: 'M1211 113.5L1217.2 112.7L1226 112.5L1433.9 112.6L1440.6 112.9L1445.7 113.8L1449.3 115.2L1452 117.5L1453.5 120L1454.6 123.9L1455.2 128.3L1455.5 135L1455.5 405L1455.2 413.7L1454.3 419.8L1452.5 424L1451.2 425.7L1449.6 427.1L1447.7 428.2L1444.8 429.3L1438.7 430.2L1430 430.5L1377.2 430.7L1368.9 431.4L1356.8 433.7L1352.2 434.1L1339.7 432.8L1332 432.5L1298 432.5L1280 433L1264 432.5L1220.8 432.4L1216.9 432L1213.4 430.8L1210.4 429L1207.9 426.6L1206 423.5L1204.7 419.8L1203.9 415.6L1203 405.5L1202.3 401.2L1201.1 396.4L1198 387.7L1197.1 382.8L1197.5 379.3L1199.3 375.6L1201.5 373L1207.1 368.6L1209.1 366.6L1211 363.7L1212.2 360.2L1212.3 357.3L1211.6 353.6L1210.5 351L1206.7 344.9L1205.4 341.6L1205.1 338.1L1205.5 335.4L1206.4 332.8L1207.9 330.4L1210.3 327.8L1212.6 326.1L1217.3 323.8L1230.4 319.9L1233.7 318.2L1236.5 316L1239.7 311.2L1243.1 303.6L1244.8 297.6L1245.3 292L1245 287.2L1244 282.4L1241.3 272.2L1239.3 267.2L1236.9 263.6L1233 259.5L1221.6 249.9L1219.9 247.7L1218.9 245.8L1218.2 243.8L1217.7 240.8L1217.7 230.2L1216.7 223.7L1214.6 217.9L1209.2 207.4L1207.8 203L1207.4 198.2L1207.4 188.3L1206.8 183.4L1205.4 178.1L1201.5 168L1200 161.5L1199.6 152.9L1199.6 134.1L1200.2 125.7L1201 122.5L1202.1 119.6L1203.8 117.3L1205.4 115.9L1207.3 114.8Z',
    inventory: 'M717.4 593.2L720.1 593.3L722.9 594L735.2 600.3L745.6 603.8L749.8 604.8L751.9 604.8L754.5 604.4L763.1 600.6L769.6 599.1L778.1 598.6L797.9 598.6L803.4 599.1L807.6 599.9L812 601.5L818.6 604.9L822.1 606.4L826.7 607.7L832.4 608.3L838.1 608.1L844.4 606.9L848.8 605.3L857.4 600.9L860.4 599.9L864.6 599.1L873.1 598.6L889.9 598.6L896.5 599L901.5 600L904.3 601.2L906.5 603L908.1 605.4L909.4 609.1L910.4 617.1L910.7 644.4L911.7 649.9L913.9 655.6L915.8 658.7L918.1 661.4L920.6 663.9L923.5 666L929.6 668.9L933.6 669.9L937.8 670.7L943.3 671.2L951 671.5L971 671.5L979.6 671.1L984.9 670.4L989.8 669.3L993.5 668L997.5 666L1001.4 662.9L1005.2 658.7L1017 639.5L1021.1 631.6L1026.6 617.1L1028.7 613.2L1031 610.6L1033.9 608.6L1037.2 607.4L1040 607.1L1043.5 607.6L1047.5 609.1L1051.1 611.4L1058.9 617.6L1063.5 620L1075.9 623.6L1085.4 625.1L1100 625.5L1276 625.5L1284.7 625.8L1290.8 626.7L1295.1 628.4L1297.9 630.6L1299.9 633.6L1301.5 638L1302.2 643.3L1302.5 650L1302.4 666.9L1301.9 674.4L1300.5 680L1299 682.5L1297.5 684L1295.6 685.1L1292.7 686.2L1285.8 687.3L1254 687.9L1233 687.5L1071 687.5L1062.3 687.8L1057.4 688.9L1054.3 690.8L1052 693.5L1041.5 712L1033.8 723.3L1031 728.5L1029.1 734.6L1028 741.5L1027.6 749.1L1027.3 772.8L1026.9 777.4L1026.1 781.6L1024.4 785.9L1021.8 789.3L1018.7 791.2L1014.1 792.6L1008.8 793.3L999 793.5L696 793.5L683.1 793.4L675.9 792.6L671.3 791.2L668.3 789.2L666.1 786.4L664.5 782L663.7 775.8L663.5 764L663.7 752.2L664.5 745L665.7 741.2L667.3 737.8L675.3 723.8L678.4 719.9L681.1 717.6L684.2 715.7L697.6 710.1L701.5 708L704.6 705.1L706.2 701.7L707.1 697.6L707.4 691.9L707.4 662.1L706.7 654.8L703.8 644.7L703 639.5L702.5 630L702.9 619.4L703.5 615L704.5 611L709.4 598.9L711 596.5L712.4 595.1L714.1 594.1Z'
  };
  /* END OUTLINES */
  /* THE CONTAINMENT BUILDING, behind everything: one unbroken wall, dome and floor. Inside: reactor, coolant pump, pressurizer with its relief valves
   * and relief tank, steam generator, accumulator with its valve. Outside: charging and injection pumps and their tanks, auxiliary feed, main steam
   * valve, steam to air, turbine side. The rod card stands clear of the dome: the wall runs under it to the reactor. */
  var BUILDING = 'M546 794Q528 794 528 776V390Q528 372 546 372H771Q785 372 785 358V244C785 166 848 120 930 120C1010 120 1050 170 1071 230C1083 262 1111 276 1111 324V608Q1111 622 1097 622H926Q915 622 910 612L905 603Q900 594 890 594H766Q754 594 754 606V642Q754 650 748 656L736 667Q730 673 730 681V794Z';

  /* THE STEAM GENERATOR belongs to two systems (owner, 2026-12-25: "For the primary loop it highlights the u tubes and the secondary loop highlights the
   * rest"). Primary: the tubes and the divided bowl under them, the same water as the two legs. Secondary: the shell round them. Edges only, over
   * the drawing: the water keeps its colour and its level. */
  var STEAM_GEN = {
    primary: 'M1003 501V463A43 43 0 0 1 1089 463V501H1099V513A53 49 0 0 1 994 513V501Z',
    secondary: 'M986 302A60 50 0 0 1 1105 302V426L1099 445V497H1092V463A46 46 0 0 0 1000 463V497H993V445L986 426Z'
  };
  /* The containment's own systems, as faint line work: only what this plant models. Neither has a control. Spray pipe with its nozzles under the
   * dome, four fan coolers, and the water a break leaves on the floor (the engine has no level for it, so: no scale, no figure). */
  var FANS = [[902, 480], [922, 480], [942, 480], [962, 480]], DROPS = [830, 849, 868, 887, 906, 925, 944, 963, 982, 1001, 1020];

  /* a row: [label, ids, how]. A reading's label is its NAME; '~id' = a second copy of a reading that lives elsewhere, put where a player watches it
   * while using the keys (owner, 2026-12-25: "We can always have a second readout on the control panel for relevant indications."). keys fill the row
   * under a label; 'box' = a number box right of its label; 'head' = a machine's name with its main reading; 'duo' = readings side by side. */
  var CARDS = {   // always open: x, y, w, h, rows
    rods: [530, Y0, 248, 192, [['Control rods', ['imrpk4pjcpd'], 'head'], ['', ['imrqr8ecji6'], 'scram'], ['', ['imrpk6qzjq8', 'imrpk79mwng'], 'big'], ['Speed', ['imrpk8169ds', 'imrpk8grvcz', 'imrpk8kjsjs'], 'keys']]],
    boron: [1056, 692, 194, 100, [['Boron', ['ims3wy5oym4'], 'head'], ['', ['ims2jva1ff5']], ['', ['imrqp6avzkw', 'imrpq29jo7t'], 'pair']]],
    load: [1258, 692, 198, 100, [['Turbine load', [], 'head'], ['', ['imrppeh5hkb'], 'main'], ['Load', ['imro8rmka2y'], 'box']]]
  };
  /* A group: title, its machines. A machine: name, [state keys], [where it stands on the diagram], rows of its part of the panel.
   * The groups are the owner's (2026-12-25: "combine cards ... something like primary, secondary and tertiary ... one more if needed maybe for
   * primary inventory control"). "Reactor startup" is a fifth, a card by the rod control: its controls have no machine of their own. */
  var PARTS = {
    reactor: { title: 'Reactor startup', card: [530, 316, 248, 48], inside: 'Shutdown rods, neutrons, trips|Shutdown rods, trips', parts: [
      ['Shutdown rods', [], [], [['Shutdown rods', ['imrpnzfsfcx'], 'head'], ['', ['imrpnyaxsb3', 'imrpnyf37ju']], ['Rod drive power', ['bdRodMg'], 'side']]],
      ['Neutrons', [], [], [['Neutrons', [], 'head'], ['', ['imro6qsncb9']], ['', ['imro6qutiht']], ['', ['imro6rctcgm']], ['', ['~imrzl4b7g9m']], ['', ['bdOneOverM']]]],
      ['Core', [], [], [['Core', [], 'head'], ['', ['imro6qpci2d']], ['', ['~ims2immk7ks']], ['', ['bdTrefDev']]]],
      ['Trips', [], [], [['Trips', [], 'head'], ['', ['bdDtMargin']], ['', ['imrsk4xz2dm']]]]] },
    primary: { title: 'Primary', parts: [
      ['Coolant pump', ['imrsjy1m9g', 'imrsjy59pnu'], [[905, 556, 112, 112]], [['Reactor coolant pump', [], 'head'], ['', ['imrsjy1m9g', 'imrsjy59pnu']], ['', ['imsgteavgid', 'bdSealInjection'], 'duo'], ['', ['imrr4fnxhlc', 'imrr4g29a7c'], 'duo']]],
      ['Pressurizer', [], [[812, 296, 165, 216]], [['Pressurizer', [], 'head'], ['', ['~ims2immsvn6']], ['Pressure setting', ['imrsg8b7b9o'], 'box'], ['', ['~ims2immon9z']], ['', ['ims5gq44zgr']]]],
      ['Heaters', ['imro969lnex', 'imro96ei9hd', 'imro96h8lip'], [], [['Heaters', ['ims5gprvl7n'], 'head'], ['', ['imro969lnex', 'imro96ei9hd', 'imro96h8lip']], ['Power by hand', ['imro96mj15p'], 'box']]],
      ['Spray', ['imro8zestdm', 'imro900yzeq', 'imro901sddd'], [], [['Spray', ['imsgt6qmdgx'], 'head'], ['', ['imro8zestdm', 'imro900yzeq', 'imro901sddd']], ['Spray by hand', ['imro929i738'], 'box']]],
      ['Relief valves', [], [[784, 154, 240, 141]], [['Relief valves', [], 'head'], ['', ['ims2jf7fv7m', 'bdVlvPorv'], 'side'], ['', ['=imrppb3kuav', 'bdVlvBlock'], 'side'], ['', ['bdSafetyStatus', 'bdPrtPress'], 'duo'], ['', ['imrsgch20pv']]]]] },
    secondary: { title: 'Secondary', parts: [
      ['Main feed', ['imrsgjmrjfg', 'imrsgjuh7l0', 'imrsgjwq1q0'], [[1200, 438, 256, 162], [1110, 338, 88, 72]], [['Main feed', ['ims89lnqmip'], 'head'], ['', ['imrsgjmrjfg', 'imrsgjuh7l0', 'imrsgjwq1q0']], ['', ['bdMfwRestore', 'imro8xhy2me'], 'pair'], ['', ['imrsgkz4lq0', 'ims3wm0d0bu'], 'duo'], ['', ['~ims2imn1nny']], ['', ['imrqrouhrdr']]]],
      ['Auxiliary feed', ['imrmssr9ihq', 'imrmssoa137'], [[1090, 416, 108, 202]], [['Auxiliary feed', ['imrmstovyli'], 'head'], ['', ['imrmssr9ihq', 'imrmssoa137']], ['', ['ims3xw3vue6', 'imrmsu1bl4r'], 'duo'], ['', ['=imrpp2g2m8k', 'bdVlvAfw'], 'side']]],
      ['Main steam valve', [], [[1112, 203, 60, 100]], [['Main steam valve', ['=imrpp99kx2y', 'bdVlvMsiv'], 'head']]],
      ['Steam dump', ['imrppqg6mcc', 'imrppquqg16', 'imrppqxggbj'], [[1172, 203, 112, 115]], [['Steam dump', ['imsgunuyvon'], 'head'], ['', ['imrppqg6mcc', 'imrppquqg16', 'imrppqxggbj']], ['Setting', ['ims31tq7mgc'], 'box'], ['', ['bdSgPress']], ['', ['imrppq5r7kw']]]],
      ['Steam to air', ['bdAdvAuto', 'bdAdvMan', 'bdAdvClose'], [[1068, 164, 90, 38]], [['Steam to air', ['bdAdvPct'], 'head'], ['', ['bdAdvAuto', 'bdAdvMan', 'bdAdvClose']], ['Setting', ['bdAdvSp'], 'box']]]] },
    turbine: { title: 'Turbine and condenser|Turbine, condenser', parts: [
      ['Turbine', ['imro8ktzs3u', 'imro8lddxi', 'imro8len0oi'], [[1206, 164, 250, 120]], [['Turbine', ['bdTurbRpm'], 'head'], ['', ['imro8ktzs3u', 'imro8lddxi', 'imro8len0oi']], ['Load rate', ['bdLoadRate'], 'box'], ['', ['imrppej8ulo']], ['', ['imsgupfprkp']], ['', ['~imrppeh5hkb']]]],
      ['Condenser', [], [[1200, 286, 256, 206]], [['Condenser', [], 'head'], ['', ['ims3xp168iy']], ['Cooling water', ['ims3v42jghn'], 'box']]]] },
    inventory: { title: 'Primary inventory|Inventory', parts: [
      ['Charging', ['imrmtg3r8ez', 'imrprbi6ui1', 'imrqn630s3b'], [[852, 598, 176, 194], [1022, 606, 434, 78]], [['Charging', ['imsgti1p0rm'], 'head'], ['', ['imrmtg3r8ez', 'imrprbi6ui1', 'imrqn630s3b']], ['', ['~ims2immon9z']], ['Flow by hand', ['imrpq48hn3t'], 'box']]],
      ['Letdown', ['imrmtimyxef', 'imrmtin8wm3'], [], [['Letdown', ['imsgti0gnpf'], 'head'], ['', ['imrmtimyxef', 'imrmtin8wm3']], ['', ['bdLetdownStatus']]]],
      ['Safety injection', ['imrle1mc0lk', 'imrldymb837', 'imrldz0wqds'], [[748, 598, 72, 194]], [['Safety injection', ['ims3w61jjbi'], 'head'], ['', ['imrle1mc0lk', 'imrldymb837', 'imrldz0wqds']], ['', ['ims3w1cb6jc', 'ims3w1lj7n6'], 'duo'], ['', ['~ims2immsvn6']]]],
      ['Accumulator', [], [[538, 602, 208, 190]], [['Accumulator', ['imrppyp0wfo'], 'head'], ['', ['imrppztrng1', 'imrpq0n2ujv'], 'duo'], ['', ['=imrppxt2aqd', 'bdVlvAccum'], 'side']]],
      ['Cooldown system', ['ims3wg27iif', 'ims3xfeye1q'], [], [['Cooldown system (RHR)', [], 'head'], ['', ['ims3wg27iif', 'ims3xfeye1q']], ['Through the cooler', ['ims3xu86zm5'], 'box'], ['', ['bdRhrCooldownRate']], ['', ['~ims2immk7ks']]]]] },
    containment: { title: 'Containment', at: [538, 380], note: 'bdCtmtPress', parts: [
      ['Air', [], [], [['Air inside the building', [], 'head'], ['', ['bdCtmtPress']], ['', ['=temp']]]],
      ['Cooling', [], [], [['Works by itself', [], 'head'], ['', ['=fans']], ['', ['=cspray']], ['The spray starts by itself at 30 psig (207 kPa).', [], 'text']]]] }
  };
  var WITH = { Pressurizer: ['Heaters', 'Spray'], Charging: ['Letdown'] };   // one drawing, more than one set of controls
  var SAYS = { AUTO: 'AUTO', MANUAL: 'By hand', MAN: 'By hand', OFF: 'Off', ON: 'Running', LATCH: 'Running', TRIP: 'Tripped', UNLOAD: 'Unloaded' };   // a system's state: its first machine's selected key
  /* which group an alarm belongs to when none of its readings shows the instrument (ids as in ui/phone_view.js PLACE) */
  var PLACE = { rcp_trip: 'primary', rcp_cavitation: 'primary', pzr_heaters_shed: 'primary', pzr_level_low: 'primary', pzr_level_dev_low: 'primary', pzr_level_dev_high: 'primary', ctmt_h2_hi: 'containment', ctmt_h2_burn: 'containment',
    prt_temp_hi: 'primary', otdt_approach: 'reactor', opdt_approach: 'reactor', sr_high_flux: 'reactor', hi_flux_shutdown: 'reactor', msiv_closed: 'secondary', rhr_not_aligned: 'inventory', hpi_active: 'inventory', accum_aligned: 'inventory',
    turbine_trip: 'turbine', load_imbalance: 'secondary', hotwell_lvl_lo: 'turbine', hotwell_lvl_hi: 'turbine', cst_lvl_lo: 'secondary' };
  var GHOME = { ims2immsvn6: 'primary', ims2immon9z: 'primary', ims2imn1nny: 'secondary' }, PRIO = { critical: 3, warning: 2, caution: 1 };
  var GLOW = ['ckl-step-glow', 'ckl-watch-glow', 'ckl-check-glow', 'ckl-glow', 'instr-glow', 'hl-glow', 'hl-pin', 'ckl-panel-glow'];
  var SAME = { imrr1gwi93j: 'bdSgPress', ims31ngjkf8: 'ims3wm0d0bu', imrqzuhzre3: 'ims3xp168iy', imsguptyg16: 'bdAdvPct',   // the board's second tile of the same reading
    imro94kec8b: 'ims5gprvl7n', imro8ymb0jw: 'imsgt6qmdgx', imrsjyqoq6t: 'imsgteavgid', imrqxsodu5j: 'imrsgkz4lq0', imrmssto6d: 'imrmstovyli', imrop5ouw7h: 'imsgunuyvon', imrzpfd4qox: 'ims3w1cb6jc', imrmslginf9: 'imsgti1p0rm', imrmslvu2c0: 'imsgti0gnpf' };   // a card of today's board: here its main reading is lit

  var on = false, ctx = null, by = {}, homeOf = {}, el = null, open = null, mark = null, deps = {}, queued = false;
  function drv() { return RD.PwrBoardDriver; }
  function mk(t, c, x) { var e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }
  function sv(t, a, host) { var e = document.createElementNS(NS, t); Object.keys(a).forEach(function (k) { e.setAttribute(k, a[k]); }); if (host) host.appendChild(e); return e; }
  function tile(id) { return document.querySelector('.pwr-board-stage [data-item="' + id + '"]'); }
  function at(e, x, y, w, h) { e.style.left = x + 'px'; e.style.top = y + 'px'; if (w) e.style.width = w + 'px'; if (h) e.style.height = h + 'px'; return e; }
  function put(e, t) { if (e.textContent !== t) e.textContent = t; }

  function prepare(c, main) {
    on = which && main && !(RD.PhoneView && RD.PhoneView.active()); open = null; mark = null; el = null; deps = {};
    document.documentElement.classList.toggle('cc-on', on);
    if (on) { size(); TAGS = places(); ctx = c; c.bounds = BOUNDS; }
  }

  /* ---- one source for every copy of a reading: what the board's own tile shows ---- */
  function valve(id, s) { var o = drv().compProps({ id: id }, s), f = o && o.openFrac; return f == null ? '' : f >= 0.98 ? 'Open' : f <= 0.02 ? 'Shut' : Math.round(f * 100) + ' %'; }
  function src(id, s) {
    var F = s.instruments || {}, T = s.true_state || {};
    if (id === '=temp') return { n: F.containment_temp == null ? '\u2014' : (F.containment_temp * 9 / 5 + 32).toFixed(0), u: '\u00b0F', c: '' };
    if (id === '=fans') return { n: F.ctmt_fan_active ? 'Emergency cooling' : fansOn(s) ? 'Running' : 'Stopped', u: '', c: '' };
    if (id === '=cspray') return { n: F.ctmt_spray_active ? 'Spraying' : 'Ready', u: '', c: '' };
    if (id.charAt(0) === '=') { var w = valve(id.slice(1), s); return { n: w, u: '', c: '', odd: false, shut: !!w && w !== 'Open' }; }
    var t = el.tiles[id] || (el.tiles[id] = tile(id)); if (!t) return { n: '', u: '', c: '' };
    var g = t.querySelector('.bd-ip-val'), v = g || (/bd-value/.test(t.className) ? t : t.querySelector('.bd-value, .bd-ro-read') || t), u = t.querySelector(g ? '.bd-ip-unit' : '.bd-unit');
    var n = ''; if (g) n = g.textContent; else [].forEach.call(v.childNodes, function (x) { if (x.nodeType === 3) n += x.nodeValue; });
    /* the colour as drawn: an alarm paints a reading by class, not by its own style. Asked for only when one of the two changed */
    var key = t.className + '|' + v.className + '|' + v.style.color, k = el.hue[id] || (el.hue[id] = {}); if (k.key !== key) { k.key = key; k.c = getComputedStyle(v).color; }
    var c = k.c, m = /rgb\((\d+), (\d+), (\d+)/.exec(c);
    return { n: n.trim(), u: u ? u.textContent.trim() : '', c: c, odd: !!(m && +m[1] > 200 && +m[3] < 170) };
  }
  function copy(id) { var e = mk('span', 'cc-copy'); e.setAttribute('data-rd', id); el.copies.push({ id: id, e: e, n: e.appendChild(mk('b', 'cc-n')), u: e.appendChild(mk('i', 'cc-u')) }); return e; }

  function rows(list, host, id) {
    list.forEach(function (r) {
      var kind = r[2] || '', row = mk('div', 'cc-row' + (kind ? ' cc-' + kind : '')), a = (r[1][0] || '').replace('~', '');
      var only = r[1].every(function (i) { return /^[=~]/.test(i) || /value|readout/.test((by[i] || {}).kind || ''); });
      if (kind === 'text') { host.appendChild(mk('div', 'cc-lab cc-say', r[0])); return; }
      if (kind === 'duo') { r[1].forEach(function (i) { var h = mk('div', 'cc-one'); h.appendChild(mk('span', 'cc-lab', nm(i.replace('~', '')))); h.appendChild(cell(i, id)); row.appendChild(h); }); host.appendChild(row); return; }
      var lab = word(r[0]) || nm(a); if (lab) row.appendChild(mk(kind === 'head' ? 'b' : 'span', kind === 'head' ? 'cc-title' : 'cc-lab', lab));
      var cells = mk('div', 'cc-cells'); r[1].forEach(function (i) { var c = cell(i, id); if (c) cells.appendChild(c); });
      if (only) row.classList.add('cc-read');
      row.appendChild(cells); host.appendChild(row);
    });
  }
  function cell(i, id) {
    if (/^[=~]/.test(i)) return copy(i.replace('~', ''));
    var t = tile(i); if (!t) return null; homeOf[i] = id; t.classList.add('cc-tile'); return t;
  }

  function mounted() {
    if (!on) return;
    var stage = document.querySelector('.pwr-board-stage'), doc = window.RD_PWR_BOARD_DOC, keep = {};
    stage.classList.add('cc'); stage.classList.toggle('cc-small', small);
    by = {}; homeOf = {}; doc.items.forEach(function (i) { by[i.id] = i; if (i.kind === 'component') keep[i.id] = 1; });
    el = { stage: stage, parts: {}, bodies: {}, copies: [], tags: {}, tiles: {}, hue: {}, near: null };
    ['ims2k81zwi8', 'imrppx5n1ay'].forEach(function (i) { tile(i).querySelector('.bd-box-title').style.display = 'none'; });   // their readings carry the name
    [['imrmsjta95r', 'Volume control'], ['ims3vqox0fc', 'ECCS tank']].forEach(function (a) { var e = tile(a[0]).querySelector('.bd-box-title'); if (small) e.style.display = 'none'; else { put(e, a[1]); e.classList.add('cc-tank'); } });
    GAUGES.forEach(function (g, i) {
      [].forEach.call(tile(g).querySelectorAll('div, span'), function (e) { var min = small ? 20 : 13.2 / ((GW - 5) / 220), f = parseFloat(e.style.fontSize); if (f && f < min) e.style.fontSize = min.toFixed(1) + 'px'; if (!e.children.length) { if (e.textContent === 'AVG COOLANT TEMPERATURE') e.textContent = 'AVG COOLANT TEMP'; if (small && e.textContent === 'STEAM GENERATOR LEVEL') e.textContent = 'STEAM GEN. LEVEL'; } });
      var t = tile(g), k = (GW - 5) / 220; t.style.left = (530 + i * GW) + 'px';
      if (small) { t.style.width = (GW - 5) + 'px'; t.style.height = '112px'; t.style.top = TOP + 'px'; return; }
      t.style.transformOrigin = '0 0'; t.style.transform = 'scale(' + k.toFixed(4) + ')'; t.style.top = (TOP + 114 * (1 - k)) + 'px';
    });
    Object.keys(CARDS).forEach(function (k) { var c = CARDS[k], e = at(mk('div', 'cc-card cc-fixed cc-k-' + k), c[0], c[1], c[2], c[3]); rows(c[4], e, k); stage.appendChild(e); });
    backs();
    /* the name on a backing is the control a keyboard reaches; the whole backing opens the same panel */
    Object.keys(PARTS).forEach(function (k) {
      var p = PARTS[k], c = p.card, body = mk('div', 'cc-body'); el.bodies[k] = body;
      p.parts.forEach(function (m) { var sec = mk('section', 'cc-sec'); sec.setAttribute('data-sec', m[0]); rows(m[3], sec, k); body.appendChild(sec); });
      var b = mk('button', 'cc-part cc-g-' + k + (c ? ' cc-card' : '')); if (c) at(b, c[0], c[1], c[2], c[3]); else { var w = p.at || SYS[k]; if (small && k === 'primary') w = [664, 424]; if (small && k === 'inventory') w = [1134, 637]; at(b, w[0], w[1]); }
      b.type = 'button'; b.setAttribute('data-cc', k); b.setAttribute('aria-expanded', 'false');
      var tx = b.appendChild(mk('span', 'cc-txt')); tx.appendChild(mk('b', 'cc-title', word(p.title))); var nt = tx.appendChild(mk('span', 'cc-note', c ? word(p.inside) : ''));
      b.appendChild(mk('span', 'cc-chev')); b.addEventListener('click', function () { show(open === k ? null : k); });
      ['mouseenter', 'focus'].forEach(function (v) { b.addEventListener(v, function () { near(k); }); }); ['mouseleave', 'blur'].forEach(function (v) { b.addEventListener(v, function () { near(null); }); });
      stage.appendChild(b); el.parts[k] = { b: b, nt: nt, inside: c ? word(p.inside) : null, copy: p.note };
    });
    var ids = {}, d = drv(); d.pressableIds().concat(d.actionableIds()).forEach(function (i) { ids[i] = 1; });
    doc.items.forEach(function (i) { if (/button|number|scram/.test(i.kind)) ids[i.id] = 1; });
    var left = Object.keys(ids).filter(function (i) { return !homeOf[i] && tile(i) && by[i] && by[i].kind !== 'component' && getComputedStyle(tile(i)).display !== 'none'; }); el.left = left;
    if (left.length) rows([['Other controls', left, 'keys']], el.bodies.reactor, 'reactor');
    [].forEach.call(stage.querySelectorAll(':scope > .bd-tile'), function (t) { if (!keep[t.getAttribute('data-item')]) t.classList.add('cc-gone'); });
    /* the readings at their places */
    Object.keys(TAGS).forEach(function (id) {
      var t = TAGS[id], how = t[5] || '', e = mk('div', 'cc-tag' + (how.indexOf('1') >= 0 ? ' cc-line1' : '') + (how.indexOf('r') >= 0 ? ' cc-r' : ''));
      if (how.indexOf('r') >= 0) { e.style.right = (2400 - t[0]) + 'px'; e.style.top = t[1] + 'px'; } else at(e, t[0], t[1]);
      if (how.indexOf('n') < 0) e.appendChild(mk('span', 'cc-lab', how.indexOf('k') >= 0 ? NAME[id].split('|')[1] : nm(id))); else e.setAttribute('aria-label', nm(id));
      e.appendChild(copy(id)); e.setAttribute('data-tag', id); e.tabIndex = 0; e.title = nm(id);
      stage.appendChild(e); el.tags[id] = { e: e, g: t[2], always: t[3], how: how };
      e.addEventListener('keydown', function (x) { if (x.key === 'Enter') show(el.tags[id].g); });
    });
    /* the panel */
    var pn = el.panel = mk('div', 'cc-panel'), hd = mk('div', 'cc-phead'); el.ptitle = hd.appendChild(mk('b', 'cc-title')); el.x = hd.appendChild(mk('button', 'cc-close', 'Close')); el.x.type = 'button'; el.x.addEventListener('click', function () { show(null); });
    pn.appendChild(hd); el.slot = pn.appendChild(mk('div', 'cc-slot')); at(pn, PANEL.x, PANEL.y, PANEL.w, PANEL.h);
    el.idle = mk('div', 'cc-idle'); el.idle.setAttribute('aria-live', 'polite');
    /* closed bodies stay in the page: the board keeps painting their tiles */
    el.store = mk('div', 'cc-store'); Object.keys(el.bodies).forEach(function (k) { el.store.appendChild(el.bodies[k]); }); stage.appendChild(el.store); stage.appendChild(pn);
    ctx.popHost = el.slot;   // the trip-block list opens in the panel
    /* a reading in the panel marks its place on the diagram, and the other way round */
    ['mouseover', 'focusin'].forEach(function (ev) { stage.addEventListener(ev, function (e) { var x = e.target.closest && e.target.closest('.cc-tag, .cc-one, .cc-panel .cc-row'); link(x && idIn(x)); }); });
    stage.addEventListener('mousemove', function (e) { if (!e.target.closest('.cc-part')) near(sysAt(e)); }); stage.addEventListener('mouseleave', function () { link(null); near(null); }); stage.addEventListener('focusout', function () { link(null); });
    /* On today's board a press on a drawn valve works the valve. Here a press on the plant only opens its system; the valve's key is in the panel.
     * Capture, so the valve's own handler never sees it. */
    var mine = function (e) { if (e.target.closest('.bd-maint-tag')) return null; var k = sysAt(e); if (k) e.stopPropagation(); return k; };
    ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend'].forEach(function (v) { stage.addEventListener(v, mine, true); });
    [].forEach.call(stage.querySelectorAll('.bd-tile[data-item] [tabindex="0"], .bd-tile[tabindex="0"]'), function (x) { var t = x.closest('.bd-tile'); if (!t.classList.contains('cc-tile') && !t.classList.contains('cc-gone')) x.tabIndex = -1; });
    stage.addEventListener('click', function (e) { var k = mine(e); if (!k) return; var m = machine(k, e); if (open === k && mark === m) show(null); else show(k, m); }, true);
    new MutationObserver(function (L) { if (!queued && L.some(function (m) { return /glow|hl-/.test((m.oldValue || '') + m.target.getAttribute('class')); })) { queued = true; requestAnimationFrame(function () { queued = false; guide(); }); } }).observe(stage, { subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true });
    /* today's board writes this box's unit in its caption, which the panel does not show: a pressure, or by hand the valve's opening */
    el.advU = mk('span', 'bd-num-unit'); var fr = tile('bdAdvSp').querySelector('.bd-num-frame'); fr.insertBefore(el.advU, fr.querySelector('.bd-num-steps'));
    leads(); show(null);
  }
  /* ---- the backings ---- */
  function backs() {
    var g = sv('svg', { 'class': 'cc-backs', width: 2400, height: 1600, 'aria-hidden': 'true' });
    el.sys = { containment: sv('path', { d: BUILDING, 'class': 'cc-sys cc-bldg cc-g-containment', 'data-sys': 'containment' }, g) };
    Object.keys(SYS).forEach(function (k) {
      var o = el.sys[k] = sv('g', { 'class': 'cc-sys cc-g-' + k, 'data-sys': k }, g);
      sv('path', { d: OUTLINE[k], 'class': 'cc-edge' }, o);
    });
    /* over the backings and under every machine: the wall, and what works inside it */
    var c = el.ctmt = sv('g', { 'class': 'cc-ctmt' }, g); sv('clipPath', { id: 'ccBldg' }, c).appendChild(sv('path', { d: BUILDING }));
    el.sump = sv('rect', { x: 526, y: 794, width: 206, height: 0, 'class': 'cc-sump', 'clip-path': 'url(#ccBldg)' }, c);
    sv('path', { d: 'M824 150H1026' + DROPS.map(function (x) { return 'M' + (x - 4) + ' 155L' + x + ' 150L' + (x + 4) + ' 155'; }).join(''), 'class': 'cc-ring' }, c);
    el.drops = sv('path', { 'clip-path': 'url(#ccBldg)', d: DROPS.map(function (x, i) { return 'M' + x + ' ' + (160 + i % 3 * 7) + 'V622'; }).join(''), 'class': 'cc-drops' }, c);
    el.fans = FANS.map(function (f) { var o = sv('g', { transform: 'translate(' + f + ')' }, c); sv('circle', { r: 9 }, o); return sv('path', { d: 'M0 0C-4 -3 -3 -8 0 -8C2 -6 2 -3 0 0C4 0 8 1 7 4C4 5 1 3 0 0C0 4 -3 8 -6 6C-6 3 -3 1 0 0' }, o); });
    ['cc-wash', 'cc-wall', 'cc-core'].forEach(function (n) { sv('path', { d: BUILDING, 'class': n }, c); });
    el.stage.insertBefore(g, el.stage.firstChild);
    var h = sv('svg', { 'class': 'cc-sg', width: 2400, height: 1600, 'aria-hidden': 'true' }, el.stage); el.sg = {}; Object.keys(STEAM_GEN).forEach(function (k) { el.sg[k] = sv('path', { d: STEAM_GEN[k], 'class': 'cc-half cc-g-' + k }, h); });
  }
  function fansOn(s) { return (s.true_state || {}).ac_available !== false; }   // as the engine drives them (#894): all four in normal operation, off when the power is lost
  /* moved once per paint, as the plant's pumps are: nothing here has a timer */
  function building(s) {
    var T = s.true_state || {}, F = s.instruments || {}, on = !!T.ctmt_spray_active, safe = !!T.ctmt_fan_safety, run = fansOn(s), h = Math.round(Math.max(0, Math.min(100, T.containment_sump_pct || 0)) * 0.7);
    el.ctmt.classList.toggle('cc-spraying', on); el.ctmt.classList.toggle('cc-safety', safe && run); if (el.sumpH !== h) { el.sumpH = h; el.sump.setAttribute('y', 794 - h); el.sump.setAttribute('height', h); }
    if (el.still == null) el.still = !!(window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches); if (el.still || (s.metadata && s.metadata.running === false)) return;
    el.turn = ((el.turn || 0) + 1) % 360; if (run) el.fans.forEach(function (f) { f.setAttribute('transform', 'rotate(' + el.turn * 24 % 360 + ')'); }); if (on) el.drops.setAttribute('stroke-dashoffset', -el.turn * 5 % 18);
  }
  function parts(k) { return [el.parts[k].b, el.sys[k], el.sg[k]].filter(Boolean); }
  function sysAt(e) {
    if (e.target.closest('button, input, .cc-card, .cc-panel, .bd-pop')) return null;
    var t = e.target.closest('.cc-tag'); if (t) return el.tags[t.getAttribute('data-tag')].g;
    var R = el.stage.getBoundingClientRect(), z = R.width / 2400, x = (e.clientX - R.left) / z, y = (e.clientY - R.top) / z; if (x > 984 && x < 1108 && y > 262 && y < 566) { if (y > 500 || (x > 998 && x < 1094 && y > 419)) return 'primary'; if (y < 500) return 'secondary'; }
    var L = document.elementsFromPoint(e.clientX, e.clientY); for (var i = 0; i < L.length; i++) { var q = L[i].closest && L[i].closest('.cc-sys'); if (q) return q.getAttribute('data-sys'); } return null;
  }
  function machine(k, e) { var r = el.stage.getBoundingClientRect(), z = r.width / 2400, x = (e.clientX - r.left) / z, y = (e.clientY - r.top) / z, m = null; PARTS[k].parts.forEach(function (p) { p[2].forEach(function (a) { if (!m && x >= a[0] && x <= a[0] + a[2] && y >= a[1] && y <= a[1] + a[3]) m = p[0]; }); }); return m; }
  function near(k) { if (el.near === k) return; el.near = k; Object.keys(el.parts).forEach(function (i) { parts(i).forEach(function (x) { x.classList.toggle('cc-near', i === k); }); }); el.stage.classList.toggle('cc-point', !!k); }
  function idIn(x) { if (x.getAttribute('data-tag')) return x.getAttribute('data-tag'); var c = [].filter.call(x.querySelectorAll('[data-rd], .cc-tile'), function (q) { return TAGS[q.getAttribute('data-rd') || q.getAttribute('data-item')]; })[0]; return c && (c.getAttribute('data-rd') || c.getAttribute('data-item')); }
  function link(id) {
    if (!el || el.link === id) return; el.link = id;
    Object.keys(el.tags).forEach(function (i) { el.tags[i].e.classList.toggle('cc-lit', i === id); if (el.tags[i].l) el.tags[i].l.classList.toggle('cc-lit', i === id); });
    [].forEach.call(el.slot.querySelectorAll('.cc-tile, [data-rd]'), function (q) { q.classList.toggle('cc-lit', !!id && (q.getAttribute('data-rd') || q.getAttribute('data-item')) === id); });
  }
  /* the lines: drawn once, from each reading's own box */
  function leads() {
    var g = sv('svg', { 'class': 'cc-leads', width: 2400, height: 1600, 'aria-hidden': 'true' });
    Object.keys(TAGS).forEach(function (id) {
      var t = TAGS[id], L = t[4]; if (!L) return;
      var lh = small ? 20 : 17, h = (t[5] || '').indexOf('1') >= 0 ? lh : 2 * lh, x = t[0], y = t[1], p = L.slice(1), q = p[0], s = L[0] === 'l' ? [x - 4, y + h / 2] : L[0] === 'r' ? [x + 4, y + h / 2] : [Math.max(x + 4, q[0]), L[0] === 'b' ? y + h + 1 : y - 1];
      var pts = [s]; p.forEach(function (a) { pts.push([a[0], a[1] == null ? s[1] : a[1]]); }); var e = pts[pts.length - 1];
      var o = sv('g', { 'data-line': id }, g); sv('polyline', { points: pts.map(function (a) { return a.join(','); }).join(' ') }, o); sv('circle', { cx: e[0], cy: e[1], r: small ? 3.4 : 2.6 }, o); el.tags[id].l = o;
    });
    el.stage.appendChild(g);
  }
  function show(k, m) {
    if (RD.PwrBoard && RD.PwrBoard.releaseHeld) RD.PwrBoard.releaseHeld();
    if (open) { el.store.appendChild(el.bodies[open]); el.parts[open].b.setAttribute('aria-expanded', 'false'); }
    open = k; mark = m || null; el.idle.remove(); el.panel.className = 'cc-panel' + (k ? ' on cc-g-' + k : ''); el.x.hidden = !k; link(null);
    [].forEach.call(el.stage.querySelectorAll('.cc-sec'), function (x) { x.classList.toggle('cc-mark', !!mark && (x.getAttribute('data-sec') === mark || (WITH[mark] || []).indexOf(x.getAttribute('data-sec')) >= 0)); });
    Object.keys(el.parts).forEach(function (i) { parts(i).forEach(function (x) { x.classList.toggle('cc-open', i === k); x.classList.toggle('cc-other', !!k && i !== k); }); });
    put(el.ptitle, k ? word(PARTS[k].title) : 'Controls');
    if (k) { el.slot.appendChild(el.bodies[k]); el.parts[k].b.setAttribute('aria-expanded', 'true'); } else el.slot.appendChild(el.idle);
    var s = RD.PwrBoard && RD.PwrBoard.lastSnapshot && RD.PwrBoard.lastSnapshot(); if (s) tick(s); guide();
  }
  /* A walkthrough lights a control that may be inside a closed system: then the system is lit, and a reading is lit at its place on the diagram. */
  function guide() {
    if (!el) return; var want = {}, lit = {};
    GLOW.forEach(function (c) { [].forEach.call(el.stage.querySelectorAll('.' + c), function (h) {
      var t = h.closest('[data-item]'), id = t && t.getAttribute('data-item'); if (!id) return; id = SAME[id] || id;
      if (TAGS[id]) lit[id] = 1;
      var g = homeOf[id]; if (PARTS[g] && g !== open && (!TAGS[id] || c === 'ckl-step-glow')) want[g] = c === 'ckl-step-glow' && !h.classList.contains('ckl-step-done') ? 'press' : want[g] || 'see';
    }); });
    Object.keys(el.parts).forEach(function (k) { parts(k).forEach(function (x) { x.classList.toggle('cc-want', want[k] === 'press'); x.classList.toggle('cc-want2', want[k] === 'see'); }); });
    Object.keys(el.tags).forEach(function (i) { el.tags[i].e.classList.toggle('cc-guide', !!lit[i]); }); el.guide = lit; tags();
  }
  function tags() {
    var G = el.guide || {};
    Object.keys(el.tags).forEach(function (i) { var t = el.tags[i], v = t.v || {}, yes = !!(t.always || t.g === open || v.odd || G[i] || (t.how.indexOf('v') >= 0 && parseFloat(v.n) > 0) || (t.how.indexOf('s') >= 0 && v.shut)); if (t.e.hidden === yes) t.e.hidden = !yes; if (t.l) t.l.style.display = yes ? '' : 'none'; });
  }
  function alarms(s) {
    var P = ctx.protection && ctx.protection(), rowsOf = {}, out = {}; ((P && P.alarms) || []).forEach(function (a) { rowsOf[a.id] = a; });
    (s.alarms || []).forEach(function (a) {
      var p = a.state !== 'clear' && PRIO[a.priority], w = rowsOf[a.id]; if (!p || (w && w.instrument === 'tavg_rate')) return;   // a rate alarm names no one part
      var hs = PLACE[a.id] ? [PLACE[a.id]] : [];
      if (!hs.length && w) { var k = w.instrument, ids = deps[k] || drv().readoutDeps(k, s); if (ids.length) deps[k] = ids; ids.forEach(function (i) { var h = GHOME[i] || homeOf[i]; if (PARTS[h] && hs.indexOf(h) < 0) hs.push(h); }); hs = hs.slice(0, 1); }
      hs.forEach(function (h) { (out[h] = out[h] || []).push({ p: p, t: a.tile_label }); });
    });
    Object.keys(out).forEach(function (h) { out[h].sort(function (a, b) { return b.p - a.p; }); });
    return out;
  }
  function tick(s) {
    if (!on || !el || !s) return;
    building(s); put(el.advU, (s.control_state || {}).adv_mode === 'manual' ? '%' : 'psi'); var seen = {};
    el.copies.forEach(function (c) { var v = seen[c.id] || (seen[c.id] = src(c.id, s)); put(c.n, v.n); put(c.u, v.u); if (c.c !== v.c) c.e.style.color = c.c = v.c; });
    Object.keys(el.tags).forEach(function (i) { el.tags[i].v = seen[i]; }); tags();
    var A = alarms(s), RANK = { g: 0, w: 1, y: 2, r: 3 }, todo = [];
    Object.keys(PARTS).forEach(function (k) {
      var e = el.parts[k], tone = '', main = '';
      PARTS[k].parts.forEach(function (g) { g[1].forEach(function (i) {
        var t = tile(i), b = t && t.querySelector('.bd-btn'); if (!b || !b.classList.contains('bd-active')) return;
        var m = /bd-fit-([gwyr])/.exec(b.className), c = b.classList.contains('bd-actuated') || b.classList.contains('bd-warn') ? 'y' : m ? m[1] : 'w', x = (b.firstChild.nodeValue || '').trim();
        if (!main) main = SAYS[x] || x;
        if (RANK[c] < 2) return; todo.push({ k: k, t: g[0] + ': ' + (x === 'AUTO' ? 'running' : x.toLowerCase()), c: c, p: c === 'r' ? 3 : 1, m: g[0] }); if (!tone || RANK[c] > RANK[tone]) tone = c; }); });
      (A[k] || []).forEach(function (a) { todo.push({ k: k, t: a.t, c: a.p === 3 ? 'r' : 'y', p: a.p + 0.5 }); tone = a.p === 3 || tone === 'r' ? 'r' : 'y'; });
      if (e.copy) { var q = src(e.copy, s); put(e.nt, q.n + ' ' + q.u); } else put(e.nt, tone === 'r' ? 'Urgent' : tone === 'y' ? 'Check' : e.inside || main);
      ['y', 'r'].forEach(function (c) { e.b.classList.toggle('cc-is-' + c, tone === c); });
    });
    if (!open) idle(todo);
  }
  /* nothing open: what needs attention, each line opening its system */
  function idle(todo) {
    todo.sort(function (a, b) { return b.p - a.p; }); var key = todo.map(function (x) { return x.k + x.t + x.c; }).join('|'); if (el.idle.firstChild && el.key === key) return; el.key = key; el.idle.textContent = '';
    put(el.ptitle, todo.length ? 'Needs attention' : 'Controls');
    if (!todo.length) { el.idle.appendChild(mk('p', '', 'Click a part of the plant. Its controls open here.')); return; }
    todo.slice(0, 6).forEach(function (x) { var b = mk('button', 'cc-todo cc-c-' + x.c + ' cc-g-' + x.k), t = b.appendChild(mk('span', 'cc-txt')); b.type = 'button'; t.appendChild(mk('b', '', x.t)); t.appendChild(mk('span', 'cc-lab', word(PARTS[x.k].title))); b.appendChild(mk('span', 'cc-chev')); b.addEventListener('click', function () { show(x.k, x.m); }); b.addEventListener('mouseenter', function () { near(x.k); }); el.idle.appendChild(b); });
    if (todo.length > 6) el.idle.appendChild(mk('p', '', 'And ' + (todo.length - 6) + ' more in the alarm list.'));
  }
  RD.BoardCards = { prepare: prepare, mounted: mounted, tick: tick, show: function (k) { show(k); }, state: function () { return { on: on, small: small, open: open, left: el && el.left, mark: mark, near: el && el.near }; } };
})();
