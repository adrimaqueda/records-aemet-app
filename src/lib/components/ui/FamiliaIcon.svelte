<!--
@component
FamiliaIcon.svelte — icono de trazo de cada familia de récord: sol (máxima),
luna (mínima alta) y copo (mínima baja). Toma el color del texto.
-->
<script>
	/** @type {{ fam: "max" | "min" | "frio", size?: number }} */
	let { fam, size = 13 } = $props();
</script>

<svg
	width={size}
	height={size}
	viewBox="0 0 24 24"
	fill="none"
	stroke="currentColor"
	stroke-width="2.4"
	stroke-linecap="round"
	stroke-linejoin="round"
	aria-hidden="true"
>
	{#if fam === "max"}
		<circle cx="12" cy="12" r="4" />
		<path
			d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"
		/>
	{:else if fam === "min"}
		<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />
	{:else}
		<path d="M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9 3.5l3 2.5 3-2.5M9 20.5l3-2.5 3 2.5" />
	{/if}
</svg>

<style>
	svg {
		flex: 0 0 auto;
		display: block;
	}
</style>
