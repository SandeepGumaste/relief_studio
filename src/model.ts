import * as THREE from 'three';

export type Algorithm = 'Radial ripples'|'Sine ripples'|'Perlin noise'|'Diagonal ridges';
export type MovementKind='Vortex'|'Magnet'|'Current';
export type MovementPoint={id:string;kind:MovementKind;x:number;y:number;strength:number;lean:number;radius:number;angle:number};
export type Profile = 'Chamfered'|'Curved wave'|'Hexagonal';
export type Config = {
  layout:'Grid'|'Honeycomb';name:string;width:number;height:number;columns:number;rows:number;algorithm:Algorithm;
  frequency:number;amplitude:number;phase:number;seed:number;profile:Profile;
  movement:MovementPoint[];clearance:number;colors:string[];assignment:'Height bands'|'Wave phase';frame:boolean;baseplates:boolean;
};
export const initial:Config = {
  layout:'Grid',name:'Radial study',movement:[],width:480,height:480,columns:12,rows:12,algorithm:'Radial ripples',
  frequency:1.1,amplitude:34,phase:.25,seed:42,profile:'Chamfered',clearance:.2,
  colors:['#e9e2d4','#b76547','#687563'],assignment:'Height bands',frame:true,baseplates:true,
};
export const palettes=[
  {name:'Earth & olive',colors:['#e9e2d4','#b76547','#687563']},
  {name:'Cobalt study',colors:['#ede8df','#4b648d','#243c5a']},
  {name:'Terracotta',colors:['#eedfcd','#cf9475','#aa5238']},
  {name:'Monochrome',colors:['#efeee9','#9b9d97','#434942']},
];
export type Piece={id:string;kind:'tile'|'base'|'frame';color:number;position:[number,number,number];geometry:THREE.BufferGeometry;volume:number;size:[number,number,number];row?:number;col?:number};
export type Plan={pieces:Piece[];tiles:Piece[];config:Config;tileWidth:number;tileHeight:number;bounds:[number,number,number];depth:number;bed:[number,number];colorStats:{count:number;totalCount:number;volume:number;weight:number}[];volume:number;weight:number};
export const MAX_LEAN=10;
const TAU=Math.PI*2;
export const clamp=(x:number,a:number,b:number)=>Math.max(a,Math.min(b,x));
export function cleanConfig(raw:unknown):Config {
  const d=(raw&&typeof raw==='object'?raw:{}) as Partial<Config>;
  const num=(key:keyof Config,a:number,b:number)=>typeof d[key]==='number'&&Number.isFinite(d[key])?clamp(d[key] as number,a,b):initial[key] as number;
  const columns=Math.round(num('columns',5,30)),rows=Math.round(num('rows',5,30));
  return {...initial,...d,
    name:typeof d.name==='string'?d.name.trim().slice(0,50)||initial.name:initial.name,
    width:Math.max(num('width',200,1000),columns*14),height:Math.max(num('height',200,1000),rows*14),
    columns,rows,layout:d.layout==='Honeycomb'?'Honeycomb':'Grid',
    movement:Array.isArray(d.movement)?d.movement.slice(0,8).filter(p=>p&&typeof p==='object').map((p,i)=>{
      const finite=(v:unknown,f:number,a:number,b:number)=>typeof v==='number'&&Number.isFinite(v)?clamp(v,a,b):f;
      return {id:'point-'+i,kind:['Vortex','Magnet','Current'].includes(p.kind)?p.kind:'Vortex',x:finite(p.x,0,-1,1),y:finite(p.y,0,-1,1),strength:finite(p.strength,1,-3,3),lean:finite(p.lean,2.2,0,MAX_LEAN),radius:finite(p.radius,1.5,.2,3),angle:finite(p.angle,0,-180,180)};
    }):[],
    algorithm:['Radial ripples','Sine ripples','Perlin noise','Diagonal ridges'].includes(d.algorithm??'')?d.algorithm!:initial.algorithm,
    profile:['Chamfered','Curved wave','Hexagonal'].includes(d.profile??'')?d.profile!:initial.profile,
    frequency:num('frequency',.5,6),amplitude:num('amplitude',4,60),phase:num('phase',0,1),
    seed:Math.round(num('seed',1,9999)),clearance:num('clearance',.1,.5),
    assignment:d.assignment==='Wave phase'?'Wave phase':'Height bands',
    frame:typeof d.frame==='boolean'?d.frame:true,baseplates:typeof d.baseplates==='boolean'?d.baseplates:true,
    colors:Array.isArray(d.colors)&&d.colors.length>=2&&d.colors.length<=5&&d.colors.every(c=>/^#[a-f\d]{6}$/i.test(c))?d.colors:initial.colors,
  };
}
function hash(x:number,y:number,seed:number){let n=Math.imul(x,374761393)+Math.imul(y,668265263)+Math.imul(seed,144269);n=Math.imul(n^(n>>>13),1274126177);return ((n^(n>>>16))>>>0)/4294967295;}
function noise(x:number,y:number,seed:number){
  const ix=Math.floor(x),iy=Math.floor(y),u=x-ix,v=y-iy;
  const fade=(n:number)=>n*n*n*(n*(n*6-15)+10);
  const gradient=(gx:number,gy:number,dx:number,dy:number)=>{
    const angle=Math.floor(hash(gx,gy,seed)*8)*Math.PI/4;
    return Math.cos(angle)*dx+Math.sin(angle)*dy;
  };
  const a=gradient(ix,iy,u,v),b=gradient(ix+1,iy,u-1,v);
  const c=gradient(ix,iy+1,u,v-1),d=gradient(ix+1,iy+1,u-1,v-1);
  return ((a+(b-a)*fade(u))*(1-fade(v))+(c+(d-c)*fade(u))*fade(v))*1.4*.5+.5;
}
export function wave(x:number,y:number,c:Config){
  const p=c.phase*TAU, f=c.frequency;
  switch(c.algorithm){
    case 'Sine ripples':return Math.sin((x*1.4+y*.3)*f*Math.PI+p)*.66+Math.cos(y*f*Math.PI-p)*.34;
    case 'Diagonal ridges':return Math.cos((x+y)*f*Math.PI+p);
    case 'Perlin noise':return noise((x+2)*f,(y+2)*f,c.seed)*1.6+noise((x+2)*f*2,(y+2)*f*2,c.seed+1)*.4-1;
    default:return Math.cos(Math.hypot(x,y)*f*TAU+p);
  }
}
function volume(g:THREE.BufferGeometry){
  const v=g.getAttribute('position'),idx=g.index;let sum=0;
  for(let i=0;i<(idx?.count??v.count);i+=3){
    const a=idx?idx.getX(i):i,b=idx?idx.getX(i+1):i+1,c=idx?idx.getX(i+2):i+2;
    sum+=(v.getX(a)*(v.getY(b)*v.getZ(c)-v.getZ(b)*v.getY(c))+v.getY(a)*(v.getZ(b)*v.getX(c)-v.getX(b)*v.getZ(c))+v.getZ(a)*(v.getX(b)*v.getY(c)-v.getY(b)*v.getX(c)))/6;
  }
  return sum;
}
export function geometry(vertices:number[],indices:number[]){
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));g.setIndex(indices);
  if(volume(g)<0){for(let i=0;i<indices.length;i+=3)[indices[i+1],indices[i+2]]=[indices[i+2],indices[i+1]];g.setIndex(indices);}
  g.computeVertexNormals();g.computeBoundingBox();return g;
}
export function tileCorners(w:number,h:number,c:Config):[number,number][] {
  if(c.layout==='Honeycomb')return [[0,-h/2],[w/2,-h/4],[w/2,h/4],[0,h/2],[-w/2,h/4],[-w/2,-h/4]];
  return c.profile==='Hexagonal'
    ?Array.from({length:6},(_,i)=>[w*.5*Math.cos(i*TAU/6),h*.5*Math.sin(i*TAU/6)] as [number,number])
    :[[-w*.5+1,-h*.5],[w*.5-1,-h*.5],[w*.5,-h*.5+1],[w*.5,h*.5-1],[w*.5-1,h*.5],[-w*.5+1,h*.5],[-w*.5,h*.5-1],[-w*.5,-h*.5+1]];
}
export function cellDimensions(c:Config){return c.layout==='Honeycomb'?[c.width/(c.columns+.5),c.height/(c.rows*.75+.25)]:[c.width/c.columns,c.height/c.rows];}
export function cellCenter(c:Config,row:number,col:number):[number,number]{
  const [w,h]=cellDimensions(c);
  return [-c.width/2+(col+.5+(c.layout==='Honeycomb'?(row%2)*.5:0))*w,c.height/2-h/2-row*h*(c.layout==='Honeycomb'?.75:1)];
}
export function tileMapPolygon(plan:Plan,p:Piece):[number,number][]{return tileCorners(plan.tileWidth-.8,plan.tileHeight-.8,plan.config).map(([x,y])=>[x+p.position[0]+plan.config.width/2,plan.config.height/2-p.position[1]-y]);}
export function clipPolygon(poly:[number,number][],left:number,top:number,right:number,bottom:number){
  let result=poly;
  for(const [axis,bound,sign] of [[0,left,1],[0,right,-1],[1,top,1],[1,bottom,-1]]){
    const input=result;result=[];
    for(let i=0;i<input.length;i++){
      const a=input[i],b=input[(i+1)%input.length],insideA=(a[axis]-bound)*sign>=-1e-8,insideB=(b[axis]-bound)*sign>=-1e-8;
      if(insideA)result.push(a);
      if(insideA!==insideB){const t=(bound-a[axis])/(b[axis]-a[axis]);result.push([a[0]+(b[0]-a[0])*t,a[1]+(b[1]-a[1])*t]);}
    }
  }
  return result;
}
function outline(w:number,h:number,c:Config):[number,number][] {
  const corners=tileCorners(w,h,c);
  const angles=[...Array.from({length:24},(_,i)=>i*TAU/24),...corners.map(([x,y])=>(Math.atan2(y,x)+TAU)%TAU)]
    .sort((a,b)=>a-b).filter((a,i,all)=>!i||a-all[i-1]>1e-7);
  return angles.map(angle=>{
    const dx=Math.cos(angle),dy=Math.sin(angle);
    let radius=Infinity;
    for(let i=0;i<corners.length;i++){
      const [ax,ay]=corners[i],[bx,by]=corners[(i+1)%corners.length];
      const ex=bx-ax,ey=by-ay,denom=dx*ey-dy*ex;
      if(Math.abs(denom)<1e-10)continue;
      const distance=(ax*ey-ay*ex)/denom,along=(ax*dy-ay*dx)/denom;
      if(distance>0&&along>=-1e-8&&along<=1+1e-8)radius=Math.min(radius,distance);
    }
    return [radius*dx,radius*dy] as [number,number];
  });
}
export function movementAt(x:number,y:number,c:Config){
  let vx=0,vy=0,amount=0;
  for(const point of c.movement){
    const dx=x-point.x,dy=y-point.y,d=Math.hypot(dx,dy),falloff=Math.exp(-d*d/(point.radius*point.radius));
    const a=point.kind==='Current'?point.angle*Math.PI/180:Math.atan2(dy,dx)+(point.kind==='Vortex'?Math.PI/2:Math.PI);
    const weight=point.strength*falloff;
    vx+=Math.cos(a)*weight;vy+=Math.sin(a)*weight;
    amount+=Math.abs(weight)*point.lean;
  }
  const magnitude=Math.hypot(vx,vy);
  return {angle:Math.atan2(vy,vx),lean:Math.min(MAX_LEAN,amount),influence:Math.min(1,magnitude)};
}
function tileGeometry(w:number,h:number,sculpt:number,angle:number,c:Config,lean=0){
  const verts:number[]=[],faces:number[]=[],edge=outline(w,h,c),n=edge.length;
  const ring=(pts:number[][])=>{const first=verts.length/3;pts.forEach(p=>verts.push(...p));return first;};
  const stitch=(a:number,b:number,reverse=false)=>{
    for(let j=0;j<n;j++){const k=(j+1)%n;const f=[a+j,a+k,b+j,b+j,a+k,b+k];faces.push(...(reverse?[f[0],f[2],f[1],f[3],f[5],f[4]]:f));}
  };
  const bottom=ring(edge.map(([x,y])=>[x,y,0]));
  const shoulder=ring(edge.map(([x,y])=>[x,y,5]));stitch(bottom,shoulder);
  // Shear every upper ring by height; the seating rim and receiver stay fixed.
  // A score of 10 gives a 65° centerline tilt, with genuine lateral overhang.
  const slope=Math.tan(clamp(lean,0,MAX_LEAN)/MAX_LEAN*65*Math.PI/180);
  const shiftX=Math.cos(angle)*(w*.13+sculpt*slope),shiftY=Math.sin(angle)*(h*.13+sculpt*slope);
  let last=shoulder;
  for(const scale of c.profile==='Curved wave'?[.8,.6,.4,.2]:[.82]){
    const z=5+sculpt*(c.profile==='Curved wave'?1-scale*scale:.3);
    const next=ring(edge.map(([x,y])=>[x*scale+shiftX*(z-5)/sculpt,y*scale+shiftY*(z-5)/sculpt,z]));
    stitch(last,next);last=next;
  }
  const peak=verts.length/3;verts.push(shiftX,shiftY,5+sculpt);
  for(let j=0;j<n;j++)faces.push(last+j,last+(j+1)%n,peak);
  // Blind receiver. The narrow entrance captures the flexible peg's lip.
  let socket=-1;
  for(const [radius,z] of [[3+c.clearance/2,0],[3+c.clearance/2,.6],[3.25+c.clearance/2,1],[3.25+c.clearance/2,3.2]]){
    const r=ring(Array.from({length:n},(_,j)=>[radius*Math.cos(Math.atan2(edge[j][1],edge[j][0])),radius*Math.sin(Math.atan2(edge[j][1],edge[j][0])),z]));
    stitch(socket<0?bottom:socket,r,true);socket=r;
  }
  const cap=verts.length/3;verts.push(0,0,3.2);
  for(let j=0;j<n;j++)faces.push(socket+j,cap,socket+(j+1)%n);
  return geometry(verts,faces);
}
function extrude(points:[number,number][],height:number,holes:({x:number;y:number;r:number}|{points:[number,number][]})[]=[]){
  const shape=new THREE.Shape(points.map(p=>new THREE.Vector2(...p)));
  holes.forEach(spec=>{const hole='points' in spec?new THREE.Path(spec.points.map(p=>new THREE.Vector2(...p))):new THREE.Path();if(!('points' in spec))hole.absarc(spec.x,spec.y,spec.r,0,TAU,true);shape.holes.push(hole);});
  const g=new THREE.ExtrudeGeometry(shape,{depth:height,steps:1,bevelEnabled:false,curveSegments:10});
  const pos=Array.from(g.attributes.position.array);const ids=Array.from({length:pos.length/3},(_,i)=>i);
  return geometry(pos,ids);
}
function append(target:{v:number[];f:number[]},g:THREE.BufferGeometry){
  const offset=target.v.length/3;target.v.push(...g.attributes.position.array);
  const ids=g.index?.array??Array.from({length:g.attributes.position.count},(_,i)=>i);
  for(const i of ids)target.f.push(i+offset);
  g.dispose();
}
function peg(x:number,y:number){
  const target={v:[] as number[],f:[] as number[]};
  // Two flexible halves with a 0.9 mm relief slot.
  for(const sign of [-1,1]){
    const v:number[]=[],f:number[]=[],steps=12,n=steps+1;
    for(const [r,z] of [[2.9,2.7],[2.9,3.9],[3.2,4.4],[3.2,5],[2.8,5.6]]){
      const a=Math.asin(.45/r);
      for(let j=0;j<n;j++){const t=a+(Math.PI-2*a)*j/steps;v.push(x+r*Math.cos(t),y+sign*r*Math.sin(t),z);}
    }
    for(let row=1;row<5;row++)for(let j=0;j<n;j++){
      const k=(j+1)%n,a=(row-1)*n,b=row*n;
      f.push(a+j,a+k,b+j,b+j,a+k,b+k);
    }
    for(const row of [0,4]){
      const ids=Array.from({length:n},(_,j)=>row*n+j);
      for(let j=1;j<n-1;j++)f.push(ids[0],ids[row===0?j+1:j],ids[row===0?j:j+1]);
    }
    append(target,geometry(v,f));
  }
  return geometry(target.v,target.f);
}
function plateOutline(w:number,h:number,left:boolean,right:boolean,bottom:boolean,top:boolean,gap:number,verticalCenter=h/2,jointHalf=5):[number,number][]{
  const t=2,half=Math.min(jointHalf,w/7,h/7),g=gap/2,cy=verticalCenter;
  // Positive tabs on right/top and matching loose recesses on left/bottom.
  return [[0,0],[w/2-half-g,0],...[...(bottom?[[w/2-half-g,t+g],[w/2+half+g,t+g]]:[]) as [number,number][]],[w/2+half+g,0],[w,0],
    [w,cy-half],...(right?[[w+t,cy-half],[w+t,cy+half]] as [number,number][]:[]),[w,cy+half],[w,h],
    [w/2+half,h],...(top?[[w/2+half,h+t],[w/2-half,h+t]] as [number,number][]:[]),[w/2-half,h],[0,h],
    [0,cy+half+g],...(left?[[t+g,cy+half+g],[t+g,cy-half-g]] as [number,number][]:[]),[0,cy-half-g]];
}
function piece(id:string,kind:Piece['kind'],g:THREE.BufferGeometry,color:number,position:Piece['position'],extra:Partial<Piece>={}):Piece{
  g.computeBoundingBox();const box=g.boundingBox!,s=box.getSize(new THREE.Vector3());
  return {id,kind,geometry:g,color,position,volume:Math.abs(volume(g)),size:[s.x,s.y,s.z],...extra};
}
function honeyCarriers(c:Config,tiles:Piece[],tw:number,th:number):Piece[]{
  const cuts=(length:number,centers:number[])=>{
    const values=[...new Set(centers.map(n=>Number(n.toFixed(6))))].sort((a,b)=>a-b);
    const options=values.slice(1).map((v,i)=>(v+values[i])/2),result=[0];
    while(length-result[result.length-1]>170){
      const last=result[result.length-1],eligible=options.filter(v=>v>last+10&&v<=last+170);
      // A single very large cell can cross a segment; choose a safe equal split.
      const next=eligible.length?eligible[eligible.length-1]:last+length/Math.ceil(length/170);
      result.push(Math.min(next,length-10));
    }
    result.push(length);return result;
  };
  const xs=cuts(c.width,tiles.map(t=>t.position[0]+c.width/2)),ys=cuts(c.height,tiles.map(t=>t.position[1]+c.height/2));
  const output:Piece[]=[];
  for(let iy=0;iy<ys.length-1;iy++)for(let ix=0;ix<xs.length-1;ix++){
    const ox=xs[ix],oy=ys[iy],w=xs[ix+1]-ox,h=ys[iy+1]-oy,data={v:[] as number[],f:[] as number[]};
    const holes:({x:number;y:number;r:number}|{points:[number,number][]})[]=[{x:2.5,y:2.5,r:1.8},{x:w-2.5,y:h-2.5,r:1.8}];
    for(const tile of tiles){
      const x=tile.position[0]+c.width/2-ox,y=tile.position[1]+c.height/2-oy;
      const poly=tileCorners(Math.max(3,tw-7),Math.max(3,th-7),c).map(([a,b])=>[a+x,b+y] as [number,number]);
      // Offset cut ends slightly so triangulation never bridges collinear hole edges.
      const rail=5+((tile.row!*31+tile.col!+1)%997)*.0003;
      const clipped=clipPolygon(poly,rail,rail,w-rail,h-rail);
      const area=clipped.reduce((sum,p,i)=>{const q=clipped[(i+1)%clipped.length];return sum+p[0]*q[1]-p[1]*q[0];},0)/2;
      if(clipped.length>2&&Math.abs(area)>8)holes.push({points:clipped});
    }
    // Put side keys between peg rows rather than through a hub or spoke.
    const pegRows=[...new Set(tiles.map(t=>t.position[1]+c.height/2-oy))];
    let connectorY=h/2,best=-Infinity;
    for(let y=8;y<=h-8;y+=.5){const score=Math.min(...pegRows.map(py=>Math.abs(py-y)))-Math.abs(y-h/2)*.001;if(score>best){best=score;connectorY=y;}}
    append(data,extrude(plateOutline(w,h,ix>0,ix<xs.length-2,iy>0,iy<ys.length-2,c.clearance,connectorY,3),3,holes));
    for(const tile of tiles){
      const x=tile.position[0]+c.width/2-ox,y=tile.position[1]+c.height/2-oy;
      if(x<0||x>=w||y<0||y>=h)continue;
      // Thin horizontal spoke and hub support the split peg across the open cell.
      const left=Math.max(3,x-tw/2),right=Math.min(w-3,x+tw/2);
      const spoke=extrude([[left,y-1.3],[right,y-1.3],[right,y+1.3],[left,y+1.3]],2.8);spoke.translate(0,0,.1);
      append(data,spoke);
      const hub=extrude(Array.from({length:24},(_,i)=>[x+3*Math.cos(i*TAU/24),y+3*Math.sin(i*TAU/24)] as [number,number]),3);
      hub.translate(0,0,.05);append(data,hub);append(data,peg(x,y));
    }
    output.push(piece('B'+String(output.length+1).padStart(2,'0'),'base',geometry(data.v,data.f),-1,[-c.width/2+ox,-c.height/2+oy,0]));
  }
  return output;
}
export function createPlan(c:Config):Plan{
  const [dx,dy]=cellDimensions(c);
  const tiles:Piece[]=[];
  for(let row=0;row<c.rows;row++)for(let col=0;col<c.columns;col++){
    const [cx,cy]=cellCenter(c,row,col),nx=cx/c.width*2,ny=cy/c.height*2;
    const value=clamp((wave(nx,ny,c)+1)/2,0,1);
    const colorValue=c.assignment==='Wave phase'?(Math.atan2(ny,nx)/TAU+c.phase+1)%1:value;
    const color=Math.min(c.colors.length-1,Math.floor(colorValue*c.colors.length));
    const baseAngle=Math.atan2(ny,nx)+c.phase*TAU,motion=movementAt(nx,ny,c);
    const angle=motion.influence>1e-6?Math.atan2(Math.sin(baseAngle)*(1-motion.influence)+Math.sin(motion.angle)*motion.influence,Math.cos(baseAngle)*(1-motion.influence)+Math.cos(motion.angle)*motion.influence):baseAngle;
    const g=tileGeometry(dx-.8,dy-.8,4+c.amplitude*value,angle,c,motion.lean);
    tiles.push(piece('T'+String(row+1).padStart(2,'0')+'-'+String(col+1).padStart(2,'0'),'tile',g,color,[cx,cy,c.baseplates?3.3:0],{row,col}));
  }
  const pieces=[...tiles];
  if(c.baseplates&&c.layout==='Honeycomb')pieces.push(...honeyCarriers(c,tiles,dx,dy));
  if(c.baseplates&&c.layout!=='Honeycomb'){
    const colsPer=Math.max(1,Math.floor(174/dx)),rowsPer=Math.max(1,Math.floor(174/dy));
    let count=0;
    for(let row=0;row<c.rows;row+=rowsPer)for(let col=0;col<c.columns;col+=colsPer){
      const nc=Math.min(colsPer,c.columns-col),nr=Math.min(rowsPer,c.rows-row),w=nc*dx,h=nr*dy;
      const data={v:[] as number[],f:[] as number[]};
      const single=nc===1||nr===1;
      const first={x:single?2.5:dx,y:single?2.5:dy,r:1.8};
      let second={x:single?w-2.5:w-dx,y:single?h-2.5:h-dy,r:1.8};
      if(Math.hypot(first.x-second.x,first.y-second.y)<5)second={x:w-2.5,y:h-2.5,r:1.8};
      append(data,extrude(plateOutline(w,h,col>0,col+nc<c.columns,row+nr<c.rows,row>0,c.clearance),3,[first,second]));
      for(let y=0;y<nr;y++)for(let x=0;x<nc;x++)append(data,peg((x+.5)*dx,(y+.5)*dy));
      pieces.push(piece('B'+String(++count).padStart(2,'0'),'base',geometry(data.v,data.f),-1,[-c.width/2+col*dx,c.height/2-(row+nr)*dy,0]));
    }
  }
  if(c.frame){
    const fw=9;let count=0;
    for(const side of ['top','bottom','left','right']){
      const horizontal=side==='top'||side==='bottom',length=horizontal?c.width+2*fw:c.height;
      const segments=Math.ceil(length/174),len=length/segments;
      for(let j=0;j<segments;j++){
        const points=plateOutline(len,fw,j>0,j<segments-1,false,false,c.clearance);
        const g=extrude(points,7);
        let pos:Piece['position'];
        if(horizontal)pos=[-c.width/2-fw+j*len,side==='top'?c.height/2:-c.height/2-fw,0];
        else {g.rotateZ(Math.PI/2);pos=[side==='left'?-c.width/2:c.width/2+fw,-c.height/2+j*len,0];}
        pieces.push(piece('F'+String(++count).padStart(2,'0'),'frame',g,-2,pos));
      }
    }
  }
  return summarize(pieces,tiles,c,dx,dy);
}
function summarize(pieces:Piece[],tiles:Piece[],c:Config,dx:number,dy:number):Plan{
  const colorStats=c.colors.map((_,color)=>{const group=pieces.filter(p=>(p.color>=0?p.color:p.kind==='base'?0:c.colors.length-1)===color),vol=group.reduce((s,p)=>s+p.volume,0);return{count:tiles.filter(p=>p.color===color).length,totalCount:group.length,volume:vol,weight:vol/1000*1.24};});
  const vol=pieces.reduce((sum,p)=>sum+p.volume,0);
  const bed:[number,number]=[Math.ceil(Math.max(...pieces.map(p=>p.size[0]))+10),Math.ceil(Math.max(...pieces.map(p=>p.size[1]))+10)];
  const box=new THREE.Box3();
  for(const part of pieces){const b=part.geometry.boundingBox!;box.expandByPoint(b.min.clone().add(new THREE.Vector3(...part.position)));box.expandByPoint(b.max.clone().add(new THREE.Vector3(...part.position)));}
  const extent=box.getSize(new THREE.Vector3());
  return {pieces,tiles,config:c,tileWidth:dx,tileHeight:dy,bounds:[extent.x,extent.y,extent.z],depth:Math.max(...tiles.map(t=>t.size[2]))+(c.baseplates?3.3:0),bed,colorStats,volume:vol,weight:vol/1000*1.24};
}
export function recolorPlan(source:Plan,c:Config):Plan{
  const tiles=source.tiles.map(tile=>{
    const nx=tile.position[0]/c.width*2,ny=tile.position[1]/c.height*2;
    const value=c.assignment==='Wave phase'?(Math.atan2(ny,nx)/TAU+c.phase+1)%1:clamp((wave(nx,ny,c)+1)/2,0,1);
    return {...tile,color:Math.min(c.colors.length-1,Math.floor(value*c.colors.length))};
  });
  const pieces=[...tiles,...source.pieces.filter(p=>p.kind!=='tile')];
  return summarize(pieces,tiles,c,source.tileWidth,source.tileHeight);
}

export const pieceColor=(p:Piece,c:Config)=>p.color>=0?c.colors[p.color]:p.kind==='frame'?c.colors[c.colors.length-1]:c.colors[0];
export function disposePlan(p:Plan){p.pieces.forEach(x=>x.geometry.dispose());}
