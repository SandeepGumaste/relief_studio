import assert from 'node:assert/strict';
import {resolve} from 'node:path';
import initialize from 'manifold-3d';
import JSZip from 'jszip';
import {cleanConfig,createPlan,disposePlan,initial,MAX_LEAN,movementAt} from '../src/model';
import {exportProject} from '../src/exporter';
const mod=await initialize({locateFile:()=>resolve('node_modules/manifold-3d/manifold.wasm')});mod.setup();
assert.equal(MAX_LEAN,10);
for(const lean of [0,3,5,8,10])assert.equal(cleanConfig({movement:[{lean}]}).movement[0].lean,lean);
assert.equal(cleanConfig({movement:[{lean:20}]}).movement[0].lean,10);
assert.equal(cleanConfig({movement:[{lean:-1}]}).movement[0].lean,0);
for(const layout of ['Grid','Honeycomb'] as const)for(const profile of ['Chamfered','Curved wave','Hexagonal'] as const){
  let previous:Float32Array|undefined;let anchors:number[]|undefined,referenceVolume:number|undefined;
  for(const lean of [3,5,8,10]){
    const config=cleanConfig({...initial,layout,profile,width:200,height:200,columns:5,rows:5,movement:[{kind:'Current',strength:1,lean,radius:3,angle:45,x:0,y:0}]});
    const plan=createPlan(config),vertices=plan.tiles[0].geometry.attributes.position.array as Float32Array;
    if(previous)assert.notDeepEqual(Array.from(vertices),Array.from(previous),'Higher lean must move the crest: '+layout+' '+profile+' '+lean);
    previous=new Float32Array(vertices);
    const fixed:number[]=[];for(let i=0;i<vertices.length;i+=3)if(vertices[i+2]<=5)fixed.push(vertices[i],vertices[i+1],vertices[i+2]);
    if(anchors)assert.deepEqual(fixed,anchors,'Socket and seating rim must stay fixed');anchors=fixed;
    if(referenceVolume!==undefined)assert.ok(Math.abs(plan.tiles[0].volume-referenceVolume)/referenceVolume<1e-5,'Shear must preserve solid volume');referenceVolume=plan.tiles[0].volume;
    if(lean===10){assert.ok(movementAt(0,0,config).lean>3);for(const tile of plan.tiles){
      const g=tile.geometry,mesh=new mod.Mesh({numProp:3,vertProperties:new Float32Array(g.attributes.position.array),triVerts:new Uint32Array(g.index!.array)});mesh.merge();const solid=new mod.Manifold(mesh);
      try{assert.equal(solid.status(),'NoError');assert.ok(solid.volume()>0);}finally{solid.delete();}
      const b=g.boundingBox!;assert.ok(Number.isFinite(b.min.x)&&Number.isFinite(b.max.x));
    }}
    disposePlan(plan);
  }
}
const centerConfig=cleanConfig({...initial,width:300,height:300,columns:5,rows:5,amplitude:34,movement:[{kind:'Current',strength:1,lean:10,radius:3,angle:0,x:0,y:0}]});
const centerPlan=createPlan(centerConfig),center=centerPlan.tiles[12],positions=center.geometry.attributes.position;
let peak=0;for(let i=0;i<positions.count;i++)if(positions.getZ(i)>positions.getZ(peak))peak=i;
const sculpt=positions.getZ(peak)-5,offset=positions.getX(peak)-(centerPlan.tileWidth-.8)*.13;
assert.ok(Math.abs(Math.atan2(offset,sculpt)*180/Math.PI-65)<.001,'Lean 10 must reach 65 degrees');
assert.ok(offset>sculpt*2,'Lean 10 must overhang by more than twice the sculpted depth');
assert.ok(center.size[0]>centerPlan.tileWidth,'Export bounds must include the overhang');
assert.ok(centerPlan.bounds[0]>centerConfig.width,'Overall dimensions must include leaning tiles');disposePlan(centerPlan);
const config=cleanConfig({...initial,layout:'Honeycomb' ,width:240,height:280,columns:5,rows:5,movement:[{kind:'Vortex',strength:1,lean:10,radius:3,x:0,y:0}]});
for(const format of ['zip','3mf'] as const){
  const {buffer}=await exportProject(config,format,220,undefined,resolve('node_modules/manifold-3d/manifold.wasm'),()=>{});
  const archive=await JSZip.loadAsync(buffer);assert.ok(Object.keys(archive.files).some(p=>format==='zip'?p.endsWith('.stl'):p==='3D/3dmodel.model'));
  const projectPath=format==='3mf'?'Metadata/project.json':'project.json';
  const project=JSON.parse(await archive.file(projectPath)!.async('string'));assert.equal(project.config.movement[0].lean,10);
}
console.log('Lean 10 reaches 65° with real overhang. All profiles/layouts preserve sockets and volume. Meshes and both archives pass.');
