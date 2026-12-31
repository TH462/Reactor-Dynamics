# NSS console: open findings

Paused by the owner, 2026-12-30 ("Pause the console."). Stage A is drawn (tip 7b7e9761a, 35 checks). A review of the code
found the points below; none is fixed yet. Line numbers are from that tip. Keep the look as it is.

1. **Phone:** a touch drag that starts on the Scram card scrolls the page and scrams (`nss_console.js:120` acts on `pointerdown`);
   the next tap is swallowed (`:121`). Act on a completed tap; `touch-action: none` on parts that are held; clear `hold` on `pointercancel`.
2. **Commands out:** one `send(id, command, {target, position or demand, down or up})`. Releases are not sent (`:89`); GROUP CUT-OUT
   sends nothing by mouse and holds one group only (`:94`); station HAND equals "0 %" and AUTO equals 1 % (`:86-87`); backflush "5"
   sends PP-32V, filter 5 is PP-33V (`nss_console_data.js:194`).
3. **Readings in:** lamps that follow switches, and heater lamps, ignore a value from outside (`nss_console_draw.js:59,63`); the 21
   stations and loaders have no reading id for the measured strip (`:85,111`); the data display has no reading, knob or key
   (`nss_console_data.js:321`, spec 3.3b); emergency cooling lamps must go white to green (`:478`); pump current at half speed must
   use the red scale, and its selector must work (`nss_console_draw.js:50`).
4. 47 lamp sets are dark at start: `lit()` reads `on`, not `init` (`nss_console_draw.js:59`).
5. Hover gives numbers past the scale's end; rule 5 says pinned, no number (`nss_console_draw.js:30`).
6. Low: Fast Insertion must light window 70 and lower demo power; Scram Reset does nothing; demo flow alarm 45 %, should be 42; lamp
   test only while held; window tags stay in psig in SI; at 320 px the alarm log covers Scram.
7. **The runner caught none of 22 injected faults** in window words and set points, source tags, unit factors and behavior. Copy the
   window table into the runner, check every unit factor, add one browser runner `test/verify_nss_console.js`, phone drag included.
8. `test/run_all.js` has no baseline line yet: `'run_nss_console.js': { code: 0, score: '35checks 0failed', secs: 1 }`.

Not tested: Safari, Firefox, a real phone, a screen reader, the horn. Frames are green unless the owner says blue.
