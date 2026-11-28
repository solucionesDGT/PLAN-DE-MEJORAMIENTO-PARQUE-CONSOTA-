/* app.js — Arranque del prototipo: carga los datos, crea el mapa general, la barra
   de categorías, la ficha, los mensajes ambientales, la vista de la Granja y la
   leyenda; maneja errores de carga y guarda el estado.

   Dirección (hash):
   - Mapa general:  #lugar=7&cat=alojamiento&z=2.5&c=23.96,46.58   (replaceState)
   - Ruta abierta:  #ruta=7-53&z=…&c=…
   - Granja:        #granja&estacion=5&grupo=animales&z=2&c=50,40   (pushState al entrar,
                    para que el botón atrás del celular vuelva al mapa general)
   - Programación:  #programacion   (Prompt 07E; pushState al abrir: atrás lo cierra)
   También se guarda el estado del mapa general en localStorage como respaldo.
*/
import { MapaInteractivo } from "./mapa.js";
import { Ficha } from "./ficha.js";
import { BarraChips, ListaLugares } from "./categorias.js";
import { Mensajes } from "./mensajes.js";
import { VistaGranja } from "./granja.js";
import { crearLeyenda } from "./leyenda.js";
import { Ruta, ICONO_RUTA } from "./ruta.js";
import { estado } from "./estado.js";
import { Programacion, VisorCartel, ICONO_PROGRAMACION } from "./programacion.js";

const DATOS = {
  lugares: "datos/lugares.json",
  categorias: "datos/categorias.json",
  mensajes: "datos/mensajes.json",
  rutas: "datos/rutas.json",
  programacion: "datos/programacion.json",   // Prompt 07E: carteles y tiras de fotos
};
// Fondo «limpio» (Prompt 07C): copia del dibujo sin las placas numeradas impresas, para que
// todos los números visibles salgan de la capa interactiva y el filtro pueda ocultarlos.
const IMAGEN_ALTA = "img/mapa-general-limpio-2400.webp";
const COLOR_OTROS = "#546E7A";   // lugares sin categoría del Word: gris azulado, distinto del rojo del PDF
const CLAVE_ESTADO = "consota-mapa-estado-v1";
const ID_SENDERO = 37;
const ID_GRANJA = 53;

const $ = (id) => document.getElementById(id);
const aviso = $("aviso");
const avisoTexto = $("aviso-texto");
const zonaGeneral = $("zona-general");

let mapa, ficha, barra, lista, mensajes, granja, ruta, programacion, visor;
let contenido07e = null;      // datos/programacion.json
let focoAntesDeRuta = null;   // elemento al que vuelve el foco al cerrar la ruta
let lugares = [];
let categorias = [];
let lugarAbierto = null;      // { id, instancia }
let categoriaActiva = null;   // id de categoría o null
let vista = "general";
let arrancado = false;
let cerrandoPorCodigo = false;

/* ---------- Avisos ---------- */

function mostrarCarga(texto) {
  aviso.className = "aviso";
  aviso.setAttribute("role", "status");
  avisoTexto.textContent = texto;
  aviso.querySelectorAll(".detalle, button").forEach((n) => n.remove());
  aviso.hidden = false;
}

function mostrarError(titulo, detalle) {
  aviso.className = "aviso error";
  aviso.setAttribute("role", "alert");
  avisoTexto.textContent = titulo;
  aviso.querySelectorAll(".detalle, button").forEach((n) => n.remove());
  const p = document.createElement("p");
  p.className = "detalle";
  p.textContent = location.protocol === "file:"
    ? "El mapa se abrió como archivo local. Ábrelo desde un servidor web (ver instrucciones del README)."
    : detalle;
  const boton = document.createElement("button");
  boton.type = "button";
  boton.textContent = "Reintentar";
  boton.addEventListener("click", () => location.reload());
  aviso.append(p, boton);
  aviso.hidden = false;
}

