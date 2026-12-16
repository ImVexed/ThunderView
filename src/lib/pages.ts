export interface Page {
	path: string;
	title: string;
	question: string;
}

/** The site's pages, in menu order. */
export const PAGES = [
	{ path: '/ground-thermals/', title: 'Ground thermals', question: 'Who sees you through smoke and dark?' },
	{ path: '/air-thermals/', title: 'Air thermals', question: 'Which aircraft can spot you at night?' },
	{ path: '/sam/', title: 'SAM', question: 'How long until that missile arrives?' },
	{ path: '/groundradar/', title: 'Ground radar', question: 'Whose scope are you on?' },
	{ path: '/radar/', title: 'Air radar', question: 'Who sees and shoots first, head on?' },
	{ path: '/missile-flight/', title: 'Missiles', question: 'Which missile is still fast at the end?' }
] as const satisfies Page[];
