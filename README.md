# Mapa interactivo — Alojamiento Consotá y Caracolillo (Parque Consotá, Pereira)

Prototipo académico. Sitio web estático 2D: imagen del mapa + capa SVG + JavaScript sin librerías externas, datos en JSON.

**Estado:** Prompt 05 terminado: mapa general, categorías, Granja de Noé, mensajes ambientales y **rutas** (3 a la Granja con selector «Salgo de:» y 3 de llegada desde las taquillas). Las 6 rutas tienen trazado propuesto pendiente de validación y la distancia y el tiempo **por confirmar** hasta que el estudiante entregue las mediciones (ver `auditoria/procedencia_rutas.md`).

**Prompt 07B (contenido aportado):** fotos de 7, 45, 4, 44 y 49; textos aportados de 4, 7, 44, 45, 49 y 53; horarios del 49; aviso «Fuera de servicio – en mantenimiento» del 57; mensaje de la Granja; ruta Hotel Chapola → Restaurante Cacique (650 m · 9 min) y 4 → 53 (750 m · 10 min), medidas en Google Maps. Detalle en `auditoria/cambios_07B.md`. Pruebas: 56/56.

**Prompt 07E (ajustes del profesor, `auditoria/aportes/ajustes_profesor.docx`):**
- Fotos nuevas en las fichas de 26, 33, 37, 38, 51, 53 y 57 (`web/img/lugares/`, con miniatura de 480 px y crédito «Foto: documento de ajustes del profesor»).
- Textos nuevos de 37 (con «Recorrido incluido en la tarifa de ingreso»), 38 y 51; menú del Restaurante El Montañerito (4 platos con precio y código).
- «Actividades para huéspedes» (sábados y domingos y festivos, 7 actividades cada uno) desplegable en las fichas de 4, 7 y 45.
- Recorridos medidos en Google Maps: Hotel Chapola → Réplica de Pereira antigua (850 m · 12 min) y Cabañas Caracolillo → Piscina de olas (950 m · 13 min), con «Cómo llegar» en las fichas de 49 y 55.
- Tira de fotos deslizable arriba del panel de Alojamiento, Gastronomía y Piscinas (en Piscinas, primero el cartel «Siempre vigilantes»); Sendero y Granja abren directo su ficha, con la foto arriba.
- Botón «Programación» al final de la barra (no es un filtro): 3 carteles que se amplían a pantalla completa con zoom de dos dedos; la dirección `#programacion` abre el panel.
- Contenido en `auditoria/aportes/ajustes_profesor.json` y `web/datos/programacion.json`; imágenes con `python herramientas/convertir_fotos_07e.py <word/media>`; rutas con `python herramientas/trazar_rutas.py 7-49 4-55` (traza solo esas) y `python herramientas/construir_rutas.py`. Pruebas: `pruebas/ajustes-07e.spec.js`.

**Prompt 07F (pedido del estudiante):** la ficha de la Granja de Noé (53) muestra la descripción completada por el estudiante (la foto del 53 es ahora la del documento del profesor, Prompt 07E): «Un espacio mágico donde aprender se convierte en una aventura llena de experiencias, juegos y conexión con la naturaleza. Disfruta de una estancia cómoda, rodeada de naturaleza. Ideal para parejas, viajeros y grupos de trabajo.»

**Prompt 07 (pruebas):** 42 pruebas de extremo a extremo (`pruebas/e2e.spec.js`, Playwright) pasan en Android 360×800 y iPhone 390×844 emulados en Chrome. El reporte con la matriz de trazabilidad está en `pruebas/reporte_e2e.md` y la lista de prueba manual en `pruebas/prueba_manual.md`.

**Prompt 06 (opcional, Blender):** 5 iconos 3D originales de estilo low-poly, uno por categoría, hechos por código en Blender 5.2.1 (`blender/scripts/iconos.py`) y usados en la barra de categorías, la lista y la leyenda. La portada de 1200 × 630 está renderizada en `blender/salidas/`, pero **no** está integrada al sitio hasta que se apruebe.

## Abrirlo en local

El mapa carga sus datos con `fetch`, así que **no funciona con doble clic** sobre `index.html` (el navegador bloquea los archivos locales). Hay que servir la carpeta `web/`:

```bash
cd mapa-consota
python3 -m http.server 8000 --directory web
```

Luego abre <http://localhost:8000> en el navegador. Para verlo en vista móvil en el PC: herramientas de desarrollador (F12) → modo dispositivo → 360 × 800.

