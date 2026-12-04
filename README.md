# CODAP Solar System plugin

Shows the orbits of the planets, asteroids, Kuiper belt objects, dwarf planets and comets in 3D, to scale. The plugin
owns its data: on startup it looks for the dataset "Solar System Orbiting Objects" and, if it is missing, creates it with
the 8 planets and opens a case table. Group checkboxes add or hide the other groups, and the plugin draws exactly the
elements that are showing in the case table.

## Try it
    npm install
    npm run dev
Then open CODAP v3 with the plugin as a data interactive:

    https://codap3.concord.org/?di=http://localhost:5173

Some browsers (Safari in particular) refuse to load an `http://localhost` plugin inside an `https` page. Use Chrome or
Firefox for development, or serve the dev server over https.

## How it behaves

**Dataset.** "Solar System Orbiting Objects" has two collections: a parent, *Groups*, with the single attribute `Group`,
and a child, *Orbiting Objects*, with `Name`, `Radius` (km), `Orbit_Radius` (AU), `Mass` (earths), `Year_Length` (yr),
`Perihelion` (AU), `Aphelion` (AU), `Inclination` (°), `Rings`, `Moons` and `MagField`. The last three have values only
for planets. Each attribute has a short description (shown when hovering over its name in the case table); descriptions
are added to an existing dataset if they are missing, but never overwritten.

**Startup.** The plugin creates the dataset only if it isn't there. It then makes sure a case table for it is showing
(created about 0.8 s after start so that CODAP has finished sizing the plugin frame first).

**What is displayed.** Only cases showing in the case table. Group checkboxes: checked = every element of the group is
showing, unchecked = none, dash = some. Clicking an unchecked or dashed checkbox shows the whole group; clicking a checked
one sets the whole group aside. Elements of a group that have never been shown are added to the dataset the first time
the group is checked. You can also use the case table's Set Aside menu commands, Restore Set Aside Cases and Undo; the
plugin follows them.

**Set Aside details.** CODAP tells a plugin about Set Aside and Restore as `deleteCases` and `createCases` notifications.
Undo may not notify, so the plugin also checks the number of showing cases once a second. CODAP can only restore *all*
set-aside cases at once, so showing one group restores everything and then re-sets-aside the other groups' cases.

**Selection.** Clicking an orbit selects that element and deselects the rest; shift-click adds or removes it; clicking empty
space deselects everything. Selecting cases in the table selects the matching orbits. Hovering thickens an orbit; selected
orbits are thicker still. Dots and labels (at the farthest point from the Sun, not the current position) appear only
for planets, dwarf planets and comets.

**Saved with the CODAP document.** View (tilted, from above, from the side), zoom (6, 35, 100 AU), text size, the exact
rotation, and the list of bodies already added to the dataset. The checkbox states aren't stored separately; they are
derived from the dataset, which CODAP saves.

## Changing things

- **Edit a planet value or a moon count:** `scripts/planets.json`, then `npm run data`. (`src/data/bodies.ts` is
  generated; edits there are overwritten.) `om` and `w` (longitude of the ascending node and argument of perihelion,
  degrees) are used only for drawing and are not put in the dataset.
- **Add a body:** add `[designation, name]` to its group in `scripts/targets.json` and run `npm run data`. It appears the
  next time its group is shown.
- **Add a group:** add its name and color to `GROUP_COLORS` and `GROUP_ORDER` in `src/scene.ts`, a definition to
  `MEANINGS` in `src/InfoDialog.tsx`, mention it in the `Group` description in `src/codap.ts`, and add a group of bodies to
  `scripts/targets.json`. Groups that get dots and labels are listed in `LABELED` in `scene.ts`.
- **Line widths:** `LW` in `src/scene.ts` (planet orbits are 3 × `LW`; selected orbits 2 ×; hovered 1.7 ×).

## Where the data came from

All orbits were retrieved in December 2026.

- **Asteroids, Kuiper belt objects, dwarf planets, comets:** NASA/JPL Small-Body Database, query API
  (`https://ssd-api.jpl.nasa.gov/sbdb_query.api`), fields `full_name, diameter, a, q, ad, per_y, GM, i, om, w`.
  Asteroids were selected by class (MBA main belt, APO/ATE/AMO near-Earth, TJN Jupiter trojan, CEN centaur, TNO
  trans-Neptunian), the largest or best-known first; Kuiper belt objects and comets were looked up by designation
  (`pdes`). Orbits are JPL's osculating elements.
