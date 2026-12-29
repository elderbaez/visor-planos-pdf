# Visor de planos PDF

Visor de PDF que funciona entero en el navegador: el archivo se procesa en tu equipo y no se envía a ningún sitio.

- **Buscar texto** en todo el PDF (Ctrl+F o la lupa de arriba), sin distinguir mayúsculas ni acentos: resalta lo
  hallado, dice cuántas veces sale y lleva a cada una con Intro / Mayús+Intro, acercando si la letra es muy pequeña.
- **Zoom** de 2 % a 30 000 %. Con el botón del ratón de la barra de abajo (o en el menú del zoom) se elige si la rueda del ratón desplaza (Ctrl+rueda amplía) o amplía
  como en CAD (entonces se desplaza arrastrando con el botón central).
- **Hojas, índice y capas** en un panel lateral: miniaturas de todas las hojas, el índice (marcadores) del PDF y sus
  capas de CAD para encenderlas o apagarlas.
- **Enlaces** del PDF que se pueden pulsar (a otra hoja o a una web, que pregunta antes de abrirse).
- **Carpetas enteras** (`Ctrl+Mayús+O`, o arrastrándolas): se abren todos los planos de la carpeta y de sus subcarpetas, y la
  lista «Planos» los agrupa por carpeta. Los repetidos se cargan una sola vez y, si hay más de 200, pregunta antes.
- **Soltar planos con otros abiertos**: pregunta si añadirlos al conjunto o reemplazarlo. Sobre la lista «Planos» se
  añaden directamente.
- **De corrido**: con varios documentos abiertos, al acabar uno sigue el siguiente, en el orden de la lista. Una divisoria
  con su nombre los separa, y una franja con el nombre de la carpeta avisa de que empieza otra. El que queda en el centro
  pasa a ser el abierto, sin cortes: se puede medir, anotar o guardar en él. Se apaga en el menú del zoom.
- **Desplazamiento rápido**: clic del botón central y mover el ratón; cuanto más lejos del punto, más deprisa. Se para con
  otro clic o con Esc. Arrastrando con ese botón se mueve la hoja, como siempre.
- **Conjuntos de planos**: se abren varios PDF a la vez (o se añaden en «Planos», en el panel lateral). El visor lee el
  código y el título de cada hoja en su cajetín, y las lista por PDF con un filtro. Si alguno no acierta, se corrige con
  el lápiz o se señala con un recuadro dónde está el código, y se lee ahí en todas las hojas.
- **Referencias entre planos** (`Mayús+L`): «VER A-301», «3/A-501» o una burbuja de detalle quedan recuadradas; al
  tocarlas, la hoja a la que mandan se abre al lado, en el detalle que dicen. A trazos, las que mandan a una hoja que no
  está. Tocar cualquier otro texto (un ambiente, una columna) enseña en qué hojas sale, con su título primero, y se
  puede dejar enlazado con la chincheta. `Ctrl+Mayús+F` busca en todos los planos. Los planos escaneados, o con las
  letras convertidas en dibujo, no traen texto («Planos» dice qué hojas son): se les puede reconocer.
- **Reconocer texto (OCR)** de hojas escaneadas (`Mayús+T`, o el aviso que sale al abrirlas): de la hoja, del documento o
  de todos los planos. Va por detrás, dice por dónde va y se puede parar. Lo leído sirve para buscar, seleccionar y
  copiar, para los códigos y referencias entre planos y para leer la escala; se recuerda en ese navegador y va, invisible,
  dentro del PDF guardado, para que otros programas también lo encuentren. Todo pasa en el equipo, y el
  lector (unos 4 MB) solo se carga la primera vez que se usa. Lee en español o en portugués: reconoce solo cuál es (el
  portugués, 2 MB más, solo se carga si aparece). En un PC normal tarda alrededor de 1 segundo por hoja A4, 5 por
  un A1 y 12 por un A0. Lee casi todo lo que está derecho y nítido, y también lo escrito en vertical o inclinado (cotas,
  ejes, textos a lo largo de un muro), con el signo Ø. Se le escapan las cotas que una línea cruza o toca, las letras sueltas
  de lado, los textos diminutos y lo escrito a mano: conviene comprobar lo importante.