**En el celular** (misma red Wi-Fi que el PC): arranca el servidor con `--bind 0.0.0.0`, busca la IP del PC (`ipconfig` en Windows, `ip addr` en Linux, Ajustes de red en macOS) y abre `http://IP-DEL-PC:8000` en el celular. Si no carga, permite Python en el firewall.

Sin Python: cualquier servidor estático sirve (por ejemplo, la extensión «Live Server» de VS Code abriendo `web/index.html`).

La dirección guarda el estado:
- `#lugar=7&z=2.5&c=23.96,46.58` abre la ficha del Hotel Chapola con ese zoom.
- `#cat=alojamiento` abre el mapa con la categoría Alojamiento activa.
- `#ruta=7-53` abre la ruta del Hotel Chapola a la Granja (también `4-53`, `45-53`, `2-3`, `2-4`, `2-43`).
- `#granja` abre la vista de la Granja; `#granja&estacion=12` abre además la estación 12 (útil para un QR).

Los mensajes ambientales se muestran **en cada clic** de su botón del menú superior, aunque ya se hayan visto (Prompt 07D): Alojamiento → energía, Gastronomía → residuos, Piscinas y toboganes → agua, Sendero de la Memoria Indígena → entorno, Granja de Noé → granja. Al pulsar otra categoría, el mensaje anterior se cierra y aparece el nuevo; «Todos» lo cierra (también tocar otra vez la categoría activa, que vuelve a «Todos»). Al abrir la ficha de un lugar aparece el mensaje de su categoría si no está ya a la vista. Nunca hay dos tarjetas a la vez. El mensaje no se cierra solo: se cierra con su X. La maqueta 3D (etapa C) debe usar este mismo comportamiento (`web/js/mensajes.js`).

### Prueba automática en navegador

```bash
python3 -m http.server 8123 --directory web &
python3 herramientas/probar_web.py          # requiere el paquete playwright y Chrome
python3 herramientas/probar_fase4.py
python3 herramientas/probar_rutas.py
```

### Pruebas de extremo a extremo (Playwright)

```bash
npx playwright test --config pruebas/playwright.config.js   # levanta el sitio solo y corre las 84 pruebas
python3 herramientas/reporte_e2e.py                         # genera pruebas/reporte_e2e.md
```

Necesita Node.js con `playwright` (o `@playwright/test`), Python 3 y Chrome (`CHROME_PATH` si no está en `/usr/bin/google-chrome`). Las capturas de evidencia quedan en `pruebas/evidencias/`.

Los dos teléfonos (360×800 y 390×844) corren todas las pruebas. `pruebas/filtro-07c.spec.js` (filtro exclusivo, Prompt 07C) corre además en escritorio 1366×768 y tableta 768×1024; sus capturas quedan en `pruebas/etapa-A/capturas/<tamaño>/`.

### Filtro exclusivo y fondos limpios (Prompt 07C, etapa A)

- `web/js/estado.js` guarda la categoría activa (estado único). El mapa 2D y la lista del panel se dibujan desde ese estado; la maqueta 3D (etapa C) lo leerá también.
- Al elegir una categoría solo se dibujan sus marcadores. Los demás quedan con `display:none`, `aria-hidden="true"` y `tabindex="-1"`, y no responden a toques. «Todos» vuelve a mostrar los 61.
- Cada marcador lleva el color de su categoría (Piscinas en azul). Los lugares «otros» usan gris azulado `#546E7A`, distinto del rojo del PDF.
- El sitio usa `img/*-limpio-*.webp`: copias del dibujo **sin las placas numeradas impresas** (relleno por inpainting con OpenCV). Así todos los números que se ven salen de la capa interactiva. Los WebP originales se conservan para las imágenes de control y el trazado de rutas.

```bash
python3 herramientas/limpiar_fondo.py   # regenera los 4 fondos limpios, las máscaras y auditoria/fondo_limpio.json
```

Necesita OpenCV con `xphoto` (`opencv-contrib-python`) y `pdftoppm`. Diagnóstico, antes/después y lista de cambios: `pruebas/etapa-A/README.md`.

### Maqueta 3D — etapa B (propuesta, Prompt 07C)

**La maqueta 3D es ILUSTRATIVA y NO ESTÁ A ESCALA**: el dibujo no tiene escala, norte ni alturas; las posiciones salen medidas del dibujo y las alturas son estéticas. La página todavía no usa el 3D; el mapa 2D sigue igual.

