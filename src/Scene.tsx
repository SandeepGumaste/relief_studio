import {Canvas,useThree} from '@react-three/fiber';
import {OrbitControls,ContactShadows} from '@react-three/drei';
import {useEffect,useMemo} from 'react';
import * as THREE from 'three';
import {mergeGeometries} from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import type {Plan,Config} from './model';
import {pieceColor,tileMapPolygon} from './model';

function Camera({plan,mounted,reset}:{plan:Plan;mounted:boolean;reset:number}){
  const {camera}=useThree();
  useEffect(()=>{
    const size=Math.max(plan.config.width,plan.config.height);
    camera.position.set(size*.79,mounted?size*.2:size*.95,mounted?size*1.45:size*.9);
    camera.lookAt(0,0,0);camera.updateProjectionMatrix();
  },[camera,plan.config.width,plan.config.height,mounted,reset]);
  return null;
}
function Surface({plan,exploded}:{plan:Plan;exploded:boolean}){
  const groups=useMemo(()=>{
    const results:{geometry:THREE.BufferGeometry;color:string;kind:string}[]=[];
    for(const key of [...plan.config.colors.map((_,i)=>i),-1,-2]){
      const parts=plan.pieces.filter(p=>p.color===key);if(!parts.length)continue;
      const copies=parts.map(p=>{const g=p.geometry.clone();const [x,y,z]=p.position;g.translate(x,y,z+(p.kind==='tile'&&exploded?32:0));return g;});
      const merged=mergeGeometries(copies);
      copies.forEach(g=>g.dispose());
      if(merged)results.push({geometry:merged,color:pieceColor(parts[0],plan.config),kind:parts[0].kind});
    }
    return results;
  },[plan,exploded]);
  useEffect(()=>()=>groups.forEach(g=>g.geometry.dispose()),[groups]);
  return <>{groups.map(({geometry,color,kind},i)=><mesh key={i} geometry={geometry} castShadow receiveShadow>
    <meshStandardMaterial color={color} roughness={.85} metalness={.02} flatShading={plan.config.profile!=='Curved wave'&&kind==='tile'}/>
  </mesh>)}</>;
}
export function Scene({plan,mounted,exploded,reset,onReady}:{plan:Plan;mounted:boolean;exploded:boolean;reset:number;onReady:()=>void}){
  const size=Math.max(plan.config.width,plan.config.height);
  return <Canvas shadows dpr={[1,1.6]} camera={{fov:38,near:1,far:10000}} gl={{antialias:true,preserveDrawingBuffer:true}} onCreated={({gl})=>{gl.setClearColor('#eeece5');onReady();}}>
    <Camera plan={plan} mounted={mounted} reset={reset}/>
    <ambientLight intensity={1.25}/>
    <hemisphereLight args={['#fff9eb','#b5b7a5',1.5]}/>
    <directionalLight position={[-size,size*1.8,size*1.4]} intensity={3.4} castShadow shadow-mapSize={[2048,2048]} shadow-camera-left={-size} shadow-camera-right={size} shadow-camera-top={size} shadow-camera-bottom={-size} shadow-camera-near={1} shadow-camera-far={size*6} shadow-bias={-.0004} shadow-normalBias={.5}/>
    <directionalLight position={[size,0,-size]} intensity={1.2} color="#d8e1e6"/>
    <group rotation={[mounted?0:-Math.PI/2,0,0]}>
      <Surface plan={plan} exploded={exploded}/>
      <mesh position={[0,0,-8]} receiveShadow><planeGeometry args={[size*12,size*12]}/><meshStandardMaterial color={mounted?'#e4e2d9':'#e9e7de'} roughness={1}/></mesh>
    </group>
    {!mounted&&<ContactShadows position={[0,-8,0]} opacity={.34} scale={size*2} blur={2.8} far={100} resolution={512} color="#4b4e3a"/>}
    <OrbitControls makeDefault enableDamping dampingFactor={.08} minDistance={100} maxDistance={size*6} maxPolarAngle={mounted?Math.PI*.8:Math.PI*.49} target={[0,0,0]}/>
  </Canvas>;
}

export function Blueprint({plan,selected,onSelect}:{plan:Plan;selected:string|null;onSelect:(id:string)=>void}){
  const {width,height,colors}=plan.config, margin=35;
  return <div className="blueprint-sheet"><svg viewBox={[-margin,-margin,width+2*margin,height+2*margin].join(' ')} role="img" aria-label="Numbered front assembly map">
    <defs><pattern id="paperGrid" width="10" height="10" patternUnits="userSpaceOnUse"><path d="M10 0H0V10" fill="none" stroke="#b9c4c9" strokeWidth=".25"/></pattern></defs>
    <rect x={-margin} y={-margin} width={width+margin*2} height={height+margin*2} fill="url(#paperGrid)"/>
    <line x1="0" y1="-15" x2={width} y2="-15" stroke="#637a86" strokeWidth=".8"/>
    <text x={width/2} y="-21" textAnchor="middle" fill="#526773" fontSize="9">{width} mm</text>
    <text x="-22" y={height/2} textAnchor="middle" fill="#526773" fontSize="9" transform={'rotate(-90 -22 '+height/2+')'}>{height} mm</text>
    {plan.pieces.filter(p=>p.kind==='base').map(p=><rect key={p.id} x={p.position[0]+width/2} y={height/2-p.position[1]-p.size[1]} width={p.size[0]} height={p.size[1]} fill="none" stroke="#34516c" strokeWidth="1" strokeDasharray="4 2"/>)}
    {plan.tiles.map(p=>{
      const poly=tileMapPolygon(plan,p),x=p.position[0]+width/2,y=height/2-p.position[1],w=plan.tileWidth,color=colors[p.color];
      const bright=new THREE.Color(color).getHSL({h:0,s:0,l:0}).l>.43;
      return <g key={p.id} role="button" tabIndex={0} aria-label={p.id+' color '+String.fromCharCode(65+p.color)} onClick={()=>onSelect(p.id)} onKeyDown={e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();onSelect(p.id);}}} className="map-cell">
        <polygon points={poly.map(v=>v.join(',')).join(' ')} fill={color} stroke={p.id===selected?'#203e34':'#fff'} strokeWidth={p.id===selected?2:.6}/>
        <text x={x} y={y+.5} dominantBaseline="middle" textAnchor="middle" fontSize={Math.min(6,w*.17)} fill={bright?'#263b32':'#fff'}>{p.id.slice(1)}</text>
      </g>;
    })}
    <text x={width/2} y={height+20} textAnchor="middle" fill="#526773" fontSize="7">FRONT ELEVATION · ROW 01 AT TOP · NOT TO SCALE</text>
  </svg></div>;
}
