/* categorias.js — Barra horizontal de botones de filtro y lista compacta de lugares.

   BarraChips: «Todos» + un botón por categoría (o por grupo, en la Granja).
     Evento "cambio"  detail: { id }   (id = null para «Todos»)
   ListaLugares: panel inferior con los lugares de la categoría elegida.
     Evento "elegir"  detail: { id, instancia }
     Evento "cerrar"
*/

const SPRITE = "img/iconos.svg";
const ICONO_CERRAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6.4 5 12 10.6 17.6 5 19 6.4 13.4 12l5.6 5.6-1.4 1.4-5.6-5.6L6.4 19 5 17.6 10.6 12 5 6.4z"/></svg>';

export function icono(id, clase = "") {
  return `<svg class="${clase}" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="${SPRITE}#${id}"/></svg>`;
}

/** Icono 3D (imagen WebP hecha en Blender). Es decorativo: el texto del botón ya nombra la categoría. */
export function imagen3d(src, clase = "") {
  return `<img class="${clase}" src="${src}" alt="" width="28" height="28" decoding="async" draggable="false">`;
}

export class BarraChips extends EventTarget {
  /**
   * @param {HTMLElement} nav
   * @param {{id:string, nombre:string, color:string, icono?:string, imagen?:string, cantidad?:number}[]} opciones
   * @param {{textoTodos?:string, colorTodos?:string}} o
   */
  constructor(nav, opciones, { textoTodos = "Todos", colorTodos = "#1E5631" } = {}) {
    super();
    this.nav = nav;
    this.activo = null;
    const todas = [{ id: null, nombre: textoTodos, color: colorTodos, icono: "todos" }, ...opciones];
    nav.replaceChildren();
    this.botones = todas.map((op) => {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "chip";
      b.dataset.cat = op.id ?? "todos";
      b.style.setProperty("--color-cat", op.color);
      b.setAttribute("aria-pressed", String(op.id === null));
      const cantidad = op.cantidad != null ? ` <span class="chip-cantidad">${op.cantidad}</span>` : "";
      const figura = op.imagen ? imagen3d(op.imagen, "chip-imagen")
        : op.icono ? icono(op.icono, "chip-icono") : '<span class="chip-punto" aria-hidden="true"></span>';
      b.innerHTML = `${figura}<span>${op.nombre}</span>${cantidad}`;
      if (op.cantidad != null) b.setAttribute("aria-label", `${op.nombre}, ${op.cantidad}`);
      b.addEventListener("click", () => {
        const id = op.id === this.activo ? null : op.id; // tocar la activa vuelve a «Todos»
        this.dispatchEvent(new CustomEvent("cambio", { detail: { id } }));
      });
      nav.appendChild(b);
      return b;
    });
  }

  seleccionar(id) {
    this.activo = id ?? null;
    for (const b of this.botones) {
      const activo = (b.dataset.cat === "todos" && this.activo === null) || b.dataset.cat === this.activo;
      b.setAttribute("aria-pressed", String(activo));
      if (activo && this.nav.scrollWidth > this.nav.clientWidth) {
        const r = b.getBoundingClientRect();
        const n = this.nav.getBoundingClientRect();
        if (r.left < n.left || r.right > n.right) {
          this.nav.scrollBy({ left: r.left - n.left - 12, behavior: "smooth" });
        }
      }
    }
  }
}

export class ListaLugares extends EventTarget {
  constructor(raiz) {
    super();
    this.raiz = raiz;
    this.raiz.hidden = true;
  }

  get visible() { return !this.raiz.hidden; }

