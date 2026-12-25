/* What the build calls itself, shown next to the logo and in the site footer.
 *
 * PLAIN `X.Y.Z` SINCE 1.12.0 *(OWNER, 2026-12-24: "Also, I think v1.12 should take it out of alpha
 * and into release. We don't need to say release just remove the alpha stuff")*. Versions 1.0.0 to
 * 1.11.2 shipped as `Alpha X.Y.Z`; their changelog entries, seals and tags keep that name, so every
 * reader accepts both. `test/run_release.js` refuses "Alpha" from 1.12.0 on and a bare number below it.
 *
 * Y IS FOR NEW THINGS, NOT VISIBLE THINGS (see CLAUDE.md): it once meant "a new player-facing
 * feature", caught nearly every release and ran 1.2.0 -> 1.11.0 in eight days. The number does not
 * identify a build; `RD_VERSION` (site/version.js, the git SHA) does.
 *
 * THIS LINE, THE `changelog.html` ENTRY AND `CHANGELOG.md`'s newest heading move in ONE change;
 * `test/run_release.js` is red on any one alone. The offline download names itself from this
 * string, so rebuild it AFTER changing this, never before (#258).
 */

window.RD_RELEASE = "1.12.0-rc1";
