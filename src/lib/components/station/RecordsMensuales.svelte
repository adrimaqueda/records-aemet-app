<!--
@component
RecordsMensuales.svelte — tabla con el día más caluroso, la noche más cálida
y la noche más fría de cada mes. Resalta en color los que son además el récord absoluto y en
negrita los del año en curso.
-->
<script>
	import { fmtTemp, fmtDateShort, MESES } from "#lib/utils/format.js";
	import { FAMILIAS, FAMILIA_LARGO, FAMILIA_TIPOS } from "#lib/data/data.js";
	import { hoy } from "#lib/utils/age.js";
	import ProvisionalTag from "#lib/components/ui/ProvisionalTag.svelte";

	let { detail } = $props();

	const currentYear = $derived(hoy().slice(0, 4));

	/** ¿Es este registro mensual el récord absoluto vigente de su familia?
	 *  Se marca en color para que coincida con las cards de arriba. */
	const esAbsoluto = (r, fam) => r?.fecha === detail.vigentes[FAMILIA_TIPOS[fam].absoluto]?.fecha;
</script>

<section>
	<div class="section-head">
		<h2>Récords mensuales</h2>
		<p class="caption">El día más caluroso, la noche más cálida y la noche más fría de cada mes.</p>
		<p class="caption keys">
			<span class="key">
				{#each FAMILIAS as fam (fam)}
					<span class="dot" style:background="var(--{fam})"></span>
				{/each}
				récord absoluto.
			</span>
			<span class="key">
				<b>En negrita</b>
				, récord de {currentYear}
			</span>
		</p>
	</div>

	<table>
		<thead>
			<tr>
				<th class="mes-col">Mes</th>
				{#each FAMILIAS as fam (fam)}
					<th>{FAMILIA_LARGO[fam]}</th>
				{/each}
			</tr>
		</thead>
		<tbody>
			{#each detail.mensuales as m (m.mes)}
				<tr>
					<th scope="row" class="mes">
						<span class="mes-largo">{MESES[m.mes]}</span>
						<span class="mes-corto" aria-hidden="true">{MESES[m.mes].slice(0, 3)}</span>
					</th>
					{#each FAMILIAS as fam (fam)}
						{@const r = m[fam]}
						<td
							class:absoluto={r && esAbsoluto(r, fam)}
							class:anio={r?.fecha.startsWith(currentYear)}
							style:--fam="var(--{fam})"
						>
							{#if r}
								<span class="t">{fmtTemp(r.valor)}</span>
								<span class="d">
									{fmtDateShort(r.fecha)}{#if r.provisional}<ProvisionalTag />{/if}
								</span>
							{:else}
								<span class="t empty">—</span>
							{/if}
						</td>
					{/each}
				</tr>
			{/each}
		</tbody>
	</table>
</section>

<style>
	.section-head {
		margin-bottom: 1.1rem;
	}
	.section-head h2 {
		margin: 0;
		font-size: 1.15rem;
		font-weight: 700;
		letter-spacing: -0.02em;
		color: var(--ink);
	}
	.caption {
		margin: 0.3rem 0 0;
		font-size: 0.82rem;
		color: var(--faint);
	}
	.keys {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.3rem 0.5cap;
		margin-top: 0.45rem;
	}
	.key {
		display: inline-flex;
		align-items: center;
	}
	.key b {
		color: var(--ink);
	}
	.dot {
		width: 8px;
		height: 8px;
		border-radius: 50%;
		margin-left: 1px;
	}
	.dot:first-child {
		margin-left: 5px;
	}
	.dot:last-of-type {
		margin-right: 5px;
	}

	table {
		width: 100%;
		border-collapse: collapse;
		font-variant-numeric: tabular-nums;
	}
	thead th {
		text-align: left;
		font-size: 0.72rem;
		font-weight: 600;
		text-transform: uppercase;
		letter-spacing: 0.07em;
		color: var(--faint);
		padding: 0 0.5rem 0.6rem;
		border-bottom: 1px solid var(--line-strong);
	}
	thead .mes-col {
		width: 16%;
	}
	tbody tr {
		transition: background 0.12s ease;
	}
	tbody tr:hover {
		background: color-mix(in srgb, var(--bg) 60%, transparent);
	}
	td,
	tbody th {
		padding: 0.7rem 0.5rem;
		border-bottom: 1px solid var(--line);
		vertical-align: baseline;
	}
	.mes {
		text-align: left;
		font-weight: 600;
		text-transform: capitalize;
		color: var(--muted);
		font-size: 0.9rem;
	}
	td {
		position: relative;
	}
	/* Base: el resto de récords, apagados. */
	.t {
		display: block;
		font-size: 0.98rem;
		font-weight: 500;
		color: var(--muted);
		letter-spacing: -0.01em;
	}
	.t.empty {
		color: var(--faint);
		font-weight: 400;
	}
	.d {
		display: flex;
		flex-wrap: wrap;
		margin-top: 0.1rem;
		font-size: 0.76rem;
		color: var(--faint);
	}
	/* Récord de este año: en negrita y con el texto a tono normal. */
	.anio .t {
		font-weight: 700;
		color: var(--ink);
	}
	.anio .d {
		color: var(--ink);
	}
	/* Récord absoluto: en color de familia (como las cards) + negrita y marca
	   lateral. Gana en especificidad al estilo de "este año". */
	.absoluto .t {
		font-weight: 700;
		color: var(--fam);
	}
	.absoluto .d {
		color: var(--ink);
	}
	.absoluto::before {
		content: "";
		position: absolute;
		left: 0;
		top: 0.65rem;
		bottom: 0.65rem;
		width: 3px;
		border-radius: 999px;
		background: var(--fam);
	}

	.mes-corto {
		display: none;
	}
	/* Con tres familias, en móvil el mes se abrevia y las cabeceras encogen
	   para que las cuatro columnas quepan sin scroll. */
	@media (max-width: 520px) {
		.t {
			font-size: 0.86rem;
		}
		.d {
			font-size: 0.7rem;
		}
		thead th {
			font-size: 0.62rem;
			letter-spacing: 0.04em;
		}
		td,
		tbody th {
			padding: 0.55rem 0.25rem;
		}
		/* Oculto a la vista pero no al lector de pantalla (la abreviatura es
		   aria-hidden). */
		.mes-largo {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip: rect(0, 0, 0, 0);
			white-space: nowrap;
		}
		.mes-corto {
			display: inline;
		}
	}
</style>
