import { describe, expect, it } from 'vitest';
import { readFlight, readZones } from '../datamine/flight.ts';
import { block, isBlock, num, readFolder, type Block } from '../datamine/source.ts';
import { atmosphere } from '../src/lib/sim/atmosphere.ts';
import { fly } from '../src/lib/sim/missile.ts';

const rockets = [...readFolder('weapons/rocketguns')]
	.map(([file, gun]): [string, Block] => [file, block(gun.rocket)])
	.filter(([, rocket]) => rocket.bulletType === 'aam' && isBlock(rocket.guidance));
const flightOf = (file: string) => readFlight(rockets.find(([name]) => name === file)![1], false);

describe('the flight simulation', () => {
	it('flies as far as the launch tables in the game files say', () => {
		// timeMax holds the flight time to the edge of each range. The missile flies
		// that range plus the distance that the target covers in the same time.
		const errors = rockets.flatMap(([, rocket]) => {
			const flight = readFlight(rocket, false);
			if (flight.loft) return [];
			const guidance = block(rocket.guidance);
			return Object.keys(guidance)
				.filter((key) => /^table\d$/.test(key))
				.flatMap((key) => {
					const table = block(guidance[key]);
					const [zone] = readZones({ guidance: { [key]: table } });
					const time = Array.isArray(table.timeMax) ? num(table.timeMax[0]) : 0;
					if (!zone || time <= 1 || time >= flight.timeLife - 0.5) return [];
					const { sound } = atmosphere(zone.altitude);
					const expected = zone.tail + 0.9 * sound * time;
					const { travelled } = fly(
						flight,
						{ carrierAltitude: zone.altitude, carrierSpeed: zone.fighterMach * sound, targetAltitude: 0, targetSpeed: 0, targetDistance: 1e7 },
						{ level: true, maxTime: time, sampleEvery: 0 }
					);
					return [Math.abs(travelled / expected - 1)];
				});
		});
		errors.sort((a, b) => a - b);
		expect(errors.length).toBeGreaterThan(200);
		expect(errors[Math.floor(errors.length / 2)]).toBeLessThan(0.015);
		expect(errors[Math.floor(errors.length * 0.9)]).toBeLessThan(0.05);
	});

	it('hits a near target and runs out of speed chasing a far one', () => {
		const shot = { carrierAltitude: 5000, carrierSpeed: 280, targetAltitude: 5000, targetSpeed: 280 };
		expect(fly(flightOf('us_aim9l_sidewinder'), { ...shot, targetDistance: 2000 }).outcome).toBe('hit');
		expect(fly(flightOf('us_aim9l_sidewinder'), { ...shot, targetDistance: 30000 }).outcome).not.toBe('hit');
	});
});
