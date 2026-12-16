import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [sveltekit({ adapter: adapter({ fallback: '404.html' }), compilerOptions: { runes: true } })],
	test: { include: ['tests/**/*.test.ts'], testTimeout: 60_000 }
});