- **Mapping to attributes:** `Orbit_Radius` = `a` (semi-major axis), `Perihelion` = `q`, `Aphelion` = `ad`,
  `Year_Length` = `per_y`, `Inclination` = `i`, `Radius` = `diameter / 2`, `Mass` (earths) = `GM / 398600.4418`
  where JPL gives `GM`. Mass is blank for everything else.
- **Radius is blank** where JPL gives no diameter (for example most of the Kuiper belt objects, and comet 12P/Pons-Brooks).
  JPL's 900 km diameter for Varuna looks too large compared with published measurements (about 670 km); check it before
  citing.
- **Planets:** orbits from JPL's *Keplerian elements for approximate positions of the major planets* (valid 1800 to 2050;
  `https://ssd.jpl.nasa.gov/planets/approx_pos.html`); perihelion and aphelion are computed from `a` and `e`, and the
  argument of perihelion is `longitude of perihelion − ascending node`.
- **Not looked up for this project:** the planets' radii, masses, year lengths, rings and magnetic fields are standard
  published values entered from memory; compare NASA's Planetary Fact Sheet
  (`https://nssdc.gsfc.nasa.gov/planetary/factsheet/`) before treating them as cited.
- **Moon counts** (Jupiter 115, Saturn 293, Uranus 29, Neptune 16, Mars 2, Earth 1) come from secondary sources as of late
  2026; sources disagreed (NASA's own pages gave lower numbers for Jupiter and Saturn) and the counts keep rising.
- **Group names** other than Planet and Dwarf Planet were created for this plugin, based on orbit type. The names shown in
  the dataset are short common names (for example "Halley", "Ceres").
- **Drawing:** the orbit is an ellipse with the Sun at a focus, rotated by Ω, ω and i. Points are sampled 240 times around
  the orbit; the dot is at the 120th sample, the farthest point (aphelion).

### Refreshing the data

    npm run data        # node scripts/fetch-bodies.mjs; needs Node 18+ and internet access

The script reads `scripts/targets.json` (the asteroids, Kuiper belt objects, dwarf planets and comets to fetch, by group,
each as `[JPL designation, name shown in the plugin]`) and `scripts/planets.json` (the planets, hand-entered), asks JPL
for each object's current elements, applies the mapping above, and rewrites `src/data/bodies.ts`. It lists anything it
could not find or that looks wrong, and exits with an error if there were problems. To add or drop a body, edit
`targets.json` and rerun. JPL's osculating elements change with the epoch, so a rerun can shift the last digits of
existing values. Planet values (including the moon counts) are edited in `planets.json`, not in `bodies.ts`.

Note: the script was tested only against a stand-in for the JPL API that returns data in JPL's format; it has not yet
been run against the live service.

## Build and host
    npm run build        # type-checks, then writes dist/

`dist/` uses relative paths, so it can be published from any folder. Pushing to `main` publishes it to GitHub Pages
automatically (`.github/workflows/pages.yml`; in the repository settings, Pages > Source must be "GitHub Actions").
The published plugin is at

    https://concord-consortium.github.io/solar-system-plugin/

and loads in CODAP with

    https://codap3.concord.org/app?di=https://concord-consortium.github.io/solar-system-plugin/

For a pull request or test, `npm run preview` serves the built `dist/` at `http://localhost:4173`.

## Layout
- `src/data/bodies.ts`  all bodies and their orbit data (generated by `scripts/fetch-bodies.mjs`)
- `scripts/`            `fetch-bodies.mjs`, `targets.json` (what to fetch from JPL), `planets.json` (the planets)
- `src/codap.ts`        every call to CODAP (dataset, attribute descriptions, selection, set aside, notifications, saved state)
- `src/scene.ts`        three.js orbit drawing, hover and click picking, group colors
- `src/App.tsx`         UI and synchronisation logic
- `src/InfoDialog.tsx`  the (i) dialog: description, group definitions, sources
- `src/mock/`           in-memory stand-in for the CODAP API, used only by
                        `npx vite build -c vite.mock.config.ts` (output `dist-mock/`) for headless tests

## Credits and licenses
- Orbital data: NASA/JPL Solar System Dynamics (Small-Body Database and approximate planetary positions).
- 3D drawing: [three.js](https://threejs.org/), MIT license.
- Plugin API: [`@concord-consortium/codap-plugin-api`](https://www.npmjs.com/package/@concord-consortium/codap-plugin-api).
- This plugin: see `LICENSE`.
