# OpenGains: sistema de diseño

> Fuente de verdad visual. Todas las pantallas se construyen con estos tokens y reglas.

## 1. Dirección: «tinta y rojo»

**Fondo claro y cálido, tarjetas blancas, mucho aire, títulos grandes en mayúsculas y el negro como color de acción**. Una idea por bloque y el detalle al tocar.

- **Tinta.** El negro es el color de acción: botón principal, chip activo, el «+», la pestaña activa y la serie hecha. En el tema oscuro se invierte: tinta clara sobre negro.
- **Rojo espartano.** El segundo color, con pocos usos y siempre los mismos: récord, actividad en curso, anillo del temporizador, ruta del mapa, logo y calorías que quedan. También peligro, siempre con icono y texto.
- **Aire.** Bloques separados por espacio, no por líneas. Un divisor solo cuando separa información dentro de un bloque.
- **Imagen protagonista.** Las imágenes de ejercicio y los mapas ocupan sitio, sobre una banda beis.

**El momento memorable** sigue siendo marcar una serie: el disco se rellena de tinta con un golpe corto, y si la serie bate un récord, pasa a rojo con un sello. Cuando esa serie cambia de liga, la pantalla entera es para la forja (§6).

### Qué evitamos a propósito
- Más colores con significado propio. Lo que antes era azul (fuerza), amarillo (tiempo) y verde (movilidad) pasa a tinta, rojo y grises.
- Cifras amontonadas: en las listas, la cifra principal; el desglose, en el detalle.
- Decoración: degradados, cristal, patrones animados, emojis. **Única excepción:** los cascos de las ligas y la forja, que son la recompensa. Ni los materiales, ni los degradados, ni las chispas salen de ahí.

## 2. Color

Tokens en `apps/web/src/estilos/tokens.css`. El claro es el diseño principal y la app sigue al sistema (`lib/tema.ts`; Perfil permite fijar claro u oscuro). El tema resuelto queda siempre en `data-theme`.

| Token | Claro | Oscuro | Uso |
|---|---|---|---|
| `--fondo` | `#F7F6F2` | `#0A0A0A` | Fondo de la app |
| `--tarjeta` | `#FFFFFF` | `#171717` | Tarjetas, hojas, barra de pestañas |
| `--relleno` | `#EFEDE7` | `#222120` | Celdas editables, campos, segmentado, botón secundario |
| `--banda` | `#EAE5D9` | `#24211C` | Fondo de imágenes (ejercicios, alimentos) |
| `--crema` | `#F1EEDF` | `#2A2721` | Cuadrado de los iconos, opción elegida, avisos informativos |
| `--tinta` | `#0A0A0A` | `#F7F6F2` | Texto principal y acción principal |
| `--sobre-tinta` | `#F7F6F2` | `#0A0A0A` | Texto sobre un relleno de tinta |
| `--tinta-2` | `#5F5D58` | `#A3A09A` | Texto secundario |
| `--tinta-3` | `#8C887F` | `#6E6B65` | Solo no textual: iconos inactivos, valores de fondo |
| `--linea` | `#E6E2D8` | `#2A2A2A` | Divisores dentro de un bloque y borde de chips |
| `--rojo` | `#D7261E` | `#D7261E` | Relleno rojo, con `--sobre-rojo` (blanco) encima |
| `--rojo-texto` | `#C21F18` | `#FF6A5F` | Texto rojo |

**Macros** (apagados para no competir con el rojo): proteína `#765D86` / `#AA8EBC`, carbohidratos `#506F77` / `#81A6AE`, grasa `#8C5975` / `#BB8AA7` (claro / oscuro). Sirven para texto y barras.

**Presas del rocódromo**: `--presa-blanco`, `-verde`, `-amarillo`, `-azul`, `-morado`, `-rojo` y `-negro`, iguales en los dos temas. Son datos (el color del bloque), no decoración: solo en la muestra redonda con borde (`.presa-muestra`) junto al nombre del color, nunca como fondo ni texto.

**Rampas** (5 pasos; la luminosidad codifica la intensidad para que se lea sin color):
- Fuerza (mapa muscular) y ritmo de carrera: `--rampa-1…5`, de rosa pálido a rojo muy oscuro en claro y al revés en oscuro.
- Neutra: `--gris-1…5`.

