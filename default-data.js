window.TB_DEFAULT_DATA = {
  version: 20,
  brand: {
    name: "Talentboard",
    mark: "TB",
    subtitle: "Sesión ejecutiva por roles"
  },
  ui: {
    agendaLabel: "Agenda",
    blockLabel: "Bloque",
    rolesLabel: "roles",
    currentBlockLabel: "Bloque actual",
    totalTimeLabel: "Tiempo total",
    progressRunning: "Sesión en curso",
    progressAdded: "Tiempo añadido",
    previousLabel: "← Anterior",
    nextLabel: "Siguiente →",
    questionsLabel: "Preguntas →",
    pausedLabel: "Pausado"
  },
  collaboration: {
    mode: "role-files",
    formatVersion: 1
  },
  presentation: {
    timerEnabled: false,
    autoAdvance: false,
    showDurations: false,
    showBrand: true,
    showBrandSubtitle: true,
    showTopMeta: true,
    showAgendaBar: true,
    showAgendaHeading: true,
    agendaTextMode: "full",
    showFooterStatus: false,
    showFooterNav: true,
    showFullscreenButton: true,
    stageRadius: 26,
    shellGap: 9,
    chromeOpacity: 94
  },
  theme: {
    background: "#07111f",
    background2: "#0a1728",
    text: "#f5f7fb",
    muted: "#91a4bd",
    accent: "#72e6c6",
    accent2: "#7fa6ff",
    danger: "#ff5e69"
  },
  blocks: [
    {
      id: "intro",
      enabled: true,
      kind: "intro",
      navTitle: "Presentación",
      duration: 120,
      eyebrow: "Inicio",
      title: "Presentación del Talentboard.",
      subtitle: "",
      style: { titleSize: 92, bodySize: 17, eyebrowSize: 10, align: "center" },
      components: []
    },
    {
      id: "product",
      enabled: true,
      kind: "role",
      collaboration: { owner: "", updatedAt: "", source: "base" },
      navTitle: "Product Manager",
      duration: 120,
      eyebrow: "Rol estratégico",
      title: "Product Manager",
      tagline: "Convierte necesidades del usuario en prioridades claras, medibles y ejecutables.",
      style: { titleSize: 72, bodySize: 18, eyebrowSize: 10, align: "left", layout: "balanced" },
      components: [
        { id:"pm1", type:"card", featured:true, kicker:"Prioridad actual", title:"Onboarding inteligente", text:"Reducir pasos iniciales y mostrar recomendaciones según el perfil de cada usuario.", style:{span:6,titleSize:20,bodySize:13,kickerSize:9,padding:20,radius:20,align:"left"} },
        { id:"pm2", type:"metric", kicker:"Indicador", value:"68%", note:"adopción de la función principal", style:{span:6,valueSize:48,bodySize:11,kickerSize:9,padding:20,radius:20,align:"left"} },
        { id:"pm3", type:"card", kicker:"Decisión pendiente", title:"Unificar feedback", text:"Concentrar entrevistas, tickets y analítica en una sola matriz de prioridades.", style:{span:6,titleSize:20,bodySize:13,kickerSize:9,padding:20,radius:20,align:"left"} },
        { id:"pm4", type:"card", kicker:"Siguiente movimiento", title:"Prueba con 12 usuarios", text:"Validar el prototipo antes de asignar capacidad completa al desarrollo.", style:{span:6,titleSize:20,bodySize:13,kickerSize:9,padding:20,radius:20,align:"left"} }
      ]
    },
    {
      id: "cto",
      enabled: true,
      kind: "role",
      collaboration: { owner: "", updatedAt: "", source: "base" },
      navTitle: "CTO",
      duration: 120,
      eyebrow: "Rol estratégico",
      title: "CTO",
      tagline: "Mantiene la arquitectura preparada para crecer sin perder estabilidad ni velocidad.",
      style: { titleSize: 76, bodySize: 18, eyebrowSize: 10, align: "left", layout: "balanced" },
      components: [
        { id:"cto1", type:"card", featured:true, kicker:"Foco técnico", title:"Servicios desacoplados", text:"Separar autenticación, analítica y notificaciones para reducir dependencias críticas.", style:{span:6,titleSize:20,bodySize:13,kickerSize:9,padding:20,radius:20,align:"left"} },
        { id:"cto2", type:"metric", kicker:"Indicador", value:"99.94%", note:"disponibilidad del entorno principal", style:{span:6,valueSize:48,bodySize:11,kickerSize:9,padding:20,radius:20,align:"left"} },
        { id:"cto3", type:"card", kicker:"Riesgo", title:"Deuda en integraciones", text:"Dos servicios externos todavía dependen de procesos manuales de recuperación.", style:{span:6,titleSize:20,bodySize:13,kickerSize:9,padding:20,radius:20,align:"left"} },
        { id:"cto4", type:"card", kicker:"Siguiente movimiento", title:"Observabilidad central", text:"Consolidar logs, errores y alertas para reducir el tiempo de diagnóstico.", style:{span:6,titleSize:20,bodySize:13,kickerSize:9,padding:20,radius:20,align:"left"} }
      ]
    },
    {
      id: "finanzas",
      enabled: true,
      kind: "role",
      collaboration: { owner: "", updatedAt: "", source: "base" },
      navTitle: "Administración y Finanzas",
      duration: 120,
      eyebrow: "Rol estratégico",
      title: "Administración y Finanzas",
      tagline: "Da visibilidad al uso de recursos y protege la capacidad operativa del equipo.",
      style: { titleSize: 62, bodySize: 18, eyebrowSize: 10, align: "left", layout: "balanced" },
      components: [
        { id:"fin1", type:"card", featured:true, kicker:"Prioridad actual", title:"Control de caja", text:"Separar gastos recurrentes, inversión de crecimiento y reserva operativa mensual.", style:{span:6,titleSize:20,bodySize:13,kickerSize:9,padding:20,radius:20,align:"left"} },
        { id:"fin2", type:"metric", kicker:"Indicador", value:"7.4 meses", note:"proyección interna de cobertura", style:{span:6,valueSize:46,bodySize:11,kickerSize:9,padding:20,radius:20,align:"left"} },
        { id:"fin3", type:"card", kicker:"Decisión pendiente", title:"Reasignar presupuesto", text:"Mover parte del gasto experimental hacia adquisición con retorno comprobado.", style:{span:6,titleSize:20,bodySize:13,kickerSize:9,padding:20,radius:20,align:"left"} },
        { id:"fin4", type:"card", kicker:"Siguiente movimiento", title:"Cierre quincenal", text:"Crear una revisión corta de desviaciones y compromisos antes del cierre mensual.", style:{span:6,titleSize:20,bodySize:13,kickerSize:9,padding:20,radius:20,align:"left"} }
      ]
    },
    {
      id: "ceo",
      enabled: true,
      kind: "role",
      collaboration: { owner: "", updatedAt: "", source: "base" },
      navTitle: "CEO",
      duration: 120,
      eyebrow: "Rol estratégico",
      title: "CEO",
      tagline: "Alinea visión, prioridades y responsables para mantener al equipo en una misma dirección.",
      style: { titleSize: 76, bodySize: 18, eyebrowSize: 10, align: "left", layout: "balanced" },
      components: [
        { id:"ceo1", type:"card", featured:true, kicker:"Apuesta principal", title:"Expansión controlada", text:"Crecer en un nuevo segmento sin distraer al equipo del producto principal.", style:{span:6,titleSize:20,bodySize:13,kickerSize:9,padding:20,radius:20,align:"left"} },
        { id:"ceo2", type:"metric", kicker:"Indicador", value:"3 / 4", note:"objetivos estratégicos en trayectoria", style:{span:6,valueSize:48,bodySize:11,kickerSize:9,padding:20,radius:20,align:"left"} },
        { id:"ceo3", type:"card", kicker:"Bloqueo", title:"Responsabilidades cruzadas", text:"Hay decisiones que todavía requieren demasiadas aprobaciones entre funciones.", style:{span:6,titleSize:20,bodySize:13,kickerSize:9,padding:20,radius:20,align:"left"} },
        { id:"ceo4", type:"card", kicker:"Siguiente movimiento", title:"Responsables únicos", text:"Asignar una persona claramente responsable por cada prioridad del trimestre.", style:{span:6,titleSize:20,bodySize:13,kickerSize:9,padding:20,radius:20,align:"left"} }
      ]
    },
    {
      id: "marketing",
      enabled: true,
      kind: "role",
      collaboration: { owner: "", updatedAt: "", source: "base" },
      navTitle: "Marketing",
      duration: 120,
      eyebrow: "Rol estratégico",
      title: "Marketing",
      tagline: "Convierte posicionamiento, contenido y adquisición en crecimiento medible y repetible.",
      style: { titleSize: 76, bodySize: 18, eyebrowSize: 10, align: "left", layout: "balanced" },
      components: [
        { id:"mkt1", type:"card", featured:true, kicker:"Campaña activa", title:"Historias de uso reales", text:"Mostrar casos concretos para reducir la distancia entre promesa, producto y resultado.", style:{span:6,titleSize:20,bodySize:13,kickerSize:9,padding:20,radius:20,align:"left"} },
        { id:"mkt2", type:"metric", kicker:"Indicador", value:"4.8%", note:"conversión de la campaña principal", style:{span:6,valueSize:48,bodySize:11,kickerSize:9,padding:20,radius:20,align:"left"} },
        { id:"mkt3", type:"card", kicker:"Oportunidad", title:"Contenido educativo", text:"Crear piezas cortas que respondan dudas frecuentes antes de que el usuario llegue a ventas.", style:{span:6,titleSize:20,bodySize:13,kickerSize:9,padding:20,radius:20,align:"left"} },
        { id:"mkt4", type:"card", kicker:"Siguiente movimiento", title:"Dos mensajes A/B", text:"Comparar beneficio funcional frente a beneficio económico durante la próxima semana.", style:{span:6,titleSize:20,bodySize:13,kickerSize:9,padding:20,radius:20,align:"left"} }
      ]
    },
    {
      id: "questions",
      enabled: true,
      kind: "questions",
      navTitle: "Preguntas grupales",
      duration: 180,
      eyebrow: "Cierre",
      title: "Preguntas grupales",
      subtitle: "3 minutos para conectar decisiones, dudas y próximos pasos.",
      prompts: ["¿Qué decisión necesita alineación?", "¿Qué riesgo merece atención?", "¿Qué sigue después de hoy?"],
      style: { titleSize: 86, bodySize: 17, eyebrowSize: 10, align: "center" },
      components: []
    }
  ]
};
