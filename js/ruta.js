/* ruta.js — Dibuja una ruta del mapa general y muestra su panel.

   - Línea: path SVG con trazo grueso de alto contraste (borde blanco + azul) y animación
     de recorrido. Va en una capa debajo de los marcadores, con grosor constante en pantalla.
   - Etiquetas «Inicio» y del destino: tamaño constante, encima de los marcadores.
   - Panel inferior: origen, destino, distancia y tiempo SIEMPRE con su rótulo de estado,
     selector («Salgo de:» o «Voy a:»), indicaciones y botón «Cerrar ruta».

   Eventos (CustomEvent):
   - "abierta"   detail: { ruta }
   - "cerrada"   detail: { ruta }
   - "recorrida" detail: { ruta }   al terminar la animación del trazo
*/

const NS = "http://www.w3.org/2000/svg";
const DURACION_ANIMACION = 1600; // ms

const ICONO_CERRAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6L6.4 19 5 17.6 10.6 12 5 6.4z"/></svg>';
export const ICONO_RUTA = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3a3 3 0 0 1 1 5.83V13a3 3 0 0 0 3 3h4.17A3 3 0 1 1 14.17 18H10a5 5 0 0 1-5-5V8.83A3 3 0 0 1 6 3zm0 2a1 1 0 1 0 0 2 1 1 0 0 0 0-2zm11 10a1 1 0 1 0 0 2 1 1 0 0 0 0-2zM15 3l5 4-5 4V8h-3V6h3V3z"/></svg>';

const reducirMovimiento = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Texto de distancia y tiempo: nunca sin rótulo. */
export function textoMedida(r) {
  if (r.estado === "medido" && r.distancia_m != null && r.tiempo_min != null) {
    // «Medido – Google Maps»: la fuente es la primera parte del método («Google Maps, a pie»).
    const [fuente, ...resto] = (r.metodo || "").split(",").map((t) => t.trim());
    const modo = resto.join(", ");
    return { cifras: `${formatear(r.distancia_m)} m · ${formatear(r.tiempo_min)} min`,
             rotulo: fuente ? `Medido – ${fuente}` : "Medido",
             detalle: [modo && modo[0].toUpperCase() + modo.slice(1), r.fecha].filter(Boolean).join(" · "),
             clase: "estado-medido" };
  }
  if (r.estado === "aproximado" && r.distancia_m != null && r.tiempo_min != null) {
    return { cifras: `≈ ${formatear(r.distancia_m)} m · ≈ ${formatear(r.tiempo_min)} min`, rotulo: "Aproximado",
             detalle: r.nota || "", clase: "estado-aproximado" };
  }
  return { cifras: "Distancia y tiempo por confirmar", rotulo: "Por confirmar",
           detalle: "Aún no hay medición en el sitio.", clase: "estado-pendiente" };
}

function formatear(n) {
  return Number(n).toLocaleString("es-CO", { maximumFractionDigits: 1 });
}

export class Ruta extends EventTarget {
  /**
   * @param {object} o
   * @param {import("./mapa.js").MapaInteractivo} o.mapa
   * @param {SVGSVGElement} o.capaLinea      capa debajo de los marcadores
   * @param {SVGSVGElement} o.capaEtiquetas  capa encima de los marcadores
   * @param {HTMLElement} o.panel
   * @param {object[]} o.rutas               registros de rutas.json
   */
  constructor({ mapa, capaLinea, capaEtiquetas, panel, rutas }) {
    super();
    this.mapa = mapa;
    this.capaLinea = capaLinea;
    this.capaEtiquetas = capaEtiquetas;
    this.panel = panel;
    this.rutas = rutas;
    this.activa = null;
    this.fijos = [];
    this._animacion = null;
    this.panel.hidden = true;
  }

  get abierta() { return !!this.activa; }

  /** Lugar del panel donde se muestran los mensajes ambientales mientras hay una ruta. */
  get ranuraMensaje() { return this.panel.querySelector("#ruta-mensaje"); }

  buscar(id) { return this.rutas.find((r) => r.id === id) || null; }

  /** Rutas hermanas (mismo tipo) para el selector. */
  _opciones(ruta) {
    // Las rutas a un lugar (7-44, 7-49, 4-55) no tienen alternativas: cada una muestra «Desde …».
    if (ruta.tipo === "lugar") return [ruta];
    return this.rutas.filter((r) => r.tipo === ruta.tipo);
  }