**Carrera en vivo:** negro puro en los dos temas (`--negro-oled` y los tokens `-oled`).

### 2.1 Contraste (WCAG 2.2)

Texto ≥ 4,5:1, elementos no textuales ≥ 3:1. Tinta sobre fondo o tarjeta: más de 16:1. Tinta-2: 6,1 o más. Rojo-texto sobre tarjeta: 6,0 / 6,4. Blanco sobre `--rojo`: 5,0. Macros sobre tarjeta: 5,4 o más.

Regla: el color nunca es la única señal. Un récord lleva icono y texto; una serie de calentamiento, la letra «C»; el mapa muscular, leyenda y lista.

## 3. Tipografía

- **League Spartan** (600/700/800): títulos de pantalla, de bloque y de ficha, y cifras grandes **fijas** (kcal que quedan, km de la semana, totales del resumen). Geométrica, de la familia de Futura.
- **Hanken Grotesk** (400/500/600/700): todo el texto de lectura, botones, etiquetas y **las cifras que cambian** (temporizador, cronómetros, kg y reps, contadores), porque tiene cifras tabulares y League Spartan no.
- Autoalojadas (`@fontsource`) y precargadas por el service worker.
- Variables: `--titulo`, `--texto` y `--cifras`. La clase `.num` aplica `--cifras` con `tabular-nums`.
- **Mayúsculas**: títulos de pantalla y de bloque, en mayúsculas y con punto final («COMIDA.»), etiquetas cortas como «TOTAL» y nombres en fichas. Siempre por CSS (`text-transform`); el texto fuente va en frase normal. El punto final de `Cabecera` va en un `span` con `aria-hidden`, para que no forme parte del nombre accesible. Texto de lectura, botones y avisos, en frase normal.

| Rol | Familia | Tamaño / interlineado | Peso |
|---|---|---|---|
| Saludo de Inicio | League Spartan | 56 / 52 | 800 |
| Título de pantalla | League Spartan | 36 / 38, espaciado −0,02 em | 800 |
| Título de bloque | League Spartan | 22 / 26 | 800 |
| Cifra héroe fija | League Spartan | 44 / 44 | 800 |
| Cifra que cambia (temporizador) | Hanken Grotesk tnum | 44 / 44 | 700 |
| Valor de celda (kg, reps) | Hanken Grotesk tnum | 22 / 24 | 600 |
| Texto | Hanken Grotesk | 17 / 24 | 400 |
| Botón | Hanken Grotesk | 17 / 20 | 600 |
| Secundario | Hanken Grotesk | 15 / 20 | 500 |
| Mínimo | Hanken Grotesk | 13 / 16 | 500 |

## 4. Espacio, forma y profundidad

- **Rejilla de 4 px.** Margen lateral de 20 px (`--lateral`), 32–40 px entre bloques, 20 px de relleno en las tarjetas.
- **Objetivos táctiles:** 44×44 como mínimo; en el entreno, celdas y ✓ de **52 px**. Separación mínima de 8 px.
- **Radios:** 24 px en tarjetas (`--radio-tarjeta`), 28 px arriba en hojas, 14 px en cuadrados de icono y campos (`--radio-cuadro`) y píldora en botones, chips, segmentado y avisos (`--pildora`). El disco ✓ es un círculo.
- **Profundidad:** tarjeta blanca sobre fondo hueso con sombra apenas visible (`--sombra`). Lo que flota (botón principal, aviso, tarjeta sobre el mapa, hojas) lleva `--sombra-flotante` o `--sombra-hoja`.
- **Piezas base** (`app.css`): `.tarjeta` y `.tarjeta-tinta` (bloque negro), `.cuadro-icono`, `.accion-flotante` con `.accion-interior` (píldora interior con la flecha o la cifra), `.marca` (logo y «OpenGains», `ui/Logo.tsx`) y `.cifra-grande`.
- **Logo:** `docs/marca/logo.svg`, un casco corintio de perfil con la cimera roja. En `ui/Logo.tsx`, la cimera va en `--rojo` y el casco, del color del texto.

## 5. Estructura y navegación

