/* leyenda.js — Diálogo «?» con la leyenda de colores e iconos y la ayuda de uso.
   Usa <dialog> nativo: atrapa el foco, se cierra con Escape y devuelve el foco al botón. */
import { icono, imagen3d } from "./categorias.js";
import { GRUPOS, COLOR_ESTACION } from "./granja.js";

const ICONO_CERRAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6L6.4 19 5 17.6 10.6 12 5 6.4z"/></svg>';

const punto = (color, texto = "", extra = "") =>
  `<svg class="leyenda-marcador" viewBox="0 0 32 32" aria-hidden="true"><circle cx="16" cy="16" r="12" fill="${color}" stroke="${extra || "#fff"}" stroke-width="${extra ? 3.5 : 2}"/><text x="16" y="16" fill="#fff" font-size="12" font-weight="700" text-anchor="middle" dominant-baseline="central">${texto}</text></svg>`;

export function crearLeyenda(dialogo, boton, categorias, informacion = [], totalMarcadores = 61) {
  const filasCategorias = categorias.map((c) => `
    <li>${c.icono_3d ? imagen3d(c.icono_3d, "leyenda-imagen") : `<span class="leyenda-chip" style="--color-cat:${c.color}">${icono(c.icono.split("#").pop())}</span>`}
        <span><strong>${c.nombre}</strong> · ${c.ids.length} ${c.ids.length === 1 ? "lugar" : "lugares"}</span></li>`).join("");
  const filasGrupos = GRUPOS.map((g) => `
    <li>${punto(g.color, "")}<span>${g.nombre}</span></li>`).join("");

  dialogo.innerHTML = `
    <div class="leyenda-contenido">
      <header class="leyenda-cabecera">
        <h2 id="leyenda-titulo" tabindex="-1">Cómo usar el mapa</h2>
        <button type="button" class="ficha-cerrar" id="leyenda-cerrar" aria-label="Cerrar ayuda" title="Cerrar">${ICONO_CERRAR}</button>
      </header>

      <ul class="leyenda-pasos">
        <li><strong>Acercar o alejar:</strong> pellizca con dos dedos o usa los botones + y −.</li>
        <li><strong>Moverte:</strong> arrastra el mapa con un dedo.</li>
        <li><strong>Ver un lugar:</strong> toca su número; abajo se abre su ficha. Ciérrala con la X o deslizándola hacia abajo.</li>
        <li><strong>Buscar por tipo:</strong> usa los botones de categoría de la parte superior. «Todos» muestra otra vez todos los lugares.</li>
        <li><strong>Mapa completo:</strong> el botón <svg class="leyenda-icono-linea" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h6v2H6v4H4zm10 0h6v6h-2V6h-4zM4 14h2v4h4v2H4zm14 0h2v6h-6v-2h4z"/></svg> («Ver todo») vuelve a mostrar todo el parque.</li>
      </ul>

      ${informacion.length ? `<h3>Información general</h3>
      <ul class="leyenda-info" id="leyenda-info">${informacion.map((i) => `<li data-info="${i.id}"></li>`).join("")}</ul>
      <p class="leyenda-nota">Dato aportado por una colaboradora del proyecto; no es una tarifa oficial publicada.</p>` : ""}

      <h3>Categorías</h3>
      <ul class="leyenda-lista">${filasCategorias}</ul>

      <h3>Marcadores</h3>
      <ul class="leyenda-lista">
        <li>${punto("#6A3D9A", "7")}<span>Lugar del mapa, en el color de su categoría. El número es el mismo de la leyenda impresa del parque.</span></li>
        <li>${punto("#546E7A", "20")}<span>Otro lugar del parque (sin categoría): solo se ve en «Todos».</span></li>
        <li><span class="leyenda-texto-solo">Al elegir una categoría se ven <strong>solo</strong> sus lugares; «Todos» muestra otra vez los ${totalMarcadores} marcadores.</span></li>
        <li>${punto("#1E5631", "7", "#F2B21B")}<span>Lugar con la ficha abierta.</span></li>
      </ul>

      <h3>Rutas</h3>
      <ul class="leyenda-lista">
        <li><svg class="leyenda-marcador" viewBox="0 0 32 32" aria-hidden="true"><path d="M3 24 C10 8, 20 26, 29 8" fill="none" stroke="#fff" stroke-width="8" stroke-linecap="round"/><path d="M3 24 C10 8, 20 26, 29 8" fill="none" stroke="#0B3D91" stroke-width="4" stroke-linecap="round"/></svg>
            <span>Recorrido sugerido. Ábrelo con «Cómo llegar» en la ficha del Hotel Chapola, de la Granja de Noé o de un alojamiento, o con «Ruta a la Granja de Noé» en Alojamiento.</span></li>
        <li><span class="etiqueta etiqueta-verificacion">Por confirmar</span><span>Todavía no hay distancia ni tiempo medidos en el sitio.</span></li>
      </ul>
      <p class="leyenda-nota">El mapa no tiene escala: la distancia y el tiempo solo se muestran cuando fueron medidos en el parque.</p>

      <h3>Granja de Noé</h3>
      <p>Desde la ficha del punto 53 se abre el mapa de la Granja con sus 40 estaciones. Usa «Volver al mapa general» o el botón atrás del celular para regresar.</p>
      <ul class="leyenda-lista leyenda-lista-compacta">
        <li>${punto(COLOR_ESTACION, "")}<span>Estación de la Granja</span></li>
        ${filasGrupos}
      </ul>
      <p class="leyenda-nota">Los grupos de la Granja son una propuesta y están en verificación.</p>

      <h3>Etiquetas de la ficha</h3>
      <ul class="leyenda-lista leyenda-lista-texto">
        <li><span class="etiqueta etiqueta-verificacion">Información en verificación</span><span>Algún dato del lugar aún no está confirmado.</span></li>
        <li><span class="etiqueta etiqueta-servicio">Fuera de servicio – en mantenimiento</span><span>El lugar está en el mapa, pero no está funcionando por ahora.</span></li>
        <li><span class="etiqueta etiqueta-neutra">Texto aportado</span><span>Descripción, foto u horario entregados por una colaboradora del proyecto.</span></li>
        <li><span class="etiqueta etiqueta-neutra">Foto pendiente</span><span>Todavía no hay fotografía del lugar.</span></li>
        <li><span class="etiqueta etiqueta-neutra">Texto borrador</span><span>Descripción preparada para el prototipo, pendiente de aprobación.</span></li>
      </ul>

      <p class="leyenda-nota">Prototipo académico — no es un canal oficial del parque. No muestra horarios, tarifas ni distancias.</p>
    </div>`;

  for (const i of informacion) {
    const li = dialogo.querySelector(`#leyenda-info li[data-info="${i.id}"]`);
    if (li) li.textContent = i.texto;   // textContent: el dato viene de un archivo, no se interpreta como HTML
  }
  const cerrar = () => dialogo.close();
  dialogo.querySelector("#leyenda-cerrar").addEventListener("click", cerrar);
  // Tocar fuera del contenido (sobre el fondo oscuro) también cierra.
  dialogo.addEventListener("click", (e) => { if (e.target === dialogo) cerrar(); });
  dialogo.addEventListener("close", () => boton.focus());
  boton.addEventListener("click", () => {
    dialogo.showModal();
    dialogo.querySelector("#leyenda-titulo").focus();
  });
}