- Coordenadas 2D → 3D: `web/js/coordenadas.js` y `blender/scripts/coordenadas.py`. Prueba: `python3 herramientas/probar_coordenadas.py`.
- Sector de prueba: `python3 herramientas/extraer_sector.py` y luego `blender/scripts/maqueta_sector.py` en Blender, con `OPCION` = 1 o 2, en una sesión limpia y con render y exportación por separado.
- Informe, comparaciones y pesos de los GLB: `pruebas/etapa-B/README.md`.

### Rehacer los iconos 3D (opcional)

Con Blender 5.2 instalado, desde `mapa-consota/`:

```bash
blender --background --factory-startup --python blender/scripts/iconos.py -- \
        --salida blender/salidas --guardar blender/iconos.blend --portada
```

Después, convierte los PNG a WebP en `web/img/iconos/` (calidad 90, cada uno ≤ 50 KB). Blender solo produce **imágenes**: no define posiciones, distancias ni topografía del mapa.

### Cargar las mediciones de las rutas

Completa `auditoria/mediciones_rutas.csv` (distancia en metros, tiempo en minutos, `medido`, método y fecha) y ejecuta:

```bash
python3 herramientas/construir_rutas.py
python3 herramientas/validar_datos.py
```

Escriben `pruebas/prueba_web.txt`, `pruebas/prueba_fase4.txt` y las capturas en `pruebas/capturas/`.

## Estructura

```
mapa-consota/
├── README.md
├── fuentes/            Copias de trabajo de los originales (no se editan)
│   ├── Mapa_interactiva.docx
│   └── mapa-parque-consota.pdf
├── auditoria/
│   ├── huellas.txt                    SHA-256 de originales, copias e inventarios
│   ├── inventario_mapa_general.csv    Prompt 01 (59 puntos, 61 marcadores)
│   ├── inventario_granja_noe.csv      Prompt 01 (40 estaciones)
│   ├── descripciones_borrador.csv     Textos borrador: el estudiante los corrige aquí
│   ├── imagenes.json                  Calidad y peso de cada WebP generado
│   └── prompt_02_preparacion_datos.md Instrucciones de esta fase
├── herramientas/
│   ├── rasterizar.py       PDF -> WebP 1200 y 2400 px
│   ├── leyenda_pdf.py      Lee la leyenda numerada del PDF
│   ├── construir_datos.py  CSV + leyenda -> lugares.json, granja.json, categorias.json
│   ├── validar_datos.py    Validación (escribe pruebas/validacion.txt)
│   ├── imagen_control.py   Dibuja los marcadores sobre el mapa
│   ├── probar_web.py       Prueba del mapa base en Chrome (360×800, 390×844, escritorio)
│   ├── probar_fase4.py     Prueba de categorías, Granja y mensajes (360×800)
│   ├── trazar_rutas.py     Traza las rutas por los caminos del dibujo + imágenes de control
│   ├── construir_rutas.py  Une trazado, indicaciones y mediciones en web/datos/rutas.json
│   ├── probar_rutas.py     Prueba de las rutas (360×800)
│   ├── probar_iconos.py    Prueba de los iconos 3D en la barra (360×800 y 390×844)
│   ├── recibir_de_blender.py  Trae a la carpeta los archivos que Blender envía por MCP (con SHA-256)
│   ├── reporte_e2e.py      Genera el reporte y la matriz de trazabilidad desde el resultado de Playwright
│   └── limpiar_fondo.py    Fondos sin placas impresas (inpainting OpenCV) + máscaras y auditoría (07C)
├── web/
│   ├── index.html
│   ├── css/    estilos.css
│   ├── js/     app.js (arranque, datos, vistas) · estado.js (categoría activa: estado único, 07C)
│   │           mapa.js (zoom, arrastre, marcadores, filtro exclusivo)
│   │           ficha.js · categorias.js (barra y lista) · mensajes.js · granja.js (vista de la Granja)
│   │           leyenda.js (diálogo «?») · ruta.js (línea animada y panel de ruta)
│   ├── datos/  lugares.json · granja.json · categorias.json · mensajes.json · rutas.json · programacion.json
│   └── img/    mapa-general-limpio-{1200,2400}.webp · granja-limpio-{1200,2400}.webp (en uso, 07C)
│               mapa-general-{1200,2400}.webp · granja-{1200,2400}.webp (originales, para control)
│               iconos/ (5 WebP 3D, 5–9 kB) · iconos.svg
├── blender/
│   ├── scripts/iconos.py   Construye los 5 iconos desde un archivo vacío y los renderiza
│   ├── iconos.blend        Solo la escena «Iconos Consota» (74 objetos, cámara ortográfica)
│   └── salidas/            5 PNG de 256 × 256, portada (PNG, WebP, JPG) y captura del visor
├── pruebas/   e2e.spec.js · filtro-07c.spec.js · mensajes-07d.spec.js · ajustes-07e.spec.js · playwright.config.js · reporte_e2e.md · prueba_manual.md
│              evidencias/ · etapa-A/ (diagnóstico, máscaras, antes/después y capturas del filtro, 07C)
│              validacion.txt · control-*.png · prueba_*.txt · capturas/ · rutas/ (control de cada ruta)
└── qr/        Vacía (fase de publicación)
```

