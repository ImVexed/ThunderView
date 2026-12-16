<script lang="ts">
	import { page } from '$app/state';
	import { PAGES } from '#lib/pages.ts';
</script>

<svelte:head><title>{page.status}: ThunderView</title></svelte:head>

<h1>{page.status === 404 ? 'Nothing on this scope' : 'This page broke'}</h1>
<p class="lead">{page.status === 404 ? 'There is no page at this address.' : page.error?.message}</p>
<ul>
	{#each PAGES as { path, title, question } (path)}<li><a href={path}>{title}</a>: {question}</li>{/each}
</ul>

<style>
	ul {
		display: grid;
		gap: 6px;
		margin-top: 20px;
	}
</style>