  /**
   * @param {{texto:string, icono?:string, alHacer:Function, id?:string}} [accion]  botón destacado opcional
   * @param {{src:string, srcset?:string, alt:string, texto:string, etiqueta:string, alHacer:Function, clave:string}[]} [tira]
   *        Prompt 07E: tira de fotos que se desliza arriba del panel; cada foto abre su ficha (o su cartel).
   */
  mostrar(categoria, lugares, accion = null, tira = []) {
    const unicos = [];
    const vistos = new Set();
    for (const l of lugares) if (!vistos.has(l.id)) { vistos.add(l.id); unicos.push(l); }
    this.raiz.style.setProperty("--color-cat", categoria.color);
    this.raiz.classList.toggle("con-tira", tira.length > 0);
    this.raiz.innerHTML = `
      <header class="lista-cabecera">
        ${categoria.icono_3d ? imagen3d(categoria.icono_3d, "lista-imagen") : icono(categoria.icono.split("#").pop(), "lista-icono")}
        <h2 id="lista-titulo">${categoria.nombre}</h2>
        <span class="lista-cantidad">${unicos.length} ${unicos.length === 1 ? "lugar" : "lugares"}</span>
        <button type="button" class="ficha-cerrar" id="lista-cerrar" aria-label="Cerrar lista de ${categoria.nombre}" title="Cerrar">${ICONO_CERRAR}</button>
      </header>
      ${tira.length ? `<ul class="lista-tira" id="lista-tira" aria-label="Fotos de ${categoria.nombre}"></ul>` : ""}
      ${accion ? '<div class="lista-accion"></div>' : ""}
      <ul class="lista-lugares"></ul>`;
    if (accion) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "boton-principal";
      b.id = accion.id || "lista-accion-boton";
      b.innerHTML = accion.icono || "";
      b.append(document.createTextNode(accion.texto));
      b.addEventListener("click", accion.alHacer);
      this.raiz.querySelector(".lista-accion").appendChild(b);
    }
    const ulTira = this.raiz.querySelector("#lista-tira");
    for (const t of tira) {
      const li = document.createElement("li");
      const b = document.createElement("button");
      b.type = "button";
      b.className = "tira-foto";
      b.dataset.tira = t.clave;
      b.setAttribute("aria-label", t.etiqueta);
      const img = document.createElement("img");
      img.alt = "";              // el nombre lo da el botón (aria-label); la foto es de apoyo
      img.loading = "lazy";      // no sube la carga inicial: solo se pide al abrir la categoría
      img.decoding = "async";
      img.src = t.src;
      const texto = document.createElement("span");
      texto.className = "tira-texto";
      texto.textContent = t.texto;
      b.append(img, texto);
      b.addEventListener("click", t.alHacer);
      li.appendChild(b);
      ulTira.appendChild(li);
    }
    const ul = this.raiz.querySelector(".lista-lugares");
    for (const l of unicos) {
      const li = document.createElement("li");
      const b = document.createElement("button");
      b.type = "button";
      b.className = "item-lugar";
      b.dataset.id = l.id;
      b.innerHTML = `<span class="item-numero" aria-hidden="true"></span><span class="item-nombre"></span>`;
      b.querySelector(".item-numero").textContent = l.id;
      b.querySelector(".item-nombre").textContent = l.nombre_mostrado || l.nombre;
      b.setAttribute("aria-label", `${l.id} – ${l.nombre_mostrado || l.nombre}${l.aviso ? ` (${l.aviso})` : ""}`);
      if (l.aviso) {
        const aviso = document.createElement("span");
        aviso.className = "item-aviso";
        aviso.textContent = l.aviso;
        b.querySelector(".item-nombre").appendChild(aviso);
      }
      b.addEventListener("click", () => {
        this.dispatchEvent(new CustomEvent("elegir", { detail: { id: l.id, instancia: l.instancia ?? 1 } }));
      });
      li.appendChild(b);
      ul.appendChild(li);
    }
    this.raiz.querySelector("#lista-cerrar").addEventListener("click", () => {
      this.dispatchEvent(new CustomEvent("cerrar"));
    });
    this.raiz.hidden = false;
  }

  ocultar() {
    this.raiz.hidden = true;
    this.raiz.replaceChildren();
  }

  altoVisible() {
    if (this.raiz.hidden || window.matchMedia("(min-width: 720px)").matches) return 0;
    return this.raiz.offsetHeight;
  }
}
