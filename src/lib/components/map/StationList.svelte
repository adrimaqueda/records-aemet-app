<!--
@component
StationList.svelte — vista de lista: el mapa como tabla. Lista lo mismo que pinta el
mapa (familia y filtro de año incluidos), filtrable por provincia y nombre y
ordenable por columna. Cada nombre vuelve al mapa con la estación abierta.

En escritorio ocupa el hueco del mapa a la derecha de la columna de la HUD; en
móvil, la pantalla entera.

Props:
  items:    [{ s, ult }] — las estaciones visibles en el mapa.
  familia, titulo: contexto de la cabecera.
  onSelect: (indicativo) => void.
  onClose:  () => void.
-->
<script>
	import { onMount } from "svelte";
	import { capWords, fmtDateShort, fmtProvincia, fmtTemp } from "#lib/utils/format.js";
	import { buscarEstaciones, indiceEstaciones } from "#lib/data/buscar.js";

	let { items, familia, titulo, onSelect, onClose } = $props();

	const uid = $props.id();
	const PASO = 100;
	let provincia = $state("");
	let q = $state("");
	let orden = $state({ col: "fecha", desc: true });
	/** @type {HTMLElement | undefined} */
	let raiz = $state();

	const provincias = $derived(
		[...new Set(items.map((x) => x.s.provincia))]
			.filter(Boolean)
			.sort((a, b) => fmtProvincia(a).localeCompare(fmtProvincia(b), "es")),
	);

	const filtradas = $derived.by(() => {
		let xs = provincia ? items.filter((x) => x.s.provincia === provincia) : items;
		if (q.trim()) {
			const ok = new Set(
				buscarEstaciones(indiceEstaciones(xs.map((x) => x.s)), q, Infinity).map(
					(s) => s.indicativo,
				),
			);
			xs = xs.filter((x) => ok.has(x.s.indicativo));
		}
		const { col, desc } = orden;
		const val = (x) =>
			col === "nombre"
				? x.s.nombre
				: col === "valor"
					? (x.ult?.valor ?? -Infinity)
					: (x.ult?.fecha ?? "");
		const sign = desc ? -1 : 1;
		return [...xs].sort((a, b) => {
			const va = val(a);
			const vb = val(b);
			const c = typeof va === "string" ? va.localeCompare(vb, "es") : va - vb;
			return sign * c || a.s.nombre.localeCompare(b.s.nombre, "es");
		});
	});

	// Cuántas filas se pintan: de 100 en 100. Vuelve a 100 al filtrar u ordenar.
	let mostradas = $derived.by(() => {
		filtradas;
		return PASO;
	});

	function ordenarPor(col) {
		orden = orden.col === col ? { col, desc: !orden.desc } : { col, desc: col !== "nombre" };
	}
	const ariaSort = (col) =>
		orden.col === col ? (orden.desc ? "descending" : "ascending") : undefined;

	onMount(() => {
		raiz?.querySelector("h2")?.focus();
	});

	function onkeydown(e) {
		if (e.key === "Escape") {
			e.preventDefault();
			onClose();
		}
	}
</script>

