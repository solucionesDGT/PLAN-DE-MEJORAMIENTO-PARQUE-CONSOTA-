/* mapa.js — Imagen de un mapa + capa SVG de marcadores, con zoom y arrastre.
   Sin librerías externas. Eventos de puntero (dedo, ratón y lápiz).
   Se usa dos veces: mapa general (página 1 del PDF) y Granja de Noé (página 2).

   Sistema de coordenadas
   - Los datos traen x, y en % de la página del PDF (origen arriba a la izquierda).
   - El SVG usa un viewBox con las mismas proporciones de la imagen de 2400 px
     (general: 2400 x 2487; granja: 2400 x 1689).
   - El «lienzo» mide 1200 px CSS de ancho y se desplaza/escala con un transform.

   Eventos que emite (CustomEvent):
   - "listo"      cuando ya conoce su tamaño.
   - "seleccion"  detail: { id, instancia }  al tocar o activar un marcador.
   - "vista"      detail: { z, cx, cy }      al terminar un movimiento (para guardar estado).
   - "resolucion" detail: { src }            al cambiar a la imagen de 2400 px.
*/

const NS = "http://www.w3.org/2000/svg";
const BASE_W = 1200;

const UMBRAL_ARRASTRE = 8;   // px que debe moverse un dedo para que deje de ser un toque
const RADIO_TOQUE = 24;      // px de pantalla: zona táctil de 48 px de diámetro por marcador
const RADIO_MARCADOR = 12;   // px de pantalla (tamaño constante al hacer zoom)
const ZOOM_MAXIMO = 8;       // veces sobre «ver todo»
const ZOOM_ENCUADRE = 4;     // zoom máximo al encuadrar un grupo de lugares
const FACTOR_BOTON = 1.6;

const reducirMovimiento = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const limitar = (v, min, max) => Math.min(max, Math.max(min, v));

export class MapaInteractivo extends EventTarget {
  /**
   * @param {object} o
   * @param {HTMLElement} o.contenedor  zona visible (recorta el lienzo)
   * @param {HTMLElement} o.lienzo      capa que se mueve (imagen + SVG)
   * @param {HTMLImageElement} o.imagen
   * @param {SVGSVGElement} o.svg
   * @param {string} o.srcAlta          imagen de 2400 px
   * @param {number} o.vbAncho, o.vbAlto  viewBox del SVG (= tamaño de la imagen de 2400 px)
   * @param {{acercar?:HTMLButtonElement, alejar?:HTMLButtonElement, verTodo?:HTMLButtonElement}} o.botones
   */
  constructor({ contenedor, lienzo, imagen, svg, srcAlta, vbAncho = 2400, vbAlto = 2487, botones = {} }) {
    super();
    this.contenedor = contenedor;
    this.lienzo = lienzo;
    this.imagen = imagen;
    this.svg = svg;
    this.srcAlta = srcAlta;
    this.vbAncho = vbAncho;
    this.vbAlto = vbAlto;
    this.baseAncho = BASE_W;
    this.baseAlto = BASE_W * vbAlto / vbAncho;
    this.botones = botones;

    this.s = 1; this.tx = 0; this.ty = 0;
    this.sMin = 1; this.sMax = 8;
    this.insetInferior = 0;
    this.insetSuperior = 0;
    this.listo = false;
    this.marcadores = [];       // { lugar, g, vx, vy }
    this.punteros = new Map();
    this.gesto = null;
    this.animacion = null;
    this.altaCargada = false;
    this.cargandoAlta = false;
    this.escalaMarcadores = null;
    this.renderPendiente = false;
    this.fijos = new Set();     // elementos SVG de tamaño constante en pantalla (etiquetas de ruta)

    lienzo.style.width = `${this.baseAncho}px`;
    lienzo.style.height = `${this.baseAlto}px`;
    svg.setAttribute("viewBox", `0 0 ${vbAncho} ${vbAlto}`);

    botones.acercar?.addEventListener("click", () => this.acercar());
    botones.alejar?.addEventListener("click", () => this.alejar());
    botones.verTodo?.addEventListener("click", () => this.verTodo());

    this._enlazarEventos();
    new ResizeObserver(() => this._ajustarTamano()).observe(contenedor);
  }

  /* ---------- Marcadores ---------- */

