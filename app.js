(() => {
  'use strict';

  // Keep the same key so projects edited with v3 are migrated instead of lost.
  const STORAGE_KEY = 'talentboard.builder.v3';
  const $ = id => document.getElementById(id);
  const clone = value => JSON.parse(JSON.stringify(value));

  const DEFAULTS = window.TB_DEFAULT_DATA;
  const LOCAL_API = '/__tb_local__';
  const SYNC_CHANNEL = 'talentboard.local.sync';
  try { if ('scrollRestoration' in history) history.scrollRestoration = 'manual'; } catch (_) {}

  function normalizeMatrix(cells, rows, cols) {
    const source = Array.isArray(cells) ? cells : [];
    return Array.from({length:rows}, (_,r) => Array.from({length:cols}, (_,c) => String(source?.[r]?.[c] ?? (r === 0 ? `Columna ${c+1}` : ''))));
  }
  function normalizeColumns(items, count) {
    const source = Array.isArray(items) ? items : [];
    return Array.from({length:count}, (_,i) => ({title:String(source[i]?.title ?? `Columna ${i+1}`), text:String(source[i]?.text ?? '')}));
  }

  const LEGACY_DEMO_COMPONENT_IDS = new Set([
    'pm1','pm2','pm3','pm4','cto1','cto2','cto3','cto4','fin1','fin2','fin3','fin4','ceo1','ceo2','ceo3','ceo4','mkt1','mkt2','mkt3','mkt4'
  ]);
  function normalizeListBlocks(blocks) {
    const source = Array.isArray(blocks) ? blocks : [];
    return source.slice(0,10).map((block,index)=>({
      id: String(block?.id || `list-block-${index+1}`),
      title: String(block?.title ?? `Bloque ${index+1}`),
      items: Array.isArray(block?.items) ? block.items.map(item=>String(item)).filter(Boolean) : []
    }));
  }
  function canonicalRoleRaw(value='') { return String(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim(); }
  function defaultRoleForRaw(block={}) {
    const roles=(DEFAULTS.blocks||[]).filter(item=>item.kind==='role');
    return roles.find(item=>item.id===block.id)||roles.find(item=>canonicalRoleRaw(item.navTitle||item.title)===canonicalRoleRaw(block.navTitle||block.title))||null;
  }
  function defaultRoleComponents(block={}) {
    const base=defaultRoleForRaw(block);
    return Array.isArray(base?.components) ? clone(base.components) : [];
  }
  function normalizeComponent(component = {}) {
    const type = component.type || 'card';
    const defaultSpan = ['text','section','callout','image','table','columns','chart','divider','spacer'].includes(type) ? 12 : 6;
    const normalized = {
      ...component,
      id: component.id || `cmp-${Math.random().toString(36).slice(2)}`,
      type,
      style: {
        span: defaultSpan,
        align: 'left',
        padding: type === 'spacer' || type === 'divider' ? 0 : 20,
        radius: type === 'section' || type === 'divider' || type === 'spacer' ? 0 : 20,
        variant: 'default',
        ...(component.style || {})
      }
    };
    if (type === 'list') {
      normalized.listMode = component.listMode === 'blocks' ? 'blocks' : 'simple';
      normalized.items = Array.isArray(component.items) ? component.items.map(item=>String(item)).filter(Boolean) : [];
      normalized.blocks = normalizeListBlocks(component.blocks);
      if (normalized.listMode === 'blocks' && !normalized.blocks.length) {
        normalized.blocks = [
          {id:'list-block-1',title:'Técnicas',items:['Primer punto','Segundo punto']},
          {id:'list-block-2',title:'Gestión',items:['Primer punto','Segundo punto']},
          {id:'list-block-3',title:'Transversales',items:['Primer punto','Segundo punto']}
        ];
      }
      normalized.style.blocksPerRow = ['auto','2','3','4','5','6'].includes(String(normalized.style.blocksPerRow)) ? String(normalized.style.blocksPerRow) : 'auto';
      normalized.style.blockPresentation = ['dividers','cards','clean'].includes(normalized.style.blockPresentation) ? normalized.style.blockPresentation : 'dividers';
      normalized.style.blockGap = clampNumber(normalized.style.blockGap, 4, 40, 16);
    }
    if (type === 'table') {
      const rows = Math.round(clampNumber(component.rows, 1, 20, 3));
      const cols = Math.round(clampNumber(component.cols, 1, 10, 3));
      normalized.rows = rows; normalized.cols = cols; normalized.headerRow = component.headerRow !== false;
      normalized.cells = normalizeMatrix(component.cells, rows, cols);
      normalized.style.tableMode = ['auto','equal','custom'].includes(normalized.style.tableMode) ? normalized.style.tableMode : 'auto';
      normalized.style.tablePlacement = ['auto','panel','wide'].includes(normalized.style.tablePlacement) ? normalized.style.tablePlacement : 'auto';
      normalized.style.tableDensity = ['auto','compact','comfortable'].includes(normalized.style.tableDensity) ? normalized.style.tableDensity : 'auto';
      normalized.style.tableMaxHeight = clampNumber(normalized.style.tableMaxHeight, 160, 700, 360);
      normalized.style.stickyHeader = normalized.style.stickyHeader !== false;
      normalized.style.zebraRows = normalized.style.zebraRows !== false;
      normalized.style.columnRatios = Array.from({length:cols}, (_,i) => clampNumber(normalized.style.columnRatios?.[i], .5, 4, 1));
    }
    if (type === 'columns') {
      const count = Math.round(clampNumber(component.columnCount ?? component.columns?.length, 1, 6, 3));
      normalized.columnCount = count; normalized.columns = normalizeColumns(component.columns, count);
      normalized.style.columnMode = ['equal','custom','leftWide','rightWide'].includes(normalized.style.columnMode) ? normalized.style.columnMode : 'equal';
      normalized.style.columnRatios = Array.from({length:count}, (_,i) => clampNumber(normalized.style.columnRatios?.[i], .5, 4, 1));
    }
    if (type === 'chart') {
      normalized.chartType = ['smart','bar','hbar','line','area','donut'].includes(component.chartType) ? component.chartType : 'smart';
      normalized.seriesText = typeof component.seriesText === 'string' ? component.seriesText : 'Product Manager | 84\nCTO | 72\nAdministración y Finanzas | 66\nCEO | 78\nMarketing | 69';
      normalized.note = typeof component.note === 'string' ? component.note : '';
      normalized.style.chartHeight = clampNumber(normalized.style.chartHeight, 180, 560, 300);
      normalized.style.showLegend = normalized.style.showLegend !== false;
      normalized.style.showValues = normalized.style.showValues !== false;
      normalized.style.showSummary = normalized.style.showSummary !== false;
      normalized.style.showGrid = normalized.style.showGrid !== false;
      normalized.style.smoothLines = normalized.style.smoothLines !== false;
      normalized.style.donutHole = clampNumber(normalized.style.donutHole, 42, 82, 64);
      normalized.style.scaleMode = ['auto','fixed'].includes(normalized.style.scaleMode) ? normalized.style.scaleMode : 'auto';
      normalized.style.scaleMin = clampNumber(normalized.style.scaleMin, -1000000, 1000000, 0);
      normalized.style.scaleMax = clampNumber(normalized.style.scaleMax, -999999, 1000001, 100);
      if (normalized.style.scaleMax <= normalized.style.scaleMin) normalized.style.scaleMax = normalized.style.scaleMin + 1;
      normalized.style.tickStep = clampNumber(normalized.style.tickStep, 0.01, 1000000, 5);
      normalized.style.showScaleReference = normalized.style.showScaleReference === true;
      normalized.style.showTypeBadge = normalized.style.showTypeBadge !== false;
      normalized.chartBadgeText = component.chartBadgeText === null ? null : (typeof component.chartBadgeText === 'string' ? component.chartBadgeText : null);
    }
    return normalized;
  }
  function normalizeSlideNavigation(value={}) {
    const source=value&&typeof value==='object'?value:{};
    const safeTarget=value=>{const text=String(value||'auto');return ['auto','next-section','prev-section','next-block','prev-block','none'].includes(text)||text.startsWith('goto:')?text:'auto';};
    return {next:safeTarget(source.next),prev:safeTarget(source.prev)};
  }
  function normalizeSection(section={},index=0,fallbackComponents=[]) {
    const raw = Array.isArray(section.components) ? section.components : fallbackComponents;
    return {id:String(section.id||`section-${index+1}-${Math.random().toString(36).slice(2,7)}`),title:String(section.title??(index===0?'Principal':`Sección ${index+1}`)),navigation:normalizeSlideNavigation(section.navigation),components:raw.map(normalizeComponent)};
  }
  function repairRoleSections(block, rawSections=[], {restoreDefaults=false}={}) {
    const normalizedSections = (Array.isArray(rawSections) ? rawSections : []).map((section,index)=>normalizeSection(section,index));
    if (!restoreDefaults) return normalizedSections.slice(0,16);

    const base = defaultRoleComponents(block).map(normalizeComponent);
    if (!base.length) return normalizedSections.length ? normalizedSections.slice(0,16) : [normalizeSection({title:'Principal',components:[]},0)];

    const baseIds = new Set(base.map(component=>String(component.id||'')));
    const existingById = new Map();
    normalizedSections.forEach(section => (section.components||[]).forEach(component => {
      const id = String(component.id||'');
      if (baseIds.has(id) && !existingById.has(id)) existingById.set(id, component);
    }));
    const principalComponents = base.map(component => existingById.get(String(component.id||'')) || component);

    const sourcePrincipal = normalizedSections.find(section => (section.components||[]).some(component => baseIds.has(String(component.id||'')))) || normalizedSections[0] || null;
    const principal = {
      id: sourcePrincipal?.id || `section-principal-${Math.random().toString(36).slice(2,7)}`,
      title: 'Principal',
      components: principalComponents
    };

    const customSections = [];
    normalizedSections.forEach((section,index) => {
      const custom = (section.components||[]).filter(component => !baseIds.has(String(component.id||'')));
      if (!custom.length) return;
      let title = String(section.title || '').trim();
      if (!title || /^principal$/i.test(title)) title = customSections.length ? `Sección ${customSections.length + 2}` : 'Contenido';
      let id = section.id;
      if (id === principal.id) id = `section-content-${Math.random().toString(36).slice(2,7)}`;
      customSections.push({id,title,components:custom});
    });

    // Maximum: Principal + 7 custom sections. If an older project had more,
    // merge the overflow into the last custom section so no user content is lost.
    if (customSections.length > 15) {
      const merged = customSections[14];
      customSections.slice(15).forEach(section => {
        if (section.title && section.title !== merged.title) {
          merged.components.push(normalizeComponent({type:'section',title:section.title,text:'',style:{span:12,align:'left',padding:0,radius:0,variant:'transparent',titleSize:23,bodySize:12}}));
        }
        merged.components.push(...section.components);
      });
      customSections.splice(15);
    }
    return [principal, ...customSections];
  }
  function normalizePublicView(value={}, block={}) {
    const source = value && typeof value === 'object' ? value : {};
    const rawBox=source.headerBox&&typeof source.headerBox==='object'?source.headerBox:{};
    const hx=clampNumber(rawBox.x,0,92,4),hy=clampNumber(rawBox.y,0,90,5);
    const hw=clampNumber(rawBox.w,8,100-hx,42),hh=clampNumber(rawBox.h,8,100-hy,20);
    return {
      enabled: source.enabled !== false,
      preset: ['executive','impact','minimal'].includes(source.preset) ? source.preset : 'executive',
      presentationModel: ['flow','slides'].includes(source.presentationModel) ? source.presentationModel : 'flow',
      showHeader: source.showHeader !== false,
      showDescription: source.showDescription !== false,
      showRoleIndex: source.showRoleIndex !== undefined ? source.showRoleIndex !== false : block.showRoleIndex !== false,
      showSectionBar: source.showSectionBar !== false,
      showAgendaText: source.showAgendaText !== false,
      headerStyle: ['split','stacked','compact'].includes(source.headerStyle) ? source.headerStyle : 'split',
      headerBox:{x:hx,y:hy,w:hw,h:hh,z:Math.round(clampNumber(rawBox.z,0,50,20))},
      slideGrid:Math.round(clampNumber(source.slideGrid,1,10,2)),
      backgroundMode: ['inherit','solid','gradient'].includes(source.backgroundMode) ? source.backgroundMode : 'inherit',
      background: safeCssColor(source.background) || '#0f1f35',
      background2: safeCssColor(source.background2) || '#071220',
      accent: safeCssColor(source.accent),
      text: safeCssColor(source.text),
      stagePadding: clampNumber(source.stagePadding, 12, 84, 30),
      componentGap: clampNumber(source.componentGap, 4, 40, 12),
      contentMaxWidth: clampNumber(source.contentMaxWidth, 760, 1900, 1600)
    };
  }

  function normalizeBlock(block = {}, index = 0, {restoreDefaults=false}={}) {
    const kind = ['intro','role','questions'].includes(block.kind) ? block.kind : 'role';
    const defaultAlign = kind === 'role' ? 'left' : 'center';
    let sections=[];
    const existingSections = Array.isArray(block.sections) && block.sections.length ? block.sections : null;
    if (kind === 'role') {
      if (existingSections) {
        sections = repairRoleSections(block, existingSections, {restoreDefaults});
      } else {
        const direct = Array.isArray(block.components) ? block.components : [];
        sections = repairRoleSections(block, [{title:'Principal',components:direct}], {restoreDefaults});
      }
      if (!sections.length) sections=[normalizeSection({title:'Principal',components:[]},0)];
    } else {
      const sourceSections = existingSections || [{title:'Principal',components:Array.isArray(block.components)?block.components:[]}];
      sections = sourceSections.slice(0,16).map((section,sectionIndex)=>normalizeSection(section,sectionIndex));
      if(!sections.length) sections=[normalizeSection({title:'Principal',components:[]},0)];
    }
    return {
      ...block,
      id: block.id || `block-${index}-${Math.random().toString(36).slice(2,7)}`,
      enabled: block.enabled !== false,
      kind,
      duration: Math.max(1, Number(block.duration) || 120),
      navTitle: block.navTitle || block.title || `Bloque ${index + 1}`,
      title: block.title || block.navTitle || `Bloque ${index + 1}`,
      eyebrow: block.eyebrow || '',
      style: {titleSize: kind === 'role' ? ((block.title || '').length > 22 ? 62 : 76) : 86,bodySize: 17,eyebrowSize: 10,align: defaultAlign,layout: 'balanced',...(block.style || {})},
      collaboration: kind === 'role' ? {owner:'',updatedAt:'',source:'base',...(block.collaboration || {})} : (block.collaboration || undefined),
      publicView: normalizePublicView(block.publicView || {}, block),
      sections,
      components: undefined,
      media: undefined
    };
  }
  function normalizeData(input) {
    const source = input && typeof input === 'object' ? input : {};
    const restoreDefaults = Number(source.version || 0) < 14;
    return {
      ...clone(DEFAULTS),
      ...source,
      version: 20,
      brand: {...DEFAULTS.brand, ...(source.brand || {})},
      ui: {...DEFAULTS.ui, ...(source.ui || {})},
      theme: {...DEFAULTS.theme, ...(source.theme || {})},
      collaboration: {...(DEFAULTS.collaboration || {}), ...(source.collaboration || {})},
      presentation: {...(DEFAULTS.presentation || {}), ...(source.presentation || {})},
      blocks: (Array.isArray(source.blocks) && source.blocks.length ? source.blocks : DEFAULTS.blocks).map((block,index)=>normalizeBlock(block,index,{restoreDefaults}))
    };
  }
  function loadData() {
    try {
      const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      if (saved?.blocks?.length) return normalizeData(saved);
    } catch (_) {}
    return normalizeData(clone(DEFAULTS));
  }
  async function fetchWithTimeout(url,options={},timeout=1200){
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),timeout);
    try{return await fetch(url,{...options,signal:controller.signal,cache:'no-store'});}
    finally{clearTimeout(timer);}
  }
  async function loadLocalFileData(){
    try{
      const statusResponse=await fetchWithTimeout(`${LOCAL_API}/status`,{},900);
      if(!statusResponse.ok)return null;
      const status=await statusResponse.json();
      if(!status?.ok||!status.project_exists)return null;
      const response=await fetchWithTimeout(`${LOCAL_API}/project`,{},3000);
      if(!response.ok)return null;
      const project=await response.json();
      return project?.blocks?.length?normalizeData(project):null;
    }catch(_){return null;}
  }

  let data = loadData();
  let stages = [];
  let stageStarts = [];
  let totalSeconds = 0;
  let elapsed = 0;
  let isPaused = false;
  let lastFrame = performance.now();
  let lastStage = -1;
  let manualStageIndex = 0;
  let tickerRunning = false;
  let suppressScreenAnimationOnce = false;
  const sectionIndexByBlock = new Map();

  const brandMark = $('brandMark');
  const brandName = $('brandName');
  const brandSubtitle = $('brandSubtitle');
  const phaseMeta = $('phaseMeta');
  const phaseTitle = $('phaseTitle');
  const phaseSection = $('phaseSection');
  const stageTimer = $('stageTimer');
  const totalTimer = $('totalTimer');
  const agenda = $('agenda');
  const agendaLabel = $('agendaLabel');
  const agendaTotal = $('agendaTotal');
  const currentBlockLabel = $('currentBlockLabel');
  const totalTimeLabel = $('totalTimeLabel');
  const screenRoot = $('screenRoot');
  const pausedBadge = $('pausedBadge');
  const pauseBtn = $('pauseBtn');
  const restartBtn = $('restartBtn');
  const prevBtn = $('prevBtn');
  const nextBtn = $('nextBtn');
  const stageCounter = $('stageCounter');
  const progressLabel = $('progressLabel');
  const progressFill = $('progressFill');
  const fullscreenBtn = $('fullscreenBtn');
  const timerCluster = document.querySelector('.timer-cluster');
  const topActions = document.querySelector('.top-actions');
  const progressWrap = document.querySelector('.progress-wrap');
  const brandWrap = document.querySelector('.brand');
  const brandSubtitleNode = document.querySelector('.brand-copy span');
  const sessionMeta = document.querySelector('.session-meta');
  const sidebar = document.querySelector('.sidebar');
  const sidebarHeading = document.querySelector('.sidebar-heading');
  const presentationActions = document.querySelector('.presentation-actions');
  const navActions = document.querySelector('.nav-actions');
  const controlbar = document.querySelector('.controlbar');
  const topbar = document.querySelector('.topbar');

  function esc(value='') {
    return String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }
  function multiline(value='') {
    return esc(value).replace(/\r\n?/g,'\n').replace(/\n/g,'<br>');
  }
  function clampNumber(value, min, max, fallback) {
    const n = Number(value);
    return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
  }
  function safeAlign(value) { return ['left','center','right'].includes(value) ? value : 'left'; }
  function safeVariant(value) { return ['default','soft','accent','outline','transparent'].includes(value) ? value : 'default'; }
  function safeSpan(value) {
    const n = Math.round(Number(value));
    return Number.isFinite(n) ? Math.max(1, Math.min(12, n)) : 6;
  }
  function safeCssColor(value='') {
    const text = String(value || '').trim();
    return /^#[0-9a-f]{3,8}$/i.test(text) ? text : '';
  }
  function safeShadow(value='soft') { return ['none','soft','medium','strong'].includes(value) ? value : 'soft'; }
  function fontStack(value='inherit') {
    return ({inherit:'inherit',system:'Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif',serif:'Georgia,Cambria,"Times New Roman",serif',mono:'ui-monospace,SFMono-Regular,Consolas,"Liberation Mono",monospace',rounded:'ui-rounded,"Arial Rounded MT Bold",system-ui,sans-serif'})[value] || 'inherit';
  }
  function safeImageSource(src='') {
    const value = String(src).trim();
    if (!value) return '';
    if (/^(https?:|data:image\/|blob:)/i.test(value)) return value;
    return value; // allow relative local paths such as assets/photo.jpg
  }
  function chartPalette(index) { const palette = ['#72e6c6','#7fa6ff','#ffb86b','#ff7d9c','#9b8cff','#7ee787','#ffd166','#6ed3ff','#e38fff','#f97316']; return palette[index % palette.length]; }
  function chartNumber(raw) {
    const cleaned = String(raw ?? '').replace(/%/g,'').replace(/[^0-9,.-]/g,'').replace(/,(?=\d{1,2}$)/,'.').replace(/,/g,'');
    const value = Number.parseFloat(cleaned);
    return Number.isFinite(value) ? value : null;
  }
  function parseChartText(source='') {
    const lines = String(source).split(/\r?\n/).map(x => x.trim()).filter(Boolean);
    const points = lines.map((line, index) => {
      let parts = line.includes('|') ? line.split('|') : line.split('\t');
      if (parts.length < 2) parts = line.split(/\s*[;,]\s*/);
      const label = String(parts[0] ?? `Dato ${index + 1}`).trim() || `Dato ${index + 1}`;
      const value = chartNumber(parts[1]);
      if (value === null) return null;
      const color = String(parts[2] ?? '').trim();
      return {label, value, color: color || chartPalette(index)};
    }).filter(Boolean);
    return points.length ? points : [{label:'Dato 1', value:72, color:chartPalette(0)},{label:'Dato 2', value:58, color:chartPalette(1)},{label:'Dato 3', value:91, color:chartPalette(2)}];
  }
  function shortChartLabel(label, limit=12) { const text = String(label ?? ''); return text.length > limit ? `${text.slice(0, Math.max(4, limit - 1))}…` : text; }
  function chartKindLabel(type) { return ({smart:'Modo inteligente',bar:'Barras',hbar:'Barras horizontales',line:'Líneas',area:'Área',donut:'Donut'})[type] || type; }
  function looksChronological(labels=[]) {
    const normalized = labels.map(label => String(label).trim().toLowerCase());
    const monthTokens = ['ene','enero','feb','febrero','mar','marzo','abr','abril','may','mayo','jun','junio','jul','julio','ago','agosto','sep','sept','septiembre','oct','octubre','nov','noviembre','dic','diciembre','q1','q2','q3','q4'];
    const hits = normalized.filter(label => monthTokens.some(token => label.includes(token)) || /^20\d{2}$/.test(label) || /^\d+$/.test(label)).length;
    return hits >= Math.max(3, Math.ceil(normalized.length * .6));
  }
  function resolveChartType(component, points) {
    const requested = component.chartType || 'smart';
    if (requested !== 'smart') return requested;
    const labels = points.map(point => point.label);
    if (looksChronological(labels) && points.length >= 4) return 'line';
    if (points.length <= 5) return 'donut';
    if (labels.some(label => label.length > 14) || points.length > 6) return 'hbar';
    return 'bar';
  }
  function chartStats(points) {
    const values = points.map(point => point.value);
    const total = values.reduce((sum, value) => sum + value, 0);
    const average = points.length ? total / points.length : 0;
    const top = points.reduce((best, point) => !best || point.value > best.value ? point : best, null);
    return {total, average, top};
  }
  function formatChartValue(value) {
    if (!Number.isFinite(value)) return '0';
    const abs = Math.abs(value);
    if (abs >= 1000) return value.toLocaleString('es-SV', {maximumFractionDigits: 0});
    if (Math.round(value) !== value) return value.toLocaleString('es-SV', {maximumFractionDigits: 1});
    return value.toLocaleString('es-SV', {maximumFractionDigits: 0});
  }
  function chartScale(component, points) {
    const style = component.style || {};
    if (style.scaleMode === 'fixed') {
      const min = clampNumber(style.scaleMin, -1000000, 1000000, 0);
      let max = clampNumber(style.scaleMax, -999999, 1000001, 25);
      if (max <= min) max = min + 1;
      const requestedStep = clampNumber(style.tickStep, 0.01, 1000000, Math.max(1, (max - min) / 5));
      return {min, max, step: requestedStep, fixed: true};
    }
    const values = points.map(point => point.value).filter(Number.isFinite);
    const dataMin = Math.min(0, ...values);
    const dataMax = Math.max(1, ...values);
    const rough = Math.max(1, (dataMax - dataMin) / 5);
    const power = 10 ** Math.floor(Math.log10(rough));
    const normalized = rough / power;
    const nice = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
    const step = nice * power;
    const min = Math.min(0, Math.floor(dataMin / step) * step);
    const max = Math.max(step, Math.ceil(dataMax / step) * step);
    return {min, max, step, fixed: false};
  }
  function chartTicks(scale) {
    const ticks = [];
    const span = Math.max(0.000001, scale.max - scale.min);
    let step = Number(scale.step) || span / 5;
    if (step <= 0) step = span / 5;
    const maxTicks = 12;
    let value = scale.min;
    for (let i = 0; i < maxTicks && value <= scale.max + step * .001; i++, value += step) ticks.push(Math.min(value, scale.max));
    if (!ticks.length || Math.abs(ticks.at(-1) - scale.max) > step * .01) ticks.push(scale.max);
    return [...new Set(ticks.map(v => Number(v.toFixed(6))))];
  }
  function chartDisplayValue(value, options) {
    const base = formatChartValue(value);
    return options.scale.fixed && options.showScaleReference ? `${base} / ${formatChartValue(options.scale.max)}` : base;
  }
  function renderChartGrid(scale, x, y, w, h, orientation='vertical') {
    const ticks = chartTicks(scale);
    const span = Math.max(0.000001, scale.max - scale.min);
    if (orientation === 'horizontal') {
      return ticks.map(value => {
        const px = x + ((value - scale.min) / span) * w;
        return `<line x1="${px}" y1="${y}" x2="${px}" y2="${y+h}" class="chart-grid-line vertical"></line><text x="${px}" y="${y+h+24}" text-anchor="middle" class="chart-axis-label">${esc(formatChartValue(value))}</text>`;
      }).join('');
    }
    return ticks.map(value => {
      const py = y + h - ((value - scale.min) / span) * h;
      return `<line x1="${x}" y1="${py}" x2="${x+w}" y2="${py}" class="chart-grid-line"></line><text x="${x-10}" y="${py+4}" text-anchor="end" class="chart-axis-label">${esc(formatChartValue(value))}</text>`;
    }).join('');
  }
  function renderBarChart(points,options){const width=1000,height=420,margin={top:28,right:18,bottom:72,left:70};const plotW=width-margin.left-margin.right,plotH=height-margin.top-margin.bottom;const scale=options.scale,span=Math.max(.000001,scale.max-scale.min);const step=plotW/points.length,barW=Math.min(96,step*.6);const grid=options.showGrid?renderChartGrid(scale,margin.left,margin.top,plotW,plotH,'vertical'):'';const zeroY=margin.top+plotH-((Math.max(scale.min,Math.min(scale.max,0))-scale.min)/span)*plotH;const bars=points.map((point,index)=>{const x=margin.left+step*index+(step-barW)/2;const clamped=Math.max(scale.min,Math.min(scale.max,point.value));const valueY=margin.top+plotH-((clamped-scale.min)/span)*plotH;const y=Math.min(zeroY,valueY),h=Math.max(2,Math.abs(zeroY-valueY));const valueLabel=options.showValues?`<text x="${x+barW/2}" y="${Math.max(16,y-9)}" text-anchor="middle" class="chart-value-label">${esc(chartDisplayValue(point.value,options))}</text>`:'';return `${valueLabel}<rect x="${x}" y="${y}" width="${barW}" height="${h}" rx="18" ry="18" fill="${esc(point.color)}"></rect><text x="${x+barW/2}" y="${height-24}" text-anchor="middle" class="chart-axis-label">${esc(shortChartLabel(point.label,10))}</text>`;}).join('');return `<svg viewBox="0 0 ${width} ${height}" class="chart-svg" aria-hidden="true">${grid}<line x1="${margin.left}" y1="${zeroY}" x2="${margin.left+plotW}" y2="${zeroY}" class="chart-axis-line"></line>${bars}</svg>`;}
  function renderHorizontalChart(points,options){const width=1000,height=Math.max(330,points.length*58+82),margin={top:22,right:126,bottom:50,left:270};const plotW=width-margin.left-margin.right,plotH=height-margin.top-margin.bottom;const scale=options.scale,span=Math.max(.000001,scale.max-scale.min),step=plotH/points.length,barH=Math.min(36,step*.58);const grid=options.showGrid?renderChartGrid(scale,margin.left,margin.top,plotW,plotH,'horizontal'):'';const zeroX=margin.left+((Math.max(scale.min,Math.min(scale.max,0))-scale.min)/span)*plotW;const bars=points.map((point,index)=>{const y=margin.top+step*index+(step-barH)/2;const clamped=Math.max(scale.min,Math.min(scale.max,point.value));const valueX=margin.left+((clamped-scale.min)/span)*plotW;const x=Math.min(zeroX,valueX),w=Math.max(2,Math.abs(valueX-zeroX));const valueLabel=options.showValues?`<text x="${Math.min(width-8,Math.max(margin.left+8,valueX+10))}" y="${y+barH/2+5}" class="chart-value-label">${esc(chartDisplayValue(point.value,options))}</text>`:'';return `<text x="${margin.left-14}" y="${y+barH/2+5}" text-anchor="end" class="chart-axis-label chart-category-label">${esc(shortChartLabel(point.label,34))}</text><rect x="${x}" y="${y}" width="${w}" height="${barH}" rx="17" ry="17" fill="${esc(point.color)}"></rect>${valueLabel}`;}).join('');return `<svg viewBox="0 0 ${width} ${height}" class="chart-svg" aria-hidden="true">${grid}<line x1="${zeroX}" y1="${margin.top}" x2="${zeroX}" y2="${margin.top+plotH}" class="chart-axis-line"></line>${bars}</svg>`;}
  function renderLineChart(points,options,area=false){const width=1000,height=420,margin={top:28,right:24,bottom:72,left:70};const plotW=width-margin.left-margin.right,plotH=height-margin.top-margin.bottom;const scale=options.scale,span=Math.max(.000001,scale.max-scale.min);const coords=points.map((point,index)=>{const x=margin.left+(plotW*(points.length===1 ? .5 : index/(points.length-1)));const clamped=Math.max(scale.min,Math.min(scale.max,point.value));const y=margin.top+plotH-((clamped-scale.min)/span)*plotH;return{...point,x,y};});const grid=options.showGrid?renderChartGrid(scale,margin.left,margin.top,plotW,plotH,'vertical'):'';const baseline=margin.top+plotH-((Math.max(scale.min,Math.min(scale.max,0))-scale.min)/span)*plotH;const areaPath=coords.length?`M ${coords[0].x} ${baseline} L ${coords[0].x} ${coords[0].y} ${coords.slice(1).map(point=>`L ${point.x} ${point.y}`).join(' ')} L ${coords.at(-1).x} ${baseline} Z`:'';const dots=coords.map(point=>`${options.showValues?`<text x="${point.x}" y="${point.y-12}" text-anchor="middle" class="chart-value-label">${esc(chartDisplayValue(point.value,options))}</text>`:''}<circle cx="${point.x}" cy="${point.y}" r="6" fill="${esc(point.color)}" class="chart-dot"></circle>`).join('');const labels=coords.map(point=>`<text x="${point.x}" y="${height-24}" text-anchor="middle" class="chart-axis-label">${esc(shortChartLabel(point.label,10))}</text>`).join('');return `<svg viewBox="0 0 ${width} ${height}" class="chart-svg" aria-hidden="true">${grid}${area?`<path d="${areaPath}" class="chart-area-fill"></path>`:''}<path d="${coords.map((point,index)=>`${index===0?'M':'L'} ${point.x} ${point.y}`).join(' ')}" class="chart-line-path"></path>${dots}${labels}</svg>`;}
  function renderDonutChart(points,options,component){const total=Math.max(.0001,points.reduce((sum,point)=>sum+Math.max(0,point.value),0));const width=1000,height=420,cx=500,cy=180,radius=118,stroke=26+((82-clampNumber(component.style?.donutHole,42,82,64))*.72);const circumference=2*Math.PI*radius;let offset=0;const rings=points.map(point=>{const share=Math.max(0,point.value)/total;const dash=circumference*share;const circle=`<circle cx="${cx}" cy="${cy}" r="${radius}" fill="none" stroke="${esc(point.color)}" stroke-width="${stroke}" stroke-linecap="round" transform="rotate(-90 ${cx} ${cy})" stroke-dasharray="${dash} ${circumference-dash}" stroke-dashoffset="${-offset}"></circle>`;offset+=dash;return circle;}).join('');const center=`<text x="${cx}" y="${cy-6}" text-anchor="middle" class="chart-center-number">${esc(formatChartValue(total))}</text><text x="${cx}" y="${cy+20}" text-anchor="middle" class="chart-center-label">Total</text>`;return `<svg viewBox="0 0 ${width} ${height}" class="chart-svg donut" aria-hidden="true"><circle cx="${cx}" cy="${cy}" r="${radius}" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="${stroke}"></circle>${rings}${center}</svg>`;}
  function chartLegend(points,total,showValues){return `<div class="chart-legend">${points.map(point=>`<div class="chart-legend-item"><span class="swatch" style="background:${esc(point.color)}"></span><span class="label">${esc(point.label)}</span>${showValues?`<strong>${esc(formatChartValue(point.value))}</strong>`:''}${total>0?`<em>${esc(Math.round((point.value/total)*100))}%</em>`:''}</div>`).join('')}</div>`;}
  function chartSummary(stats){return `<div class="chart-summary"><div><span>Total</span><strong>${esc(formatChartValue(stats.total))}</strong></div><div><span>Promedio</span><strong>${esc(formatChartValue(stats.average))}</strong></div><div><span>Máximo</span><strong>${esc(stats.top?.label||'—')} · ${esc(formatChartValue(stats.top?.value||0))}</strong></div></div>`;}
  function chartBadgeLabel(component, actualType) {
    if (component.style?.showTypeBadge === false) return '';
    if (typeof component.chartBadgeText === 'string') return component.chartBadgeText.trim();
    return chartKindLabel(component.chartType === 'smart' ? actualType : component.chartType);
  }
  function chartHTML(component, cls, style) {
    const points = parseChartText(component.seriesText);
    const actualType = resolveChartType(component, points);
    const stats = chartStats(points);
    const scale = chartScale(component, points);
    const options = {showLegend: component.style?.showLegend !== false, showValues: component.style?.showValues !== false, showSummary: component.style?.showSummary !== false, showGrid: component.style?.showGrid !== false, smoothLines: component.style?.smoothLines !== false, showScaleReference: component.style?.showScaleReference === true, scale};
    const svg = actualType === 'hbar' ? renderHorizontalChart(points, options) : actualType === 'line' ? renderLineChart(points, options, false) : actualType === 'area' ? renderLineChart(points, options, true) : actualType === 'donut' ? renderDonutChart(points, options, component) : renderBarChart(points, options);
    cls.push(`chart-kind-${actualType}`);
    const badge = chartBadgeLabel(component, actualType);
    return `<article class="${cls.join(' ')}" style="${style}">${component.kicker ? `<div class="component-kicker">${esc(component.kicker)}</div>` : ''}<div class="chart-title-row${badge ? '' : ' no-type-badge'}">${component.title ? `<h3>${esc(component.title)}</h3>` : '<span></span>'}${badge ? `<span class="chart-type-chip">${esc(badge)}</span>` : ''}</div>${component.note ? `<p class="chart-note">${multiline(component.note)}</p>` : ''}<div class="chart-shell">${svg}</div>${options.showLegend ? chartLegend(points, stats.total, options.showValues) : ''}${options.showSummary ? chartSummary(stats) : ''}</article>`;
  }

  function presentationSettings() {
    const settings = data.presentation || {};
    const timerEnabled = settings.timerEnabled === true;
    return {
      timerEnabled,
      autoAdvance: timerEnabled && settings.autoAdvance === true,
      showDurations: settings.showDurations === true,
      showBrand: settings.showBrand !== false,
      showBrandSubtitle: settings.showBrandSubtitle !== false,
      showTopMeta: settings.showTopMeta !== false,
      showAgendaBar: settings.showAgendaBar !== false,
      showAgendaHeading: settings.showAgendaHeading !== false,
      agendaTextMode: ['full','numbers','dots'].includes(settings.agendaTextMode) ? settings.agendaTextMode : 'full',
      showFooterStatus: false,
      showFooterNav: settings.showFooterNav !== false,
      showFullscreenButton: settings.showFullscreenButton !== false,
      stageRadius: clampNumber(settings.stageRadius, 0, 48, 26),
      shellGap: clampNumber(settings.shellGap, 2, 24, 9),
      chromeOpacity: clampNumber(settings.chromeOpacity, 40, 100, 94)
    };
  }

  function applyPresentationMode() {
    const settings = presentationSettings();
    document.body.classList.toggle('timing-disabled', !settings.timerEnabled);
    document.body.classList.toggle('durations-hidden', !settings.showDurations);
    document.body.classList.toggle('auto-advance-disabled', !settings.autoAdvance);
    document.body.classList.toggle('brand-hidden', !settings.showBrand);
    document.body.classList.toggle('brand-subtitle-hidden', !settings.showBrandSubtitle);
    document.body.classList.toggle('top-meta-hidden', !settings.showTopMeta);
    document.body.classList.toggle('agenda-bar-hidden', !settings.showAgendaBar);
    document.body.classList.toggle('agenda-heading-hidden', !settings.showAgendaHeading);
    document.body.classList.toggle('footer-nav-hidden', !settings.showFooterNav);
    document.body.classList.toggle('fullscreen-hidden', !settings.showFullscreenButton);
    document.body.classList.remove('agenda-mode-full','agenda-mode-numbers','agenda-mode-dots');
    document.body.classList.add(`agenda-mode-${settings.agendaTextMode}`);
    document.documentElement.style.setProperty('--presentation-stage-radius', `${settings.stageRadius}px`);
    document.documentElement.style.setProperty('--presentation-shell-gap', `${settings.shellGap}px`);
    document.documentElement.style.setProperty('--presentation-chrome-opacity', `${(settings.chromeOpacity/100).toFixed(2)}`);
    if (brandWrap) brandWrap.hidden = !settings.showBrand;
    if (brandSubtitleNode) brandSubtitleNode.hidden = !settings.showBrandSubtitle;
    if (sessionMeta) sessionMeta.hidden = !settings.showTopMeta;
    if (sidebar) sidebar.hidden = !settings.showAgendaBar;
    if (sidebarHeading) sidebarHeading.hidden = !settings.showAgendaHeading;
    if (presentationActions) presentationActions.hidden = !settings.showFullscreenButton;
    if (navActions) navActions.hidden = !settings.showFooterNav;
    const hideTopbar = !settings.showBrand && !settings.showTopMeta && !settings.showFullscreenButton && !settings.timerEnabled;
    const hideControlbar = !settings.showFooterNav && !settings.timerEnabled;
    document.body.classList.toggle('topbar-hidden', hideTopbar);
    document.body.classList.toggle('controlbar-hidden', hideControlbar);
    document.body.classList.toggle('topbar-and-agenda-hidden', hideTopbar && !settings.showAgendaBar);
    if (topbar) topbar.hidden = hideTopbar;
    if (controlbar) controlbar.hidden = hideControlbar;
    if (timerCluster) timerCluster.hidden = !settings.timerEnabled;
    if (topActions) topActions.hidden = !settings.timerEnabled;
    if (progressWrap) progressWrap.hidden = !settings.timerEnabled;
    if (!settings.timerEnabled) {
      isPaused = false;
      pausedBadge.classList.remove('visible');
    }
  }

  function applyTheme() {
    const root = document.documentElement.style;
    const theme = data.theme || {};
    const map = {
      '--bg': theme.background,
      '--bg2': theme.background2,
      '--text': theme.text,
      '--muted': theme.muted,
      '--accent': theme.accent,
      '--accent2': theme.accent2,
      '--danger': theme.danger
    };
    Object.entries(map).forEach(([key,value]) => {
      if (typeof value === 'string' && value.trim()) root.setProperty(key, value.trim());
    });
  }

  function rebuildTiming() {
    stages = data.blocks.filter(block => block.enabled !== false);
    if (!stages.length) stages = [normalizeBlock({id:'empty',kind:'intro',navTitle:'Sin bloques',title:'No hay bloques activos',duration:60},0)];
    stageStarts = [];
    let cursor = 0;
    stages.forEach(stage => {
      stageStarts.push(cursor);
      cursor += Math.max(1, Number(stage.duration) || 1);
    });
    totalSeconds = cursor;
    manualStageIndex = Math.max(0, Math.min(stages.length - 1, manualStageIndex));
  }

  function formatTime(seconds) {
    const safe = Math.max(0, Math.ceil(seconds));
    const min = Math.floor(safe / 60);
    const sec = safe % 60;
    return `${String(min).padStart(2,'0')}:${String(sec).padStart(2,'0')}`;
  }
  function formatElapsed(seconds) {
    const safe = Math.max(0, Math.floor(seconds));
    const min = Math.floor(safe / 60);
    const sec = safe % 60;
    return `${String(min).padStart(2,'0')}:${String(sec).padStart(2,'0')}`;
  }
  function formatAdded(seconds) {
    const safe = Math.max(0, Math.floor(seconds));
    const min = Math.floor(safe / 60);
    const sec = safe % 60;
    return `+${min}:${String(sec).padStart(2,'0')}`;
  }
  function humanDuration(seconds) {
    const total = Math.max(0, Math.round(seconds));
    if (total % 60 === 0) {
      const minutes = total / 60;
      return `${minutes} ${minutes === 1 ? 'minuto' : 'minutos'}`;
    }
    return `${Math.floor(total/60)}:${String(total%60).padStart(2,'0')} min`;
  }

  function resolveStage(current) {
    for (let i = 0; i < stages.length; i++) {
      const start = stageStarts[i];
      const end = start + Number(stages[i].duration || 0);
      if (current < end || i === stages.length - 1) {
        return {index:i,start,end,stageElapsed:current-start,stageRemaining:end-current};
      }
    }
    const last = stages.length - 1;
    return {index:last,start:stageStarts[last],end:totalSeconds,stageElapsed:current-stageStarts[last],stageRemaining:totalSeconds-current};
  }

  function blockStyleVars(stage) {
    const style = stage.style || {};
    const view = normalizePublicView(stage.publicView || {}, stage);
    const vars = [];
    const title = clampNumber(style.titleSize, 20, 150, null);
    const body = clampNumber(style.bodySize, 9, 40, null);
    const eyebrow = clampNumber(style.eyebrowSize, 7, 24, null);
    if (title) vars.push(`--block-title-size:${title}px`);
    if (body) vars.push(`--block-body-size:${body}px`);
    if (eyebrow) vars.push(`--block-eyebrow-size:${eyebrow}px`);
    vars.push(`--block-align:${safeAlign(style.align)}`);
    vars.push(`--block-stage-pad:${view.stagePadding}px`);
    vars.push(`--block-component-gap:${view.componentGap}px`);
    vars.push(`--block-content-max:${view.contentMaxWidth}px`);
    if (view.accent) vars.push(`--block-accent:${view.accent}`);
    if (view.text) vars.push(`--block-text:${view.text}`);
    if (view.backgroundMode === 'solid') vars.push(`--block-stage-background:${view.background}`);
    else if (view.backgroundMode === 'gradient') vars.push(`--block-stage-background:linear-gradient(145deg,${view.background},${view.background2})`);
    vars.push(`--block-font:${fontStack(style.fontFamily || 'inherit')}`);
    vars.push(`--block-title-weight:${Math.round(clampNumber(style.titleWeight,400,950,950))}`);
    vars.push(`--block-body-line:${clampNumber(style.bodyLineHeight,1.1,2,1.5)}`);
    return vars.join(';');
  }

  function componentStyleVars(component) {
    const s = component.style || {};
    const span = safeSpan(s.span ?? (['text','section','callout','image','table','columns','chart','divider','spacer'].includes(component.type) ? 12 : 6));
    const vars = [`--cmp-span:${span}`];
    const requestedStart = Math.round(Number(s.columnStart));
    const columnStart = Number.isFinite(requestedStart) ? Math.max(1, Math.min(13 - span, requestedStart)) : null;
    vars.push(`--cmp-column-start:${columnStart || 'auto'}`);
    vars.push(`--cmp-opacity:${(clampNumber(s.opacity,0,100,100)/100).toFixed(2)}`);
    vars.push(`--cmp-rotate:${clampNumber(s.rotate,-12,12,0)}deg`);
    vars.push(`--cmp-scale:${(clampNumber(s.scale,70,130,100)/100).toFixed(3)}`);
    vars.push(`--cmp-x:${clampNumber(s.offsetX,-160,160,0)}px`);
    vars.push(`--cmp-y:${clampNumber(s.offsetY,-160,160,0)}px`);
    vars.push(`--cmp-z:${Math.round(clampNumber(s.zIndex,0,20,1))}`);
    const minHeight = clampNumber(s.minHeight,0,700,0); if (minHeight > 0) vars.push(`--cmp-min-height:${minHeight}px`);
    vars.push(`--cmp-margin-top:${clampNumber(s.marginTop,0,100,0)}px`);
    vars.push(`--cmp-margin-bottom:${clampNumber(s.marginBottom,0,100,0)}px`);
    vars.push(`--cmp-border-width:${clampNumber(s.borderWidth,0,8,1)}px`);
    vars.push(`--cmp-shadow-mode:${safeShadow(s.shadow)}`);
    const bg = safeCssColor(s.backgroundColor), border = safeCssColor(s.borderColor), text = safeCssColor(s.textColor), accent = safeCssColor(s.accentColor);
    if (bg) vars.push(`--cmp-custom-bg:${bg}`);
    if (border) vars.push(`--cmp-custom-border:${border}`);
    if (text) vars.push(`--cmp-custom-text:${text}`);
    if (accent) vars.push(`--cmp-custom-accent:${accent}`);
    vars.push(`--cmp-font:${fontStack(s.fontFamily || 'inherit')}`);
    vars.push(`--cmp-title-weight:${Math.round(clampNumber(s.titleWeight,400,950,800))}`);
    vars.push(`--cmp-body-line:${clampNumber(s.bodyLineHeight,1.1,2,1.5)}`);
    const map = [
      ['titleSize','--cmp-title-size',11,64],['chartHeight','--cmp-chart-height',180,560],
      ['bodySize','--cmp-body-size',8,36],
      ['kickerSize','--cmp-kicker-size',7,24],
      ['valueSize','--cmp-value-size',18,92],
      ['padding','--cmp-padding',0,60],
      ['radius','--cmp-radius',0,50],
      ['imageHeight','--cmp-image-height',80,620],
      ['tableFontSize','--cmp-table-font-size',8,28],
      ['cellPadding','--cmp-cell-padding',3,30],
      ['minCellWidth','--cmp-min-cell-width',40,280],
      ['tableMaxHeight','--cmp-table-max-height',160,700],
      ['columnGap','--cmp-column-gap',0,50],
      ['columnMinHeight','--cmp-column-min-height',40,360],
      ['columnTitleSize','--cmp-column-title-size',9,36],
      ['blockGap','--cmp-list-block-gap',4,40]
    ];
    map.forEach(([prop,css,min,max]) => {
      const n = clampNumber(s[prop], min, max, null);
      if (n !== null) vars.push(`${css}:${n}px`);
    });
    if (component.type === 'table') {
      const cols = Math.round(clampNumber(component.cols, 1, 10, 3));
      const density = ['auto','compact','comfortable'].includes(s.tableDensity) ? s.tableDensity : 'auto';
      const requestedFont = clampNumber(s.tableFontSize, 8, 28, 12);
      const requestedPadding = clampNumber(s.cellPadding, 3, 30, 11);
      const autoScale = cols >= 9 ? .9 : cols >= 7 ? .94 : cols >= 5 ? .97 : 1;
      const densityScale = density === 'compact' ? .82 : density === 'comfortable' ? 1.08 : autoScale;
      vars.push(`--cmp-table-adaptive-font:${Math.max(8, requestedFont * densityScale).toFixed(2)}px`);
      vars.push(`--cmp-table-adaptive-padding:${Math.max(4, requestedPadding * densityScale).toFixed(2)}px`);
    }
    vars.push(`--cmp-align:${safeAlign(s.align)}`);
    const fit = ['cover','contain','fill'].includes(s.imageFit) ? s.imageFit : 'cover';
    vars.push(`--cmp-image-fit:${fit}`);
    return vars.join(';');
  }

  function weightedColumns(count, mode, ratios=[]) {
    if (mode === 'leftWide' && count > 1) return ['2fr', ...Array(count-1).fill('1fr')].join(' ');
    if (mode === 'rightWide' && count > 1) return [...Array(count-1).fill('1fr'), '2fr'].join(' ');
    if (mode === 'custom') return Array.from({length:count}, (_,i) => `${clampNumber(ratios[i], .5, 4, 1)}fr`).join(' ');
    return `repeat(${count},minmax(0,1fr))`;
  }

  function defaultSlideBox(component,index=0,total=1) {
    const type=component?.type||'card';
    if(total<=1){const y=['table','chart','image'].includes(type)?25:31;const h=['table','chart','image'].includes(type)?68:54;return{x:4,y,w:92,h};}
    if(total===2)return{x:index===0?4:52,y:27,w:44,h:62};
    if(total===3)return{x:4+index*32,y:29,w:29,h:58};
    if(total===4)return{x:index%2===0?4:52,y:index<2?24:57,w:44,h:29};
    const cols=3,row=Math.floor(index/cols),col=index%cols;return{x:3+col*32.2,y:23+row*26.5,w:30,h:23.5};
  }
  function resolvedSlideBox(component,index,total){const fallback=defaultSlideBox(component,index,total),s=component?.style||{};const x=clampNumber(s.slideX,0,96,fallback.x),y=clampNumber(s.slideY,0,94,fallback.y);return{x,y,w:clampNumber(s.slideW,4,100-x,fallback.w),h:clampNumber(s.slideH,4,100-y,fallback.h)};}
  function slideComponentVars(component,index,total){const box=resolvedSlideBox(component,index,total);return `--slide-x:${box.x}%;--slide-y:${box.y}%;--slide-w:${box.w}%;--slide-h:${box.h}%;`;}
  function slideHeaderVars(view){const box=view.headerBox||{x:4,y:5,w:42,h:20,z:20};return `--slide-header-x:${box.x}%;--slide-header-y:${box.y}%;--slide-header-w:${box.w}%;--slide-header-h:${box.h}%;--slide-header-z:${box.z};`;}

  function tableHTML(component, cls, style) {
    const rows = Math.round(clampNumber(component.rows,1,20,3));
    const cols = Math.round(clampNumber(component.cols,1,10,3));
    const cells = normalizeMatrix(component.cells, rows, cols);
    const mode = ['auto','equal','custom'].includes(component.style?.tableMode) ? component.style.tableMode : 'auto';
    const placement = ['auto','panel','wide'].includes(component.style?.tablePlacement) ? component.style.tablePlacement : 'auto';
    const density = ['auto','compact','comfortable'].includes(component.style?.tableDensity) ? component.style.tableDensity : 'auto';
    const sticky = component.style?.stickyHeader !== false;
    const zebra = component.style?.zebraRows !== false;
    let colgroup = '';
    if (mode !== 'auto') {
      const weights = mode === 'equal' ? Array(cols).fill(1) : Array.from({length:cols}, (_,i) => clampNumber(component.style?.columnRatios?.[i], .5, 4, 1));
      const total = weights.reduce((a,b)=>a+b,0) || 1;
      colgroup = `<colgroup>${weights.map(w=>`<col style="width:${((w/total)*100).toFixed(3)}%">`).join('')}</colgroup>`;
    }
    const hasHeader = component.headerRow !== false && rows > 0;
    const header = hasHeader
      ? `<thead><tr>${cells[0].map(cell=>`<th scope="col">${esc(cell).replace(/\n/g,'<br>')}</th>`).join('')}</tr></thead>`
      : '';
    const dataRows = hasHeader ? cells.slice(1) : cells;
    const body = dataRows.map(row=>`<tr>${row.map(cell=>`<td>${esc(cell).replace(/\n/g,'<br>')}</td>`).join('')}</tr>`).join('');
    const tableClasses = [`table-mode-${mode}`, cols >= 6 ? 'table-many-cols' : '', cols >= 9 ? 'table-very-wide' : '', sticky && hasHeader ? 'sticky-header' : '', zebra ? 'zebra-rows' : '', `table-density-${density}`].filter(Boolean);
    cls.push(...tableClasses);
    return `<article class="${cls.join(' ')}" data-table-cols="${cols}" data-table-placement="${placement}" style="${style}">${component.kicker?`<div class="component-kicker">${esc(component.kicker)}</div>`:''}${component.title?`<h3>${esc(component.title)}</h3>`:''}<div class="table-scroll"><table>${colgroup}${header}<tbody>${body}</tbody></table></div></article>`;
  }

  function isStageWideTable(component) {
    if (component?.type !== 'table') return false;
    const placement = ['auto','panel','wide'].includes(component.style?.tablePlacement) ? component.style.tablePlacement : 'auto';
    if (placement === 'wide') return true;
    if (placement === 'panel') return false;
    return Number(component.cols || 0) >= 7;
  }

  function columnsHTML(component, cls, style) {
    const count = Math.round(clampNumber(component.columnCount ?? component.columns?.length,1,6,3));
    const items = normalizeColumns(component.columns, count);
    const mode = ['equal','custom','leftWide','rightWide'].includes(component.style?.columnMode) ? component.style.columnMode : 'equal';
    const template = weightedColumns(count, mode, component.style?.columnRatios || []);
    return `<article class="${cls.join(' ')}" style="${style}">${component.kicker?`<div class="component-kicker">${esc(component.kicker)}</div>`:''}${component.title?`<h3>${esc(component.title)}</h3>`:''}<div class="word-columns" style="grid-template-columns:${template}">${items.map((item,i)=>`<section class="word-column"><h4>${esc(item.title || `Columna ${i+1}`)}</h4><p>${multiline(item.text || '')}</p></section>`).join('')}</div></article>`;
  }


  function listBlocksHTML(component, cls, style) {
    const blocks = normalizeListBlocks(component.blocks);
    const rawPerRow = String(component.style?.blocksPerRow || 'auto');
    const autoCols = Math.max(1, Math.min(4, blocks.length || 1));
    const cols = rawPerRow === 'auto' ? autoCols : Math.max(1, Math.min(6, Number(rawPerRow) || autoCols));
    const presentation = ['dividers','cards','clean'].includes(component.style?.blockPresentation) ? component.style.blockPresentation : 'dividers';
    cls.push('list-blocks-mode', `list-blocks-${presentation}`);
    const content = blocks.map((block,index)=>`<section class="list-block" data-list-block="${index+1}"><h4>${esc(block.title || `Bloque ${index+1}`)}</h4><ul>${(block.items||[]).map(item=>`<li>${esc(item)}</li>`).join('')}</ul></section>`).join('');
    return `<article class="${cls.join(' ')}" style="${style};--cmp-list-block-cols:${cols}"><div class="component-kicker">${esc(component.kicker || 'Lista')}</div><h3>${esc(component.title)}</h3><div class="list-block-grid">${content}</div></article>`;
  }

  function sectionState(stage) {
    const sections = Array.isArray(stage.sections) && stage.sections.length ? stage.sections : [{id:'main',title:'Principal',components:[]}];
    const stored = sectionIndexByBlock.get(stage.id) ?? 0;
    const index = Math.max(0, Math.min(sections.length - 1, stored));
    sectionIndexByBlock.set(stage.id, index);
    return {sections, index, section: sections[index]};
  }
  function sectionNavHTML(stage, index) {
    const sections = stage.sections || [];
    if (sections.length <= 1) return '';
    return `<nav class="block-section-nav" aria-label="Secciones de ${esc(stage.navTitle || stage.title)}">${sections.map((section, sectionIndex) => `<button type="button" class="block-section-tab${sectionIndex === index ? ' active' : ''}" data-section-index="${sectionIndex}" ${sectionIndex === index ? 'aria-current="true"' : ''}><span>${String(sectionIndex + 1).padStart(2,'0')}</span><strong>${esc(section.title || `Sección ${sectionIndex + 1}`)}</strong></button>`).join('')}<div class="block-section-arrows"><button type="button" data-section-prev aria-label="Sección anterior">←</button><button type="button" data-section-next aria-label="Sección siguiente">→</button></div></nav>`;
  }

  function audienceSectionClass(components=[]) {
    const list = Array.isArray(components) ? components : [];
    const hasData = list.some(component => ['table','chart'].includes(component.type));
    const hasVisual = list.some(component => ['image','chart'].includes(component.type));
    const hasWideList = list.some(component => component.type === 'list' && component.listMode === 'blocks');
    const density = list.length <= 1 ? 'section-single' : list.length <= 4 ? 'section-spacious' : 'section-dense';
    return [density, hasData ? 'section-has-data' : '', hasVisual ? 'section-has-visual' : '', hasWideList ? 'section-has-block-list' : ''].filter(Boolean).join(' ');
  }

  function componentHTML(component, context={}) {
    const cls = ['component', `${component.type || 'card'}-component`, `variant-${safeVariant(component.style?.variant)}`];
    if (component.featured) cls.push('featured');
    if (safeCssColor(component.style?.backgroundColor)) cls.push('custom-bg');
    if (safeCssColor(component.style?.borderColor)) cls.push('custom-border');
    if (safeCssColor(component.style?.textColor)) cls.push('custom-text');
    if (safeCssColor(component.style?.accentColor)) cls.push('custom-accent');
    if (Number(component.style?.minHeight) > 0) cls.push('custom-min-height');
    if (component.style?.forceGrid === true) cls.push('manual-grid');
    cls.push(`shadow-${safeShadow(component.style?.shadow)}`);
    if(context.slide) cls.push('slide-component');
    const style = componentStyleVars(component) + (context.slide ? `;${slideComponentVars(component,context.index||0,context.total||1)}` : '');

    switch (component.type) {
      case 'metric':
        return `<article class="${cls.join(' ')}" style="${style}"><div class="component-kicker">${esc(component.kicker)}</div><div class="metric-value">${esc(component.value)}</div><div class="metric-note">${multiline(component.note)}</div></article>`;
      case 'text':
        return `<article class="${cls.join(' ')}" style="${style}"><div class="component-kicker">${esc(component.kicker || 'Nota')}</div><h3>${esc(component.title)}</h3><p>${multiline(component.text)}</p></article>`;
      case 'list': {
        if (component.listMode === 'blocks') return listBlocksHTML(component, cls, style);
        const items = Array.isArray(component.items) ? component.items : [];
        return `<article class="${cls.join(' ')}" style="${style}"><div class="component-kicker">${esc(component.kicker || 'Lista')}</div><h3>${esc(component.title)}</h3><ul>${items.map(x=>`<li>${esc(x)}</li>`).join('')}</ul></article>`;
      }
      case 'table':
        return tableHTML(component, cls, style);
      case 'columns':
        return columnsHTML(component, cls, style);
      case 'chart':
        return chartHTML(component, cls, style);
      case 'section':
        return `<div class="${cls.join(' ')}" style="${style}"><h3>${esc(component.title)}</h3>${component.text ? `<p>${multiline(component.text)}</p>` : ''}</div>`;
      case 'callout':
        return `<article class="${cls.join(' ')}" style="${style}"><div class="component-kicker">${esc(component.kicker || 'Destacado')}</div><h3>${esc(component.title)}</h3><p>${multiline(component.text)}</p></article>`;
      case 'image': {
        const src = safeImageSource(component.src);
        return `<figure class="${cls.join(' ')}" style="${style}">${src ? `<img src="${esc(src)}" alt="${esc(component.alt || '')}" loading="lazy">` : `<div class="image-placeholder">Imagen</div>`}${component.caption ? `<figcaption>${multiline(component.caption)}</figcaption>` : ''}</figure>`;
      }
      case 'divider':
        return `<div class="${cls.join(' ')}" style="${style}" aria-hidden="true"><span></span></div>`;
      case 'spacer':
        return `<div class="${cls.join(' ')} spacer-${esc(component.size || 'medium')}" style="${style}" aria-hidden="true"></div>`;
      case 'card':
      default:
        return `<article class="${cls.join(' ')}" style="${style}"><div class="component-kicker">${esc(component.kicker)}</div><h3>${esc(component.title)}</h3><p>${multiline(component.text)}</p></article>`;
    }
  }


  function renderScreen(stage, index) {
    const style = blockStyleVars(stage);
    const {sections, index:sectionIndex, section} = sectionState(stage);
    const activeComponents = Array.isArray(section.components) ? section.components : [];
    const sectionClass = audienceSectionClass(activeComponents);
    const componentGrid = activeComponents.length ? `<div class="extra-grid ${sectionClass}">${activeComponents.map(componentHTML).join('')}</div>` : '';
    const sectionNav = sectionNavHTML(stage, sectionIndex);
    const sectionName = section?.title || `Sección ${sectionIndex + 1}`;

    if (stage.kind === 'intro') {
      const eyebrow = stage.eyebrow ? `<div class="eyebrow-center">${esc(stage.eyebrow)}</div>` : '';
      return `<section class="screen intro-screen${sections.length > 1 ? ' has-block-sections' : ''}" style="${style}"><div class="intro-wrap"><div class="audience-hero-glow" aria-hidden="true"></div>${eyebrow}<h1>${esc(stage.title)}</h1>${stage.subtitle ? `<p>${multiline(stage.subtitle)}</p>` : ''}<div class="intro-line"></div>${sectionNav}${componentGrid}</div></section>`;
    }

    if (stage.kind === 'questions') {
      const prompts = Array.isArray(stage.prompts) ? stage.prompts : [];
      const addedTime = presentationSettings().timerEnabled && presentationSettings().autoAdvance
        ? `<div id="addedTime" class="added-time"><span>${esc(data.ui?.progressAdded || 'Tiempo añadido')}</span><strong id="addedTimeValue">+0:00</strong></div>`
        : '';
      const eyebrow = stage.eyebrow ? `<div class="eyebrow-center">${esc(stage.eyebrow)}</div>` : '';
      return `<section class="screen questions-screen${sections.length > 1 ? ' has-block-sections' : ''}" style="${style}"><div class="questions-wrap"><div class="audience-hero-glow" aria-hidden="true"></div>${eyebrow}<h2>${esc(stage.title)}</h2><p class="subtitle">${multiline(stage.subtitle || '')}</p><div class="prompt-row">${prompts.map(p=>`<span class="prompt">${esc(p)}</span>`).join('')}</div>${sectionNav}${componentGrid}${addedTime}</div></section>`;
    }

    const roleNumber = stages.filter((s,i)=>s.kind==='role' && i<=index).length;
    const roleTotal = stages.filter(s=>s.kind==='role').length;
    const layout = ['balanced','content','title'].includes(stage.style?.layout) ? stage.style.layout : 'balanced';
    const wideComponents = activeComponents.filter(isStageWideTable);
    const panelComponents = activeComponents.filter(component => !isStageWideTable(component));
    const wideGrid = wideComponents.length ? `<div class="stage-wide-grid ${audienceSectionClass(wideComponents)}">${wideComponents.map(componentHTML).join('')}</div>` : '';
    const panelGrid = panelComponents.length ? `<div class="components-grid ${audienceSectionClass(panelComponents)}">${panelComponents.map(componentHTML).join('')}</div>` : `<div class="components-grid empty-components"><div class="empty-section-message">Esta sección todavía no tiene contenido.</div></div>`;
    const view = normalizePublicView(stage.publicView || {}, stage);
    const eyebrow = stage.eyebrow ? `<div class="eyebrow">${esc(stage.eyebrow)}</div>` : '';
    const sectionMeta = sections.length > 1 ? `<div class="role-section-meta"><span>${view.presentationModel==='slides'?'Diapositiva':'Sección'} ${String(sectionIndex + 1).padStart(2,'0')}</span><strong>${esc(sectionName)}</strong></div>` : '';
    const roleIndex = view.showRoleIndex ? `<div class="role-index"><strong>${String(roleNumber).padStart(2,'0')}</strong><span>/ ${String(roleTotal).padStart(2,'0')} ${esc(data.ui?.rolesLabel || 'roles')}</span></div>` : '';
    const roleAlign = safeAlign(stage.style?.align);
    if(view.presentationModel==='slides'){
      const slideHeader=view.showHeader?`<header class="role-identity slide-role-header" style="${slideHeaderVars(view)}">${eyebrow}<h2 class="role-title">${esc(stage.title)}</h2>${view.showDescription?`<p class="role-tagline">${multiline(stage.tagline||'')}</p>`:''}${sectionMeta}${roleIndex}</header>`:'';
      const slideNav=view.showSectionBar?`<div class="slide-nav-wrap">${sectionNav}</div>`:'';
      const slideContent=activeComponents.length?activeComponents.map((component,componentIndex)=>componentHTML(component,{slide:true,index:componentIndex,total:activeComponents.length})).join(''):`<div class="slide-empty-message">Esta diapositiva todavía no tiene contenido.</div>`;
      return `<section class="screen role-screen role-align-${roleAlign} presentation-slides presentation-${view.enabled?'audience':'personal'} public-preset-${view.preset}${view.showHeader?'':' role-header-hidden'}" style="${style}"><div class="slide-canvas">${slideHeader}${slideNav}<div class="slide-components">${slideContent}</div></div></section>`;
    }
    const header = view.showHeader ? `<header class="role-identity">${eyebrow}<h2 class="role-title">${esc(stage.title)}</h2>${view.showDescription ? `<p class="role-tagline">${multiline(stage.tagline || '')}</p>` : ''}${sectionMeta}${roleIndex}</header>` : '';
    const visibleSectionNav = view.showSectionBar ? sectionNav : '';
    return `<section class="screen role-screen role-align-${roleAlign} layout-${layout} presentation-${view.enabled ? 'audience' : 'personal'} public-preset-${view.preset} header-${view.headerStyle} ${sectionClass}${wideComponents.length ? ' has-stage-wide' : ''}${sections.length > 1 ? ' has-block-sections' : ''}${view.showHeader ? '' : ' role-header-hidden'}" style="${style}">${header}<div class="role-section-content">${visibleSectionNav}${panelGrid}</div>${wideGrid}</section>`;
  }

  function resetPresentationScrollNow() {
    const selectors=['.screen','.role-section-content','.components-grid','.stage-wide-grid','.table-scroll','.extra-grid'];
    const stageNode=$('stage');
    const nodes=[stageNode,screenRoot,...selectors.flatMap(selector=>Array.from(screenRoot.querySelectorAll(selector)))];
    const unique=[...new Set(nodes.filter(Boolean))];
    unique.forEach(node=>{
      try{node.scrollTo({top:0,left:0,behavior:'auto'});}catch(_){node.scrollTop=0;node.scrollLeft=0;}
      node.scrollTop=0;node.scrollLeft=0;
    });
  }
  function schedulePresentationScrollReset() {
    resetPresentationScrollNow();
    requestAnimationFrame(()=>{
      resetPresentationScrollNow();
      requestAnimationFrame(resetPresentationScrollNow);
    });
  }

  function switchSection(stage, target) {
    if (!stage) return;
    const info = sectionState(stage);
    const nextIndex = Math.max(0, Math.min(info.sections.length - 1, Number(target)));
    if (nextIndex === info.index) return;
    sectionIndexByBlock.set(stage.id, nextIndex);
    suppressScreenAnimationOnce = true;
    lastStage = -1;
    render();
    schedulePresentationScrollReset();
  }

  function navigateSection(delta) {
    const stage = stages[currentStageIndex()];
    if (!stage) return false;
    const info = sectionState(stage);
    if (info.sections.length <= 1) return false;
    const target = info.index + delta;
    if (target < 0 || target >= info.sections.length) return false;
    switchSection(stage, target);
    return true;
  }

  function bindScreenInteractions(stage) {
    const info = sectionState(stage);
    screenRoot.querySelectorAll('[data-section-index]').forEach(button => button.addEventListener('click', () => switchSection(stage, Number(button.dataset.sectionIndex))));
    const prev = screenRoot.querySelector('[data-section-prev]');
    const next = screenRoot.querySelector('[data-section-next]');
    if (prev) { prev.disabled = info.index <= 0; prev.addEventListener('click', () => switchSection(stage, info.index - 1)); }
    if (next) { next.disabled = info.index >= info.sections.length - 1; next.addEventListener('click', () => switchSection(stage, info.index + 1)); }
  }

  function automaticPresentationRoute(direction=1) {
    const stageIndex=currentStageIndex(),stage=stages[stageIndex];if(!stage)return null;const info=sectionState(stage);
    // El recorrido interno automático pertenece al modelo Diapositivas. En modo Flujo
    // conservamos el comportamiento histórico: Anterior/Siguiente cambia de bloque.
    const view=normalizePublicView(stage.publicView||{},stage);
    const traverseSections=stage.kind==='role'&&view.presentationModel==='slides';
    if(direction>0){
      if(traverseSections&&info.index<info.sections.length-1)return{stageIndex,sectionIndex:info.index+1};
      if(stageIndex<stages.length-1)return{stageIndex:stageIndex+1,sectionIndex:0};
    }else{
      if(traverseSections&&info.index>0)return{stageIndex,sectionIndex:info.index-1};
      if(stageIndex>0){
        const previous=stages[stageIndex-1];
        const previousView=normalizePublicView(previous.publicView||{},previous);
        const previousIndex=previous.kind==='role'&&previousView.presentationModel==='slides'?Math.max(0,(previous.sections?.length||1)-1):0;
        return{stageIndex:stageIndex-1,sectionIndex:previousIndex};
      }
    }
    return null;
  }
  function routeFromNavigationSpec(spec,direction=1){
    const value=String(spec||'auto');if(value==='auto')return automaticPresentationRoute(direction);if(value==='none')return null;const stageIndex=currentStageIndex();
    if(value==='next-section'){const info=sectionState(stages[stageIndex]);return info.index<info.sections.length-1?{stageIndex,sectionIndex:info.index+1}:null;}
    if(value==='prev-section'){const info=sectionState(stages[stageIndex]);return info.index>0?{stageIndex,sectionIndex:info.index-1}:null;}
    if(value==='next-block')return stageIndex<stages.length-1?{stageIndex:stageIndex+1,sectionIndex:0}:null;
    if(value==='prev-block'){if(stageIndex<=0)return null;const previous=stages[stageIndex-1];return{stageIndex:stageIndex-1,sectionIndex:Math.max(0,(previous.sections?.length||1)-1)};}
    if(value.startsWith('goto:')){const [,blockId,sectionId]=value.split(':');const targetStage=stages.findIndex(stage=>stage.id===blockId);if(targetStage<0)return automaticPresentationRoute(direction);const targetSections=stages[targetStage].sections||[];const found=targetSections.findIndex(section=>section.id===sectionId);return{stageIndex:targetStage,sectionIndex:found>=0?found:0};}
    return automaticPresentationRoute(direction);
  }
  function currentPresentationRoute(direction=1){const stage=stages[currentStageIndex()];if(!stage)return null;const info=sectionState(stage),navigation=normalizeSlideNavigation(info.section?.navigation);return routeFromNavigationSpec(direction>0?navigation.next:navigation.prev,direction);}
  function goToPresentationRoute(route){if(!route)return false;const targetStage=Math.max(0,Math.min(stages.length-1,Number(route.stageIndex)||0));jumpToStage(targetStage,Math.max(0,Number(route.sectionIndex)||0));return true;}
  function navigatePresentation(direction=1){return goToPresentationRoute(currentPresentationRoute(direction));}

  function buildAgenda() {

    agenda.innerHTML = '';
    const settings = presentationSettings();
    stages.forEach((stage,index) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'agenda-btn';
      button.setAttribute('aria-label', stage.navTitle || stage.title || `Bloque ${index+1}`);
      const view = normalizePublicView(stage.publicView || {}, stage);
      const durationMarkup = settings.showDurations ? `<span class="agenda-time">${formatTime(stage.duration)}</span>` : '';
      const showName = settings.agendaTextMode === 'full' && view.showAgendaText;
      if (settings.agendaTextMode === 'dots') button.innerHTML = `<span class="agenda-dot" aria-hidden="true"></span>`;
      else button.innerHTML = `<span class="agenda-num">${String(index+1).padStart(2,'0')}</span>${showName ? `<span class="agenda-name">${esc(stage.navTitle || stage.title)}</span>` : ''}${durationMarkup}`;
      button.addEventListener('click', () => jumpToStage(index));
      agenda.appendChild(button);
    });
  }

  function showStage(index) {
    if (index !== lastStage) {
      screenRoot.innerHTML = renderScreen(stages[index], index);
      if (suppressScreenAnimationOnce) {
        screenRoot.querySelector('.screen')?.classList.add('no-screen-animation');
        suppressScreenAnimationOnce = false;
      }
      bindScreenInteractions(stages[index]);
      lastStage = index;
      schedulePresentationScrollReset();
    }
    const stage = stages[index];
    const currentView = normalizePublicView(stage.publicView || {}, stage);
    document.body.classList.toggle('current-role-personal', stage.kind === 'role' && !currentView.enabled);
    document.body.classList.toggle('current-role-public', stage.kind === 'role' && currentView.enabled);
    document.body.dataset.publicPreset = currentView.preset;
    const sectionInfo = sectionState(stage);
    const sectionTitle = sectionInfo.section?.title || `Sección ${sectionInfo.index + 1}`;
    phaseMeta.textContent = `${data.ui?.blockLabel || 'Bloque'} ${index+1} de ${stages.length}`;
    phaseTitle.textContent = stage.navTitle || stage.title;
    if (phaseSection) phaseSection.textContent = sectionInfo.sections.length > 1 ? `${sectionTitle} · ${sectionInfo.index + 1}/${sectionInfo.sections.length}` : '';
    document.body.dataset.stageKind = stage.kind || 'role';
    document.body.dataset.stageIndex = String(index + 1);
    [...agenda.children].forEach((button,i)=>button.classList.toggle('active',i===index));
    const previousRoute=currentPresentationRoute(-1),nextRoute=currentPresentationRoute(1);
    prevBtn.disabled = !previousRoute;
    nextBtn.disabled = !nextRoute;
    prevBtn.textContent = data.ui?.previousLabel || '← Anterior';
    const nextStage = nextRoute ? stages[nextRoute.stageIndex] : null;
    nextBtn.textContent = nextStage?.kind === 'questions' && nextRoute.stageIndex!==index ? (data.ui?.questionsLabel || 'Preguntas →') : (data.ui?.nextLabel || 'Siguiente →');
  }

  function render() {
    if (!stages.length) return;
    const settings = presentationSettings();

    if (!settings.timerEnabled) {
      showStage(manualStageIndex);
      return;
    }

    let info;
    if (settings.autoAdvance) {
      info = resolveStage(elapsed);
      manualStageIndex = info.index;
    } else {
      const index = Math.max(0, Math.min(stages.length - 1, manualStageIndex));
      const start = stageStarts[index];
      const end = start + Number(stages[index].duration || 0);
      info = {
        index, start, end,
        stageElapsed: Math.max(0, elapsed - start),
        stageRemaining: Math.max(0, end - elapsed)
      };
    }

    showStage(info.index);
    const isOver = settings.autoAdvance && elapsed >= totalSeconds;

    if (!isOver) {
      const totalRemaining = Math.max(0, totalSeconds - elapsed);
      totalTimer.textContent = formatTime(totalRemaining);
      stageTimer.textContent = formatTime(info.stageRemaining);
      stageTimer.classList.toggle('danger', info.stageRemaining <= 30 && info.stageRemaining > 0);
      stageCounter.textContent = `${formatElapsed(Math.min(elapsed,totalSeconds))} / ${formatElapsed(totalSeconds)}`;
      progressLabel.textContent = settings.autoAdvance ? (data.ui?.progressRunning || 'Sesión en curso') : 'Avance manual';
      progressFill.style.width = `${Math.min(100,(Math.min(elapsed,totalSeconds)/totalSeconds)*100)}%`;
      const added = $('addedTime');
      if (added) added.classList.remove('visible');
    } else {
      const addedSeconds = elapsed - totalSeconds;
      totalTimer.textContent = '00:00';
      stageTimer.textContent = formatAdded(addedSeconds);
      stageTimer.classList.remove('danger');
      stageCounter.textContent = `${formatElapsed(totalSeconds)} ${formatAdded(addedSeconds)}`;
      progressLabel.textContent = data.ui?.progressAdded || 'Tiempo añadido';
      progressFill.style.width = '100%';
      const added = $('addedTime');
      const addedValue = $('addedTimeValue');
      if (added) added.classList.add('visible');
      if (addedValue) addedValue.textContent = formatAdded(addedSeconds);
    }
  }

  function tick(now) {
    const settings = presentationSettings();
    if (!settings.timerEnabled) { tickerRunning = false; return; }
    const delta = Math.min(1,(now-lastFrame)/1000);
    lastFrame = now;
    if (!isPaused) {
      if (settings.autoAdvance) {
        elapsed += Math.max(0,delta);
      } else {
        const index = Math.max(0, Math.min(stages.length - 1, manualStageIndex));
        const end = stageStarts[index] + Number(stages[index].duration || 0);
        elapsed = Math.min(end, elapsed + Math.max(0,delta));
      }
    }
    render();
    requestAnimationFrame(tick);
  }

  function ensureTicker() {
    if (presentationSettings().timerEnabled && !tickerRunning) {
      tickerRunning = true;
      lastFrame = performance.now();
      requestAnimationFrame(tick);
    }
  }

  function currentStageIndex(){
    const settings = presentationSettings();
    return settings.autoAdvance ? resolveStage(elapsed).index : manualStageIndex;
  }
  function jumpToStage(index, sectionIndex=0) {
    const target = Math.max(0,Math.min(stages.length-1,index));
    manualStageIndex = target;
    const maxSection=Math.max(0,(stages[target]?.sections?.length||1)-1);sectionIndexByBlock.set(stages[target]?.id,Math.max(0,Math.min(maxSection,Number(sectionIndex)||0)));
    elapsed = stageStarts[target] || 0;
    lastStage = -1;
    lastFrame = performance.now();
    stageTimer?.classList.remove('danger');
    render();
    schedulePresentationScrollReset();
  }
  function togglePause() {
    if (!presentationSettings().timerEnabled) return;
    isPaused = !isPaused;
    pauseBtn.textContent = isPaused ? '▶' : 'Ⅱ';
    pauseBtn.title = isPaused ? 'Reanudar' : 'Pausar';
    pausedBadge.classList.toggle('visible',isPaused);
    lastFrame = performance.now();
  }
  function restart() {
    elapsed = 0;
    manualStageIndex = 0;
    isPaused = false;
    lastStage = -1;
    stageTimer?.classList.remove('danger');
    pauseBtn.textContent = 'Ⅱ';
    pauseBtn.title = 'Pausar';
    pausedBadge.classList.remove('visible');
    lastFrame = performance.now();
    render();
  }

  function updateFullscreenButton() {
    if (!fullscreenBtn) return;
    const active = !!document.fullscreenElement;
    fullscreenBtn.classList.toggle('active', active);
    fullscreenBtn.innerHTML = active ? '<span aria-hidden="true">⤢</span><strong>Salir de pantalla completa</strong>' : '<span aria-hidden="true">⛶</span><strong>Pantalla completa</strong>';
    fullscreenBtn.title = active ? 'Salir de pantalla completa (F)' : 'Pantalla completa (F)';
  }
  async function toggleFullscreen() {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch (_) {}
    updateFullscreenButton();
  }

  function applyCopy() {
    brandMark.textContent = data.brand?.mark || 'TB';
    brandName.textContent = data.brand?.name || 'Talentboard';
    brandSubtitle.textContent = data.brand?.subtitle || '';
    agendaLabel.textContent = data.ui?.agendaLabel || 'Agenda';
    const settings = presentationSettings();
    agendaTotal.textContent = settings.showDurations ? humanDuration(totalSeconds) : `${stages.length} bloques`;
    currentBlockLabel.textContent = data.ui?.currentBlockLabel || 'Bloque actual';
    totalTimeLabel.textContent = data.ui?.totalTimeLabel || 'Tiempo total';
    pausedBadge.textContent = data.ui?.pausedLabel || 'Pausado';
    prevBtn.textContent = data.ui?.previousLabel || '← Anterior';
    document.title = `${data.brand?.name || 'Talentboard'} | Presentación`;
  }

  function initialize() {
    applyTheme();
    rebuildTiming();
    applyPresentationMode();
    applyCopy();
    buildAgenda();
    render();
    ensureTicker();
    updateFullscreenButton();
  }
  function applyLoadedData(nextData){
    data=normalizeData(nextData);
    sectionIndexByBlock.clear();
    elapsed=0;
    manualStageIndex=0;
    lastStage=-1;
    suppressScreenAnimationOnce=true;
    applyTheme();
    rebuildTiming();
    applyPresentationMode();
    applyCopy();
    buildAgenda();
    render();
    ensureTicker();
    schedulePresentationScrollReset();
  }
  async function refreshFromLocalFile(){
    const local=await loadLocalFileData();
    if(local)applyLoadedData(local);
  }

  pauseBtn.addEventListener('click',togglePause);
  restartBtn.addEventListener('click',restart);
  fullscreenBtn?.addEventListener('click',toggleFullscreen);
  document.addEventListener('fullscreenchange',updateFullscreenButton);
  prevBtn.addEventListener('click',()=>navigatePresentation(-1));
  nextBtn.addEventListener('click',()=>navigatePresentation(1));
  document.addEventListener('keydown',event=>{
    const tag = document.activeElement?.tagName?.toLowerCase();
    if (['input','textarea','select'].includes(tag)) return;
    if (event.code==='Space' && presentationSettings().timerEnabled){event.preventDefault();togglePause();}
    else if (event.key==='ArrowRight'){event.preventDefault();navigatePresentation(1);}
    else if (event.key==='ArrowLeft'){event.preventDefault();navigatePresentation(-1);}
    else if (event.key==='ArrowDown'){if(navigateSection(1))event.preventDefault();}
    else if (event.key==='ArrowUp'){if(navigateSection(-1))event.preventDefault();}
    else if (event.key==='Home'){event.preventDefault();jumpToStage(0);}
    else if (event.key==='End'){event.preventDefault();jumpToStage(stages.length-1);}
    else if (event.key.toLowerCase()==='f'){event.preventDefault();toggleFullscreen();}
    else if (event.key.toLowerCase()==='r' && presentationSettings().timerEnabled) restart();
  });

  window.addEventListener('storage',event=>{
    if(event.key===STORAGE_KEY)applyLoadedData(loadData());
  });
  try{
    const channel=new BroadcastChannel(SYNC_CHANNEL);
    channel.addEventListener('message',event=>{if(event.data?.type==='saved')refreshFromLocalFile();});
  }catch(_){}

  initialize();
  refreshFromLocalFile();
})();
