<script>
	import { tick, untrack } from "svelte";
	import { page } from "$app/state";
	import { goto } from "$app/navigation";
	import Map from "#lib/components/map/Map.svelte";
	import MapControls from "#lib/components/map/MapControls.svelte";
	import StationsLayer from "#lib/components/map/StationsLayer.svelte";
	import StationPanel from "#lib/components/map/StationPanel.svelte";
	import RecientesPanel from "#lib/components/map/RecientesPanel.svelte";
	import StationSearch from "#lib/components/map/StationSearch.svelte";
	import StationList from "#lib/components/map/StationList.svelte";
	import Segmented from "#lib/components/ui/Segmented.svelte";
	import {
		fetchGeneradoEn,
		FAMILIAS,
		FAMILIA_DE,
		FAMILIA_DEF,
		FAMILIA_LARGO,
		FAMILIA_OPCIONES,
		FAMILIA_TIPOS,
	} from "#lib/data/data.js";
	import { ultimoVigenteEnFamilia, vigentesEnAnio } from "#lib/data/records.js";
	import { ageLongLabel, daysSince, relativeFromNow } from "#lib/utils/age.js";
	import { fmtTemp } from "#lib/utils/format.js";
	import { PAGE_META } from "#lib/seo.js";
	import { colorForDays } from "#lib/utils/colors.js";
	import { isMobile } from "#lib/utils/viewport.svelte.js";
	import { extent } from "d3-array";
	import { slide } from "svelte/transition";

	let { data } = $props();

	// $state.raw: el catálogo (cientos de estaciones) se sustituye entero y
	// nunca se muta, así que no hace falta el proxy profundo de $state.
	let stations = $state.raw([]);
	/** Fecha de la última actualización del dataset (`generadoEn`, la publica el pipeline). */
	let ultimaActualizacion = $state(null);
	let loading = $state(true);
	let error = $state(null);
	// La vista (familia, año y estación abierta) viaja en la URL para poder
	// compartirla: ?familia=min&anio=2024&estacion=5783. Aquí se lee la inicial;
	// el año y la estación se validan cuando llega el catálogo.
	const params = page.url.searchParams;
	let familia = $state(FAMILIAS.includes(params.get("familia")) ? params.get("familia") : "max");
	/** Año del filtro "récord vigente de" (null = todos los años). */
	let anio = $state(/^\d{4}$/.test(params.get("anio") ?? "") ? +params.get("anio") : null);
	const estacionInicial = params.get("estacion");
	/** HUD desplegada (todo) o compacta (solo título y filtro). En móvil
	 *  arranca compacta, como el panel de recientes, para no tapar el mapa. */
	let hudExpanded = $state(!isMobile.current);
	/** @type {{indicativo: string, color: string} | null} */
	let selected = $state(null);
	let mapRef = $state(null);
	/** Vuelo pedido antes de que existiera el mapa (estación abierta desde la URL). */
	let vueloPendiente = null;

	// --- Buscador de estaciones: campo en la HUD y vista de lista. Es la forma
	// de llegar a una estación sin ratón: los puntos del mapa van en un canvas.
	/** Vista de lista en lugar del mapa. */
	let listaAbierta = $state(false);
	/** @type {{ focus: () => void } | undefined} */
	let buscadorHud = $state();
	/** @type {HTMLButtonElement | undefined} */
	let listaBtn = $state();
	/** @type {{ focus: () => void } | undefined} */
	let fichaRef = $state();

	const viewPeninsula = $derived({
		center: [-3.7, 40.5],
		zoom: isMobile.current ? 5.2 : 6,
		label: "Península",
	});
	const viewCanarias = $derived({
		center: [-15.5, 28.3],
		zoom: isMobile.current ? 5.5 : 7,
		label: "Canarias",
	});

	$effect(() => {
		data.stations
			.then((s) => {
				stations = s;
				// Un año de la URL sin estaciones en esta familia se descarta.
				if (anio != null && !aniosOpts.includes(anio)) anio = null;
				if (estacionInicial) abrir(estacionInicial);
			})
			.catch((e) => (error = String(e)))
			.finally(() => {
				loading = false;
				// La fecha de actualización se pide después, para no competir en
				// ancho de banda con stations.json.
				fetchGeneradoEn()
					.then((t) => (ultimaActualizacion = t))
					.catch((e) => console.warn("No se pudo cargar la fecha de actualización", e));
			});
	});

	/** Por estación, su último récord vigente de la familia activa y el año en
	 *  que se fijó. Se calcula una sola vez por familia y lo reutilizan el
	 *  filtro de año, el GeoJSON y el panel de récords. */
	const conVigente = $derived(
		stations.map((s) => {
			const ult = ultimoVigenteEnFamilia(s, familia);
			return { s, ult, anio: ult ? +ult.fecha.slice(0, 4) : null };
		}),
	);

	/** Años en los que alguna estación tiene su récord vigente de la familia
	 *  activa, de más reciente a más antiguo. */
	const aniosOpts = $derived(
		[...new Set(conVigente.map((x) => x.anio))].filter((y) => y != null).sort((a, b) => b - a),
	);

	function setFamilia(v) {
		familia = v;
		selected = null;
		// El año elegido puede quedarse sin ninguna estación en la otra familia
		// (típico en años antiguos): en ese caso se vuelve a "cualquier año" en
		// vez de dejar el mapa vacío sin explicación. Se hace aquí y no en un
		// $effect para que el mapa no llegue a pintarse vacío un fotograma.
		if (anio != null && !aniosOpts.includes(anio)) anio = null;
	}

	/** Estaciones que se pintan: todas, o solo aquellas cuyo récord vigente de la
	 *  familia activa se fijó en el año seleccionado. */
	const visibles = $derived(anio == null ? conVigente : conVigente.filter((x) => x.anio === anio));

	const geojson = $derived.by(() => {
		const features = visibles
			.map(({ s, ult }) => ({
				type: "Feature",
				geometry: { type: "Point", coordinates: [s.lon, s.lat] },
				properties: {
					indicativo: s.indicativo,
					fam: familia,
					esAbsoluto: !!ult?.esAbsoluto,
					provisional: !!ult?.provisional,
					daysSinceRecord: daysSince(ult?.fecha) ?? 100000,
					// Con filtro de año, todas las estaciones mostradas son del mismo
					// año: la escala de antigüedad deja de informar y la capa pinta
					// todos los puntos igual.
					uniforme: anio != null,
				},
			}))
			// Los más antiguos primero → los frescos quedan al final y se pintan
			// ENCIMA (mayor z). Los círculos respetan este orden de dibujado.
			.sort((a, b) => b.properties.daysSinceRecord - a.properties.daysSinceRecord);

		// Prioridad de etiqueta = orden de pintado invertido. El círculo que queda
		// arriba (último pintado, índice más alto) recibe el labelPriority MÁS bajo,
		// y como MapLibre coloca antes (y deja ganar) las claves más bajas, el
		// número visible es siempre el del círculo de arriba, nunca el de debajo.
		features.forEach((f, i) => (f.properties.labelPriority = -i));

		return { type: "FeatureCollection", features };
	});

	/** Paleta de la familia activa: tiñe los puntos de la leyenda con los mismos
	 *  colores que usa el mapa (vía colorForDays), para que coincidan. */
	const legendColors = $derived({
		fresh: colorForDays(familia, 0),
		year: colorForDays(familia, 90),
		old: colorForDays(familia, 3000),
	});

	/** Total de récords batidos en los últimos 15 días para la familia. */
	function countRecientes(s) {
		const { absoluto, mensual } = FAMILIA_TIPOS[familia];
		return (s.recientes15d?.[absoluto] ?? 0) + (s.recientes15d?.[mensual] ?? 0);
	}

	/** Lo que lista el panel flotante: las estaciones con algún récord en los
	 *  últimos 15 días o, con el filtro de año, todas las de ese año. `n` es lo
	 *  que cuenta el badge ×N de cada fila. Más recientes primero. */
	const panelItems = $derived(
		visibles
			.map(({ s, ult }) => ({
				s,
				ult,
				n: anio == null ? countRecientes(s) : vigentesEnAnio(s, familia, anio),
			}))
			.filter((x) => x.ult && (anio != null || x.n > 0))
			.sort(
				(a, b) =>
					b.ult.fecha.localeCompare(a.ult.fecha) ||
					b.ult.valor - a.ult.valor ||
					a.s.nombre.localeCompare(b.s.nombre, "es"),
			),
	);
	const panelTitulo = $derived(anio == null ? "Récords recientes" : `Récords vigentes de ${anio}`);

	/** Sin récords en 15 días (habitual en la familia de frío, que bate muy
	 *  pocos), el panel no desaparece: dice cuándo fue el último de la red,
	 *  para que el mapa casi gris se lea como dato y no como fallo. */
	const panelVacio = $derived.by(() => {
		if (anio != null || panelItems.length > 0 || stations.length === 0) return null;
		let ultimo = null;
		for (const x of conVigente)
			if (x.ult && (!ultimo || x.ult.fecha > ultimo.ult.fecha)) ultimo = x;
		const base = `Ningún récord ${FAMILIA_DE[familia]} en los últimos 15 días.`;
		if (!ultimo) return base;
		return `${base} El último, en ${ultimo.s.nombre} (${fmtTemp(ultimo.ult.valor)}), ${ageLongLabel(daysSince(ultimo.ult.fecha))}.`;
	});
	/** Explica el badge ×N del panel: su significado depende del modo (récords
	 *  recientes vs. filtro de año), así que el texto se decide aquí. */
	const panelBadgeLabel = $derived(
		anio == null
			? (n) => `${n} récords batidos en los últimos 15 días`
			: () => `La estación fijó su récord absoluto y su récord mensual en ${anio}`,
	);

	/** Margen "seguro" en px alrededor del mapa, dentro del cual un punto se
	 *  considera realmente visible (no tapado por HUD / panel de récords).
	 *  En escritorio la HUD (arriba-izq) y el panel de récords (abajo-izq)
	 *  ocupan una columna fija junto al borde izquierdo → el margen izquierdo
	 *  es mucho más ancho que el resto. En móvil ambos paneles ocupan el
	 *  ancho completo, así que lo que pesa es el margen superior/inferior. */
	function safeMargin() {
		return isMobile.current
			? { top: 300, right: 20, bottom: 110, left: 20 }
			: { top: 20, right: 90, bottom: 20, left: 370 };
	}

	// Si el año filtrado deja todas las estaciones fuera de lo que se ve de
	// verdad (tapadas por la HUD/panel o directamente fuera del viewport),
	// el mapa parece vacío aunque el filtro funcione. Encuadramos sobre los
	// resultados en vez de dejar al usuario con un mapa en blanco.
	//
	// Solo se dispara cuando NINGÚN resultado es visible: con un año que deja
	// unas pocas estaciones fuera de encuadre pero otras a la vista, no
	// tocamos la cámara (no queremos pelearnos con quien está paneando).
	$effect(() => {
		if (anio == null || !mapRef || visibles.length === 0) return;

		const { width, height } = mapRef.getContainer().getBoundingClientRect();
		if (width === 0 || height === 0) return;

		const m = safeMargin();
		const anyVisible = visibles.some(({ s }) => {
			const p = mapRef.project([s.lon, s.lat]);
			return p.x >= m.left && p.x <= width - m.right && p.y >= m.top && p.y <= height - m.bottom;
		});
		if (anyVisible) return;

		const [minLon, maxLon] = extent(visibles, (x) => x.s.lon);
		const [minLat, maxLat] = extent(visibles, (x) => x.s.lat);
		// El padding nunca puede igualar/superar el contenedor: MapLibre lanza
		// en `fitBounds` si left+right >= width (o top+bottom >= height).
		const maxH = Math.max(0, width / 2 - 1);
		const maxV = Math.max(0, height / 2 - 1);
		mapRef.fitBounds(
			[
				[minLon, minLat],
				[maxLon, maxLat],
			],
			{
				padding: {
					top: Math.min(m.top, maxV),
					bottom: Math.min(m.bottom, maxV),
					left: Math.min(m.left, maxH),
					right: Math.min(m.right, maxH),
				},
				// Un año con una única estación (p.ej. Canarias) debe encuadrar la
				// isla/región, no lanzarse a zoom de calle sobre el punto.
				maxZoom: 8,
				duration: 600,
				essential: true,
			},
		);
	});

	/** Abre el panel de una estación y vuela hasta ella. */
	function abrir(indicativo) {
		const s = stations.find((x) => x.indicativo === indicativo);
		if (!s) return;
		const days = daysSince(ultimoVigenteEnFamilia(s, familia)?.fecha);
		// El borde del panel coincide con el color del marcador: con filtro de
		// año el mapa pinta todos los puntos con el color vivo de la familia.
		const color = colorForDays(familia, anio == null ? days : 0);
		selected = { indicativo, color };
		const destino = { center: [s.lon, s.lat - 0.015], zoom: 12 };
		if (mapRef) mapRef.flyTo({ ...destino, duration: 900, essential: true });
		else vueloPendiente = destino;
	}

	// --- Vista en la URL y en el historial ------------------------------
	// SvelteKit no cambia `page.url` con goto({ shallow: true }) (enrutado
	// superficial), así que la vista se guarda también en `page.state`, que sí
	// se restaura al ir atrás/adelante.

	const vista = $derived({ familia, anio, estacion: selected?.indicativo ?? null });
	/** La entrada actual del historial la creó focusStation al abrir una
	 *  estación. Se lleva aquí y no se lee de `page.state` al escribir, porque
	 *  `page.state` se actualiza de forma asíncrona tras cada goto: leerlo justo
	 *  después de apilar devolvía aún el estado anterior y pisaba la marca. */
	let apilada = false;

	/** URL de una vista, solo con lo que difiere de la vista por defecto. */
	function urlDeVista(v) {
		const u = new URL(page.url.pathname, page.url.origin);
		if (v.familia !== "max") u.searchParams.set("familia", v.familia);
		if (v.anio != null) u.searchParams.set("anio", String(v.anio));
		if (v.estacion) u.searchParams.set("estacion", v.estacion);
		return u;
	}

	// Mantiene la URL y la entrada actual del historial al día. Espera a que
	// llegue el catálogo: antes el router puede no estar listo y la vista de la
	// URL aún no está validada. `apilada` marca las entradas creadas al abrir
	// una estación (ver focusStation).
	$effect(() => {
		const v = vista;
		if (loading) return;
		untrack(() =>
			goto(urlDeVista(v), {
				shallow: true,
				replace: true,
				state: { ...v, apilada },
			}),
		);
	});

	// Atrás / adelante: restaura la vista guardada en la entrada del historial
	// (en la práctica, cierra o reabre el panel de la estación).
	$effect(() => {
		const v = page.state;
		if (!("familia" in v)) return;
		apilada = v.apilada ?? false;
		untrack(() => {
			if (v.familia !== familia) familia = v.familia;
			if (v.anio !== anio) anio = v.anio;
			if (v.estacion !== vista.estacion) {
				if (v.estacion) abrir(v.estacion);
				else selected = null;
			}
		});
	});

	/** Abrir una estación desde el mapa o el listado. Con el panel cerrado crea
	 *  una entrada en el historial, para que «atrás» lo cierre; pasar de una
	 *  estación a otra solo la reemplaza. */
	function focusStation(indicativo) {
		if (!selected && !loading) {
			const v = { ...vista, estacion: indicativo };
			apilada = true;
			goto(urlDeVista(v), { shallow: true, state: { ...v, apilada } });
		}
		abrir(indicativo);
	}

	/** Abre una estación elegida en el buscador o la lista. Si el filtro de año
	 *  la deja fuera del mapa, se quita el filtro: si no, se abriría su ficha
	 *  sin punto en el mapa. */
	function irAEstacion(indicativo) {
		if (anio != null && !visibles.some((x) => x.s.indicativo === indicativo)) anio = null;
		listaAbierta = false;
		focusStation(indicativo);
		// El foco sigue a la ficha: con teclado o lector de pantalla, lo siguiente
		// que se lee es la estación elegida.
		tick().then(() => fichaRef?.focus());
	}

	function cerrarLista() {
		listaAbierta = false;
		listaBtn?.focus();
	}

	/** Abre o cierra la lista. Al abrirla se cierra la ficha flotante: si no,
	 *  se queda encima de la lista y tapa la columna de récords. */
	function alternarLista() {
		if (!listaAbierta && selected) cerrarEstacion();
		listaAbierta = !listaAbierta;
	}

	/** «/» abre el buscador desde cualquier punto del mapa (salvo escribiendo). */
	function atajoBuscar(e) {
		if (e.key !== "/" || e.metaKey || e.ctrlKey || e.altKey) return;
		const t = /** @type {HTMLElement} */ (e.target);
		if (t.closest?.("input, textarea, select, [contenteditable]")) return;
		e.preventDefault();
		buscadorHud?.focus();
	}

	const listaTitulo = $derived(
		anio == null
			? `Último récord ${FAMILIA_DE[familia]} por estación`
			: `Récord ${FAMILIA_DE[familia]} vigente de ${anio}`,
	);

	function cerrarEstacion() {
		// Si la abrimos nosotros, cerrar es volver atrás (así no queda una
		// entrada huérfana); si venía en la URL, simplemente se cierra.
		if (apilada && selected) history.back();
		else selected = null;
	}
