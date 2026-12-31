# NS Savannah: documents to download

**Made 2026-12-29, for when full internet is back (issue #975).** Aim: one folder with every document we can get, as the base for a searchable NS Savannah database.

- **List A, about 2.6 GB:** run `node tools/nss_fetch_sources.js`. It skips what is already there, so it can be stopped and started again. `--list` shows the plan and downloads nothing; `--max-mb 20` takes only the small files; `--only SA1,SA4` takes only rows whose name contains that text.
- **List B:** these sites refuse scripts. Open each link in a normal browser and save the file under the name given.
- **List C:** no copy found online. Someone has to ask for them.

Everything goes in `~/dev/Reactor_Dynamics/inbox/sources/savannah/`, which is not in git. The script writes `MANIFEST.json` there: address, size, date and checksum of each file. That file is the database's first table.

## List A: the script gets these

Addresses and sizes checked 2026-12-29. "Set" means many files into one folder.

| Save as | MB | Address | What it is |
|---|---|---|---|
| SA1_Engineering_and_Construction_1960.pdf | 502 | https://www.nrc.gov/docs/ML2616/ML26161A072.pdf | **Most wanted.** Safety Assessment I: builder's drawings, flow diagrams, all systems. Scan only, needs text recognition |
| SA2_Operations_1961.pdf | 278 | https://www.nrc.gov/docs/ML2616/ML26161A050.pdf | Safety Assessment II: how the plant was run |
| SA3_Radiological_Health_1961.pdf | 11 | https://www.nrc.gov/docs/ML2623/ML26236A233.pdf | Safety Assessment III |
| SA4_Hypothetical_Accidents_1960.pdf | 284 | https://www.nrc.gov/docs/ML2616/ML26161A063.pdf | Safety Assessment IV: accident studies |
| SA5_Part1_Sea_Trials_1962.pdf | 15 | https://www.nrc.gov/docs/ML2623/ML26236A234.pdf | Safety Assessment V Part I |
| SA5_Part2_Reactor_Systems_Tests_1962.pdf | 16 | https://www.nrc.gov/docs/ML2623/ML26236A235.pdf | Safety Assessment V Part II: measured physics |
| Technical_Specifications_1964.pdf | 2 | https://www.nrc.gov/docs/ML2123/ML21231A061.pdf | 80 MW limits and trips |
| Operating_License_NS-1.pdf | 1 | https://www.nrc.gov/docs/ML2623/ML26232A324.pdf | license |
| STS-10_Port_Operation_1964.pdf | 6 | https://www.nrc.gov/docs/ML2621/ML26216A029.pdf | siting and tugs |
| ACRS_letter_1963-04.pdf | 1 | https://www.nrc.gov/docs/ML2520/ML25203A154.pdf | safety committee |
| ACRS_letter_1963-11.pdf | 1 | https://www.nrc.gov/docs/ML2520/ML25203A329.pdf | safety committee |
| ACRS_letter_1965-01.pdf | 1 | https://www.nrc.gov/docs/ML2520/ML25203A018.pdf | safety committee |
| UFSAR_Rev_V.pdf | 12 | https://www.nrc.gov/docs/ML0912/ML091280436.pdf | earlier final safety report |
| DUN-SA-126_Kings_Point_simulator_1969.pdf | 1 | https://www.osti.gov/servlets/purl/4749216 | about the original Savannah simulator |
| Mutsu_load_changes_1993.pdf | 3 | https://www.jstage.jst.go.jp/article/jnst1964/30/2/30_2_116/_pdf | comparison ship; size is a guess |
| PowerShips_Savannah_articles.pdf | 6 | https://shiphistory.org/wp-content/uploads/2019/06/Savannah-articles.pdf | walk through the plant |
| ASME_Landmark_brochure.pdf | 1 | https://www.asme.org/wwwasmeorg/media/ResourceFiles/AboutASME/Who%20We%20Are/Engineering%20History/Landmarks/87-NS-Savannah-1962.pdf | plant performance table |
| Landmark_nomination.pdf | 2 | https://vesselhistory.marad.dot.gov/documents/11b92117-75b9-4049-ab01-162ab10da24c.pdf | history, training, bridge |
| HAER_138_reactor_panel.tif | 215 | https://tile.loc.gov/storage-services/master/pnp/habshaer/dc/dc1000/dc1047/color/582678cu.tif | **The reactor panel, every label readable** (record section 34.5) |
| HAER_photo_captions.pdf | 1 | https://tile.loc.gov/storage-services/master/pnp/habshaer/dc/dc1000/dc1047/data/dc1047cap.pdf | index to the 165 photos in list B |
| General_Plans_booklet.pdf | 2 | https://legacy.maritime.org/doc/plans/savannah.pdf | 12 sheets, every deck |
| AEC_booklet_1960.txt | 1 | https://www.gutenberg.org/cache/epub/63584/pg63584.txt | public booklet, plain text |
| Maine_Maritime_Savannah_Newsletter.pdf | 3 | https://mainemaritime.edu/alumni/wp-content/uploads/sites/34/2023/03/SavannahNewsletter.pdf | crew memories |
| haer_drawings | 268 | archive:ma55haer2007 | Set: 31 measured drawings and the cover. Sheets 10 to 20 are the plant |
| general_arrangement_2022 | 51 | archive:ma55gad2022 | Set: deck plans |
| photos_control_room | 69 | commons:Control_room_of_Savannah_(ship,_1961) | Set: 8 photos. Check each license before use in the sim |
| photos_engine_room | 434 | commons:Engine_room_of_Savannah_(ship,_1961) | Set: 14 photos |
| photos_reactor_compartment | 643 | commons:Reactor_compartment_of_Savannah_(ship,_1961) | Set: 18 photos |

**Already fetched 2026-12-29** (the script skips them): both Safety Assessment V parts, the Technical Specifications, and the eight files of 1 MB or less.

**Commons limits shared cloud addresses:** the three photo sets were refused there on 2026-12-30 (error 429). Fetch them on the Mac.
**HAER drawings are also at the Library of Congress,** open to scripts, 1 to 2 MB each: `https://tile.loc.gov/storage-services/master/pnp/habshaer/dc/dc1000/dc1047/sheet/00018a.tif` is sheet 18.

**One page out of a huge scan:** `python3 -I tools/nss_fetch_scan_pages.py URL FOLDER CAP_MB PAGE,PAGE` pulls about 1 MB a page. It needs `pypdf`.

## List B: open in a browser

| Save as | Address | What it is |
|---|---|---|
| folder `procedures/` | http://www.bobdbob.com/~protius/savannah/ | **Most wanted.** The ship's own typed procedures (SOP, POS, EOP, EFP) with figures. Save every page with its pictures. Second address: http://www.ferretronix.com/~protius/savannah/POS_PS_PE.html |
| folder `loc_photos/` | https://www.loc.gov/pictures/item/dc1047/ | 165 large photos. Take 86 to 138 first: containment, machinery, control room |
| UFSAR_Rev_VII_2013.pdf | https://www.maritime.dot.gov/sites/marad.dot.gov/files/docs/national-defense-reserve-fleet/ns-savannah-program/9526/nss-ufsar-rev-vii-2013.pdf | final safety report, later revision |
| UFSAR_Rev_IV_2007.pdf | https://www.maritime.dot.gov/sites/marad.dot.gov/files/docs/national-defense-reserve-fleet/ns-savannah-program/6081/sts004002.pdf | lists the symbols of the auxiliary systems |
| MARAD_Technical_Description_2023.pdf | https://www.maritime.dot.gov/sites/marad.dot.gov/files/2023-11/MR-007%20Technical%20Description%20Post%20Decommissioning.pdf | drawing numbers; the ship's technical library |
| folder `marad/`: **fetched 2026-12-30** from the Wayback Machine, 61 different files; photo log part 3 missing | https://www.maritime.dot.gov/national-defense-reserve-fleet/ns-savannah-program/document-library | anything here not in this list |
| Coast_Guard_Proceedings_1962-09.pdf | https://www.dco.uscg.mil/Portals/9/DCO%20Documents/Proceedings%20Magazine/Archive/1962/Vol19_No9_Sep1962.pdf | article |
| ILO_Safeguards_for_Crew.pdf | https://researchrepository.ilo.org/view/pdfCoverPage?instCode=41ILO_INST&filePid=13100856970002676&download=true | plant from the crew's side |
| Kramer_1962.pdf | https://books.google.com/books?id=EQgzAAAAMAAJ | *Nuclear Propulsion for Merchant Ships*. Free PDF button on the page. Pages 201-202 are missing there; loan copy: https://archive.org/details/nuclearpropulsio0000kram |
| Lawson_Turso_2012.pdf | https://www.researchgate.net/figure/Overview-of-NS-Savannah-s-reactor-and-propulsion-plant-4_fig1_270881382 | boiler level controller. Ask the authors through "Request full text" |
| Survey_Nuclear_Merchant_Ships.pdf | https://www.researchgate.net/publication/281580382_Historic_survey_on_nuclear_merchant_ships | core and coolant tables |
| folder `flickr_michals/` | https://www.flickr.com/photos/rocbolt/albums/72157632493733676 | 387 photos, 2012. Includes McCready's sketches. License CC BY-NC on the pages checked |
| folder `tour/` | https://legacy.maritime.org/tour/savannah/index.php | 360 degree pictures. Not needed for the alarm windows any more |
| folder `press_kit/` | https://maritime.org/tour/savannah/press/index.php | builder's data and cutaways |

**OSTI has no digital copy of these** (Tim looked, 2026-12-30). Ask a library or MARAD. Page: https://www.osti.gov/biblio/NUMBER

| Number | Report |
|---|---|
| 4014913 | **BAW-1187, Reactivity Manual.** Most wanted: rod worths and coefficients |
| 4167905 | NP-8565, test and startup |
| 4785752 | BAW-1202, zero power test |
| 4840009, 4832791, 4824068 | BAW-1203 Vols II to IV, zero power tests |
| 4700692 | BAW-1249 Vol II, replacement rod drives |
| 4026238 | BAW-1208 |
| 4662102, 4649737 | BAW-1164 Vols V and VIII, final safeguards report |
| 4274457 | BAW-1044, status report. Another copy is listed at UNT: https://digital.library.unt.edu |

## List C: ask for these

Write to the ship's program (savannah@dot.gov) or the Savannah Association (https://www.ns-savannah.com/). **Both letters are ready in `NS_SAVANNAH.md` section 9,** for Tim to send.

| Document | Why |
|---|---|
| **Operating Manual, 3 volumes, 1960** (BAW-600-0048; TRID 3435 to 3437) | Volume 2: all procedures and alarm responses, 906 pages |
| Safety Assessment Revision III, 1968 | measured physics of the later core |
| BAW-1164 Vols I, III, IV, VII (OSTI 4644743, 4644742, 4673603, 4673601: page not found) | Volume III is the development of the operating manual |
| Training Manual Vols 1 and 2 (TRID 3233, 3234); rod drive training manual, 1967 (3372) | how the crew learned the plant |
| Engineers Operating Manual (3019); Kinetics Instrumentation manual (3087) | auxiliary systems; nuclear instruments |
| Quarterly operations reports, 1962 to 1965 (3196, 3249, 3284) | real events and plant data |
| Set point list standard | alarm points and their dates |
| Primary pump section; steam drum internals | still missing for the engine. The electrical one-line was found: Safety Assessment I, scans 419 to 422 |
| The rest of McCready's 1965 notebook | one hand-drawn page for each system |

## Already on this Mac

In the same folder: BAW-1260 (o4741092), BAW-1249 Vol I (o4524567), BAW-1124 (o4212571), BAW-1203 Vol I (o4063851), AECU-4494 (o4080875), BMI-1269 (o4305338), ORNL-3261 and its supplement (o4818689, o4735242), ORNL-3476 (o4164274), ORNL-2867 (o4801494), the five ORNL annual reports (o4271766, o4196901, o4106795, o4785484, o4735241), TID-11250 (o4027498), the AEC booklet (o1143686), the bibliography (o4302454), maintenance experience (o4585219), patent 2,982,713 (o4013878), the HAER written report, and single pages of Safety Assessment I and IV. One folder up: BAW-1264 and the final safety report Rev VI.

## The database

**Built 2026-12-30:** `savannah.db` in the archive folder, one SQLite file, not in git. Every document, every page's text, and every table row and bullet of `NS_SAVANNAH.md`.

| To do | Command |
|---|---|
| Search | `python3 tools/nss_db.py find "surge line" -n 20` |
| Read one page | `python3 tools/nss_db.py page UFSAR 124` |
| Record values in a range | `python3 tools/nss_db.py value psig 1700 1800 heater` |
| What is in it | `python3 tools/nss_db.py stats` |
| Add new files | run `nss_fetch_sources.js` (it records hand-saved files), then `nss_read_pages.swift` (Mac only; how to run it is at its top), then `nss_db.py build` |

- Page numbers are PDF pages, not printed ones.
- **Text read by machine has mistakes. Check a number on the page's picture before use.** That holds for the old scans' own text layer too.
- **Values** are taken from the record by pattern, with unit and, where the cell or column names one, year. Conditions are not split out: read the row. It is for finding conflicts, not for quoting.