  abrir(id, { animar = true, enfocar = true, silencioso = false } = {}) {
    const ruta = this.buscar(id);
    if (!ruta) return false;
    this.silencioso = silencioso;   // al restaurar desde la dirección no se muestran mensajes
    this._limpiarDibujo();
    this.activa = ruta;
    this._dibujar(ruta, animar);
    this._llenarPanel(ruta);
    this.panel.hidden = false;
    if (enfocar) this.panel.querySelector("#ruta-titulo").focus({ preventScroll: true });
    this.dispatchEvent(new CustomEvent("abierta", { detail: { ruta } }));
    return true;
  }

  /** Encuadra la ruta completa en la zona libre (encima del panel y debajo de un mensaje). */
  encuadrar(animar = true) {
    if (!this.activa) return;
    const pts = this.activa.puntos.map(([x, y]) => ({ x, y }));
    // Margen amplio: deja libres los botones de zoom y el espacio de las etiquetas.
    // Márgenes: a la derecha van los botones de zoom (≈ 64 px); arriba, las etiquetas (≈ 50 px).
    this.mapa.encuadrar(pts, { animar, margen: { izq: 64, der: 72, arriba: 60, abajo: 24 }, zMax: 5 });
  }

  cerrar() {
    if (!this.activa) return;
    const ruta = this.activa;
    this._limpiarDibujo();
    this.activa = null;
    this.panel.hidden = true;
    this.panel.replaceChildren();
    this.dispatchEvent(new CustomEvent("cerrada", { detail: { ruta } }));
  }

  altoVisible() {
    if (this.panel.hidden || window.matchMedia("(min-width: 720px)").matches) return 0;
    return this.panel.offsetHeight;
  }

  /* ---------- Dibujo ---------- */

  _d(ruta) {
    const W = this.mapa.vbAncho;
    const H = this.mapa.vbAlto;
    return ruta.puntos.map(([x, y], i) => `${i ? "L" : "M"}${(x / 100 * W).toFixed(1)} ${(y / 100 * H).toFixed(1)}`).join(" ");
  }

  _dibujar(ruta, animar) {
    const d = this._d(ruta);
    const g = document.createElementNS(NS, "g");
    g.setAttribute("class", "ruta");
    g.dataset.ruta = ruta.id;
    const borde = document.createElementNS(NS, "path");
    borde.setAttribute("class", "ruta-borde");
    const linea = document.createElementNS(NS, "path");
    linea.setAttribute("class", "ruta-linea");
    for (const p of [borde, linea]) {
      p.setAttribute("d", d);
      p.setAttribute("pathLength", "1");
      p.setAttribute("vector-effect", "non-scaling-stroke");
    }
    g.append(borde, linea);
    this.capaLinea.appendChild(g);
    this.capaLinea.setAttribute("aria-hidden", "true");

    // Etiquetas de inicio y destino (tamaño constante en pantalla).
    const [x0, y0] = ruta.puntos[0];
    const [x1, y1] = ruta.puntos[ruta.puntos.length - 1];
    const destino = ruta.tipo === "granja" ? "Granja de Noé" : ruta.destino_nombre;
    // Cada etiqueta se abre hacia el interior de la ruta, para no salirse por los bordes
    // ni tapar los botones de zoom.
    const xs = ruta.puntos.map((q) => q[0]);
    const centro = (Math.min(...xs) + Math.max(...xs)) / 2;
    const lado = (x) => (x > centro + 2 ? "der" : x < centro - 2 ? "izq" : "centro");
    // Si los extremos quedan cerca (ruta corta), la etiqueta «Inicio» va debajo del punto.
    const cerca = Math.abs(x1 - x0) < 10 && Math.abs(y1 - y0) < 5;
    this.fijos.push(this.mapa.agregarFijo(this._pastilla("Inicio", "inicio", lado(x0), cerca), x0, y0));
    this.fijos.push(this.mapa.agregarFijo(this._pastilla(destino, "fin", lado(x1)), x1, y1));

    // Animación de recorrido (dasharray sobre pathLength = 1).
    if (animar && !reducirMovimiento()) {
      const t0 = performance.now();
      for (const p of [borde, linea]) {
        p.style.strokeDasharray = "1 1";
        p.style.strokeDashoffset = "1";
      }
      const paso = (t) => {
        const k = Math.min(1, (t - t0) / DURACION_ANIMACION);
        const e = 1 - Math.pow(1 - k, 2);
        for (const p of [borde, linea]) p.style.strokeDashoffset = String(1 - e);
        if (k < 1) {
          this._animacion = requestAnimationFrame(paso);
        } else {
          this._animacion = null;
          for (const p of [borde, linea]) { p.style.strokeDasharray = ""; p.style.strokeDashoffset = ""; }
          g.classList.add("completa");
          this.dispatchEvent(new CustomEvent("recorrida", { detail: { ruta } }));
        }
      };
      this._animacion = requestAnimationFrame(paso);
    } else {
      g.classList.add("completa");
      queueMicrotask(() => this.dispatchEvent(new CustomEvent("recorrida", { detail: { ruta } })));
    }
  }