/* ---------- Datos ---------- */

async function cargarJSON(url) {
  let respuesta;
  try {
    respuesta = await fetch(url, { cache: "no-cache" });
  } catch {
    throw new Error(`Sin conexión al pedir ${url}.`);
  }
  if (!respuesta.ok) throw new Error(`${url} respondió ${respuesta.status} ${respuesta.statusText}.`);
  try {
    return await respuesta.json();
  } catch {
    throw new Error(`${url} no es un JSON válido.`);
  }
}

function validarLugares(datos) {
  const lista = datos?.lugares;
  if (!Array.isArray(lista) || lista.length === 0) throw new Error("lugares.json no trae la lista «lugares».");
  for (const l of lista) {
    if (!Number.isFinite(l.id) || !Number.isFinite(l.x) || !Number.isFinite(l.y) || !l.nombre) {
      throw new Error(`Registro incompleto en lugares.json (id ${l.id ?? "?"}).`);
    }
  }
  return lista;
}

function esperarImagen(img) {
  if (img.complete && img.naturalWidth > 0) return Promise.resolve();
  return new Promise((resolve, reject) => {
    img.addEventListener("load", resolve, { once: true });
    img.addEventListener("error", () => reject(new Error(`No se pudo cargar ${img.getAttribute("src")}.`)), { once: true });
  });
}

/* ---------- Dirección y estado ---------- */

const parametros = () => new URLSearchParams(location.hash.slice(1));
const rutaActual = () => (parametros().has("granja") ? "granja" : "general");

function leerCentro(h) {
  const [cx, cy] = (h.get("c") || "").split(",").map(Number);
  return { cx: Number.isFinite(cx) ? cx : 50, cy: Number.isFinite(cy) ? cy : 50 };
}

function leerEstadoGeneral() {
  const h = parametros();
  if (!h.has("granja") && (h.has("z") || h.has("lugar") || h.has("cat") || h.has("ruta"))) {
    return {
      z: Number(h.get("z")) || 1, ...leerCentro(h),
      lugar: h.has("lugar") ? Number(h.get("lugar")) : null,
      inst: Number(h.get("i")) || 1,
      cat: h.get("cat"),
      ruta: h.get("ruta"),
    };
  }
  try {
    const guardado = JSON.parse(localStorage.getItem(CLAVE_ESTADO) || "null");
    if (guardado && typeof guardado === "object") return guardado;
  } catch { /* almacenamiento no disponible */ }
  return null;
}

function hashGeneral() {
  const v = mapa.obtenerVista();
  const e = {
    z: Math.round(v.z * 100) / 100, cx: Math.round(v.cx * 100) / 100, cy: Math.round(v.cy * 100) / 100,
    lugar: lugarAbierto?.id ?? null, inst: lugarAbierto?.instancia ?? 1, cat: categoriaActiva,
    ruta: ruta?.activa?.id ?? null,
  };
  try { localStorage.setItem(CLAVE_ESTADO, JSON.stringify(e)); } catch { /* sin almacenamiento */ }
  const partes = [];
  if (e.lugar != null) {
    partes.push(`lugar=${e.lugar}`);
    if (e.inst > 1) partes.push(`i=${e.inst}`);
  }
  if (e.cat) partes.push(`cat=${e.cat}`);
  if (e.ruta) partes.push(`ruta=${e.ruta}`);
  partes.push(`z=${e.z}`, `c=${e.cx},${e.cy}`);
  return `#${partes.join("&")}`;
}

function guardarEstado() {
  if (!mapa || !arrancado || vista !== "general" || programacion?.abierta) return;
  try { history.replaceState(history.state, "", hashGeneral()); } catch { /* sin historial */ }
}