```
┌──────────────────────────────┐  ← safe-area-inset-top
│ Fecha o título        Inicial │
│                              │
│  Contenido con scroll        │
│                              │
├──────────────────────────────┤
│ Inicio Gym (+) Comida Activid.│
└──────────────────────────────┘  ← safe-area-inset-bottom
```

- **Inicio** reúne el entreno del día o el siguiente, los anillos de comida, los kilómetros semanales y la tendencia de peso. La inicial de la cabecera abre el perfil.
- **Gym, Comida y Actividad** tienen su propia pestaña. La hoja del «+» abre con **Entrenar** en una fila grande. El grupo Comida reúne Buscar, Código y Reutilizar. El grupo Actividad ofrece Salir a correr, Deporte (fútbol, pádel, escalada… registrados a mano) e Importar.
- **Actividad en curso.** El botón central muestra el tiempo transcurrido del entreno o la distancia de la carrera. Al pulsarlo se vuelve a la sesión.
- **Carrera en vivo.** La superficie es negro puro (`#000`) en ambos temas para ahorrar batería en pantallas OLED durante la grabación con la pantalla encendida. El tiempo, la distancia y los ritmos usan cifras grandes. Los controles miden al menos 52 px. La pausa se identifica con icono y texto. El bloqueo táctil se levanta con una pulsación mantenida y un anillo de progreso.
- **Entreno en vivo** a pantalla completa: arriba lo que se lee (ejercicio, anterior, objetivo) y abajo lo que se toca (✓, teclado, temporizador, «Añadir ejercicio»). Nada escondido en menús durante el entreno: las acciones del ejercicio están en un botón visible «⋯» con hoja inferior, y las de la serie, en la propia fila.
- **Teclado numérico propio** en hoja inferior: ocupa el tercio inferior, con teclas de 64 px y una fila de ajuste rápido (−5, −2,5, −1,25, +1,25, +2,5, +5 kg o −1/+1 rep según la celda), además de «Siguiente», que salta de kg a reps y a la serie siguiente.
- **Safe areas:** `viewport-fit=cover`, con paddings `env(safe-area-inset-*)` en la cabecera, la barra inferior, el teclado y el temporizador.
- **Movimiento entre pantallas** (`ui/Pantallas.tsx`): las pantallas de detalle entran desde la derecha mientras la de debajo se aparta un 25 % y se oscurece; al volver, al revés, y la pantalla recupera su scroll. Entre pestañas, fundido corto. Entreno y resumen suben desde abajo, porque salen del «+». La barra de pestañas no se mueve. Volver con el gesto de borde de Safari no repite la animación, porque Safari ya anima ese gesto.

## 6. Componentes clave

**Registro en Modo Pareja**

Cada tarjeta de ejercicio tiene dos caras en Modo Pareja. Cada cara usa la tabla de series y el teclado actuales y muestra los valores de una persona. La cabecera indica el nombre activo. Deslizar horizontalmente sobre la cabecera o tocar el nombre del acompañante gira solo esa tarjeta. En las filas, deslizar hacia la izquierda sigue borrando la serie de la cara visible. Con movimiento reducido, el contenido cambia sin giro.

El riesgo principal es anotar en la cara equivocada, sobre todo si cada tarjeta gira por separado. Por eso cada participante lleva una inicial con color propio en el selector de la cabecera, y la cara visible tiene un borde izquierdo de ese color (neutro para quien lleva el móvil, azul para su pareja). Esa señal se mantiene aunque la interfaz evite el ruido, porque previene errores.

**Fila de serie** (tabla de Strong, valores anteriores en línea de Hevy):

```
Serie   Anterior        kg      Reps     ✓
  C     40 × 10       [ 40 ]   [ 10 ]   ( )   ← calentamiento: «C», no cuenta
  1     60 × 8        [ 62,5]  [  8 ]   (●)   ← hecha: fila con tinte, disco lleno
  2     60 × 8        [ 62,5]  [  8 ]   ( )   ← valores «fantasma» precargados
```
- Las celdas vienen ya rellenas con la recomendación (doble progresión) o, si no la hay, con lo de la última vez. Se ven con valor fantasma (`--tinta-2`) hasta que tocas ✓: **una serie normal se apunta con un toque**.
- A un paso del récord, en «Anterior» las repeticiones salen tachadas en rojo y, arriba a su derecha, las que hacen falta. La fila no crece y el lector de pantalla lo dice con palabras.
- Tocando el número de serie se elige el tipo: Calentamiento (C), Normal, Aproximación (A), Drop set (D), Al fallo (F), Rest-pause (R).
- Deslizar la fila a la izquierda la elimina, y se puede deshacer durante 5 s. RPE/RIR aparece como una columna extra solo si está activado en Ajustes.