</script>

<svelte:head>
	<title>{PAGE_META["/"].title}</title>
</svelte:head>

<svelte:window onkeydown={atajoBuscar} />

<div class="root">
	<!-- El mapa se monta desde el principio para que MapLibre, el estilo y las
	     teselas se descarguen en paralelo con stations.json. Mientras llegan las
	     estaciones se ve detrás de un velo, con el aviso de carga encima. -->
	<div class="map-wrap">
		<Map
			longitude={viewPeninsula.center[0]}
			latitude={viewPeninsula.center[1]}
			zoom={viewPeninsula.zoom}
			themeKey="tema-mapa"
			onReady={(m) => {
				mapRef = m;
				if (vueloPendiente) m.jumpTo(vueloPendiente);
				vueloPendiente = null;
			}}
		>
			{#if stations.length > 0}
				<StationsLayer
					data={geojson}
					selected={selected?.indicativo ?? null}
					onClick={focusStation}
				/>
			{/if}
			<MapControls initialView={viewPeninsula} altView={viewCanarias} />
		</Map>
	</div>

	{#if loading}
		<div class="overlay veil">
			<p class="loading-pill" role="status">
				<span class="spinner" aria-hidden="true"></span>
				Cargando estaciones…
			</p>
		</div>
	{:else if error}
		<div class="overlay error">
			<p>No se pudieron cargar las estaciones.</p>
			<p class="detail">{error}</p>
		</div>
	{/if}

	<!-- En escritorio, HUD y listado comparten una columna a la izquierda con la
	     altura de la ventana como tope: HUD arriba y listado abajo; si no caben,
	     el listado encoge y hace scroll por dentro, así nunca se pisan. En móvil
	     cada uno va a su borde. -->
	<div class="side">
		<header
			class="hud"
			class:collapsed={!hudExpanded}
			style:--seg-accent="var(--{familia})"
			style:--c-fresh={legendColors.fresh}
			style:--c-year={legendColors.year}
			style:--c-old={legendColors.old}
		>
			<div class="title-row">
				<h1>¿Cuándo se ha batido el último récord de temperatura?</h1>
				<button
					class="toggle"
					onclick={() => (hudExpanded = !hudExpanded)}
					aria-expanded={hudExpanded}
					aria-label={hudExpanded ? "Mostrar menos" : "Mostrar más"}
					title={hudExpanded ? "Mostrar menos" : "Mostrar más"}
				>
					<svg class="caret" viewBox="0 0 10 10" width="12" height="12" aria-hidden="true">
						<path
							d="M1.5 3.3 L5 6.8 L8.5 3.3"
							fill="none"
							stroke="currentColor"
							stroke-width="1.6"
							stroke-linecap="round"
							stroke-linejoin="round"
						/>
					</svg>
				</button>
			</div>
			<Segmented
				options={FAMILIA_OPCIONES}
				bind:value={() => familia, setFamilia}
				label="Familia de récord"
				full
			/>
			<p class="fam-def">
				<b>{FAMILIA_LARGO[familia]}</b>
				· {FAMILIA_DEF[familia]} de cada estación
			</p>
			<!-- Filtro de año: deja en el mapa solo las estaciones cuyo récord vigente
		     (el que sigue en pie hoy) se fijó en ese año. -->
			<div class="year-filter">
				<label for="filtro-anio">Récord vigente de</label>
				<select
					id="filtro-anio"
					value={anio == null ? "" : String(anio)}
					onchange={(e) => {
						anio = e.currentTarget.value === "" ? null : +e.currentTarget.value;
						// La estación abierta puede haber quedado fuera del filtro.
						selected = null;
					}}
					disabled={aniosOpts.length === 0}
				>
					<option value="">Cualquier año</option>
					{#each aniosOpts as y (y)}
						<option value={String(y)}>{y}</option>
					{/each}
				</select>
			</div>
			<div class="buscar-row">
				<StationSearch
					bind:this={buscadorHud}
					items={conVigente}
					{familia}
					onSelect={irAEstacion}
				/>
				<button
					bind:this={listaBtn}
					class="lista-btn"
					type="button"
					aria-pressed={listaAbierta}
					aria-label="Ver las estaciones como lista"
					title="Ver como lista"
					onclick={alternarLista}
				>
					<svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
						<path
							d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"
							fill="none"
							stroke="currentColor"
							stroke-width="2.2"
							stroke-linecap="round"
						/>
					</svg>
				</button>
			</div>
			{#if hudExpanded}
				<div class="extra" transition:slide={{ duration: 220 }}>
					<p class="muted">
						{#if anio == null}
							{stations.length.toLocaleString("es-ES")} estaciones
						{:else}
							<b>{visibles.length.toLocaleString("es-ES")}</b>
							de {stations.length.toLocaleString("es-ES")} estaciones tienen su récord
							{FAMILIA_DE[familia]} vigente fechado en {anio}
						{/if}
						{#if ultimaActualizacion}
							<br />
							Datos actualizados
							<b>{relativeFromNow(ultimaActualizacion)}</b>
						{/if}
					</p>
					<nav class="nav-links">
						<a href="/datos">
							<span class="link-arrow" aria-hidden="true">↑</span>
							Resumen de datos
						</a>
						<span aria-hidden="true">·</span>
						<a href="/metodologia">
							<span class="link-arrow" aria-hidden="true">↑</span>
							Metodología
						</a>
					</nav>
					<p class="author">
						Por <a href="https://adrimaqueda.com" target="_blank" rel="noreferrer">
							<span class="link-arrow" aria-hidden="true">↑</span>
							Adrián Maqueda
						</a>
						<span aria-hidden="true">·</span>
						<a
							href="https://github.com/adrimaqueda/records-aemet-app"
							target="_blank"
							rel="noreferrer"
						>
							<span class="link-arrow" aria-hidden="true">↑</span>
							Código
						</a>
					</p>
					<details class="legend">
						<summary>Leyenda</summary>
						{#if anio == null}
							<div class="row">
								<span class="dot-wrap"><span class="dot dot-fresh size-fresh"></span></span>
								<span>Último mes — grande, vibrante, con etiqueta y halo</span>
							</div>
							<div class="row">
								<span class="dot-wrap"><span class="dot dot-year size-year"></span></span>
								<span>Hace meses</span>
							</div>
							<div class="row">
								<span class="dot-wrap"><span class="dot dot-old size-old"></span></span>
								<span>Hace años — pequeño y desvaído</span>
							</div>
						{:else}
							<div class="row">
								<span class="dot-wrap"><span class="dot dot-fresh size-uniform"></span></span>
								<span>
									Con un año seleccionado todas las estaciones son de ese año: se pintan todas
									igual, sin escala de antigüedad.
								</span>
							</div>
						{/if}
						<hr />
						<div class="row">
							<span class="dot-wrap">
								<span class="ring"></span>
								<span class="dot dot-fresh size-fresh"></span>
							</span>
							<span>
								Récord <strong>absoluto</strong>
								(anillo blanco)
							</span>
						</div>
						<div class="row">
							<span class="dot-wrap"><span class="dot dot-fresh size-fresh"></span></span>
							<span>
								Récord <strong>mensual</strong>
							</span>
						</div>
						<div class="row">
							<span class="dot-wrap"><span class="prov-chip">~</span></span>
							<span>
								Récord <strong>provisional</strong>
								— del horario reciente, aún sin dato definitivo
							</span>
						</div>
					</details>
				</div>
			{/if}
		</header>

		<RecientesPanel
			items={panelItems}
			titulo={panelTitulo}
			onSelect={(s) => irAEstacion(s.indicativo)}
			{selected}
			badgeLabel={panelBadgeLabel}
			vacio={panelVacio}
		/>
	</div>

	{#if listaAbierta}
		<StationList
			items={visibles}
			{familia}
			titulo={listaTitulo}
			onSelect={irAEstacion}
			onClose={cerrarLista}
		/>
	{/if}
	<StationPanel
		bind:this={fichaRef}
		indicativo={selected?.indicativo ?? null}
		color={selected?.color}
		onClose={cerrarEstacion}
		{familia}
	/>
</div>

<style>
	.root {
		position: fixed;
		inset: 0;
	}
	.map-wrap {
		position: absolute;
		inset: 0;
		/* Contexto de apilado propio: la botonera del mapa (z-index 5) queda
		   dentro y el overlay de carga la tapa mientras llegan los datos. */
		isolation: isolate;
	}
	/* Mobile-first: la HUD se sitúa arriba, compacta, pegada al borde. */
	.hud {
		position: absolute;
		top: 0.5rem;
		left: 0.5rem;
		right: 0.5rem;
		z-index: 5;
		background: color-mix(in srgb, var(--surface) 88%, transparent);
		backdrop-filter: saturate(1.4) blur(10px);
		border: 1px solid var(--line);
		padding: 0.85rem 1rem;
		border-radius: var(--radius);
		box-shadow: var(--shadow);
	}
	/* Móvil: la columna no existe como caja; HUD y listado se colocan solos. */
	.side {
		display: contents;
	}
	/* Escritorio: columna a la izquierda. Deja pasar los clics al mapa por el
	   hueco que quede libre bajo el listado. */
	@media (min-width: 700px) {
		.side {
			position: absolute;
			top: 1rem;
			bottom: 1rem;
			left: 1rem;
			z-index: 5;
			width: 340px;
			display: flex;
			flex-direction: column;
			gap: 0.75rem;
			pointer-events: none;
		}
		.side > :global(*) {
			pointer-events: auto;
		}
		/* La HUD no encoge (el listado cede antes), salvo que no quepa ni
		   dejando a la vista la cabecera del listado: entonces hace scroll. */
		.hud {
			position: relative;
			top: auto;
			left: auto;
			right: auto;
			flex: 0 0 auto;
			max-height: calc(100% - 3.5rem);
			overflow-y: auto;
		}
	}
	.title-row {
		display: flex;
		align-items: flex-start;
		justify-content: space-between;
		gap: 0.6rem;
		margin-bottom: 0.55rem;
	}
	.hud h1 {
		margin: 0;
		font-size: 1rem;
		font-weight: 700;
		letter-spacing: -0.02em;
		color: var(--ink);
	}
	.toggle {
		flex: 0 0 auto;
		display: grid;
		place-items: center;
		width: 24px;
		height: 24px;
		margin-top: -1px;
		padding: 0;
		border: 1px solid var(--line-strong);
		border-radius: 999px;
		background: var(--surface);
		color: var(--muted);
		cursor: pointer;
		transition:
			color 0.15s ease,
			border-color 0.15s ease;
	}
	.toggle:hover {
		color: var(--ink);
		border-color: var(--muted);
	}
	.caret {
		display: block;
		transition: transform 0.2s ease;
	}
	/* Desplegada → la flecha apunta arriba (plegar); plegada → abajo (desplegar). */
	.hud:not(.collapsed) .caret {
		transform: rotate(180deg);
	}
	.fam-def {
		margin: 0.45rem 0 0;
		font-size: 0.76rem;
		line-height: 1.35;
		color: var(--muted);
	}
	.fam-def b {
		color: var(--seg-accent);
		font-weight: 600;
	}
	.year-filter {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		margin-top: 0.5rem;
	}
	.year-filter label {
		font-size: 0.68rem;
		color: var(--faint);
		text-transform: uppercase;
		letter-spacing: 0.08em;
		font-weight: 600;
		white-space: nowrap;
	}
	.year-filter select {
		flex: 1 1 auto;
		min-width: 0;
	}

	.extra {
		margin-top: 0.6rem;
	}
	.buscar-row {
		display: flex;
		align-items: flex-start;
		gap: 0.4rem;
		margin-top: 0.55rem;
	}
	.buscar-row > :global(:first-child) {
		flex: 1;
	}
	.lista-btn {
		flex: none;
		display: grid;
		place-items: center;
		width: 2.25rem;
		height: 2.25rem;
		padding: 0;
		border: 1px solid var(--line-strong);
		border-radius: var(--radius-sm);
		background: var(--surface);
		color: var(--ink);
		cursor: pointer;
	}
	.lista-btn:hover {
		border-color: var(--muted);
	}
	.lista-btn[aria-pressed="true"] {
		background: var(--ink);
		border-color: var(--ink);
		color: var(--surface);
	}

	.muted {
		margin: 0;
		font-size: 0.78rem;
		color: var(--muted);
		line-height: 1.4;
	}
	.muted b {
		color: var(--ink);
		font-weight: 600;
	}
	.nav-links {
		margin-top: 0.5rem;
		font-size: 0.78rem;
		display: flex;
		gap: 0.5rem;
		align-items: center;
		color: var(--faint);
	}
	.nav-links a {
		color: var(--ink);
		text-decoration: none;
		font-weight: 500;
	}
	.link-arrow {
		display: inline-block;
		transform: rotate(45deg);
	}
	.nav-links a:hover {
		text-decoration: underline;
	}
	.author {
		margin: 0.35rem 0 0;
		font-size: 0.72rem;
		color: var(--faint);
		line-height: 1.4;
	}
	.author a {
		color: var(--faint);
		text-decoration: none;
		font-weight: 500;
	}
	.author a:hover {
		color: var(--muted);
		text-decoration: underline;
	}
	.legend {
		margin-top: 0.5rem;
		font-size: 0.78rem;
		color: var(--muted);
	}

	.legend summary {
		cursor: pointer;
		color: var(--muted);
		font-weight: 500;
	}
	.legend summary:hover {
		color: var(--ink);
	}
	.legend hr {
		border: none;
		border-top: 1px solid var(--line);
		margin: 0.5rem 0;
	}
	.legend strong {
		color: var(--ink);
	}
	.legend .row {
		display: flex;
		align-items: center;
		gap: 0.5rem;
		padding: 0.15rem 0;
	}
	.dot-wrap {
		position: relative;
		display: inline-grid;
		place-items: center;
		width: 20px;
		height: 20px;
		flex: 0 0 20px;
	}
	.dot {
		position: relative;
		border-radius: 50%;
		border: 1px solid #1a1a1a;
		transition: background-color 0.25s ease;
	}
	.size-fresh {
		width: 12px;
		height: 12px;
	}
	.size-year {
		width: 7px;
		height: 7px;
		border-width: 0.6px;
	}
	.size-old {
		width: 4px;
		height: 4px;
		border-width: 0;
	}
	.size-uniform {
		width: 9px;
		height: 9px;
		border-width: 0.8px;
	}
	.ring {
		position: absolute;
		width: 20px;
		height: 20px;
		border-radius: 50%;
		border: 1.2px solid #1a1a1a;
		background: rgba(255, 255, 255, 0.6);
	}
	.dot-fresh {
		background: var(--c-fresh);
	}
	.dot-year {
		background: var(--c-year);
	}
	.dot-old {
		background: var(--c-old);
	}
	.prov-chip {
		display: grid;
		place-items: center;
		width: 14px;
		height: 14px;
		border-radius: 50%;
		background: var(--c-fresh);
		transition: background-color 0.25s ease;
		color: #fff;
		font-size: 0.72rem;
		font-weight: 700;
		line-height: 1;
		border: 1px solid #fff;
		box-shadow: 0 0 0 1px #1a1a1a;
	}

	.overlay {
		position: absolute;
		inset: 0;
		display: flex;
		flex-direction: column;
		align-items: center;
		justify-content: center;
		gap: 1rem;
		background: var(--bg);
		color: var(--muted);
	}
	.overlay p {
		margin: 0;
	}
	/* Carga: el mapa base se ve detrás de un velo y el aviso va en una píldora. */
	.overlay.veil {
		background: color-mix(in srgb, var(--bg) 40%, transparent);
	}
	.loading-pill {
		display: inline-flex;
		align-items: center;
		gap: 0.6rem;
		padding: 0.55rem 1rem 0.55rem 0.7rem;
		background: var(--surface);
		border: 1px solid var(--line);
		border-radius: 999px;
		box-shadow: var(--shadow);
		font-size: 0.88rem;
		font-weight: 500;
		color: var(--muted);
	}
	.loading-pill .spinner {
		width: 16px;
		height: 16px;
		border-width: 2px;
	}
	.overlay.error .detail {
		color: var(--faint);
		font-size: 0.85rem;
	}
	@media (prefers-reduced-motion: reduce) {
		.caret {
			transition: none;
		}
	}
</style>