  /** Pastilla SVG con punto y texto; el punto queda en (0, 0). */
  _pastilla(texto, tipo, lado = "centro", debajo = false) {
    const g = document.createElementNS(NS, "g");
    g.setAttribute("class", `ruta-pastilla ruta-${tipo}`);
    const punto = document.createElementNS(NS, "circle");
    punto.setAttribute("r", "9");
    punto.setAttribute("class", "ruta-punto");
    const t = document.createElementNS(NS, "text");
    t.setAttribute("class", "ruta-texto");
    t.textContent = texto;
    // Ancho aproximado del texto (13 px, negrita): ~7.4 px por carácter.
    const ancho = Math.round(texto.length * 7.4 + 18);
    const fondo = document.createElementNS(NS, "rect");
    fondo.setAttribute("class", "ruta-fondo");
    // lado «der»: el punto está a la derecha → la etiqueta crece hacia la izquierda (y al revés).
    const x0 = lado === "der" ? -ancho + 14 : lado === "izq" ? -14 : -ancho / 2;
    fondo.setAttribute("x", String(x0));
    fondo.setAttribute("y", debajo ? "18" : "-44");
    fondo.setAttribute("width", String(ancho));
    fondo.setAttribute("height", "26");
    fondo.setAttribute("rx", "13");
    t.setAttribute("x", String(x0 + ancho / 2));
    t.setAttribute("y", debajo ? "31" : "-31");
    const pico = document.createElementNS(NS, "path");
    pico.setAttribute("class", "ruta-pico");
    pico.setAttribute("d", debajo ? "M-6 19 L6 19 L0 11 Z" : "M-6 -19 L6 -19 L0 -11 Z");
    g.append(punto, pico, fondo, t);
    this.capaEtiquetas.appendChild(g);
    return g;
  }

  _limpiarDibujo() {
    if (this._animacion) cancelAnimationFrame(this._animacion);
    this._animacion = null;
    for (const f of this.fijos) this.mapa.quitarFijo(f);
    this.fijos = [];
    this.capaLinea.replaceChildren();
    this.capaEtiquetas.replaceChildren();
  }

  /* ---------- Panel ---------- */

