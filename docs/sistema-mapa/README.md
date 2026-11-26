> Copia del README del Design System «APICCA · Mapa», versión 2 (artifact privado de MangleRojo, 25-11-2026). Los componentes `Apicca.*`, sus README y sus vistas previas viven en el artifact; `bundle.css` y `tokens.json` de esta carpeta son su copia. El código del sitio está en `src/` y `shared/`; lo que el sitio hace distinto o de más está en `celda.md`, sección «Forma redonda». Las hojas `hoja-claro.png` y `hoja-oscuro.png` muestran las 21 tarjetas del sistema.

APICCA es la API para crear y conectar Acciones Comunes: apoyo mutuo, commoning y economías recíprocas no monetarias. «API» quiere decir piezas que se componen: cada **Ápice** declara qué ofrece y qué necesita, y una **Acción Común** los conecta.

Esta es la versión 2 del sistema. Sigue la línea **E3 · Celda** con el **Arco**, que el sitio usa desde el 24-11-2026, y adopta la forma **redonda** de la exploración «Celda redonda» (25-11-2026): el Ápice es un disco y la zona es un anillo. Desde el 25-11-2026 el sitio también la aplica, con R = 46 px en escritorio. Donde el sitio se aparta del sistema, lo dice `docs/sistema-mapa/celda.md` del repositorio, sección «Forma redonda».

## Quién dice qué

- **Decidido**: lo que eligió MangleRojo, con su fecha.
- **Recomendaciones del asistente, aplicadas a pedido de MangleRojo**: el 25-11-2026 MangleRojo pidió «Ajusta según tus recomendaciones lo que queda pendiente». Son del asistente, pero se aplicaron por encargo.
- **Propuesta del asistente**: todo lo demás, es decir, las reglas de uso, la geometría que no aparece arriba, los componentes y la portada.
- **Por decidir**: lo que sigue abierto.
- Los Ápices, zonas y Acciones Comunes de las vistas previas (`Apicca.demo`) son ficticios.

## Decidido

**23-11-2026**
- **Logo**: es lo único que continúa del sistema anterior. Se usa tal cual (recursos `Logos`): no se redibuja, no se recolorea y no se le pone fondo de eje.
- **Glifos de eje**: no se proponen otros.

  | Eje | Glifo |
  |---|---|
  | agua | círculo |
  | alimento | trapecio, con la base ancha arriba |
  | cobijo | cuadrado |
  | energía | triángulo |
  | comunicación | barra diagonal maciza |

- **Reglas de patrón**: tresbolillo, encaje y eco. Rejilla, macro, crecida y giro quedaron fuera.
- **Color plano y negro**: sin manchas, brochazos, salpicaduras ni textura de tinta.
- **Tipo**: sans geométrica gruesa (Jost).
- **Temas**: claro y oscuro. Escritorio primero.
- **Mapa**: teselado con H3, con el teselado a la vista. En esta versión el teselado se ve como un punto por celda dentro de las zonas.
- **Vocabulario**: Ápice, Acción Común, economías recíprocas. No hay marco de juego.
- **Primera visita**: ver lo que existe y luego prototipar.
- **Dirección**: «Sistema P1 mapa». Que la regla de patrón diga la Etapa es la codificación de P1 que propuso el asistente (ver «Por decidir»).

**24-11-2026**
- **E3 exacta**: los colores exactos del logo sobre papel blanco. Después, la línea **E3 · Celda** («Me gusta la línea 7»), que se aplicó al sitio.
- **Naranja y amarillo**: pidió calibrarlos «en la misma brillantez de los demás» y eligió «Subirlos». Quedaron cobijo `#FF8F00` y energía `#FFD200`; el par de valores lo propuso el asistente y se aceptó.
- **La Acción Común es un Arco**, no una cadena de celdas.
- **El Arco ordena los Ápices por cercanía**: empieza por el más lejano del centro y sigue siempre por el más cercano.
- **El Arco y la línea de llamada son la excepción** a la regla de las líneas rectas.
- **Filtrar en la lista quita filas**; solo el mapa apaga.

**25-11-2026 · Celda redonda**
- **Versión Punto**: trama de puntos y el Ápice como disco.
- **Anillo envolvente** (V-5): un círculo por zona que deja dentro todos sus discos.
- **Cruce libre** (W-1): los anillos de zonas vecinas son círculos enteros que se cruzan.
- **Anillos en gris de trama** (G-3): `trama`, 1,5 px.
- **Zona en tinta**: el anillo de la zona del Ápice elegido, o de la que está bajo el puntero, pasa a `tinta`.
- **Círculos en el sistema**: este sistema adopta la Celda redonda.

