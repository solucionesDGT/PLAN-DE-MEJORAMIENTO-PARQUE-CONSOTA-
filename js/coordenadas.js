/* coordenadas.js — Conversión única entre el mapa 2D y la maqueta 3D (Prompt 07C, etapa B.2).

   El mapa 2D guarda cada lugar como x, y en % de la página 1 del PDF (origen arriba a la
   izquierda). La maqueta 3D pone esa misma imagen como un plano de 100 unidades de ancho y
   alto proporcional a la imagen (2400 × 2487 px → 103,625 unidades), centrado en el origen.

   Ejes de la escena web (Three.js y glTF): Y hacia arriba.
     X = x − 50                     (izquierda → derecha)
     Z = y·ALTO/100 − ALTO/2        (arriba del dibujo → fondo; abajo del dibujo → frente)
     Y = altura (estética: la maqueta NO está a escala)
   Textura: u = x/100, v = 1 − y/100 (la v se invierte porque la imagen tiene el origen arriba).

   Blender usa Z hacia arriba; su versión de esta conversión está en
   blender/scripts/coordenadas.py y el exportador glTF pasa (X, Yb, Zb) → (X, Zb, −Yb),
   así que un punto colocado en Blender cae en el mismo X, Z de esta función.

   OJO: son unidades de dibujo, no metros. No hay escala, norte ni alturas reales.
*/

export const IMAGEN_PX = { ancho: 2400, alto: 2487 };   // mapa-general-2400.webp (y su copia limpia)
export const ANCHO = 100;
export const ALTO = (ANCHO * IMAGEN_PX.alto) / IMAGEN_PX.ancho;   // 103,625

/** x, y en % del dibujo → posición en la escena web (Y arriba). */
export function aEscena(x, y, altura = 0) {
  return { x: x - ANCHO / 2, y: altura, z: (y * ALTO) / 100 - ALTO / 2 };
}

/** Posición de la escena (X, Z) → x, y en % del dibujo. */
export function desdeEscena(X, Z) {
  return { x: X + ANCHO / 2, y: ((Z + ALTO / 2) * 100) / ALTO };
}

/** x, y en % → coordenadas de textura (u, v) del plano del terreno. */
export function aUV(x, y) {
  return { u: x / 100, v: 1 - y / 100 };
}

/** Lista de puntos [[x, y], …] (por ejemplo una ruta de rutas.json) → posiciones de la escena. */
export function rutaAEscena(puntos, altura = 0) {
  return puntos.map(([x, y]) => aEscena(x, y, altura));
}
