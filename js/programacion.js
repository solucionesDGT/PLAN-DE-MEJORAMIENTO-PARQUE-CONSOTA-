/* programacion.js — Prompt 07E: panel «Programación» (carteles del documento de ajustes del
   profesor) y visor de carteles a pantalla completa con zoom de dos dedos.

   No es un filtro: abrir o cerrar el panel no cambia los marcadores ni la categoría activa.
   Los carteles se cargan solo al abrir el panel (miniatura) o el visor (imagen grande).

   Programacion (EventTarget)
     abrir() · cerrar() · abierta
     Eventos: "cerrada", "ver-lugar" detail: { id }
   VisorCartel
     abrir(cartel) · cerrar() · abierto
*/

const ICONO_CERRAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6L6.4 19 5 17.6 10.6 12 5 6.4z"/></svg>';
const ICONO_MAS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M11 5h2v6h6v2h-6v6h-2v-6H5v-2h6z"/></svg>';
const ICONO_MENOS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 11h14v2H5z"/></svg>';
const ICONO_AMPLIAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h6v2H6v4H4zm10 0h6v6h-2V6h-4zM4 14h2v4h4v2H4zm14 0h2v6h-6v-2h4z"/></svg>';
export const ICONO_PROGRAMACION = '<svg class="chip-icono" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M7 2h2v2h6V2h2v2h3a1 1 0 0 1 1 1v15a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h3zm12 7H5v10h14zM7 11h4v3H7zm6 0h4v3h-4z"/></svg>';

const ESCALA_MAX = 5;

/** Cierra con Escape solo el diálogo, sin que la tecla llegue a la ficha, la lista o la ruta de atrás. */
function aislarEscape(dialogo) {
  dialogo.addEventListener("keydown", (e) => { if (e.key === "Escape") e.stopPropagation(); });
}

export class VisorCartel {
  constructor(dialogo) {
    this.d = dialogo;
    this.d.className = "visor-cartel";
    this.d.setAttribute("aria-labelledby", "visor-titulo");
    this.d.innerHTML = `
      <header class="visor-cabecera">
        <h2 id="visor-titulo" tabindex="-1"></h2>
        <button type="button" class="visor-boton" id="visor-cerrar" aria-label="Cerrar cartel" title="Cerrar">${ICONO_CERRAR}</button>
      </header>
      <div class="visor-lienzo" id="visor-lienzo"></div>
      <div class="visor-controles" role="group" aria-label="Zoom del cartel">
        <button type="button" class="visor-boton" id="visor-alejar" aria-label="Alejar" title="Alejar">${ICONO_MENOS}</button>
        <button type="button" class="visor-boton" id="visor-acercar" aria-label="Acercar" title="Acercar">${ICONO_MAS}</button>
      </div>
      <p class="visor-ayuda">Pellizca con dos dedos para acercar; arrastra para moverte.</p>`;
    this.lienzo = this.d.querySelector("#visor-lienzo");
    this.img = null;
    this.s = 1; this.tx = 0; this.ty = 0;
    this.punteros = new Map();
    aislarEscape(this.d);
    this.d.querySelector("#visor-cerrar").addEventListener("click", () => this.cerrar());
    this.d.querySelector("#visor-acercar").addEventListener("click", () => this._zoomCentro(1.5));
    this.d.querySelector("#visor-alejar").addEventListener("click", () => this._zoomCentro(1 / 1.5));
    this.d.addEventListener("close", () => {
      this.cartel = null;
      this.lienzo.replaceChildren();   // sin imagen mientras el visor está cerrado
      this.img = null;
      this.volverA?.focus?.({ preventScroll: true });
    });
    this._enlazarGestos();
  }

  get abierto() { return this.d.open; }
  get escala() { return this.s; }

  abrir(cartel) {
    this.cartel = cartel;
    this.volverA = document.activeElement;
    this.d.querySelector("#visor-titulo").textContent = cartel.titulo;
    this.img = document.createElement("img");
    this.img.id = "visor-imagen";
    this.img.decoding = "async";
    this.img.draggable = false;
    this.img.alt = cartel.alt;               // transcripción del cartel
    this.img.width = cartel.ancho;
    this.img.height = cartel.alto;
    this.img.src = cartel.imagen;
    this.img.dataset.cartel = cartel.id;
    this.lienzo.replaceChildren(this.img);
    this._aplicar(1, 0, 0);
    if (!this.d.open) this.d.showModal();
    this.d.querySelector("#visor-titulo").focus({ preventScroll: true });
  }

