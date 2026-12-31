# NSS console: open findings

The eight points of the review of 2026-12-30 are fixed (2026-12-31); `test/run_nss_console.js` and `test/run_nss_console_page.js` hold them.
The contracts for commands and readings are at the end of `COMPONENTS.md`. Still open:

1. **The engine is connected** (2026-12-31, `nss_plant.js`, `nss_live.js`), in port only: no choice of starting point yet. What it does not model says "Not simulated yet"; the list is NOTYET in `test/run_nss_console_plant.js`.
2. **Lamps the made up plant never lights:** the breaker, diesel and take-home motor lamps of panel 5 that are dark at power,
   the turning gear and the rod IN and OUT pairs (`rodl-1`, `rodl-2`). The engine drives them; which color is IN is not known, amber is assumed.
3. **Estimates that show on the board:** the measured strip of the 21 stations and loaders (0 to 100, what of was not read); what the data
   display shows, its knob and its keys (spec 3.3b, our inference).
4. **Panel spec 4 names no command** for the channel tests; they are covered.
5. **Not tested:** Safari, Firefox, a real phone, a screen reader, the horn.

The review of 2026-12-31 (12 points) is fixed, but for this: three gauges are narrower than what the engine can show, so they can pin: charge pressure (2,000 psig), seal difference (100 psi), containment temperatures (200 F). They are the ship's scales.

Frames are green unless the owner says blue.
