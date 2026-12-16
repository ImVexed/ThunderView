# ThunderView

[thunderview.net](https://thunderview.net) draws War Thunder's sights, radars and missiles from the [War Thunder datamine](https://github.com/gszabi99/War-Thunder-Datamine).

| Page | What it shows |
| --- | --- |
| Ground and air thermals | The thermal and night-vision generation of every vehicle, in one list per nation sorted by battle rating, with in-game photos of each thermal generation |
| Air defence | Every surface-to-air missile with the radar that guides it, and the radars of gun vehicles. A 3D scene shows what the picked missiles reach and the radars see around a target you can drag |
| Air radars | Two jets flown at each other to see who shoots first, then every nose radar in one table with its cone in 3D |
| Air-to-air missiles | Every missile on one chart between any two figures, such as pull against range. For the picked ones: launch ranges by altitude, what the seeker can lock in 3D, speed and turn circles |

Every table can be narrowed by nation and battle rating. Columns are shaded so that the best values stand out, and clicking a row adds it to the charts beside the table. Settings are kept in the address, so any view can be shared as a link.

## Run it

You need Node 24 and Git.

```
npm ci
npm run datamine   # clones the parts of the datamine the site reads, or updates them
npm run data       # turns them into src/lib/generated and static/units
npm run dev
```

`npm run build` writes the site to `build/`. `npm run check` checks types and `npm test` runs the tests. Both need the output of `npm run data`.

## Where things are

- `datamine/` reads the game files. `checks.ts` stops the build when a section comes out empty or a number is implausible, because the datamine changes shape without notice.
- `src/lib/model/` holds the types and rules shared by the extraction and the pages.
- `src/lib/sim/` is the missile flight simulation.
- `src/lib/compare/` is the table, filters and row picks that the comparison pages share, and the chart that places every row between two columns.
- `src/lib/defence/` joins missiles with radars. A launcher and the radar vehicle of its battery are matched by name.
- `src/lib/scene/` is the 3D view. `solids.ts` works out the bodies, `models.ts` builds the vehicles, and `stage.ts` draws both with three.js, which loads only on the pages that use it.
- `src/lib/charts/` holds the charts of picked rows, and `src/lib/thermals`, `radar`, `duel` and `missiles` the parts of single pages.
- `static/resolution/` holds screenshots taken in the game. They cannot be regenerated.

## Accuracy

The game files do not include the flight model, so missile flights are simulated. Raul Akerman wrote the simulation and fitted its drag curve to the launch range tables that come with the missiles. For missiles that do not loft, the distance flown is within 1.5% of those tables for half of the entries and within 5% for nine in ten. `tests/missile.test.ts` checks this against the current game files.

What a surface-to-air missile reaches is worked out by flying it at a jet at Mach 0.9, once flying in and once flying away. Nobody has checked those shapes against the game.

On the missiles page, launch ranges come from the game's tables, including those against a target that turns to evade. A `~` marks missiles without tables, whose ranges are simulated. The turn circles use the pull limit in the files; a missile that is slow or out of fuel may not reach it.

Head-on launch ranges on the air radar page are cut to the game's tables wherever the simulation flies farther.

The files give no radar cross-section for aircraft. The air radar page counts every jet as 5 m² multiplied by its stealth figure from the files. The tables let you pick a size.

## Deployment

GitHub Actions rebuilds the site every night and after each push to `master`, and publishes it to the `gh-pages` branch. Pull requests are built and tested but not published.
