<!--
@component
StationSearch.svelte — buscador de estaciones (combobox accesible), en la
HUD del mapa. Con «/» se enfoca desde cualquier punto del mapa.

Los resultados van en el flujo, debajo del campo: la caja que lo contiene crece
mientras se escribe y vuelve a su tamaño al elegir o borrar. Teclado: ↑ ↓ para
moverse, Intro para abrir, Esc cierra la lista y, con la lista cerrada, borra.

Props:
  items:     [{ s, ult }] — todas las estaciones con su último récord de la familia.
  familia:   familia activa (colorea el punto de antigüedad, como el mapa).
  onSelect:  (indicativo) => void.
-->
<script>
	import { buscarEstaciones, indiceEstaciones } from "#lib/data/buscar.js";
	import { capWords, fmtProvincia } from "#lib/utils/format.js";
	import { ageLongLabel, daysSince } from "#lib/utils/age.js";
	import { colorForDays } from "#lib/utils/colors.js";
	import { prefetchStationDetail } from "#lib/data/data.js";

	let { items, familia, onSelect, placeholder = "Nombre, provincia o indicativo" } = $props();

	const uid = $props.id();
	let q = $state("");
	let abierto = $state(false);
	/** @type {HTMLInputElement | undefined} */
	let input = $state();

	const porInd = $derived(new Map(items.map((x) => [x.s.indicativo, x])));
	const indice = $derived(indiceEstaciones(items.map((x) => x.s)));
	const resultados = $derived(buscarEstaciones(indice, q).map((s) => porInd.get(s.indicativo)));
	// Opción activa: vuelve a la primera con cada consulta nueva.
	let activo = $derived.by(() => {
		resultados;
		return 0;
	});
	const visible = $derived(abierto && q.trim() !== "");

	export function focus() {
		input?.focus();
	}

	function elegir(x) {
		if (!x) return;
		onSelect(x.s.indicativo);
		q = "";
		abierto = false;
		// En móvil, cerrar el teclado para que se vea el mapa y la ficha.
		input?.blur();
	}

	function onkeydown(e) {
		const n = resultados.length;
		if (e.key === "ArrowDown" && n) {
			e.preventDefault();
			activo = abierto ? (activo + 1) % n : 0;
			abierto = true;
		} else if (e.key === "ArrowUp" && n) {
			e.preventDefault();
			activo = (activo - 1 + n) % n;
			abierto = true;
		} else if (e.key === "Enter") {
			if (visible && n) {
				e.preventDefault();
				elegir(resultados[activo]);
			}
		} else if (e.key === "Escape") {
			if (visible) abierto = false;
			else if (q) q = "";
			else return;
			// Que no cierre también la ficha de la estación abierta.
			e.preventDefault();
		}
	}
</script>

<div class="search">
	<label class="sr-only" for="{uid}-q">Buscar estación</label>
	<div class="field">
		<svg class="icon" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
			<circle cx="11" cy="11" r="7" fill="none" stroke="currentColor" stroke-width="2" />
			<path d="m20 20-3.5-3.5" stroke="currentColor" stroke-width="2" stroke-linecap="round" />
		</svg>
		<input
			bind:this={input}
			id="{uid}-q"
			type="search"
			role="combobox"
			autocomplete="off"
			spellcheck="false"
			enterkeyhint="go"
			{placeholder}
			aria-autocomplete="list"
			aria-expanded={visible}
			aria-controls="{uid}-lista"
			aria-activedescendant={visible && resultados.length ? `${uid}-op-${activo}` : undefined}
			bind:value={q}
			oninput={() => (abierto = true)}
			onfocus={() => (abierto = true)}
			onblur={() => (abierto = false)}
			{onkeydown}
		/>
	</div>

	<ul id="{uid}-lista" role="listbox" aria-label="Estaciones encontradas" hidden={!visible}>
		{#each resultados as x, i (x.s.indicativo)}
			<!-- El ratón no se lleva el foco del campo: la opción se elige al
			     soltar y el campo sigue activo para seguir escribiendo. El teclado
			     lo lleva el campo (patrón combobox), no cada opción. -->
			<!-- svelte-ignore a11y_click_events_have_key_events -->
			<li
				id="{uid}-op-{i}"
				role="option"
				aria-selected={i === activo}
				class:activo={i === activo}
				onmousedown={(e) => e.preventDefault()}
				onclick={() => elegir(x)}
				onpointerenter={() => {
					activo = i;
					prefetchStationDetail(x.s.indicativo);
				}}
			>
				<span class="nombre">{capWords(x.s.nombre)}</span>
				<span class="meta">
					{fmtProvincia(x.s.provincia)} · {x.s.altitud} m
				</span>
				{#if x.ult}
					{@const dias = daysSince(x.ult.fecha)}
					<span class="cuando">
						<span class="punto" style:background={colorForDays(familia, dias)}></span>
						{ageLongLabel(dias)}
					</span>
				{/if}
			</li>
		{/each}
	</ul>
	{#if visible && resultados.length === 0}
		<p class="vacio">Ninguna estación coincide con «{q.trim()}».</p>
	{/if}
	<p class="sr-only" role="status">
		{#if visible}
			{resultados.length === 0
				? "Sin resultados"
				: `${resultados.length} ${resultados.length === 1 ? "estación" : "estaciones"}`}
		{/if}
	</p>
</div>

<style>
	.search {
		display: flex;
		flex-direction: column;
		gap: 0.3rem;
		min-width: 0;
	}
	.field {
		position: relative;
	}
	.icon {
		position: absolute;
		left: 0.65rem;
		top: 50%;
		transform: translateY(-50%);
		color: var(--muted);
		pointer-events: none;
	}
	input {
		box-sizing: border-box;
		width: 100%;
		height: 2.25rem;
		padding: 0 0.7rem 0 2.05rem;
		border: 1px solid var(--line-strong);
		border-radius: var(--radius-sm);
		background: var(--surface);
		color: var(--ink);
		/* 16 px: por debajo, Safari en iOS hace zoom al enfocar. */
		font: 1rem/1 var(--font);
	}
	input::placeholder {
		color: var(--faint);
		font-size: 0.88rem;
	}
	input:focus {
		outline: 2px solid var(--ink);
		outline-offset: -1px;
		border-color: transparent;
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0.2rem;
		border: 1px solid var(--line);
		border-radius: var(--radius-sm);
		background: var(--surface);
		max-height: min(17rem, 38vh);
		overflow-y: auto;
		overscroll-behavior: contain;
	}
	ul[hidden] {
		display: none;
	}
	li {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
		column-gap: 0.6rem;
		padding: 0.4rem 0.5rem;
		border-radius: 7px;
		cursor: pointer;
	}
	li.activo {
		background: color-mix(in srgb, var(--line) 70%, var(--surface));
	}
	.nombre {
		font-size: 0.86rem;
		font-weight: 600;
		color: var(--ink);
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}
	.meta {
		grid-row: 2;
		font-size: 0.72rem;
		color: var(--muted);
	}
	.cuando {
		grid-row: 1 / span 2;
		grid-column: 2;
		align-self: center;
		display: inline-flex;
		align-items: center;
		gap: 0.35rem;
		font-size: 0.72rem;
		color: var(--muted);
		white-space: nowrap;
	}
	.punto {
		width: 9px;
		height: 9px;
		border-radius: 50%;
		border: 1px solid #1a1a1a;
	}
	.vacio {
		margin: 0;
		font-size: 0.78rem;
		color: var(--muted);
	}
</style>
