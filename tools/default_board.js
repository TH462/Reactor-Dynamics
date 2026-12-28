/* The authored texts as the board players have prints them (ui/board_choice.js decides which, ui/board_words.js turns the names). For copies of a text outside the page: tools/gen_guided_starts.js and its two checks. */
'use strict';
const path = require('path'), UI = path.join(__dirname, '..', 'ui');
module.exports = function (RD) {
  const had = globalThis.window; globalThis.window = { RD, location: { search: '' } };
  try { require(path.join(UI, 'board_choice.js')); } finally { globalThis.window = had; }
  RD.BoardChoice = RD.BoardChoice || module.exports.choice; module.exports.choice = RD.BoardChoice;
  require(path.join(UI, 'board_words.js')); RD.BoardWords = RD.BoardWords || module.exports.words; module.exports.words = RD.BoardWords;
  return (s) => (module.exports.choice.classic ? module.exports.words.text(s) : s);
};
