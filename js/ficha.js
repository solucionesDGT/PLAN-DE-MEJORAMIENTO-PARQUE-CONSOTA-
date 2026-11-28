/* ficha.js — Ficha inferior deslizable con la información de un lugar o estación.
   Se cierra con la X, con Escape o deslizándola hacia abajo.
   Se usa dos veces (mapa general y Granja), así que arma su propio contenido
   con ids que empiezan por `prefijo` (p. ej. «ficha-nombre», «ficha-granja-nombre»).

   Eventos que emite (CustomEvent):
   - "abierta"  detail: { lugar, alto }
   - "cerrada"  detail: { lugar }
*/

const UMBRAL_CIERRE = 70;      // px hacia abajo para cerrar al soltar
const VELOCIDAD_CIERRE = 0.5;  // px/ms: un deslizamiento rápido también cierra

const ICONO_FOTO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 4h6l1.5 2H20a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h3.5L9 4zm3 4.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zm0 2a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5z"/></svg>';
const ICONO_CERRAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6L6.4 19 5 17.6 10.6 12 5 6.4z"/></svg>';

const esAncha = () => window.matchMedia("(min-width: 720px)").matches;

export class Ficha extends EventTarget {
  /**
   * @param {HTMLElement} raiz
   * @param {object} o
   * @param {string} o.prefijo
   * @param {(lugar) => string} o.textoCategoria  línea bajo el nombre
   * @param {() => boolean} o.activa              si responde a Escape (vista visible)
   * @param {(lugar) => string|null} o.colorNumero color del número (el mismo del marcador; 07C)
   */
  constructor(raiz, { prefijo = "ficha", textoCategoria = () => "", activa = () => true, colorNumero = () => null } = {}) {
    super();
    this.raiz = raiz;
    this.prefijo = prefijo;
    this.textoCategoria = textoCategoria;
    this.activa = activa;
    this.colorNumero = colorNumero;
    this.lugar = null;
    this._armar();
    this.el.cerrar.addEventListener("click", () => this.cerrar());
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !e.defaultPrevented && this.estaAbierta && this.activa()) {
        e.preventDefault();
        this.cerrar();
      }
    });
    this._enlazarDeslizamiento();
  }

  get estaAbierta() { return !!this.lugar; }

  _armar() {
    const p = this.prefijo;
    this.raiz.classList.add("ficha");
    this.raiz.setAttribute("role", "dialog");
    this.raiz.setAttribute("aria-modal", "false");
    this.raiz.setAttribute("aria-labelledby", `${p}-nombre`);
    this.raiz.hidden = true;
    this.raiz.innerHTML = `
      <div class="ficha-agarre" id="${p}-agarre"><span class="ficha-asa" aria-hidden="true"></span></div>
      <header class="ficha-cabecera" id="${p}-cabecera">
        <span class="ficha-numero" id="${p}-numero" aria-hidden="true"></span>
        <div class="ficha-titulos">
          <h2 id="${p}-nombre" tabindex="-1"></h2>
          <p class="ficha-categoria" id="${p}-categoria"></p>
        </div>
        <button type="button" class="ficha-cerrar" id="${p}-cerrar" aria-label="Cerrar ficha" title="Cerrar">${ICONO_CERRAR}</button>
      </header>
      <div class="ficha-cuerpo">
        <p class="ficha-etiquetas" id="${p}-etiquetas"></p>
        <div class="ficha-accion" id="${p}-accion" hidden></div>
        <div class="ficha-foto" id="${p}-foto"></div>
        <p class="ficha-descripcion" id="${p}-descripcion"></p>
        <ul class="ficha-detalles" id="${p}-detalles" hidden></ul>
        <section class="ficha-horarios" id="${p}-horarios" hidden></section>
        <section class="ficha-menu" id="${p}-menu" hidden></section>
        <details class="ficha-actividades" id="${p}-actividades" hidden></details>
        <p class="ficha-nota" id="${p}-nota"></p>
      </div>`;
    const $ = (s) => this.raiz.querySelector(`#${p}-${s}`);
    this.el = {
      numero: $("numero"), nombre: $("nombre"), categoria: $("categoria"), etiquetas: $("etiquetas"),
      accion: $("accion"), foto: $("foto"), descripcion: $("descripcion"), nota: $("nota"),
      detalles: $("detalles"), horarios: $("horarios"), menu: $("menu"), actividades: $("actividades"),
      cerrar: $("cerrar"), agarre: $("agarre"), cabecera: $("cabecera"),
      cuerpo: this.raiz.querySelector(".ficha-cuerpo"),
    };
  }

  /**
   * @param {object} lugar
   * @param {object} o
   * @param {string[]} o.etiquetas   etiquetas extra (p. ej. «Entrada al sendero»)
   * @param {{texto:string, alHacer:Function}} o.accion  botón principal opcional
   * @param {{texto:string, alHacer:Function, id?:string, icono?:string}[]} o.acciones  varios botones
   */
  abrir(lugar, { enfocar = true, etiquetas = [], accion = null, acciones = [] } = {}) {
    this.lugar = lugar;
    this._rellenar(lugar, etiquetas, accion, acciones);
    clearTimeout(this._ocultar);
    this.raiz.hidden = false;
    this.raiz.style.transform = "";
    void this.raiz.offsetHeight; // fuerza un cuadro para que se vea la transición
    this.raiz.classList.add("abierta");
    if (enfocar) this.el.nombre.focus({ preventScroll: true });
    this.el.cuerpo.scrollTop = 0;
    this.dispatchEvent(new CustomEvent("abierta", { detail: { lugar, alto: this.altoVisible() } }));
  }

  cerrar() {
    if (!this.lugar) return;
    const lugar = this.lugar;
    this.lugar = null;
    this.raiz.classList.remove("abierta", "arrastrando");
    this.raiz.style.transform = "";
    const instantaneo = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this._ocultar = setTimeout(() => { if (!this.lugar) this.raiz.hidden = true; }, instantaneo ? 0 : 260);
    this.dispatchEvent(new CustomEvent("cerrada", { detail: { lugar } }));
  }

  /** Alto de pantalla que tapa la ficha (0 si va al costado, en pantallas anchas). */
  altoVisible() {
    if (this.raiz.hidden || !this.lugar || esAncha()) return 0;
    return this.raiz.offsetHeight;
  }

  _rellenar(lugar, etiquetasExtra, accion, acciones = []) {
    const nombre = lugar.nombre_mostrado || lugar.nombre;
    const estado = lugar.estado || {};
    this.el.numero.textContent = lugar.id;
    const color = this.colorNumero(lugar);
    if (color) this.el.numero.style.background = color;
    else this.el.numero.style.removeProperty("background");
    this.el.nombre.textContent = nombre;
    this.el.categoria.textContent = this.textoCategoria(lugar);

    // Etiquetas: extras del contexto y, si algún dato no está verificado, el aviso.
    this.el.etiquetas.replaceChildren();
    if (lugar.aviso) {
      const s = document.createElement("span");
      s.className = "etiqueta etiqueta-servicio";
      s.id = `${this.prefijo}-aviso`;
      s.textContent = lugar.aviso;
      this.el.etiquetas.appendChild(s);
    }
    for (const texto of etiquetasExtra) {
      const s = document.createElement("span");
      s.className = "etiqueta etiqueta-contexto";
      s.textContent = texto;
      this.el.etiquetas.appendChild(s);
    }
    if (Object.values(estado).some((v) => v !== "verificado")) {
      const s = document.createElement("span");
      s.className = "etiqueta etiqueta-verificacion";
      s.id = `${this.prefijo}-verificacion`;
      s.textContent = "Información en verificación";
      this.el.etiquetas.appendChild(s);
    }
    this.el.etiquetas.hidden = !this.el.etiquetas.childElementCount;

    // Botones de acción: el primero es principal; los demás, secundarios.
    this.el.accion.replaceChildren();
    const lista = acciones.length ? acciones : (accion ? [accion] : []);
    lista.forEach((a, i) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = i === 0 ? "boton-principal" : "boton-secundario";
      b.id = a.id || (i === 0 ? `${this.prefijo}-accion-boton` : `${this.prefijo}-accion-${i}`);
      if (a.icono) b.innerHTML = a.icono;
      b.append(document.createTextNode(a.texto));
      b.addEventListener("click", a.alHacer);
      this.el.accion.appendChild(b);
    });
    this.el.accion.hidden = !lista.length;

    this.el.foto.replaceChildren();
    if (lugar.foto) {
      // Se crea solo al abrir la ficha: la foto no se descarga en la carga inicial.
      const figura = document.createElement("figure");
      figura.className = "ficha-figura";
      const img = document.createElement("img");
      img.alt = `Foto de ${nombre}`;
      img.loading = "lazy";
      img.decoding = "async";
      if (lugar.foto_miniatura && lugar.foto_miniatura !== lugar.foto) {
        img.srcset = `${lugar.foto_miniatura} 480w, ${lugar.foto} 1200w`;
        img.sizes = "(min-width: 720px) 350px, 100vw";
      }
      img.src = lugar.foto_miniatura || lugar.foto;
      figura.appendChild(img);
      if (lugar.foto_fuente) {
        const credito = document.createElement("figcaption");
        credito.className = "ficha-credito";
        credito.textContent = `Foto: ${lugar.foto_fuente}`;
        figura.appendChild(credito);
      }
      this.el.foto.appendChild(figura);
    } else {
      const caja = document.createElement("div");
      caja.className = "foto-pendiente";
      caja.setAttribute("role", "img");
      caja.setAttribute("aria-label", "Foto pendiente");
      caja.innerHTML = `${ICONO_FOTO}<span>Foto pendiente</span>`;
      this.el.foto.appendChild(caja);
    }

    if (lugar.descripcion) {
      this.el.descripcion.textContent = lugar.descripcion;
      this.el.descripcion.classList.remove("pendiente");
      this.el.nota.textContent = estado.descripcion === "verificado" ? ""
        : estado.descripcion === "aportado" ? `Texto aportado (${lugar.fuente_aporte || "colaboradora"}).`
          : `Texto borrador (${estado.descripcion || "estimado"}), pendiente de aprobación.`;
    } else {
      this.el.descripcion.textContent = "Descripción pendiente.";
      this.el.descripcion.classList.add("pendiente");
      this.el.nota.textContent = "";
    }
    this.el.nota.hidden = !this.el.nota.textContent;

    this.el.detalles.replaceChildren();
    for (const d of lugar.detalles || []) {
      const li = document.createElement("li");
      li.textContent = d;
      this.el.detalles.appendChild(li);
    }
    this.el.detalles.hidden = !(lugar.detalles || []).length;

    this.el.horarios.replaceChildren();
    if ((lugar.horarios || []).length) {
      const h = document.createElement("h3");
      h.textContent = lugar.horarios_titulo || "Horarios";
      const tabla = document.createElement("dl");
      for (const f of lugar.horarios) {
        const dt = document.createElement("dt");
        dt.textContent = `${f.dias} · ${f.hora}`;
        const dd = document.createElement("dd");
        dd.textContent = f.actividad;
        tabla.append(dt, dd);
      }
      const nota = document.createElement("p");
      nota.className = "ficha-nota";
      nota.textContent = `Horario aportado (${lugar.fuente_aporte || "colaboradora"}); puede cambiar.`;
      this.el.horarios.append(h, tabla, nota);
    }
    this.el.horarios.hidden = !(lugar.horarios || []).length;

    this._rellenarMenu(lugar.menu);
    this._rellenarActividades(lugar.actividades);
  }

  /** Prompt 07E: menú del restaurante (plato, precio y código, tal cual el documento). */
  _rellenarMenu(menu) {
    const caja = this.el.menu;
    caja.replaceChildren();
    caja.hidden = !menu?.platos?.length;
    if (caja.hidden) return;
    const h = document.createElement("h3");
    h.textContent = menu.titulo;
    const ul = document.createElement("ul");
    ul.className = "menu-platos";
    for (const plato of menu.platos) {
      const li = document.createElement("li");
      li.className = "menu-plato";
      const nombre = document.createElement("span");
      nombre.className = "menu-nombre";
      nombre.textContent = plato.nombre;
      const precio = document.createElement("span");
      precio.className = "menu-precio";
      precio.textContent = plato.precio;
      const codigo = document.createElement("span");
      codigo.className = "menu-codigo";
      codigo.textContent = `Código ${plato.codigo}`;
      li.append(nombre, precio, codigo);
      ul.appendChild(li);
    }
    const nota = document.createElement("p");
    nota.className = "ficha-nota";
    nota.textContent = menu.nota;
    caja.append(h, ul, nota);
  }

  /** Prompt 07E: actividades para huéspedes (desplegable; cada fila es una tarjeta: hora, actividad y lugar). */
  _rellenarActividades(act) {
    const caja = this.el.actividades;
    caja.replaceChildren();
    caja.open = false;
    caja.hidden = !act?.dias?.length;
    if (caja.hidden) return;
    const resumen = document.createElement("summary");
    resumen.textContent = act.titulo;
    const sub = document.createElement("p");
    sub.className = "actividades-subtitulo";
    sub.textContent = act.subtitulo;
    caja.append(resumen, sub);
    for (const dia of act.dias) {
      const h = document.createElement("h4");
      h.textContent = dia.dia;
      const tabla = document.createElement("table");
      tabla.className = "tabla-actividades";
      tabla.innerHTML = '<thead><tr><th scope="col">Hora</th><th scope="col">Actividad</th><th scope="col">Lugar</th></tr></thead><tbody></tbody>';
      const cuerpo = tabla.querySelector("tbody");
      for (const f of dia.filas) {
        const tr = document.createElement("tr");
        for (const [clase, texto] of [["act-hora", f.hora], ["act-nombre", f.actividad], ["act-lugar", f.lugar]]) {
          const td = document.createElement("td");
          td.className = clase;
          td.textContent = texto;
          tr.appendChild(td);
        }
        cuerpo.appendChild(tr);
      }
      caja.append(h, tabla);
    }
    const nota = document.createElement("p");
    nota.className = "actividades-nota";
    nota.textContent = act.nota;
    const fuente = document.createElement("p");
    fuente.className = "ficha-nota";
    fuente.textContent = `Horario aportado (${act.fuente}); puede cambiar.`;
    caja.append(nota, fuente);
  }

  _enlazarDeslizamiento() {
    let inicio = null;
    const bajar = (e) => {
      if (e.target.closest("button")) return;
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (esAncha()) return;
      inicio = { y: e.clientY, t: performance.now(), id: e.pointerId, dy: 0 };
      e.currentTarget.setPointerCapture(e.pointerId);
      this.raiz.classList.add("arrastrando");
    };
    const mover = (e) => {
      if (!inicio || e.pointerId !== inicio.id) return;
      inicio.dy = Math.max(0, e.clientY - inicio.y);
      this.raiz.style.transform = `translateY(${inicio.dy}px)`;
    };
    const subir = (e) => {
      if (!inicio || e.pointerId !== inicio.id) return;
      const { dy, t } = inicio;
      const velocidad = dy / Math.max(1, performance.now() - t);
      inicio = null;
      this.raiz.classList.remove("arrastrando");
      if (dy > UMBRAL_CIERRE || (dy > 24 && velocidad > VELOCIDAD_CIERRE)) {
        this.cerrar();
      } else {
        this.raiz.style.transform = "";
      }
    };
    for (const z of [this.el.agarre, this.el.cabecera]) {
      z.addEventListener("pointerdown", bajar);
      z.addEventListener("pointermove", mover);
      z.addEventListener("pointerup", subir);
      z.addEventListener("pointercancel", subir);
    }
  }
}
