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
 * Missiles of anti-air vehicles (bulletType "sam_tank") start on the ground at
 * rest. How they leave the launcher, turn over after a vertical launch and
 * follow a command link is read from the same autopilot blocks the game uses,
 * but the control laws themselves are an interpretation.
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
		// Below this speed, once the motor is spent, the missile has fallen out of the sky.
		minSpeed: 50,
		// A missile leaving a ground launcher keeps the direction it was fired in
		// until it flies at least this fast, metres per second.
		railSpeed: 100,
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

	/* Curves written as one flat list: [x0, y0, x1, y1, ...]. */
	function flatPairs(list) {
		const out = [];
		if (!Array.isArray(list)) return out;
		for (let i = 0; i + 1 < list.length; i += 2) {
			if (typeof list[i] === "number" && typeof list[i + 1] === "number") out.push([list[i], list[i + 1]]);
		}
		out.sort(function (a, b) {
			return a[0] - b[0];
		});
		return out;
	}

	function byNumber(prefix) {
		return function (a, b) {
			return Number(a.slice(prefix.length)) - Number(b.slice(prefix.length));
		};
	}

	/*
	 * Motor stages as {time, force, massLost}, from either datamine layout.
	 * A stage with no thrust is a pause before the next one ignites; a stage
	 * with no duration drops its mass at once (a booster falling away).
	 */
	function readStages(r) {
		const stages = [];
		let mass = num(r.mass, 0);

		// Newer layout: propulsion0, propulsion1, ... each holding impulse0, impulse1, ...
		Object.keys(r)
			.filter(function (k) {
				return /^propulsion\d+$/.test(k);
			})
			.sort(byNumber("propulsion"))
			.forEach(function (pk) {
				const block = r[pk] || {};
				if (num(block.fireDelay, 0) > 0) stages.push({ time: block.fireDelay, force: 0, massLost: 0 });
				Object.keys(block)
					.filter(function (k) {
						return /^impulse\d+$/.test(k);
					})
					.sort(byNumber("impulse"))
					.forEach(function (ik) {
						const imp = block[ik] || {};
						// The mass burnt is given directly, or as the mass left afterwards.
						let lost = num(imp.massLost, -1);
						if (lost < 0) lost = typeof imp.massEnd === "number" ? mass - imp.massEnd : 0;
						lost = Math.max(0, Math.min(lost, mass));
						const time = Math.max(0, num(imp.time, 0));
						if (time > 0 || lost > 0) {
							stages.push({ time: time, force: time > 0 ? num(imp.force, 0) : 0, massLost: lost });
							mass -= lost;
						}
					});
			});
		if (stages.length) return stages;

		// Classic layout: force/timeFire/massEnd, then force1/timeFire1/massEnd1.
		const massEnd = num(r.massEnd, mass);
		if (num(r.timeFire, 0) > 0) {
			stages.push({ time: r.timeFire, force: num(r.force, 0), massLost: Math.max(0, mass - massEnd) });
		}
		if (num(r.timeFire1, 0) > 0) {
			const massEnd1 = num(r.massEnd1, massEnd);
			stages.push({ time: r.timeFire1, force: num(r.force1, 0), massLost: Math.max(0, massEnd - massEnd1) });
		}
		return stages;
	}

	/*
	 * Turn a datamine "rocket" block into the numbers the simulation needs.
	 * Accepts both the current layout (guidance.selfHomingAutopilot) and the
	 * older one (guidance.guidanceAutopilot).
	 *
	 * Three autopilots matter here:
	 *   selfHomingAutopilot   the missile steers itself onto the target
	 *   lineOfSightAutopilot  the launcher steers it along its line of sight
	 *   orientationAutopilot  turns the missile right after launch, before
	 *                         either of the above takes over
	 */
	function normalize(r) {
		r = r || {};
		const guidance = r.guidance || {};
		const homing = guidance.selfHomingAutopilot || guidance.guidanceAutopilot;
		const los = !homing && guidance.lineOfSightAutopilot ? guidance.lineOfSightAutopilot : null;
		const ap = homing || los || {};
		const accel = los && los.accelControl ? los.accelControl : ap;
		const orient = guidance.orientationAutopilot;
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
			// true: the launcher's elevation is fixed; false: it is added to the aim at the target.
			staticElevation: !!r.chartStaticElevation,
			surfaceLaunched: r.bulletType === "sam_tank",
			guided: !!r.guidance,
			command: los
				? {
						crossDistToVel: num(los.crossDistToReqCrossVelMult, 3),
						crossVelRatioMax: num(los.reqCrossVelRationMax, 0.75),
						velToAccel: num(los.velDiffToReqAccelMult, 8),
				  }
				: null,
			orientation: orient
				? {
						start: num(orient.timeOut, 0),
						end: num(orient.timeOut, 0) + num(orient.controlTime, 0),
						elevationAdd: num(orient.elevationAdd, 0),
						elevationAddByRange: flatPairs(orient.rangeToElevationAdd),
						rate: num(orient.angleToAngularRate, 5),
				  }
				: null,
			maxG: num(accel.reqAccelMax, num(r.loadFactorMax, 20)),
			navGain: num(ap.propNavMult, 4),
			controlDelay: num(ap.timeOut, 0),
			gainByTime: numberedPairs(ap, "timeToGain"),
			gainByTimeToHit: numberedPairs(ap, "timeToHitToGain"),
			loft: ap.loftEnabled
				? {
						elevation: num(ap.loftElevation, 0),
						elevationByRange: flatPairs(ap.rangeToLoftElevation),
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
			if (st.time > 0 && tm < st.time) {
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
	 *            target flies away from the carrier, a negative one towards it.
	 *            A surface-launched missile ignores the carrier: it starts at
	 *            rest at altitude 0.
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
		const surface = missile.surfaceLaunched && !levelFlight;

		const x0 = 0;
		const y0 = surface ? 0 : shot.carrierAlt;
		let t = 0;
		let x = x0;
		let y = y0;
		let v = Math.max(1, (surface ? 0 : shot.carrierSpeed) + missile.startSpeed);
		let travelled = 0;

		let tx = shot.targetDist;
		const ty = shot.targetAlt;
		const tvx = shot.targetSpeed;

		// Direction at launch. A ground launcher is either fixed in elevation
		// (vertical cells, fixed rails) or aimed at the target, plus an offset.
		let gamma = missile.shootElevation;
		if (surface) {
			if (!missile.staticElevation) gamma += Math.atan2(ty - y0, tx - x0);
			gamma = Math.min(90 * DEG, Math.max(1 * DEG, gamma));
		}

		const orient = useGuidance ? missile.orientation : null;
		const guidanceStart = Math.max(missile.fireDelay + missile.controlDelay, orient ? orient.end : 0);
		const burnoutTime = missile.fireDelay + missile.burnTime;
		let onRail = surface;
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
			const losElevation = Math.atan2(ry, rx) / DEG;

			// Commanded acceleration normal to the flight path (positive pitches up),
			// or a turn rate applied to the flight path directly.
			let an = 0;
			let turnRate = null;
			if (onRail && v >= model.railSpeed) onRail = false;

			if (levelFlight) {
				an = G * Math.cos(gamma);
			} else if (orient && t >= orient.start && t < orient.end) {
				// Turn-over after launch: swing the nose onto the target, plus a set
				// angle above it. Done with thrust, so it does not depend on speed.
				const add = orient.elevationAddByRange.length ? interp(orient.elevationAddByRange, range) : orient.elevationAdd;
				const wanted = Math.min(90, losElevation + add) * DEG;
				turnRate = orient.rate * (wanted - gamma);
			} else if (onRail) {
				turnRate = 0;
			} else if (useGuidance && t >= guidanceStart && missile.command) {
				// Command guidance: the launcher keeps the missile on its own line of
				// sight to the target. Steer out the distance from that line.
				const c = missile.command;
				const lx = tx - x0;
				const ly = ty - y0;
				const lr = Math.hypot(lx, ly) || 1;
				const ux = lx / lr;
				const uy = ly / lr;
				const along = (x - x0) * ux + (y - y0) * uy;
				const off = (y - y0) * ux - (x - x0) * uy;
				const lineRate = -(ly * tvx) / (lr * lr);
				const crossVel = vy * ux - vx * uy - lineRate * along;
				const limit = c.crossVelRatioMax * v;
				const wantedVel = Math.max(-limit, Math.min(limit, -c.crossDistToVel * off));
				const gain = missile.gainByTime.length ? interp(missile.gainByTime, t) : 1;
				an = gain * c.velToAccel * (wantedVel - crossVel) + G * Math.cos(gamma);
			} else if (useGuidance && t >= guidanceStart) {
				const losRate = range > 1 ? (rx * rvy - ry * rvx) / (range * range) : 0;
				if (lofting) {
					// Climb at a set angle above the line of sight until the target
					// drops far enough below the nose, then hand over to homing.
					const loft = missile.loft;
					if (losElevation <= loft.targetElevation || Math.abs(losRate) / DEG > loft.omegaMax || closing <= 0) {
						lofting = false;
					} else {
						const above = loft.elevationByRange.length ? interp(loft.elevationByRange, range) : loft.elevation;
						an = loft.angleToAccel * (losElevation + above - gamma / DEG) + G * Math.cos(gamma);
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
			const dgamma = turnRate !== null ? turnRate : (an - G * Math.cos(gamma)) / Math.max(v, 1);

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
			if (v < 1) v = 1;
			gamma += dgamma * dt;
			x += vx * dt;
			y += vy * dt;
			tx += tvx * dt;
			travelled += Math.hypot(vx, vy) * dt;
			t += dt;

			if (v > vMax) vMax = v;
			if (mach > machMax) machMax = mach;
			if (y > peakAlt) peakAlt = y;

			if (y <= 0 && vy < 0) {
				status = "ground";
				break;
			}
			// A missile that is still on its motor, or has not lit it yet, is not out of speed.
			if (v < model.minSpeed && t > burnoutTime) {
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
				burnTime: burnoutTime,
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
