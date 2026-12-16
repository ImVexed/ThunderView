import { redirect } from '@sveltejs/kit';

// The old site kept its first thermals page here.
export const load = () => redirect(308, '/ground-thermals/');