function guardarEstadoGranja(e) {
  if (!arrancado || vista !== "granja") return;
  const partes = ["granja"];
  if (e.estacion) partes.push(`estacion=${e.estacion}`);
  if (e.grupo) partes.push(`grupo=${e.grupo}`);
  if (e.z) partes.push(`z=${e.z}`, `c=${e.cx},${e.cy}`);
  try { history.replaceState(history.state, "", `#${partes.join("&")}`); } catch { /* sin historial */ }
}

/* ---------- Mapa general: lugares y categorías ---------- */

function buscarLugar(id, instancia = 1) {
  return lugares.find((l) => l.id === id && l.instancia === instancia) || lugares.find((l) => l.id === id);
}

function textoCategoria(lugar) {
  const cat = categorias.find((c) => c.id === lugar.categoria);
  if (cat) return cat.nombre;
  return `Otros lugares${lugar.categoria_propuesta ? ` · propuesta: ${lugar.categoria_propuesta}` : ""}`;
}

function actualizarInset() {
  mapa.establecerInsetInferior(Math.max(ficha.altoVisible(), lista.altoVisible(), ruta?.altoVisible() ?? 0));
}

/* ---------- Rutas ---------- */

const RUTA_GRANJA_DESDE = { 7: "7-53", 4: "4-53", 45: "45-53" };
const RUTA_LLEGADA_A = { 3: "2-3", 4: "2-4", 43: "2-43", 45: "2-43" };
let ultimaRutaGranja = "7-53";

/** Botones de la ficha según el lugar (accesos a rutas y a la Granja). */
function accionesDe(lugar) {
  const a = [];
  if (lugar.id === ID_GRANJA) {
    a.push({ texto: "Cómo llegar", icono: ICONO_RUTA, id: "ficha-como-llegar", alHacer: () => abrirRuta(ultimaRutaGranja) });
    a.push({ texto: "Ver mapa de la Granja", id: "ficha-ver-granja", alHacer: irAGranja });
    return a;
  }
  if (lugar.id === 49) {   // Prompt 07E: ruta Hotel Chapola → Réplica de Pereira antigua
    a.push({ texto: "Cómo llegar", icono: ICONO_RUTA, id: "ficha-como-llegar", alHacer: () => abrirRuta("7-49") });
    return a;
  }
  if (lugar.id === 55) {   // Prompt 07E: ruta Cabañas Caracolillo → Piscina de olas
    a.push({ texto: "Cómo llegar", icono: ICONO_RUTA, id: "ficha-como-llegar", alHacer: () => abrirRuta("4-55") });
    return a;
  }
  if (lugar.id === 44) {   // Prompt 07B: ruta Hotel Chapola → Restaurante Cacique Consotá
    a.push({ texto: "Cómo llegar", icono: ICONO_RUTA, id: "ficha-como-llegar", alHacer: () => abrirRuta("7-44") });
    return a;
  }
  if (lugar.id === 7) {
    a.push({ texto: "Cómo llegar a la Granja de Noé", icono: ICONO_RUTA, id: "ficha-como-llegar", alHacer: () => abrirRuta("7-53") });
    return a;
  }
  if (RUTA_LLEGADA_A[lugar.id]) {
    const texto = lugar.id === 45 ? "Cómo llegar (hasta la Recepción Cabañas Consotá)" : "Cómo llegar";
    a.push({ texto, icono: ICONO_RUTA, id: "ficha-como-llegar", alHacer: () => abrirRuta(RUTA_LLEGADA_A[lugar.id]) });
  }
  if (RUTA_GRANJA_DESDE[lugar.id]) {
    a.push({ texto: "Ruta a la Granja de Noé", id: "ficha-ruta-granja", alHacer: () => abrirRuta(RUTA_GRANJA_DESDE[lugar.id]) });
  }
  return a;
}

function abrirRuta(id, { animar = true, restaurando = false } = {}) {
  if (!ruta.buscar(id)) return;
  if (!restaurando) focoAntesDeRuta = document.activeElement;
  // La ruta ocupa el panel inferior: se cierran la ficha y la lista de categoría.
  if (categoriaActiva) elegirCategoria(null, { encuadrar: false, usuario: false });
  cerrarFichaPorCodigo();
  ruta.abrir(id, { animar, enfocar: !restaurando, silencioso: restaurando });
}

