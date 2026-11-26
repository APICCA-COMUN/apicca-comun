# E3 · Celda

Desde el 24-11-2026 el sitio aplica la línea **E3 · Celda** sobre el sistema «APICCA · Mapa». Desde el 25-11-2026 la aplica en su **forma redonda** (versión 2 del sistema; `README.md` de esta carpeta y la sección «Forma redonda» más abajo). Este documento dice qué cambia, por qué y qué queda abierto. Los valores de color son los de `shared/domain/identity/tokens.ts`, que es la fuente de verdad; `tokens.json` los refleja.

## Quién dice qué

- La línea E3 · Celda la eligió MangleRojo ORG el 24-11-2026: naranja y amarillo «a tope» y el Arco como dibujo de una Acción Común.
- Lo que aquí va marcado como **Propuesta del asistente** es del asistente y no está aprobado.
- Lo que está en «Pendiente / por decidir» no está zanjado: son versiones abiertas, cada una con su origen.

## Qué cambia y por qué

El sistema «APICCA · Mapa» usaba colores apagados y piezas con caja. E3 · Celda busca que el mapa se lea solo: ejes de color plano y a tope, sin cajas ni tarjetas, y una Acción Común dibujada como una curva entre sus Ápices, en vez de una cadena de celdas. La leyenda deja de ser texto suelto y pasa a ser el control del mapa.

Cambios principales:

- Paleta: de la paleta apagada a cinco colores de eje planos e iguales en claro y oscuro.
- Mapa: la trama solo aparece dentro de las zonas; el filtro apaga el color en vez de quitar piezas.
- Elegir un Ápice lo amplía en la columna del mapa, con una línea de llamada.
- Las Acciones Comunes pasan de la cadena de celdas `ruta` al Arco.
- Salen las cajas, los bordes de cabecera y de panel, y los botones con borde o en caja.

## Paleta

Ejes, iguales en claro y oscuro:

| Eje | Color | Antes (claro) |
|---|---|---|
| agua | `#0096FF` | `#3E8FB3` |
| alimento | `#47C254` | `#86A150` |
| cobijo | `#FF8F00` | `#E0862E` |
| energía | `#FFD200` | `#F2CC3D` |
| comunicación | `#FF0000` | `#E5645C` |

Claro:

- papel `#FFFFFF` (antes `#F1EFE9`);
- tinta `#141414`;
- suave `#666666` (antes `#56534C`);
- trama `#D3D3D3` (antes `#C8C5BA`).

Oscuro:

- papel `#121212` (antes `#131312`);
- tinta `#FFFFFF` (antes `#F1EFE9`);
- suave `#B4B4B4` (antes `#B8B4AA`);
- trama `#343434` (antes `#3B3A36`).

El glifo sobre un eje va siempre en `#141414`, en los dos temas.

**Propuesta del asistente:** los valores oscuros de tinta y suave (`#FFFFFF` y `#B4B4B4`) los deduce el asistente de la lógica del sistema; no vienen de la decisión del 24-11-2026.

Contraste del glifo `#141414` sobre cada eje:

- agua 5,97:1;
- alimento 7,99:1;
- cobijo 8,05:1;
- energía 12,69:1;
- comunicación 4,61:1 (margen corto).

Sobre papel blanco, el color de eje casi no contrasta: el amarillo da 1,45:1 y el naranja 2,29:1. Por eso la celda lleva contorno de tinta; sin él no se separa del fondo.

Cifras que el asistente calculó y que no vienen de la decisión: el alimento da 2,30:1 y el agua 3,09:1 sobre papel blanco; la tinta sobre papel claro da 18,4:1 y la trama da 1,5:1 (decoración, nunca lleva significado solo).

## Las seis reglas

1. **El mapa flota.** La trama solo aparece dentro de las zonas. Fuera de ellas no hay teselado de fondo. Desde la forma redonda, la trama es un punto por celda vacía.
2. **Filtrar es apagar el color.** Lo que no pasa el filtro conserva su patrón y su lugar, en gris de trama. No desaparece nada en el mapa. (En la vista de lista sí se quitan filas.)
3. **La leyenda es el control.** Ejes, Etapa y nivel son celdas que se encienden y se apagan.
4. **Elegir es ampliar.** El Ápice elegido se dibuja en grande en la columna, unido a su disco del mapa por una línea de llamada en arco (la geometría del Arco, con la comba menor y hacia arriba), de trazo fino, con un solo disco de 4 px en la llegada y borde de papel. Desde la forma redonda, la línea sale a 8 px del borde del disco grande y el disco de llegada se apoya dentro del disco del mapa, a 0,72 de su radio y del lado que mira a la columna, nunca al centro, donde va el número de un grupo o del «+N». Al elegir, el resto se apaga. La línea de llamada aparece solo en escritorio (≥ 900 px).
5. **Cuatro piezas.** Celda (desde el 25-11-2026, un disco), rótulo, filete y texto. Sin cajas ni tarjetas. La acción principal es un rótulo grande en tinta, la única mancha negra fuera del mapa.
6. **Las líneas rectas son horizontales,** excepto el Arco y la línea de llamada, que también es un arco (decisión de la persona, 24-11-2026). Hasta el 25-11-2026 también valían las de 60°, que venían del hexágono; con el círculo no quedan (Propuesta del asistente, P5 de la Celda redonda).