## Cómo regenerar y comprobar

Requisitos: Python 3, Pillow con soporte WebP y poppler-utils (`pdftoppm`, `pdftotext`, `pdfinfo`). Desde `mapa-consota/`:

```bash
python3 herramientas/rasterizar.py       # solo si cambia el PDF
python3 herramientas/construir_datos.py  # después de corregir descripciones_borrador.csv
python3 herramientas/validar_datos.py    # debe terminar con 0 errores
python3 herramientas/imagen_control.py
```

## Convenciones de datos

- **Identificador:** la numeración original del PDF. Los puntos 1 (Parqueadero) y 22 (Canchas sintéticas) tienen 2 marcadores cada uno (`instancia` 1 y 2).
- **Nombre:** texto literal de la leyenda del PDF (se quita solo el punto final de algunas entradas).
- **Posición (`x`, `y`):** % del ancho y alto de la página del PDF, origen arriba a la izquierda. **No son GPS ni metros.** Las imágenes no se recortaron (la ilustración llega hasta el borde), así que los % se aplican directo sobre cualquiera de las dos resoluciones.
- **Categoría:** según D-02 (`alojamiento`, `gastronomia`, `piscinas`, `sendero`, `granja`); el resto es `otros` y conserva `categoria_propuesta` de la auditoría. En `granja.json` todas las estaciones son `granja` y `categoria_propuesta` es el grupo propuesto (Animales, Cultivos…).
- **Foto (D-04):** `null` con estado `pendiente`; la interfaz mostrará «Foto pendiente».
- **Estado por campo:** `verificado` (comprobado contra el PDF o una decisión aprobada), `estimado` (propuesta o borrador) o `pendiente` (sin dato).
- **Origen de ruta (D-01):** 7 Hotel Chapola (`meta.origen_ruta`).

## Lo que no contiene

Ningún horario, tarifa, distancia, tiempo de recorrido ni coordenada GPS. Colores e iconos de categoría son propuesta de diseño, no material oficial del parque.

## Créditos de fotos

Las fotos de 7, 45, 4, 44 y 49 fueron aportadas en `imagenesmapa.docx` por una colaboradora del proyecto. Se publican como WebP en `web/img/lugares/`, y cada ficha lleva el crédito «Foto: imagenesmapa.docx – aportado por colaboradora».

Las fotos de 26, 33, 37, 38, 51, 53 y 57 y los carteles de «Programación» vienen del documento de ajustes del profesor (Prompt 07E); su crédito es «Foto: documento de ajustes del profesor». Las capturas de Google Maps (distancias) solo están en `auditoria/evidencias/` y no se publican.

| Lugar | Archivo | Imagen original del .docx |
|---|---|---|
| 7 Hotel Chapola | `07-hotel-chapola.webp` (+ `-480`) | image1.jpeg |
| 45 Cabañas Consotá | `45-cabanas-consota.webp` (+ `-480`) | image2.png (416 × 234 px, sin ampliar) |
| 4 Cabañas Caracolillo | `04-cabanas-caracolillo.webp` (+ `-480`) | image4.jpeg |
| 44 Restaurante Cacique Consotá | `44-restaurante-cacique-consota.webp` (+ `-480`) | image6.png |
| 49 Réplica de Pereira antigua | `49-replica-pereira-antigua.webp` (+ `-480`) | image8.jpeg |

El documento no indica quién tomó cada foto ni con qué permiso de uso. Antes de publicar el sitio, conviene confirmar ambos datos con la colaboradora o con el parque.

Las capturas de Google Maps (image3, image5, image7) son evidencia de medición interna (`auditoria/evidencias/`) y no se publican.

