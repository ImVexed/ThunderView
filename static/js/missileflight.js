/*
 * Page logic for the Missile Flight page: launch settings, the missile sets and
 * picker, three charts and the results table. The flight model is in missilesim.js.
 */
(function () {
	"use strict";

	const root = document.getElementById("missile-flight");
	if (!root) return;

	const Sim = window.MissileSim;
	const legendEl = document.getElementById("mf-legend");
	const setsEl = document.getElementById("mf-sets");
	const setHintEl = document.getElementById("mf-set-hint");
	const brMinEl = document.getElementById("mf-br-min");
	const brMaxEl = document.getElementById("mf-br-max");
	const addEl = document.getElementById("mf-add");
	const addHintEl = document.getElementById("mf-add-hint");
	const resultsHead = document.querySelector("#mf-results thead tr");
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

	/* ---- Missiles -------------------------------------------------------
	 * The page template exports one entry per missile name. Missiles whose
	 * flight parameters are the same fly the same path, so they are merged
	 * into one model that is drawn as a single line and lists every name.
	 */

	// How a missile finds its target, as exported by the page template.
	const SEEKER = {
		sarh: "semi-active radar",
		ir: "infrared",
		arh: "active radar",
		command: "command guided",
		other: "other guidance",
	};
	// The sets behind the quick buttons. Air-to-air missiles go by the brevity
	// code of their seeker; everything fired by a vehicle on the ground is one set.
	const SETS = [
		{ id: "fox1", label: "Fox 1", what: "air-to-air missiles with semi-active radar homing" },
		{ id: "fox2", label: "Fox 2", what: "air-to-air missiles with infrared homing" },
		{ id: "fox3", label: "Fox 3", what: "air-to-air missiles with active radar homing" },
		{ id: "spaa", label: "SPAA", what: "missiles of anti-air vehicles" },
	];
	function setOf(entry) {
		if (entry.launch === "ground") return "spaa";
		if (entry.seeker === "sarh") return "fox1";
		if (entry.seeker === "ir") return "fox2";
		if (entry.seeker === "arh") return "fox3";
		return "other";
	}

	function compareNames(a, b) {
		return a.localeCompare(b, undefined, { numeric: true, sensitivity: "base" });
	}
	function union(a, b) {
		const out = a.slice();
		b.forEach(function (v) {
			if (out.indexOf(v) < 0) out.push(v);
		});
		return out.sort(function (x, y) {
			return x - y;
		});
	}

	const models = [];
	const bySignature = {};
	(window.missileFlightData || []).forEach(function (entry) {
		const sim = Sim.normalize(entry.rocket);
		if (!(sim.mass > 0) || !sim.stages.some((stage) => stage.force > 0)) return;
		const set = setOf(entry);
		const signature = set + "|" + entry.seeker + "|" + JSON.stringify(sim);
		let model = bySignature[signature];
		if (!model) {
			model = bySignature[signature] = { set: set, seeker: entry.seeker, sim: sim, variants: [] };
			models.push(model);
		}
		// Battle ratings arrive as economic ranks: battle rating = rank / 3 + 1.
		const ranks = union([], entry.ranks || []);
		const same = model.variants.find((v) => v.name === entry.name);
		if (same) same.ranks = union(same.ranks, ranks);
		else model.variants.push({ key: entry.key, name: entry.name, ranks: ranks });
	});

	if (!models.length) {
		message("No missile data was found in this build.");
		return;
	}

	// Two different missiles can share a display name. Tell an anti-air vehicle's
	// missile from its air-launched namesake first, anything left by file name.
	function nameCounts(only) {
		const counts = {};
		models.forEach(function (m) {
			if (only && !only(m)) return;
			m.variants.forEach((v) => (counts[v.name] = (counts[v.name] || 0) + 1));
		});
		return counts;
	}
	const airNames = nameCounts((m) => m.set !== "spaa");
	models.forEach(function (m) {
		if (m.set !== "spaa") return;
		m.variants.forEach(function (v) {
			if (airNames[v.name]) v.name += " (SPAA)";
		});
	});
	const counts = nameCounts();
	models.forEach(function (m) {
		m.variants.forEach(function (v) {
			if (counts[v.name] > 1) v.name += " (" + v.key.replace(/^.*\//, "") + ")";
		});
	});

	const byVariant = {};
	let allRanks = [];
	models.forEach(function (m) {
		// Names found on a playable vehicle come first, then alphabetically.
		m.variants.sort(function (a, b) {
			return (a.ranks.length ? 0 : 1) - (b.ranks.length ? 0 : 1) || compareNames(a.name, b.name);
		});
		m.variants.forEach(function (v) {
			byVariant[v.key] = m;
			allRanks = union(allRanks, v.ranks);
		});
	});

	/* ---- Battle rating range --------------------------------------------- */

	const hasRanks = allRanks.length > 0;
	const brRange = { min: hasRanks ? allRanks[0] : 0, max: hasRanks ? allRanks[allRanks.length - 1] : 0 };

	function brText(rank) {
		return (rank / 3 + 1).toFixed(1);
	}
	function filtering() {
		return hasRanks && (brRange.min > allRanks[0] || brRange.max < allRanks[allRanks.length - 1]);
	}
	function rangeText() {
		if (!filtering()) return "any battle rating";
		if (brRange.min === brRange.max) return "battle rating " + brText(brRange.min);
		return "battle ratings " + brText(brRange.min) + " to " + brText(brRange.max);
	}
	// Is this name carried by a vehicle inside the chosen range?
	function matches(variant) {
		if (!hasRanks) return true;
		return variant.ranks.some((r) => r >= brRange.min && r <= brRange.max);
	}
	// The names of a model that the range lets through; all of them if none do.
	function shownVariants(model) {
		const some = model.variants.filter(matches);
		return some.length ? some : model.variants;
	}
	function lowestRank(model) {
		let lowest = Infinity;
		model.variants.forEach(function (v) {
			v.ranks.forEach(function (r) {
				if (r >= brRange.min && r <= brRange.max && r < lowest) lowest = r;
			});
		});
		return lowest;
	}
	// Every model of a set with a carrier in range, lowest battle rating first.
	function members(setId) {
		return models
			.filter((m) => m.set === setId && m.variants.some(matches))
			.map((m) => ({ model: m, rank: lowestRank(m), name: shownVariants(m)[0].name }))
			.sort((a, b) => a.rank - b.rank || compareNames(a.name, b.name))
			.map((x) => x.model);
	}

	/* ---- Colours --------------------------------------------------------
	 * Eight series colours for a dark surface, in a fixed order that keeps
	 * neighbouring slots apart for colour-blind readers. Past eight lines the
	 * colours repeat with a different dash, so a line is told apart by colour
	 * and dash together. A missile keeps its slot for as long as it is shown.
	 */
	const SERIES = ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#0aac23", "#9887ef", "#eb6263"];
	const DASHES = [[], [8, 5], [2, 4], [12, 4, 2, 4]];
	const MAX = SERIES.length * DASHES.length;
	const SURFACE = "#181818";
	const TEXT = "#d8d8d8";
	const TEXT_2 = "#b8b8b8";
	const GRID = "#2a2a2a";
	const TARGET = "#8a8a8a";

	function lookOf(slot) {
		return { color: SERIES[slot % SERIES.length], dash: DASHES[Math.floor(slot / SERIES.length)] };
	}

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
				return v > 0 ? v + " m/s, flying away" : -v + " m/s, approaching";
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

	// Dragging a slider fires many events; redraw at most once per frame.
	let updateQueued = false;
	function requestUpdate() {
		if (updateQueued) return;
		updateQueued = true;
		const run = function () {
			updateQueued = false;
			update();
		};
		if (window.requestAnimationFrame) window.requestAnimationFrame(run);
		else window.setTimeout(run, 0);
	}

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
			requestUpdate();
		});
		field.append(label, output, input);
		document.getElementById(s.group).append(field);
	});

	const carrierHint = document.createElement("span");
	carrierHint.className = "mf-hint";
	carrierHint.textContent = "Missiles of anti-air vehicles start on the ground at rest, so the carrier does not apply to them.";
	carrierHint.hidden = true;
	document.getElementById("mf-carrier").append(carrierHint);

	/* ---- Selection ------------------------------------------------------
	 * Either a whole set (activeSet), which follows the battle rating range,
	 * or whatever was put together by hand.
	 */

	const selected = []; // { model, slot, pick }: pick is the name the reader chose, if any
	let activeSet = null;

	function freeSlot() {
		for (let i = 0; i < MAX; i++) {
			if (!selected.some((s) => s.slot === i)) return i;
		}
		return -1;
	}
	function addModel(model, pick) {
		const slot = freeSlot();
		if (!model || slot < 0 || selected.some((s) => s.model === model)) return;
		selected.push({ model: model, slot: slot, pick: pick || null });
	}
	function removeModel(model) {
		const i = selected.findIndex((s) => s.model === model);
		if (i >= 0) selected.splice(i, 1);
	}
	function applySet() {
		const want = members(activeSet).slice(0, MAX);
		for (let i = selected.length - 1; i >= 0; i--) {
			if (want.indexOf(selected[i].model) < 0) selected.splice(i, 1);
		}
		want.forEach(function (model) {
			addModel(model, null);
		});
		selected.forEach(function (s) {
			s.pick = null;
		});
		selected.sort((a, b) => want.indexOf(a.model) - want.indexOf(b.model));
	}

	// The names a line stands for, the chosen one first.
	function variantsOf(sel) {
		const list = shownVariants(sel.model).slice();
		if (sel.pick) {
			const i = list.findIndex((v) => v.key === sel.pick);
			if (i > 0) list.unshift(list.splice(i, 1)[0]);
			if (i < 0) {
				const picked = sel.model.variants.find((v) => v.key === sel.pick);
				if (picked) list.unshift(picked);
			}
		}
		return list;
	}
	function shortName(sel) {
		const list = variantsOf(sel);
		return list[0].name + (list.length > 1 ? " +" + (list.length - 1) : "");
	}
	function fullName(sel) {
		return variantsOf(sel)
			.map((v) => v.name)
			.join(", ");
	}
	function ranksOf(sel) {
		return variantsOf(sel).reduce((all, v) => union(all, v.ranks), []);
	}
	function typeText(model) {
		const set = SETS.find((s) => s.id === model.set);
		return (set ? set.label : "Other") + ", " + (SEEKER[model.seeker] || SEEKER.other);
	}

	/* ---- Sets and battle rating controls ---------------------------------- */

	const setButtons = {};
	SETS.forEach(function (set) {
		const button = document.createElement("button");
		button.type = "button";
		button.className = "mf-set";
		button.title = "Show all " + set.what;
		const label = document.createElement("span");
		label.textContent = set.label;
		const count = document.createElement("span");
		count.className = "mf-set-count";
		button.append(label, count);
		button.addEventListener("click", function () {
			if (activeSet === set.id) {
				activeSet = null;
				selected.length = 0;
			} else {
				activeSet = set.id;
				applySet();
			}
			update();
		});
		setsEl.append(button);
		setButtons[set.id] = { button: button, count: count };
	});
	const clearButton = document.createElement("button");
	clearButton.type = "button";
	clearButton.className = "mf-set";
	clearButton.textContent = "Clear";
	clearButton.addEventListener("click", function () {
		activeSet = null;
		selected.length = 0;
		update();
	});
	setsEl.append(clearButton);

	function renderSets() {
		SETS.forEach(function (set) {
			const ui = setButtons[set.id];
			const n = members(set.id).length;
			ui.count.textContent = String(n);
			ui.button.disabled = n === 0 && activeSet !== set.id;
			ui.button.setAttribute("aria-pressed", activeSet === set.id ? "true" : "false");
		});
		clearButton.disabled = selected.length === 0;

		if (!activeSet) {
			setHintEl.textContent =
				"Pick a set to show all of its missiles at " + rangeText() + ". Missiles that fly identically share one line.";
			return;
		}
		const set = SETS.find((s) => s.id === activeSet);
		const all = members(activeSet);
		if (!all.length) {
			setHintEl.textContent = set.label + ": no " + set.what + " at " + rangeText() + ".";
			return;
		}
		const names = all.reduce((n, m) => n + m.variants.filter(matches).length, 0);
		const missiles = names + (names === 1 ? " missile" : " missiles");
		let text = set.label + ": " + set.what + ". ";
		text += all.length === names ? missiles : all.length + (all.length === 1 ? " line for " : " lines for ") + missiles;
		text += " at " + rangeText() + ".";
		if (all.length > MAX) {
			text += " Showing the first " + MAX + " by battle rating; narrow the range to see the rest.";
		}
		setHintEl.textContent = text;
	}

	if (hasRanks) {
		allRanks.forEach(function (rank) {
			[brMinEl, brMaxEl].forEach(function (el) {
				const option = document.createElement("option");
				option.value = String(rank);
				option.textContent = brText(rank);
				el.append(option);
			});
		});
		brMinEl.value = String(brRange.min);
		brMaxEl.value = String(brRange.max);
		const onRange = function (changed) {
			let lo = Number(brMinEl.value);
			let hi = Number(brMaxEl.value);
			// Keep the range the right way round by moving the other end along.
			if (lo > hi) {
				if (changed === brMinEl) hi = lo;
				else lo = hi;
			}
			brRange.min = lo;
			brRange.max = hi;
			brMinEl.value = String(lo);
			brMaxEl.value = String(hi);
			if (activeSet) applySet();
			update();
		};
		brMinEl.addEventListener("change", function () {
			onRange(brMinEl);
		});
		brMaxEl.addEventListener("change", function () {
			onRange(brMaxEl);
		});
	} else {
		// No vehicle data in this build: nothing to filter by.
		brMinEl.parentNode.hidden = true;
	}

	/* ---- Picker ----------------------------------------------------------- */

	function renderPicker() {
		addEl.replaceChildren();
		const placeholder = document.createElement("option");
		placeholder.value = "";
		placeholder.textContent = "Add a missile…";
		addEl.append(placeholder);

		const pool = [];
		models.forEach(function (m) {
			if (selected.some((s) => s.model === m)) return;
			m.variants.forEach(function (v) {
				pool.push({ model: m, variant: v });
			});
		});
		let listed = 0;
		function group(label, items) {
			if (!items.length) return;
			const optgroup = document.createElement("optgroup");
			optgroup.label = label;
			items
				.sort((a, b) => compareNames(a.variant.name, b.variant.name))
				.forEach(function (item) {
					const option = document.createElement("option");
					option.value = item.variant.key;
					option.textContent = item.variant.name;
					optgroup.append(option);
				});
			addEl.append(optgroup);
			listed += items.length;
		}
		const carried = (item) => !hasRanks || item.variant.ranks.length > 0;
		SETS.forEach(function (set) {
			const kind = set.id === "spaa" ? "" : ", " + SEEKER[{ fox1: "sarh", fox2: "ir", fox3: "arh" }[set.id]];
			group(
				set.label + kind,
				pool.filter((item) => item.model.set === set.id && carried(item) && matches(item.variant))
			);
		});
		group(
			"Other guidance",
			pool.filter((item) => item.model.set === "other" && carried(item) && matches(item.variant))
		);
		group(
			"Not on a playable vehicle",
			pool.filter((item) => !carried(item))
		);

		const full = selected.length >= MAX;
		addEl.disabled = full;
		addHintEl.textContent = full
			? "The comparison holds up to " + MAX + " lines. Remove one to add another."
			: listed + " missiles to choose from" + (filtering() ? ", carried at " + rangeText() + " or not carried at all." : ".");
	}
	addEl.addEventListener("change", function () {
		const model = byVariant[addEl.value];
		if (model) {
			activeSet = null;
			addModel(model, addEl.value);
			update();
		}
	});

	/* ---- Legend ----------------------------------------------------------- */

	const SVG = "http://www.w3.org/2000/svg";
	function lineKey(look) {
		const svg = document.createElementNS(SVG, "svg");
		svg.setAttribute("class", "mf-key");
		svg.setAttribute("viewBox", "0 0 28 8");
		svg.setAttribute("aria-hidden", "true");
		const line = document.createElementNS(SVG, "line");
		line.setAttribute("x1", "1");
		line.setAttribute("y1", "4");
		line.setAttribute("x2", "27");
		line.setAttribute("y2", "4");
		line.setAttribute("stroke", look.color);
		line.setAttribute("stroke-width", "2");
		line.setAttribute("stroke-linecap", look.dash.length ? "butt" : "round");
		if (look.dash.length) line.setAttribute("stroke-dasharray", look.dash.join(" "));
		svg.append(line);
		return svg;
	}

	// Pointing at a legend entry or a table row picks its line out of the crowd.
	function pointsAt(el, model) {
		el.addEventListener("pointerenter", function () {
			highlight(model);
		});
		el.addEventListener("pointerleave", function () {
			highlight(null);
		});
		el.addEventListener("focusin", function () {
			highlight(model);
		});
		el.addEventListener("focusout", function () {
			highlight(null);
		});
	}

	function renderLegend() {
		legendEl.replaceChildren();
		selected.forEach(function (s) {
			const item = document.createElement("li");
			item.className = "mf-chip";
			const name = document.createElement("span");
			name.textContent = shortName(s);
			if (variantsOf(s).length > 1) item.title = fullName(s);
			const remove = document.createElement("button");
			remove.type = "button";
			remove.textContent = "×";
			remove.setAttribute("aria-label", "Remove " + fullName(s));
			remove.addEventListener("click", function () {
				activeSet = null;
				removeModel(s.model);
				update();
			});
			item.append(lineKey(lookOf(s.slot)), name, remove);
			pointsAt(item, s.model);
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
				// With many lines update() switches this to the single nearest line.
				interaction: { mode: "index", axis: "x", intersect: false },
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
									borderColor: item.dataset.mfColor,
									backgroundColor: item.dataset.mfColor,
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

	// model: the missile a line belongs to; null for the target's own path.
	function dataset(label, look, data, model) {
		const isTarget = !model;
		// One marker per line, ringed in the surface colour: missiles where they
		// end up, the target (a diamond) where it is at launch.
		const marked = isTarget ? 0 : data.length - 1;
		return {
			label: label,
			data: data,
			mfModel: model,
			mfColor: look.color,
			borderColor: look.color,
			backgroundColor: look.color,
			borderWidth: isTarget ? 1 : 2,
			borderDash: look.dash,
			borderJoinStyle: "round",
			borderCapStyle: look.dash.length ? "butt" : "round",
			tension: 0,
			order: 1,
			// Let a marker sitting on the edge of the plot be drawn in full.
			clip: 10,
			pointStyle: isTarget ? "rectRot" : "circle",
			pointRadius: function (ctx) {
				if (ctx.dataIndex !== marked) return 0;
				return isTarget ? 7 : 5;
			},
			pointHoverRadius: isTarget ? 7 : 5,
			pointBackgroundColor: look.color,
			pointBorderColor: SURFACE,
			pointBorderWidth: 2,
			pointHoverBorderColor: SURFACE,
			pointHoverBorderWidth: 2,
		};
	}

	// Fade every line but one; null restores them all.
	function highlight(model) {
		Object.keys(charts).forEach(function (k) {
			const chart = charts[k];
			chart.data.datasets.forEach(function (ds) {
				if (!ds.mfModel) return;
				const faded = model && ds.mfModel !== model;
				const color = faded ? ds.mfColor + "33" : ds.mfColor;
				ds.borderColor = color;
				ds.pointBackgroundColor = color;
				ds.borderWidth = model && !faded ? 3 : 2;
				ds.order = model && !faded ? 0 : 1;
			});
			chart.update("none");
		});
	}

	/* ---- Results table -------------------------------------------------- */

	const STATUS = {
		hit: "Reaches the target",
		miss: "Misses the target",
		timeout: "Runs out of flight time",
		ground: "Hits the ground",
		stalled: "Runs out of speed",
	};

	function ratingText(ranks) {
		if (!ranks.length) return "—";
		const lo = brText(ranks[0]);
		const hi = brText(ranks[ranks.length - 1]);
		return lo === hi ? lo : lo + " – " + hi;
	}

	// value: what a column sorts by; text: what it shows.
	const COLUMNS = [
		{ id: "name", label: "Missile", value: (run) => run.names.toLowerCase() },
		{ id: "type", label: "Type", value: (run) => run.type, text: (run) => run.type },
		{
			id: "rating",
			label: "BR",
			title: "Battle rating of the vehicles that carry it, in realistic battles",
			numeric: true,
			value: (run) => (run.ranks.length ? run.ranks[0] : Infinity),
			text: (run) => ratingText(run.ranks),
		},
		{
			id: "status",
			label: "Result",
			value: (run) => STATUS[run.summary.status] || run.summary.status,
			text: (run) => STATUS[run.summary.status] || run.summary.status,
		},
		{
			id: "time",
			label: "Flight time",
			numeric: true,
			value: (run) => run.summary.flightTime,
			text: (run) => run.summary.flightTime.toFixed(1) + " s",
		},
		{
			id: "top",
			label: "Top speed",
			numeric: true,
			value: (run) => run.summary.maxSpeed,
			text: (run) => speedText(run.summary.maxSpeed, run.summary.maxMach),
		},
		{
			id: "end",
			label: "End speed",
			numeric: true,
			value: (run) => run.summary.endSpeed,
			text: (run) => speedText(run.summary.endSpeed, run.summary.endMach),
		},
		{
			id: "flown",
			label: "Distance flown",
			numeric: true,
			value: (run) => run.summary.travelled,
			text: (run) => km(run.summary.travelled),
		},
		{
			id: "peak",
			label: "Highest point",
			numeric: true,
			value: (run) => run.summary.peakAlt,
			text: (run) => km(run.summary.peakAlt),
		},
	];

	// Click a heading to sort by it, again to reverse, a third time to go back
	// to the order of the legend.
	const sorting = { id: null, dir: 1 };
	let lastRuns = [];
	const headings = {};
	COLUMNS.forEach(function (column) {
		const th = document.createElement("th");
		if (column.numeric) th.className = "mf-num";
		const button = document.createElement("button");
		button.type = "button";
		button.textContent = column.label;
		if (column.title) button.title = column.title;
		button.addEventListener("click", function () {
			if (sorting.id !== column.id) {
				sorting.id = column.id;
				sorting.dir = 1;
			} else if (sorting.dir === 1) {
				sorting.dir = -1;
			} else {
				sorting.id = null;
			}
			renderResults(lastRuns);
		});
		th.append(button);
		resultsHead.append(th);
		headings[column.id] = th;
	});

	function cell(text, numeric) {
		const td = document.createElement("td");
		if (numeric) td.className = "mf-num";
		td.textContent = text;
		return td;
	}

	function renderResults(runs) {
		lastRuns = runs;
		COLUMNS.forEach(function (column) {
			const th = headings[column.id];
			if (sorting.id === column.id) th.setAttribute("aria-sort", sorting.dir === 1 ? "ascending" : "descending");
			else th.removeAttribute("aria-sort");
		});

		const rows = runs.slice();
		const column = COLUMNS.find((c) => c.id === sorting.id);
		if (column) {
			rows.sort(function (a, b) {
				const x = column.value(a);
				const y = column.value(b);
				const order = typeof x === "number" ? (x === y ? 0 : x < y ? -1 : 1) : compareNames(String(x), String(y));
				return order * sorting.dir;
			});
		}

		resultsBody.replaceChildren();
		rows.forEach(function (run) {
			const tr = document.createElement("tr");
			COLUMNS.forEach(function (c) {
				if (c.id === "name") {
					const td = document.createElement("td");
					const name = document.createElement("span");
					name.textContent = " " + run.names;
					td.append(lineKey(run.look), name);
					tr.append(td);
				} else {
					tr.append(cell(c.text(run), c.numeric));
				}
			});
			pointsAt(tr, run.model);
			resultsBody.append(tr);
		});
		if (!rows.length) {
			const tr = document.createElement("tr");
			const td = cell("Add a missile or pick a set to see its flight.");
			td.colSpan = COLUMNS.length;
			tr.append(td);
			resultsBody.append(tr);
		}
	}

	/* ---- Update --------------------------------------------------------- */

	function update() {
		// Many lines at once: sample more coarsely to keep the page responsive.
		const many = selected.length > SERIES.length;
		const sample = many ? 0.2 : 0.1;

		const runs = selected.map(function (s) {
			const result = Sim.simulate(s.model.sim, shot, { sampleDt: sample });
			return {
				model: s.model,
				look: lookOf(s.slot),
				label: shortName(s),
				names: fullName(s),
				type: typeText(s.model),
				ranks: ranksOf(s),
				points: result.points,
				summary: result.summary,
			};
		});

		const trajectory = [];
		const speed = [];
		const distance = [];
		let longest = 0;
		runs.forEach(function (run) {
			const pts = run.points;
			longest = Math.max(longest, pts[pts.length - 1].t);
			trajectory.push(
				dataset(
					run.label,
					run.look,
					pts.map((p) => ({ x: p.x / 1000, y: p.y / 1000, t: p.t })),
					run.model
				)
			);
			speed.push(
				dataset(
					run.label,
					run.look,
					pts.map((p) => ({ x: p.t, y: p.v, t: p.t, mach: p.mach })),
					run.model
				)
			);
			distance.push(
				dataset(
					run.label,
					run.look,
					pts.map((p) => ({ x: p.t, y: p.range / 1000, t: p.t })),
					run.model
				)
			);
		});

		// The target's own path, on the same clock as the missiles.
		const targetPath = [];
		for (let i = 0; i * sample <= longest + 1e-9; i++) {
			const t = i * sample;
			targetPath.push({ x: (shot.targetDist + shot.targetSpeed * t) / 1000, y: shot.targetAlt / 1000, t: t });
		}
		if (!targetPath.length) targetPath.push({ x: shot.targetDist / 1000, y: shot.targetAlt / 1000, t: 0 });
		trajectory.push(dataset("Target", { color: TARGET, dash: [] }, targetPath, null));

		// Keep a flat, level flight from collapsing the altitude axis.
		const alts = [shot.targetAlt];
		runs.forEach(function (run) {
			alts.push(run.points[0].y, run.summary.peakAlt);
		});
		if (!runs.length) alts.push(shot.carrierAlt);
		const yScale = charts.trajectory.options.scales.y;
		yScale.suggestedMin = Math.max(0, Math.min.apply(null, alts) / 1000 - 1);
		yScale.suggestedMax = Math.max.apply(null, alts) / 1000 + 1;
		charts.speed.options.scales.y.min = 0;
		charts.distance.options.scales.y.min = 0;

		charts.trajectory.data.datasets = trajectory;
		charts.speed.data.datasets = speed;
		charts.distance.data.datasets = distance;
		Object.keys(charts).forEach(function (k) {
			// A tooltip listing every line stops being readable past a handful.
			const interaction = charts[k].options.interaction;
			interaction.mode = many ? "nearest" : "index";
			interaction.axis = many ? "xy" : "x";
			charts[k].update("none");
		});

		carrierHint.hidden = !selected.some((s) => s.model.sim.surfaceLaunched);
		renderSets();
		renderPicker();
		renderLegend();
		renderResults(runs);
	}

	/* ---- Start ---------------------------------------------------------- */

	["us_aim7f_sparrow", "us_aim9l_sidewinder"].forEach(function (key) {
		addModel(byVariant[key], key);
	});
	if (!selected.length) addModel(models[0], null);
	update();
})();
