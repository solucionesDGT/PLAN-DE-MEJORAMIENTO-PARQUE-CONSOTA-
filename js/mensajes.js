/* mensajes.js — Tarjetas de educación ambiental (textos de datos/mensajes.json, sin cambios).

   Cada mensaje dice dónde aparece (aparece_en.categorias y aparece_en.lugares).
   Prompt 07D: se muestra en CADA clic de su categoría, aunque ya se haya visto
   (ya no se recuerda «una vez por sesión»). Solo hay una tarjeta a la vez: al
   mostrar otra se cierra la anterior. Se cierra con su X o con cerrar(); no se
   cierra sola.
   Uso:
     mensajes.alEntrarCategoria("alojamiento", contenedor)   // null o sin mensaje → cierra
     mensajes.alAbrirLugar(7, contenedor)                    // si ya está a la vista, no la repite
*/
import { icono } from "./categorias.js";

const ICONO_CERRAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6L6.4 19 5 17.6 10.6 12 5 6.4z"/></svg>';

export class Mensajes extends EventTarget {
  constructor(mensajes) {
    super();
    this.mensajes = [...mensajes].sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0));
    this.tarjeta = null;
  }

  /** Id del mensaje que está a la vista ahora (o null). */
  get visible() {
    return this.tarjeta?.isConnected ? this.tarjeta.dataset.mensaje : null;
  }

  /* ---------- Disparadores ---------- */

  /** Clic en un botón del menú: muestra el mensaje de esa categoría; si no tiene, cierra el que haya. */
  alEntrarCategoria(categoria, contenedor) {
    const m = categoria && this.mensajes.find((m) => m.aparece_en?.categorias?.includes(categoria));
    if (!m || !contenedor) {
      this.cerrar();
      return false;
    }
    this.mostrar(m, contenedor);
    return true;
  }

  /** Ficha de un lugar: muestra el mensaje de su categoría si no está ya a la vista. */
  alAbrirLugar(id, contenedor) {
    const m = this.mensajes.find((m) => m.aparece_en?.lugares?.includes(id));
    if (!m || !contenedor || this.visible === m.id) return false;
    this.mostrar(m, contenedor);
    return true;
  }

  /* ---------- Tarjeta ---------- */

  mostrar(m, contenedor) {
    this.cerrar(false);   // nunca dos tarjetas a la vez
    const t = document.createElement("aside");
    t.className = "mensaje-ambiental";
    t.id = "mensaje-ambiental";
    t.dataset.mensaje = m.id;
    t.setAttribute("role", "status");
    t.setAttribute("aria-live", "polite");
    t.setAttribute("aria-labelledby", "mensaje-titulo");
    t.innerHTML = `
      <div class="mensaje-cabecera">
        ${icono(m.id, "mensaje-icono")}
        <p class="mensaje-titulo" id="mensaje-titulo"></p>
        <button type="button" class="mensaje-cerrar" id="mensaje-cerrar" aria-label="Cerrar mensaje" title="Cerrar">${ICONO_CERRAR}</button>
      </div>
      <p class="mensaje-texto" id="mensaje-texto"></p>`;
    t.querySelector(".mensaje-titulo").textContent = m.tema;
    t.querySelector(".mensaje-texto").textContent = m.texto;   // texto exacto de mensajes.json
    t.querySelector(".mensaje-cerrar").addEventListener("click", () => this.cerrar());
    contenedor.appendChild(t);
    this.tarjeta = t;
    this.dispatchEvent(new CustomEvent("mostrado", { detail: { id: m.id } }));
  }

  cerrar(emitir = true) {
    if (!this.tarjeta) return;
    const id = this.tarjeta.dataset.mensaje;
    this.tarjeta.remove();
    this.tarjeta = null;
    if (emitir) this.dispatchEvent(new CustomEvent("cerrado", { detail: { id } }));
  }
}
