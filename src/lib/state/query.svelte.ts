import { afterNavigate, goto } from '$app/navigation';
import { page } from '$app/state';

type Value = string | number | string[];

function parse(text: string, like: Value): Value {
	if (Array.isArray(like)) return text ? text.split(',') : [];
	if (typeof like === 'number') return Number.isFinite(Number(text)) && text !== '' ? Number(text) : like;
	return text;
}

/**
 * Page settings kept in the address, so a view can be shared as a link. Only
 * settings that differ from their defaults are written.
 */
export function query<T extends Record<string, Value>>(defaults: T): T {
	const values = $state({ ...defaults }) as T;
	let ready = $state(false);

	afterNavigate(({ to }) => {
		for (const key in defaults) {
			const text = to?.url.searchParams.get(key);
			if (text !== null && text !== undefined) values[key] = parse(text, defaults[key]) as T[typeof key];
		}
		ready = true;
	});

	$effect(() => {
		if (!ready) return;
		const search = new URLSearchParams();
		for (const key in defaults) {
			const text = String(values[key]);
			if (text !== String(defaults[key])) search.set(key, text);
		}
		const text = search.size ? `?${search}` : '';
		if (text !== location.search) goto(location.pathname + text, { state: page.state, shallow: true, replace: true });
	});
	return values;
}