- **Códigos escritos de cualquier manera**: `A-101`, `A_101`, `A101` o `A 101` son el mismo, solo o dentro de otro texto
  (`2024_ARQ_A_101_R0.dwg`, «IE-01 - ALUMBRADO»). Se leen también las letras SHX de AutoCAD (las que deja como
  comentarios), los textos que el PDF dibuja en trozos y las fuentes sin tabla Unicode.
- **Dos códigos por hoja**: si el cajetín lleva el código oficial y además el del dibujo («7001-DC-K0447» y
  «ARQ-28_V01…»), la hoja responde a los dos. Se detecta sola al comparar las hojas del conjunto, también con un PDF por hoja.
- **Comentarios de revisión**: el texto de las notas y sellos puestos encima del plano también se busca, se copia y se enlaza.
- **Pantalla dividida** (`Mayús+B`): dos planos con su propio zoom, uno al lado del otro (o encima, en vertical y en el
  teléfono). «Cambiar los lados» pasa ese plano a la
  vista principal para medir y anotar.
- **Ventana 1 y ventana 2**: elegir una hoja en «Planos» la abre en la principal (la 1), y los enlaces que se tocan en ella
  se abren al lado (la 2). Si el enlace se toca en la 2, ese plano pasa a la 1 y el enlazado queda en la 2. Con clic derecho
  en la lista (o dejando el dedo puesto) se elige la ventana. Las flechas de la cabecera (`Alt+←` y `Alt+→`, o los botones
  del ratón) vuelven por donde se ha venido, con las dos ventanas como estaban.
- **Carga**: una píldora dice cuántos planos se han abierto y leído; mientras tanto ya se puede cambiar de plano, medir o
  dibujar, y la carga sigue.
- **Miniaturas**: al pasar el puntero por una hoja de la lista, o por un resultado de texto, sale su dibujo; en los
  resultados, con el sitio del texto señalado.
- **Seleccionar y copiar texto**: herramienta debajo de la flecha (tecla S), y Ctrl+C.
- Con su icono en la cabecera (en el PC) y en el menú «⋯»: **girar la vista** 90° (sin tocar el PDF), **imprimir la hoja** (Ctrl+P), **guardar la hoja o lo que se
  ve como imagen** PNG, y **comparar con otra revisión** del plano: lo que solo está en este PDF sale en rojo, lo que
  solo está en el otro en azul y lo que no cambia en negro.
- **Medir**: distancias, recorridos y áreas. La escala se lee del plano, se elige o se calibra con una medida conocida.
  Con «Cota desplazada» la distancia se marca como en CAD: dos extremos y luego dónde va la línea de cota, con sus
  líneas de referencia; el asa del centro la acerca o la aleja.
- **Descontar huecos** (`Mayús+P`): dentro de un área medida, se arrastra un rectángulo o se marca un contorno y el área
  pasa a ser la neta; el rótulo dice la bruta y lo descontado. Con el área elegida, cada hueco se mueve o se borra suelto.
- **Lados curvos** en áreas, huecos, recorridos y polilíneas: al dibujar, «Lado curvo» (o `Q`) y se marca un punto de la
  curva y su final. Longitud y área son las del arco exacto.
- **Contar** elementos por grupos, con totales y exportación a Excel (CSV).
- **Dibujar** líneas, rectángulos, círculos, flechas, texto y a mano alzada, marcando puntos o escribiendo medidas
  como en CAD: `3,5`, `3,5<45` (ángulo), `4x3` (en cada eje).
- **Notas de texto con cuadro**, escritas en el sitio: se ve la nota tal como quedará mientras se escribe, y un panel
  flotante al lado tiene letra, alineación, color, borde (color y grosor) y fondo (color y opacidad). Con un toque el
  cuadro toma el ancho del texto; arrastrando se le da un ancho fijo y el texto se corta en renglones. Esc, «Listo» o
  un clic fuera terminan. La esquina de abajo a la derecha estira el cuadro; doble clic (o «Editar texto») lo edita.
