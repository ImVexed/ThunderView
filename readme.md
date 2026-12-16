# ThunderView

[thunderview.net](https://thunderview.net) compares the sights, radars and missiles in War Thunder, using the files in the [War Thunder datamine](https://github.com/gszabi99/War-Thunder-Datamine).

| Page | What it shows |
| --- | --- |
| Ground and air thermals | The thermal and night-vision generation of every vehicle, in one list per nation sorted by battle rating. In-game photos show what each thermal generation looks like |
| Air defence | Every surface-to-air missile with the radar that guides it, and the radars of gun vehicles. A 3D scene shows how far the picked missiles reach and how far their radars see. You can drag the target in it |
| Air radars | A head-on duel between two jets of your choice, which shows who shoots and hits first. You pick each jet's missile. Below it, every aircraft radar in one table, with the cones of the picked ones in 3D |
| Air-to-air missiles | A chart of every missile by any two figures, such as range and the G limit. For the picked missiles, the page also shows launch range by altitude, the seeker's lock cone in 3D, speed after launch and turn circles |

You can filter every page by nation and battle rating. In the comparison tables, the best values in a column have the strongest shade, and clicking a row adds it to the charts beside the table. The page address holds the settings, so a copied link opens the same view.

## Running it locally

This needs Node 24 and Git. Run the commands in a clone of this repository. `npm run dev` prints the address to open.

```
npm ci
npm run datamine   # clones the parts of the datamine the site reads, or updates them
npm run data       # turns them into src/lib/generated and static/units
npm run dev
```

`npm run build` writes the site to `build/`, `npm run check` checks the types and `npm test` runs the tests. All three need the output of `npm run data`.

## Code layout

- `datamine/` reads the game files. `checks.ts` stops the build when a section is nearly empty or a number is implausible, because the layout of the datamine can change with any game update.
- `src/lib/model/` holds the types and rules shared by the extraction and the pages.
- `src/lib/sim/` is the missile flight simulation.
- `src/lib/compare/` holds the table, the filters and the row picks that the comparison pages share, and the chart of every row by two columns.
- `src/lib/defence/` finds the radar that goes with each surface-to-air missile. When the launcher has no radar of its own, it looks for a radar vehicle whose name matches the launcher's.
- `src/lib/scene/` is the 3D view. `solids.ts` computes the shapes of reach and radar cover, `models.ts` builds the vehicles, and `stage.ts` draws both with three.js, which loads only on the pages that use it. `standoff.ts` sets where the targets start.
- `src/lib/charts/` holds the charts of picked rows.
- `src/lib/thermals/`, `radar/`, `duel/` and `missiles/` hold the parts that belong to one page.
- `static/resolution/` holds screenshots taken in the game. No script can regenerate them, so do not delete them.

## Accuracy

The game files do not include the flight model, so missile flights are simulated. Raul Akerman wrote the simulation and fitted its drag curve to the launch range tables that come with the missiles. The distance flown is within 1.5% of those tables for half of the entries and within 5% for nine in ten. `tests/missile.test.ts` checks this against the current game files. It leaves out missiles that loft, which means that they climb after launch to fly farther.

The reach of a surface-to-air missile is simulated against a jet that flies straight in at Mach 0.9, and against one that flies straight away. These shapes have not been checked against the game.

Targets in the 3D views start at distances that are common in the game. In the mission files, jets in realistic ground battles from BR 11.7 up enter 25 km from the capture zones, and the two sides of realistic air battles from BR 10.7 up start about 100 km apart. The target on the air defence page therefore starts 18 km out, between that spawn and the launcher. Targets for aircraft radars and radar missiles start 31 km out, because players report firing long-range missiles at 20 to 40 km. Targets for heat seekers start at 3 km, which is dogfight range. The duel begins at 100 km at most. Dragging a target updates the hit times and what each radar or seeker sees, while the simulated reach stays the same.

On the air-to-air missiles page, launch ranges come from the game's tables, which also cover a target that turns to evade. Missiles without tables have simulated ranges, marked with `~`. The turn circles use the pull limit in the files, which a missile may not reach when it is slow or out of fuel.

On the air radars page, head-on launch ranges are simulated and then reduced to the game's tables wherever the simulation flies farther.

The files give no radar cross-section for aircraft. The duel uses 5 m² for every jet, multiplied by the stealth figure in its file. On the air defence and air radars pages you can pick the size of the target.

## Deployment

GitHub Actions rebuilds the site every night and after each push to `master`, and publishes it to the `gh-pages` branch. Pull requests are built and tested but not published.
