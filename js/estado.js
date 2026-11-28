/* estado.js — Estado único del filtro por categoría (Prompt 07C).

   Una sola fuente de verdad para la categoría activa. El mapa 2D, la lista del panel y,
   más adelante, el mapa 3D se suscriben al evento «categoria» y se dibujan desde aquí,
   así nunca muestran conjuntos distintos.

   Uso:
     import { estado } from "./estado.js";
     estado.addEventListener("categoria", (e) => { e.detail.id; e.detail.ids; e.detail.opciones; });
     estado.fijarCategoria("piscinas");          // null = «Todos»
     estado.idsVisibles(lugares)                 // ids que deben verse ahora
*/

class Estado extends EventTarget {
  constructor() {
    super();
    this._categoria = null;
    this._categorias = new Map();
  }

  /** Registra las categorías de categorias.json (id → { ids, color, ... }). */
  definirCategorias(lista) {
    this._categorias = new Map(lista.map((c) => [c.id, c]));
  }

  get categoria() { return this._categoria; }

  /** Datos de la categoría activa, o null en «Todos». */
  get categoriaActiva() { return this._categorias.get(this._categoria) || null; }

  /**
   * Cambia la categoría activa y avisa a quien esté suscrito (aunque sea la misma: así un
   * segundo toque o una restauración desde la dirección también redibujan).
   * @param {string|null} id
   * @param {object} opciones  se reenvían tal cual (usuario, encuadrar…)
   */
  fijarCategoria(id, opciones = {}) {
    this._categoria = this._categorias.has(id) ? id : null;
    const cat = this.categoriaActiva;
    this.dispatchEvent(new CustomEvent("categoria", {
      detail: { id: this._categoria, categoria: cat, ids: cat ? [...cat.ids] : null, opciones },
    }));
  }

  /** Ids que deben estar visibles con el filtro actual (todos si no hay filtro). */
  idsVisibles(lugares) {
    const cat = this.categoriaActiva;
    const todos = [...new Set(lugares.map((l) => l.id))];
    return cat ? todos.filter((id) => cat.ids.includes(id)) : todos;
  }
}

export const estado = new Estado();
