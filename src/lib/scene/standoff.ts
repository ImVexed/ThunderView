import type { Point3 } from './solids.ts';

/*
 * Where each target stands until it is dragged, in kilometres: [ahead, up, aside].
 *
 * The spawn distances come from the mission files in the War Thunder datamine
 * (mis.vromfs.bin_u/gamedata/missions/cta), measured on 2026-12-16:
 * - In realistic ground battles jets enter 25 km from the capture zones from BR 11.7,
 *   and aircraft below that enter 15 km from them (medians over 58 maps).
 * - In realistic air battles from BR 10.7 the two sides start about 100 km apart
 *   (median over 18 maps).
 */

/** A jet about to attack ground targets: past its spawn, and within range of its guided missiles. */
export const GROUND_ATTACK: Point3 = [17.5, 6, -4.5];
/** Players launch long-range radar missiles at 20 to 40 km. */
export const LONG_RANGE: Point3 = [30, 2, 8];
export const DOGFIGHT: Point3 = [3, 0.6, 1];

/** Metres between the two sides at the start of an air battle. */
export const AIR_BATTLE_START = 100_000;
