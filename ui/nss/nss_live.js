/* nss_live.js: puts the ship's engine behind the console page, in port and critical. console.html?demo keeps the made up readings (nss_demo.js). */
(function () {
  'use strict';
  var NSS = globalThis.RD.nss, note = document.getElementById('notice');
  if (NSS.twin && NSS.twin.on) return;      /* a second window has no plant of its own */
  if (/[?&]demo\b/.test(location.search)) return;
  function say(a, b) { note.innerHTML = '<b></b> <span></span>'; note.firstChild.textContent = a; note.lastChild.textContent = b; }
  say('Starting the plant.', 'A few seconds. The readings are not hers yet.');
  setTimeout(function () {
    try { NSS.page.connect(NSS.live = new NSS.Plant()); NSS.reactorPane.connect(NSS.live); say('Simulated plant, in port.', 'The gauges show the engine. Parts not simulated yet say so.'); }
    catch (e) { say('The plant did not start.', 'Every reading here is made up. ' + e.message); throw e; }
  }, 60);
})();
