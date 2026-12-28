/* RD.BoardChoice: which board the PWR gets. The default is the board and phone layout of 1.12.0-rc3 (owner, 2026-12-26: the new board waits for 1.13).
 * ?board=new draws the new one (ui/board_cards.js, on a phone ui/board_phone_cards.js, the true cutaway and the leaks), on a test build only: where site/channel.js says 'public' and in the offline
 * single file (RD_OFFLINE) the parameter does nothing, whatever ?flags= or ?channel= say. Nothing in the simulator links to it.
 *
 * classic: true = the old board. The texts are written in the new board's names; ui/board_words.js puts the old board's in their place while it is on. */
(function () {
  'use strict';
  var RD = window.RD = window.RD || {}, F = RD.Flags;
  var asked = /[?&]board=new(?=&|$)/.test((window.location && window.location.search) || '');
  var test = !window.RD_OFFLINE && !!F && F.baseChannel() !== 'public' && F.channel() !== 'public';
  RD.BoardChoice = { classic: !(asked && test) };
  if (window.document && document.documentElement) document.documentElement.classList.add(RD.BoardChoice.classic ? 'board-old' : 'board-new');
})();