- **Texto con directriz**: primero a qué apunta la flecha, luego dónde va el texto. La flecha sale del lado del
  cuadro más cercano y su punta se puede mover luego con su asa.
- **Lo que se ve es lo que se guarda**: letras, números de conteo y rótulos de medida se ven a su tamaño real en la
  hoja, también de lejos, igual que en el PDF guardado. En un A0 visto entero, una letra de 12 pt sale pequeña: para
  que se lea impreso conviene 28 pt o más (la lista llega a 100 pt).
- **Rótulos sin montarse**: las medidas de cada tramo van por fuera de la figura y, si chocan con otro rótulo o con
  una línea, buscan el primer hueco libre a lo largo del tramo o un poco más lejos. Igual en pantalla y en el PDF.
- **Seleccionar varias** (`U` y arrastrar: hacia la derecha coge lo que queda dentro, hacia la izquierda también lo que
  toca; o Mayús+clic, o `Ctrl+A`) para moverlas, borrarlas o cambiarles el color a la vez.
- **Copiar, cortar, pegar y duplicar** (`Ctrl+C`, `Ctrl+X`, `Ctrl+V`, `Ctrl+D`), también en otra hoja o en otro plano.
- **Observaciones**: las nubes y cualquier marca comentada (`Mayús+O`) salen en una lista con comentario y estado
  (pendiente o resuelto), que se exporta a Excel y va también en las anotaciones del PDF. A cada una se le pueden añadir fotos.
- **Informe en PDF** de las observaciones: una ficha por cada una con el recorte del plano, el comentario, el estado y
  sus fotos, listo para enviar. Todas, solo las pendientes o solo las resueltas.
- **Seguir en otro equipo**: «Llevar a otro equipo» (en Observaciones o en «⋯») crea un archivo `-trabajo.json` con las
  anotaciones, las escalas y las fotos; en el teléfono se manda con el menú de compartir. En el otro equipo se abre el
  mismo plano y se elige «Importar trabajo de otro equipo» (o se suelta el archivo encima) y todo se sigue editando. Si
  allí ya había algo distinto, pregunta si cambiarlo o juntarlo. El PDF no va dentro del archivo.
- **Ángulos** (`Mayús+A`), **sellos** con fecha (`Mayús+S`), **fotos** (`Mayús+F`, pegadas o arrastradas; se quedan en el
  equipo y dentro del PDF guardado) y **subrayar o tachar** el texto del PDF (`Mayús+U`, `Mayús+T`).
- **Nubes de revisión** (`J` rectangular, `Y` por puntos): con el tamaño de los arcos en milímetros de papel y, si se
  quiere, una nota unida a la nube con su flecha. En el PDF son nubes de verdad (`/BE /C`, `PolygonCloud`).
- **Arco por tres puntos** (`Q`): inicio, un punto de la curva y final; da la longitud y el radio, y cuenta en los totales.
- **Deshacer a medio dibujo**: Ctrl+Z quita el último punto y Ctrl+Y lo devuelve.
- **Polilíneas que se refieren a sí mismas**: al dibujar una polilínea, un recorrido o un área, el imán se pega a sus
  propios vértices y puntos medios, a la perpendicular y paralela de sus tramos, se alinea en horizontal y vertical con
  sus vértices (sin tener que pasar por ellos) y, con el polar, sigue la prolongación o la perpendicular del último
  tramo. Pulsar el primer vértice (o la tecla C) la cierra; U quita el último punto.
- **Resaltar** a mano o por zonas.
- **Lupa de detalle**: amplía una zona del plano en un recuadro (×2 a ×8, rectangular o circular, con guías) que se
  coloca donde se quiera. En el PDF guardado va en vector.