  cerrar() { if (this.d.open) this.d.close(); }

  /* ---------- Zoom ---------- */

  _limitar(s, tx, ty) {
    const w = this.lienzo.clientWidth, h = this.lienzo.clientHeight;
    s = Math.min(ESCALA_MAX, Math.max(1, s));
    tx = Math.min(0, Math.max(w - w * s, tx));
    ty = Math.min(0, Math.max(h - h * s, ty));
    return [s, tx, ty];
  }

  _aplicar(s, tx, ty) {
    [this.s, this.tx, this.ty] = this._limitar(s, tx, ty);
    if (!this.img) return;
    this.img.style.transform = `translate(${this.tx}px, ${this.ty}px) scale(${this.s})`;
    const alejar = this.d.querySelector("#visor-alejar");
    const acercar = this.d.querySelector("#visor-acercar");
    // Si el botón con el foco se desactiva, el foco pasa al otro: así no sale del visor y Escape sigue cerrándolo.
    const conFoco = document.activeElement;
    alejar.disabled = this.s <= 1;
    acercar.disabled = this.s >= ESCALA_MAX;
    if (conFoco === alejar && alejar.disabled) acercar.focus({ preventScroll: true });
    if (conFoco === acercar && acercar.disabled) alejar.focus({ preventScroll: true });
  }

  /** Cambia la escala dejando quieto el punto (cx, cy) del lienzo. */
  _zoomEn(cx, cy, s1) {
    const s0 = this.s;
    s1 = Math.min(ESCALA_MAX, Math.max(1, s1));
    const k = s1 / s0;
    this._aplicar(s1, cx - k * (cx - this.tx), cy - k * (cy - this.ty));
  }

  _zoomCentro(f) {
    this._zoomEn(this.lienzo.clientWidth / 2, this.lienzo.clientHeight / 2, this.s * f);
  }

  _local(e) {
    const r = this.lienzo.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  _enlazarGestos() {
    const L = this.lienzo;
    let previo = null;   // { x, y, dist } del gesto anterior
    const estadoGesto = () => {
      const p = [...this.punteros.values()];
      if (p.length === 1) return { x: p[0].x, y: p[0].y, dist: 0 };
      const [a, b] = p;
      return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, dist: Math.hypot(a.x - b.x, a.y - b.y) };
    };
    L.addEventListener("pointerdown", (e) => {
      L.setPointerCapture(e.pointerId);
      this.punteros.set(e.pointerId, this._local(e));
      previo = estadoGesto();
    });
    L.addEventListener("pointermove", (e) => {
      if (!this.punteros.has(e.pointerId)) return;
      this.punteros.set(e.pointerId, this._local(e));
      const g = estadoGesto();
      if (previo && this.punteros.size >= 2 && previo.dist > 0) {
        this._zoomEn(g.x, g.y, this.s * (g.dist / previo.dist));
      }
      if (previo) this._aplicar(this.s, this.tx + (g.x - previo.x), this.ty + (g.y - previo.y));
      previo = g;
    });
    const soltar = (e) => {
      this.punteros.delete(e.pointerId);
      previo = this.punteros.size ? estadoGesto() : null;
    };
    L.addEventListener("pointerup", soltar);
    L.addEventListener("pointercancel", soltar);
    L.addEventListener("wheel", (e) => {
      e.preventDefault();
      const p = this._local(e);
      this._zoomEn(p.x, p.y, this.s * (e.deltaY < 0 ? 1.2 : 1 / 1.2));
    }, { passive: false });
    L.addEventListener("dblclick", (e) => {
      const p = this._local(e);
      this._zoomEn(p.x, p.y, this.s > 1 ? 1 : 2.5);
    });
  }
}

