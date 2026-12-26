/* news.js: the Announcements at the top of the Main Menu (owner, 2026-12-26, RULINGS.md).
 *
 * TO ANNOUNCE SOMETHING: add one entry at the TOP of ITEMS. No code. The menu shows the first two a visitor may see; the
 * rest of the history is the changelog, behind "All changes". An entry:
 *   id       never used before. A player who folded the section sees it open again when a new id is on top. Folded, the line shows the title
 *   version  the release that brings it, 'X.Y' or 'X.Y.Z'. The public site hides an entry that is newer than its own release
 *   title    a few words
 *   text     one or two plain sentences: facts, no advertising
 *   stage    'public' or 'preview' (test builds only), as in site/flags.js. Left out or misspelled counts as 'preview'
 *   flag     optional: an id of site/flags.js. The entry is hidden wherever that feature is
 *   links    optional, at most two: { label, to, note }. `to` is a name in TARGETS, or a page of this site ('physics.html').
 *            `note` is a sentence that stands beside the link, and goes when the link is not drawn
 *
 * Checked by test/run_news.js (entries, links, stages) and test/verify_news_ui.js (the menu, on a page). */
;(function (RD) {
  'use strict';
  var G = globalThis;

  var ITEMS = [
    {
      id: 'board-1.12', version: '1.12', stage: 'public',
      title: 'New board and phone layout',
      text: 'All the controls are now in one panel with tabs. Phones have a new layout of the same board.',
      links: [
        { label: 'Take the quick tour', to: 'tour' },
        { label: 'Use the classic board', to: 'classic', note: 'It gets no updates, and saved plants do not carry over.' },
      ],
    },
    {
      id: 'short-walkthroughs-1.12', version: '1.12', stage: 'public',
      title: 'Shorter walkthroughs',
      text: 'Each step now gives a goal and a few numbered actions. The explanation is under More information.',
    },
  ];

  /* What a link can do. `web`: it needs the site, so the offline single file (RD_OFFLINE, tools/make_portable.js) leaves it out. */
  var TARGETS = { tour: { web: false }, classic: { web: true } };
  var SHOWN = 2;

  function newer(a, b) {   // is version a newer than b? numbers only: 1.12 is not newer than 1.12.0-rc3
    var n = function (v) { var m = /(\d+)\.(\d+)(?:\.(\d+))?/.exec(String(v || '')); return m ? [+m[1], +m[2], +(m[3] || 0)] : null; };
    var x = n(a), y = n(b), i; if (!x || !y) return true;   // cannot tell: treat it as unreleased
    for (i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i];
    return false;
  }
  function allowed(it) {
    var F = RD.Flags, pub = !F || F.channel() === 'public';
    if (it.stage !== 'public' && (pub || it.stage === 'off')) return false;
    if (pub && newer(it.version, G.RD_RELEASE)) return false;
    return !it.flag || (!!F && F.on(it.flag));
  }
  function address(to) {   // the page a link opens; '' = no page
    if (to === 'classic') return (RD.BoardChoice && RD.BoardChoice.url) || '';   // the same address as the link in Settings
    return TARGETS[to] ? '' : '../' + to;
  }
  function links(it) {
    return (it.links || []).filter(function (l) {
      var t = TARGETS[l.to] || { web: true };
      if (t.web && G.RD_OFFLINE) return false;
      return l.to === 'tour' || !!address(l.to);
    });
  }
  RD.News = {
    ITEMS: ITEMS, TARGETS: TARGETS, newer: newer, links: links, address: address,
    items: function (list) { return (list || ITEMS).filter(allowed).slice(0, SHOWN); },
  };
})(globalThis.RD || (globalThis.RD = {}));
