<script lang="ts">
	import { page } from '$app/state';
	import { PAGES } from '#lib/pages.ts';
</script>

<svelte:head><title>{page.status} | ThunderView</title></svelte:head>

<h1>{page.status === 404 ? 'Page not found' : 'Error'}</h1>
<p>{page.status === 404 ? 'There is no page at this address.' : page.error?.message}</p>
<ul>
	{#each PAGES as { path, title } (path)}<li><a href={path}>{title}</a></li>{/each}
</ul>

<style>
	ul {
		display: grid;
		gap: 6px;
		margin-top: 20px;
	}
</style>
