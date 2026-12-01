import {useState,useMemo,useEffect,useRef,useDeferredValue,Component,type ReactNode} from 'react';
import {ArrowDownToLine,ArrowLeft,ArrowUpRight,Box,Check,ChevronDown,ChevronRight,Copy,Download,Expand,FileArchive,FileBox,FileText,Focus,Grid2X2,HelpCircle,Layers,LayoutGrid,Loader2,Maximize2,Minus,Move3D,Palette,PanelTop,Plus,RotateCcw,Shuffle,Sparkles,Upload,Waves,X} from 'lucide-react';
import {Scene,Blueprint} from './Scene';
import {MovementPlan} from './MovementPlan';
import {SoftwareScene} from './SoftwareScene';
import {initial,MAX_LEAN,cleanConfig,createPlan,recolorPlan,tileMapPolygon,palettes,disposePlan,type Config,type Algorithm,type Profile,type MovementKind,type MovementPoint} from './model';
import {assemblyPDF} from './documents';

const unit=(n:number)=>Number(n.toFixed(1)).toLocaleString();
function download(blob:Blob,name:string){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),10000);}
class CanvasBoundary extends Component<{children:ReactNode;fallback:ReactNode},{error:boolean}>{
  state={error:false};static getDerivedStateFromError(){return{error:true};}
  render(){return this.state.error?this.props.fallback:this.props.children;}
}
function Field({label,value,onChange,min,max,step=1,unit:units='',suffix}:{label:string;value:number;onChange:(v:number)=>void;min:number;max:number;step?:number;unit?:string;suffix?:string}){
  return <label className="slider-field"><span className="field-top"><span>{label}</span><span className="field-number"><input type="number" aria-label={label} min={min} max={max} step={step} value={value} onChange={e=>{if(e.target.value!==''&&Number.isFinite(e.target.valueAsNumber))onChange(Math.max(min,Math.min(max,e.target.valueAsNumber)));}}/><span>{units||suffix}</span></span></span><input aria-label={label+' slider'} type="range" min={min} max={max} step={step} value={value} style={{'--fill':(value-min)/(max-min)*100+'%'} as React.CSSProperties} onChange={e=>onChange(e.target.valueAsNumber)}/></label>;
}
function Toggle({label,note,on,change}:{label:string;note?:string;on:boolean;change:()=>void}){return <div className="toggle-row"><div><div>{label}</div>{note&&<small>{note}</small>}</div><button className={'switch '+(on?'on':'')} role="switch" aria-label={label} aria-checked={on} onClick={change}><span/></button></div>;}
function Section({icon:Icon,title,children,badge}:{icon:typeof Waves;title:string;children:ReactNode;badge?:string}){
  return <details className="control-section" open><summary><Icon size={15}/><span>{title}</span>{badge&&<em>{badge}</em>}<ChevronDown size={14}/></summary><div className="section-body">{children}</div></details>;
}
export default function App(){
  const [config,setConfig]=useState<Config>(()=>{try{return cleanConfig(JSON.parse(localStorage.getItem('relief-studio-draft')||'null'));}catch{return initial;}});
  const deferred=useDeferredValue(config);
  const geometryKey=JSON.stringify({...deferred,name:'',colors:[],assignment:''});
  const geometryPlan=useMemo(()=>createPlan(deferred),[geometryKey]);
  const plan=useMemo(()=>recolorPlan(geometryPlan,deferred),[geometryPlan,deferred]);
  useEffect(()=>()=>disposePlan(geometryPlan),[geometryPlan]);
  const [view,setView]=useState<'3d'|'map'|'movement'>('3d'),[mounted,setMounted]=useState(false),[exploded,setExploded]=useState(false),[reset,setReset]=useState(0),[carrierOnly,setCarrierOnly]=useState(false),[selected,setSelected]=useState<string|null>(null);
  const [movementTool,setMovementTool]=useState<MovementKind>('Vortex'),[selectedPoint,setSelectedPoint]=useState<string|null>(null);
  const [modal,setModal]=useState<'export'|'guide'|null>(null),[format,setFormat]=useState<'3mf'|'zip'>('3mf'),[bed,setBed]=useState(220);
  const [status,setStatus]=useState<{percent:number;label:string}|null>(null),[error,setError]=useState(''),[toast,setToast]=useState(''),[ready,setReady]=useState(false);
  const worker=useRef<Worker|null>(null),file=useRef<HTMLInputElement>(null),snapshot=useRef(config),timer=useRef<ReturnType<typeof setTimeout>|undefined>(undefined);
  const patch=(change:Partial<Config>)=>setConfig(c=>cleanConfig({...c,...change}));
  const notify=(text:string)=>{setToast(text);clearTimeout(timer.current);timer.current=setTimeout(()=>setToast(''),4000);};
  useEffect(()=>{try{localStorage.setItem('relief-studio-draft',JSON.stringify(config));}catch{}},[config]);
  useEffect(()=>{const close=(e:KeyboardEvent)=>{if(e.key==='Escape'&&!status)setModal(null);};window.addEventListener('keydown',close);return()=>window.removeEventListener('keydown',close);},[status]);
  useEffect(()=>()=>worker.current?.terminate(),[]);
  const save=()=>download(new Blob([JSON.stringify({schema:'relief-studio/1',config},null,2)],{type:'application/json'}),config.name.toLowerCase().replace(/[^a-z0-9]+/g,'-')+'.json');
  const startExport=()=>{
    setError('');snapshot.current=config;setStatus({percent:0,label:'Starting your print package'});
    const canvas=document.createElement('canvas');canvas.width=512;canvas.height=512;
    const ctx=canvas.getContext('2d')!;
    ctx.fillStyle='#eeece5';ctx.fillRect(0,0,512,512);
    const scale=440/Math.max(config.width,config.height),ox=(512-config.width*scale)/2,oy=(512-config.height*scale)/2;
    const current=createPlan(config);
    current.tiles.forEach(p=>{ctx.fillStyle=config.colors[p.color];ctx.beginPath();tileMapPolygon(current,p).forEach(([x,y],i)=>i?ctx.lineTo(ox+x*scale,oy+y*scale):ctx.moveTo(ox+x*scale,oy+y*scale));ctx.closePath();ctx.fill();});
    disposePlan(current);
    canvas.toBlob(async blob=>{
      try{
        const thumbnail=blob?await blob.arrayBuffer():undefined;
        worker.current?.terminate();
        const w=new Worker(new URL('./export.worker.ts',import.meta.url),{type:'module'});worker.current=w;
        w.onmessage=({data})=>{
          if(data.type==='progress')setStatus({percent:data.percent,label:data.label});
          if(data.type==='error'){setError(data.message);setStatus(null);w.terminate();}
          if(data.type==='complete'){download(new Blob([data.buffer],{type:format==='3mf'?'model/3mf':'application/zip'}),data.filename);setStatus(null);notify('Your '+format.toUpperCase()+' package is ready.');w.terminate();}
        };
        w.onerror=()=>{setStatus(null);setError('The export worker could not finish. Try a smaller grid or reload the page.');w.terminate();};
        w.postMessage({config:snapshot.current,format,bed,thumbnail},thumbnail?[thumbnail]:[]);
      }catch(e){setStatus(null);setError(e instanceof Error?e.message:'Export failed.');}
    },'image/png');
  };
  const activePoint=config.movement.find(p=>p.id===selectedPoint);
  const updatePoint=(id:string,change:Partial<MovementPoint>)=>patch({movement:config.movement.map(p=>p.id===id?{...p,...change}:p)});
  const placePoint=(x:number,y:number)=>{if(config.movement.length>=8)return;const id='point-'+config.movement.length;patch({movement:[...config.movement,{id,kind:movementTool,x,y,strength:1,lean:2.2,radius:1.5,angle:0}]});setSelectedPoint(id);};
  const swirlPreset=()=>{setConfig(cleanConfig({...initial,name:'Swirl study',columns:5,rows:5,width:300,height:300,amplitude:24,phase:.4,frequency:.7,colors:['#e9e4d8','#e57a52','#973e32','#6f1826'],movement:[{id:'point-0',kind:'Vortex',x:0,y:0,strength:1.7,lean:2.2,radius:2,angle:0}]}));setSelectedPoint('point-0');setMovementTool('Vortex');setView('3d');setMounted(true);setCarrierOnly(false);};
  const displayPlan=useMemo(()=>carrierOnly?{...plan,pieces:plan.pieces.filter(p=>p.kind!=='tile')}:plan,[plan,carrierOnly]);
  const honeyPreset=()=>{setConfig(cleanConfig({...initial,name:'Honeycomb study',layout:'Honeycomb',columns:8,rows:10,width:360,height:490,amplitude:28,algorithm:'Sine ripples',frequency:.7,colors:['#ece6d6','#72b4c5','#285f91'],movement:[{kind:'Current',x:0,y:0,strength:1.5,lean:2.6,radius:2,angle:-65}]}));setSelectedPoint('point-0');setMovementTool('Current');setView('3d');setMounted(true);setCarrierOnly(false);};
  const selectedPiece=plan.tiles.find(p=>p.id===selected);
  const frameCount=plan.pieces.filter(p=>p.kind==='frame').length,baseCount=plan.pieces.filter(p=>p.kind==='base').length;
  const frameMargin=config.frame?18:0;
  return <div className="app-shell">
    <header className="app-header">
      <a className="wordmark" href="#" aria-label="Relief Studio home"><span className="brand-mark"><i/><i/><i/></span>relief<span className="brand-dot">.</span><span className="brand-caption">A SURFACE STUDIO</span></a>
      <div className="project-name"><span className="project-dot"/><input aria-label="Project name" value={config.name} onChange={e=>patch({name:e.target.value.slice(0,50)})}/><span className="saved"><Check size={11}/> Saved locally</span></div>
      <div className="header-actions"><button className="icon-button" title="Open project" aria-label="Open project" onClick={()=>file.current?.click()}><Upload size={17}/></button><button className="quiet-button save-button" onClick={save}><Download size={15}/> Save project</button><span className="header-divider"/><button className="primary-button" onClick={()=>{setError('');setModal('export');}}><Box size={16}/> Export design <ArrowUpRight size={14}/></button></div>
      <input ref={file} type="file" accept=".json,application/json" hidden onChange={async e=>{const f=e.target.files?.[0];e.target.value='';if(!f)return;try{if(f.size>1e6)throw Error('Choose a project JSON under 1 MB.');const value=JSON.parse(await f.text());if(!value.config||value.schema!=='relief-studio/1')throw Error('Choose a Relief Studio project JSON.');setConfig(cleanConfig(value.config));notify('Project opened.');}catch(err){notify(err instanceof Error?err.message:'Could not read this project.');}}}/>
    </header>
    <main className="workspace">
      <section className="design-area">
        <div className="view-toolbar"><div className="breadcrumb">WORKSPACE <ChevronRight size={11}/><span>Surface designer</span></div>
          <div className="view-switch" role="group" aria-label="View mode"><button className={view==='3d'?'active':''} aria-pressed={view==='3d'} onClick={()=>setView('3d')}><Box size={14}/> 3D preview</button><button className={view==='map'?'active':''} aria-pressed={view==='map'} onClick={()=>setView('map')}><Grid2X2 size={14}/> Assembly map</button></div>
          <button className="movement-tab '+(view==='movement'?'active':'')+'" aria-pressed={view==='movement'} onClick={()=>setView('movement')}><Move3D size={14}/> Plan · place points</button><button className="help-button" aria-label="How it works" onClick={()=>setModal('guide')}><HelpCircle size={17}/></button>
        </div>
        <div className={'viewport '+(view!=='3d'?'map-mode':'')}>
          <div className="viewport-heading"><span className="overline">{view==='3d'?'COMPOSE. PRINT. MAKE IT YOURS.':'EVERY PIECE HAS ITS PLACE.'}</span><h1>{view==='3d'?'Shape a surface.':view==='movement'?'Set it in motion.':'The assembly map.'}</h1><p>{view==='3d'?'A little geometry. A whole new dimension.':view==='movement'?'Place a point. Let the surface follow.':'Your design, one numbered module at a time.'}</p></div>
          {view==='3d'?<CanvasBoundary fallback={<SoftwareScene plan={displayPlan} mounted={mounted} exploded={exploded} reset={reset}/>}>
            <Scene plan={displayPlan} mounted={mounted} exploded={exploded} reset={reset} onReady={()=>setReady(true)}/>
          </CanvasBoundary>:view==='movement'?<MovementPlan plan={plan} tool={movementTool} selected={selectedPoint} onSelect={setSelectedPoint} onPlace={placePoint} onMove={(id,x,y)=>updatePoint(id,{x,y})}/>:<Blueprint plan={plan} selected={selected} onSelect={setSelected}/>}
          <div className="viewport-tools">
            {view==='3d'&&<button className={'tool '+(carrierOnly?'active':'')} title="Carrier only" aria-label="Show carrier only" aria-pressed={carrierOnly} onClick={()=>setCarrierOnly(v=>!v)}><Grid2X2 size={17}/></button>}
            <button className="tool" title="Reset camera" aria-label="Reset camera" onClick={()=>setReset(n=>n+1)}><Focus size={17}/></button>
            {view==='3d'&&<><button className={'tool '+(mounted?'active':'')} title="Wall preview" aria-label="Wall mounting preview" aria-pressed={mounted} onClick={()=>setMounted(v=>!v)}><PanelTop size={17}/></button><button className={'tool '+(exploded?'active':'')} title="Explode assembly" aria-label="Explode assembly" aria-pressed={exploded} onClick={()=>setExploded(v=>!v)}><Layers size={17}/></button></>}
          </div>
          <div className="viewport-caption"><span className="dimension-line"/><b>{config.width} × {config.height}</b><span>MM</span><small>{config.columns} × {config.rows} MODULES</small></div>
          {view==='3d'?<div className="orbit-hint"><Move3D size={13}/><span>Drag to orbit <b>·</b> Scroll to zoom</span></div>:<div className="map-selection">{view==='movement'?<span>{config.movement.length} / 8 movement points</span>:selectedPiece?<><b>{selectedPiece.id}</b><span>Color {String.fromCharCode(65+selectedPiece.color)} · {selectedPiece.size.map(unit).join(' × ')} mm</span></>:<span>Select a tile to inspect its ID</span>}</div>}
          <div className="material-chip"><span style={{background:config.colors[0]}}/> Matte PLA <i>1.24 g/cm³</i></div>
        </div>
        <div className="stats-strip">
          <div><span>PRINTABLE PARTS</span><strong>{plan.pieces.length}<small>{plan.tiles.length} tiles + {baseCount} bases + {frameCount} frame</small></strong></div>
          <div><span>FINISHED SIZE</span><strong>{unit(plan.bounds[0])} × {unit(plan.bounds[1])}<small>× {unit(plan.depth)} mm deep</small></strong></div>
          <div><span>SOLID PLA ESTIMATE <em title="Geometric volume at 100% solid. Actual sliced use depends on infill and supports.">ⓘ</em></span><strong>{unit(plan.weight)} <i>g</i><small>{unit(plan.volume/1000)} cm³ of material</small></strong></div>
          <div><span>MIN. BED SIZE</span><strong>{plan.bed[0]} × {plan.bed[1]}<small>mm · includes 5 mm margin</small></strong></div>
        </div>
        <div className="workspace-bottom"><span><i/> All geometry is generated in your browser</span><button onClick={()=>{setConfig({...initial,seed:Math.floor(Math.random()*9998)+1,phase:Number(Math.random().toFixed(2)),algorithm:'Perlin noise',name:'Noise study'});setSelected(null);}}><Shuffle size={13}/> Explore a new composition <ArrowUpRight size={12}/></button></div>
      </section>
      <aside className="controls" aria-label="Design controls">
        <div className="controls-heading"><div><span className="overline">YOUR COMPOSITION</span><h2>Design parameters</h2></div><button className="icon-button" aria-label="Reset design" title="Reset design" onClick={()=>{setConfig(initial);setCarrierOnly(false);notify('Design reset.');}}><RotateCcw size={15}/></button></div>
        <div className="control-scroll">
          <Section icon={LayoutGrid} title="Dimensions & grid" badge={config.columns+' × '+config.rows}>
            <div className="layout-choices" role="group" aria-label="Tile layout">{(['Grid','Honeycomb'] as const).map(layout=><button key={layout} aria-pressed={config.layout===layout} className={config.layout===layout?'active':''} onClick={()=>patch({layout})}>{layout==='Grid'?<Grid2X2 size={17}/>:<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"><path d="m8 3 4 2v5l-4 2-4-2V5Zm8 7 4 2v5l-4 2-4-2v-5ZM8 12l4 2v5l-4 2-4-2v-5Z"/></svg>}<span>{layout==='Grid'?'Square grid':'Honeycomb'}</span></button>)}</div>
            {config.layout==='Honeycomb'&&<p className="micro-note">Staggered hexagonal cells with an open carrier. Width and height set the outer envelope; changing their ratio stretches the cells.</p>}
            <div className="dimension-inputs">{(['width','height'] as const).map(key=><label key={key}><span>{key==='width'?'Width':'Height'}</span><div><input type="number" min={Math.max(200,(key==='width'?config.columns:config.rows)*14)} max="1000" step="10" value={config[key]} aria-label={'Overall '+key} onChange={e=>{if(e.target.value)patch({[key]:Math.max(200,Math.min(1000,e.target.valueAsNumber))});}}/><span>mm</span></div></label>)}</div>
            <div className="resolution-label"><span>Resolution</span><small>{unit(plan.tileWidth)} × {unit(plan.tileHeight)} mm / tile</small></div>
            <div className="resolution-controls">{(['columns','rows'] as const).map(key=><label key={key}><span>{key==='columns'?'Columns':'Rows'}</span><div><button aria-label={'Decrease '+key} disabled={config[key]<=5} onClick={()=>patch({[key]:config[key]-1})}><Minus size={12}/></button><input type="number" aria-label={key} min="5" max="30" value={config[key]} onChange={e=>{if(e.target.value)patch({[key]:Math.round(clampNumber(e.target.valueAsNumber,5,30))});}}/><button aria-label={'Increase '+key} disabled={config[key]>=30} onClick={()=>patch({[key]:config[key]+1})}><Plus size={12}/></button></div></label>)}</div>
            <p className="micro-note">Tile pitch stays above 14 mm to fit the peg receiver.</p><button className="honey-preset" onClick={honeyPreset}><Grid2X2 size={14}/> Try the honeycomb study <ArrowUpRight size={13}/></button>
          </Section>
          <Section icon={Waves} title="Sculptural wave">
            <label className="select-label">Algorithm<select aria-label="Wave algorithm" value={config.algorithm} onChange={e=>patch({algorithm:e.target.value as Algorithm})}>{['Radial ripples','Sine ripples','Perlin noise','Diagonal ridges'].map(a=><option key={a}>{a}</option>)}</select></label>
            <Field label="Frequency" value={config.frequency} min={.5} max={6} step={.1} suffix="cycles" onChange={v=>patch({frequency:v})}/>
            <Field label="Amplitude" value={config.amplitude} min={4} max={60} step={1} unit="mm" onChange={v=>patch({amplitude:v})}/>
            <Field label="Phase offset" value={config.phase} min={0} max={1} step={.01} onChange={v=>patch({phase:v})}/>
            {config.algorithm==='Perlin noise'&&<label className="seed-field">Noise seed<input type="number" aria-label="Noise seed" min="1" max="9999" value={config.seed} onChange={e=>patch({seed:Math.round(clampNumber(e.target.valueAsNumber,1,9999))})}/><button aria-label="Randomize seed" onClick={()=>patch({seed:Math.floor(Math.random()*9998)+1})}><Shuffle size={14}/></button></label>}
          </Section>
          <Section icon={Move3D} title="Movement" badge={config.movement.length+(config.movement.length===1?' point':' points')}>
            <p className="movement-description">Steer and tilt the sculpted bodies around points. Mounting sockets stay aligned.</p>
            <button className="open-plan" onClick={()=>setView(view==='movement'?'3d':'movement')}><Focus size={19}/><span><b>{view==='movement'?'Back to 3D preview':'Open the plan'}</b><small>Click to place a point, drag it to move</small></span><ArrowUpRight size={14}/></button>
            <span className="movement-label">Place a point</span>
            <div className="movement-choices">{(['Vortex','Magnet','Current'] as MovementKind[]).map((kind,i)=><button key={kind} className={movementTool===kind?'active':''} aria-pressed={movementTool===kind} onClick={()=>{setMovementTool(kind);setView('movement');}}><span>{['↻','⊕','⇉'][i]}</span><b>{kind}</b><small>{['Swirl around','Attract or repel','Flow one way'][i]}</small></button>)}</div>
            <div className="movement-list">{config.movement.map((p,i)=><button key={p.id} aria-label={'Select movement point '+(i+1)} aria-pressed={selectedPoint===p.id} className={selectedPoint===p.id?'active':''} onClick={()=>{setSelectedPoint(p.id);setMovementTool(p.kind);}}>{i+1} · {p.kind}</button>)}</div>
            {activePoint?<div className="point-editor">
              <label className="select-label">Point type<select aria-label="Selected point type" value={activePoint.kind} onChange={e=>{updatePoint(activePoint.id,{kind:e.target.value as MovementKind});setMovementTool(e.target.value as MovementKind);}}>{['Vortex','Magnet','Current'].map(k=><option key={k}>{k}</option>)}</select></label>
              <div className="point-actions"><button className="quiet-button" disabled={config.movement.length>=8} onClick={()=>{const id='point-'+config.movement.length;patch({movement:[...config.movement,{...activePoint,id,x:Math.min(.95,activePoint.x+.12),y:Math.max(-.95,activePoint.y-.12)}]});setSelectedPoint(id);}}>Clone point</button><button className="quiet-button" onClick={()=>{patch({movement:config.movement.filter(p=>p.id!==activePoint.id)});setSelectedPoint(null);}}>Remove point</button></div>
              <Field label="Strength" value={activePoint.strength} min={-3} max={3} step={.1} onChange={strength=>updatePoint(activePoint.id,{strength})}/>
              <Field label="Lean" value={activePoint.lean} min={0} max={MAX_LEAN} step={.1} onChange={lean=>updatePoint(activePoint.id,{lean})}/>
              <Field label="Influence radius" value={activePoint.radius} min={.2} max={3} step={.1} onChange={radius=>updatePoint(activePoint.id,{radius})}/>
              {activePoint.kind==='Current'&&<Field label="Flow direction" value={activePoint.angle} min={-180} max={180} step={5} unit="°" onChange={angle=>updatePoint(activePoint.id,{angle})}/>}
              <p className="micro-note">Negative strength reverses the movement. Lean tilts the upper body up to 65° at 10. Large values create overhangs and can overlap neighboring tiles.</p>
            </div>:<p className="micro-note">Choose a tool and click inside the plan to place your first point. Up to eight points can blend together.</p>}
            <button className="swirl-preset" onClick={swirlPreset}><Sparkles size={14}/><span>Try the 5 × 5 swirl study</span><ArrowUpRight size={13}/></button>
          </Section>
          <Section icon={Box} title="Module geometry">
            <div className="profile-choices">{(['Chamfered','Curved wave','Hexagonal'] as Profile[]).map(p=><button className={config.profile===p?'active':''} aria-pressed={config.profile===p} onClick={()=>patch({profile:p})} key={p}><ProfileIcon type={p}/><span>{p}</span></button>)}</div>
            <Field label="Fit clearance" value={config.clearance} min={.1} max={.5} step={.05} unit="mm" onChange={v=>patch({clearance:v})}/>
            <p className="micro-note">Split pegs + blind tile receivers. Start with a fit test.</p>
          </Section>
          <Section icon={Palette} title="Filament palette" badge={config.colors.length+' colors'}>
            <div className="palette-row">{config.colors.map((color,i)=><label key={i} className="color-swatch" style={{background:color}} title={'Filament '+String.fromCharCode(65+i)}><input type="color" aria-label={'Filament '+String.fromCharCode(65+i)} value={color} onChange={e=>patch({colors:config.colors.map((v,j)=>j===i?e.target.value:v)})}/><span>{String.fromCharCode(65+i)}</span></label>)}<div className="color-count"><button aria-label="Add filament color" disabled={config.colors.length===5} onClick={()=>patch({colors:[...config.colors,'#a79a7d']})}><Plus size={14}/></button><button aria-label="Remove last filament color" disabled={config.colors.length===2} onClick={()=>patch({colors:config.colors.slice(0,-1)})}><Minus size={14}/></button></div></div>
            <div className="palette-presets">{palettes.map(p=><button title={p.name} aria-label={p.name+' palette'} key={p.name} onClick={()=>patch({colors:p.colors})}>{p.colors.map((c,i)=><i key={i} style={{background:c}}/>)}</button>)}</div>
            <label className="select-label">Assign colors<select aria-label="Color assignment" value={config.assignment} onChange={e=>patch({assignment:e.target.value as Config['assignment']})}><option>Height bands</option><option>Wave phase</option></select></label>
            <div className="color-totals">{plan.colorStats.map((s,i)=><div key={i}><span><i style={{background:config.colors[i]}}/>Color {String.fromCharCode(65+i)}</span><b>{s.totalCount} pcs <small>{unit(s.weight)} g<span>{unit(s.volume/1000)} cm³</span></small></b></div>)}</div>
          </Section>
          <Section icon={PanelTop} title="Frame & backplate">
            <Toggle label="Outer bezel frame" note="Segmented, with alignment tabs" on={config.frame} change={()=>patch({frame:!config.frame})}/>
            <Toggle label="Modular baseplates" note={config.layout==='Honeycomb'?'Open hex cells, support spokes + split pegs':'Interlocking grid + split mounting pegs'} on={config.baseplates} change={()=>patch({baseplates:!config.baseplates})}/>
          </Section>
          <button className="guide-link" onClick={()=>{download(new Blob([assemblyPDF(plan)],{type:'application/pdf'}),'assembly-guide.pdf');notify('A4 assembly guide downloaded.');}}><FileText size={16}/><span>Download A4 assembly guide</span><ArrowDownToLine size={14}/></button>
        </div>
        <div className="controls-footer"><span><Box size={13}/> Designed to become something real.</span></div>
      </aside>
    </main>
    {toast&&<div className="toast" role="status"><Check size={16}/>{toast}</div>}
    {modal&&<div className="modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget&&!status)setModal(null);}}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="modal-title"><button className="modal-close icon-button" disabled={!!status} aria-label="Close dialog" onClick={()=>setModal(null)}><X size={18}/></button>
      {modal==='guide'?<><span className="overline">FROM PIXELS TO PLA</span><h2 id="modal-title">A surface you can make.</h2><p>Set the dimensions, find your wave, then choose your filament palette. Every tile has a row-column ID that follows it from the archive to the A4 assembly map.</p><ol className="guide-steps"><li><b>Shape the surface</b><span>Try a wave, adjust its depth, and switch to the numbered map to inspect each tile.</span></li><li><b>Print a small fit test</b><span>The tile receiver clicks over a split peg. Calibrate clearance with one tile and baseplate before printing the full set.</span></li><li><b>Assemble with the guide</b><span>Secure the carriers to a suitable wall or mounting board, then work through the numbered rows.</span></li></ol><button className="primary-button full" onClick={()=>setModal(null)}>Back to the studio <ArrowUpRight size={15}/></button></>:<>
      <span className="overline">TIME TO MAKE IT</span><h2 id="modal-title">Your design, ready to print.</h2><p>{plan.pieces.length} parts. {config.colors.length} colors. One surface.</p>
      <div className="export-options">{(['3mf','zip'] as const).map(f=><button key={f} className={format===f?'selected':''} disabled={!!status} onClick={()=>setFormat(f)}>{f==='3mf'?<FileBox size={25}/>:<FileArchive size={25}/>}<b>{f==='3mf'?'3MF package':'STL archive'}</b><span>{f==='3mf'?'Color-grouped objects, print metadata, thumbnails & A4 PDFs.':'Individual STLs by color, baseplates, frame & A4 PDFs.'}</span><small>.{f}</small>{format===f&&<Check className="option-check" size={16}/>}</button>)}</div>
      <label className="select-label">Your printer bed<select aria-label="Printer bed size" disabled={!!status} value={bed} onChange={e=>setBed(Number(e.target.value))}><option value="180">180 × 180 mm</option><option value="220">220 × 220 mm</option><option value="256">256 × 256 mm</option><option value="300">300 × 300 mm</option></select></label>
      <p className="export-note">{format==='3mf'?'A native 3MF geometry package. The print plan groups parts into virtual plates by color. Review and arrange them for your printer in your slicer.':'Millimeter STLs organized into color, Base_Grids, and Frame folders. The project JSON and print checklist are included.'}</p>
      {Math.max(...plan.bed)>bed&&<p className="error">Some parts need at least {Math.max(...plan.bed)} mm of bed space. Select a larger bed.</p>}
      {error&&<p className="error" role="alert">{error}</p>}
      {status?<div className="export-progress" role="status"><div><Loader2 size={16} className="spin"/><span>{status.label}</span><b>{status.percent}%</b></div><progress max="100" value={status.percent}/><button className="quiet-button" onClick={()=>{worker.current?.terminate();setStatus(null);setError('Export canceled. You can try again.');}}>Cancel export</button></div>:<button className="primary-button full" disabled={Math.max(...plan.bed)>bed} onClick={startExport}><ArrowDownToLine size={17}/> Download {format==='3mf'?'3MF package':'STL archive'} <span>{plan.pieces.length} parts</span></button>}
      </>}
    </section></div>}
    <span className="sr-only" aria-live="polite">{ready?'3D preview ready':''}{deferred!==config?' Updating geometry':''}</span>
  </div>;
}
function clampNumber(n:number,a:number,b:number){return Number.isFinite(n)?Math.max(a,Math.min(b,n)):a;}
function ProfileIcon({type}:{type:Profile}){return <svg width="43" height="32" viewBox="0 0 43 32" fill="none" aria-hidden="true">{type==='Chamfered'?<><path d="m5 19 15-15 17 12-15 12Z" fill="currentColor" opacity=".18"/><path d="m5 19 15-15 17 12-15 12Zm0 0v6l17 6 15-10v-5M22 28v3M20 4l2 24" stroke="currentColor" strokeWidth="1.2"/></>:type==='Curved wave'?<><path d="M4 23C15 23 16 2 25 7c5 3 7 13 14 10v9H4Z" fill="currentColor" opacity=".18"/><path d="M4 23C15 23 16 2 25 7c5 3 7 13 14 10v9H4ZM4 23v3" stroke="currentColor" strokeWidth="1.2"/></>:<><path d="m21 4 15 8v12l-15 7-15-7V12Z" fill="currentColor" opacity=".18"/><path d="m21 4 15 8v12l-15 7-15-7V12Zm0 0v13m0 0 15-5m-15 5L6 12m15 5v14" stroke="currentColor" strokeWidth="1.2"/></>}</svg>;}
