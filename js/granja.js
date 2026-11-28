/* granja.js — Vista de detalle de la Granja de Noé (página 2 del PDF).
   Es una pantalla independiente: la página 2 tiene otra orientación que el mapa
   general, así que nunca se superpone a él.

   Eventos que emite (CustomEvent):
   - "volver"   al pulsar «Volver al mapa general».
   - "estado"   detail: { estacion, grupo, z, cx, cy }  para guardar en la dirección.
*/
import { MapaInteractivo } from "./mapa.js";
import { Ficha } from "./ficha.js";
import { BarraChips } from "./categorias.js";

/* Grupos propuestos en la auditoría (campo categoria_propuesta de granja.json).
   Los colores son propuesta de diseño, no oficiales del parque. */
export const GRUPOS = [
  { id: "animales", nombre: "Animales", origen: "Animales", color: "#8D4A12" },
  { id: "cultivos", nombre: "Cultivos", origen: "Cultivos y agricultura", color: "#2E7D32" },
  { id: "sostenibilidad", nombre: "Sostenibilidad", origen: "Sostenibilidad / gestión ambiental", color: "#00695C" },
  { id: "servicios", nombre: "Servicios", origen: "Servicios", color: "#1565C0" },
  { id: "patrimonio", nombre: "Patrimonio", origen: "Patrimonio / procesos", color: "#6A3D9A" },
];
export const COLOR_ESTACION = "#37474F";

const DATOS = "datos/granja.json";
// Fondo «limpio» (Prompt 07C): sin las placas numeradas impresas.
const IMAGEN = { baja: "img/granja-limpio-1200.webp", alta: "img/granja-limpio-2400.webp" };

const grupoDe = (estacion) => GRUPOS.find((g) => g.origen === estacion.categoria_propuesta) || null;

export class VistaGranja extends EventTarget {
  constructor(raiz) {
    super();
    this.raiz = raiz;
    this.estaciones = [];
    this.grupo = null;
    this.estacion = null;
    this.mapa = null;
    this.ficha = null;
    this._preparada = null;
    this.zona = raiz.querySelector("#zona-granja");
    raiz.querySelector("#btn-volver").addEventListener("click", () => this.dispatchEvent(new CustomEvent("volver")));
  }

  get visible() { return !this.raiz.hidden; }

  /** Carga datos e imagen la primera vez que se abre (no pesa en la carga inicial). */
  preparar() {
    if (!this._preparada) this._preparada = this._cargar();
    return this._preparada;
  }

