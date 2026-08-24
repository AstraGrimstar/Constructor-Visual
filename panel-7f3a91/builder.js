(() => {
  'use strict';

  // Same key as v3: existing edits are migrated automatically.
  const STORAGE_KEY = 'talentboard.builder.v3';
  const BACKUP_KEY = `${STORAGE_KEY}.backup`;
  const clone = value => JSON.parse(JSON.stringify(value));
  const $ = id => document.getElementById(id);
  const DEFAULTS = window.TB_DEFAULT_DATA;
  const LOCAL_API = '/__tb_local__';
  const SYNC_CHANNEL = 'talentboard.local.sync';
  let persistenceMode = 'browser';
  let localServerChecked = false;
  let localServerAvailable = false;

  function uid(prefix='item') {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2,7)}`;
  }
  function esc(value='') {
    return String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  }
  function multiline(value='') {
    return esc(value).replace(/\r\n?/g,'\n').replace(/\n/g,'<br>');
  }
  function clamp(value,min,max,fallback) {
    const n=Number(value); return Number.isFinite(n)?Math.max(min,Math.min(max,n)):fallback;
  }
  function safeCssColor(value=''){const text=String(value||'').trim();return /^#[0-9a-f]{3,8}$/i.test(text)?text:'';}
  function safeAlign(value='left'){return ['left','center','right'].includes(value)?value:'left';}
  function safeShadow(value='soft'){return ['none','soft','medium','strong'].includes(value)?value:'soft';}
  function fontStack(value='inherit'){return({inherit:'inherit',system:'Inter,ui-sans-serif,system-ui,-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif',serif:'Georgia,Cambria,"Times New Roman",serif',mono:'ui-monospace,SFMono-Regular,Consolas,"Liberation Mono",monospace',rounded:'ui-rounded,"Arial Rounded MT Bold",system-ui,sans-serif'})[value]||'inherit';}
  function normalizeMatrix(cells,rows,cols) {
    const source=Array.isArray(cells)?cells:[];
    return Array.from({length:rows},(_,r)=>Array.from({length:cols},(_,c)=>String(source?.[r]?.[c]??(r===0?`Columna ${c+1}`:''))));
  }
  function normalizeColumns(items,count) {
    const source=Array.isArray(items)?items:[];
    return Array.from({length:count},(_,i)=>({title:String(source[i]?.title??`Columna ${i+1}`),text:String(source[i]?.text??'Escribe aquí el contenido de esta columna.')}));
  }

  const LEGACY_DEMO_COMPONENT_IDS = new Set([
    'pm1','pm2','pm3','pm4','cto1','cto2','cto3','cto4','fin1','fin2','fin3','fin4','ceo1','ceo2','ceo3','ceo4','mkt1','mkt2','mkt3','mkt4'
  ]);
  function normalizeListBlocks(blocks) {
    const source=Array.isArray(blocks)?blocks:[];
    return source.slice(0,10).map((block,index)=>({
      id:String(block?.id||uid('list-block')),
      title:String(block?.title??`Bloque ${index+1}`),
      items:Array.isArray(block?.items)?block.items.map(item=>String(item)).filter(Boolean):[]
    }));
  }
  function defaultRoleForRaw(block={}){
    const roles=(DEFAULTS.blocks||[]).filter(item=>item.kind==='role');
    const canonical=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
    return roles.find(item=>item.id===block.id)||roles.find(item=>canonical(item.navTitle||item.title)===canonical(block.navTitle||block.title))||null;
  }
  function defaultRoleComponents(block={}){
    const base=defaultRoleForRaw(block);
    return Array.isArray(base?.components)?clone(base.components):[];
  }
  function normalizeComponent(component={}) {
    const type=component.type||'card';
    const wide=['text','section','callout','image','table','columns','chart','divider','spacer'].includes(type);
    const defaultSpan=wide?12:6;
    const normalized={
      ...component,
      id:component.id||uid(type),
      type,
      style:{
        span:defaultSpan,align:'left',padding:['spacer','divider'].includes(type)?0:20,
        radius:['section','divider','spacer'].includes(type)?0:20,variant:'default',imageFit:'cover',
        ...(component.style||{})
      }
    };
    if(type==='list'){
      normalized.listMode=component.listMode==='blocks'?'blocks':'simple';
      normalized.items=Array.isArray(component.items)?component.items.map(item=>String(item)).filter(Boolean):[];
      normalized.blocks=normalizeListBlocks(component.blocks);
      if(normalized.listMode==='blocks'&&!normalized.blocks.length){
        normalized.blocks=[
          {id:uid('list-block'),title:'Técnicas',items:['Primer punto','Segundo punto']},
          {id:uid('list-block'),title:'Gestión',items:['Primer punto','Segundo punto']},
          {id:uid('list-block'),title:'Transversales',items:['Primer punto','Segundo punto']}
        ];
      }
      normalized.style.blocksPerRow=['auto','2','3','4','5','6'].includes(String(normalized.style.blocksPerRow))?String(normalized.style.blocksPerRow):'auto';
      normalized.style.blockPresentation=['dividers','cards','clean'].includes(normalized.style.blockPresentation)?normalized.style.blockPresentation:'dividers';
      normalized.style.blockGap=clamp(normalized.style.blockGap,4,40,16);
    }
    if(type==='table'){
      const rows=Math.round(clamp(component.rows,1,20,3));
      const cols=Math.round(clamp(component.cols,1,10,3));
      normalized.rows=rows;normalized.cols=cols;normalized.headerRow=component.headerRow!==false;
      normalized.cells=normalizeMatrix(component.cells,rows,cols);
      normalized.style.tableMode=['auto','equal','custom'].includes(normalized.style.tableMode)?normalized.style.tableMode:'auto';
      normalized.style.tablePlacement=['auto','panel','wide'].includes(normalized.style.tablePlacement)?normalized.style.tablePlacement:'auto';
      normalized.style.tableDensity=['auto','compact','comfortable'].includes(normalized.style.tableDensity)?normalized.style.tableDensity:'auto';
      normalized.style.tableMaxHeight=clamp(normalized.style.tableMaxHeight,160,700,360);
      normalized.style.stickyHeader=normalized.style.stickyHeader!==false;
      normalized.style.zebraRows=normalized.style.zebraRows!==false;
      normalized.style.columnRatios=Array.from({length:cols},(_,i)=>clamp(normalized.style.columnRatios?.[i],0.5,4,1));
    }
    if(type==='columns'){
      const count=Math.round(clamp(component.columnCount??component.columns?.length,1,6,3));
      normalized.columnCount=count;normalized.columns=normalizeColumns(component.columns,count);
      normalized.style.columnMode=['equal','custom','leftWide','rightWide'].includes(normalized.style.columnMode)?normalized.style.columnMode:'equal';
      normalized.style.columnRatios=Array.from({length:count},(_,i)=>clamp(normalized.style.columnRatios?.[i],0.5,4,1));
    }
    if(type==='chart'){
      normalized.chartType=['smart','bar','hbar','line','area','donut'].includes(component.chartType)?component.chartType:'smart';
      normalized.seriesText=typeof component.seriesText==='string'?component.seriesText:'Product Manager | 84\nCTO | 72\nAdministración y Finanzas | 66\nCEO | 78\nMarketing | 69';
      normalized.note=typeof component.note==='string'?component.note:'';
      normalized.style.chartHeight=clamp(normalized.style.chartHeight,180,560,300);
      normalized.style.showLegend=normalized.style.showLegend!==false;
      normalized.style.showValues=normalized.style.showValues!==false;
      normalized.style.showSummary=normalized.style.showSummary!==false;
      normalized.style.showGrid=normalized.style.showGrid!==false;
      normalized.style.smoothLines=normalized.style.smoothLines!==false;
      normalized.style.donutHole=clamp(normalized.style.donutHole,42,82,64);
      normalized.style.scaleMode=['auto','fixed'].includes(normalized.style.scaleMode)?normalized.style.scaleMode:'auto';
      normalized.style.scaleMin=clamp(normalized.style.scaleMin,-1000000,1000000,0);
      normalized.style.scaleMax=clamp(normalized.style.scaleMax,-999999,1000001,100);
      if(normalized.style.scaleMax<=normalized.style.scaleMin)normalized.style.scaleMax=normalized.style.scaleMin+1;
      normalized.style.tickStep=clamp(normalized.style.tickStep,0.01,1000000,5);
      normalized.style.showScaleReference=normalized.style.showScaleReference===true;
      normalized.style.showTypeBadge=normalized.style.showTypeBadge!==false;
      normalized.chartBadgeText=component.chartBadgeText===null?null:(typeof component.chartBadgeText==='string'?component.chartBadgeText:null);
    }
    return normalized;
  }
  function normalizeSlideNavigation(value={}){
    const source=value&&typeof value==='object'?value:{};
    const safeTarget=value=>{const text=String(value||'auto');return ['auto','next-section','prev-section','next-block','prev-block','none'].includes(text)||text.startsWith('goto:')?text:'auto';};
    return {next:safeTarget(source.next),prev:safeTarget(source.prev)};
  }
  function normalizeSection(section={},index=0,fallbackComponents=[]){
    const raw=Array.isArray(section.components)?section.components:fallbackComponents;
    return {id:String(section.id||uid('section')),title:String(section.title??(index===0?'Principal':`Sección ${index+1}`)),navigation:normalizeSlideNavigation(section.navigation),components:raw.map(normalizeComponent)};
  }
  function repairRoleSections(block,rawSections=[],{restoreDefaults=false}={}){
    const normalizedSections=(Array.isArray(rawSections)?rawSections:[]).map((section,index)=>normalizeSection(section,index));
    if(!restoreDefaults)return normalizedSections.slice(0,16);

    const base=defaultRoleComponents(block).map(normalizeComponent);
    if(!base.length)return normalizedSections.length?normalizedSections.slice(0,16):[normalizeSection({title:'Principal',components:[]},0)];

    const baseIds=new Set(base.map(component=>String(component.id||'')));
    const existingById=new Map();
    normalizedSections.forEach(section=>(section.components||[]).forEach(component=>{
      const id=String(component.id||'');
      if(baseIds.has(id)&&!existingById.has(id))existingById.set(id,component);
    }));
    const principalComponents=base.map(component=>existingById.get(String(component.id||''))||component);
    const sourcePrincipal=normalizedSections.find(section=>(section.components||[]).some(component=>baseIds.has(String(component.id||''))))||normalizedSections[0]||null;
    const principal={id:sourcePrincipal?.id||uid('section'),title:'Principal',components:principalComponents};

    const customSections=[];
    normalizedSections.forEach(section=>{
      const custom=(section.components||[]).filter(component=>!baseIds.has(String(component.id||'')));
      if(!custom.length)return;
      let title=String(section.title||'').trim();
      if(!title||/^principal$/i.test(title))title=customSections.length?`Sección ${customSections.length+2}`:'Contenido';
      let id=section.id;if(id===principal.id)id=uid('section');
      customSections.push({id,title,components:custom});
    });
    if(customSections.length>15){
      const merged=customSections[14];
      customSections.slice(15).forEach(section=>{
        if(section.title&&section.title!==merged.title)merged.components.push(normalizeComponent({type:'section',title:section.title,text:'',style:{span:12,align:'left',padding:0,radius:0,variant:'transparent',titleSize:23,bodySize:12}}));
        merged.components.push(...section.components);
      });
      customSections.splice(15);
    }
    return [principal,...customSections];
  }
  function normalizePublicView(value={},block={}){
    const source=value&&typeof value==='object'?value:{};
    const rawBox=source.headerBox&&typeof source.headerBox==='object'?source.headerBox:{};
    const hx=clamp(rawBox.x,0,92,4),hy=clamp(rawBox.y,0,90,5),hw=clamp(rawBox.w,8,100-hx,42),hh=clamp(rawBox.h,8,100-hy,20);
    return {
      enabled:source.enabled!==false,
      preset:['executive','impact','minimal'].includes(source.preset)?source.preset:'executive',
      presentationModel:['flow','slides'].includes(source.presentationModel)?source.presentationModel:'flow',
      showHeader:source.showHeader!==false,
      showDescription:source.showDescription!==false,
      showRoleIndex:source.showRoleIndex!==undefined?source.showRoleIndex!==false:block.showRoleIndex!==false,
      showSectionBar:source.showSectionBar!==false,
      showAgendaText:source.showAgendaText!==false,
      headerStyle:['split','stacked','compact'].includes(source.headerStyle)?source.headerStyle:'split',
      headerBox:{x:hx,y:hy,w:hw,h:hh,z:Math.round(clamp(rawBox.z,0,50,20))},
      slideGrid:Math.round(clamp(source.slideGrid,1,10,2)),
      backgroundMode:['inherit','solid','gradient'].includes(source.backgroundMode)?source.backgroundMode:'inherit',
      background:safeCssColor(source.background)||'#0f1f35',
      background2:safeCssColor(source.background2)||'#071220',
      accent:safeCssColor(source.accent),text:safeCssColor(source.text),
      stagePadding:clamp(source.stagePadding,12,84,30),componentGap:clamp(source.componentGap,4,40,12),contentMaxWidth:clamp(source.contentMaxWidth,760,1900,1600)
    };
  }

  function normalizeBlock(block={},index=0,{restoreDefaults=false}={}) {
    const kind=['intro','role','questions'].includes(block.kind)?block.kind:'role';
    let sections=[];
    const existingSections=Array.isArray(block.sections)&&block.sections.length?block.sections:null;
    if(kind==='role'){
      if(existingSections)sections=repairRoleSections(block,existingSections,{restoreDefaults});
      else sections=repairRoleSections(block,[{title:'Principal',components:Array.isArray(block.components)?block.components:[]}],{restoreDefaults});
      if(!sections.length)sections=[normalizeSection({title:'Principal',components:[]},0)];
    }else{
      const sourceSections=existingSections||[{title:'Principal',components:Array.isArray(block.components)?block.components:[]}];
      sections=sourceSections.slice(0,16).map((section,sectionIndex)=>normalizeSection(section,sectionIndex));
      if(!sections.length)sections=[normalizeSection({title:'Principal',components:[]},0)];
    }
    return {
      ...block,
      id:block.id||uid('block'),enabled:block.enabled!==false,kind,
      duration:Math.max(1,Number(block.duration)||120),
      navTitle:block.navTitle||block.title||`Bloque ${index+1}`,
      title:block.title||block.navTitle||`Bloque ${index+1}`,
      eyebrow:block.eyebrow||'',
      style:{titleSize:kind==='role'?((block.title||'').length>22?62:76):86,bodySize:17,eyebrowSize:10,align:kind==='role'?'left':'center',layout:'balanced',...(block.style||{})},
      collaboration:kind==='role'?{owner:'',updatedAt:'',source:'base',...(block.collaboration||{})}:(block.collaboration||undefined),
      publicView:normalizePublicView(block.publicView||{},block),
      sections,
      components:undefined,
      media:undefined
    };
  }
  function normalizeData(input) {
    const source=input&&typeof input==='object'?input:{};
    const restoreDefaults=Number(source.version||0)<14;
    return {
      ...clone(DEFAULTS),...source,version:20,
      brand:{...DEFAULTS.brand,...(source.brand||{})},
      ui:{...DEFAULTS.ui,...(source.ui||{})},
      theme:{...DEFAULTS.theme,...(source.theme||{})},
      collaboration:{...(DEFAULTS.collaboration||{}),...(source.collaboration||{})},
      presentation:{...(DEFAULTS.presentation||{}),...(source.presentation||{})},
      blocks:(Array.isArray(source.blocks)&&source.blocks.length?source.blocks:DEFAULTS.blocks).map((block,index)=>normalizeBlock(block,index,{restoreDefaults}))
    };
  }
  function isQuotaError(error){return !!error&&(error.name==='QuotaExceededError'||error.name==='NS_ERROR_DOM_QUOTA_REACHED'||error.code===22||error.code===1014);}
  function writeBrowserProject(raw,{makeBackup=true}={}){
    const previous=localStorage.getItem(STORAGE_KEY);
    let clearedBackup=false;
    try{
      // Important: write the NEW (often smaller) project first. The old implementation
      // tried to duplicate the previous project into BACKUP_KEY before saving, which
      // could exceed the browser quota even after the user deleted large images.
      localStorage.setItem(STORAGE_KEY,raw);
    }catch(error){
      if(!isQuotaError(error))throw error;
      try{localStorage.removeItem(BACKUP_KEY);clearedBackup=true;}catch(_){}
      localStorage.setItem(STORAGE_KEY,raw);
    }
    if(makeBackup&&previous&&previous!==raw){
      try{localStorage.setItem(BACKUP_KEY,previous);}catch(error){
        // Backup is optional. Never fail the actual save because the backup copy is too large.
        if(isQuotaError(error)){try{localStorage.removeItem(BACKUP_KEY);clearedBackup=true;}catch(_){}}
        else throw error;
      }
    }
    return {ok:true,clearedBackup};
  }
  function loadSaved() {
    try {
      const raw=localStorage.getItem(STORAGE_KEY);
      const saved=JSON.parse(raw||'null');
      if(saved?.blocks?.length){
        const normalized=normalizeData(saved);
        const migrated=JSON.stringify(normalized);
        if(raw!==migrated){
          try{writeBrowserProject(migrated,{makeBackup:true});}catch(_){}
        }
        return normalized;
      }
    } catch(_) {}
    return normalizeData(clone(DEFAULTS));
  }
  async function fetchWithTimeout(url,options={},timeout=1200){
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),timeout);
    try{return await fetch(url,{...options,signal:controller.signal,cache:'no-store'});}
    finally{clearTimeout(timer);}
  }
  async function detectLocalServer(){
    if(localServerChecked)return localServerAvailable;
    localServerChecked=true;
    try{
      const response=await fetchWithTimeout(`${LOCAL_API}/status`,{},900);
      const info=response.ok?await response.json():null;
      localServerAvailable=!!info?.ok;
      persistenceMode=localServerAvailable?'local-file':'browser';
    }catch(_){localServerAvailable=false;persistenceMode='browser';}
    return localServerAvailable;
  }
  async function readLocalProject(kind='project'){
    const response=await fetchWithTimeout(`${LOCAL_API}/${kind}`,{},2500);
    if(!response.ok)return null;
    const parsed=await response.json();
    return parsed?.blocks?.length?parsed:null;
  }
  async function writeLocalProject(payload){
    const raw=JSON.stringify(payload);
    const response=await fetchWithTimeout(`${LOCAL_API}/project`,{method:'POST',headers:{'Content-Type':'application/json'},body:raw},12000);
    if(!response.ok)throw new Error(`local-save-${response.status}`);
    const result=await response.json();
    if(!result?.ok)throw new Error('local-save-failed');
    return result;
  }
  function broadcastSaved(){
    try{const channel=new BroadcastChannel(SYNC_CHANNEL);channel.postMessage({type:'saved',at:Date.now()});channel.close();}catch(_){}
  }

  let draft=loadSaved();
  let selectedBlockId=draft.blocks.find(b=>b.kind==='role')?.id||draft.blocks[0]?.id||null;
  let selectedSectionId=(draft.blocks.find(b=>b.id===selectedBlockId)?.sections||[])[0]?.id||null;
  let selectedComponentId=null;
  let dirty=false;
  let dragComponentId=null;
  let dragBlockId=null;
  let paletteType=null;
  let toastTimer=null;
  let historyTimer=null;
  let history=[JSON.stringify(draft)];
  let historyIndex=0;
  let savedSnapshot=JSON.stringify(draft);
  let styleClipboard=null;
  let builderZoom=1;
  let builderGridVisible=false;

  const blockList=$('blockList');
  const generalBtn=$('generalBtn');
  const canvasHeader=$('canvasHeader');
  const sectionBar=$('sectionBar');
  const slideSurface=$('slideSurface');
  const componentCanvas=$('componentCanvas');
  const canvasTitle=$('canvasTitle');
  const canvasEyebrow=$('canvasEyebrow');
  const inspector=$('inspector');
  const inspectorHint=$('inspectorHint');
  const saveBtn=$('saveBtn');
  const saveState=$('saveState');
  const undoBtn=$('undoBtn');
  const redoBtn=$('redoBtn');
  const duplicateBtn=$('duplicateBtn');
  const deleteBtn=$('deleteBtn');
  const dropHint=$('dropHint');
  const importInput=$('importInput');
  const importRoleInput=$('importRoleInput');
  const exportRoleBtn=$('exportRoleBtn');
  const roleShareStatus=$('roleShareStatus');
  const totalTimeSummary=$('totalTimeSummary');
  const blockUpBtn=$('blockUpBtn');
  const blockDownBtn=$('blockDownBtn');
  const duplicateBlockBtn=$('duplicateBlockBtn');
  const deleteBlockBtn=$('deleteBlockBtn');
  const zoomOutBtn=$('zoomOutBtn');
  const zoomInBtn=$('zoomInBtn');
  const zoomLabel=$('zoomLabel');
  const gridToggleBtn=$('gridToggleBtn');

  function activeBlock(){return selectedBlockId?draft.blocks.find(b=>b.id===selectedBlockId)||null:null;}
  function activeSection(block=activeBlock()){
    if(!block)return null;
    block.sections=Array.isArray(block.sections)&&block.sections.length?block.sections:[normalizeSection({title:'Principal',components:[]},0)];
    const found=block.sections.find(section=>section.id===selectedSectionId)||block.sections[0]||null;
    if(found)selectedSectionId=found.id;
    return found;
  }
  function components(block=activeBlock()){
    const section=activeSection(block);
    if(!section)return[];
    section.components ||= [];
    return section.components;
  }
  function selectedComponent(){return components().find(c=>c.id===selectedComponentId)||null;}
  function isSlideMode(block=activeBlock()){return !!block&&block.kind==='role'&&normalizePublicView(block.publicView||{},block).presentationModel==='slides';}
  function defaultSlideBox(component,index=0,total=1){
    const type=component?.type||'card';
    if(total<=1){const y=['table','chart','image'].includes(type)?25:31;const h=['table','chart','image'].includes(type)?68:54;return{x:4,y,w:92,h};}
    if(total===2)return{x:index===0?4:52,y:27,w:44,h:62};
    if(total===3)return{x:4+index*32,y:29,w:29,h:58};
    if(total===4)return{x:index%2===0?4:52,y:index<2?24:57,w:44,h:29};
    const cols=3,row=Math.floor(index/cols),col=index%cols;return{x:3+col*32.2,y:23+row*26.5,w:30,h:23.5};
  }
  function snapSlideValue(value,grid=null){const view=normalizePublicView(activeBlock()?.publicView||{},activeBlock()||{});const step=Math.max(1,Number(grid||view.slideGrid||2));return Math.round(Number(value)/step)*step;}
  function ensureSlidePlacement(component,index=0,total=1,{force=false}={}){
    if(!component)return;component.style||={};const fallback=defaultSlideBox(component,index,total),s=component.style;
    if(force||!Number.isFinite(Number(s.slideX)))s.slideX=fallback.x;if(force||!Number.isFinite(Number(s.slideY)))s.slideY=fallback.y;if(force||!Number.isFinite(Number(s.slideW)))s.slideW=fallback.w;if(force||!Number.isFinite(Number(s.slideH)))s.slideH=fallback.h;
    s.slideX=clamp(s.slideX,0,96,fallback.x);s.slideY=clamp(s.slideY,0,94,fallback.y);s.slideW=clamp(s.slideW,4,100-s.slideX,fallback.w);s.slideH=clamp(s.slideH,4,100-s.slideY,fallback.h);
  }
  function initializeSlideLayout(block=activeBlock(),{force=false,currentOnly=false}={}){if(!block)return;const sections=currentOnly?[activeSection(block)]:(block.sections||[]);sections.filter(Boolean).forEach(section=>{const list=section.components||[];list.forEach((component,index)=>ensureSlidePlacement(component,index,list.length,{force}));});block.publicView=normalizePublicView(block.publicView||{},block);}
  function slideBoxStyle(component,index,total){ensureSlidePlacement(component,index,total);const s=component.style||{};return `--slide-x:${s.slideX}%;--slide-y:${s.slideY}%;--slide-w:${s.slideW}%;--slide-h:${s.slideH}%;`;}
  function slideHeaderStyle(block=activeBlock()){const view=normalizePublicView(block?.publicView||{},block||{}),box=view.headerBox;return `--slide-header-x:${box.x}%;--slide-header-y:${box.y}%;--slide-header-w:${box.w}%;--slide-header-h:${box.h}%;--slide-header-z:${box.z};`;}
  function slideNavigationOptions(direction='next'){
    const options=[['auto',direction==='next'?'Automático · siguiente diapositiva y luego siguiente bloque':'Automático · diapositiva anterior y luego bloque anterior']];
    options.push([direction==='next'?'next-section':'prev-section',direction==='next'?'Siguiente diapositiva solamente':'Diapositiva anterior solamente']);
    options.push([direction==='next'?'next-block':'prev-block',direction==='next'?'Siguiente bloque / rol':'Bloque / rol anterior']);options.push(['none','No hacer nada']);
    draft.blocks.forEach((block,blockIndex)=>{if(block.enabled===false)return;const blockName=block.navTitle||block.title||`Bloque ${blockIndex+1}`;(block.sections||[]).forEach((section,index)=>options.push([`goto:${block.id}:${section.id}`,`Ir a · ${blockName} › ${section.title||`Diapositiva ${index+1}`}`]));});
    return options;
  }
  function updateSlideNavigation(direction,value){const current=activeSection();if(!current)return;current.navigation=normalizeSlideNavigation(current.navigation);current.navigation[direction]=value;touchBlock();markDirty();renderInspector();}
  function autoLayoutCurrentSlide(){const block=activeBlock();if(!block||!isSlideMode(block))return;const list=components();list.forEach((component,index)=>ensureSlidePlacement(component,index,list.length,{force:true}));touchBlock(block);markDirty();renderAll();toast('Diapositiva reorganizada automáticamente');}
  function resetSlideHeader(){const block=activeBlock();if(!block)return;block.publicView=normalizePublicView(block.publicView||{},block);block.publicView.headerBox={x:4,y:5,w:42,h:20,z:20};touchBlock(block);markDirty();renderAll();}
  function duplicateCurrentSection(){const block=activeBlock(),current=activeSection(block);if(!block||!current)return;const noun=isSlideMode(block)?'diapositiva':'sección';if(block.sections.length>=16){toast(`El máximo es 16 ${noun}s por bloque`);return;}const copy=clone(current);copy.id=uid('section');copy.title=`${current.title||(isSlideMode(block)?'Diapositiva':'Sección')} copia`;copy.navigation={next:'auto',prev:'auto'};copy.components=(copy.components||[]).map(component=>({...component,id:uid(component.type||'cmp')}));const index=block.sections.findIndex(section=>section.id===current.id);block.sections.splice(index+1,0,normalizeSection(copy,index+1));selectedSectionId=block.sections[index+1].id;selectedComponentId=null;touchBlock(block);markDirty();renderAll();scheduleBuilderCanvasReset();toast(`${isSlideMode(block)?'Diapositiva':'Sección'} duplicada`);}
  function splitCurrentSectionIntoSlides(){const block=activeBlock(),current=activeSection(block);if(!block||!current||!isSlideMode(block))return;const list=[...(current.components||[])];if(list.length<=1){toast('Esta diapositiva ya tiene un solo elemento');return;}if(list.length-1>16-block.sections.length){alert(`No hay espacio para separar los ${list.length} elementos. El bloque admite hasta 16 diapositivas.`);return;}const currentIndex=block.sections.findIndex(section=>section.id===current.id);current.components=[list[0]];ensureSlidePlacement(list[0],0,1,{force:true});current.navigation={next:'auto',prev:current.navigation?.prev||'auto'};const generated=list.slice(1).map((component,index)=>{ensureSlidePlacement(component,0,1,{force:true});const name=String(component.title||component.kicker||typeLabel(component.type)||`Elemento ${index+2}`).trim();return normalizeSection({title:name||`Diapositiva ${currentIndex+index+2}`,navigation:{next:'auto',prev:'auto'},components:[component]},currentIndex+index+1);});block.sections.splice(currentIndex+1,0,...generated);touchBlock(block);markDirty();renderAll();toast(`${list.length} elementos separados en diapositivas`);}
  function moveSelectedToNewSlide(){const block=activeBlock(),current=activeSection(block),cmp=selectedComponent();if(!block||!current||!cmp)return;if(block.sections.length>=16){toast('El máximo es 16 diapositivas por bloque');return;}const componentIndex=current.components.findIndex(component=>component.id===cmp.id);if(componentIndex<0)return;const [item]=current.components.splice(componentIndex,1);ensureSlidePlacement(item,0,1,{force:true});const currentIndex=block.sections.findIndex(section=>section.id===current.id);const title=String(item.title||item.kicker||typeLabel(item.type)||'Nueva diapositiva').trim();const next=normalizeSection({title:title||'Nueva diapositiva',navigation:{next:'auto',prev:'auto'},components:[item]},currentIndex+1);block.sections.splice(currentIndex+1,0,next);selectedSectionId=next.id;selectedComponentId=item.id;touchBlock(block);markDirty();renderAll();scheduleBuilderCanvasReset();toast('Elemento movido a una nueva diapositiva');}
  function alignSlideComponent(horizontal=null,vertical=null){const cmp=selectedComponent();if(!cmp||!isSlideMode())return;ensureSlidePlacement(cmp,components().indexOf(cmp),components().length);const s=cmp.style;if(horizontal==='left')s.slideX=2;if(horizontal==='center')s.slideX=Math.max(0,(100-s.slideW)/2);if(horizontal==='right')s.slideX=Math.max(0,98-s.slideW);if(vertical==='top')s.slideY=2;if(vertical==='middle')s.slideY=Math.max(0,(100-s.slideH)/2);if(vertical==='bottom')s.slideY=Math.max(0,98-s.slideH);s.slideX=snapSlideValue(s.slideX);s.slideY=snapSlideValue(s.slideY);touchBlock();markDirty();renderAll();}
  function resetSelectedSlidePlacement(){const cmp=selectedComponent();if(!cmp||!isSlideMode())return;const list=components(),index=list.indexOf(cmp);ensureSlidePlacement(cmp,index,list.length,{force:true});touchBlock();markDirty();renderAll();}
  function canonicalRoleName(value=''){
    return String(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
  }
  function roleDisplayName(block){return block?.navTitle||block?.title||'Rol';}
  function roleOwner(block){return String(block?.collaboration?.owner||'').trim();}
  function touchBlock(block=activeBlock(),source='local'){
    if(!block||block.kind!=='role')return;
    block.collaboration={owner:'',updatedAt:'',source:'base',...(block.collaboration||{})};
    block.collaboration.updatedAt=new Date().toISOString();
    block.collaboration.source=source;
  }
  function safeFilename(value='archivo'){
    const clean=String(value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^a-zA-Z0-9_-]+/g,'-').replace(/^-+|-+$/g,'').toLowerCase();
    return clean||'archivo';
  }
  function downloadJSON(payload,filename){
    const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');
    a.href=url;a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),500);
  }
  function comparableRole(block){if(!block)return'';const copy=clone(normalizeBlock(block));delete copy.collaboration;(copy.sections||[]).forEach((section,index)=>{section.id=`section-${index+1}`;});return JSON.stringify(copy);}
  function defaultRoleFor(block){
    if(!block)return null;const roles=(DEFAULTS.blocks||[]).filter(b=>b.kind==='role');
    return roles.find(b=>b.id===block.id)||roles.find(b=>canonicalRoleName(roleDisplayName(b))===canonicalRoleName(roleDisplayName(block)))||null;
  }
  function roleIsBase(block){const base=defaultRoleFor(block);return !!base&&comparableRole(block)===comparableRole(base);}
  function setPath(target,path,value){
    const parts=path.split('.');let cursor=target;
    for(let i=0;i<parts.length-1;i++){cursor[parts[i]] ||= {};cursor=cursor[parts[i]];}
    cursor[parts.at(-1)]=value;
  }
  function getPath(target,path,fallback=''){
    let cursor=target;
    for(const part of path.split('.')){if(cursor==null)return fallback;cursor=cursor[part];}
    return cursor??fallback;
  }

  function updateHistoryButtons(){if(undoBtn)undoBtn.disabled=historyIndex<=0;if(redoBtn)redoBtn.disabled=historyIndex>=history.length-1;}
  function persistenceSuffix(){return persistenceMode==='local-file'?' · archivo local':'';}
  function updateSaveState(){dirty=JSON.stringify(draft)!==savedSnapshot;saveState.textContent=(dirty?'Cambios sin guardar':'Cambios guardados')+persistenceSuffix();saveState.classList.toggle('dirty',dirty);}
  function pushHistorySnapshot(){
    historyTimer=null;const snapshot=JSON.stringify(draft);if(history[historyIndex]===snapshot){updateHistoryButtons();return;}
    history=history.slice(0,historyIndex+1);history.push(snapshot);if(history.length>60)history.shift();historyIndex=history.length-1;updateHistoryButtons();
  }
  function scheduleHistorySnapshot(){clearTimeout(historyTimer);historyTimer=setTimeout(pushHistorySnapshot,320);}
  function flushHistory(){if(historyTimer){clearTimeout(historyTimer);pushHistorySnapshot();}}
  function markDirty(){dirty=true;saveState.textContent='Cambios sin guardar'+persistenceSuffix();saveState.classList.add('dirty');scheduleHistorySnapshot();}
  function markSaved(){dirty=false;savedSnapshot=JSON.stringify(draft);saveState.textContent='Cambios guardados'+persistenceSuffix();saveState.classList.remove('dirty');}
  function resetEditorStateFromProject(project){
    draft=normalizeData(project);
    selectedBlockId=draft.blocks.find(b=>b.kind==='role')?.id||draft.blocks[0]?.id||null;
    selectedSectionId=activeBlock()?.sections?.[0]?.id||null;
    selectedComponentId=null;
    const snapshot=JSON.stringify(draft);
    history=[snapshot];historyIndex=0;savedSnapshot=snapshot;dirty=false;
    updateHistoryButtons();renderAll();applyCanvasView();updateSaveState();scheduleBuilderCanvasReset();
  }
  async function initializePersistence(){
    const available=await detectLocalServer();
    if(!available){updateSaveState();return;}
    try{
      const project=await readLocalProject('project');
      if(project){
        resetEditorStateFromProject(project);
        toast('Modo local: proyecto cargado desde archivo');
        return;
      }
      // First run with the V20 local helper: migrate the existing browser project to disk.
      draft.version=20;
      await writeLocalProject(draft);
      markSaved();
      toast('Modo local activado: guardado en archivo');
    }catch(_){
      persistenceMode='browser';localServerAvailable=false;updateSaveState();
    }
  }
  function repairSelection(){
    if(selectedBlockId&&!draft.blocks.some(b=>b.id===selectedBlockId))selectedBlockId=draft.blocks[0]?.id||null;
    const block=activeBlock();
    if(block&&!block.sections?.some(section=>section.id===selectedSectionId))selectedSectionId=block.sections?.[0]?.id||null;
    if(!block)selectedSectionId=null;
    if(selectedComponentId&&!selectedComponent())selectedComponentId=null;
  }
  function undo(){flushHistory();if(historyIndex<=0)return;historyIndex--;draft=normalizeData(JSON.parse(history[historyIndex]));repairSelection();updateSaveState();renderAll();updateHistoryButtons();toast('Cambio deshecho');}
  function redo(){flushHistory();if(historyIndex>=history.length-1)return;historyIndex++;draft=normalizeData(JSON.parse(history[historyIndex]));repairSelection();updateSaveState();renderAll();updateHistoryButtons();toast('Cambio rehecho');}
  function toast(message){const node=$('toast');node.textContent=message;node.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>node.classList.remove('show'),1900);}

  function formatDuration(seconds){
    const s=Math.max(0,Math.round(Number(seconds)||0));
    const m=Math.floor(s/60),r=s%60;
    return r?`${m}:${String(r).padStart(2,'0')}`:`${m} min`;
  }
  function updateTotalSummary(){
    const enabled=draft.blocks.filter(b=>b.enabled!==false);
    const showDurations=draft.presentation?.showDurations===true;
    if(!showDurations){totalTimeSummary.textContent=`${enabled.length} bloques activos`;return;}
    const total=enabled.reduce((sum,b)=>sum+(Number(b.duration)||0),0);
    const m=Math.floor(total/60),s=total%60;
    totalTimeSummary.textContent=`${enabled.length} bloques activos · ${m}:${String(s).padStart(2,'0')}`;
  }
  function kindLabel(kind){return kind==='role'?'rol':kind==='intro'?'presentación':'preguntas';}
  function typeLabel(type){return ({card:'Tarjeta',metric:'Métrica',text:'Texto',list:'Lista',section:'Encabezado',callout:'Destacado',image:'Imagen',table:'Tabla / cuadros',columns:'Columnas',chart:'Gráfico',divider:'Separador',spacer:'Espaciador'})[type]||type;}

  function chartPalette(index){const palette=['#72e6c6','#7fa6ff','#ffb86b','#ff7d9c','#9b8cff','#7ee787','#ffd166','#6ed3ff','#e38fff','#f97316'];return palette[index%palette.length];}
  function chartNumber(raw){const cleaned=String(raw??'').replace(/%/g,'').replace(/[^0-9,.-]/g,'').replace(/,(?=\d{1,2}$)/,'.').replace(/,/g,'');const value=Number.parseFloat(cleaned);return Number.isFinite(value)?value:null;}
  function parseChartText(source=''){const lines=String(source).split(/\r?\n/).map(x=>x.trim()).filter(Boolean);const points=lines.map((line,index)=>{let parts=line.includes('|')?line.split('|'):line.split('\t');if(parts.length<2)parts=line.split(/\s*[;,]\s*/);const label=String(parts[0]??`Dato ${index+1}`).trim()||`Dato ${index+1}`;const value=chartNumber(parts[1]);if(value===null)return null;const color=String(parts[2]??'').trim();return{label,value,color:color||chartPalette(index)};}).filter(Boolean);return points.length?points:[{label:'Dato 1',value:72,color:chartPalette(0)},{label:'Dato 2',value:58,color:chartPalette(1)},{label:'Dato 3',value:91,color:chartPalette(2)}];}
  function serializeChartPoints(points=[]){return points.map(point=>[point.label,point.value,point.color||''].join(' | ')).join('\n');}
  function shortChartLabel(label,limit=12){const text=String(label??'');return text.length>limit?`${text.slice(0,Math.max(4,limit-1))}…`:text;}
  function chartKindLabel(type){return({smart:'Modo inteligente',bar:'Barras',hbar:'Barras horizontales',line:'Líneas',area:'Área',donut:'Donut'})[type]||type;}
  function looksChronological(labels=[]){const normalized=labels.map(label=>String(label).trim().toLowerCase());const monthTokens=['ene','enero','feb','febrero','mar','marzo','abr','abril','may','mayo','jun','junio','jul','julio','ago','agosto','sep','sept','septiembre','oct','octubre','nov','noviembre','dic','diciembre','q1','q2','q3','q4'];const hits=normalized.filter(label=>monthTokens.some(token=>label.includes(token))||/^20\d{2}$/.test(label)||/^\d+$/.test(label)).length;return hits>=Math.max(3,Math.ceil(normalized.length*.6));}
  function resolveChartType(component,points){const requested=component.chartType||'smart';if(requested!=='smart')return requested;const labels=points.map(point=>point.label);if(looksChronological(labels)&&points.length>=4)return'line';if(points.length<=5)return'donut';if(labels.some(label=>label.length>14)||points.length>6)return'hbar';return'bar';}
  function chartStats(points){const values=points.map(point=>point.value);const total=values.reduce((sum,value)=>sum+value,0);const max=Math.max(...values,0);const min=Math.min(...values,0);const average=points.length?total/points.length:0;const top=points.reduce((best,point)=>!best||point.value>best.value?point:best,null);return{total,max,min,average,top};}
  function formatChartValue(value){if(!Number.isFinite(value))return'0';const abs=Math.abs(value);if(abs>=1000)return value.toLocaleString('es-SV',{maximumFractionDigits:0});if(Math.round(value)!==value)return value.toLocaleString('es-SV',{maximumFractionDigits:1});return value.toLocaleString('es-SV',{maximumFractionDigits:0});}
  function chartScale(component, points) {
    const style = component.style || {};
    if (style.scaleMode === 'fixed') {
      const min = clamp(style.scaleMin, -1000000, 1000000, 0);
      let max = clamp(style.scaleMax, -999999, 1000001, 25);
      if (max <= min) max = min + 1;
      const requestedStep = clamp(style.tickStep, 0.01, 1000000, Math.max(1, (max - min) / 5));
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
  function renderDonutChart(points,options,component){const total=Math.max(.0001,points.reduce((sum,point)=>sum+Math.max(0,point.value),0));const width=1000,height=420,cx=500,cy=180,radius=118,stroke=26+((82-clamp(component.style?.donutHole,42,82,64))*.72);const circumference=2*Math.PI*radius;let offset=0;const rings=points.map(point=>{const share=Math.max(0,point.value)/total;const dash=circumference*share;const circle=`<circle cx="${cx}" cy="${cy}" r="${radius}" fill="none" stroke="${esc(point.color)}" stroke-width="${stroke}" stroke-linecap="round" transform="rotate(-90 ${cx} ${cy})" stroke-dasharray="${dash} ${circumference-dash}" stroke-dashoffset="${-offset}"></circle>`;offset+=dash;return circle;}).join('');const center=`<text x="${cx}" y="${cy-6}" text-anchor="middle" class="chart-center-number">${esc(formatChartValue(total))}</text><text x="${cx}" y="${cy+20}" text-anchor="middle" class="chart-center-label">Total</text>`;return `<svg viewBox="0 0 ${width} ${height}" class="chart-svg donut" aria-hidden="true"><circle cx="${cx}" cy="${cy}" r="${radius}" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="${stroke}"></circle>${rings}${center}</svg>`;}
  function chartLegend(points,total,showValues){return `<div class="chart-legend">${points.map(point=>`<div class="chart-legend-item"><span class="swatch" style="background:${esc(point.color)}"></span><span class="label">${esc(point.label)}</span>${showValues?`<strong>${esc(formatChartValue(point.value))}</strong>`:''}${total>0?`<em>${esc(Math.round((point.value/total)*100))}%</em>`:''}</div>`).join('')}</div>`;}
  function chartSummary(points,stats){return `<div class="chart-summary"><div><span>Total</span><strong>${esc(formatChartValue(stats.total))}</strong></div><div><span>Promedio</span><strong>${esc(formatChartValue(stats.average))}</strong></div><div><span>Máximo</span><strong>${esc(stats.top?.label||'—')} · ${esc(formatChartValue(stats.top?.value||0))}</strong></div></div>`;}
  function chartBadgeLabel(component,actualType){if(component.style?.showTypeBadge===false)return'';if(typeof component.chartBadgeText==='string')return component.chartBadgeText.trim();return chartKindLabel(component.chartType==='smart'?actualType:component.chartType);}
  function chartHTML(component){const points=parseChartText(component.seriesText);const actualType=resolveChartType(component,points);const stats=chartStats(points);const scale=chartScale(component,points);const options={showLegend:component.style?.showLegend!==false,showValues:component.style?.showValues!==false,showSummary:component.style?.showSummary!==false,showGrid:component.style?.showGrid!==false,smoothLines:component.style?.smoothLines!==false,showScaleReference:component.style?.showScaleReference===true,scale};const svg=actualType==='hbar'?renderHorizontalChart(points,options):actualType==='line'?renderLineChart(points,options,false):actualType==='area'?renderLineChart(points,options,true):actualType==='donut'?renderDonutChart(points,options,component):renderBarChart(points,options);const badge=chartBadgeLabel(component,actualType);return `<div class="preview-chart ${actualType}"><div class="preview-chart-header${badge?'':' no-type-badge'}">${component.kicker?`<span>${esc(component.kicker)}</span>`:''}${component.title?`<h3>${esc(component.title)}</h3>`:''}${badge?`<small>${esc(badge)}</small>`:''}</div>${component.note?`<p class="preview-chart-note">${multiline(component.note)}</p>`:''}<div class="preview-chart-shell" style="height:${clamp(component.style?.chartHeight,180,560,300)}px">${svg}</div>${options.showLegend?chartLegend(points,stats.total,options.showValues):''}${options.showSummary?chartSummary(points,stats):''}</div>`;}
  function sortChartSeries(component,direction='desc'){const points=parseChartText(component.seriesText);points.sort((a,b)=>direction==='asc'?a.value-b.value:b.value-a.value);component.seriesText=serializeChartPoints(points);markDirty();renderAll();}
  function applyCepChartPreset(component){
    component.chartType='hbar';
    component.kicker=component.kicker||'CEP';
    component.title=component.title||'CEP predominantes';
    component.style ||= {};
    Object.assign(component.style,{scaleMode:'fixed',scaleMin:0,scaleMax:25,tickStep:5,showScaleReference:true,showLegend:false,showValues:true,showSummary:false,showGrid:true,chartHeight:360});
    if(!String(component.seriesText||'').trim() || /Product Manager \| 84/.test(component.seriesText)) component.seriesText='Exigir eficiencia y calidad | 20\nCumplimiento de compromisos | 18\nPersistencia | 17\nBúsqueda de información | 16\nPlanificación y seguimiento | 15';
    markDirty();renderAll();toast('Preset CEP 0–25 aplicado');
  }
  function chartPresetControl(component){const wrap=document.createElement('div');wrap.className='table-ops';wrap.append(button('⚡ CEP 0–25',()=>applyCepChartPreset(component)),button('Escala automática',()=>{component.style.scaleMode='auto';component.style.showScaleReference=false;markDirty();renderAll();}));return wrap;}
  function chartDataEditor(component){const wrap=document.createElement('div');wrap.className='field';const lab=document.createElement('label');lab.textContent='Datos del gráfico';wrap.appendChild(lab);const area=document.createElement('textarea');area.rows=9;area.placeholder='Etiqueta | Valor | Color opcional';area.value=component.seriesText||'';area.addEventListener('input',()=>{component.seriesText=area.value;markDirty();renderComponents();});wrap.appendChild(area);const hint=note('Escribe una línea por dato. También puedes pegar desde Excel o Google Sheets en 2 o 3 columnas: Etiqueta, Valor y color opcional. Formato recomendado: Nombre | 42 | #72e6c6');const ops=document.createElement('div');ops.className='table-ops';ops.append(button('Ejemplo',()=>{component.seriesText='Product Manager | 84\nCTO | 72\nAdministración y Finanzas | 66\nCEO | 78\nMarketing | 69';markDirty();renderAll();}),button('Ordenar ↓',()=>sortChartSeries(component,'desc')),button('Ordenar ↑',()=>sortChartSeries(component,'asc')));wrap.append(hint,ops);return wrap;}

  function applyBuilderTheme(){
    const root=document.documentElement.style;const t=draft.theme||{};
    [['--accent',t.accent],['--accent2',t.accent2],['--text',t.text],['--muted',t.muted],['--bg',t.background],['--bg2',t.background2]].forEach(([k,v])=>{if(v)root.setProperty(k,v);});
    const mark=document.querySelector('.brand>span');if(mark)mark.textContent=draft.brand?.mark||'TB';
  }

  function renderBlockList(){
    generalBtn.classList.toggle('active',!selectedBlockId);
    blockList.innerHTML='';
    draft.blocks.forEach((block,index)=>{
      const button=document.createElement('button');
      button.type='button';button.draggable=true;button.dataset.id=block.id;
      button.className=`block-btn${block.id===selectedBlockId?' active':''}${block.enabled===false?' disabled-block':''}`;
      const owner=block.kind==='role'?roleOwner(block):'';
      const ownerText=owner?` · ${esc(owner)}`:'';
      const durationText=draft.presentation?.showDurations===true?`${formatDuration(block.duration)} · `:'';
      button.innerHTML=`<span class="block-num">${String(index+1).padStart(2,'0')}</span><span class="block-copy"><strong>${esc(block.navTitle||block.title)}</strong><span>${durationText}${kindLabel(block.kind)}${ownerText}${block.enabled===false?' · oculto':''}</span></span>`;
      button.addEventListener('click',()=>{selectedBlockId=block.id;selectedSectionId=block.sections?.[0]?.id||null;selectedComponentId=null;renderAll();scheduleBuilderCanvasReset();});
      button.addEventListener('dragstart',event=>{dragBlockId=block.id;button.classList.add('dragging');event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',block.id);});
      button.addEventListener('dragend',()=>{dragBlockId=null;button.classList.remove('dragging');document.querySelectorAll('.block-btn.drag-over').forEach(n=>n.classList.remove('drag-over'));});
      button.addEventListener('dragover',event=>{if(!dragBlockId||dragBlockId===block.id)return;event.preventDefault();button.classList.add('drag-over');});
      button.addEventListener('dragleave',()=>button.classList.remove('drag-over'));
      button.addEventListener('drop',event=>{event.preventDefault();button.classList.remove('drag-over');if(dragBlockId&&dragBlockId!==block.id)reorderBlock(dragBlockId,block.id);});
      blockList.appendChild(button);
    });
    updateTotalSummary();
  }

  function blockPreviewVars(block){
    const s=block.style||{},view=normalizePublicView(block.publicView||{},block);const vars=[];
    if(Number(s.titleSize))vars.push(`--preview-title-size:${clamp(s.titleSize,20,150,36)}px`);
    if(Number(s.bodySize))vars.push(`--preview-body-size:${clamp(s.bodySize,9,40,12)}px`);
    if(Number(s.eyebrowSize))vars.push(`--preview-eyebrow-size:${clamp(s.eyebrowSize,7,24,9)}px`);
    vars.push(`--preview-align:${['left','center','right'].includes(s.align)?s.align:'left'}`);
    vars.push(`--preview-component-gap:${view.componentGap}px`);
    if(view.accent)vars.push(`--preview-block-accent:${view.accent}`);
    if(view.text)vars.push(`--preview-block-text:${view.text}`);
    if(view.backgroundMode==='solid')vars.push(`--preview-block-bg:${view.background}`);
    else if(view.backgroundMode==='gradient')vars.push(`--preview-block-bg:linear-gradient(145deg,${view.background},${view.background2})`);
    vars.push(`--preview-block-font:${fontStack(s.fontFamily||'inherit')}`);
    vars.push(`--preview-block-title-weight:${Math.round(clamp(s.titleWeight,400,950,950))}`);
    vars.push(`--preview-block-line:${clamp(s.bodyLineHeight,1.1,2,1.5)}`);
    return vars.join(';');
  }
  function componentPreviewVars(component){
    const s=component.style||{};const rawSpan=Math.round(Number(s.span));const span=Number.isFinite(rawSpan)?Math.max(1,Math.min(12,rawSpan)):6;
    const requestedStart=Math.round(Number(s.columnStart));const safeStart=Number.isFinite(requestedStart)?Math.max(1,Math.min(13-span,requestedStart)):'auto';
    const vars=[`--preview-span:${span}`,`--preview-column-start:${safeStart}`,`--preview-align:${['left','center','right'].includes(s.align)?s.align:'left'}`];
    vars.push(`--preview-opacity:${(clamp(s.opacity,0,100,100)/100).toFixed(2)}`);
    vars.push(`--preview-rotate:${clamp(s.rotate,-12,12,0)}deg`,`--preview-scale:${(clamp(s.scale,70,130,100)/100).toFixed(3)}`,`--preview-x:${clamp(s.offsetX,-160,160,0)}px`,`--preview-y:${clamp(s.offsetY,-160,160,0)}px`,`--preview-z:${Math.round(clamp(s.zIndex,0,20,1))}`);
    const minHeight=clamp(s.minHeight,0,700,0);if(minHeight>0)vars.push(`--preview-min-height:${minHeight}px`);vars.push(`--preview-margin-top:${clamp(s.marginTop,0,100,0)}px`,`--preview-margin-bottom:${clamp(s.marginBottom,0,100,0)}px`,`--preview-border-width:${clamp(s.borderWidth,0,8,1)}px`);
    const bg=safeCssColor(s.backgroundColor),border=safeCssColor(s.borderColor),text=safeCssColor(s.textColor),accent=safeCssColor(s.accentColor);if(bg)vars.push(`--preview-custom-bg:${bg}`);if(border)vars.push(`--preview-custom-border:${border}`);if(text)vars.push(`--preview-custom-text:${text}`);if(accent)vars.push(`--preview-custom-accent:${accent}`);
    const props=[['titleSize','--preview-title-size',11,64],['chartHeight','--preview-chart-height',180,560],['bodySize','--preview-body-size',8,36],['kickerSize','--preview-kicker-size',7,24],['valueSize','--preview-value-size',18,92],['padding','--preview-padding',0,60],['radius','--preview-radius',0,50],['imageHeight','--preview-image-height',80,620],['tableFontSize','--preview-table-font-size',8,28],['cellPadding','--preview-cell-padding',3,30],['minCellWidth','--preview-min-cell-width',40,280],['tableMaxHeight','--preview-table-max-height',160,700],['columnGap','--preview-column-gap',0,50],['columnMinHeight','--preview-column-min-height',40,360],['columnTitleSize','--preview-column-title-size',9,36],['blockGap','--preview-list-block-gap',4,40]];
    props.forEach(([p,k,min,max])=>{if(Number(s[p])||s[p]===0)vars.push(`${k}:${clamp(s[p],min,max,min)}px`);});
    if(component.type==='table'){
      const cols=Math.round(clamp(component.cols,1,10,3));
      const density=['auto','compact','comfortable'].includes(s.tableDensity)?s.tableDensity:'auto';
      const requestedFont=clamp(s.tableFontSize,8,28,12),requestedPadding=clamp(s.cellPadding,3,30,11);
      const autoScale=cols>=9?.8:cols>=7?.88:cols>=5?.94:1;
      const densityScale=density==='compact'?.82:density==='comfortable'?1.08:autoScale;
      vars.push(`--preview-table-adaptive-font:${Math.max(8,requestedFont*densityScale).toFixed(2)}px`);
      vars.push(`--preview-table-adaptive-padding:${Math.max(4,requestedPadding*densityScale).toFixed(2)}px`);
    }
    vars.push(`--preview-image-fit:${['cover','contain','fill'].includes(s.imageFit)?s.imageFit:'cover'}`);
    return vars.join(';');
  }


  function renderCanvasHeader(){
    applyBuilderTheme();
    const block=activeBlock();
    const canvasNode=$('canvas');
    canvasHeader.tabIndex=block?0:-1;
    canvasHeader.title=block?'Haz clic para editar este bloque':'';
    if(!block){
      canvasEyebrow.textContent='Configuración general';canvasTitle.textContent=draft.brand?.name||'Talentboard';
      canvasHeader.className='canvas-header-card general-preview';canvasHeader.removeAttribute('style');
      canvasHeader.innerHTML=`<div class="preview-mark">${esc(draft.brand?.mark||'TB')}</div><div><h1>${esc(draft.brand?.name||'Talentboard')}</h1><p>${multiline(draft.brand?.subtitle||'')}</p></div>`;
      componentCanvas.innerHTML='';dropHint.classList.add('hidden');
      canvasNode?.classList.remove('preview-role-personal','preview-role-public','slide-builder-mode');
      slideSurface?.classList.remove('active-slide-surface');
      return;
    }
    const blockView=normalizePublicView(block.publicView||{},block);
    const slideMode=isSlideMode(block);
    if(slideMode)initializeSlideLayout(block,{currentOnly:true});
    dropHint.classList.toggle('hidden',slideMode);
    canvasHeader.className=`canvas-header-card block-selectable ${block.kind==='role'?(blockView.enabled?'preview-public':'preview-personal'):''}${slideMode?' slide-free-header':''} slide-align-${safeAlign(block.style?.align||'left')}`;
    canvasHeader.setAttribute('style',`${blockPreviewVars(block)}${slideMode?`;${slideHeaderStyle(block)}`:''}`);
    if(canvasNode){
      canvasNode.classList.toggle('preview-role-personal',block.kind==='role'&&!blockView.enabled);
      canvasNode.classList.toggle('preview-role-public',block.kind==='role'&&blockView.enabled);
      canvasNode.classList.toggle('slide-builder-mode',slideMode);
      canvasNode.style.setProperty('--preview-component-gap',`${blockView.componentGap}px`);
    }
    slideSurface?.classList.toggle('active-slide-surface',slideMode);
    canvasEyebrow.textContent=slideMode?'Editando diapositiva':block.kind==='role'?'Editando rol':block.kind==='intro'?'Editando presentación':'Editando preguntas';
    canvasTitle.textContent=slideMode?`${block.navTitle||block.title} · ${activeSection(block)?.title||'Diapositiva'}`:(block.navTitle||block.title);
    const body=block.kind==='role'?block.tagline:block.subtitle;
    let prompts='';
    if(block.kind==='questions'&&(block.prompts||[]).length){prompts=`<div class="preview-prompts">${block.prompts.slice(0,4).map(p=>`<span>${esc(p)}</span>`).join('')}</div>`;}
    const eyebrow=block.eyebrow?`<div class="mini">${esc(block.eyebrow)}</div>`:'';
    const controls=slideMode?`<span class="slide-move-label" aria-hidden="true">✥ mover cabecera</span><button type="button" class="slide-resize-handle header-resize" title="Redimensionar cabecera" aria-label="Redimensionar cabecera">↘</button>`:'';
    canvasHeader.innerHTML=`${controls}${eyebrow}<h1>${esc(block.title)}</h1>${body?`<p>${multiline(body)}</p>`:''}${prompts}`;
    if(slideMode)bindSlideHeaderPointer();else canvasHeader.onpointerdown=null;
  }

  function resetBuilderCanvasScrollNow(){
    const canvas=$('canvas');
    if(!canvas)return;
    try{canvas.scrollTo({top:0,left:0,behavior:'auto'});}catch(_){canvas.scrollTop=0;canvas.scrollLeft=0;}
    canvas.scrollTop=0;canvas.scrollLeft=0;
  }
  function scheduleBuilderCanvasReset(){
    resetBuilderCanvasScrollNow();
    requestAnimationFrame(()=>{resetBuilderCanvasScrollNow();requestAnimationFrame(resetBuilderCanvasScrollNow);});
  }

  function renderSectionBar(){
    if(!sectionBar)return;
    const block=activeBlock();
    if(!block){sectionBar.innerHTML='';sectionBar.classList.add('hidden');return;}
    const sections=block.sections||[];const current=activeSection(block);const slideMode=isSlideMode(block);const noun=slideMode?'Diapositiva':'Sección';
    sectionBar.classList.remove('hidden');sectionBar.classList.toggle('slide-section-bar',slideMode);
    sectionBar.innerHTML=`<div class="section-tabs">${sections.map((section,index)=>`<button type="button" class="section-tab${section.id===current?.id?' active':''}" data-builder-section="${esc(section.id)}"><span>${String(index+1).padStart(2,'0')}</span><strong>${esc(section.title||`${noun} ${index+1}`)}</strong><small>${section.components?.length||0} elemento${(section.components?.length||0)===1?'':'s'}</small></button>`).join('')}</div><button type="button" id="quickAddSection" class="section-add-btn" ${sections.length>=16?'disabled':''}>+ ${noun}</button>`;
    sectionBar.querySelectorAll('[data-builder-section]').forEach(button=>button.addEventListener('click',()=>{
      selectedSectionId=button.dataset.builderSection;selectedComponentId=null;renderAll();scheduleBuilderCanvasReset();
    }));
    sectionBar.querySelector('#quickAddSection')?.addEventListener('click',addSection);
  }

  function weightedColumns(count,mode,ratios=[]){
    if(mode==='leftWide'&&count>1)return ['2fr',...Array(count-1).fill('1fr')].join(' ');
    if(mode==='rightWide'&&count>1)return [...Array(count-1).fill('1fr'),'2fr'].join(' ');
    if(mode==='custom')return Array.from({length:count},(_,i)=>`${clamp(ratios[i],0.5,4,1)}fr`).join(' ');
    return `repeat(${count},minmax(0,1fr))`;
  }
  function previewTable(component){
    const rows=Math.round(clamp(component.rows,1,20,3)),cols=Math.round(clamp(component.cols,1,10,3));
    const cells=normalizeMatrix(component.cells,rows,cols),mode=['auto','equal','custom'].includes(component.style?.tableMode)?component.style.tableMode:'auto';
    const density=['auto','compact','comfortable'].includes(component.style?.tableDensity)?component.style.tableDensity:'auto';
    const sticky=component.style?.stickyHeader!==false,zebra=component.style?.zebraRows!==false;
    let colgroup='';
    if(mode!=='auto'){
      const weights=mode==='equal'?Array(cols).fill(1):Array.from({length:cols},(_,i)=>clamp(component.style?.columnRatios?.[i],0.5,4,1));
      const total=weights.reduce((a,b)=>a+b,0)||1;colgroup=`<colgroup>${weights.map(w=>`<col style="width:${((w/total)*100).toFixed(3)}%">`).join('')}</colgroup>`;
    }
    const hasHeader=component.headerRow!==false&&rows>0;
    const header=hasHeader?`<thead><tr>${cells[0].map(cell=>`<th scope="col">${esc(cell).replace(/\n/g,'<br>')}</th>`).join('')}</tr></thead>`:'';
    const dataRows=hasHeader?cells.slice(1):cells;
    const body=dataRows.map(row=>`<tr>${row.map(cell=>`<td>${esc(cell).replace(/\n/g,'<br>')}</td>`).join('')}</tr>`).join('');
    const classes=[`table-mode-${mode}`,cols>=6?'table-many-cols':'',cols>=9?'table-very-wide':'',sticky&&hasHeader?'sticky-header':'',zebra?'zebra-rows':'',`table-density-${density}`].filter(Boolean).join(' ');
    return `<div class="preview-table-heading">${component.kicker?`<span>${esc(component.kicker)}</span>`:''}${component.title?`<h3>${esc(component.title)}</h3>`:''}</div><div class="preview-table-wrap ${classes}" data-cols="${cols}"><table>${colgroup}${header}<tbody>${body}</tbody></table></div>`;
  }

  function previewColumns(component){
    const count=Math.round(clamp(component.columnCount??component.columns?.length,1,6,3));const items=normalizeColumns(component.columns,count);const mode=component.style?.columnMode||'equal';
    return `<div class="preview-columns-heading">${component.kicker?`<span>${esc(component.kicker)}</span>`:''}${component.title?`<h3>${esc(component.title)}</h3>`:''}</div><div class="preview-columns-grid" style="grid-template-columns:${weightedColumns(count,mode,component.style?.columnRatios)}">${items.map((item,i)=>`<section><b>${esc(item.title||`Columna ${i+1}`)}</b><p>${multiline(item.text||'')}</p></section>`).join('')}</div>`;
  }
  function previewListBlocks(component){
    const blocks=normalizeListBlocks(component.blocks);
    const rawPerRow=String(component.style?.blocksPerRow||'auto');
    const autoCols=Math.max(1,Math.min(4,blocks.length||1));
    const cols=rawPerRow==='auto'?autoCols:Math.max(1,Math.min(6,Number(rawPerRow)||autoCols));
    const presentation=['dividers','cards','clean'].includes(component.style?.blockPresentation)?component.style.blockPresentation:'dividers';
    return `<div class="preview-list-blocks list-blocks-${presentation}" style="--preview-list-block-cols:${cols}">${blocks.map((block,index)=>`<section class="preview-list-block"><b>${esc(block.title||`Bloque ${index+1}`)}</b><ul>${(block.items||[]).map(item=>`<li>${esc(item)}</li>`).join('')}</ul></section>`).join('')}</div>`;
  }

  function previewComponent(component,index=0,total=1,slideMode=false){
    const variant=['default','soft','accent','outline','transparent'].includes(component.style?.variant)?component.style.variant:'default';
    const s=component.style||{};
    if(slideMode)ensureSlidePlacement(component,index,total);
    const classes=['builder-component',`variant-${variant}`,`shadow-${safeShadow(s.shadow)}`,safeCssColor(s.backgroundColor)?'custom-bg':'',safeCssColor(s.borderColor)?'custom-border':'',safeCssColor(s.textColor)?'custom-text':'',safeCssColor(s.accentColor)?'custom-accent':'',Number(s.minHeight)>0?'custom-min-height':'',s.forceGrid===true?'manual-grid':'',component.type==='spacer'?'spacer':'',component.type==='divider'?'divider':'',component.type==='table'?'table-preview-component':'',component.type==='columns'?'columns-preview-component':'',component.type==='chart'?'chart-preview-component':'',slideMode?'slide-free-component':'',component.id===selectedComponentId?'selected':''].filter(Boolean).join(' ');
    let body='';
    if(component.type==='metric')body=`<div class="component-type">${esc(component.kicker)}</div><div class="metric">${esc(component.value)}</div><p>${multiline(component.note)}</p>`;
    else if(component.type==='list')body=`<div class="component-type">${esc(component.kicker)}</div><h3>${esc(component.title)}</h3>${component.listMode==='blocks'?previewListBlocks(component):`<ul>${(component.items||[]).map(i=>`<li>${esc(i)}</li>`).join('')}</ul>`}`;
    else if(component.type==='table')body=previewTable(component);
    else if(component.type==='columns')body=previewColumns(component);
    else if(component.type==='spacer')body=`<p>Espacio ${esc(component.size||'medio')}</p>`;
    else if(component.type==='divider')body=`<div class="preview-divider"></div>`;
    else if(component.type==='image'){
      const src=String(component.src||'').trim();
      body=`${src?`<img src="${esc(src)}" alt="${esc(component.alt||'')}">`:`<div class="preview-image-placeholder">Imagen</div>`}${component.caption?`<figcaption>${multiline(component.caption)}</figcaption>`:''}`;
    } else if(component.type==='chart') body=chartHTML(component);
    else body=`<div class="component-type">${esc(component.kicker||typeLabel(component.type))}</div><h3>${esc(component.title)}</h3>${component.text?`<p>${multiline(component.text)}</p>`:''}`;
    const slideControls=slideMode?`<span class="slide-drag-hint" title="Arrastrar libremente">✥</span><button type="button" class="slide-resize-handle component-resize" title="Cambiar tamaño" aria-label="Cambiar tamaño">↘</button>`:'';
    return `<article class="${classes}" draggable="${slideMode?'false':'true'}" data-id="${component.id}" style="${componentPreviewVars(component)}${slideMode?`;${slideBoxStyle(component,index,total)}`:''}">${slideControls}<div class="component-top"><span class="component-type">${typeLabel(component.type)}</span>${slideMode?'':`<span class="drag-handle" title="Arrastrar">⋮⋮</span>`}</div>${body}</article>`;
  }

  function focusBlockEditor(){
    if(!activeBlock())return;
    selectedComponentId=null;
    renderAll();
  }

  function slidePointerMetrics(){
    const rect=slideSurface?.getBoundingClientRect();
    if(!rect||rect.width<10||rect.height<10)return null;
    return {rect,width:rect.width,height:rect.height};
  }
  function bindSlideComponentPointer(node){
    const component=components().find(item=>item.id===node.dataset.id);if(!component)return;
    const resize=node.querySelector('.component-resize');
    node.onpointerdown=event=>{
      if(event.button!==0)return;
      const isResize=!!event.target.closest('.component-resize');
      if(!isResize&&event.target.closest('button,input,textarea,select,a'))return;
      const metrics=slidePointerMetrics();if(!metrics)return;
      ensureSlidePlacement(component,components().indexOf(component),components().length);
      const s=component.style||{};const start={x:event.clientX,y:event.clientY,sx:Number(s.slideX),sy:Number(s.slideY),sw:Number(s.slideW),sh:Number(s.slideH)};
      const mode=isResize?'resize':'move';
      node.setPointerCapture?.(event.pointerId);event.preventDefault();event.stopPropagation();
      const move=ev=>{
        const dx=(ev.clientX-start.x)/metrics.width*100,dy=(ev.clientY-start.y)/metrics.height*100;
        if(mode==='move'){
          s.slideX=clamp(snapSlideValue(start.sx+dx),0,100-s.slideW,start.sx);
          s.slideY=clamp(snapSlideValue(start.sy+dy),0,100-s.slideH,start.sy);
        }else{
          s.slideW=clamp(snapSlideValue(start.sw+dx),4,100-s.slideX,start.sw);
          s.slideH=clamp(snapSlideValue(start.sh+dy),4,100-s.slideY,start.sh);
        }
        node.style.setProperty('--slide-x',`${s.slideX}%`);node.style.setProperty('--slide-y',`${s.slideY}%`);node.style.setProperty('--slide-w',`${s.slideW}%`);node.style.setProperty('--slide-h',`${s.slideH}%`);
      };
      const end=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',end);touchBlock();markDirty();renderInspector();};
      window.addEventListener('pointermove',move);window.addEventListener('pointerup',end,{once:true});
    };
  }
  function bindSlideHeaderPointer(){
    const block=activeBlock();if(!block||!isSlideMode(block))return;
    const resize=canvasHeader.querySelector('.header-resize');
    canvasHeader.onpointerdown=event=>{
      if(event.button!==0)return;const isResize=!!event.target.closest('.header-resize');if(!isResize&&event.target.closest('button,input,textarea,select,a'))return;
      const metrics=slidePointerMetrics();if(!metrics)return;
      block.publicView=normalizePublicView(block.publicView||{},block);const box=block.publicView.headerBox;
      const start={x:event.clientX,y:event.clientY,bx:box.x,by:box.y,bw:box.w,bh:box.h};const mode=isResize?'resize':'move';
      canvasHeader.setPointerCapture?.(event.pointerId);event.preventDefault();event.stopPropagation();
      const move=ev=>{
        const dx=(ev.clientX-start.x)/metrics.width*100,dy=(ev.clientY-start.y)/metrics.height*100;
        if(mode==='move'){box.x=clamp(snapSlideValue(start.bx+dx),0,100-box.w,start.bx);box.y=clamp(snapSlideValue(start.by+dy),0,100-box.h,start.by);}
        else{box.w=clamp(snapSlideValue(start.bw+dx),8,100-box.x,start.bw);box.h=clamp(snapSlideValue(start.bh+dy),8,100-box.y,start.bh);}
        canvasHeader.style.setProperty('--slide-header-x',`${box.x}%`);canvasHeader.style.setProperty('--slide-header-y',`${box.y}%`);canvasHeader.style.setProperty('--slide-header-w',`${box.w}%`);canvasHeader.style.setProperty('--slide-header-h',`${box.h}%`);
      };
      const end=()=>{window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',end);touchBlock(block);markDirty();renderInspector();};
      window.addEventListener('pointermove',move);window.addEventListener('pointerup',end,{once:true});
    };
  }

  function renderComponents(){
    const block=activeBlock();
    if(!block){componentCanvas.innerHTML='';return;}
    const list=components();const slideMode=isSlideMode(block);
    if(slideMode)initializeSlideLayout(block,{currentOnly:true});
    componentCanvas.classList.toggle('slide-component-canvas',slideMode);
    componentCanvas.innerHTML=list.map((component,index)=>previewComponent(component,index,list.length,slideMode)).join('');
    componentCanvas.querySelectorAll('.builder-component').forEach(node=>{
      node.addEventListener('click',event=>{if(event.target.closest('.slide-resize-handle'))return;selectedComponentId=node.dataset.id;renderAll();});
      if(slideMode){bindSlideComponentPointer(node);return;}
      node.addEventListener('dragstart',event=>{dragComponentId=node.dataset.id;paletteType=null;node.classList.add('dragging');event.dataTransfer.effectAllowed='move';event.dataTransfer.setData('text/plain',dragComponentId);});
      node.addEventListener('dragend',()=>{dragComponentId=null;node.classList.remove('dragging');document.querySelectorAll('.builder-component.drag-over').forEach(n=>n.classList.remove('drag-over'));});
      node.addEventListener('dragover',event=>{event.preventDefault();if(dragComponentId&&dragComponentId!==node.dataset.id)node.classList.add('drag-over');});
      node.addEventListener('dragleave',()=>node.classList.remove('drag-over'));
      node.addEventListener('drop',event=>{
        event.preventDefault();event.stopPropagation();node.classList.remove('drag-over');
        if(paletteType){addComponent(paletteType,components().findIndex(c=>c.id===node.dataset.id));paletteType=null;return;}
        if(dragComponentId&&dragComponentId!==node.dataset.id)reorderComponent(dragComponentId,node.dataset.id);
      });
    });
  }

  function field(label,value,onInput,{type='text',placeholder='',options=null,min=null,max=null,step=null,event=null}={}){
    const wrap=document.createElement('div');wrap.className='field';
    const lab=document.createElement('label');lab.textContent=label;wrap.appendChild(lab);
    let input;
    if(options){input=document.createElement('select');options.forEach(([val,text])=>{const o=document.createElement('option');o.value=val;o.textContent=text;input.appendChild(o);});input.value=String(value??'');}
    else if(type==='textarea'){input=document.createElement('textarea');input.value=value??'';}
    else{input=document.createElement('input');input.type=type;input.value=value??'';if(min!==null)input.min=min;if(max!==null)input.max=max;if(step!==null)input.step=step;}
    if(placeholder)input.placeholder=placeholder;
    const eventName=event||(options?'change':'input');
    input.addEventListener(eventName,()=>onInput(type==='number'?Number(input.value):input.value,input));
    wrap.appendChild(input);return wrap;
  }
  function rangeField(label,value,min,max,step,onInput){
    const wrap=document.createElement('div');wrap.className='field';const lab=document.createElement('label');lab.textContent=label;wrap.appendChild(lab);
    const row=document.createElement('div');row.className='range-field';
    const range=document.createElement('input');range.type='range';range.min=min;range.max=max;range.step=step;range.value=clamp(value,min,max,min);
    const number=document.createElement('input');number.type='number';number.min=min;number.max=max;number.step=step;number.value=range.value;
    range.addEventListener('input',()=>{number.value=range.value;onInput(Number(range.value));});
    number.addEventListener('input',()=>{const v=clamp(number.value,min,max,min);range.value=v;onInput(v);});
    row.append(range,number);wrap.appendChild(row);return wrap;
  }
  function checkbox(label,value,onInput){const wrap=document.createElement('label');wrap.className='check-row';const input=document.createElement('input');input.type='checkbox';input.checked=!!value;input.addEventListener('change',()=>onInput(input.checked));wrap.append(input,document.createTextNode(label));return wrap;}
  function section(title,...nodes){const wrap=document.createElement('div');wrap.className='inspector-section';const head=document.createElement('div');head.className='section-label';head.textContent=title;wrap.append(head,...nodes.filter(Boolean));return wrap;}
  function note(text){const p=document.createElement('div');p.className='inline-note';p.textContent=text;return p;}
  function button(text,onClick,{danger=false}={}){const b=document.createElement('button');b.type='button';b.className=`mini-btn${danger?' danger-text':''}`;b.textContent=text;b.addEventListener('click',onClick);return b;}

  function updateGeneral(path,value){setPath(draft,path,value);markDirty();renderCanvasHeader();}
  function updateBlock(path,value,{full=false}={}){const block=activeBlock();if(!block)return;setPath(block,path,value);touchBlock(block);markDirty();if(full)renderAll();else{renderBlockList();renderCanvasHeader();updateCollabControls();}}
  function updateComponent(path,value){const cmp=selectedComponent();if(!cmp)return;setPath(cmp,path,value);touchBlock();markDirty();renderComponents();updateCollabControls();}

  function durationEditor(block){
    const total=Math.max(1,Math.round(Number(block.duration)||1));const minutes=Math.floor(total/60),seconds=total%60;
    const wrap=document.createElement('div');wrap.className='field';const lab=document.createElement('label');lab.textContent='Duración del bloque';wrap.appendChild(lab);
    const row=document.createElement('div');row.className='two-fields';
    const minField=field('Minutos',minutes,v=>{block.duration=Math.max(1,Math.round(v)*60+(block.duration%60));markDirty();renderBlockList();},{type:'number',min:0,max:180,step:1});
    const secField=field('Segundos',seconds,v=>{const mins=Math.floor(block.duration/60);block.duration=Math.max(1,mins*60+Math.max(0,Math.min(59,Math.round(v))));markDirty();renderBlockList();},{type:'number',min:0,max:59,step:1});
    row.append(minField,secField);wrap.appendChild(row);return wrap;
  }

  function renderGeneralInspector(){
    inspectorHint.textContent='Configuración general';
    const timerEnabled=draft.presentation?.timerEnabled===true;
    const autoAdvance=draft.presentation?.autoAdvance===true;
    const showDurations=draft.presentation?.showDurations===true;

    const presentationSection=section('Presentación y controles públicos',
      checkbox('Mostrar barra de recorrido',draft.presentation?.showAgendaBar!==false,v=>updateGeneral('presentation.showAgendaBar',v)),
      field('Texto de los bloques en la barra',draft.presentation?.agendaTextMode||'full',v=>{updateGeneral('presentation.agendaTextMode',v);},{options:[['full','Nombre + número'],['numbers','Solo números'],['dots','Solo indicadores / puntos']]}),
      checkbox('Mostrar texto “Agenda / bloques”',draft.presentation?.showAgendaHeading!==false,v=>updateGeneral('presentation.showAgendaHeading',v)),
      checkbox('Mostrar marca / logo',draft.presentation?.showBrand!==false,v=>updateGeneral('presentation.showBrand',v)),
      checkbox('Mostrar subtítulo de la marca',draft.presentation?.showBrandSubtitle!==false,v=>updateGeneral('presentation.showBrandSubtitle',v)),
      checkbox('Mostrar bloque actual en la cabecera',draft.presentation?.showTopMeta!==false,v=>updateGeneral('presentation.showTopMeta',v)),
      checkbox('Mostrar botones Anterior / Siguiente',draft.presentation?.showFooterNav!==false,v=>updateGeneral('presentation.showFooterNav',v)),
      checkbox('Mostrar botón Pantalla completa',draft.presentation?.showFullscreenButton!==false,v=>updateGeneral('presentation.showFullscreenButton',v)),
      rangeField('Redondeado del escenario (px)',draft.presentation?.stageRadius??26,0,48,1,v=>updateGeneral('presentation.stageRadius',v)),
      rangeField('Separación general de la interfaz (px)',draft.presentation?.shellGap??9,2,24,1,v=>updateGeneral('presentation.shellGap',v)),
      rangeField('Opacidad de barras y controles (%)',draft.presentation?.chromeOpacity??94,40,100,1,v=>updateGeneral('presentation.chromeOpacity',v)),
      note('El pie de la presentación queda deliberadamente limpio: solo navegación y, si lo activas, los controles de tiempo. La barra superior puede quedarse con nombres, números o puntos.'),
      checkbox('Mostrar cronómetro',timerEnabled,v=>{
        setPath(draft,'presentation.timerEnabled',v);
        if(!v)setPath(draft,'presentation.autoAdvance',false);
        markDirty();renderAll();
      }),
      checkbox('Cambiar automáticamente al terminar cada bloque',autoAdvance,v=>{
        setPath(draft,'presentation.autoAdvance',v);
        if(v)setPath(draft,'presentation.timerEnabled',true);
        markDirty();renderAll();
      }),
      checkbox('Mostrar duración de cada bloque en la agenda',showDurations,v=>{updateGeneral('presentation.showDurations',v);renderBlockList();})
    );

    const interfaceNodes=[
      field('Título de agenda',draft.ui?.agendaLabel||'Agenda',v=>updateGeneral('ui.agendaLabel',v)),
      field('Palabra para “Bloque 1 de 7”',draft.ui?.blockLabel||'Bloque',v=>updateGeneral('ui.blockLabel',v)),
      field('Texto para contador de roles',draft.ui?.rolesLabel||'roles',v=>updateGeneral('ui.rolesLabel',v)),
      field('Botón anterior',draft.ui?.previousLabel||'',v=>updateGeneral('ui.previousLabel',v)),
      field('Botón siguiente',draft.ui?.nextLabel||'',v=>updateGeneral('ui.nextLabel',v)),
      field('Botón hacia preguntas',draft.ui?.questionsLabel||'',v=>updateGeneral('ui.questionsLabel',v))
    ];

    inspector.append(
      presentationSection,
      section('Marca',
        field('Nombre',draft.brand?.name||'',v=>updateGeneral('brand.name',v)),
        field('Iniciales / marca corta',draft.brand?.mark||'TB',v=>updateGeneral('brand.mark',v)),
        field('Subtítulo superior',draft.brand?.subtitle||'',v=>updateGeneral('brand.subtitle',v),{type:'textarea'}),
        note('Aquí puedes editar el texto “Sesión ejecutiva por roles” que aparece debajo de Talentboard.')
      ),
      section('Textos de la interfaz',...interfaceNodes),
      ...(timerEnabled?[section('Textos del cronómetro',
        field('Etiqueta del cronómetro del bloque',draft.ui?.currentBlockLabel||'',v=>updateGeneral('ui.currentBlockLabel',v)),
        field('Etiqueta del cronómetro total',draft.ui?.totalTimeLabel||'',v=>updateGeneral('ui.totalTimeLabel',v)),
        field('Estado durante la sesión',draft.ui?.progressRunning||'',v=>updateGeneral('ui.progressRunning',v)),
        field('Texto de tiempo añadido',draft.ui?.progressAdded||'',v=>updateGeneral('ui.progressAdded',v)),
        field('Texto al pausar',draft.ui?.pausedLabel||'',v=>updateGeneral('ui.pausedLabel',v))
      )]:[]),
      section('Tema visual',
        field('Fondo principal',draft.theme?.background||'#07111f',v=>{updateGeneral('theme.background',v);applyBuilderTheme();},{type:'color'}),
        field('Fondo secundario',draft.theme?.background2||'#0a1728',v=>updateGeneral('theme.background2',v),{type:'color'}),
        field('Texto principal',draft.theme?.text||'#f5f7fb',v=>{updateGeneral('theme.text',v);applyBuilderTheme();},{type:'color'}),
        field('Texto secundario',draft.theme?.muted||'#91a4bd',v=>{updateGeneral('theme.muted',v);applyBuilderTheme();},{type:'color'}),
        field('Acento principal',draft.theme?.accent||'#72e6c6',v=>{updateGeneral('theme.accent',v);applyBuilderTheme();},{type:'color'}),
        field('Acento secundario',draft.theme?.accent2||'#7fa6ff',v=>{updateGeneral('theme.accent2',v);applyBuilderTheme();},{type:'color'}),
        ...(timerEnabled?[field('Aviso de 30 segundos',draft.theme?.danger||'#ff5e69',v=>updateGeneral('theme.danger',v),{type:'color'})]:[])
      )
    );
  }

  function renderBlockInspector(block){
    inspectorHint.textContent='Bloque actual';
    inspector.append(
      section('Estructura',
        checkbox('Bloque activo en la presentación',block.enabled!==false,v=>updateBlock('enabled',v)),
        field('Tipo de bloque',block.kind,v=>updateBlock('kind',v,{full:true}),{options:[['role','Rol / contenido'],['intro','Presentación'],['questions','Preguntas / cierre']]}),
        field('Nombre en la agenda',block.navTitle||'',v=>updateBlock('navTitle',v)),
        ...((draft.presentation?.timerEnabled===true||draft.presentation?.showDurations===true)?[durationEditor(block)]:[])
      )
    );
    if(block.kind==='role'){
      inspector.append(section('Colaboración',
        field('Responsable del rol',roleOwner(block),v=>updateBlock('collaboration.owner',v),{placeholder:'Ej. Carlos'}),
        note('Este nombre solo se usa como referencia dentro del constructor y en el archivo JSON del rol. No aparece en la presentación.'),
        button('Exportar este rol',exportCurrentRole)
      ));
    }

    if(block.kind==='role'){
      const view=normalizePublicView(block.publicView||{},block);
      const slideModel=view.presentationModel==='slides';
      const applyPreset=(preset)=>{
        const presets={
          executive:{enabled:true,preset:'executive',showHeader:true,showDescription:true,showRoleIndex:true,showSectionBar:true,headerStyle:'split',stagePadding:30,componentGap:12,contentMaxWidth:1600},
          impact:{enabled:true,preset:'impact',showHeader:true,showDescription:true,showRoleIndex:false,showSectionBar:true,headerStyle:'stacked',stagePadding:42,componentGap:16,contentMaxWidth:1540},
          minimal:{enabled:true,preset:'minimal',showHeader:true,showDescription:false,showRoleIndex:false,showSectionBar:true,headerStyle:'compact',stagePadding:24,componentGap:10,contentMaxWidth:1700}
        };
        block.publicView={...view,...presets[preset]};touchBlock(block);markDirty();renderAll();
      };
      const changePresentationModel=(value)=>{
        block.publicView=normalizePublicView(block.publicView||{},block);block.publicView.presentationModel=value;
        if(value==='slides')initializeSlideLayout(block);
        touchBlock(block);markDirty();renderAll();scheduleBuilderCanvasReset();
      };
      const presetActions=document.createElement('div');presetActions.className='preset-grid';
      presetActions.append(button('Ejecutivo',()=>applyPreset('executive')),button('Impacto',()=>applyPreset('impact')),button('Minimal',()=>applyPreset('minimal')));
      const slideTools=slideModel?[
        note('Modo Diapositivas: la cabecera y cada componente son objetos libres. Arrastra para mover; usa ↘ para redimensionar. Las posiciones se guardan como porcentajes para adaptarse mejor al proyector.'),
        rangeField('Ajuste a cuadrícula (%)',view.slideGrid,1,10,1,v=>updateBlock('publicView.slideGrid',v,{full:true})),
        rangeField('Cabecera · X (%)',view.headerBox.x,0,92,1,v=>updateBlock('publicView.headerBox.x',v,{full:true})),
        rangeField('Cabecera · Y (%)',view.headerBox.y,0,90,1,v=>updateBlock('publicView.headerBox.y',v,{full:true})),
        rangeField('Cabecera · ancho (%)',view.headerBox.w,8,100-view.headerBox.x,1,v=>updateBlock('publicView.headerBox.w',v,{full:true})),
        rangeField('Cabecera · alto (%)',view.headerBox.h,8,100-view.headerBox.y,1,v=>updateBlock('publicView.headerBox.h',v,{full:true})),
        rangeField('Cabecera · capa',view.headerBox.z,0,50,1,v=>updateBlock('publicView.headerBox.z',v,{full:true})),
        button('Restablecer posición de cabecera',resetSlideHeader),
        button('Organizar esta diapositiva automáticamente',autoLayoutCurrentSlide),
        button('Separar elementos en diapositivas',splitCurrentSectionIntoSlides)
      ]:[];
      const flowTools=!slideModel?[
        field('Composición de cabecera',view.headerStyle,v=>updateBlock('publicView.headerStyle',v,{full:true}),{options:[['split','Título + descripción en paralelo'],['stacked','Título y descripción apilados'],['compact','Cabecera compacta']]}),
        rangeField('Margen interior del escenario (px)',view.stagePadding,12,84,1,v=>updateBlock('publicView.stagePadding',v,{full:true})),
        rangeField('Separación entre componentes (px)',view.componentGap,4,40,1,v=>updateBlock('publicView.componentGap',v,{full:true})),
        rangeField('Ancho máximo del contenido (px)',view.contentMaxWidth,760,1900,10,v=>updateBlock('publicView.contentMaxWidth',v,{full:true}))
      ]:[];
      inspector.append(section('Presentación pública de este rol',
        field('Modelo de presentación',view.presentationModel,changePresentationModel,{options:[['flow','Flujo · diseño automático'],['slides','Diapositivas · posición libre']]}),
        checkbox('Aplicar diseño optimizado para público',view.enabled,v=>updateBlock('publicView.enabled',v,{full:true})),
        note(slideModel?'Cada sección de este rol funciona como una diapositiva independiente. “Siguiente” puede recorrerlas automáticamente o seguir la ruta manual que definas.':'El modo Flujo conserva el diseño adaptable de las versiones anteriores.'),
        ...slideTools,
        presetActions,
        checkbox('Mostrar cabecera del rol',view.showHeader,v=>updateBlock('publicView.showHeader',v,{full:true})),
        checkbox('Mostrar descripción del rol',view.showDescription,v=>updateBlock('publicView.showDescription',v,{full:true})),
        checkbox('Mostrar contador 01 / 05',view.showRoleIndex,v=>updateBlock('publicView.showRoleIndex',v,{full:true})),
        checkbox(slideModel?'Mostrar selector de diapositivas':'Mostrar pestañas de secciones',view.showSectionBar,v=>updateBlock('publicView.showSectionBar',v,{full:true})),
        checkbox('Mostrar nombre de este rol en la barra superior',view.showAgendaText,v=>updateBlock('publicView.showAgendaText',v,{full:true})),
        ...flowTools,
        field('Fondo del rol',view.backgroundMode,v=>{updateBlock('publicView.backgroundMode',v,{full:true});renderInspector();},{options:[['inherit','Usar fondo general'],['solid','Color sólido'],['gradient','Degradado']]}),
        ...(view.backgroundMode!=='inherit'?[field('Color de fondo 1',view.background,v=>updateBlock('publicView.background',v,{full:true}),{type:'color'})]:[]),
        ...(view.backgroundMode==='gradient'?[field('Color de fondo 2',view.background2,v=>updateBlock('publicView.background2',v,{full:true}),{type:'color'})]:[]),
        field('Acento propio del rol',view.accent||draft.theme?.accent||'#72e6c6',v=>updateBlock('publicView.accent',v,{full:true}),{type:'color'}),
        field('Color de texto del rol',view.text||draft.theme?.text||'#f5f7fb',v=>updateBlock('publicView.text',v,{full:true}),{type:'color'}),
        button('Volver a colores generales',()=>{block.publicView.accent='';block.publicView.text='';touchBlock(block);markDirty();renderAll();})
      ));
    }

    const contentNodes=[
      field('Etiqueta superior',block.eyebrow||'',v=>updateBlock('eyebrow',v)),
      field('Título principal',block.title||'',v=>updateBlock('title',v),{type:'textarea'})
    ];
    if(block.kind==='role')contentNodes.push(field('Descripción',block.tagline||'',v=>updateBlock('tagline',v),{type:'textarea'}));
    else contentNodes.push(field('Subtítulo',block.subtitle||'',v=>updateBlock('subtitle',v),{type:'textarea'}));
    if(block.kind==='questions')contentNodes.push(field('Preguntas sugeridas (una por línea)',(block.prompts||[]).join('\n'),v=>{block.prompts=v.split('\n').map(x=>x.trim()).filter(Boolean);markDirty();renderCanvasHeader();},{type:'textarea'}));
    inspector.append(section('Contenido del bloque',...contentNodes));

    const currentSection=activeSection(block);
    const slideModel=isSlideMode(block);const sectionNoun=slideModel?'Diapositiva':'Sección';
    if(currentSection)currentSection.navigation=normalizeSlideNavigation(currentSection.navigation);
    const sectionOps=document.createElement('div');sectionOps.className='inspector-actions section-actions';
    sectionOps.append(button(`← ${sectionNoun}`,()=>moveSection(-1)),button(`${sectionNoun} →`,()=>moveSection(1)),button('Duplicar',duplicateCurrentSection),button('Eliminar',deleteSection,{danger:true}));
    const navigationNodes=slideModel&&currentSection?[
      field('Al pulsar Siguiente',currentSection.navigation.next,v=>updateSlideNavigation('next',v),{options:slideNavigationOptions('next')}),
      field('Al pulsar Anterior',currentSection.navigation.prev,v=>updateSlideNavigation('prev',v),{options:slideNavigationOptions('prev')}),
      note('Automático recorre primero las diapositivas de este rol. Al terminar, continúa al siguiente bloque. También puedes enviar el botón a una diapositiva concreta, saltar directamente de rol o desactivarlo.')
    ]:[];
    inspector.append(section(slideModel?'Diapositivas del rol':'Secciones del bloque',
      field(`Nombre de la ${sectionNoun.toLowerCase()} actual`,currentSection?.title||'Principal',renameSection),
      note(`${block.sections?.length||1} de 16 ${slideModel?'diapositivas':'secciones'} máximas. ${slideModel?'Solo se presenta una escena a la vez.':'Solo se muestra una sección a la vez, así el contenido no queda apilado.'}`),
      ...navigationNodes,
      sectionOps,
      button(`+ Agregar ${sectionNoun.toLowerCase()}`,addSection),
      ...(block.sections?.length<3?[button(`Crear estructura de 3 ${slideModel?'diapositivas':'secciones'}`,createThreeSections)]:[]),
      ...(slideModel?[button('Separar los elementos actuales en diapositivas',splitCurrentSectionIntoSlides),note('En modo Diapositivas puedes colocar el título del rol y cualquier componente libremente dentro de una escena 16:9.')]:[note('Puedes dejar el contenido original en “Principal” y usar las otras secciones para gráficos, tablas, competencias u otra información.')])
    ));

    const typography=[
      rangeField('Tamaño del título (px)',getPath(block,'style.titleSize',block.kind==='role'?72:86),20,150,1,v=>updateBlock('style.titleSize',v)),
      rangeField('Tamaño del texto (px)',getPath(block,'style.bodySize',17),9,40,1,v=>updateBlock('style.bodySize',v)),
      rangeField('Tamaño de etiqueta (px)',getPath(block,'style.eyebrowSize',10),7,24,1,v=>updateBlock('style.eyebrowSize',v)),
      field('Familia tipográfica',getPath(block,'style.fontFamily','inherit'),v=>updateBlock('style.fontFamily',v),{options:[['inherit','Heredar general'],['system','Sans / moderna'],['serif','Serif / editorial'],['rounded','Redondeada'],['mono','Monoespaciada']]}),
      rangeField('Peso del título',getPath(block,'style.titleWeight',950),400,950,50,v=>updateBlock('style.titleWeight',v)),
      rangeField('Interlineado del texto',getPath(block,'style.bodyLineHeight',1.5),1.1,2,.05,v=>updateBlock('style.bodyLineHeight',v)),
      field(block.kind==='role'?'Alineación del encabezado del rol':'Alineación',getPath(block,'style.align',block.kind==='role'?'left':'center'),v=>updateBlock('style.align',v,{full:true}),{options:[['left','Izquierda'],['center','Centro'],['right','Derecha']]}),
      ...(block.kind==='role'?[note('Esta alineación mueve de forma coherente la etiqueta, el título, la descripción y el contador del rol en la presentación pública y personal.')]:[])
    ];
    if(block.kind==='role'){
      typography.push(field('Distribución de columnas',getPath(block,'style.layout','balanced'),v=>updateBlock('style.layout',v),{options:[['balanced','Equilibrada'],['content','Más espacio al contenido'],['title','Más espacio al título']]}));
    }
    inspector.append(section('Tipografía y distribución',...typography));

    const actions=document.createElement('div');actions.className='inspector-actions';
    actions.append(button('↑ Mover bloque',()=>moveBlock(-1)),button('↓ Mover bloque',()=>moveBlock(1)),button('Duplicar bloque',duplicateBlock),button('Eliminar bloque',deleteBlock,{danger:true}));
    inspector.append(section('Acciones del bloque',actions));
  }

  function imageUploadControl(component){
    const label=document.createElement('label');label.className='upload-btn';label.textContent='Subir imagen desde este equipo';
    const input=document.createElement('input');input.type='file';input.accept='image/*';
    input.addEventListener('change',async()=>{
      const file=input.files?.[0];if(!file)return;
      if(!file.type.startsWith('image/')){alert('Selecciona un archivo de imagen.');return;}
      const localMode=await detectLocalServer();
      const limitBytes=localMode?12*1024*1024:1.5*1024*1024;
      if(file.size>limitBytes){
        alert(localMode?'La imagen supera 12 MB. Redúcela antes de cargarla para mantener fluido el constructor.':'La imagen es muy pesada para el guardado del navegador. Usa una imagen de hasta 1.5 MB, una URL o inicia el proyecto con INICIAR_LOCAL.bat.');
        return;
      }
      const reader=new FileReader();reader.onload=()=>{component.src=reader.result;markDirty();renderComponents();toast(localMode?'Imagen cargada · se guardará en el archivo local':'Imagen cargada en el proyecto');};reader.readAsDataURL(file);
    });
    label.appendChild(input);return label;
  }

  function resizeTable(component,rows,cols){
    rows=Math.round(clamp(rows,1,20,3));cols=Math.round(clamp(cols,1,10,3));
    component.cells=normalizeMatrix(component.cells,rows,cols);component.rows=rows;component.cols=cols;
    component.style ||= {};component.style.columnRatios=Array.from({length:cols},(_,i)=>clamp(component.style.columnRatios?.[i],0.5,4,1));
  }
  function resizeColumns(component,count){
    count=Math.round(clamp(count,1,6,3));component.columns=normalizeColumns(component.columns,count);component.columnCount=count;
    component.style ||= {};component.style.columnRatios=Array.from({length:count},(_,i)=>clamp(component.style.columnRatios?.[i],0.5,4,1));
  }
  function ratioEditor(component,count,label){
    const wrap=document.createElement('div');wrap.className='ratio-editor';
    const title=document.createElement('div');title.className='inline-note';title.textContent=label;wrap.appendChild(title);
    for(let i=0;i<count;i++){
      wrap.appendChild(rangeField(`Columna ${i+1} (proporción)`,clamp(component.style?.columnRatios?.[i],0.5,4,1),0.5,4,0.1,v=>{
        component.style ||= {};component.style.columnRatios ||= [];component.style.columnRatios[i]=v;markDirty();renderComponents();
      }));
    }
    return wrap;
  }
  function tablePasteControl(component){
    const wrap=document.createElement('div');wrap.className='table-paste-box';
    const help=document.createElement('div');help.className='inline-note';help.textContent='Extra: pega directamente un rango copiado desde Excel, Word, Google Sheets o LibreOffice. Se detectarán filas y columnas automáticamente.';
    const area=document.createElement('textarea');area.placeholder='Pega aquí los datos copiados de tu hoja de cálculo…';area.rows=4;
    const apply=button('Pegar datos en la tabla',()=>{
      const raw=area.value.replace(/\r/g,'').trimEnd();if(!raw.trim()){toast('Pega primero algunos datos');return;}
      const parsed=raw.split('\n').map(line=>line.split('\t'));
      const rows=Math.min(20,Math.max(1,parsed.length));
      const cols=Math.min(10,Math.max(1,...parsed.map(row=>row.length)));
      resizeTable(component,rows,cols);
      for(let r=0;r<rows;r++)for(let c=0;c<cols;c++)component.cells[r][c]=String(parsed[r]?.[c]??'');
      markDirty();renderAll();toast(`Datos pegados: ${rows} × ${cols}`);
    });
    apply.classList.add('wide-action');
    wrap.append(help,area,apply);return wrap;
  }

  function tableCellEditor(component){
    resizeTable(component,component.rows,component.cols);
    const wrap=document.createElement('div');wrap.className='cell-editor-wrap';
    const help=document.createElement('div');help.className='inline-note';help.textContent='Cada cuadro crece automáticamente con el texto. Puedes escribir varias líneas dentro de una celda.';wrap.appendChild(help);
    const scroller=document.createElement('div');scroller.className='cell-editor-scroll';
    const grid=document.createElement('div');grid.className='cell-editor-grid';grid.style.gridTemplateColumns=`repeat(${component.cols},minmax(92px,1fr))`;
    component.cells.forEach((row,r)=>row.forEach((value,c)=>{
      const box=document.createElement('label');box.className=`cell-editor-cell${component.headerRow!==false&&r===0?' header':''}`;
      const meta=document.createElement('span');meta.textContent=`${String.fromCharCode(65+c)}${r+1}`;
      const input=document.createElement('textarea');input.value=value;input.rows=2;input.addEventListener('input',()=>{component.cells[r][c]=input.value;markDirty();renderComponents();});
      box.append(meta,input);grid.appendChild(box);
    }));
    scroller.appendChild(grid);wrap.appendChild(scroller);
    const ops=document.createElement('div');ops.className='table-ops';
    ops.append(
      button('+ Fila',()=>{resizeTable(component,component.rows+1,component.cols);markDirty();renderAll();}),
      button('− Fila',()=>{if(component.rows<=1)return;resizeTable(component,component.rows-1,component.cols);markDirty();renderAll();}),
      button('+ Columna',()=>{resizeTable(component,component.rows,component.cols+1);markDirty();renderAll();}),
      button('− Columna',()=>{if(component.cols<=1)return;resizeTable(component,component.rows,component.cols-1);markDirty();renderAll();})
    );wrap.appendChild(ops);return wrap;
  }
  function columnsContentEditor(component){
    resizeColumns(component,component.columnCount??component.columns?.length);
    const wrap=document.createElement('div');wrap.className='columns-content-editor';
    component.columns.forEach((item,i)=>{
      const group=document.createElement('div');group.className='column-content-card';
      const head=document.createElement('strong');head.textContent=`Columna ${i+1}`;
      const title=document.createElement('input');title.value=item.title||'';title.placeholder=`Título columna ${i+1}`;title.addEventListener('input',()=>{component.columns[i].title=title.value;markDirty();renderComponents();});
      const text=document.createElement('textarea');text.value=item.text||'';text.placeholder='Contenido';text.rows=3;text.addEventListener('input',()=>{component.columns[i].text=text.value;markDirty();renderComponents();});
      group.append(head,title,text);wrap.appendChild(group);
    });return wrap;
  }

  function ensureListBlocks(component,count=3){
    component.blocks=normalizeListBlocks(component.blocks);
    while(component.blocks.length<Math.max(1,count)&&component.blocks.length<10){
      component.blocks.push({id:uid('list-block'),title:`Bloque ${component.blocks.length+1}`,items:['Primer punto','Segundo punto']});
    }
    return component.blocks;
  }
  function addListBlock(component){
    ensureListBlocks(component,1);
    if(component.blocks.length>=10){toast('Máximo 10 bloques por lista');return;}
    component.blocks.push({id:uid('list-block'),title:`Bloque ${component.blocks.length+1}`,items:['Primer punto','Segundo punto']});
    touchBlock();markDirty();renderAll();
  }
  function moveListBlock(component,index,delta){
    ensureListBlocks(component,1);const target=index+delta;
    if(target<0||target>=component.blocks.length)return;
    [component.blocks[index],component.blocks[target]]=[component.blocks[target],component.blocks[index]];
    touchBlock();markDirty();renderAll();
  }
  function duplicateListBlock(component,index){
    ensureListBlocks(component,1);if(component.blocks.length>=10){toast('Máximo 10 bloques por lista');return;}
    const copy=clone(component.blocks[index]);copy.id=uid('list-block');copy.title=`${copy.title||`Bloque ${index+1}`} copia`;
    component.blocks.splice(index+1,0,copy);touchBlock();markDirty();renderAll();
  }
  function deleteListBlock(component,index){
    ensureListBlocks(component,1);if(component.blocks.length<=1){toast('La lista por bloques necesita al menos un bloque');return;}
    component.blocks.splice(index,1);touchBlock();markDirty();renderAll();
  }
  function listBlocksEditor(component){
    ensureListBlocks(component,3);
    const wrap=document.createElement('div');wrap.className='list-block-editor';
    component.blocks.forEach((block,index)=>{
      const card=document.createElement('div');card.className='list-block-editor-card';
      const head=document.createElement('div');head.className='list-block-editor-head';
      const strong=document.createElement('strong');strong.textContent=`Bloque ${index+1}`;
      const ops=document.createElement('div');ops.className='list-block-mini-actions';
      ops.append(button('←',()=>moveListBlock(component,index,-1)),button('→',()=>moveListBlock(component,index,1)),button('Duplicar',()=>duplicateListBlock(component,index)),button('Eliminar',()=>deleteListBlock(component,index),{danger:true}));
      head.append(strong,ops);
      const title=document.createElement('input');title.type='text';title.value=block.title||'';title.placeholder=`Título del bloque ${index+1}`;
      title.addEventListener('input',()=>{component.blocks[index].title=title.value;touchBlock();markDirty();renderComponents();});
      const items=document.createElement('textarea');items.rows=4;items.value=(block.items||[]).join('\n');items.placeholder='Un elemento por línea';
      items.addEventListener('input',()=>{component.blocks[index].items=items.value.split('\n').map(x=>x.trim()).filter(Boolean);touchBlock();markDirty();renderComponents();});
      card.append(head,title,items);wrap.appendChild(card);
    });
    const add=button('+ Agregar bloque',()=>addListBlock(component));add.classList.add('wide-action');wrap.appendChild(add);
    return wrap;
  }

  function renderComponentInspector(component){
    inspectorHint.textContent=typeLabel(component.type);
    const block=activeBlock();
    const backToBlock=button(`← Editar bloque: ${block?.navTitle||block?.title||'actual'}`,focusBlockEditor);
    backToBlock.classList.add('wide-action');
    const slideMode=isSlideMode(block);const unitName=slideMode?'diapositiva':'sección';
    const selectionNodes=[backToBlock,note(slideMode?'Arrastra el elemento directamente por el lienzo. Usa el tirador ↘ para cambiar su ancho y alto.':'También puedes hacer clic en el encabezado grande del lienzo para volver a editar el rol o bloque.')];
    if((block?.sections?.length||0)>1){
      selectionNodes.push(field(`Mover elemento a ${unitName}`,activeSection(block)?.id||'',v=>moveComponentToSection(v),{options:block.sections.map((section,index)=>[section.id,`${String(index+1).padStart(2,'0')} · ${section.title||`${slideMode?'Diapositiva':'Sección'} ${index+1}`}`])}));
    }
    if(slideMode)selectionNodes.push(button('Mover este elemento a nueva diapositiva',moveSelectedToNewSlide));
    inspector.append(section('Selección',...selectionNodes));
    const content=[];
    if(component.type==='card')content.push(field('Etiqueta',component.kicker||'',v=>updateComponent('kicker',v)),field('Título',component.title||'',v=>updateComponent('title',v)),field('Texto',component.text||'',v=>updateComponent('text',v),{type:'textarea'}),checkbox('Tarjeta destacada',component.featured,v=>updateComponent('featured',v)));
    else if(component.type==='metric')content.push(field('Etiqueta',component.kicker||'',v=>updateComponent('kicker',v)),field('Valor',component.value||'',v=>updateComponent('value',v)),field('Nota',component.note||'',v=>updateComponent('note',v),{type:'textarea'}));
    else if(component.type==='text')content.push(field('Etiqueta',component.kicker||'',v=>updateComponent('kicker',v)),field('Título',component.title||'',v=>updateComponent('title',v)),field('Texto',component.text||'',v=>updateComponent('text',v),{type:'textarea'}),note('Los saltos de línea se conservan. Usa una línea vacía entre dos textos para crear una separación de párrafo, por ejemplo: Equipo: [línea vacía] Programa:'));
    else if(component.type==='list'){
      content.push(
        field('Etiqueta',component.kicker||'',v=>updateComponent('kicker',v)),
        field('Título',component.title||'',v=>updateComponent('title',v)),
        field('Tipo de lista',component.listMode||'simple',v=>{
          component.listMode=v;
          if(v==='blocks'){ensureListBlocks(component,3);component.style ||= {};component.style.span=12;}
          touchBlock();markDirty();renderAll();
        },{options:[['simple','Lista simple'],['blocks','Lista por bloques / competencias']]}),
        ...(component.listMode==='blocks'?[note('Cada bloque tiene su propio título y sus propias viñetas. Puedes agregar, duplicar, eliminar y reordenar bloques manualmente.'),listBlocksEditor(component)]:[field('Elementos (uno por línea)',(component.items||[]).join('\n'),v=>{component.items=v.split('\n').map(x=>x.trim()).filter(Boolean);markDirty();renderComponents();},{type:'textarea'})])
      );
    }
    else if(component.type==='image')content.push(field('URL o ruta de imagen',component.src||'',v=>updateComponent('src',v),{placeholder:'https://... o assets/imagen.jpg'}),imageUploadControl(component),field('Texto alternativo',component.alt||'',v=>updateComponent('alt',v)),field('Pie de imagen',component.caption||'',v=>updateComponent('caption',v),{type:'textarea'}));
    else if(component.type==='table'){
      resizeTable(component,component.rows,component.cols);
      content.push(field('Etiqueta opcional',component.kicker||'',v=>updateComponent('kicker',v)),field('Título opcional',component.title||'',v=>updateComponent('title',v)),
        field('Filas',component.rows,v=>{resizeTable(component,v,component.cols);markDirty();renderAll();},{type:'number',min:1,max:20,step:1,event:'change'}),
        field('Columnas',component.cols,v=>{resizeTable(component,component.rows,v);markDirty();renderAll();},{type:'number',min:1,max:10,step:1,event:'change'}),
        checkbox('Usar la primera fila como encabezado',component.headerRow!==false,v=>{component.headerRow=v;markDirty();renderAll();}),tablePasteControl(component),tableCellEditor(component));
    }
    else if(component.type==='columns'){
      resizeColumns(component,component.columnCount??component.columns?.length);
      content.push(field('Etiqueta opcional',component.kicker||'',v=>updateComponent('kicker',v)),field('Título opcional',component.title||'',v=>updateComponent('title',v)),
        field('Cantidad de columnas',component.columnCount,v=>{resizeColumns(component,v);markDirty();renderAll();},{type:'number',min:1,max:6,step:1,event:'change'}),columnsContentEditor(component));
    }
    else if(component.type==='chart'){
      const actualChartType=resolveChartType(component,parseChartText(component.seriesText));
      const badgeValue=component.chartBadgeText===null?chartKindLabel(component.chartType==='smart'?actualChartType:component.chartType):String(component.chartBadgeText??'');
      content.push(field('Etiqueta',component.kicker||'',v=>updateComponent('kicker',v)),field('Título',component.title||'',v=>updateComponent('title',v)),field('Nota breve',component.note||'',v=>updateComponent('note',v),{type:'textarea'}),field('Tipo de gráfico',component.chartType||'smart',v=>{updateComponent('chartType',v);renderComponents();renderInspector();},{options:[['smart','Modo inteligente'],['bar','Barras'],['hbar','Barras horizontales'],['line','Líneas'],['area','Área'],['donut','Donut']]}),checkbox('Mostrar texto del tipo de gráfico',getPath(component,'style.showTypeBadge',true),v=>updateComponent('style.showTypeBadge',v)),field('Texto mostrado junto al título',badgeValue,v=>{component.chartBadgeText=v;markDirty();renderComponents();},{placeholder:'Déjalo vacío para ocultarlo'}),button('Usar nombre automático del gráfico',()=>{component.chartBadgeText=null;markDirty();renderAll();}),note('Puedes desactivar la etiqueta completa o borrar su texto. El tipo de gráfico seguirá funcionando aunque no se muestre su nombre.'),chartPresetControl(component),chartDataEditor(component));
    }
    else if(component.type==='spacer')content.push(field('Tamaño',component.size||'medium',v=>updateComponent('size',v),{options:[['small','Pequeño'],['medium','Mediano'],['large','Grande']]}));
    else if(component.type==='divider')content.push(note('Separador visual. Usa los controles de ancho para decidir cuánto espacio horizontal ocupa.'));
    else {
      if(component.type!=='section')content.push(field('Etiqueta',component.kicker||'',v=>updateComponent('kicker',v)));
      content.push(field('Título',component.title||'',v=>updateComponent('title',v)),field('Texto',component.text||'',v=>updateComponent('text',v),{type:'textarea'}));
    }
    inspector.append(section(component.type==='table'?'Contenido y celdas':component.type==='columns'?'Contenido de columnas':'Contenido',...content));

    if(slideMode){
      const list=components(),index=list.indexOf(component);ensureSlidePlacement(component,index,list.length);const s=component.style||{};
      const alignRow=document.createElement('div');alignRow.className='slide-align-actions';
      alignRow.append(button('← Izq.',()=>alignSlideComponent('left',null)),button('↔ Centro',()=>alignSlideComponent('center',null)),button('Der. →',()=>alignSlideComponent('right',null)),button('↑ Arriba',()=>alignSlideComponent(null,'top')),button('↕ Medio',()=>alignSlideComponent(null,'middle')),button('↓ Abajo',()=>alignSlideComponent(null,'bottom')));
      inspector.append(section('Posición en la diapositiva',
        note('X/Y/Ancho/Alto se expresan como porcentaje de la diapositiva. Puedes escribir valores exactos o mover/redimensionar directamente con el mouse.'),
        rangeField('X (%)',s.slideX,0,96,1,v=>{component.style.slideX=Math.min(v,100-component.style.slideW);markDirty();renderComponents();}),
        rangeField('Y (%)',s.slideY,0,94,1,v=>{component.style.slideY=Math.min(v,100-component.style.slideH);markDirty();renderComponents();}),
        rangeField('Ancho (%)',s.slideW,4,100-s.slideX,1,v=>{component.style.slideW=v;markDirty();renderComponents();}),
        rangeField('Alto (%)',s.slideH,4,100-s.slideY,1,v=>{component.style.slideH=v;markDirty();renderComponents();}),
        alignRow,
        button('Restablecer posición automática',resetSelectedSlidePlacement)
      ));
    }

    const style=[
      field('Ancho exacto en la cuadrícula',getPath(component,'style.span',6),v=>updateComponent('style.span',Number(v)),{options:[[1,'1/12'],[2,'2/12'],[3,'3/12'],[4,'4/12'],[5,'5/12'],[6,'6/12'],[7,'7/12'],[8,'8/12'],[9,'9/12'],[10,'10/12'],[11,'11/12'],[12,'12/12 · ancho completo']]}),
      field('Columna inicial',String(getPath(component,'style.columnStart','auto')),v=>updateComponent('style.columnStart',v),{options:[['auto','Automática'],['1','1'],['2','2'],['3','3'],['4','4'],['5','5'],['6','6'],['7','7'],['8','8'],['9','9'],['10','10'],['11','11'],['12','12']]}),
      field('Alineación',getPath(component,'style.align','left'),v=>updateComponent('style.align',v),{options:[['left','Izquierda'],['center','Centro'],['right','Derecha']]})
    ];
    if(!['spacer','divider'].includes(component.type)){
      style.push(field('Apariencia',getPath(component,'style.variant','default'),v=>updateComponent('style.variant',v),{options:[['default','Normal'],['soft','Suave'],['accent','Acento'],['outline','Solo borde'],['transparent','Transparente']]}));
      style.push(rangeField('Espaciado externo del cuadro (px)',getPath(component,'style.padding',20),0,60,1,v=>updateComponent('style.padding',v)));
      style.push(rangeField('Redondeado (px)',getPath(component,'style.radius',20),0,50,1,v=>updateComponent('style.radius',v)));
    }
    if(component.type==='image'){
      style.push(rangeField('Altura de imagen (px)',getPath(component,'style.imageHeight',240),80,620,5,v=>updateComponent('style.imageHeight',v)));
      style.push(field('Ajuste de imagen',getPath(component,'style.imageFit','cover'),v=>updateComponent('style.imageFit',v),{options:[['cover','Cubrir'],['contain','Contener'],['fill','Estirar']]}));
    }
    if(component.type==='list'&&component.listMode==='blocks'){
      style.push(field('Bloques por fila',String(getPath(component,'style.blocksPerRow','auto')),v=>updateComponent('style.blocksPerRow',v),{options:[['auto','Automático'],['2','2 bloques'],['3','3 bloques'],['4','4 bloques'],['5','5 bloques'],['6','6 bloques']]}));
      style.push(field('Diseño de los bloques',getPath(component,'style.blockPresentation','dividers'),v=>updateComponent('style.blockPresentation',v),{options:[['dividers','Separadores verticales'],['cards','Tarjetas individuales'],['clean','Limpio / sin bordes']]}));
      style.push(rangeField('Separación entre bloques (px)',getPath(component,'style.blockGap',16),4,40,1,v=>updateComponent('style.blockGap',v)));
    }
    if(component.type==='table'){
      style.push(field('Ubicación dentro de un rol',getPath(component,'style.tablePlacement','auto'),v=>updateComponent('style.tablePlacement',v),{options:[['auto','Automática: 7+ columnas a ancho completo'],['panel','Mantener en panel de contenido'],['wide','Siempre a ancho completo']]}));
      style.push(field('Ajuste de columnas',getPath(component,'style.tableMode','auto'),v=>{updateComponent('style.tableMode',v);renderInspector();},{options:[['auto','Inteligente / ajustado al espacio'],['equal','Todas iguales'],['custom','Anchos personalizados']]}));
      style.push(field('Densidad',getPath(component,'style.tableDensity','auto'),v=>updateComponent('style.tableDensity',v),{options:[['auto','Automática según columnas'],['compact','Compacta'],['comfortable','Cómoda']]}));
      style.push(rangeField('Ancho mínimo de cada cuadro (px)',getPath(component,'style.minCellWidth',90),40,280,5,v=>updateComponent('style.minCellWidth',v)));
      style.push(note('Con 6 o más columnas el modo inteligente prioriza que la tabla quepa limpia en pantalla y puede reducir automáticamente el ancho, la letra y el relleno de las celdas.'));
      style.push(rangeField('Espacio dentro de cada cuadro (px)',getPath(component,'style.cellPadding',11),3,30,1,v=>updateComponent('style.cellPadding',v)));
      style.push(rangeField('Altura visible máxima de la tabla (px)',getPath(component,'style.tableMaxHeight',360),160,700,10,v=>updateComponent('style.tableMaxHeight',v)));
      style.push(checkbox('Mantener encabezado visible al desplazar',getPath(component,'style.stickyHeader',true),v=>updateComponent('style.stickyHeader',v)));
      style.push(checkbox('Alternar sombreado entre filas',getPath(component,'style.zebraRows',true),v=>updateComponent('style.zebraRows',v)));
      if(getPath(component,'style.tableMode','auto')==='custom')style.push(ratioEditor(component,component.cols,'Controla qué columnas son más anchas. El texto seguirá ajustándose en varias líneas.'));
    }
    if(component.type==='columns'){
      style.push(field('Distribución interna',getPath(component,'style.columnMode','equal'),v=>{updateComponent('style.columnMode',v);renderInspector();},{options:[['equal','Columnas iguales'],['leftWide','Primera más ancha'],['rightWide','Última más ancha'],['custom','Personalizada']]}));
      style.push(rangeField('Separación entre columnas (px)',getPath(component,'style.columnGap',12),0,50,1,v=>updateComponent('style.columnGap',v)));
      style.push(rangeField('Altura mínima de los cuadros (px)',getPath(component,'style.columnMinHeight',90),40,360,5,v=>updateComponent('style.columnMinHeight',v)));
      if(getPath(component,'style.columnMode','equal')==='custom')style.push(ratioEditor(component,component.columnCount,'Define la proporción de ancho de cada columna.'));
    }
    if(component.type==='chart'){
      style.push(rangeField('Altura del gráfico (px)',getPath(component,'style.chartHeight',300),180,560,10,v=>updateComponent('style.chartHeight',v)));
      style.push(checkbox('Mostrar leyenda',getPath(component,'style.showLegend',true),v=>updateComponent('style.showLegend',v)));
      style.push(checkbox('Mostrar valores',getPath(component,'style.showValues',true),v=>updateComponent('style.showValues',v)));
      style.push(checkbox('Mostrar resumen',getPath(component,'style.showSummary',true),v=>updateComponent('style.showSummary',v)));
      style.push(checkbox('Mostrar retícula',getPath(component,'style.showGrid',true),v=>updateComponent('style.showGrid',v)));
      style.push(field('Escala del gráfico',getPath(component,'style.scaleMode','auto'),v=>{updateComponent('style.scaleMode',v);renderInspector();},{options:[['auto','Automática'],['fixed','Fija / personalizada']]}));
      if(getPath(component,'style.scaleMode','auto')==='fixed'){
        style.push(field('Valor mínimo',getPath(component,'style.scaleMin',0),v=>updateComponent('style.scaleMin',Number(v)),{type:'number',step:1}));
        style.push(field('Valor máximo',getPath(component,'style.scaleMax',25),v=>updateComponent('style.scaleMax',Number(v)),{type:'number',step:1}));
        style.push(field('Intervalo de la escala',getPath(component,'style.tickStep',5),v=>updateComponent('style.tickStep',Number(v)),{type:'number',min:0.01,step:1}));
        style.push(checkbox('Mostrar valor como “20 / 25”',getPath(component,'style.showScaleReference',false),v=>updateComponent('style.showScaleReference',v)));
      }
      if(['line','area','smart'].includes(component.chartType||'smart'))style.push(checkbox('Suavizar líneas',getPath(component,'style.smoothLines',true),v=>updateComponent('style.smoothLines',v)));
      if((component.chartType||'smart')==='donut')style.push(rangeField('Apertura interior del donut',getPath(component,'style.donutHole',64),42,82,1,v=>updateComponent('style.donutHole',v)));
      style.push(note('El modo inteligente decide entre donut, líneas o barras según la cantidad de datos y el tipo de etiquetas.'));
    }
    inspector.append(section('Tamaño y apariencia',...style));

    const advancedStyle=[
      checkbox('Forzar posición y ancho exactos aunque sea el único elemento',getPath(component,'style.forceGrid',false),v=>updateComponent('style.forceGrid',v)),
      rangeField('Altura mínima (px)',getPath(component,'style.minHeight',0),0,700,5,v=>updateComponent('style.minHeight',v)),
      rangeField('Margen superior (px)',getPath(component,'style.marginTop',0),0,100,1,v=>updateComponent('style.marginTop',v)),
      rangeField('Margen inferior (px)',getPath(component,'style.marginBottom',0),0,100,1,v=>updateComponent('style.marginBottom',v)),
      rangeField('Opacidad (%)',getPath(component,'style.opacity',100),0,100,1,v=>updateComponent('style.opacity',v)),
      rangeField('Giro (°)',getPath(component,'style.rotate',0),-12,12,1,v=>updateComponent('style.rotate',v)),
      rangeField('Escala (%)',getPath(component,'style.scale',100),70,130,1,v=>updateComponent('style.scale',v)),
      rangeField('Desplazamiento X (px)',getPath(component,'style.offsetX',0),-160,160,1,v=>updateComponent('style.offsetX',v)),
      rangeField('Desplazamiento Y (px)',getPath(component,'style.offsetY',0),-160,160,1,v=>updateComponent('style.offsetY',v)),
      rangeField('Capa / profundidad',getPath(component,'style.zIndex',1),0,20,1,v=>updateComponent('style.zIndex',v)),
      rangeField('Grosor de borde (px)',getPath(component,'style.borderWidth',1),0,8,1,v=>updateComponent('style.borderWidth',v)),
      field('Sombra',getPath(component,'style.shadow','soft'),v=>updateComponent('style.shadow',v),{options:[['none','Sin sombra'],['soft','Suave'],['medium','Media'],['strong','Fuerte']]}),
      field('Fondo personalizado',getPath(component,'style.backgroundColor','#142238')||'#142238',v=>updateComponent('style.backgroundColor',v),{type:'color'}),
      field('Borde personalizado',getPath(component,'style.borderColor','#2a3d56')||'#2a3d56',v=>updateComponent('style.borderColor',v),{type:'color'}),
      field('Texto personalizado',getPath(component,'style.textColor','#f5f7fb')||'#f5f7fb',v=>updateComponent('style.textColor',v),{type:'color'}),
      field('Acento personalizado',getPath(component,'style.accentColor','#72e6c6')||'#72e6c6',v=>updateComponent('style.accentColor',v),{type:'color'}),
      button('Quitar colores personalizados',()=>{component.style.backgroundColor='';component.style.borderColor='';component.style.textColor='';component.style.accentColor='';markDirty();renderAll();}),
      (()=>{const row=document.createElement('div');row.className='grid-align-actions';row.append(button('← Izquierda',()=>alignComponentGrid('left')),button('↔ Centro',()=>alignComponentGrid('center')),button('Derecha →',()=>alignComponentGrid('right')),button('Auto',()=>alignComponentGrid('auto')));return row;})(),
      note('Los desplazamientos, giro y escala sirven para ajustes finos tipo PowerPoint. En pantallas pequeñas se neutralizan automáticamente para conservar legibilidad.')
    ];
    inspector.append(section('Diseño avanzado',...advancedStyle));

    const typo=[];
    typo.push(field('Familia tipográfica',getPath(component,'style.fontFamily','inherit'),v=>updateComponent('style.fontFamily',v),{options:[['inherit','Heredar del bloque'],['system','Sans / moderna'],['serif','Serif / editorial'],['rounded','Redondeada'],['mono','Monoespaciada']]}));
    if(['card','text','list','section','callout','table','columns','chart'].includes(component.type))typo.push(rangeField('Tamaño del título (px)',getPath(component,'style.titleSize',20),11,64,1,v=>updateComponent('style.titleSize',v)));
    if(!['divider','spacer'].includes(component.type))typo.push(rangeField('Peso del título / valor',getPath(component,'style.titleWeight',800),400,950,50,v=>updateComponent('style.titleWeight',v)));
    if(!['divider','spacer'].includes(component.type))typo.push(rangeField('Interlineado',getPath(component,'style.bodyLineHeight',1.5),1.1,2,.05,v=>updateComponent('style.bodyLineHeight',v)));
    if(!['divider','spacer','table'].includes(component.type))typo.push(rangeField('Tamaño del texto (px)',getPath(component,'style.bodySize',component.type==='metric'?11:13),8,36,1,v=>updateComponent('style.bodySize',v)));
    if(['card','metric','text','list','callout','table','columns','chart'].includes(component.type))typo.push(rangeField('Tamaño de etiqueta (px)',getPath(component,'style.kickerSize',9),7,24,1,v=>updateComponent('style.kickerSize',v)));
    if(component.type==='metric')typo.push(rangeField('Tamaño del valor (px)',getPath(component,'style.valueSize',48),18,92,1,v=>updateComponent('style.valueSize',v)));
    if(component.type==='table')typo.push(rangeField('Tamaño del texto de las celdas (px)',getPath(component,'style.tableFontSize',12),8,28,1,v=>updateComponent('style.tableFontSize',v)));
    if(component.type==='columns')typo.push(rangeField('Tamaño del título de cada columna (px)',getPath(component,'style.columnTitleSize',14),9,36,1,v=>updateComponent('style.columnTitleSize',v)));
    if(typo.length)inspector.append(section('Tipografía del elemento',...typo));

    const styleActions=document.createElement('div');styleActions.className='inspector-actions';
    styleActions.append(button('Copiar estilo',()=>{styleClipboard=clone(component.style||{});toast('Estilo copiado');}),button('Pegar estilo',()=>{if(!styleClipboard){toast('Primero copia el estilo de otro elemento');return;}component.style={...(component.style||{}),...clone(styleClipboard)};markDirty();renderAll();toast('Estilo aplicado');}),button('Restablecer estilo',()=>{component.style=clone(createComponent(component.type).style||{});markDirty();renderAll();}));
    inspector.append(section('Estilo rápido',styleActions));
    const actions=document.createElement('div');actions.className='inspector-actions';
    actions.append(button('↑ Subir',()=>moveSelected(-1)),button('↓ Bajar',()=>moveSelected(1)),button('Duplicar',duplicateSelected),button('Eliminar',deleteSelected,{danger:true}));
    inspector.append(section('Acciones',actions));
  }


  function renderInspector(){
    inspector.innerHTML='';const component=selectedComponent();const block=activeBlock();
    duplicateBtn.disabled=!component;deleteBtn.disabled=!component;
    const hasBlock=!!block;[blockUpBtn,blockDownBtn,duplicateBlockBtn,deleteBlockBtn].forEach(b=>b.disabled=!hasBlock);
    document.querySelectorAll('.palette-item').forEach(b=>b.disabled=!hasBlock);
    if(!block){renderGeneralInspector();return;}
    if(!component){renderBlockInspector(block);return;}
    renderComponentInspector(component);
  }

  function applyCanvasView(){
    const canvas=$('canvas');if(!canvas)return;
    canvas.style.setProperty('--builder-zoom',builderZoom.toFixed(2));
    canvas.classList.toggle('show-design-grid',builderGridVisible);
    if(zoomLabel)zoomLabel.textContent=`${Math.round(builderZoom*100)}%`;
    if(gridToggleBtn)gridToggleBtn.classList.toggle('active',builderGridVisible);
  }
  function setBuilderZoom(value){builderZoom=Math.max(.6,Math.min(1.5,Math.round(value*10)/10));applyCanvasView();}
  function alignComponentGrid(position){
    const cmp=selectedComponent();if(!cmp)return;cmp.style||={};const span=Math.max(1,Math.min(12,Math.round(Number(cmp.style.span)||6)));
    if(position==='auto'){cmp.style.columnStart='auto';cmp.style.forceGrid=false;}
    else{cmp.style.forceGrid=true;cmp.style.columnStart=position==='left'?'1':position==='right'?String(13-span):String(Math.floor((12-span)/2)+1);}
    markDirty();renderAll();
  }

  function renderAll(){renderBlockList();renderCanvasHeader();renderSectionBar();renderComponents();renderInspector();updateCollabControls();}

  function addSection(){
    const block=activeBlock();if(!block)return;
    block.sections ||= [];
    if(block.sections.length>=16){toast(`Cada bloque admite hasta 16 ${isSlideMode(block)?'diapositivas':'secciones'}`);return;}
    const noun=isSlideMode(block)?'Diapositiva':'Sección';
    const next=normalizeSection({title:`${noun} ${block.sections.length+1}`,navigation:{next:'auto',prev:'auto'},components:[]},block.sections.length);
    block.sections.push(next);selectedSectionId=next.id;selectedComponentId=null;touchBlock(block);markDirty();renderAll();
    scheduleBuilderCanvasReset();
    toast(`${noun} ${block.sections.length} creada`);
  }
  function createThreeSections(){
    const block=activeBlock();if(!block)return;
    block.sections ||= [];const noun=isSlideMode(block)?'Diapositiva':'Sección';
    while(block.sections.length<3)block.sections.push(normalizeSection({title:`${noun} ${block.sections.length+1}`,navigation:{next:'auto',prev:'auto'},components:[]},block.sections.length));
    selectedSectionId=block.sections[0]?.id||null;selectedComponentId=null;touchBlock(block);markDirty();renderAll();
    scheduleBuilderCanvasReset();
    toast(`Estructura de 3 ${isSlideMode(block)?'diapositivas':'secciones'} lista`);
  }
  function renameSection(value){const current=activeSection();if(!current)return;current.title=String(value);touchBlock();markDirty();renderSectionBar();}
  function moveSection(delta){const block=activeBlock(),current=activeSection(block);if(!block||!current)return;const i=block.sections.findIndex(section=>section.id===current.id),j=i+delta;if(j<0||j>=block.sections.length)return;[block.sections[i],block.sections[j]]=[block.sections[j],block.sections[i]];touchBlock(block);markDirty();renderAll();}
  function deleteSection(){const block=activeBlock(),current=activeSection(block);if(!block||!current)return;if(block.sections.length<=1){toast(`Debe quedar al menos una ${isSlideMode(block)?'diapositiva':'sección'}`);return;}if(current.components?.length&&!confirm(`La ${isSlideMode(block)?'diapositiva':'sección'} “${current.title}” contiene ${current.components.length} elemento(s). ¿Eliminarla?`))return;const i=block.sections.findIndex(section=>section.id===current.id);block.sections.splice(i,1);selectedSectionId=block.sections[Math.max(0,i-1)]?.id||block.sections[0]?.id||null;selectedComponentId=null;touchBlock(block);markDirty();renderAll();scheduleBuilderCanvasReset();}
  function moveComponentToSection(targetSectionId){
    const block=activeBlock(),current=activeSection(block);if(!block||!current||!selectedComponentId)return;
    const target=block.sections?.find(section=>section.id===targetSectionId);if(!target||target.id===current.id)return;
    const index=current.components.findIndex(component=>component.id===selectedComponentId);if(index<0)return;
    const [item]=current.components.splice(index,1);target.components ||= [];target.components.push(item);selectedSectionId=target.id;touchBlock(block);markDirty();renderAll();scrollSelectedComponentIntoView();toast(`Elemento movido a ${target.title||`otra ${isSlideMode(block)?'diapositiva':'sección'}`}`);
  }

  function createComponent(type){
    const base={id:uid(type),type,style:{span:['text','section','callout','image','table','columns','chart','divider','spacer'].includes(type)?12:6,columnStart:'auto',align:'left',variant:'default',padding:['spacer','divider'].includes(type)?0:20,radius:['section','divider','spacer'].includes(type)?0:20,imageFit:'cover',minHeight:0,marginTop:0,marginBottom:0,opacity:100,rotate:0,scale:100,offsetX:0,offsetY:0,zIndex:1,borderWidth:1,shadow:'soft',forceGrid:false,fontFamily:'inherit',titleWeight:800,bodyLineHeight:1.5,backgroundColor:'',borderColor:'',textColor:'',accentColor:''}};
    if(type==='metric')return{...base,kicker:'Indicador',value:'75%',note:'Descripción del indicador',style:{...base.style,valueSize:48,bodySize:11,kickerSize:9}};
    if(type==='text')return{...base,kicker:'Nota',title:'Nuevo texto',text:'Escribe aquí una explicación o información adicional.',style:{...base.style,titleSize:23,bodySize:13,kickerSize:9}};
    if(type==='list')return{...base,kicker:'Puntos clave',title:'Nueva lista',listMode:'simple',items:['Primer punto','Segundo punto','Tercer punto'],blocks:[],style:{...base.style,titleSize:20,bodySize:13,kickerSize:9,blocksPerRow:'auto',blockPresentation:'dividers',blockGap:16}};
    if(type==='section')return{...base,title:'Nueva sección',text:'Subtítulo opcional para separar contenido.',style:{...base.style,titleSize:25,bodySize:13}};
    if(type==='callout')return{...base,kicker:'Destacado',title:'Mensaje importante',text:'Utiliza este bloque para resaltar una idea principal.',style:{...base.style,titleSize:22,bodySize:13,kickerSize:9,variant:'accent'}};
    if(type==='image')return{...base,src:'',alt:'',caption:'',style:{...base.style,imageHeight:240}};
    if(type==='table')return{...base,kicker:'Tabla',title:'Nueva tabla',rows:3,cols:3,headerRow:true,cells:[['Columna 1','Columna 2','Columna 3'],['Dato 1','Dato 2','Dato 3'],['Dato 4','Dato 5','Dato 6']],style:{...base.style,titleSize:18,kickerSize:9,tableFontSize:12,cellPadding:11,minCellWidth:90,tableMode:'auto',tablePlacement:'auto',tableDensity:'auto',tableMaxHeight:360,stickyHeader:true,zebraRows:true,columnRatios:[1,1,1]}};
    if(type==='columns')return{...base,kicker:'Distribución',title:'Contenido en columnas',columnCount:3,columns:[{title:'Columna 1',text:'Escribe aquí el primer contenido.'},{title:'Columna 2',text:'Escribe aquí el segundo contenido.'},{title:'Columna 3',text:'Escribe aquí el tercer contenido.'}],style:{...base.style,titleSize:18,bodySize:12,kickerSize:9,columnTitleSize:14,columnGap:12,columnMinHeight:90,columnMode:'equal',columnRatios:[1,1,1]}};
    if(type==='chart')return{...base,kicker:'Gráfico',title:'Indicadores del equipo',note:'El constructor puede elegir la visualización ideal automáticamente.',chartType:'smart',seriesText:'Product Manager | 84\nCTO | 72\nAdministración y Finanzas | 66\nCEO | 78\nMarketing | 69',style:{...base.style,titleSize:20,bodySize:12,kickerSize:9,chartHeight:300,showLegend:true,showValues:true,showSummary:true,showGrid:true,smoothLines:true,donutHole:64,scaleMode:'auto',scaleMin:0,scaleMax:100,tickStep:20,showScaleReference:false,showTypeBadge:true},chartBadgeText:null};
    if(type==='divider')return{...base};
    if(type==='spacer')return{...base,size:'medium'};
    return{...base,featured:false,kicker:'Nueva tarjeta',title:'Título de la tarjeta',text:'Agrega aquí la información que quieras mostrar.',style:{...base.style,titleSize:20,bodySize:13,kickerSize:9}};
  }


  function scrollSelectedComponentIntoView(){
    if(!selectedComponentId)return;
    requestAnimationFrame(()=>{
      const node=componentCanvas.querySelector(`[data-id="${CSS.escape(selectedComponentId)}"]`);
      if(node)node.scrollIntoView({behavior:'smooth',block:'center'});
    });
  }

  function addComponent(type,index=null,slidePoint=null){
    const block=activeBlock();if(!block){toast('Selecciona un bloque antes de agregar componentes');return;}
    const cmp=createComponent(type),list=components();
    if(index===null||index<0||index>list.length)list.push(cmp);else list.splice(index,0,cmp);
    if(isSlideMode(block)){
      ensureSlidePlacement(cmp,list.indexOf(cmp),list.length,{force:true});
      if(slidePoint){const s=cmp.style;s.slideX=clamp(snapSlideValue(slidePoint.x-s.slideW/2),0,100-s.slideW,s.slideX);s.slideY=clamp(snapSlideValue(slidePoint.y-s.slideH/2),0,100-s.slideH,s.slideY);}
    }
    selectedComponentId=cmp.id;touchBlock(block);markDirty();renderAll();scrollSelectedComponentIntoView();
  }
  function deleteSelected(){if(!selectedComponentId)return;const list=components();const i=list.findIndex(c=>c.id===selectedComponentId);if(i>=0)list.splice(i,1);selectedComponentId=null;touchBlock();markDirty();renderAll();}
  function duplicateSelected(){const cmp=selectedComponent();if(!cmp)return;const copy=clone(cmp);copy.id=uid(cmp.type);const list=components(),i=list.findIndex(c=>c.id===cmp.id);if(isSlideMode()){ensureSlidePlacement(copy,i+1,list.length+1);copy.style.slideX=clamp(Number(copy.style.slideX)+2,0,100-copy.style.slideW,copy.style.slideX);copy.style.slideY=clamp(Number(copy.style.slideY)+2,0,100-copy.style.slideH,copy.style.slideY);}list.splice(i+1,0,copy);selectedComponentId=copy.id;touchBlock();markDirty();renderAll();scrollSelectedComponentIntoView();}
  function moveSelected(delta){const list=components(),i=list.findIndex(c=>c.id===selectedComponentId),j=i+delta;if(i<0||j<0||j>=list.length)return;[list[i],list[j]]=[list[j],list[i]];markDirty();renderAll();}
  function reorderComponent(fromId,toId){const list=components(),from=list.findIndex(c=>c.id===fromId),to=list.findIndex(c=>c.id===toId);if(from<0||to<0)return;const[item]=list.splice(from,1);list.splice(to,0,item);selectedComponentId=item.id;markDirty();renderAll();}

  function createBlock(kind){
    const base={id:uid('block'),enabled:true,kind,duration:kind==='questions'?180:120,navTitle:kind==='role'?'Nuevo rol':kind==='intro'?'Nueva presentación':'Nuevas preguntas',eyebrow:kind==='role'?'Rol estratégico':kind==='intro'?'Inicio':'Cierre',title:kind==='role'?'Nuevo rol':kind==='intro'?'Nueva presentación':'Preguntas grupales',sections:[normalizeSection({title:'Principal',components:[]},0)],style:{titleSize:kind==='role'?72:86,bodySize:17,eyebrowSize:10,fontFamily:'inherit',titleWeight:950,bodyLineHeight:1.5,align:kind==='role'?'left':'center',layout:'balanced'},publicView:{enabled:true,preset:'executive',presentationModel:'flow',showHeader:true,showDescription:true,showRoleIndex:true,showSectionBar:true,showAgendaText:true,headerStyle:'split',headerBox:{x:4,y:5,w:42,h:20,z:20},slideGrid:2,backgroundMode:'inherit',background:'#0f1f35',background2:'#071220',accent:'',text:'',stagePadding:30,componentGap:12,contentMaxWidth:1600}};
    if(kind==='role')base.collaboration={owner:'',updatedAt:'',source:'local'};
    if(kind==='role')base.tagline='Describe aquí la responsabilidad principal de este rol.';
    else base.subtitle=kind==='questions'?'Espacio para conversación y cierre.':'';
    if(kind==='questions')base.prompts=['Primera pregunta','Segunda pregunta'];
    return base;
  }
  function addBlock(kind){const block=createBlock(kind);draft.blocks.push(block);selectedBlockId=block.id;selectedSectionId=block.sections?.[0]?.id||null;selectedComponentId=null;markDirty();renderAll();}
  function deleteBlock(){const block=activeBlock();if(!block)return;if(draft.blocks.length<=1){alert('Debe existir al menos un bloque.');return;}if(!confirm(`¿Eliminar el bloque “${block.navTitle||block.title}”?`))return;const i=draft.blocks.findIndex(b=>b.id===block.id);draft.blocks.splice(i,1);selectedBlockId=draft.blocks[Math.max(0,i-1)]?.id||draft.blocks[0]?.id||null;selectedSectionId=activeBlock()?.sections?.[0]?.id||null;selectedComponentId=null;markDirty();renderAll();}
  function duplicateBlock(){const block=activeBlock();if(!block)return;const copy=clone(block);copy.id=uid('block');copy.navTitle=`${copy.navTitle||copy.title} copia`;copy.sections=(copy.sections||[]).map(section=>({...section,id:uid('section'),components:(section.components||[]).map(c=>({...c,id:uid(c.type||'cmp')}))}));const i=draft.blocks.findIndex(b=>b.id===block.id);draft.blocks.splice(i+1,0,copy);selectedBlockId=copy.id;selectedSectionId=copy.sections?.[0]?.id||null;selectedComponentId=null;markDirty();renderAll();}
  function moveBlock(delta){const block=activeBlock();if(!block)return;const i=draft.blocks.findIndex(b=>b.id===block.id),j=i+delta;if(i<0||j<0||j>=draft.blocks.length)return;[draft.blocks[i],draft.blocks[j]]=[draft.blocks[j],draft.blocks[i]];markDirty();renderAll();}
  function reorderBlock(fromId,toId){const from=draft.blocks.findIndex(b=>b.id===fromId),to=draft.blocks.findIndex(b=>b.id===toId);if(from<0||to<0)return;const[item]=draft.blocks.splice(from,1);draft.blocks.splice(to,0,item);selectedBlockId=item.id;selectedComponentId=null;dragBlockId=null;markDirty();renderAll();}

  async function save(){
    flushHistory();draft.version=20;
    const raw=JSON.stringify(draft);

    // Preferred when the bundled local server is running: no browser quota limit.
    if(await detectLocalServer()){
      try{
        const result=await writeLocalProject(draft);
        // Keep a browser mirror only when it fits. Failure here is harmless because
        // local-data/project.json is now the source of truth for local work.
        try{writeBrowserProject(raw,{makeBackup:false});}catch(_){}
        persistenceMode='local-file';localServerAvailable=true;markSaved();broadcastSaved();
        const sizeMb=(Number(result.bytes||raw.length)/1024/1024).toFixed(2);
        toast(`Guardado en archivo local · ${sizeMb} MB`);
        return true;
      }catch(error){
        console.warn('No se pudo guardar mediante el servidor local; se intentará el navegador.',error);
        persistenceMode='browser';localServerAvailable=false;localServerChecked=false;
      }
    }

    try{
      const result=writeBrowserProject(raw,{makeBackup:true});
      markSaved();broadcastSaved();
      toast(result.clearedBackup?'Guardado. Se liberó una copia antigua que ocupaba espacio.':'Talentboard guardado en este navegador');
      return true;
    }catch(error){
      console.error('Error de guardado',error);
      const sizeMb=(raw.length/1024/1024).toFixed(2);
      if(isQuotaError(error)){
        alert(`El navegador no tiene espacio suficiente para guardar este proyecto (${sizeMb} MB).\n\nV20 incluye guardado en archivo para trabajar localmente sin ese límite. Cierra este servidor y abre INICIAR_LOCAL.bat; después vuelve al constructor y pulsa Guardar cambios.\n\nTus cambios actuales siguen abiertos en esta pestaña: también puedes Exportar proyecto antes de cerrarla.`);
      }else{
        alert('No se pudo guardar el proyecto. Exporta el JSON como respaldo y vuelve a intentarlo.');
      }
      return false;
    }
  }
  function exportJSON(){
    const payload=clone(draft);payload.version=20;payload.exportMeta={type:'talentboard-project',formatVersion:1,exportedAt:new Date().toISOString()};
    downloadJSON(payload,`${safeFilename(draft.brand?.name||'talentboard')}-proyecto.json`);toast('Proyecto completo exportado');
  }
  async function importJSON(file){
    try{
      const text=await file.text(),parsed=JSON.parse(text);
      if(parsed?.type==='talentboard-role'||parsed?.role?.block)throw new Error('role-file');
      if(!parsed?.blocks?.length)throw new Error('Formato inválido');
      if(!confirm('Importar un proyecto completo reemplazará el contenido actual del constructor. ¿Continuar?'))return;
      draft=normalizeData(parsed);selectedBlockId=draft.blocks[0]?.id||null;selectedSectionId=draft.blocks[0]?.sections?.[0]?.id||null;selectedComponentId=null;markDirty();renderAll();scheduleBuilderCanvasReset();toast('Proyecto importado. Pulsa Guardar cambios.');
    }catch(err){
      if(err?.message==='role-file')alert('Ese archivo es un JSON de un solo rol. Usa “Importar uno o varios roles” para conservar los demás bloques.');
      else alert('No se pudo importar el proyecto JSON.');
    }
  }
  function exportCurrentRole(){
    const block=activeBlock();
    if(!block||block.kind!=='role'){toast('Selecciona un rol para exportarlo');return;}
    const now=new Date().toISOString();
    const payload={
      type:'talentboard-role',formatVersion:1,talentboardVersion:20,exportedAt:now,
      role:{id:block.id,name:roleDisplayName(block),owner:roleOwner(block),block:clone(block)}
    };
    payload.role.block.collaboration={owner:roleOwner(block),updatedAt:block.collaboration?.updatedAt||now,source:'exported'};
    const owner=roleOwner(block);const suffix=owner?`-${safeFilename(owner)}`:'';
    downloadJSON(payload,`talentboard-${safeFilename(roleDisplayName(block))}${suffix}.json`);
    toast(`Rol ${roleDisplayName(block)} exportado`);
  }
  function findRoleTarget(imported){
    const roles=draft.blocks.filter(b=>b.kind==='role');
    return roles.find(b=>b.id===imported.id)||roles.find(b=>canonicalRoleName(roleDisplayName(b))===canonicalRoleName(roleDisplayName(imported)))||null;
  }
  async function parseRoleFile(file){
    const parsed=JSON.parse(await file.text());
    if(parsed?.type==='talentboard-role'&&parsed?.role?.block)return {block:parsed.role.block,owner:parsed.role.owner||parsed.role.block?.collaboration?.owner||'',exportedAt:parsed.exportedAt||'',fileName:file.name,version:Number(parsed.talentboardVersion||parsed.version||0)};
    if(parsed?.kind==='role')return {block:parsed,owner:parsed.collaboration?.owner||'',exportedAt:'',fileName:file.name,version:Number(parsed.version||0)};
    throw new Error('not-role');
  }
  async function importRoleFiles(fileList){
    const files=Array.from(fileList||[]);if(!files.length)return;
    let importedCount=0,skippedCount=0,lastTarget=null;const errors=[];
    for(const file of files){
      try{
        const info=await parseRoleFile(file);const incoming=normalizeBlock(info.block,0,{restoreDefaults:info.version<13});
        if(incoming.kind!=='role')throw new Error('not-role');
        let target=findRoleTarget(incoming);
        if(target&&!roleIsBase(target)){
          const currentOwner=roleOwner(target);const ownerHint=currentOwner?` (responsable actual: ${currentOwner})`:'';
          if(!confirm(`El rol “${roleDisplayName(target)}” ya contiene cambios${ownerHint}. ¿Reemplazar únicamente este rol con ${file.name}?`)){skippedCount++;continue;}
        }
        const replacement=clone(incoming);
        replacement.collaboration={owner:String(info.owner||incoming.collaboration?.owner||'').trim(),updatedAt:info.exportedAt||incoming.collaboration?.updatedAt||new Date().toISOString(),source:'imported',sourceFile:file.name};
        if(target){
          const index=draft.blocks.findIndex(b=>b.id===target.id);replacement.id=target.id;draft.blocks[index]=normalizeBlock(replacement,index);target=draft.blocks[index];
        }else{
          const qIndex=draft.blocks.findIndex(b=>b.kind==='questions');const insertAt=qIndex>=0?qIndex:draft.blocks.length;
          if(draft.blocks.some(b=>b.id===replacement.id))replacement.id=uid('role');
          draft.blocks.splice(insertAt,0,normalizeBlock(replacement,insertAt));target=draft.blocks[insertAt];
        }
        importedCount++;lastTarget=target;
      }catch(err){errors.push(file.name);}
    }
    if(importedCount){
      selectedBlockId=lastTarget?.id||selectedBlockId;selectedSectionId=lastTarget?.sections?.[0]?.id||activeBlock()?.sections?.[0]?.id||null;selectedComponentId=null;markDirty();renderAll();scheduleBuilderCanvasReset();
      toast(`${importedCount} rol${importedCount===1?'':'es'} importado${importedCount===1?'':'s'}. Pulsa Guardar.`);
    }
    if(errors.length)alert(`No se pudieron importar como rol: ${errors.join(', ')}. Usa archivos creados con “Exportar rol actual”.`);
    else if(!importedCount&&skippedCount)toast('Importación cancelada');
  }
  function updateCollabControls(){
    if(!exportRoleBtn||!roleShareStatus)return;const block=activeBlock();const usable=!!block&&block.kind==='role';
    exportRoleBtn.disabled=!usable;
    if(!usable){roleShareStatus.textContent='Selecciona un rol para exportarlo. Los archivos importados no modifican los demás roles.';return;}
    const owner=roleOwner(block);const source=block.collaboration?.source||'base';
    const status=source==='imported'?'importado':source==='local'?'editado aquí':roleIsBase(block)?'contenido base':'editado';
    roleShareStatus.innerHTML=`<strong>${esc(roleDisplayName(block))}</strong><span>${owner?`Responsable: ${esc(owner)} · `:''}${status}</span>`;
  }
  async function restoreBackup(){
    let raw=null;
    if(await detectLocalServer()){
      try{const project=await readLocalProject('backup');if(project)raw=JSON.stringify(project);}catch(_){}
    }
    if(!raw)raw=localStorage.getItem(BACKUP_KEY);
    if(!raw){toast('Todavía no hay un guardado anterior');return;}
    if(!confirm('¿Cargar el guardado anterior en el constructor? Después puedes decidir si lo guardas.'))return;
    try{draft=normalizeData(JSON.parse(raw));selectedBlockId=draft.blocks[0]?.id||null;selectedSectionId=draft.blocks[0]?.sections?.[0]?.id||null;selectedComponentId=null;markDirty();renderAll();scheduleBuilderCanvasReset();toast('Guardado anterior recuperado');}
    catch(_){alert('La copia anterior no se pudo leer.');}
  }
  function resetOriginal(){if(!confirm('¿Restaurar todo el contenido original? Los cambios actuales del constructor se reemplazarán.'))return;draft=normalizeData(clone(DEFAULTS));selectedBlockId=draft.blocks.find(b=>b.kind==='role')?.id||draft.blocks[0]?.id||null;selectedSectionId=activeBlock()?.sections?.[0]?.id||null;selectedComponentId=null;markDirty();renderAll();scheduleBuilderCanvasReset();toast('Contenido original restaurado. Pulsa Guardar.');}
  async function openPreview(){
    if(dirty&&confirm('Hay cambios sin guardar. ¿Guardarlos antes de abrir la vista previa?')){const ok=await save();if(!ok)return;}
    window.open('../','_blank','noopener');
  }

  generalBtn.addEventListener('click',()=>{selectedBlockId=null;selectedComponentId=null;renderAll();});
  document.querySelectorAll('.mini-create').forEach(btn=>btn.addEventListener('click',()=>addBlock(btn.dataset.kind)));
  document.querySelectorAll('.palette-item').forEach(item=>{
    item.addEventListener('click',()=>addComponent(item.dataset.type));
    item.addEventListener('dragstart',event=>{if(!activeBlock()){event.preventDefault();return;}paletteType=item.dataset.type;dragComponentId=null;event.dataTransfer.effectAllowed='copy';event.dataTransfer.setData('text/plain',paletteType);});
    item.addEventListener('dragend',()=>{paletteType=null;dropHint.classList.remove('active');});
  });
  [componentCanvas,dropHint].forEach(target=>{
    target.addEventListener('dragover',event=>{if(!activeBlock())return;event.preventDefault();if(!isSlideMode())dropHint.classList.add('active');event.dataTransfer.dropEffect=paletteType?'copy':'move';});
    target.addEventListener('dragleave',event=>{if(!target.contains(event.relatedTarget))dropHint.classList.remove('active');});
    target.addEventListener('drop',event=>{
      event.preventDefault();dropHint.classList.remove('active');
      if(paletteType){
        let point=null;
        if(isSlideMode()&&slideSurface){const rect=slideSurface.getBoundingClientRect();point={x:((event.clientX-rect.left)/rect.width)*100,y:((event.clientY-rect.top)/rect.height)*100};}
        addComponent(paletteType,null,point);paletteType=null;return;
      }
      if(dragComponentId&&!isSlideMode()){
        const list=components(),i=list.findIndex(c=>c.id===dragComponentId);if(i>=0){const[item]=list.splice(i,1);list.push(item);selectedComponentId=item.id;markDirty();renderAll();}dragComponentId=null;
      }
    });
  });

  canvasHeader.addEventListener('click',focusBlockEditor);
  canvasHeader.addEventListener('keydown',event=>{if((event.key==='Enter'||event.key===' ')&&activeBlock()){event.preventDefault();focusBlockEditor();}});
  const canvasToolbarContext=document.querySelector('.canvas-toolbar>div:first-child');
  if(canvasToolbarContext){
    canvasToolbarContext.setAttribute('role','button');canvasToolbarContext.tabIndex=0;canvasToolbarContext.title='Editar el bloque actual';
    canvasToolbarContext.addEventListener('click',focusBlockEditor);
    canvasToolbarContext.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();focusBlockEditor();}});
  }

  saveBtn.addEventListener('click',save);undoBtn.addEventListener('click',undo);redoBtn.addEventListener('click',redo);$('previewBtn').addEventListener('click',openPreview);$('exportBtn').addEventListener('click',exportJSON);
  importInput.addEventListener('change',()=>{if(importInput.files[0])importJSON(importInput.files[0]);importInput.value='';});
  exportRoleBtn.addEventListener('click',exportCurrentRole);
  importRoleInput.addEventListener('change',async()=>{if(importRoleInput.files?.length)await importRoleFiles(importRoleInput.files);importRoleInput.value='';});
  duplicateBtn.addEventListener('click',duplicateSelected);deleteBtn.addEventListener('click',deleteSelected);
  blockUpBtn.addEventListener('click',()=>moveBlock(-1));blockDownBtn.addEventListener('click',()=>moveBlock(1));duplicateBlockBtn.addEventListener('click',duplicateBlock);deleteBlockBtn.addEventListener('click',deleteBlock);
  zoomOutBtn?.addEventListener('click',()=>setBuilderZoom(builderZoom-.1));zoomInBtn?.addEventListener('click',()=>setBuilderZoom(builderZoom+.1));zoomLabel?.addEventListener('click',()=>setBuilderZoom(1));gridToggleBtn?.addEventListener('click',()=>{builderGridVisible=!builderGridVisible;applyCanvasView();});
  $('restoreBackupBtn').addEventListener('click',restoreBackup);$('resetBtn').addEventListener('click',resetOriginal);
  window.addEventListener('beforeunload',event=>{if(dirty){event.preventDefault();event.returnValue='';}});
  document.addEventListener('keydown',event=>{
    const tag=document.activeElement?.tagName?.toLowerCase();const editing=['input','textarea','select'].includes(tag);
    const mod=event.ctrlKey||event.metaKey;const key=event.key.toLowerCase();
    if(mod){
      if(key==='s'){event.preventDefault();save();}
      else if(key==='z'&&!event.shiftKey){event.preventDefault();undo();}
      else if(key==='y'||(key==='z'&&event.shiftKey)){event.preventDefault();redo();}
      else if(key==='+'||key==='='){event.preventDefault();setBuilderZoom(builderZoom+.1);}
      else if(key==='-'){event.preventDefault();setBuilderZoom(builderZoom-.1);}
      else if(key==='0'){event.preventDefault();setBuilderZoom(1);}
      return;
    }
    if(editing||!isSlideMode()||!selectedComponentId)return;
    if(!['arrowleft','arrowright','arrowup','arrowdown'].includes(key))return;
    const cmp=selectedComponent();if(!cmp)return;ensureSlidePlacement(cmp,components().indexOf(cmp),components().length);const step=event.shiftKey?5:1;const s=cmp.style;
    if(key==='arrowleft')s.slideX=clamp(s.slideX-step,0,100-s.slideW,s.slideX);
    if(key==='arrowright')s.slideX=clamp(s.slideX+step,0,100-s.slideW,s.slideX);
    if(key==='arrowup')s.slideY=clamp(s.slideY-step,0,100-s.slideH,s.slideY);
    if(key==='arrowdown')s.slideY=clamp(s.slideY+step,0,100-s.slideH,s.slideY);
    event.preventDefault();touchBlock();markDirty();renderComponents();renderInspector();
  });

  updateHistoryButtons();renderAll();applyCanvasView();initializePersistence();
})();
