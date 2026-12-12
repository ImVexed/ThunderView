/*
 * Page logic for the Missile Flight page: launch settings, the missile picker,
 * three charts and the results table. The flight model is in missilesim.js.
 */
(function () {
	"use strict";

	const root = document.getElementById("missile-flight");
	if (!root) return;

	const Sim = window.MissileSim;
	const legendEl = document.getElementById("mf-legend");
	const addEl = document.getElementById("mf-add");
	const addHintEl = document.getElementById("mf-add-hint");
	const resultsBody = document.querySelector("#mf-results tbody");

	function message(text) {
		const p = document.createElement("p");
		p.className = "mf-note";
		p.textContent = text;
		root.replaceChildren(p);
	}

	if (!Sim || !window.Chart) {
		message("The charts could not be loaded.");
		return;
	}

	/* ---- Missiles ------------------------------------------------------- */

	const nameCounts = {};
	(window.missileFlightData || []).forEach(function (entry) {
		nameCounts[entry.name] = (nameCounts[entry.name] || 0) + 1;
	});
	const missiles = (window.missileFlightData || [])
		.map(function (entry) {
			return {
				key: entry.key,
				// Two different missiles can share a display name; tell them apart by file name.
				name: nameCounts[entry.name] > 1 ? entry.name + " (" + entry.key + ")" : entry.name,
				sim: Sim.normalize(entry.rocket),
			};
		})
		.filter(function (m) {
			return m.sim.mass > 0 && m.sim.stages.length > 0;
		})
		.sort(function (a, b) {
			return a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: "base" });
		});
	const byKey = {};
	missiles.forEach(function (m) {
		byKey[m.key] = m;
	});

	if (!missiles.length) {
		message("No air-to-air missile data was found in this build.");
		return;
	}

	/* ---- Colours --------------------------------------------------------
	 * Eight series colours for a dark surface, in a fixed order that keeps
	 * neighbouring slots apart for colour-blind readers. A missile keeps its
	 * slot for as long as it is in the comparison.
	 */
	const SERIES = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef", "#eb6263"];
	const SURFACE = "#181818";
	const TEXT = "#d8d8d8";
	const TEXT_2 = "#b8b8b8";
	const GRID = "#2a2a2a";
	const TARGET = "#8a8a8a";

	/* ---- Launch settings (same ranges as the in-game window) ------------- */

	function km(v) {
		return (v / 1000).toFixed(1) + " km";
	}
	const SETTINGS = [
		{
			id: "carrierSpeed",
			group: "mf-carrier",
			label: "Speed",
			min: 0,
			max: 850,
			step: 10,
			value: 250,
			format: function (v) {
				return v + " m/s";
			},
		},
		{ id: "carrierAlt", group: "mf-carrier", label: "Altitude", min: 100, max: 30000, step: 100, value: 3000, format: km },
		{
			id: "targetSpeed",
			group: "mf-target",
			label: "Speed",
			min: -700,
			max: 700,
			step: 10,
			value: 0,
			format: function (v) {
				if (v === 0) return "0 m/s, not moving";
				return v > 0 ? v + " m/s, flying away" : -v + " m/s, flying towards the carrier";
			},
		},
		{ id: "targetAlt", group: "mf-target", label: "Altitude", min: 100, max: 30000, step: 100, value: 3000, format: km },
		{
			id: "targetDist",
			group: "mf-target",
			label: "Distance at launch",
			min: 1000,
			max: 150000,
			step: 1000,
			value: 10000,
			format: function (v) {
				return v / 1000 + " km";
			},
		},
	];
	const shot = {};

	SETTINGS.forEach(function (s) {
		shot[s.id] = s.value;
		const field = document.createElement("div");
		field.className = "mf-field";
		const label = document.createElement("label");
		label.htmlFor = "mf-" + s.id;
		label.textContent = s.label;
		const input = document.createElement("input");
		input.type = "range";
		input.id = "mf-" + s.id;
		input.min = s.min;
		input.max = s.max;
		input.step = s.step;
		input.value = s.value;
		const output = document.createElement("output");
		output.htmlFor = input.id;
		output.textContent = s.format(s.value);
		input.addEventListener("input", function () {
			shot[s.id] = Number(input.value);
			output.textContent = s.format(shot[s.id]);
			update();
		});
		field.append(label, output, input);
		document.getElementById(s.group).append(field);
	});

	/* ---- Selection ------------------------------------------------------ */

	const selected = []; // { missile, slot }

	function freeSlot() {
		for (let i = 0; i < SERIES.length; i++) {
			if (!selected.some((s) => s.slot === i)) return i;
		}
		return -1;
	}
	function addMissile(key) {
		const missile = byKey[key];
		const slot = freeSlot();
		if (!missile || slot < 0 || selected.some((s) => s.missile === missile)) return;
		selected.push({ missile: missile, slot: slot });
	}
	function removeMissile(key) {
		const i = selected.findIndex((s) => s.missile.key === key);
		if (i >= 0) selected.splice(i, 1);
	}

	function renderPicker() {
		addEl.replaceChildren();
		const placeholder = document.createElement("option");
		placeholder.value = "";
		placeholder.textContent = "Add a missile…";
		addEl.append(placeholder);
		missiles.forEach(function (m) {
			if (selected.some((s) => s.missile === m)) return;
			const option = document.createElement("option");
			option.value = m.key;
			option.textContent = m.name;
			addEl.append(option);
		});
		const full = selected.length >= SERIES.length;
		addEl.disabled = full;
		addHintEl.textContent = full
			? "The comparison holds up to " + SERIES.length + " missiles. Remove one to add another."
			: missiles.length + " air-to-air missiles available.";
	}
	addEl.addEventListener("change", function () {
		if (addEl.value) {
			addMissile(addEl.value);
			update();
		}
	});

	function lineKey(color) {
		const key = document.createElement("span");
		key.className = "mf-key";
		key.style.setProperty("--mf-key", color);
		return key;
	}

	function renderLegend() {
		legendEl.replaceChildren();
		selected.forEach(function (s) {
			const item = document.createElement("li");
			item.className = "mf-chip";
			const name = document.createElement("span");
			name.textContent = s.missile.name;
			const remove = document.createElement("button");
			remove.type = "button";
			remove.textContent = "×";
			remove.setAttribute("aria-label", "Remove " + s.missile.name);
			remove.addEventListener("click", function () {
				removeMissile(s.missile.key);
				update();
			});
			item.append(lineKey(SERIES[s.slot]), name, remove);
			legendEl.append(item);
		});
		const target = document.createElement("li");
		target.className = "mf-chip";
		target.style.paddingRight = "0.6rem";
		const targetName = document.createElement("span");
		targetName.textContent = "Target";
		const targetKey = document.createElement("span");
		targetKey.className = "mf-diamond";
		target.append(targetKey, targetName);
		legendEl.append(target);
	}

	/* ---- Charts --------------------------------------------------------- */

	// A hairline at the hovered time, so the reader aims at a moment and not at a 2px line.
	const crosshair = {
		id: "mfCrosshair",
		afterDatasetsDraw: function (chart) {
			const active = chart.getActiveElements();
			if (!active.length) return;
			const x = active[0].element.x;
			const area = chart.chartArea;
			const ctx = chart.ctx;
			ctx.save();
			ctx.beginPath();
			ctx.moveTo(x, area.top);
			ctx.lineTo(x, area.bottom);
			ctx.lineWidth = 1;
			ctx.strokeStyle = TEXT_2;
			ctx.stroke();
			ctx.restore();
		},
	};

	function axis(title, extra) {
		return Object.assign(
			{
				type: "linear",
				title: { display: true, text: title, color: TEXT_2 },
				ticks: { color: TEXT_2 },
				grid: { color: GRID },
				border: { color: GRID },
			},
			extra || {}
		);
	}

	// Chart text follows the page's own typeface.
	const pageFont = window.getComputedStyle ? window.getComputedStyle(root).fontFamily : "";
	if (pageFont) window.Chart.defaults.font.family = pageFont;

	function makeChart(canvasId, xTitle, yTitle, describe, withCrosshair) {
		return new window.Chart(document.getElementById(canvasId), {
			type: "line",
			data: { datasets: [] },
			plugins: withCrosshair ? [crosshair] : [],
			options: {
				responsive: true,
				maintainAspectRatio: false,
				animation: false,
				// Room for the last tick label and for markers on the plot's edge.
				layout: { padding: { top: 8, right: 16 } },
				parsing: false,
				// Every series is sampled on the same clock, so one index is one moment.
				interaction: { mode: "index", intersect: false },
				scales: {
					x: axis(xTitle, { min: 0 }),
					y: axis(yTitle),
				},
				plugins: {
					legend: { display: false },
					tooltip: {
						usePointStyle: true,
						backgroundColor: "#0f1417",
						borderColor: "#383838",
						borderWidth: 1,
						titleColor: TEXT_2,
						bodyColor: TEXT,
						callbacks: {
							title: function (items) {
								return items.length ? items[0].raw.t.toFixed(1) + " s after launch" : "";
							},
							label: function (item) {
								return " " + describe(item.raw) + "   " + item.dataset.label;
							},
							labelPointStyle: function () {
								return { pointStyle: "line", rotation: 0 };
							},
							labelColor: function (item) {
								return {
									borderColor: item.dataset.borderColor,
									backgroundColor: item.dataset.borderColor,
									borderWidth: 2,
								};
							},
						},
					},
				},
			},
		});
	}

	const speedText = function (v, mach) {
		return Math.round(v) + " m/s (Mach " + mach.toFixed(1) + ")";
	};
	const charts = {
		trajectory: makeChart(
			"mf-trajectory",
			"Distance from the launch point (km)",
			"Altitude (km)",
			function (p) {
				return p.y.toFixed(1) + " km high, " + p.x.toFixed(1) + " km out";
			},
			false
		),
		speed: makeChart(
			"mf-speed",
			"Time since launch (s)",
			"Speed (m/s)",
			function (p) {
				return speedText(p.y, p.mach);
			},
			true
		),
		distance: makeChart(
			"mf-distance",
			"Time since launch (s)",
			"Distance to target (km)",
			function (p) {
				return p.y.toFixed(1) + " km";
			},
			true
		),
	};

	function dataset(label, color, data, isTarget) {
		// One marker per line, ringed in the surface colour: missiles where they
		// end up, the target (a diamond) where it is at launch.
		const marked = isTarget ? 0 : data.length - 1;
		return {
			label: label,
			data: data,
			borderColor: color,
			backgroundColor: color,
			borderWidth: isTarget ? 1 : 2,
			borderJoinStyle: "round",
			borderCapStyle: "round",
			tension: 0,
			// Let a marker sitting on the edge of the plot be drawn in full.
			clip: 10,
			pointStyle: isTarget ? "rectRot" : "circle",
			pointRadius: function (ctx) {
				if (ctx.dataIndex !== marked) return 0;
				return isTarget ? 7 : 5;
			},
			pointHoverRadius: isTarget ? 7 : 5,
			pointBackgroundColor: color,
			pointBorderColor: SURFACE,
			pointBorderWidth: 2,
			pointHoverBorderColor: SURFACE,
			pointHoverBorderWidth: 2,
		};
	}

	/* ---- Results table -------------------------------------------------- */

	const STATUS = {
		hit: "Reaches the target",
		miss: "Passes the target without reaching it",
		timeout: "Runs out of flight time",
		ground: "Hits the ground",
		stalled: "Runs out of speed",
	};

	function cell(text, numeric) {
		const td = document.createElement("td");
		if (numeric) td.className = "mf-num";
		td.textContent = text;
		return td;
	}

	function renderResults(runs) {
		resultsBody.replaceChildren();
		runs.forEach(function (run) {
			const s = run.result.summary;
			const tr = document.createElement("tr");
			const nameCell = document.createElement("td");
			const name = document.createElement("span");
			name.textContent = " " + run.missile.name;
			nameCell.append(lineKey(SERIES[run.slot]), name);
			tr.append(
				nameCell,
				cell(STATUS[s.status] || s.status),
				cell(s.flightTime.toFixed(1) + " s", true),
				cell(speedText(s.maxSpeed, s.maxMach), true),
				cell(speedText(s.endSpeed, s.endMach), true),
				cell(km(s.travelled), true),
				cell(km(s.peakAlt), true)
			);
			resultsBody.append(tr);
		});
		if (!runs.length) {
			const tr = document.createElement("tr");
			const td = cell("Add a missile to see its flight.");
			td.colSpan = 7;
			tr.append(td);
			resultsBody.append(tr);
		}
	}

	/* ---- Update --------------------------------------------------------- */

	const SAMPLE = 0.1;

	function update() {
		const runs = selected.map(function (s) {
			return {
				missile: s.missile,
				slot: s.slot,
				result: Sim.simulate(s.missile.sim, shot, { sampleDt: SAMPLE }),
			};
		});

		const trajectory = [];
		const speed = [];
		const distance = [];
		let longest = 0;
		runs.forEach(function (run) {
			const color = SERIES[run.slot];
			const pts = run.result.points;
			longest = Math.max(longest, pts[pts.length - 1].t);
			trajectory.push(
				dataset(
					run.missile.name,
					color,
					pts.map((p) => ({ x: p.x / 1000, y: p.y / 1000, t: p.t }))
				)
			);
			speed.push(
				dataset(
					run.missile.name,
					color,
					pts.map((p) => ({ x: p.t, y: p.v, t: p.t, mach: p.mach }))
				)
			);
			distance.push(
				dataset(
					run.missile.name,
					color,
					pts.map((p) => ({ x: p.t, y: p.range / 1000, t: p.t }))
				)
			);
		});

		// The target's own path, on the same clock as the missiles.
		const targetPath = [];
		for (let i = 0; i * SAMPLE <= longest + 1e-9; i++) {
			const t = i * SAMPLE;
			targetPath.push({ x: (shot.targetDist + shot.targetSpeed * t) / 1000, y: shot.targetAlt / 1000, t: t });
		}
		if (!targetPath.length) targetPath.push({ x: shot.targetDist / 1000, y: shot.targetAlt / 1000, t: 0 });
		trajectory.push(dataset("Target", TARGET, targetPath, true));

		// Keep a flat, level flight from collapsing the altitude axis.
		const alts = [shot.carrierAlt, shot.targetAlt].concat(runs.map((r) => r.result.summary.peakAlt));
		const yScale = charts.trajectory.options.scales.y;
		yScale.suggestedMin = Math.max(0, Math.min.apply(null, alts) / 1000 - 1);
		yScale.suggestedMax = Math.max.apply(null, alts) / 1000 + 1;
		charts.speed.options.scales.y.min = 0;
		charts.distance.options.scales.y.min = 0;

		charts.trajectory.data.datasets = trajectory;
		charts.speed.data.datasets = speed;
		charts.distance.data.datasets = distance;
		Object.keys(charts).forEach(function (k) {
			charts[k].update("none");
		});

		renderPicker();
		renderLegend();
		renderResults(runs);
	}

	/* ---- Start ---------------------------------------------------------- */

	["us_aim7f_sparrow", "us_aim9l_sidewinder"].forEach(addMissile);
	if (!selected.length) addMissile(missiles[0].key);
	update();
})();
