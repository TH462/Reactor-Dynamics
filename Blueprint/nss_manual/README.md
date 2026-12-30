# NS Savannah operating manual: how it is put together

**Built by** `python3 -I tools/nss_manual.py`, into the archive on the Mac (`operating_manual/index.html`). **The manual itself is not in the repo:** the rights to the ship's texts are not settled. In the repo: the builder, our two chapters, and the mismatch list.

| Part | From | Kind |
|---|---|---|
| 1 Plant and limits | Technical Specifications, 1964, page scans | original |
| 2 Standard operations | Safety Assessment Volume II, Chapter VI, 1961, page scans | original |
| 3 Heatup and startup | SOP 1101 and 1104, 1965 | original |
| 4 Maneuvering | `maneuvering.md` | **reconstructed** |
| 5 Plant Operating Standards | 21 papers | original |
| 6 Alarm response | `alarms.md` | **reconstructed** |
| 7 Emergency procedures | EOP 1 to 11 | original |
| 8 Equipment failures | 19 papers | original |
| 9 Emergency plans | EPL 1 to 3 | original |
| 10 Other drawings | those with no paper of their own; all others stand with the paper that uses them | original |
| 11 Editor's notes | missing papers, typing fixes, doubts | ours |

**Rules**
- Original words, numbers and dates stay. Only plain typing errors are fixed, each one listed in part 11.
- A technical doubt is never fixed in the text. It is listed.
- The website owner's own notes are left out: he holds the copyright on them.
- When two papers differ, the later date holds.
- A reconstructed step names its source. No source, no step.

**Missing:** the three volumes of the real Operating Manual (1960); SOP 1101 appendices A to H; SOP 2130 (seals), 3102 (emergency cooling), 4101 (main engine), 5100 (boilers); the standard for intermediate cooling.
