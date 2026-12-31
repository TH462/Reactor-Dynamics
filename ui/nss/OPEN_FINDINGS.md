# NSS console: open findings

The eight points of the review of 2026-12-30 are fixed (2026-12-31); `test/run_nss_console.js` and `test/verify_nss_console.js` hold them.
The contracts for commands and readings are at the end of `COMPONENTS.md`. Still open:

1. **The engine is not connected.** The page runs on made up readings. The adapter has to give the lamps too: a lamp without a reading is dark.
2. **Lamps the made up plant never lights:** the breaker, diesel and take-home motor lamps of panel 5 that are dark at power,
   the turning gear and the rod IN and OUT pairs (`rodl-1`, `rodl-2`: which color is which is not known). The engine must drive them.
3. **Estimates that show on the board:** the measured strip of the 21 stations and loaders (0 to 100, what of was not read); what the data
   display shows, its knob and its keys (spec 3.3b, our inference).
4. **Panel spec 4 names no command** for the channel tests; they are covered.
5. **Not tested:** Safari, Firefox, a real phone, a screen reader, the horn.

Frames are green unless the owner says blue.