  async _cargar() {
    const aviso = this.raiz.querySelector("#aviso-granja");
    aviso.hidden = false;
    aviso.classList.remove("error");
    const imagen = this.raiz.querySelector("#granja-imagen");
    try {
      const cargaImagen = new Promise((ok, mal) => {
        imagen.addEventListener("load", ok, { once: true });
        imagen.addEventListener("error", () => mal(new Error(`No se pudo cargar ${IMAGEN.baja}.`)), { once: true });
      });
      imagen.src = IMAGEN.baja;
      const respuesta = await fetch(DATOS, { cache: "no-cache" }).catch(() => { throw new Error(`Sin conexión al pedir ${DATOS}.`); });
      if (!respuesta.ok) throw new Error(`${DATOS} respondió ${respuesta.status} ${respuesta.statusText}.`);
      const datos = await respuesta.json();
      if (!Array.isArray(datos?.estaciones) || !datos.estaciones.length) throw new Error("granja.json no trae la lista «estaciones».");
      this.estaciones = datos.estaciones;
      await cargaImagen;
    } catch (err) {
      this._preparada = null; // permite reintentar
      console.warn("[granja] Error de carga:", err.message);
      aviso.classList.add("error");
      aviso.innerHTML = `<p>No pudimos cargar el mapa de la Granja.</p><p class="detalle"></p>`;
      aviso.querySelector(".detalle").textContent = err.message;
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = "Reintentar";
      b.addEventListener("click", () => { aviso.innerHTML = "<p>Cargando la Granja…</p>"; this.preparar(); });
      aviso.appendChild(b);
      throw err;
    }

    this.mapa = new MapaInteractivo({
      contenedor: this.raiz.querySelector("#mapa-granja"),
      lienzo: this.raiz.querySelector("#lienzo-granja"),
      imagen,
      svg: this.raiz.querySelector("#capa-granja"),
      srcAlta: IMAGEN.alta,
      vbAncho: 2400,
      vbAlto: 1689,
      botones: {
        acercar: this.raiz.querySelector("#granja-acercar"),
        alejar: this.raiz.querySelector("#granja-alejar"),
        verTodo: this.raiz.querySelector("#granja-ver-todo"),
      },
    });
    this.mapa.dibujarMarcadores(this.estaciones);

    this.ficha = new Ficha(this.raiz.querySelector("#ficha-granja"), {
      prefijo: "ficha-granja",
      activa: () => this.visible,
      colorNumero: () => COLOR_ESTACION,   // mismo gris pizarra de los marcadores de la Granja
      textoCategoria: (e) => {
        const g = grupoDe(e);
        return `Granja de Noé · Grupo propuesto: ${g ? g.nombre : e.categoria_propuesta}`;
      },
    });

    const cantidades = new Map(GRUPOS.map((g) => [g.id, this.estaciones.filter((e) => grupoDe(e)?.id === g.id).length]));
    this.barra = new BarraChips(
      this.raiz.querySelector("#filtros-granja"),
      GRUPOS.map((g) => ({ id: g.id, nombre: g.nombre, color: g.color, cantidad: cantidades.get(g.id) })),
      { textoTodos: "Todas", colorTodos: COLOR_ESTACION },
    );

    this.barra.addEventListener("cambio", (e) => this.filtrar(e.detail.id, { encuadrar: true }));
    this.mapa.addEventListener("seleccion", (e) => this.abrirEstacion(e.detail.id));
    this.mapa.addEventListener("vista", () => this._emitirEstado());
    this.ficha.addEventListener("cerrada", (e) => {
      this.estacion = null;
      this.mapa.marcarActivo(null);
      this.mapa.establecerInsetInferior(0);
      if (this.visible && !this._cerrandoPorCodigo) this.mapa.enfocarMarcador(e.detail.lugar.id);
      this._emitirEstado();
    });

    if (!this.mapa.listo) await new Promise((r) => this.mapa.addEventListener("listo", r, { once: true }));
    aviso.hidden = true;
  }

  filtrar(grupoId, { encuadrar = false } = {}) {
    this.grupo = grupoId || null;
    this.barra.seleccionar(this.grupo);
    if (!this.grupo) {
      this.mapa.filtrar(null);
      if (encuadrar) this.mapa.verTodo();
    } else {
      const g = GRUPOS.find((x) => x.id === this.grupo);
      const del = this.estaciones.filter((e) => grupoDe(e)?.id === this.grupo);
      this.mapa.filtrar(del.map((e) => e.id), g.color);
      if (encuadrar) this.mapa.encuadrar(del);
    }
    this._emitirEstado();
  }

  abrirEstacion(id, { enfocar = true, animar = true } = {}) {
    const e = this.estaciones.find((x) => x.id === id);
    if (!e) return;
    this.estacion = id;
    this.mapa.marcarActivo(id);
    this.ficha.abrir(e, { enfocar });
    this.mapa.establecerInsetInferior(this.ficha.altoVisible());
    this.mapa.asegurarVisible(e, animar);
    this._emitirEstado();
  }

  /** Aplica el estado leído de la dirección (#granja&estacion=5&grupo=animales&z=2&c=50,40). */
  aplicarEstado({ estacion = null, grupo = null, z = null, cx = 50, cy = 50 } = {}) {
    this.filtrar(GRUPOS.some((g) => g.id === grupo) ? grupo : null);
    if (z) this.mapa.aplicarVista({ z, cx, cy }, false);
    if (estacion && this.estaciones.some((e) => e.id === estacion)) {
      this.abrirEstacion(estacion, { enfocar: false, animar: false });
    } else if (this.ficha.estaAbierta) {
      this._cerrandoPorCodigo = true;
      this.ficha.cerrar();
      this._cerrandoPorCodigo = false;
    }
  }

  obtenerEstado() {
    if (!this.mapa) return { estacion: null, grupo: null };
    const v = this.mapa.obtenerVista();
    return {
      estacion: this.estacion,
      grupo: this.grupo,
      z: Math.round(v.z * 100) / 100,
      cx: Math.round(v.cx * 100) / 100,
      cy: Math.round(v.cy * 100) / 100,
    };
  }

  _emitirEstado() {
    if (this.visible) this.dispatchEvent(new CustomEvent("estado", { detail: this.obtenerEstado() }));
  }
}

export { grupoDe };
