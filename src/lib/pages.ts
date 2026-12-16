/** The site's pages, in menu order. `rows` names the count shown beside each title. */
export const PAGES = [
	{ path: '/ground-thermals/', title: 'Ground thermals', rows: 'ground' },
	{ path: '/air-thermals/', title: 'Air thermals', rows: 'air' },
	{ path: '/sam/', title: 'SAMs', rows: 'sams' },
	{ path: '/groundradar/', title: 'Ground radars', rows: 'groundRadars' },
	{ path: '/radar/', title: 'Air radars', rows: 'airRadars' },
	{ path: '/missile-flight/', title: 'Air-to-air missiles', rows: 'missiles' }
] as const;