function marcarLugaresDeRuta(r) {
  const capa = $("capa-marcadores");
  capa.classList.toggle("con-ruta", !!r);
  for (const g of capa.querySelectorAll(".marcador")) {
    const dentro = !!r && (+g.dataset.id === r.origen || +g.dataset.id === r.destino);
    g.classList.toggle("en-ruta", dentro);
  }
}

function abrirLugar(id, instancia = 1, { enfocar = true, animar = true, centrar = false, usuario = true } = {}) {
  const lugar = buscarLugar(id, instancia);
  if (!lugar) return;
  lugarAbierto = { id: lugar.id, instancia: lugar.instancia };
  mapa.marcarActivo(lugar.id);
  if (ruta?.abierta) ruta.cerrar();
  ficha.abrir(lugar, {
    enfocar,
    etiquetas: lugar.id === ID_SENDERO ? ["Entrada al sendero"] : [],
    acciones: accionesDe(lugar),
  });
  actualizarInset();
  if (usuario) mensajes.alAbrirLugar(lugar.id, zonaGeneral);
  if (centrar) mapa.encuadrar([lugar], { animar });
  else mapa.asegurarVisible(lugar, animar);
  guardarEstado();
}

function cerrarFichaPorCodigo() {
  if (!ficha.estaAbierta) return;
  cerrandoPorCodigo = true;
  ficha.cerrar();
  cerrandoPorCodigo = false;
}

/** Pide el cambio al estado único; el mapa y la lista se actualizan en aplicarCategoria. */
function elegirCategoria(id, opciones = {}) {
  estado.fijarCategoria(id, opciones);
}

function aplicarCategoria({ id, opciones: { usuario = true, encuadrar = true } = {} }) {
  const cat = categorias.find((c) => c.id === id) || null;
  categoriaActiva = cat ? cat.id : null;
  barra.seleccionar(categoriaActiva);
  if (cat && ruta?.abierta) ruta.cerrar();
  cerrarFichaPorCodigo();

  if (!cat) {
    mensajes.cerrar();            // «Todos» cierra el mensaje de la categoría anterior (07D)
    mapa.filtrar(null);
    lista.ocultar();
    actualizarInset();
    if (encuadrar) mapa.verTodo();
    guardarEstado();
    return;
  }

  mapa.filtrar(cat.ids, cat.color);
  // El mensaje va primero para que el encuadre deje libre la zona que ocupa.
  // Cada clic muestra el de esta categoría y reemplaza el anterior (07D).
  if (usuario) mensajes.alEntrarCategoria(cat.id, zonaGeneral);
  const delGrupo = lugares.filter((l) => cat.ids.includes(l.id));
  if (cat.ids.length === 1) {
    // Sendero de la Memoria Indígena y Granja de Noé: un solo punto → centrar y abrir su ficha.
    lista.ocultar();
    abrirLugar(cat.ids[0], 1, { centrar: encuadrar, animar: encuadrar, usuario: false, enfocar: usuario });
  } else {
    const accion = cat.id === "alojamiento"
      ? { texto: "Ruta a la Granja de Noé", icono: ICONO_RUTA, id: "lista-ruta-granja", alHacer: () => abrirRuta("7-53") }
      : null;
    lista.mostrar(cat, delGrupo, accion, tiraDe(cat.id));
    actualizarInset();
    if (encuadrar) mapa.encuadrar(delGrupo);
  }
  guardarEstado();
}

/* ---------- Prompt 07E: tira de fotos y Programación ---------- */