  dibujarMarcadores(lugares) {
    this.svg.replaceChildren();
    this.marcadores = lugares.map((lugar) => {
      const nombre = lugar.nombre_mostrado || lugar.nombre;
      const g = document.createElementNS(NS, "g");
      g.setAttribute("class", "marcador");
      g.setAttribute("tabindex", "0");
      g.setAttribute("role", "button");
      g.setAttribute("aria-label", `${lugar.id} – ${nombre}`);
      g.setAttribute("aria-expanded", "false");
      g.dataset.id = lugar.id;
      g.dataset.instancia = lugar.instancia ?? 1;

      const foco = document.createElementNS(NS, "circle");
      foco.setAttribute("class", "foco");
      foco.setAttribute("r", RADIO_MARCADOR + 4);
      const disco = document.createElementNS(NS, "circle");
      disco.setAttribute("class", "disco");
      disco.setAttribute("r", RADIO_MARCADOR);
      const texto = document.createElementNS(NS, "text");
      texto.setAttribute("class", "numero");
      texto.setAttribute("aria-hidden", "true");
      texto.textContent = lugar.id;
      g.append(foco, disco, texto);

      g.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          this._emitirSeleccion(lugar);
        }
      });
      g.addEventListener("focus", () => {
        if (g.matches(":focus-visible")) this.asegurarVisible(lugar);
      });