**Temporizador de descanso:** píldora de tinta flotante encima de la barra de inicio, con anillo rojo de progreso, el tiempo restante en cifra grande (Hanken tnum), −15 s / +15 s y «Saltar». Arranca solo al marcar la serie.

En Modo Pareja esa misma barra inferior muestra los dos descansos a la vez. Cada tiempo lleva el nombre de su titular y mantiene su posición al girar una tarjeta. Muestra «Listo» junto al nombre de quien ya terminó mientras sigue la cuenta del acompañante. Con dos descansos, un pitido no indica a quién le toca, así que el aviso por voz dice el nombre («Luis, siguiente serie»).

**Chips de filtro:** píldoras con borde fino `--linea`; el activo, relleno de tinta con texto `--sobre-tinta`. Fila con scroll horizontal y el número de resultados siempre visible.

**Mapa corporal:** trazados de `body-muscles` (Apache-2.0) dibujados por nuestro componente con nuestras rampas. Vista delante y detrás lado a lado en el móvil; tocar una región abre su detalle. Siempre acompañado de una lista ordenada (accesible y legible sin color). Lo que trabaja un deporte registrado a mano (escalada, fútbol…) se **raya en tinta** encima del color del gym (denso lo principal, abierto lo secundario) y se nombra al lado con una muestra del rayado: así se ve que viene del deporte y no de las series. No suma series ni volumen.

**Imágenes de ejercicio:** siempre sobre la banda beis (`--banda`, radio 24).

**Ejercicio en 3D:** es lo primero de la ficha, debajo del título: el modelo sobre la banda (48 % de alto, 420 px como mucho) y una sola fila de mandos: pausa, «Lento» y, pegado a la derecha, un selector con ✓ (bien hecho) y los errores numerados. El error elegido se nombra en una píldora roja abajo a la derecha, dentro de la escena. Al pasar de un error a ✓ se sigue mirando la misma zona, para comparar; otro toque en ✓ vuelve al cuerpo entero. Los músculos van en `--rojo`, también al volver de un error a ✓. Solo el error marca su zona, en un rojo más vivo; la técnica correcta no lleva marca propia. Con movimiento reducido empieza parado. El cuerpo (hombre o mujer) no se elige ahí: está en Perfil › Apariencia.

**Ligas:** la insignia es un casco corintio con el material de su liga (hierro, bronce, plata, oro, platino, diamante y el de Espartano). La división se lee en la placa y en el casco: III gastado, II de diario, I de gala. Siempre va con el nombre al lado («Oro II»), nunca solo; en gris y al 35 %, está en pausa o no hay liga. En las pantallas de la app son imágenes (`/cascos/casco-N.webp`, de `scripts/cascos.py`); la luz de verdad es solo de la forja y del casco grande de la hoja de la liga. Los colores de cada liga (`gym/ligas/colores.ts`) se usan únicamente dentro de la forja, que es negra en los dos temas.

**Iconos:** Lucide (SVG, trazo 2 px, 24 px). Sin emojis.

## 7. Movimiento

```css
--ease-out: cubic-bezier(0.23, 1, 0.32, 1);      /* entradas y respuestas */
--ease-in-out: cubic-bezier(0.77, 0, 0.175, 1);  /* movimiento dentro de la pantalla */
--ease-drawer: cubic-bezier(0.32, 0.72, 0, 1);   /* hojas inferiores, estilo iOS */
```

