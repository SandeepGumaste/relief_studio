import JSZip from 'jszip';
import * as THREE from 'three';
import {STLExporter} from 'three/examples/jsm/exporters/STLExporter.js';
import initialize from 'manifold-3d';
import {createPlan,pieceColor,type Config,type Piece,type Plan} from './model';
import {assemblyPDF,checklistPDF} from './documents';

const core='http://schemas.microsoft.com/3dmanufacturing/core/2015/02';
const production='http://schemas.microsoft.com/3dmanufacturing/production/2015/06';
const relationships='http://schemas.openxmlformats.org/package/2006/relationships';
const modelRel='http://schemas.microsoft.com/3dmanufacturing/2013/01/3dmodel';
const thumbRel='http://schemas.openxmlformats.org/package/2006/relationships/metadata/thumbnail';
const identity='1 0 0 0 1 0 0 0 1 ';
const xml=(value:string)=>value.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&apos;");
const fmt=(n:number)=>Number(n.toFixed(5)).toString();
const slug=(s:string)=>s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'')||'relief-study';
type Layout={piece:Piece;plate:number;x:number;y:number};
export function printLayout(plan:Plan,bed:number):Layout[]{
  const output:Layout[]=[];let plate=0;
  for(const color of [...plan.config.colors.map((_,i)=>i),-1,-2]){
    let x=5,y=5,rowHeight=0,used=false;
    for(const p of plan.pieces.filter(p=>p.color===color)){
      const [w,h]=p.size;
      if(w+10>bed||h+10>bed)throw Error(p.id+' needs a bed of at least '+Math.ceil(Math.max(w,h)+10)+' mm.');
      if(x+w>bed-5){x=5;y+=rowHeight+4;rowHeight=0;}
      if(y+h>bed-5){plate++;x=5;y=5;rowHeight=0;used=false;}
      output.push({piece:p,plate,x,y});used=true;x+=w+4;rowHeight=Math.max(rowHeight,h);
    }
    if(used)plate++;
  }
  return output;
}
async function solidify(p:Piece,module:Awaited<ReturnType<typeof initialize>>){
  const g=p.geometry,vertices=new Float32Array(g.attributes.position.array),indices=new Uint32Array(g.index!.array);
  const mesh=new module.Mesh({numProp:3,vertProperties:vertices,triVerts:indices});mesh.merge();
  const solid=new module.Manifold(mesh);
  let result=solid;
  const shells=solid.decompose();
  try{
    if(shells.length>1)result=module.Manifold.union(shells);
    if(result.status()!=='NoError'||result.isEmpty())throw Error('Invalid solid '+p.id);
    const out=result.getMesh();
    const clean=new THREE.BufferGeometry();clean.setAttribute('position',new THREE.BufferAttribute(new Float32Array(out.vertProperties),3));clean.setIndex(new THREE.BufferAttribute(new Uint32Array(out.triVerts),1));clean.computeVertexNormals();clean.computeBoundingBox();
    p.geometry.dispose();p.geometry=clean;
  }finally{shells.forEach(s=>s.delete());if(result!==solid)result.delete();solid.delete();}
}
function normalized(p:Piece){
  const g=p.geometry.clone();g.computeBoundingBox();const b=g.boundingBox!;g.translate(-b.min.x,-b.min.y,-b.min.z);return g;
}
function meshXML(p:Piece,id:number,colorIndex:number){
  const g=normalized(p),v=g.attributes.position,f=g.index!;const vertices:string[]=[],triangles:string[]=[];
  for(let i=0;i<v.count;i++)vertices.push('<vertex x="'+fmt(v.getX(i))+'" y="'+fmt(v.getY(i))+'" z="'+fmt(v.getZ(i))+'"/>');
  for(let i=0;i<f.count;i+=3)triangles.push('<triangle v1="'+f.getX(i)+'" v2="'+f.getX(i+1)+'" v3="'+f.getX(i+2)+'"/>');
  g.dispose();
  return '<object id="'+id+'" type="model" name="'+xml(p.id)+'" partnumber="'+p.id+'" p:UUID="'+crypto.randomUUID()+'" pid="1" pindex="'+colorIndex+'"><mesh><vertices>'+vertices.join('')+'</vertices><triangles>'+triangles.join('')+'</triangles></mesh></object>';
}
function model(resources:string,build='',extension=false){
  return '<?xml version="1.0" encoding="UTF-8"?><model unit="millimeter" xml:lang="en-US" xmlns="'+core+'" xmlns:p="'+production+'" '+(extension?'requiredextensions="p"':'')+'><metadata name="Application">Relief Studio</metadata><resources>'+resources+'</resources><build'+(extension?' p:UUID="'+crypto.randomUUID()+'"':'')+'>'+build+'</build></model>';
}
function build3MF(zip:JSZip,plan:Plan,layout:Layout[],bed:number,thumb?:ArrayBuffer){
  const models:string[]=[],objects:string[]=[],items:string[]=[];
  let rootID=1;
  const groups=[...plan.config.colors.map((_,i)=>i),-1,-2];
  groups.forEach((group,groupIndex)=>{
    const parts=plan.pieces.filter(p=>p.color===group);if(!parts.length)return;
    const path='/3D/Objects/object_'+(groupIndex+1)+'.model';models.push(path);
    const color=pieceColor(parts[0],plan.config);
    const material='<basematerials id="1"><base name="'+(group>=0?'Color '+String.fromCharCode(65+group):group===-1?'Baseplate':'Frame')+'" displaycolor="'+color.toUpperCase()+'FF"/></basematerials>';
    zip.file(path.slice(1),model(material+parts.map((p,i)=>meshXML(p,i+2,0)).join('')));
    parts.forEach((p,i)=>{
      const id=rootID++,l=layout.find(x=>x.piece===p)!;
      objects.push('<object id="'+id+'" type="model" name="'+p.id+'" partnumber="'+p.id+'" p:UUID="'+crypto.randomUUID()+'"><components><component objectid="'+(i+2)+'" p:path="'+path+'" p:UUID="'+crypto.randomUUID()+'"/></components></object>');
      // Separate virtual plates in X. Each item stays independent for rearranging.
      items.push('<item objectid="'+id+'" p:UUID="'+crypto.randomUUID()+'" transform="'+identity+fmt(l.x+l.plate*(bed+40))+' '+fmt(l.y)+' 0"/>');
    });
  });
  zip.file('3D/3dmodel.model',model(objects.join(''),items.join(''),true));
  zip.file('3D/_rels/3dmodel.model.rels','<?xml version="1.0"?><Relationships xmlns="'+relationships+'">'+models.map((p,i)=>'<Relationship Id="obj'+i+'" Type="'+modelRel+'" Target="'+p+'"/>').join('')+'</Relationships>');
  zip.file('_rels/.rels','<?xml version="1.0"?><Relationships xmlns="'+relationships+'"><Relationship Id="model" Type="'+modelRel+'" Target="/3D/3dmodel.model"/>'+(thumb?'<Relationship Id="thumbnail" Type="'+thumbRel+'" Target="/Metadata/thumbnail.png"/>':'')+'</Relationships>');
  zip.file('[Content_Types].xml','<?xml version="1.0"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="model" ContentType="application/vnd.ms-package.3dmanufacturing-3dmodel+xml"/><Default Extension="png" ContentType="image/png"/><Default Extension="pdf" ContentType="application/pdf"/><Default Extension="json" ContentType="application/json"/><Default Extension="config" ContentType="text/plain"/><Default Extension="txt" ContentType="text/plain"/></Types>');
  if(thumb)zip.file('Metadata/thumbnail.png',thumb);
  zip.file('Metadata/Slic3r_PE.config','; Relief Studio material starting points\nlayer_height = 0.2\nfirst_layer_height = 0.2\nperimeters = 3\nfill_density = 15%\nfilament_type = PLA\nfilament_density = 1.24\nsupport_material = 0\n');
}
async function addPlatePreviews(zip:JSZip,layout:Layout[],config:Config,bed:number){
  if(typeof OffscreenCanvas==='undefined')return;
  const plates=[...new Set(layout.map(l=>l.plate))];
  for(const plate of plates){
    const canvas=new OffscreenCanvas(384,384),ctx=canvas.getContext('2d')!;
    ctx.fillStyle='#f2f3ed';ctx.fillRect(0,0,384,384);
    const scale=344/bed;
    ctx.strokeStyle='#a6b19a';ctx.strokeRect(20,20,344,344);
    for(const {piece:p,x,y} of layout.filter(l=>l.plate===plate)){
      ctx.fillStyle=pieceColor(p,config);
      ctx.fillRect(20+x*scale,364-(y+p.size[1])*scale,p.size[0]*scale,p.size[1]*scale);
      ctx.fillStyle='#263c2b';ctx.font='9px sans-serif';ctx.fillText(p.id,22+x*scale,361-y*scale);
    }
    ctx.fillStyle='#58684c';ctx.font='10px sans-serif';ctx.fillText('RELIEF / PLATE '+(plate+1),20,13);
    zip.file('Metadata/plate_'+(plate+1)+'.png',await (await canvas.convertToBlob({type:'image/png'})).arrayBuffer());
  }
}
export async function exportProject(config:Config,format:'3mf'|'zip',bed:number,thumbnail:ArrayBuffer|undefined,wasmURL:string,onProgress:(percent:number,label:string)=>void){
  const plan=createPlan(config),zip=new JSZip();
  try{
    const layout=printLayout(plan,bed);
    onProgress(4,'Preparing printable solids');
    const module=await initialize({locateFile:()=>wasmURL});module.setup();
    for(let i=0;i<plan.pieces.length;i++){
      await solidify(plan.pieces[i],module);
      if(i%10===0)onProgress(5+Math.round(i/plan.pieces.length*46),'Checking '+plan.pieces[i].id);
    }
    onProgress(53,'Drawing A4 assembly sheets');
    const assembly=assemblyPDF(plan),checklist=checklistPDF(plan);
    if(format==='3mf'){
      build3MF(zip,plan,layout,bed,thumbnail);
      await addPlatePreviews(zip,layout,config,bed);
      zip.file('Auxiliaries/Assembly Guide/parete-sheets-A4.pdf',assembly);
      zip.file('Auxiliaries/Assembly Guide/print-checklist-A4.pdf',checklist);
    }else{
      const exporter=new STLExporter();
      for(let i=0;i<plan.pieces.length;i++){
        const p=plan.pieces[i],g=normalized(p),mesh=new THREE.Mesh(g);
        const stl=exporter.parse(mesh,{binary:true});g.dispose();
        const folder=p.kind==='base'?'Base_Grids':p.kind==='frame'?'Frame':('Color_'+String.fromCharCode(65+p.color)+'_'+config.colors[p.color].slice(1).toUpperCase());
        zip.file(folder+'/'+p.id+'.stl',stl.buffer as ArrayBuffer);
      }
      zip.file('assembly-guide.pdf',assembly);zip.file('print-checklist.pdf',checklist);
    }
    zip.file(format==='3mf'?'Metadata/project.json':'project.json',JSON.stringify({schema:'relief-studio/1',config},null,2));
    const manifest={units:'mm',density_g_cm3:1.24,estimatedSolidWeight_g:plan.weight,bed_mm:bed,print:{layerHeight:.2,perimeters:3,infillPercent:15,material:'PLA',nozzle:.4},parts:layout.map(({piece:p,plate,x,y})=>({id:p.id,kind:p.kind,color:p.color<0?p.kind:String.fromCharCode(65+p.color),filament:pieceColor(p,config),assembly_xyz:p.position,print_plate:plate+1,plate_xy:[x,y],virtual_plate_origin:[plate*(bed+40),0],bounds_mm:p.size}))};
    zip.file(format==='3mf'?'Metadata/print-plan.json':'print-plan.json',JSON.stringify(manifest,null,2));
    zip.file('README.txt','RELIEF STUDIO / '+config.name+'\n\nAll meshes use millimeters and are positioned flat for printing. IDs match the assembly map.\n3MF virtual plates are spaced one bed width plus 40 mm apart along X. Select parts by plate number from the print plan, then arrange on your printer bed. This is a 3MF geometry package with material and recommended print metadata. Slicers may require settings to be applied manually.\n\nStart with a single tile/base fit test. Solid PLA estimates assume 1.24 g/cm3 and omit supports and waste. Mount the carrier securely using hardware suitable for the wall and weight. The bezel is decorative.\n\nThe project JSON can be reopened in Relief Studio. PDFs print on A4 at Actual Size / 100%.');
    onProgress(76,'Packing '+plan.pieces.length+' parts');
    const buffer=await zip.generateAsync({type:'arraybuffer',compression:'DEFLATE',compressionOptions:{level:5}},meta=>onProgress(76+Math.round(meta.percent*.24),'Compressing archive'));
    return {buffer,filename:slug(config.name)+'.'+format};
  }finally{plan.pieces.forEach(p=>p.geometry.dispose());}
}
