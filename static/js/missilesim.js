/*
 * Missile flight simulation for the Missile Flight page.
 *
 * A point-mass model in the vertical plane, driven by the missile parameters
 * found in the datamine (gamedata/weapons/rocketguns). It mirrors the setup of
 * the in-game missile comparison window: carrier and target fly along one
 * line, the target keeps a constant speed and altitude.
 *
 * The game's own flight model is not published. The drag curve and the lift
 * constants in MODEL are fitted against the launch range tables that ship with
 * every missile (guidance.table0..3: a maximum launch range and the flight time
 * to it, at several altitudes), so results are an approximation. With datamine
 * 2.62.0.35 the fit puts missiles that fly level within about 1.5% of the
 * tables' distance flown in the typical case. Lofting is an interpretation of
 * the loft* autopilot parameters and is less accurate.
 *
 * Works as a browser global (MissileSim) and as a CommonJS module.
 */
(function (root, factory) {
	if (typeof module === "object" && module.exports) {
		module.exports = factory();
	} else {
		root.MissileSim = factory();
	}
})(typeof self !== "undefined" ? self : this, function () {
	"use strict";

	const G = 9.80665;
	const DEG = Math.PI / 180;

	/* Everything that is fitted or assumed, as opposed to read from the datamine. */
	const MODEL = {
		// Zero-lift drag: D = q * S * CxK * dragCurve(Mach), S = caliber cross-section.
		// Pairs of [Mach, multiplier], linearly interpolated.
		dragCurve: [
			[0.0, 0.247],
			[0.7, 0.247],
			[0.9, 0.281],
			[1.0, 0.402],
			[1.1, 0.583],
			[1.3, 0.587],
			[1.6, 0.513],
			[2.0, 0.436],
			[2.5, 0.393],
			[3.0, 0.373],
			[4.0, 0.363],
			[5.0, 0.300],
		],
		// Lift slope per radian, relative to the caliber cross-section:
		// wingAreaMult * CyK * CyMachMult(Mach). Used when a missile has no CyK.
		defaultCyK: 8.5,
		// Largest angle of attack the airframe can hold, radians.
		maxAoA: 25 * DEG,
		// Closest approach within this distance counts as an intercept, metres.
		hitRadius: 30,
		// Below this speed the missile is considered to have fallen out of the sky.
		minSpeed: 50,
	};

	/* International Standard Atmosphere up to 47 km. */
	function atmosphere(h) {
		const R = 287.053;
		let T, p;
		if (h < 11000) {
			T = 288.15 - 0.0065 * h;
			p = 101325 * Math.pow(T / 288.15, 5.25588);
		} else if (h < 20000) {
			T = 216.65;
			p = 22632.06 * Math.exp(-(h - 11000) / 6341.62);
		} else if (h < 32000) {
			T = 216.65 + 0.001 * (h - 20000);
			p = 5474.889 * Math.pow(T / 216.65, -34.1632);
		} else {
			const hc = Math.min(h, 47000);
			T = 228.65 + 0.0028 * (hc - 32000);
			p = 868.0187 * Math.pow(T / 228.65, -12.2011);
		}
		return { T: T, p: p, rho: p / (R * T), a: Math.sqrt(1.4 * R * T) };
	}

	/* Linear interpolation over [x, y] pairs sorted by x, clamped at both ends. */
	function interp(pairs, x) {
		const n = pairs.length;
		if (n === 0) return 1;
		if (x <= pairs[0][0]) return pairs[0][1];
		for (let i = 1; i < n; i++) {
			if (x <= pairs[i][0]) {
				const x0 = pairs[i - 1][0];
				const x1 = pairs[i][0];
				const k = x1 > x0 ? (x - x0) / (x1 - x0) : 0;
				return pairs[i - 1][1] + k * (pairs[i][1] - pairs[i - 1][1]);
			}
		}
		return pairs[n - 1][1];
	}

	function num(v, fallback) {
		return typeof v === "number" && isFinite(v) ? v : fallback;
	}

	/* The datamine writes curves as numbered keys (name0, name1, ...) holding [x, y]. */
	function numberedPairs(block, prefix) {
		const out = [];
		if (!block) return out;
		Object.keys(block).forEach(function (key) {
			if (key.indexOf(prefix) !== 0) return;
			if (!/^\d+$/.test(key.slice(prefix.length))) return;
			const v = block[key];
			if (Array.isArray(v) && v.length >= 2 && typeof v[0] === "number") {
				out.push([v[0], v[1]]);
			}
		});
		out.sort(function (a, b) {
			return a[0] - b[0];
		});
		return out;
	}

	/* Motor stages as {time, force, massLost}, from either datamine layout. */
	function readStages(r) {
		const stages = [];
		// Newer layout: propulsion0, propulsion1, ... each holding impulse0, impulse1, ...
		Object.keys(r)
			.filter(function (k) {
				return /^propulsion\d+$/.test(k);
			})
			.sort()
			.forEach(function (pk) {
				const block = r[pk] || {};
				Object.keys(block)
					.filter(function (k) {
						return /^impulse\d+$/.test(k);
					})
					.sort()
					.forEach(function (ik) {
						const imp = block[ik] || {};
						if (num(imp.time, 0) > 0) {
							stages.push({
								time: imp.time,
								force: num(imp.force, 0),
								massLost: num(imp.massLost, 0),
							});
						}
					});
			});
		if (stages.length) return stages;

		// Classic layout: force/timeFire/massEnd, then force1/timeFire1/massEnd1.
		const mass = num(r.mass, 0);
		if (num(r.timeFire, 0) > 0) {
			const massEnd = num(r.massEnd, mass);
			stages.push({ time: r.timeFire, force: num(r.force, 0), massLost: Math.max(0, mass - massEnd) });
			if (num(r.timeFire1, 0) > 0) {
				const massEnd1 = num(r.massEnd1, massEnd);
				stages.push({ time: r.timeFire1, force: num(r.force1, 0), massLost: Math.max(0, massEnd - massEnd1) });
			}
		}
		return stages;
	}

	/*
	 * Turn a datamine "rocket" block into the numbers the simulation needs.
	 * Accepts both the current layout (guidance.selfHomingAutopilot) and the
	 * older one (guidance.guidanceAutopilot).
	 */
	function normalize(r) {
		r = r || {};
		const guidance = r.guidance || {};
		const ap = guidance.selfHomingAutopilot || guidance.guidanceAutopilot || {};
		const caliber = num(r.caliber, 0.127);
		const endSpeed = Array.isArray(r.endSpeed) ? num(r.endSpeed[0], 0) : num(r.endSpeed, 0);

		const ptm = Array.isArray(r.extPressureToThrustMult) ? r.extPressureToThrustMult : [];
		const thrustByPressure = [];
		for (let i = 0; i + 1 < ptm.length; i += 2) thrustByPressure.push([ptm[i], ptm[i + 1]]);
		thrustByPressure.sort(function (a, b) {
			return a[0] - b[0];
		});

		const stages = readStages(r);
		return {
			mass: num(r.mass, 0),
			area: (Math.PI * caliber * caliber) / 4,
			cxk: num(r.CxK, 1),
			wingAreaMult: num(r.wingAreaMult, 1),
			cyk: num(r.CyK, 0),
			cyMach: numberedPairs(r.CyMachMult, "CyMachMult"),
			stages: stages,
			burnTime: stages.reduce(function (s, st) {
				return s + st.time;
			}, 0),
			thrustByPressure: thrustByPressure,
			fireDelay: num(r.fireDelay, 0),
			startSpeed: num(r.startSpeed, 0),
			endSpeed: endSpeed > 0 ? endSpeed : Infinity,
			timeLife: num(r.timeLife, 60),
			shootElevation: num(r.chartShootElevation, 0) * DEG,
			guided: !!r.guidance,
			maxG: num(ap.reqAccelMax, num(r.loadFactorMax, 20)),
			navGain: num(ap.propNavMult, 4),
			controlDelay: num(ap.timeOut, 0),
			gainByTime: numberedPairs(ap, "timeToGain"),
			gainByTimeToHit: numberedPairs(ap, "timeToHitToGain"),
			loft: ap.loftEnabled
				? {
						elevation: num(ap.loftElevation, 0),
						targetElevation: num(ap.loftTargetElevation, 0),
						angleToAccel: num(ap.loftAngleToAccelMult, 0),
						omegaMax: num(ap.loftTargetOmegaMax, Infinity),
				  }
				: null,
		};
	}

	/* Thrust (N) and mass (kg) at a given time after release. */
	function motorState(m, t, pressure) {
		let mass = m.mass;
		let thrust = 0;
		let tm = t - m.fireDelay;
		for (let i = 0; i < m.stages.length; i++) {
			const st = m.stages[i];
			if (tm <= 0) break;
			if (tm < st.time) {
				mass -= st.massLost * (tm / st.time);
				thrust = st.force;
				break;
			}
			mass -= st.massLost;
			tm -= st.time;
		}
		if (thrust > 0 && m.thrustByPressure.length >= 2) {
			thrust *= interp(m.thrustByPressure, pressure);
		}
		return { thrust: thrust, mass: mass };
	}

	/* Lift slope per radian relative to the caliber cross-section. */
	function liftSlope(m, mach, model) {
		const cyk = m.cyk > 0 ? m.cyk : model.defaultCyK;
		const machMult = m.cyMach.length ? interp(m.cyMach, mach) : 1;
		return Math.max(0.1, m.wingAreaMult * cyk * machMult);
	}

	/*
	 * Fly one missile.
	 *
	 * missile  - a normalize()d missile
	 * shot     - { carrierAlt, carrierSpeed, targetAlt, targetSpeed, targetDist }
	 *            metres and metres per second; a positive target speed means the
	 *            target flies away from the carrier, a negative one towards it
	 * options  - { dt, sampleDt, maxTime, guidance, model }
	 *            guidance: false flies straight and level with no intercept test
	 *
	 * Returns { points: [{t, x, y, v, mach, travelled, range}], summary: {...} }.
	 */
	function simulate(missile, shot, options) {
		options = options || {};
		const model = options.model || MODEL;
		const dt = options.dt || 0.02;
		const sampleDt = options.sampleDt || 0.1;
		const useGuidance = options.guidance !== false && missile.guided;
		const levelFlight = options.guidance === false;
		const tEnd = Math.min(missile.timeLife, options.maxTime || Infinity);

		let t = 0;
		let x = 0;
		let y = shot.carrierAlt;
		let v = Math.max(1, shot.carrierSpeed + missile.startSpeed);
		let gamma = missile.shootElevation;
		let travelled = 0;

		let tx = shot.targetDist;
		const ty = shot.targetAlt;
		const tvx = shot.targetSpeed;

		let lofting = !!missile.loft && useGuidance;
		let status = "timeout";
		let vMax = v;
		let machMax = 0;
		let peakAlt = y;
		let nextSample = 0;
		const points = [];

		function record() {
			const mach = v / atmosphere(y).a;
			points.push({
				t: t,
				x: x,
				y: y,
				v: v,
				mach: mach,
				travelled: travelled,
				range: Math.hypot(tx - x, ty - y),
			});
		}

		while (t < tEnd) {
			if (t >= nextSample - 1e-9) {
				record();
				nextSample += sampleDt;
			}

			const atm = atmosphere(y);
			const mach = v / atm.a;
			const q = 0.5 * atm.rho * v * v;
			const motor = motorState(missile, t, atm.p);
			const mass = motor.mass;
			const vx = v * Math.cos(gamma);
			const vy = v * Math.sin(gamma);

			// Relative geometry to the target.
			const rx = tx - x;
			const ry = ty - y;
			const range = Math.hypot(rx, ry);
			const rvx = tvx - vx;
			const rvy = -vy;
			const closing = range > 1e-6 ? -(rx * rvx + ry * rvy) / range : 0;

			// Commanded acceleration normal to the flight path (positive pitches up).
			let an = 0;
			const guiding = useGuidance && t >= missile.fireDelay + missile.controlDelay;
			if (levelFlight) {
				an = G * Math.cos(gamma);
			} else if (guiding) {
				const losRate = range > 1 ? (rx * rvy - ry * rvx) / (range * range) : 0;
				const losElevation = Math.atan2(ry, rx) / DEG;
				if (lofting) {
					// Climb at a set angle above the line of sight until the target
					// drops far enough below the nose, then hand over to homing.
					const loft = missile.loft;
					if (losElevation <= loft.targetElevation || Math.abs(losRate) / DEG > loft.omegaMax || closing <= 0) {
						lofting = false;
					} else {
						const wanted = losElevation + loft.elevation;
						an = loft.angleToAccel * (wanted - gamma / DEG) + G * Math.cos(gamma);
					}
				}
				if (!lofting) {
					let gain = missile.navGain;
					if (missile.gainByTime.length) gain *= interp(missile.gainByTime, t);
					if (missile.gainByTimeToHit.length && closing > 1) {
						gain *= interp(missile.gainByTimeToHit, range / closing);
					}
					an = gain * closing * losRate + G * Math.cos(gamma);
				}
			}

			// Limits: structural/autopilot G and what the airframe can generate.
			const slope = liftSlope(missile, mach, model);
			const liftPerRad = q * missile.area * slope;
			const anAero = (liftPerRad * model.maxAoA) / mass;
			const anMax = Math.min(missile.maxG * G, anAero);
			if (an > anMax) an = anMax;
			if (an < -anMax) an = -anMax;

			// Drag: zero-lift part plus the part caused by holding an angle of attack.
			const aoa = liftPerRad > 1e-9 ? (mass * Math.abs(an)) / liftPerRad : 0;
			const drag = q * missile.area * missile.cxk * interp(model.dragCurve, mach) + mass * Math.abs(an) * aoa;

			const dv = (motor.thrust - drag) / mass - G * Math.sin(gamma);
			const dgamma = (an - G * Math.cos(gamma)) / Math.max(v, 1);

			// Intercept test: does the closest approach fall inside this step?
			if (!levelFlight) {
				const rv2 = rvx * rvx + rvy * rvy;
				const tca = rv2 > 1e-9 ? -(rx * rvx + ry * rvy) / rv2 : -1;
				if (tca >= 0 && tca <= dt) {
					const miss = Math.hypot(rx + rvx * tca, ry + rvy * tca);
					x += vx * tca;
					y += vy * tca;
					tx += tvx * tca;
					travelled += v * tca;
					t += tca;
					status = miss <= model.hitRadius ? "hit" : "miss";
					break;
				}
			}

			// Step forward.
			v += dv * dt;
			if (v > missile.endSpeed) v = missile.endSpeed;
			gamma += dgamma * dt;
			x += vx * dt;
			y += vy * dt;
			tx += tvx * dt;
			travelled += Math.hypot(vx, vy) * dt;
			t += dt;

			if (v > vMax) vMax = v;
			if (mach > machMax) machMax = mach;
			if (y > peakAlt) peakAlt = y;

			if (y <= 0) {
				status = "ground";
				break;
			}
			if (v < model.minSpeed) {
				status = "stalled";
				break;
			}
		}
		record();

		const last = points[points.length - 1];
		return {
			points: points,
			summary: {
				status: status,
				flightTime: last.t,
				travelled: last.travelled,
				endSpeed: last.v,
				endMach: last.mach,
				endRange: last.range,
				maxSpeed: vMax,
				maxMach: Math.max(machMax, last.mach),
				peakAlt: peakAlt,
				burnTime: missile.fireDelay + missile.burnTime,
			},
		};
	}

	return {
		MODEL: MODEL,
		atmosphere: atmosphere,
		interp: interp,
		normalize: normalize,
		simulate: simulate,
	};
});