/** Fotos de la tira del panel de una categoría: cada una abre la ficha de su lugar (o su cartel). */
function tiraDe(idCategoria) {
  const items = [];
  for (const t of contenido07e?.tiras?.[idCategoria] || []) {
    if (t.cartel) {
      const c = programacion.cartel(t.cartel);
      if (!c) continue;
      items.push({ clave: `cartel-${c.id}`, src: c.miniatura, texto: c.titulo,
                   etiqueta: `Ampliar cartel: ${c.titulo}`, alHacer: () => visor.abrir(c) });
    } else {
      const l = buscarLugar(t.lugar);
      if (!l?.foto) continue;
      const nombre = l.nombre_mostrado || l.nombre;
      items.push({ clave: `lugar-${l.id}`, src: l.foto_miniatura || l.foto, texto: `${l.id} · ${nombre}`,
                   etiqueta: `Ver ficha: ${l.id} ${nombre}`, alHacer: () => abrirLugar(l.id, l.instancia) });
    }
  }
  return items;
}

let cerrandoPorHistorial = false;

function abrirProgramacion({ historial = true } = {}) {
  if (vista !== "general" || programacion.abierta) return;
  programacion.abrir();
  if (historial) {
    try { history.pushState({ vista: "programacion" }, "", "#programacion"); } catch { /* sin historial */ }
  }
}

/** Al cerrar el panel (X, Escape, fondo o «Ver en el mapa»): la dirección vuelve al mapa. */
function alCerrarProgramacion() {
  if (cerrandoPorHistorial) return;
  if (history.state?.vista === "programacion") history.back();    // el popstate reescribe el estado
  else guardarEstado();
}

/** «Ver en el mapa» de un cartel: abre la ficha del lugar; si el filtro lo oculta, vuelve a «Todos». */
function verLugarDesdeProgramacion(id) {
  const cat = categorias.find((c) => c.id === categoriaActiva);
  if (cat && !cat.ids.includes(id)) elegirCategoria(null, { encuadrar: false, usuario: false });
  abrirLugar(id, 1, { centrar: true });
}

/* ---------- Vistas: mapa general ⇄ Granja ---------- */

async function irAGranja() {
  if (vista === "granja") return;
  history.pushState({ vista: "granja" }, "", "#granja");
  await mostrarVista("granja");
}

function volverAGeneral() {
  if (history.state?.vista === "granja") {
    history.back();               // el popstate muestra el mapa general
  } else {
    // Se llegó directo a #granja (por ejemplo, con un enlace o un QR).
    history.replaceState(null, "", "#");
    mostrarVista("general");
  }
}

async function mostrarVista(destino) {
  if (destino === vista && arrancado) {
    if (destino === "granja" && granja.mapa) granja.aplicarEstado(leerEstadoGranja());
    return;
  }
  vista = destino;
  mensajes.cerrar(false);
  mapa.establecerInsetSuperior(0);
  granja.mapa?.establecerInsetSuperior(0);
  const enGranja = destino === "granja";
  $("vista-general").hidden = enGranja;
  $("vista-granja").hidden = !enGranja;
  document.title = enGranja ? "Granja de Noé — Parque Consotá" : "Parque Consotá — Mapa interactivo";

  if (enGranja) {
    // Leer la dirección antes de cargar: al prepararse, el mapa guarda su vista inicial.
    const estadoGranja = leerEstadoGranja();
    $("granja-titulo").focus({ preventScroll: true });
    try {
      await granja.preparar();
    } catch {
      return; // el aviso de error ya está en pantalla
    }
    if (vista !== "granja") return;
    granja.aplicarEstado(estadoGranja);
    mensajes.alEntrarCategoria("granja", $("zona-granja"));
  } else {
    guardarEstado();
    const boton = $("ficha-ver-granja") || $("ficha-accion-boton");
    if (ficha?.estaAbierta && boton) boton.focus({ preventScroll: true });
  }
}

function leerEstadoGranja() {
  const h = parametros();
  return {
    estacion: Number(h.get("estacion")) || null,
    grupo: h.get("grupo"),
    z: Number(h.get("z")) || null,
    ...leerCentro(h),
  };
}

