/* RD.BoardChoice: which board the PWR gets. The new board (ui/board_cards.js, on a phone ui/board_phone_cards.js), with the true cutaway drawing and the leaks, is the board since 1.12
 * (owner, 2026-12-26, RULINGS.md). ?board=classic draws the 1.12.0-rc3 board. It is for the tests only, nothing links to it, and it goes with its code after the release.
 *
 * url: the address of the frozen older version. Settings shows its link while this is not empty; the offline single file never has it. The one place to fill in. */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {};
  RD.BoardChoice = { classic: /[?&]board=classic(?=&|$)/.test((window.location && window.location.search) || ''), url: '' };
})();