## El Arco

El Arco dibuja una Acción Común: une sus Ápices con una curva.

- Es una curva cuadrática de Ápice a Ápice.
- El orden de las paradas es por cercanía: vecino más cercano, empezando en el Ápice más lejano del centroide. Decisión de MangleRojo del 24-11-2026.
  - **Tensión:** el requisito RF-18 (18.2) habla de «el orden elegido». Hay que decidir cuál de los dos manda.
- La comba es de 0,16 o de 0,26, la que pise menos Ápices.
- El tramo se corta a 0,78 R de cada parada.
- El trazo es tinta, de grosor máximo entre 1,4 px y 1,8 · R/46 px, con un halo de papel de 5 px alrededor.
- En cada extremo va un disco de 4,5 · R/46 + 1 px.
- Cuando la Acción Común está apagada, el Arco va en trama y por debajo de los Ápices.
- El rótulo lleva el glifo del eje de 14 px y el nombre en mayúsculas, sin caja. No ocupa celdas.

Fuera del mapa, la pieza Arco son celdas pequeñas unidas por arcos. Desaparecen la cadena de celdas y el token `ruta`.

## Lo que sale

- El borde de la cabecera y el de la columna del panel.
- El borde de la ficha.
- El botón de contorno.
- «Entrar» en caja.
- Las dos leyendas sueltas: pasan a ser el control de la regla 3.
- La trama fuera de las zonas.
- La cadena de celdas `ruta` y el token `ruta`.

`tokens.json` marca `ruta` como retirada. Los trazos `stroke-border` (3 px) de la cabecera, el panel y la ficha quedan como referencia hasta que el código los retire.

## La presentación previa al lanzamiento (25-11-2026)

Propuesta del asistente. La persona eligió que vaya en «/» para quien llega sin sesión y sin fecha de lanzamiento.

- **Misma gramática.** La portada repite el Inicio: la columna a la izquierda y el mapa a la derecha. El mapa es un campo de muestra hecho a mano (`src/pages/presentacionCampo.ts`): 14 zonas de siete celdas, 20 Ápices con su superficie de patrón y un Arco; desde el 25-11-2026, en forma redonda (anillos, puntos y discos). Al lado dice «Muestra ilustrativa».
- **La leyenda es el control.** Cinco botones de eje, uno a la vez. Tocar un eje apaga el color de los Ápices que no lo tienen y dibuja el Arco entre los que sí. Un texto vivo dice lo mismo, porque el dibujo es decorativo.
- **Título.** Nuevo tamaño `hero` en la escala, de 36 a 80 px. En el h1 «API para Crear y Conectar Acciones Comunes», las letras de la sigla y la palabra «Comunes» van en tinta y el resto en suave: se lee «APICCA» y, al final, «Comunes», de donde sale el COMÚN del nombre.
- **Movimiento.** Las zonas y los Ápices aparecen de dentro hacia fuera y el Arco se dibuja tramo a tramo. Todo dura menos de 5 s y nada se mueve si la persona pidió reducir el movimiento.
- **Resto de la página.** Las tres ideas, los tres módulos («Qué hay en APICCA»), cómo entrar y la frase de cierre, con las cuatro piezas y sin cajas. La tira de cinco celdas del cierre encaja como en el mapa.

Los textos están en `respaldos/rediseno-mapa/textos-propuestos.md`, sección «Presentación».

## Forma redonda (25-11-2026)

El 25-11-2026 MangleRojo pidió «Aplica el nuevo diseño a Apicca»: el sitio pasa a la versión 2 del sistema (`README.md` de esta carpeta, hojas `hoja-claro.png` y `hoja-oscuro.png`). El Ápice es un disco y la zona es un anillo. La celda H3 sigue siendo hexagonal, pero no se dibuja: es el área de toque.

**Decidido**

- Círculos en el sitio (25-11-2026), con R = 46 px en escritorio, como el sistema («46 px, como el sistema»). Antes el sitio dibujaba R ≈ 53 px.
- Lo que el sistema trae como decidido el 25-11-2026: versión Punto, anillo envolvente con cruce libre, anillos en `trama` de 1,5 px y la zona marcada en `tinta`.

**Recomendaciones del asistente, aplicadas a pedido de MangleRojo** (del sistema): el foco del teclado también marca la zona; con una Acción Común elegida o en «Conectar», ninguna zona se marca; el rótulo de la zona marcada va en `tinta` a 600 y siempre se dibuja; el grupo sigue en `tinta` al alejar; en teléfono (menos de 640 px), R = 25,5 px.