/* ---------- Arranque ---------- */

async function iniciar() {
  mostrarCarga("Cargando mapa…");
  const imagen = $("mapa-imagen");

  mapa = new MapaInteractivo({
    contenedor: $("mapa"),
    lienzo: $("lienzo"),
    imagen,
    svg: $("capa-marcadores"),
    srcAlta: IMAGEN_ALTA,
    vbAncho: 2400,
    vbAlto: 2487,
    botones: { acercar: $("btn-acercar"), alejar: $("btn-alejar"), verTodo: $("btn-ver-todo") },
  });

  let datos;
  try {
    datos = await Promise.all([
      cargarJSON(DATOS.lugares),
      cargarJSON(DATOS.categorias),
      cargarJSON(DATOS.mensajes),
      cargarJSON(DATOS.rutas),
      esperarImagen(imagen),
      cargarJSON(DATOS.programacion),
    ]);
    if (!Array.isArray(datos[3]?.rutas) || !datos[3].rutas.length) throw new Error("rutas.json no trae la lista «rutas».");
    // Prompt 07G: un lugar con «oculto: true» queda desactivado por ahora (sigue en lugares.json).
    const todos = validarLugares(datos[0]);
    const ocultos = new Set(todos.filter((l) => l.oculto).map((l) => l.id));
    lugares = todos.filter((l) => !ocultos.has(l.id));
    categorias = [...(datos[1]?.categorias || [])].sort((a, b) => a.orden - b.orden)
      .map((c) => ({ ...c, ids: c.ids.filter((i) => !ocultos.has(i)) }));
    datos[3].rutas = datos[3].rutas.filter((r) => !ocultos.has(r.origen) && !ocultos.has(r.destino));
    if (categorias.length === 0) throw new Error("categorias.json no trae categorías.");
  } catch (err) {
    console.warn("[mapa] Error de carga:", err.message);
    mostrarError("No pudimos cargar la información del mapa.", err.message);
    return;
  }

  mensajes = new Mensajes(datos[2]?.mensajes || []);
  const colorDeLugar = new Map(categorias.flatMap((c) => c.ids.map((i) => [i, c.color])));
  ficha = new Ficha($("ficha"), {
    prefijo: "ficha", textoCategoria, activa: () => vista === "general",
    colorNumero: (l) => colorDeLugar.get(l.id) || COLOR_OTROS,   // mismo color que su marcador en «Todos»
  });
  lista = new ListaLugares($("lista"));
  barra = new BarraChips($("categorias"), categorias.map((c) => ({
    id: c.id, nombre: c.nombre, color: c.color, icono: c.icono.split("#").pop(), imagen: c.icono_3d || null,
  })));
  // Prompt 07E: botón «Programación» al final de la barra. No es un filtro: no está en barra.botones,
  // así que no cambia la categoría activa ni los marcadores.
  contenido07e = datos[5];
  const botonProgramacion = document.createElement("button");
  botonProgramacion.type = "button";
  botonProgramacion.className = "chip chip-programacion";
  botonProgramacion.id = "btn-programacion";
  botonProgramacion.style.setProperty("--color-cat", "#1E5631");
  botonProgramacion.setAttribute("aria-haspopup", "dialog");
  botonProgramacion.setAttribute("aria-expanded", "false");
  botonProgramacion.setAttribute("aria-controls", "programacion");
  botonProgramacion.innerHTML = `${ICONO_PROGRAMACION}<span>Programación</span>`;
  $("categorias").appendChild(botonProgramacion);
  visor = new VisorCartel($("visor-cartel"));
  programacion = new Programacion($("programacion"), contenido07e, visor, botonProgramacion);
  botonProgramacion.addEventListener("click", () => abrirProgramacion());
  programacion.addEventListener("cerrada", alCerrarProgramacion);
  programacion.addEventListener("ver-lugar", (e) => verLugarDesdeProgramacion(e.detail.id));
  granja = new VistaGranja($("vista-granja"));
  crearLeyenda($("leyenda"), $("btn-ayuda"), categorias, datos[2]?.informacion_general || [], lugares.length);
  ruta = new Ruta({
    mapa,
    capaLinea: $("capa-ruta"),
    capaEtiquetas: $("capa-ruta-etiquetas"),
    panel: $("panel-ruta"),
    rutas: datos[3].rutas,
  });
  ruta.addEventListener("abierta", (e) => {
    const r = e.detail.ruta;
    if (r.tipo === "granja") ultimaRutaGranja = r.id;
    marcarLugaresDeRuta(r);
    // Un mensaje que ya estaba sobre el mapa pasa al panel, para no tapar la ruta.
    if (mensajes.tarjeta && !mensajes.tarjeta.closest("#panel-ruta")) {
      ruta.ranuraMensaje.appendChild(mensajes.tarjeta);
      mapa.establecerInsetSuperior(0);
    }
    // Mensaje de energía al salir de un alojamiento (si no está ya a la vista); va antes del encuadre.
    if (!ruta.silencioso) mensajes.alAbrirLugar(r.origen, ruta.ranuraMensaje);
    actualizarInset();
    ruta.encuadrar(arrancado);
    guardarEstado();
  });
  ruta.addEventListener("recorrida", (e) => {
    // Mensaje de cuidado del entorno al llegar a la Granja.
    // Solo si no hay otro mensaje a la vista (no se reemplaza uno que la persona aún está leyendo).
    if (!ruta.silencioso && e.detail.ruta.tipo === "granja" && !mensajes.tarjeta?.isConnected) {
      mensajes.alEntrarCategoria("granja", ruta.ranuraMensaje);
    }
  });
  ruta.addEventListener("redimension", () => { actualizarInset(); ruta.encuadrar(); });
  ruta.addEventListener("cerrada", () => {
    if (mensajes.tarjeta && !mensajes.tarjeta.isConnected) mensajes.cerrar(false);
    marcarLugaresDeRuta(null);
    actualizarInset();
    guardarEstado();
    const f = focoAntesDeRuta;
    focoAntesDeRuta = null;
    if (f && f.isConnected && f.getClientRects().length) f.focus({ preventScroll: true });
    else barra.botones[0].focus({ preventScroll: true });
  });

  mapa.dibujarMarcadores(lugares);
  // Color base de cada marcador: el de su categoría; «otros», gris neutro.
  mapa.colorBase((l) => colorDeLugar.get(l.id) || COLOR_OTROS);
  estado.definirCategorias(categorias);
  estado.addEventListener("categoria", (e) => aplicarCategoria(e.detail));

  mapa.addEventListener("seleccion", (e) => abrirLugar(e.detail.id, e.detail.instancia));
  mapa.addEventListener("vista", guardarEstado);
  barra.addEventListener("cambio", (e) => elegirCategoria(e.detail.id));
  lista.addEventListener("elegir", (e) => abrirLugar(e.detail.id, e.detail.instancia));
  lista.addEventListener("cerrar", () => elegirCategoria(null, { encuadrar: false }));
  ficha.addEventListener("cerrada", (e) => {
    lugarAbierto = null;
    mapa.marcarActivo(null);
    actualizarInset();
    if (!cerrandoPorCodigo && vista === "general") {
      // Devuelve el foco al elemento desde el que se abrió (marcador o fila de la lista).
      const fila = lista.visible && $("lista").querySelector(`.item-lugar[data-id="${e.detail.lugar.id}"]`);
      if (fila) fila.focus({ preventScroll: true });
      else mapa.enfocarMarcador(e.detail.lugar.id, e.detail.lugar.instancia);
    }
    guardarEstado();
  });
  // La tarjeta del mensaje tapa la parte superior del mapa: los encuadres la evitan.
  mensajes.addEventListener("mostrado", () => {
    const t = mensajes.tarjeta;
    if (t?.closest("#panel-ruta")) {   // dentro del panel de ruta: se ve y se reencuadra la ruta
      t.scrollIntoView({ block: "nearest" });
      actualizarInset();
      ruta.encuadrar();
      return;
    }
    const m = vista === "granja" ? granja.mapa : mapa;
    if (t && m) m.establecerInsetSuperior(t.offsetTop + t.offsetHeight + 8);
  });
  mensajes.addEventListener("cerrado", () => {
    mapa.establecerInsetSuperior(0);
    granja.mapa?.establecerInsetSuperior(0);
    if (ruta?.abierta) { actualizarInset(); ruta.encuadrar(); }
  });
  granja.addEventListener("volver", volverAGeneral);
  granja.addEventListener("estado", (e) => guardarEstadoGranja(e.detail));
  window.addEventListener("popstate", () => {
    // Prompt 07E: #programacion abre el panel; al salir de esa entrada (atrás), se cierra.
    const conProgramacion = parametros().has("programacion");
    if (conProgramacion && !programacion.abierta && vista === "general") {
      programacion.abrir();
      return;
    }
    if (!conProgramacion && programacion.abierta) {
      cerrandoPorHistorial = true;
      programacion.cerrar();
      cerrandoPorHistorial = false;
    }
    mostrarVista(rutaActual());
    if (!conProgramacion) guardarEstado();
  });
  window.addEventListener("resize", () => { if (vista === "general") actualizarInset(); });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !e.defaultPrevented && vista === "general" && ruta.abierta && !$("leyenda").open) {
      e.preventDefault();
      ruta.cerrar();
      return;
    }
    // Escape: primero cierra la ficha (lo hace ficha.js); si no hay ficha, cierra la lista.
    if (e.key === "Escape" && !e.defaultPrevented && vista === "general" && lista.visible && !$("leyenda").open) {
      e.preventDefault();
      elegirCategoria(null, { encuadrar: false });
      barra.botones[0].focus();
    }
  });

  if (!mapa.listo) await new Promise((r) => mapa.addEventListener("listo", r, { once: true }));

  // Restaurar el estado del mapa general (dirección o almacenamiento).
  const conProgramacion = parametros().has("programacion");
  const guardado = leerEstadoGeneral();
  if (guardado) {
    if (guardado.cat && categorias.some((c) => c.id === guardado.cat)) {
      elegirCategoria(guardado.cat, { usuario: false, encuadrar: false });
    }
    mapa.aplicarVista(guardado, false);
    if (guardado.ruta && ruta.buscar(guardado.ruta)) {
      abrirRuta(guardado.ruta, { animar: false, restaurando: true });
    } else if (guardado.lugar != null && buscarLugar(guardado.lugar)) {
      abrirLugar(guardado.lugar, guardado.inst || 1, { enfocar: false, animar: false, usuario: false });
    }
  }
  aviso.hidden = true;
  arrancado = true;

  if (rutaActual() === "granja") {
    vista = "general";
    await mostrarVista("granja");
  } else if (conProgramacion) {
    abrirProgramacion({ historial: false });   // #programacion: abre el panel y deja esa dirección
  } else {
    guardarEstado();
  }
  document.documentElement.dataset.mapaListo = "true";
}

window.addEventListener("unhandledrejection", (e) => {
  console.warn("[mapa] Error inesperado:", e.reason);
});

iniciar();

// Acceso para pruebas automáticas (no se usa en la interfaz).
window.__mapaConsota = {
  get mapa() { return mapa; },
  get lugares() { return lugares; },
  get categorias() { return categorias; },
  get ficha() { return ficha; },
  get granja() { return granja; },
  get mensajes() { return mensajes; },
  get vista() { return vista; },
  get ruta() { return ruta; },
  get estado() { return estado; },
  get programacion() { return programacion; },
  get visor() { return visor; },
};