**25-11-2026 · Al sitio**
- **Círculos en el sitio**: «Aplica el nuevo diseño a Apicca».
- **Escala**: R = 46 px en escritorio, como el sistema. El sitio dibujaba R ≈ 53 px.

## Recomendaciones del asistente, aplicadas a pedido de MangleRojo (25-11-2026)

- El **foco del teclado** también marca la zona.
- Con una **Acción Común elegida** o en **«Conectar»**, ninguna zona se marca.
- El **rótulo de la zona marcada** va en `tinta` a 600 y se dibuja aunque los demás rótulos de zona no se vean.
- El **grupo** sigue en `tinta` al alejar: no pasa a gris.
- En **teléfono**, R = 25,5 px (`radio-celda-telefono`): la celda mide 51 × 44 px y el toque llega a 44.

## La idea en una línea

Cada Ápice es un **disco de patrón**:
- el **color** dice el eje;
- el **glifo** repetido dice el eje otra vez, sin depender del color;
- la **regla** con que se repite dice la Etapa.

| Etapa | Regla | Lectura |
|---|---|---|
| idea | tresbolillo | Glifos sueltos. |
| prototipo | encaje | Los glifos ya se tocan. |
| en marcha | eco | El glifo se propaga. |

- Usa siempre `Apicca.REGLA[etapa]`; no elijas la regla a mano.
- Un Ápice de varios ejes va en **franjas verticales**, una por eje, en el orden en que los declaró.
- Una **Acción Común** es un **Arco**: un tramo curvo en `tinta` entre cada par de Ápices, con un disco en cada parada.

## Las seis reglas de E3 · Celda

MangleRojo eligió la línea. Las reglas las escribió el asistente, y aquí van en su forma redonda.

1. **El mapa flota.** La trama (un punto por celda vacía) solo aparece dentro de las zonas.
2. **Filtrar es apagar el color.** Lo que no pasa el filtro conserva su patrón y su lugar, en `trama` sobre `papel`. En el mapa no desaparece nada.
3. **La leyenda es el control.** Ejes, Etapa y nivel son botones que se encienden y se apagan (`Leyenda`).
4. **Elegir es ampliar.** El Ápice elegido se dibuja en grande en la columna (`FichaApice`). Una línea de llamada en arco lo une con su disco del mapa, solo desde 900 px. Al elegir, el resto se apaga.
5. **Cuatro piezas**: disco, rótulo, filete y texto. Sin cajas ni tarjetas. La acción principal es un rótulo grande en `tinta`, la única mancha negra fuera del mapa.
6. **Las líneas rectas son horizontales.** El Arco y la llamada son la excepción. Las líneas a 60° del sitio venían del hexágono y con el círculo no quedan (Propuesta del asistente, P5 de la Celda redonda).

## Contenido y voz

- **Tuteo**, frases cortas y verbos de hacer.
- **Títulos, rótulos y acciones en MAYÚSCULAS** (`titulo-*`, `rotulo`, `boton`, `navegacion`). El cuerpo va en minúscula normal. Los nombres de eje van en minúscula en la leyenda y en el texto corrido.
- **Textos de interfaz que ya existen en el sitio**; reúsalos tal cual:
  - título de Inicio: «API para crear y conectar Acciones Comunes»;
  - entradilla: «Apoyo mutuo, commoning y economías recíprocas no monetarias.»;
  - navegación: Ápices · Acciones Comunes · Documentación · Constitución · Foro;
  - acciones: «Prototipar un Ápice», «Conectar», «Unirme», «Entrar», «Menú», «Lo mío», «Ver como lista», «Ver en el mapa», «Quitar filtros», «Editar», «Historial», «Cerrar»;
  - leyenda: «Filtrar por eje», «Etapa», «Nivel», «Alejar», «Acercar»;
  - ficha: «Ofrece», «Necesita», «Ubicación», «Autoría», «Acción Común»; si falta el dato, «Sin declarar.»;
  - mapa: «Zona 092A · 9 Ápices», y como nombre accesible de una Acción Común, «Acción Común: …».
- **Los textos nuevos de la interfaz los decide MangleRojo.** Un agente solo los propone, y los marca como propuesta. «N Ápices más» está en el sitio como texto propuesto, todavía sin aprobar.
- Cifras con conteo y punto medio: «9 Ápices · 3 Acciones Comunes». No hay puntajes, rankings ni nada monetario.
- **No uses** jugar, juego, reglas del juego, plaza, edificio, manzana, camino, puntos, monedas ni precio. Tampoco emojis.