  _llenarPanel(ruta) {
    const m = textoMedida(ruta);
    const opciones = this._opciones(ruta);
    const esGranja = ruta.tipo === "granja";
    const etiquetaSelector = esGranja ? "Salgo de:" : "Voy a:";
    const nombreOpcion = (r) => (esGranja ? `${r.origen} · ${r.origen_nombre}` : `${r.destino} · ${r.destino_nombre}`);

    // Si hay un mensaje ambiental en el panel, se conserva al cambiar de origen.
    const mensajePrevio = this.panel.querySelector(".mensaje-ambiental");
    this.panel.innerHTML = `
      <header class="ruta-cabecera">
        <span class="ruta-icono">${ICONO_RUTA}</span>
        <h2 id="ruta-titulo" tabindex="-1"></h2>
        <button type="button" class="boton-cerrar-ruta" id="ruta-cerrar">${ICONO_CERRAR}<span>Cerrar ruta</span></button>
      </header>
      <div class="ruta-cuerpo">
        <fieldset class="ruta-selector">
          <legend>${etiquetaSelector}</legend>
          <div class="ruta-opciones" role="radiogroup"></div>
        </fieldset>
        <div class="ruta-medida ${m.clase}" id="ruta-medida">
          <p class="ruta-cifras" id="ruta-cifras"></p>
          <p class="ruta-rotulo"><span class="etiqueta etiqueta-estado" id="ruta-rotulo"></span> <span class="ruta-detalle"></span></p>
        </div>
        <div class="ruta-ranura-mensaje" id="ruta-mensaje"></div>
        <p class="ruta-aviso-trazado" id="ruta-aviso-trazado" hidden></p>
        <details class="ruta-indicaciones" id="ruta-indicaciones">
          <summary>Ver indicaciones (<span class="ruta-n-pasos"></span> pasos)</summary>
          <ol class="ruta-pasos"></ol>
          <p class="ruta-nota-pasos">Indicaciones en borrador (estimado), basadas solo en los lugares del mapa.</p>
        </details>
      </div>`;

    // El título nombra el extremo fijo; el selector, el que se elige. Así se ven origen y destino.
    const unica = opciones.length === 1;
    this.panel.querySelector("#ruta-titulo").textContent = esGranja || unica
      ? `Hacia ${ruta.destino} ${ruta.destino_nombre}`
      : `Desde ${ruta.origen} ${ruta.origen_nombre}`;
    if (unica) {
      // Ruta sin alternativas: en vez del selector se muestra el origen.
      const desde = document.createElement("p");
      desde.className = "ruta-desde";
      desde.id = "ruta-desde";
      desde.textContent = `Desde ${ruta.origen} ${ruta.origen_nombre}`;
      this.panel.querySelector(".ruta-selector").replaceWith(desde);
    }
    this.panel.setAttribute("aria-label", `Ruta de ${ruta.origen} ${ruta.origen_nombre} a ${ruta.destino} ${ruta.destino_nombre}`);
    if (mensajePrevio) this.panel.querySelector("#ruta-mensaje").appendChild(mensajePrevio);
    this.panel.querySelector("#ruta-cifras").textContent = m.cifras;
    this.panel.querySelector("#ruta-rotulo").textContent = m.rotulo;
    this.panel.querySelector(".ruta-detalle").textContent = m.detalle;
    this.panel.querySelector(".ruta-n-pasos").textContent = ruta.pasos.length;
    if (!ruta.trazado?.validado_por_estudiante) {
      const aviso = this.panel.querySelector("#ruta-aviso-trazado");
      aviso.textContent = "Trazado propuesto, pendiente de validación.";
      aviso.hidden = false;
    }
    const ol = this.panel.querySelector(".ruta-pasos");
    for (const texto of ruta.pasos) {
      const li = document.createElement("li");
      li.textContent = texto;
      ol.appendChild(li);
    }

    const grupo = this.panel.querySelector(".ruta-opciones") || document.createElement("div");
    grupo.setAttribute("aria-label", etiquetaSelector.replace(":", ""));
    for (const r of opciones) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "opcion-ruta";
      b.setAttribute("role", "radio");
      b.setAttribute("aria-checked", String(r.id === ruta.id));
      b.tabIndex = r.id === ruta.id ? 0 : -1;
      b.dataset.ruta = r.id;
      b.innerHTML = `<span class="opcion-numero" aria-hidden="true">${esGranja ? r.origen : r.destino}</span><span class="opcion-nombre"></span>`;
      b.querySelector(".opcion-nombre").textContent = esGranja ? r.origen_nombre : r.destino_nombre;
      b.setAttribute("aria-label", nombreOpcion(r));
      b.addEventListener("click", () => {
        if (r.id !== this.activa?.id) this._cambiar(r.id);
      });
      grupo.appendChild(b);
    }
    // Flechas del teclado dentro del grupo de opciones (patrón radiogroup).
    grupo.addEventListener("keydown", (e) => {
      const botones = [...grupo.querySelectorAll(".opcion-ruta")];
      const i = botones.indexOf(document.activeElement);
      if (i < 0) return;
      let j = null;
      if (e.key === "ArrowRight" || e.key === "ArrowDown") j = (i + 1) % botones.length;
      if (e.key === "ArrowLeft" || e.key === "ArrowUp") j = (i - 1 + botones.length) % botones.length;
      if (j === null) return;
      e.preventDefault();
      botones[j].click();
    });

    this.panel.querySelector("#ruta-cerrar").addEventListener("click", () => this.cerrar());
    this.panel.querySelector("#ruta-indicaciones").addEventListener("toggle", () => {
      this.dispatchEvent(new CustomEvent("redimension"));
    });
  }

  _cambiar(id) {
    const abierto = this.panel.querySelector("#ruta-indicaciones")?.open;
    this.abrir(id, { animar: true, enfocar: false });
    if (abierto) this.panel.querySelector("#ruta-indicaciones").open = true;
    this.panel.querySelector(`.opcion-ruta[data-ruta="${id}"]`)?.focus({ preventScroll: true });
  }
}