- **Barra de estado** como en CAD: orto (F8), rastreo polar (F10), referencia a objetos con sus tipos (F3: extremo,
  punto medio, intersección, cercano, perpendicular y paralelo, en el plano y en lo dibujado; para el paralelo se para
  el cursor un momento sobre la línea de referencia y luego se va en su dirección), rastreo
  de referencias (F11), grosor de línea, anotaciones finas (en pantalla no engordan al acercarte ni tapan el plano; el PDF guardado lleva su grosor) y ampliador del cursor. Lo que se está dibujando sale siempre fino y medio transparente.
- **Medidas tipo** (como el Tool Chest de Bluebeam): materiales o elementos con nombre, herramienta (distancia,
  longitud en polilínea, área o conteo), color y grosor, para reutilizarlos en cualquier PDF. Cambiar una cambia lo ya
  medido con ella. Se exportan e importan en un archivo para llevarlas a otro equipo.
- **Interfaz flotante**: el plano ocupa toda la ventana y los controles flotan encima en paneles redondeados (archivo
  y paneles arriba a la izquierda, documento y «Guardar PDF» arriba a la derecha, ayudas al dibujo abajo a la izquierda,
  zoom abajo a la derecha). Las herramientas van en el costado agrupadas: cada botón enseña la última usada de su grupo
  y la flechita de su esquina (o el botón derecho, o mantener pulsado con el dedo) despliega las demás. «Página entera»
  y «ajustar al ancho» encajan la hoja en lo que dejan libre los paneles. El panel lateral se abre pegado al
  borde y las herramientas pasan a su derecha, junto al plano. En el teléfono siguen las barras de siempre.
- **Atajos de teclado** para casi todo, con su tecla en el rótulo de cada botón; `?` (o el menú «⋯») muestra la lista:
  una letra por herramienta (V, D, C, A, N, L, P, R, O, T…), G para girar, M para las mediciones, W para el grosor,
  Mayús+H para hojas e índice, Ctrl+↑/↓ para cambiar de página, y F3, F8, F10 y F11 como en CAD.
- **Tabla de totales** en la hoja, de esa hoja o de todo el documento; se actualiza sola y va en vector en el PDF.
- **Guardar PDF** (`Ctrl+S`) añade las anotaciones al final del archivo como anotaciones estándar. En Edge y Chrome se
  guarda en el mismo archivo que se abrió (el navegador pide permiso la primera vez) y, al volver a abrirlo en ese
  equipo, se siguen editando; si otro programa lo ha cambiado entretanto, no lo pisa. `Ctrl+Mayús+S`, y siempre en
  Safari, descarga una copia y deja el original como estaba.
  Mientras tanto se guardan solas en el navegador.

**Instalable como aplicación** (PWA): en Edge o Chrome, el icono de instalar de la barra de direcciones (o «Instalar
como aplicación» en la pantalla de inicio o en el menú «⋯»). Instalada, abre en su propia ventana, funciona sin
conexión y Windows la ofrece en «Abrir con» para los PDF: con «Elegir otra aplicación» y «Usar siempre» queda como
visor predeterminado. No pide permisos de administrador. En iPad y iPhone: Compartir → «Añadir a pantalla de inicio».

Funciona en Chrome, Edge y Safari (iPadOS e iOS 15.4 o posterior). En el teléfono usa una sola copia del motor (también para medir y anotar) y
las fotos enormes (ortofotos) se decodifican ya reducidas, para no agotar la memoria.

Usa el motor de [Cota PDF](https://github.com/robexe7/cotapdf) (© Robexe, licencia MIT, ver `LICENSE-CotaPDF.txt`),
adaptado y compilado a WebAssembly. Este proyecto no es oficial ni está afiliado a Cota PDF.

Reconocimiento de texto: [Tesseract](https://github.com/tesseract-ocr/tesseract) (Apache 2.0) con
[tesseract-wasm](https://github.com/robertknight/tesseract-wasm) (BSD), sin cambios; ver `ocr/LICENCIAS.txt`.

Fuentes de reserva: Liberation 2.1.5 (licencia SIL OFL, ver `fuentes/LICENSE`).