| Interacción | Receta |
|---|---|
| Pulsar cualquier botón | `scale(0.97)` al tocar (pointer-down), 100 ms ease-out |
| Marcar serie ✓ | El disco pasa de `scale(0.9)` a 1 con muelle (`bounce 0.25`, 0,35 s); relleno de tinta 160 ms; tinte de la fila 200 ms; vibración de 10 ms |
| Récord batido | Tras el ✓, el disco cambia a rojo y aparece un sello «Récord» desde `scale(0.95)` + opacidad, 220 ms; vibración doble; sin confeti |
| Subir de división (`.sello-casco`) | El mismo sello del récord, con el casco: el de antes se enciende (460 ms) y sale el nuevo desde `scale(1.18)`. No corta el entreno. Con movimiento reducido, solo el nuevo |
| Subir de liga: la forja (`gym/ligas/Ascenso.tsx`) | A pantalla completa. El casco viejo se pone al rojo (900 ms), un golpe lo rompe con destello, sacudida, ondas en forma de lambda y chispas, y sale el nuevo, que se enfría girando; el nombre de la liga entra con el golpe y «Seguir», 0,8 s después. Tocar la adelanta hasta el golpe y Escape la cierra. Diamante se forja en frío (azul) y Espartano, con tres golpes. Con movimiento reducido, un fundido al estado final |
| Casco de la hoja de la liga (`gym/ligas/CascoVivo.tsx`) | Se balancea despacio, lo cruza un brillo cada 5 s y se inclina con el dedo. Solo se mueve a la vista. Con movimiento reducido o en pausa, la imagen quieta |
| Temporizador | La barra sube con `--ease-drawer` 300 ms y la cuenta corre sin animación de cifras; en los 3 últimos segundos, pulso de opacidad y al terminar, sonido y vibración |
| Hojas y teclado | Suben con `--ease-drawer` 300–400 ms, se arrastran con el dedo y se pueden interrumpir |
| Fondo de una hoja (`ui/fondo.ts`) | Con una hoja con fondo abierta, la app queda quieta y se encoge detrás (`scale(0.92)`, radio 24 px, 380 ms `--ease-drawer`) sobre negro, como la pila de hojas de iOS. El teclado no la encoge. Con movimiento reducido, solo el velo |
| Cabecera que se encoge (`ui/Cabecera.tsx`) | Cuando el título grande sale por arriba, aparece una barra compacta con el título y fondo difuminado (200 ms ease-out, `y: −8 px` y opacidad) |
| Avisos (`ui/Avisos.tsx`) | Píldora de tinta que cae desde arriba (`y: −16 px`, `scale(0.97)` y opacidad, 200 ms) y se va sola |
| Botón principal flotante (`ui/AccionFlotante.tsx`) | Sube desde abajo cuando hay algo que hacer y baja cuando no (300 ms `--ease-drawer`) |
| Cifras que cambian de valor (`ui/Cifra.tsx`) | Ruedan hasta el nuevo valor en 500 ms ease-out; la primera vez se muestran tal cual. Nunca en temporizadores ni cronómetros |
| Subpestañas (`ui/Subpestanas.tsx`) | El subrayado de tinta se desliza a la elegida con el muelle de las marcas |
| Detalle que entra / volver | La nueva entra desde la derecha (`x: 100 % → 0`) y la de debajo va a `x: −25 %` y opacidad 0,6, 360 ms `--ease-drawer`; al volver, al revés |
| Pantalla completa (entreno, resumen) | Sube desde abajo, 360 ms `--ease-drawer`, con la sombra de las hojas; al salir, baja |
| Cambio de pestaña | Fundido: la que sale en 120 ms; la que entra, de opacidad 0 y `y: 8 px` a su sitio, 220 ms ease-out |
| Selector segmentado y pestaña activa | La marca se desliza a la opción nueva con muelle (`bounce 0.12`, 0,32 s) |
| Contenido que se sustituye (pestañas de la ficha, mes del calendario, periodo de estadísticas, lista ↔ calendario) | El viejo sale 20 px hacia un lado en 120 ms y el nuevo entra desde el contrario en 220 ms ease-out, a la vez (`ui/Cambio.tsx`). Con las flechas, en su sentido; al cambiar de tipo de periodo, solo fundido |
| Desplegables (día del calendario) | Altura de 0 a la suya y opacidad, 200 ms ease-out |
| Contenido que cambia de alto (calendario general, `ui/AlturaSuave.tsx`) | La caja sigue el alto de lo de dentro con un muelle sin rebote (0,4 s, interrumpible); el resumen de un día se funde con el siguiente (sale en 120 ms, entra en 220 ms con 6 px de subida). El mes tiene siempre seis filas, así que cambiar de mes no cambia el alto |
| Listas que cambian (rutinas) | Lo que se añade o se borra entra o sale con opacidad y `scale(0.97)`; el resto se recoloca sin saltos |
| Entrada de una pestaña o pantalla (`ui/Entrada.tsx`) | Los bloques (`<Paso>` dentro de `<Escalonado>`) entran escalonados, 40 ms entre uno y otro, `y: 12 px` y opacidad, 320 ms ease-out. Cada vez que se llega a la pestaña; no al volver atrás (navegación POP) |
| Barras de progreso | Crecen desde cero la primera vez en la sesión (600 ms ease-out); después, solo si cambia el valor |
| Gráfica de línea | Se dibuja al aparecer (700 ms) y el punto final aparece al acabar; al cambiar de métrica o de fechas con el mismo número de puntos, la línea se transforma en la nueva; si no, se vuelve a dibujar |
| Mapa corporal | El color de cada región cambia con un fundido de 300 ms |
| Radar de grupos (`ui/GraficaRadar.tsx`) | La primera vez en la sesión el polígono crece desde el centro (600 ms ease-out); al cambiar de periodo, se transforma en el nuevo (350 ms) |

