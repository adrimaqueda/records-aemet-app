// Breakpoints reactivos sobre la primitiva nativa `MediaQuery` de Svelte 5.

import { MediaQuery } from "svelte/reactivity";

/** True cuando el viewport está en ancho de móvil (<700 px). Reactivo: `isMobile.current`. */
export const isMobile = new MediaQuery("(max-width: 699px)", false);