export class Programacion extends EventTarget {
  /**
   * @param {HTMLDialogElement} dialogo
   * @param {object} datos   contenido de datos/programacion.json
   * @param {VisorCartel} visor
   * @param {HTMLElement} boton  el botón «Programación» (recibe el foco al cerrar)
   */
  constructor(dialogo, datos, visor, boton) {
    super();
    this.d = dialogo;
    this.datos = datos;
    this.visor = visor;
    this.boton = boton;
    this.armado = false;
    this.d.className = "leyenda programacion";
    this.d.setAttribute("aria-labelledby", "programacion-titulo");
    aislarEscape(this.d);
    this.d.addEventListener("click", (e) => { if (e.target === this.d) this.cerrar(); });
    this.d.addEventListener("close", () => {
      this.boton?.setAttribute("aria-expanded", "false");
      if (!this._sinFoco) this.boton?.focus({ preventScroll: true });
      this._sinFoco = false;
      this.dispatchEvent(new CustomEvent("cerrada"));
    });
  }

  get abierta() { return this.d.open; }

  cartel(id) {
    const c = this.datos?.carteles?.[id];
    return c ? { id, ...c } : null;
  }

  /** Se arma al abrir por primera vez: los carteles no se piden en la carga inicial. */
  _armar() {
    const p = this.datos.programacion;
    this.d.innerHTML = `
      <div class="leyenda-contenido">
        <header class="leyenda-cabecera">
          <h2 id="programacion-titulo" tabindex="-1"></h2>
          <button type="button" class="ficha-cerrar" id="programacion-cerrar" aria-label="Cerrar programación" title="Cerrar">${ICONO_CERRAR}</button>
        </header>
        <ul class="carteles" id="programacion-carteles"></ul>
        <p class="ficha-nota">Carteles aportados (${this.datos.meta.credito}). Toca un cartel para verlo en grande.</p>
      </div>`;
    this.d.querySelector("#programacion-titulo").textContent = p.titulo;
    this.d.querySelector("#programacion-cerrar").addEventListener("click", () => this.cerrar());
    const ul = this.d.querySelector("#programacion-carteles");
    for (const id of p.carteles) {
      const c = this.cartel(id);
      const li = document.createElement("li");
      li.className = "cartel";
      li.dataset.cartel = id;
      const img = document.createElement("img");
      img.className = "cartel-imagen";
      img.alt = c.alt;                // transcripción del texto del cartel
      img.loading = "lazy";
      img.decoding = "async";
      img.src = c.miniatura;
      img.width = 480;
      img.height = Math.round((480 * c.alto) / c.ancho);
      img.addEventListener("click", () => this.visor.abrir(c));
      const ampliar = document.createElement("button");
      ampliar.type = "button";
      ampliar.className = "boton-secundario cartel-ampliar";
      ampliar.innerHTML = ICONO_AMPLIAR;
      ampliar.append(document.createTextNode(`Ampliar: ${c.titulo}`));
      ampliar.addEventListener("click", () => this.visor.abrir(c));
      li.append(img, ampliar);
      if (c.pie) {
        const pie = document.createElement("p");
        pie.className = "cartel-pie";
        pie.textContent = c.pie;
        li.appendChild(pie);
      }
      if (c.lugar) {
        const ver = document.createElement("button");
        ver.type = "button";
        ver.className = "boton-principal cartel-ver-mapa";
        ver.id = "programacion-ver-mapa";
        ver.textContent = "Ver en el mapa";
        ver.addEventListener("click", () => {
          this._sinFoco = true;     // el foco va a la ficha que se abre, no al botón
          this.cerrar();
          this.dispatchEvent(new CustomEvent("ver-lugar", { detail: { id: c.lugar } }));
        });
        li.appendChild(ver);
      }
      ul.appendChild(li);
    }
    this.armado = true;
  }

  abrir() {
    if (!this.armado) this._armar();
    if (!this.d.open) this.d.showModal();
    this.boton?.setAttribute("aria-expanded", "true");
    this.d.querySelector(".leyenda-contenido").scrollTop = 0;
    this.d.querySelector("#programacion-titulo").focus({ preventScroll: true });
  }

  cerrar({ sinFoco = false } = {}) {
    if (sinFoco) this._sinFoco = true;
    if (this.d.open) this.d.close();
  }
}