**Cómo lo hace el sitio**

- **Escala local.** Las celdas H3 de resolución 8 no miden lo mismo en todas partes (en Buenos Aires son un 16 % más chicas que el promedio). Por eso la escala sale del radio real de la celda del origen del mapa, y R mide 46 px allí donde está el conjunto (`layoutMap`, `shared/domain/hexmap.ts`; `MAP_CELL` en `shared/domain/identity/tokens.ts`; radios en `shared/domain/mapShape.ts`).
- **El disco** mide 0,8 R, con contorno de 2 px. Elegido: un círculo de 4 px en `tinta` por dentro. Foco: un anillo de 3 px a 4,5 px del disco, sin `outline`. El patrón se escala con 2R, como `disco()` del sistema.
- **La zona** es un anillo de radio √3 R + 0,8 R + máx(3, 0,11 R) y un punto de r 2,4 por celda vacía. Los rótulos son de 14 px con halo de papel y cada uno busca el lugar que menos pisa (`shared/domain/mapLabels.ts`).
- **«+N» y grupos**: disco de papel con contorno de 2 px en `tinta` y el número en `tinta` (`DiscoMas`, `src/components/Celda.tsx`).
- **Fuera del mapa**, todo lo que era hexágono o losa de eje es disco: `Celda`, `CeldaSuperficie`, `CeldaGrande`, `Glifo`/`AxisIcon`, la leyenda, `EjesLinea`, `PiezaArco` y la presentación.
- **La llamada** sale a 8 px del borde del disco grande y llega a 0,72 del radio del disco del mapa (`llamadaExtremos`, `src/components/Llamada.tsx`).
- **Capas** (como el `Mapa` del sistema): campo, Arcos apagados, celdas, Arcos vivos y, encima, los rótulos de zona; su halo de papel corta el Arco. Los rótulos de Arco y los nombres de Ápice quedan sobre todo.
- **«Conectar»**: ninguna zona se marca desde que se entra al modo, también antes de marcar el primer Ápice.
- **Colores forzados**: los discos de eje pintan su fondo en `Canvas` y su patrón en `CanvasText`; los apagados, en `GrayText`.

**Propuesta del asistente**

- «Sin ubicación»: su rejilla queda con discos; el rectángulo discontinuo pasa a un filete horizontal discontinuo con el rótulo, porque no hay cajas y la única recta es la horizontal.
- El rótulo de una zona no marcada que pisa demasiado no se dibuja. Con R < 40 (teléfono), solo se ve el de la zona marcada.
- La cuenta de la cabecera pasa de hexágono a círculo con la inicial.
- El corte del teléfono va en 640 px, no en 900: 900 es el corte que pone la columna y el mapa lado a lado.
- Los pasos de la presentación («1», «2», «3») pasan a ser discos de papel con la cifra en `tinta`, como el «+N».
- Las filas de la lista y de la Acción Común llevan discos de 26 px.
- Al cambiar de nivel, el centro se mueve lo mínimo para que ninguna zona ni grupo quede recortado por el borde, y «Sin ubicación» no basta para dar por buena la ventana si hay zonas o grupos con ubicación (`frameAtLevel`, QA de Agy del 25-11-2026).

## Pendiente / por decidir

- **Rótulos de zona cuando las zonas se tocan.** No hay regla todavía para cuando dos rótulos de zona quedan juntos.
- **Por dónde pasa el Arco entre zonas contiguas.** Hoy el Arco esquiva Ápices, pero no hay regla para cruzar la frontera entre dos zonas.
- **Orden de las paradas.** Vecino más cercano (decisión del 24-11-2026) frente a «el orden elegido» de RF-18 (18.2). Ver la tensión en «El Arco».
- **Foco en teléfono.** Con R = 25,5 (recomendación aplicada el 25-11-2026), el anillo de foco toca unos 2,6 px del disco vecino.
- **Densidad.** Con muchas zonas llenas, los anillos que se cruzan pueden perder el límite de zona. Falta revisarlo con datos reales.
- **Contraste en reposo.** El anillo y la trama dan 1,5:1, por debajo de 3:1; en el tema oscuro casi no se ven.
- **Dos zonas en tinta.** No está decidido qué pasa con un Ápice elegido y el puntero sobre otra zona. Por ahora manda el elegido y solo hay una zona en tinta (Propuesta del asistente).
- **Textos propuestos.** Por ejemplo «3 Ápices más» para la celda con «+N». Son propuestas del asistente, no textos aprobados: los textos nuevos de la interfaz los decide la persona.
- **Nombre del sistema.** «APICCA · Mapa» sigue como nombre en `tokens.json` y en `README.md`; no hay nombre nuevo decidido.