## Fundamentos visuales

**Color**
- El fondo va en `papel` (#FFFFFF / #121212) y el texto en `tinta` (18,4:1 / 18,7:1).
- El texto secundario va en `suave`, solo sobre `papel` (5,7:1 / 9,0:1).
- `trama` es el fondo del mapa: el punto de cada celda vacía, el anillo de zona en reposo, los Ápices y Arcos apagados. Da 1,5:1 y nunca lleva un significado solo.
- Los cinco `eje-*` son fondos de superficie, nunca color de texto. Son iguales en los dos temas: agua `#0096FF`, alimento `#47C254`, cobijo `#FF8F00`, energía `#FFD200` y comunicación `#FF0000`, que es el rojo del logo.
- Sobre un eje, el glifo y su patrón van siempre en `glifo-sobre-eje` (`#141414`), en los dos temas: de 4,6:1 (comunicación) a 12,7:1 (energía).
- Sobre papel claro, energía da 1,45:1, y cobijo y alimento 2,3:1. Por eso toda superficie de eje lleva contorno, y el color nunca va solo: siempre lo acompañan el glifo, la regla o la palabra.

**Contorno de superficie (Propuesta del asistente, en el sitio)**: todo disco, losa o miniatura de patrón lleva `trazo-contorno` (2 px) en `contorno-superficie`.

**Tipo**
- Todo va en Jost (`font-jost`).
- 800 para títulos, rótulos y la acción principal; 400–600 para el texto.
- Nada baja de 14 px.
- Hay un `titulo-pantalla` por pantalla. La ficha usa `titulo-ficha`.

**Forma**
- Radio 0 en todo lo que es caja (`radio-0`). Lo único redondo son el disco del Ápice, el disco de eje (glifo sobre su color: `Glifo`, leyenda, selector, Acción Común y fichas), el anillo de zona, el punto de trama, los discos del Arco y el «+N». La losa cuadrada solo queda en `Superficie` para documentar patrones.
- Sin sombras ni degradados.
- Trazos:
  - `trazo-borde` (3 px): solo el campo de texto;
  - `trazo-contorno` (2 px): superficies y raya de las acciones de apoyo;
  - `trazo-marca` (4 px): Ápice elegido o marcado en «Conectar»;
  - `trazo-zona` (1,5 px): anillo de zona;
  - `trazo-divisor` (1,5 px): filetes y divisores;
  - `trazo-foco` (3 px): foco.

**Espacio**: pasos `espacio-1` a `espacio-7` (4, 8, 12, 16, 24, 32 y 48 px). Las medidas fijas son:
- `alto-cabecera`: 64 px;
- `alto-control`: 48 px;
- `alto-accion`: 52 px;
- `boton-icono`: 44 px.

**Estados**
- **Foco**: contorno de 3 px en `tinta`, separado 3 px. En el mapa es un anillo alrededor del disco, muestra el nombre y también marca la zona.
- **Como en el sitio**:
  - puntero: el nombre del Ápice junto a su celda, sin cambiar el contorno;
  - elegido: contorno de 4 px en `tinta` por dentro del disco, más el nombre;
  - marcado en «Conectar»: 4 px, sin el nombre.
- **Apagado**: `papel` con patrón y contorno en `trama`.
- **Acciones de apoyo**: raya de 2 px; pulsada, 4 px.
- **Acción principal**: al pasar el cursor se invierte a `papel` con texto en `tinta`.

## Mapa (forma redonda)

Todo se mide desde R, el radio de la celda H3: `radio-celda` (46 px) en escritorio y `radio-celda-telefono` (25,5 px) en teléfono. Las medidas de esta sección son Propuesta del asistente (reglas P1 a P6 de la Celda redonda; la P2, zona cerrada con puntos, la reemplazó el Anillo envolvente), salvo lo marcado como Decidido arriba.

- **Ápice**: disco de 0,8 R (`disco`) con contorno de 2 px. El eco nace en (0,3, 0,3) del disco (`eco-ancla`), no al centro.
- **Celda vacía de una zona**: un punto de `trama` de 2,4 px (`punto-trama`). Bajo un Ápice no hay punto.
- **Zona**: anillo envolvente de radio √3 R + 0,8 R + máx(3, 0,11 R) (`Apicca.radioAnillo`), en `trama` con `trazo-zona`. Cruce libre.
- **Zona marcada**: el anillo pasa a `tinta` y su rótulo a `tinta` 600.
- **«+N» y grupo**: disco de `papel` con contorno de 2 px en `tinta` y el número en `tinta` (20 px a R = 46).
- **Rótulo de zona**: 14 px, en `suave` a 500, con halo de `papel`. Cada rótulo busca el lugar que menos pisa. En la Celda redonda era de 13 px; aquí sube al mínimo del sitio.
- **Nombre del Ápice**: a 14 px y 700, en `tinta` sobre fondo de `papel`, a 12 px del borde de la celda; si no cabe, a la izquierda. Nunca sobre el patrón.
- **Área de toque**: la celda H3 entera (P6), no solo el disco.
- **Arco**: geometría portada de `shared/domain/mapArcs.ts` del sitio, con combas de 0,16 o 0,26, corte a 0,78 R y el lado que menos Ápices pisa.

## Iconografía

- **Glifos de eje**: son la iconografía principal. Usa `Glifo` (disco de color con glifo, o glifo suelto en `currentColor`) o los SVG del grupo `Glifos`.
- **Íconos de interfaz** (`Icono`): siete trazos geométricos en `currentColor`, del mismo dibujo que los glifos: ofrece, necesita, avanzar, tema, cerrar, agregar y etapa.
- No hay biblioteca de íconos externa ni emojis.
- **No dibujes** gotas, hojas, casas, rayos, soles, antenas, fábricas ni siluetas de ciudad.

## Cómo usar los componentes

- `components/bundle.js` define `window.Apicca`. Cada componente es una función `(props) => cadena HTML`, sin React ni bibliotecas.
  - Ejemplo: `el.innerHTML = Apicca.FichaApice({ nombre: 'Tanques de agua lluvia' })`.
  - Geometría suelta:
    - `Apicca.disco(ejes, etapa, cx, cy, r)`;
    - `Apicca.patron(eje, regla, ancho, alto, { escala, ancla })`;
    - `Apicca.forma(eje, cx, cy, s, modo)`;
    - `Apicca.arco(paradas, R, obstaculos)` con `Apicca.arcoSvg(arco, estado)`;
    - `Apicca.llamada(desde, rDesde, hasta, rHasta)`.
  - Datos ficticios: `Apicca.demo`.
- `components/bundle.css` tiene las clases `ap-…`. Todos sus valores salen de los tokens.
- Las tarjetas `Inicio` e `InicioApice` muestran cómo se componen las piezas en la pantalla del sitio.
- Para llevarlo a React, envuelve cada función en un componente: la geometría no depende del marco.

## Qué no hacer

- Manchas, brochazos, salpicaduras, texturas de impresión.
- Esquinas redondeadas en cajas, sombras, degradados, transparencias decorativas.
- Cajas o tarjetas alrededor de la columna, la ficha o el mapa.
- El color como única señal: siempre glifo, regla o palabra.
- Una superficie de eje sin contorno.
- Texto sobre un patrón.
- El glifo en blanco sobre un eje.
- Otros glifos de eje, otras reglas de patrón (rejilla, macro, crecida, giro) o las figuras de la exploración 023 (Sellos, Geoplano, Ronda, Partitura, Trama).
- Metáforas monetarias, puntajes o marco de juego.

## Por decidir

- **Nombre**: el nombre de este sistema («APICCA · Mapa») es provisional; no hay nombre nuevo decidido.
- **Densidad en el sitio**: con 21 zonas llenas, la Celda redonda pierde el límite de zona. Falta revisarlo con datos reales.
- **Contraste en reposo**: el anillo y la trama dan 1,5:1, por debajo de 3:1. En el tema oscuro casi no se ven, y las zonas se leen por los rótulos.
- **Dos zonas en tinta**: no está decidido qué pasa con un Ápice elegido y el puntero sobre otra zona. Por ahora, en `Mapa` manda el elegido y solo hay una zona en tinta (Propuesta del asistente).
- **Foco en teléfono**: con R = 25,5, el anillo de foco toca unos 2,6 px del disco vecino.
- **Etapa**: si la regla de patrón queda como el código definitivo de la Etapa, y quién elige la regla.
- **Orden de las paradas**: el orden por cercanía (24-11-2026) frente a «el orden elegido» del requisito RF-18 (18.2).
- **Rótulos de zona cuando las zonas se tocan**: no hay regla todavía.
- **Por dónde pasa el Arco entre zonas contiguas**: hoy esquiva Ápices, pero no hay regla para cruzar de una zona a otra.
- **Textos**: «N Ápices más» y los demás textos nuevos son propuestas; los decide MangleRojo.
- **Revisión pendiente**: daltonismo con simulador.
- **Línea L · Desde el logo**: sigue como línea aparte, con otros glifos. Por ahora no se cruza con esta.
