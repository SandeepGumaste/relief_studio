import assert from 'node:assert/strict';
import {writeFileSync,mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import initialize from 'manifold-3d';
import {createPlan,initial,cleanConfig,disposePlan,movementAt,tileMapPolygon,cellCenter} from '../src/model';
import {exportProject,printLayout} from '../src/exporter';
const outputDirectory=resolve('.verification');mkdirSync(outputDirectory,{recursive:true});
const module=await initialize({locateFile:()=>resolve('node_modules/manifold-3d/manifold.wasm')});module.setup();
for(const profile of ['Chamfered','Curved wave','Hexagonal'] as const){
  const p=createPlan({...initial,columns:10,rows:10,width:300,height:350,profile});
  const all=p.pieces;
  for(const part of all){
    const g=part.geometry,mesh=new module.Mesh({numProp:3,vertProperties:new Float32Array(g.attributes.position.array),triVerts:new Uint32Array(g.index!.array)});
    mesh.merge();
    const solid=new module.Manifold(mesh);
    try{assert.equal(solid.status(),'NoError',profile+' '+part.id);assert.ok(solid.volume()>0,part.id);}
    finally{solid.delete();}
  }
  const layout=printLayout(p,220);assert.equal(layout.length,all.length);
  assert.ok(p.bed[0]<=220&&p.bed[1]<=220);
  disposePlan(p);
}
// Movement must alter the sculpted body without moving the mounting positions.
for(const profile of ['Chamfered','Curved wave','Hexagonal'] as const){
  const baseline=createPlan({...initial,profile,columns:5,rows:5});
  for(const kind of ['Vortex','Magnet','Current'] as const)for(const strength of [-3,3]){
    const config=cleanConfig({...initial,profile,columns:5,rows:5,movement:[{kind,strength,lean:3,radius:3,x:.2,y:-.1,angle:75}]});
    const plan=createPlan(config);
    assert.notDeepEqual(Array.from(plan.tiles[0].geometry.attributes.position.array),Array.from(baseline.tiles[0].geometry.attributes.position.array));
    assert.deepEqual(plan.tiles[0].position,baseline.tiles[0].position);
    for(const part of plan.tiles){
      const g=part.geometry,mesh=new module.Mesh({numProp:3,vertProperties:new Float32Array(g.attributes.position.array),triVerts:new Uint32Array(g.index!.array)});mesh.merge();
      const solid=new module.Manifold(mesh);try{assert.equal(solid.status(),'NoError',kind+' '+profile+' '+part.id);assert.ok(solid.volume()>0);}finally{solid.delete();}
      const box=g.boundingBox!;assert.ok(Number.isFinite(box.min.x)&&Number.isFinite(box.max.y));
    }
    disposePlan(plan);
  }
  disposePlan(baseline);
}
// Staggered hexagons share an envelope and every carrier peg has a tile.
for(const [columns,rows,width,height] of [[5,5,200,200],[8,10,360,490],[30,30,420,420],[5,30,1000,420]]){
  const config=cleanConfig({...initial,layout:'Honeycomb',columns,rows,width,height});
  const plan=createPlan(config);
  assert.equal(plan.tiles.length,columns*rows);
  assert.ok(Math.abs(cellCenter(config,1,0)[0]-cellCenter(config,0,0)[0]-plan.tileWidth/2)<1e-6);
  for(const tile of plan.tiles)for(const [x,y] of tileMapPolygon(plan,tile)){assert.ok(x>=0&&x<=width&&y>=0&&y<=height,tile.id+' bounds');}
  const carrierSolids:InstanceType<typeof module.Manifold>[]=[];
  for(const part of plan.pieces){
    const g=part.geometry,mesh=new module.Mesh({numProp:3,vertProperties:new Float32Array(g.attributes.position.array),triVerts:new Uint32Array(g.index!.array)});mesh.merge();
    let solid;try{solid=new module.Manifold(mesh);}catch(e){throw Error('Honeycomb '+columns+'x'+rows+' '+part.id+' invalid: '+e);}
    const shells=solid.decompose();let joined=solid;
    try{if(shells.length>1)joined=module.Manifold.union(shells);assert.equal(joined.status(),'NoError','Honeycomb '+part.id);assert.ok(joined.volume()>0);const connected=joined.decompose();assert.equal(connected.length,1,'Connected carrier '+part.id);connected.forEach(s=>s.delete());if(part.kind==='base')carrierSolids.push(joined.translate(part.position));}
    finally{shells.forEach(s=>s.delete());if(joined!==solid)joined.delete();solid.delete();}
  }
  let largestIntersection=0;
  for(let a=0;a<carrierSolids.length;a++)for(let b=a+1;b<carrierSolids.length;b++){const overlap=carrierSolids[a].intersect(carrierSolids[b]);largestIntersection=Math.max(largestIntersection,overlap.volume());overlap.delete();}
  carrierSolids.forEach(s=>s.delete());
  assert.ok(largestIntersection<.02,'Carrier keys must not collide '+columns+'x'+rows+': '+largestIntersection);
  disposePlan(plan);
}
assert.equal(cleanConfig({movement:[{x:Infinity,y:99,kind:'invalid'}]}).movement[0].y,1);
assert.equal(cleanConfig({movement:Array.from({length:20},()=>({}))}).movement.length,8);
const vortex=cleanConfig({...initial,movement:[{kind:'Vortex',x:0,y:0,strength:1,lean:2,radius:1}]});
assert.ok(movementAt(.5,0,vortex).angle>1.5);
const reversed=cleanConfig({...vortex,movement:vortex.movement.map(p=>({...p,strength:-1}))});
assert.ok(movementAt(.5,0,reversed).angle< -1.5);
assert.equal(cleanConfig({columns:90,colors:['invalid']}).columns,30);
const config=cleanConfig({...initial,layout:'Honeycomb',columns:5,rows:5,width:300,height:300,movement:[{kind:'Vortex',x:0,y:0,strength:1.7,lean:2.2,radius:2}]});
for(const format of ['3mf','zip'] as const){
  const {buffer}=await exportProject(config,format,220,undefined,resolve('node_modules/manifold-3d/manifold.wasm'),()=>{});
  writeFileSync(resolve(outputDirectory,'design.'+format),Buffer.from(buffer));
}
console.log('All profiles and movement modes are manifold; sockets retain their mounting positions. Honeycomb bounds and connected carriers checked. Both export formats generated.');