{#snippet th(col, texto, cls = "")}
	<th scope="col" class={cls} aria-sort={ariaSort(col)}>
		<button type="button" onclick={() => ordenarPor(col)}>
			{texto}
			<span class="flecha" aria-hidden="true">
				{orden.col === col ? (orden.desc ? "↓" : "↑") : ""}
			</span>
		</button>
	</th>
{/snippet}

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<section
	class="lista"
	bind:this={raiz}
	aria-labelledby="{uid}-t"
	style:--accent="var(--{familia})"
	{onkeydown}
>
	<header>
		<div>
			<h2 id="{uid}-t" tabindex="-1">{titulo}</h2>
			<p class="sub">
				{filtradas.length.toLocaleString("es-ES")} de {items.length.toLocaleString("es-ES")} estaciones
			</p>
		</div>
		<button class="cerrar" type="button" onclick={onClose}>
			<span aria-hidden="true">←</span>
			Mapa
		</button>
	</header>

	<div class="filtros">
		<label>
			<span>Provincia</span>
			<select bind:value={provincia}>
				<option value="">Todas</option>
				{#each provincias as p (p)}
					<option value={p}>{fmtProvincia(p)}</option>
				{/each}
			</select>
		</label>
		<label>
			<span>Buscar</span>
			<input
				type="search"
				bind:value={q}
				placeholder="Nombre o provincia"
				autocomplete="off"
				spellcheck="false"
			/>
		</label>
	</div>

	<div class="tabla">
		<table>
			<thead>
				<tr>
					{@render th("nombre", "Estación")}
					<th scope="col" class="sm-oculta">Altitud</th>
					{@render th("valor", "Récord", "r")}
					{@render th("fecha", "Fecha", "r")}
				</tr>
			</thead>
			<tbody>
				{#each filtradas.slice(0, mostradas) as x (x.s.indicativo)}
					<tr>
						<td>
							<button class="estacion" type="button" onclick={() => onSelect(x.s.indicativo)}>
								{capWords(x.s.nombre)}
							</button>
							<span class="prov">{fmtProvincia(x.s.provincia)}</span>
						</td>
						<td class="sm-oculta num">{x.s.altitud} m</td>
						<td class="r">
							{#if x.ult}<span class="cifra" class:abs={x.ult.esAbsoluto}
									>{fmtTemp(x.ult.valor)}</span
								>{:else}—{/if}
						</td>
						<td class="r fecha">{x.ult ? fmtDateShort(x.ult.fecha) : "—"}</td>
					</tr>
				{/each}
			</tbody>
		</table>
		{#if filtradas.length === 0}
			<p class="vacio">Ninguna estación coincide con los filtros.</p>
		{:else if filtradas.length > mostradas}
			<button class="mas" type="button" onclick={() => (mostradas += PASO)}>
				Mostrar {Math.min(PASO, filtradas.length - mostradas)} más
			</button>
		{/if}
	</div>
</section>

<style>
	.lista {
		position: absolute;
		z-index: 8;
		top: 1rem;
		bottom: 1rem;
		left: calc(340px + 2rem);
		right: 5rem;
		display: flex;
		flex-direction: column;
		gap: 0.8rem;
		padding: 1rem 1.2rem;
		background: var(--surface);
		border: 1px solid var(--line);
		border-radius: var(--radius);
		box-shadow: var(--shadow);
		min-width: 0;
	}
	header {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 1rem;
	}
	h2 {
		margin: 0;
		font-size: 1rem;
		font-weight: 700;
	}
	h2:focus {
		outline: none;
	}
	.sub {
		margin: 0.15rem 0 0;
		font-size: 0.78rem;
		color: var(--muted);
	}
	.cerrar {
		flex: none;
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		height: 2.25rem;
		padding: 0 0.85rem;
		border: 1px solid var(--line-strong);
		border-radius: 999px;
		background: var(--surface);
		color: var(--ink);
		font: 600 0.85rem var(--font);
		cursor: pointer;
	}
	.filtros {
		display: flex;
		flex-wrap: wrap;
		gap: 0.6rem;
	}
	.filtros label {
		display: flex;
		flex-direction: column;
		gap: 0.2rem;
		flex: 1 1 10rem;
		min-width: 0;
	}
	.filtros span {
		font-size: 0.68rem;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		color: var(--faint);
	}
	.filtros select,
	.filtros input {
		box-sizing: border-box;
		height: 2.25rem;
		width: 100%;
		border: 1px solid var(--line-strong);
		border-radius: var(--radius-sm);
		padding: 0 0.6rem;
		background: var(--surface);
		color: var(--ink);
		font: 1rem var(--font);
	}
	.tabla {
		flex: 1;
		min-height: 0;
		overflow: auto;
		overscroll-behavior: contain;
	}
	table {
		width: 100%;
		border-collapse: collapse;
		font-size: 0.86rem;
		font-variant-numeric: tabular-nums;
	}
	thead th {
		position: sticky;
		top: 0;
		background: var(--surface);
		text-align: left;
		font-size: 0.68rem;
		text-transform: uppercase;
		letter-spacing: 0.06em;
		font-weight: 600;
		color: var(--faint);
		padding: 0 0.5rem 0.4rem;
		border-bottom: 1px solid var(--line);
		white-space: nowrap;
	}
	th button {
		all: unset;
		cursor: pointer;
	}
	th button:focus-visible {
		outline: 2px solid var(--ink);
		outline-offset: 2px;
	}
	th[aria-sort] {
		color: var(--ink);
	}
	.flecha {
		display: inline-block;
		width: 0.7em;
	}
	td {
		padding: 0.45rem 0.5rem;
		border-bottom: 1px solid var(--line);
		vertical-align: baseline;
	}
	.r {
		text-align: right;
	}
	.num,
	.fecha {
		color: var(--muted);
		white-space: nowrap;
	}
	.estacion {
		all: unset;
		cursor: pointer;
		font-weight: 600;
		color: var(--ink);
	}
	.estacion:hover {
		text-decoration: underline;
	}
	.estacion:focus-visible {
		outline: 2px solid var(--ink);
		outline-offset: 2px;
		border-radius: 3px;
	}
	.prov {
		display: block;
		font-size: 0.72rem;
		color: var(--faint);
	}
	.cifra {
		font-weight: 700;
		white-space: nowrap;
		color: color-mix(in srgb, var(--accent) 85%, black);
	}
	.cifra.abs {
		padding: 0.06rem 0.4rem;
		border-radius: 6px;
		background: color-mix(in srgb, var(--accent) 13%, transparent);
	}
	.vacio {
		margin: 1rem 0;
		color: var(--muted);
		font-size: 0.86rem;
	}
	.mas {
		display: block;
		margin: 0.8rem auto 0.2rem;
		height: 2.25rem;
		padding: 0 1rem;
		border: 1px solid var(--line-strong);
		border-radius: 999px;
		background: var(--surface);
		color: var(--ink);
		font: 600 0.85rem var(--font);
		cursor: pointer;
	}
	/* Móvil: pantalla completa, por encima de HUD y paneles. */
	@media (max-width: 699px) {
		.lista {
			position: fixed;
			inset: 0;
			z-index: 30;
			border: none;
			border-radius: 0;
			padding: 0.9rem 0.8rem 0;
		}
		.sm-oculta {
			display: none;
		}
		td,
		thead th {
			padding-inline: 0.3rem;
		}
	}
</style>
