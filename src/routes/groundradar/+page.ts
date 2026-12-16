import { redirect } from '@sveltejs/kit';

// Ground radars share a page with the missiles they guide.
export const load = () => redirect(308, '/sam/');
