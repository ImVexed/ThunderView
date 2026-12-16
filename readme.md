# ThunderView

[thunderview.net](https://thunderview.net) draws War Thunder's sights, radars and missiles from the [War Thunder datamine](https://github.com/gszabi99/War-Thunder-Datamine).

| Page | What it shows |
| --- | --- |
| Ground and air thermals | Every vehicle with a thermal or night-vision sight, by nation and battle rating, with a simulated view through each sight |
| SAM | Drag a jet around the sky and see which surface-to-air missiles reach it, and in how many seconds |
| Ground radar | The same jet on every anti-air radar's scope, each sweeping at its real speed |
| Air radar | Two jets fly at each other, and the page shows who sees, locks and shoots first |
| Missiles | Air-to-air missiles race in lanes, marked at even intervals of time |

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
- `src/lib/thermals`, `sam`, `radar`, `duel` and `race` each hold the parts of one page. `src/lib/sky` holds the sky plot that the SAM and ground radar pages share.

## Accuracy

The game files do not include the flight model, so missile flights are simulated. Raul Akerman wrote the simulation and fitted its drag curve to the launch range tables that come with the missiles. For missiles that do not loft, the distance flown is within 1.5% of those tables for half of the entries and within 5% for nine in ten. `tests/missile.test.ts` checks this against the current game files.

Head-on launch ranges on the air radar page are cut to the game's tables wherever the simulation flies farther.

The files give no radar cross-section for aircraft. The air radar page counts every jet as 5 m² multiplied by its stealth figure from the files. The ground radar page lets you pick a size.

## Deployment

GitHub Actions rebuilds the site every night and after each push to `master`, and publishes it to the `gh-pages` branch. Pull requests are built and tested but not published.
