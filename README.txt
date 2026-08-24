TALENTBOARD V20 — MODO DIAPOSITIVAS + LIENZO LIBRE

V20 conserva el modo Flujo de versiones anteriores y agrega un segundo modelo de presentación pensado para trabajar como una diapositiva de PowerPoint/Canva.

MODO FLUJO
- Mantiene el diseño adaptable y automático que ya existía.
- Las secciones se consultan mediante sus pestañas.
- Anterior / Siguiente conserva el comportamiento histórico y cambia de bloque/rol.

MODO DIAPOSITIVAS
Se activa por rol desde:
  Constructor > selecciona un rol > Presentación pública de este rol > Modelo de presentación > Diapositivas · posición libre

En este modo:
- Cada sección del rol funciona como una diapositiva independiente.
- La cabecera del rol (título, etiqueta, descripción, contador) es un objeto libre.
- Cada tarjeta, gráfico, tabla, lista, imagen, métrica, etc. puede colocarse libremente.
- Las posiciones y tamaños se guardan en porcentajes del lienzo 16:9 para adaptarse mejor a distintas resoluciones.
- Puedes arrastrar elementos con el mouse.
- El control ↘ cambia ancho y alto.
- Las flechas del teclado mueven el elemento seleccionado; Shift + flecha mueve más rápido.
- El inspector permite escribir X, Y, ancho y alto exactos.
- Puedes alinear rápidamente a izquierda, centro, derecha, arriba, medio o abajo.
- Se mantienen rotación, escala, opacidad, capas/z-index, colores, borde, sombra y tipografía.
- El título del rol también se puede mover y redimensionar libremente.
- La cuadrícula y el zoom del constructor siguen disponibles.

DIAPOSITIVAS Y NAVEGACIÓN
Cada diapositiva tiene dos rutas configurables:
  Al pulsar Siguiente
  Al pulsar Anterior

Opciones:
- Automático.
- Siguiente/Anterior diapositiva solamente.
- Siguiente/Anterior bloque o rol.
- Ir a una diapositiva concreta de cualquier bloque.
- No hacer nada.

Automático, dentro de un rol en modo Diapositivas, hace:
  diapositiva 1 > diapositiva 2 > diapositiva 3 > siguiente bloque

En modo Flujo, Automático conserva el comportamiento tradicional y cambia directamente de bloque.

HERRAMIENTAS PARA CONVERTIR CONTENIDO EXISTENTE
- Separar los elementos actuales en diapositivas: convierte los componentes de una sección en una secuencia de diapositivas, un elemento por diapositiva.
- Mover este elemento a nueva diapositiva.
- Duplicar diapositiva.
- Reordenar diapositivas.
- Organizar esta diapositiva automáticamente.
- Restablecer posición automática de un elemento.

LÍMITES
- Hasta 16 diapositivas/secciones por bloque.
- El modo Diapositivas está pensado principalmente para roles.
- El modo Flujo sigue disponible para quien prefiera un diseño responsive automático.

GUARDADO LOCAL
La forma recomendada de trabajar en tu computadora sigue siendo:
1. Extraer la carpeta completa.
2. Ejecutar INICIAR_LOCAL.bat.
3. Constructor: http://127.0.0.1:8080/panel-7f3a91/
4. Presentación: http://127.0.0.1:8080/

El proyecto se guarda en:
  local-data/project.json

y el guardado anterior en:
  local-data/project-backup.json

Esto evita depender del límite de localStorage cuando trabajas con proyectos grandes o imágenes incrustadas.

COMPATIBILIDAD
- Se mantiene la clave histórica talentboard.builder.v3.
- JSON completos anteriores siguen siendo importables.
- JSON por rol siguen funcionando.
- Cambiar un rol entre Flujo y Diapositivas no elimina sus componentes.
- Las coordenadas del modo Diapositivas se conservan si vuelves temporalmente a Flujo.
- Netlify sigue siendo compatible como hosting estático; allí se usa guardado del navegador + JSON.

SE CONSERVA
- gráficos con escala automática o fija, incluido CEP 0–25;
- etiqueta del tipo de gráfico ocultable/personalizable;
- tablas grandes 20x10 con encabezado sticky;
- listas por bloques/competencias;
- saltos de línea y párrafos;
- alineación real de encabezados de rol;
- diseño público/personal por rol;
- barra de recorrido configurable;
- importar/exportar proyecto y roles;
- zoom, cuadrícula, copiar/pegar estilos y controles avanzados del constructor.