- Solo se animan `transform` y `opacity`, salvo la altura de los desplegables y el trazo de las gráficas. Nada de animaciones que no responden a una acción, salvo el temporizador y las entradas de la primera vez en la sesión.
- Nada que se desliza puede ensanchar la página: cada pantalla recorta lo que se sale por los lados (`overflow-x: clip`).
- Con `prefers-reduced-motion`: se quitan desplazamientos y escalas, se mantienen los fundidos y la vibración.
- Interfaz por debajo de 300 ms; las excepciones documentadas son las hojas, las transiciones entre pantallas lo que se ve una vez por sesión (barras que crecen, gráfica que se dibuja) y la forja, que sale muy de vez en cuando.
- Las curvas y duraciones viven en `ui/movimiento.ts`, no repetidas en cada componente. `<MotionConfig reducedMotion="user">` en la raíz quita los desplazamientos con movimiento reducido; las transiciones entre pantallas pasan a ser fundidos.

## 8. Texto y tono

- Español, frases normales, verbos directos. El botón dice lo que pasa: «Terminar entreno», «Guardar rutina», «Añadir serie».
- Los vacíos invitan a actuar: «Aún no has entrenado esta semana. Empieza un entreno vacío o desde una rutina».
- Los errores dicen qué ha pasado y cómo arreglarlo, sin disculpas: «No hay conexión con el servidor».
- Unidades: «62,5 kg», «8 reps», «1:30». Coma decimal y separador de miles con punto (`Intl.NumberFormat('es-ES')`).

## 9. Desviaciones de las apps de referencia (y por qué)

| Patrón de referencia | Cambio | Motivo |
|---|---|---|
| Strong: la columna «Anterior» y celdas vacías | Las celdas vienen **precargadas** (fantasma) con la recomendación o lo anterior | Pasa de 3 toques por serie a 1, igual que Hevy; «Anterior» se mantiene como referencia |
| Teclado del sistema (Strong/Hevy) | Teclado propio con ajustes de ±1,25/2,5/5 | Los ajustes de peso se hacen de un toque y el teclado ocupa la altura que decidimos nosotros, sin tapar la fila activa |
| Alpha Progression: recomendación en pantalla aparte | Recomendación dentro de la propia celda, con una línea «Objetivo: 62,5 × 8–10» bajo el nombre | Sin pasos extra |

## 10. Lista de cierre de cada pantalla

- [ ] Captura a 390×844 en oscuro y claro revisada.
- [ ] Objetivos ≥ 44 pt (52 px en el entreno), separación ≥ 8 px.
- [ ] Safe areas comprobadas en un iPhone con isla dinámica en modo standalone.
- [ ] Contraste según 2.1; el color nunca es la única señal.
- [ ] `prefers-reduced-motion` comprobado.
- [ ] Todo el texto en español y sin emojis; mayúsculas solo por CSS donde lo dice §3.
- [ ] Funciona sin conexión.