      this.svg.appendChild(g);
      return { lugar, g, vx: lugar.x / 100 * this.vbAncho, vy: lugar.y / 100 * this.vbAlto };
    });
    this.escalaMarcadores = null;
    this._render();
  }

  marcarActivo(id) {
    this.idActivo = id;
    for (const { lugar, g } of this.marcadores) {
      const activo = lugar.id === id;
      g.classList.toggle("activo", activo);
      g.setAttribute("aria-expanded", String(activo));
    }
    this._ordenarCapas();
  }

  /**
   * Color base de cada marcador (sin filtro). `fn(lugar)` devuelve un color o null
   * (null = el color por defecto de la hoja de estilos).
   */
  colorBase(fn) {
    this._colorBase = fn;
    for (const { lugar, g } of this.marcadores) {
      const c = fn ? fn(lugar) : null;
      g.dataset.colorBase = c || "";
      if (!g.classList.contains("resaltado") || !this._colorFiltro) this._pintar(g, c);
    }
  }

  _pintar(g, color) {
    if (color) g.style.setProperty("--color-marcador", color);
    else g.style.removeProperty("--color-marcador");
  }

  /**
   * Filtro EXCLUSIVO (Prompt 07C): muestra solo los marcadores cuyos ids están en `ids`.
   * Los demás se ocultan de verdad: display:none, aria-hidden, fuera del orden de tabulación
   * y sin respuesta a toques. Con ids = null se vuelven a mostrar todos.
   * `color` (texto o función) pinta los visibles; si no se da, conservan su color base.
   */
  filtrar(ids, color = null) {
    const conjunto = ids ? new Set(ids) : null;
    this._colorFiltro = color;
    this.svg.classList.toggle("filtrando", !!conjunto);
    for (const { lugar, g } of this.marcadores) {
      const visible = !conjunto || conjunto.has(lugar.id);
      g.classList.toggle("resaltado", !!conjunto && visible);
      g.classList.toggle("oculto", !visible);
      if (visible) {
        g.removeAttribute("aria-hidden");
        g.setAttribute("tabindex", "0");
      } else {
        g.setAttribute("aria-hidden", "true");
        g.setAttribute("tabindex", "-1");
        if (document.activeElement === g) g.blur();
      }
      const c = conjunto && visible && color ? (typeof color === "function" ? color(lugar) : color) : (g.dataset.colorBase || null);
      this._pintar(g, c);
    }
    this._ordenarCapas();
  }

  /** Compatibilidad con el nombre anterior. */
  resaltar(ids, color = null) { this.filtrar(ids, color); }

  /** Ids de los marcadores que pasan el filtro activo (vacío si no hay filtro). */
  idsResaltados() {
    return [...new Set(this.marcadores.filter((m) => m.g.classList.contains("resaltado")).map((m) => m.lugar.id))];
  }

  /** Ids de los marcadores visibles en pantalla (todos si no hay filtro). */
  idsVisibles() {
    return [...new Set(this.marcadores.filter((m) => !m.g.classList.contains("oculto")).map((m) => m.lugar.id))];
  }

  _ordenarCapas() {
    // Orden de dibujo: ocultos, normales, resaltados y, encima de todo, el activo.
    const peso = (g) => (g.classList.contains("activo") ? 3 : g.classList.contains("resaltado") ? 2
      : g.classList.contains("oculto") ? 0 : 1);
    const orden = [...this.marcadores].sort((a, b) => peso(a.g) - peso(b.g)
      || (a.lugar.id - b.lugar.id) || ((a.lugar.instancia ?? 1) - (b.lugar.instancia ?? 1)));
    for (const m of orden) this.svg.appendChild(m.g);
  }

  /**
   * Registra un grupo SVG (dentro de una capa con el mismo viewBox) que debe
   * quedar en (x %, y %) con tamaño constante en pantalla, como los marcadores.
   */
  agregarFijo(g, x, y) {
    const item = { g, vx: x / 100 * this.vbAncho, vy: y / 100 * this.vbAlto };
    this.fijos.add(item);
    this._ubicarFijo(item, this.vbAncho / (this.baseAncho * this.s));
    return item;
  }

  quitarFijo(item) {
    this.fijos.delete(item);
  }

  _ubicarFijo(item, k) {
    item.g.setAttribute("transform", `translate(${item.vx} ${item.vy}) scale(${k.toFixed(5)})`);
  }

  /** Unidades del viewBox que mide 1 px de pantalla con el zoom actual. */
  get unidadesPorPixel() { return this.vbAncho / (this.baseAncho * this.s); }

  enfocarMarcador(id, instancia = 1) {
    const m = this.marcadores.find((m) => m.lugar.id === id && (m.lugar.instancia ?? 1) === instancia)
      || this.marcadores.find((m) => m.lugar.id === id);
    if (m) m.g.focus({ preventScroll: true });
  }

  /** Posición del centro de un marcador en coordenadas de pantalla (para pruebas). */
  posicionEnPantalla(lugar) {
    const r = this.contenedor.getBoundingClientRect();
    return {
      x: r.left + this.tx + (lugar.x / 100) * this.baseAncho * this.s,
      y: r.top + this.ty + (lugar.y / 100) * this.baseAlto * this.s,
    };
  }

  /* ---------- Vista ---------- */

  get zoomRelativo() { return this.s / this.sMin; }

  verTodo(animar = true) {
    this._animarA(this.sMin, this.baseAncho / 2, this.baseAlto / 2, animar);
  }

  acercar() { this._zoomBoton(FACTOR_BOTON); }
  alejar() { this._zoomBoton(1 / FACTOR_BOTON); }

  /** Vista actual: zoom relativo a «ver todo» y centro visible en % del mapa. */
  obtenerVista() {
    const { cw, chVisible, arriba } = this._medidas();
    const mx = (cw / 2 - this.tx) / this.s;
    const my = (arriba + chVisible / 2 - this.ty) / this.s;
    return { z: this.zoomRelativo, cx: (mx / this.baseAncho) * 100, cy: (my / this.baseAlto) * 100 };
  }

  aplicarVista({ z = 1, cx = 50, cy = 50 } = {}, animar = false) {
    const s = limitar(this.sMin * z, this.sMin, this.sMax);
    this._animarA(s, (cx / 100) * this.baseAncho, (cy / 100) * this.baseAlto, animar);
  }

  /**
   * Encuadra un grupo de lugares en la zona libre (encima de la ficha o la lista).
   * `margen` es un número o { izq, der, arriba, abajo } en px de pantalla.
   */
  encuadrar(lugares, { animar = true, margen = 44, zMax = ZOOM_ENCUADRE, zUnico = 3 } = {}) {
    if (!lugares.length) return;
    const m = typeof margen === "number" ? { izq: margen, der: margen, arriba: margen, abajo: margen } : margen;
    const xs = lugares.map((l) => (l.x / 100) * this.baseAncho);
    const ys = lugares.map((l) => (l.y / 100) * this.baseAlto);
    const x0 = Math.min(...xs), x1 = Math.max(...xs);
    const y0 = Math.min(...ys), y1 = Math.max(...ys);
    const { cw, chVisible } = this._medidas();
    let s;
    if (x1 - x0 < 1 && y1 - y0 < 1) {
      s = this.sMin * zUnico;
    } else {
      const sx = (cw - m.izq - m.der) / Math.max(1, x1 - x0);
      const sy = (chVisible - m.arriba - m.abajo) / Math.max(1, y1 - y0);
      s = Math.min(sx, sy);
    }
    s = limitar(s, this.sMin, Math.min(this.sMax, this.sMin * zMax));
    // Centro del grupo desplazado según la diferencia de márgenes.
    const mx = (x0 + x1) / 2 + ((m.der - m.izq) / 2) / s;
    const my = (y0 + y1) / 2 + ((m.abajo - m.arriba) / 2) / s;
    this._animarA(s, mx, my, animar);
  }

  /** Espacio que tapa un panel inferior: el mapa se mantiene visible encima de él. */
  establecerInsetInferior(px) {
    this.insetInferior = Math.max(0, px || 0);
    this._limitarTraslacion();
    this._programarRender();
  }

  /** Espacio que tapa una tarjeta superior (mensaje): los encuadres lo evitan. */
  establecerInsetSuperior(px) {
    this.insetSuperior = Math.max(0, px || 0);
  }

  /** Si el marcador queda tapado o fuera de pantalla, mueve el mapa para mostrarlo. */
  asegurarVisible(lugar, animar = true) {
    const { cw, chVisible, arriba } = this._medidas();
    const px = this.tx + (lugar.x / 100) * this.baseAncho * this.s;
    const py = this.ty + (lugar.y / 100) * this.baseAlto * this.s;
    const margen = 48;
    if (px >= margen && px <= cw - margen && py >= arriba + margen && py <= arriba + chVisible - margen) return;
    this._animarA(this.s, (lugar.x / 100) * this.baseAncho, (lugar.y / 100) * this.baseAlto, animar);
  }

  /* ---------- Internos: tamaño, límites y dibujo ---------- */

  _medidas() {
    const cw = this.contenedor.clientWidth;
    const ch = this.contenedor.clientHeight;
    const abajo = Math.min(this.insetInferior, ch * 0.75);
    const arriba = Math.min(this.insetSuperior, Math.max(0, (ch - abajo) * 0.5));
    return { cw, ch, abajo, arriba, chVisible: ch - abajo - arriba };
  }

  _ajustarTamano() {
    const { cw, ch } = this._medidas();
    if (!cw || !ch) return;
    const vistaPrevia = this.listo ? this.obtenerVista() : null;
    this.sMin = Math.min(cw / this.baseAncho, ch / this.baseAlto);
    this.sMax = this.sMin * ZOOM_MAXIMO;
    if (vistaPrevia) {
      this.aplicarVista(vistaPrevia, false);
    } else {
      this.listo = true;
      this.verTodo(false);
      this.dispatchEvent(new CustomEvent("listo"));
    }
  }

  _limitarTraslacion() {
    const { cw, ch, abajo } = this._medidas();
    const w = this.baseAncho * this.s;
    const h = this.baseAlto * this.s;
    const alto = ch - abajo;   // la tarjeta superior no limita: el mapa puede pasar por debajo
    this.tx = w <= cw ? (cw - w) / 2 : limitar(this.tx, cw - w, 0);
    this.ty = h <= alto ? (alto - h) / 2 : limitar(this.ty, alto - h, 0);
  }

  _programarRender() {
    if (this.renderPendiente) return;
    this.renderPendiente = true;
    requestAnimationFrame(() => {
      this.renderPendiente = false;
      this._render();
    });
  }

  _render() {
    this.lienzo.style.transform = `translate3d(${this.tx}px, ${this.ty}px, 0) scale(${this.s})`;
    // 1 unidad del viewBox = (baseAncho / vbAncho) * s px de pantalla.
    const k = this.vbAncho / (this.baseAncho * this.s);
    if (k !== this.escalaMarcadores) {
      this.escalaMarcadores = k;
      const ks = k.toFixed(5);
      for (const m of this.marcadores) {
        m.g.setAttribute("transform", `translate(${m.vx} ${m.vy}) scale(${ks})`);
      }
      for (const f of this.fijos) this._ubicarFijo(f, k);
    }
    this._revisarResolucion();
    this._actualizarBotones();
  }

  _actualizarBotones() {
    if (this.botones.acercar) this.botones.acercar.disabled = this.s >= this.sMax * 0.999;
    if (this.botones.alejar) this.botones.alejar.disabled = this.s <= this.sMin * 1.001;
  }

  /** Carga la imagen de 2400 px cuando la de 1200 px ya no alcanza para la pantalla. */
  _revisarResolucion() {
    if (this.altaCargada || this.cargandoAlta || !this.srcAlta || !this.listo) return;
    const dpr = window.devicePixelRatio || 1;
    if (this.baseAncho * this.s * dpr <= 1200 * 1.15) return;
    this.cargandoAlta = true;
    const img = new Image();
    img.decoding = "async";
    img.src = this.srcAlta;
    img.decode()
      .then(() => {
        this.imagen.src = this.srcAlta;
        this.altaCargada = true;
        this.dispatchEvent(new CustomEvent("resolucion", { detail: { src: this.srcAlta } }));
      })
      .catch(() => { this.cargandoAlta = false; });
  }

  _zoomEn(px, py, sNueva) {
    sNueva = limitar(sNueva, this.sMin, this.sMax);
    const mx = (px - this.tx) / this.s;
    const my = (py - this.ty) / this.s;
    this.s = sNueva;
    this.tx = px - mx * sNueva;
    this.ty = py - my * sNueva;
    this._limitarTraslacion();
    this._programarRender();
  }

  _zoomBoton(factor) {
    const v = this.obtenerVista();
    const s = limitar(this.s * factor, this.sMin, this.sMax);
    this._animarA(s, (v.cx / 100) * this.baseAncho, (v.cy / 100) * this.baseAlto, true);
  }

  /** Lleva la vista a la escala s con el punto (mx, my) del lienzo en el centro visible. */
  _animarA(s, mx, my, animar) {
    if (this.animacion) cancelAnimationFrame(this.animacion.raf);
    const { cw, chVisible, arriba } = this._medidas();
    const destino = () => {
      this.s = s;
      this.tx = cw / 2 - mx * s;
      this.ty = arriba + chVisible / 2 - my * s;
      this._limitarTraslacion();
    };
    if (!animar || reducirMovimiento()) {
      this.animacion = null;
      destino();
      this._render();
      this._emitirVista();
      return;
    }
    const ini = { s: this.s, tx: this.tx, ty: this.ty };
    destino();
    const fin = { s: this.s, tx: this.tx, ty: this.ty };
    Object.assign(this, ini);
    const t0 = performance.now();
    const dur = 260;
    this.lienzo.classList.add("en-movimiento");
    const paso = (t) => {
      const p = Math.min(1, (t - t0) / dur);
      const e = 1 - Math.pow(1 - p, 3);
      // Interpolación geométrica de la escala para que el zoom se sienta uniforme.
      this.s = ini.s * Math.pow(fin.s / ini.s, e);
      this.tx = ini.tx + (fin.tx - ini.tx) * e;
      this.ty = ini.ty + (fin.ty - ini.ty) * e;
      this._render();
      if (p < 1) {
        this.animacion.raf = requestAnimationFrame(paso);
      } else {
        this.animacion = null;
        this.lienzo.classList.remove("en-movimiento");
        this._emitirVista();
      }
    };
    this.animacion = { raf: requestAnimationFrame(paso) };
  }

  /** true mientras hay una animación de vista en curso (para pruebas). */
  get animando() { return !!this.animacion; }

  /* ---------- Internos: gestos ---------- */

  _enlazarEventos() {
    const c = this.contenedor;
    c.addEventListener("pointerdown", (e) => this._alBajar(e));
    c.addEventListener("pointermove", (e) => this._alMover(e));
    c.addEventListener("pointerup", (e) => this._alSubir(e, false));
    c.addEventListener("pointercancel", (e) => this._alSubir(e, true));
    c.addEventListener("lostpointercapture", (e) => {
      if (this.punteros.has(e.pointerId)) this._alSubir(e, true);
    });
    c.addEventListener("wheel", (e) => this._alRueda(e), { passive: false });
    // Evita el menú contextual de pulsación larga sobre el mapa en móviles.
    c.addEventListener("contextmenu", (e) => {
      if (e.target.closest(".lienzo")) e.preventDefault();
    });
  }

  _esControl(e) {
    return !!e.target.closest(".controles, .aviso, .mensaje-ambiental");
  }

  _relativo(e) {
    const r = this.contenedor.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  _iniciarInteraccion() {
    if (this.animacion) { cancelAnimationFrame(this.animacion.raf); this.animacion = null; }
    this.lienzo.classList.add("en-movimiento");
    this.contenedor.classList.add("arrastrando");
  }

  _terminarInteraccion() {
    this.lienzo.classList.remove("en-movimiento");
    this.contenedor.classList.remove("arrastrando");
    this._emitirVista();
  }

  _datosPellizco() {
    const [a, b] = [...this.punteros.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) || 1 };
  }

  _alBajar(e) {
    if (this._esControl(e)) return;
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const p = this._relativo(e);
    this.punteros.set(e.pointerId, { x: p.x, y: p.y });
    if (this.punteros.size === 1) {
      this.gesto = { tipo: "toque", x0: p.x, y0: p.y };
    } else if (this.punteros.size === 2) {
      for (const id of this.punteros.keys()) {
        try { this.contenedor.setPointerCapture(id); } catch { /* puntero ya liberado */ }
      }
      this.gesto = { tipo: "pellizco", ...this._datosPellizco() };
      this._iniciarInteraccion();
    }
  }

  _alMover(e) {
    const p = this.punteros.get(e.pointerId);
    if (!p) return;
    const q = this._relativo(e);
    const dx = q.x - p.x;
    const dy = q.y - p.y;
    p.x = q.x; p.y = q.y;

    if (this.gesto?.tipo === "pellizco" && this.punteros.size >= 2) {
      const ahora = this._datosPellizco();
      const g = this.gesto;
      this.tx += ahora.x - g.x;
      this.ty += ahora.y - g.y;
      this._zoomEn(ahora.x, ahora.y, this.s * (ahora.d / g.d));
      Object.assign(g, ahora);
      return;
    }
    if (this.gesto?.tipo === "toque" || this.gesto?.tipo === "arrastre") {
      if (this.gesto.tipo === "toque") {
        if (Math.hypot(q.x - this.gesto.x0, q.y - this.gesto.y0) < UMBRAL_ARRASTRE) return;
        this.gesto.tipo = "arrastre";
        try { this.contenedor.setPointerCapture(e.pointerId); } catch { /* sin captura */ }
        this._iniciarInteraccion();
      }
      this.tx += dx;
      this.ty += dy;
      this._limitarTraslacion();
      this._programarRender();
    }
  }

  _alSubir(e, cancelado) {
    if (!this.punteros.has(e.pointerId)) return;
    const p = this.punteros.get(e.pointerId);
    this.punteros.delete(e.pointerId);
    const g = this.gesto;

    if (this.punteros.size === 0) {
      if (g?.tipo === "toque" && !cancelado) {
        this._resolverToque(p.x, p.y);
      } else if (g && g.tipo !== "toque") {
        this._terminarInteraccion();
      }
      this.gesto = null;
    } else if (this.punteros.size === 1 && g?.tipo === "pellizco") {
      // Queda un dedo: sigue como arrastre sin saltos.
      this.gesto = { tipo: "arrastre" };
    }
  }

  _alRueda(e) {
    if (this._esControl(e)) return;
    e.preventDefault();
    const p = this._relativo(e);
    const unidad = e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1;
    const factor = Math.exp(-e.deltaY * unidad * 0.0018);
    if (this.animacion) { cancelAnimationFrame(this.animacion.raf); this.animacion = null; }
    this._zoomEn(p.x, p.y, this.s * factor);
    clearTimeout(this._finRueda);
    this._finRueda = setTimeout(() => this._emitirVista(), 250);
  }

  /** Un toque elige el marcador VISIBLE más cercano dentro del radio táctil. */
  _resolverToque(px, py) {
    let mejor = null;
    let dMin = RADIO_TOQUE;
    for (const m of this.marcadores) {
      if (m.g.classList.contains("oculto")) continue;   // filtro exclusivo: los ocultos no responden
      const x = this.tx + (m.lugar.x / 100) * this.baseAncho * this.s;
      const y = this.ty + (m.lugar.y / 100) * this.baseAlto * this.s;
      const d = Math.hypot(px - x, py - y);
      if (d <= dMin) { mejor = m; dMin = d; }
    }
    if (mejor) this._emitirSeleccion(mejor.lugar);
  }

  _emitirSeleccion(lugar) {
    this.dispatchEvent(new CustomEvent("seleccion", { detail: { id: lugar.id, instancia: lugar.instancia ?? 1 } }));
  }

  _emitirVista() {
    this.dispatchEvent(new CustomEvent("vista", { detail: this.obtenerVista() }));
  }
}
