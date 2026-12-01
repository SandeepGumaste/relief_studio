import {useEffect,useMemo,useRef} from 'react';
import {Color,Vector3} from 'three';
import {pieceColor,type Plan} from './model';
type Face={points:number[][];normal:Vector3;color:Color};
export function SoftwareScene({plan,mounted,exploded,reset}:{plan:Plan;mounted:boolean;exploded:boolean;reset:number}){
  const canvas=useRef<HTMLCanvasElement>(null),camera=useRef({yaw:.38,elevation:.88,zoom:1});
  const drag=useRef<{x:number;y:number}|null>(null),redraw=useRef<()=>void>(()=>{});
  const faces=useMemo(()=>{
    const result:Face[]=[];
    for(const p of plan.pieces){
      const g=p.geometry,v=g.attributes.position,ids=g.index!;
      const zLift=p.kind==='tile'&&exploded?32:0;
      const color=new Color(pieceColor(p,plan.config));
      for(let i=0;i<ids.count;i+=3){
        const pts=[ids.getX(i),ids.getX(i+1),ids.getX(i+2)].map(j=>[v.getX(j)+p.position[0],v.getY(j)+p.position[1],v.getZ(j)+p.position[2]+zLift]);
        const a=new Vector3(...pts[0]),b=new Vector3(...pts[1]),c=new Vector3(...pts[2]);
        const normal=b.sub(a).cross(c.sub(a)).normalize();
        result.push({points:pts,normal,color});
      }
    }
    return result;
  },[plan,exploded]);
  useEffect(()=>{camera.current={yaw:mounted?.03:.38,elevation:mounted?1.4:.88,zoom:1};redraw.current();},[mounted,reset]);
  useEffect(()=>{
    const el=canvas.current!,ctx=el.getContext('2d')!;let frame=0;
    function draw(){
      frame=0;
      const box=el.getBoundingClientRect(),width=box.width,height=box.height,ratio=Math.min(devicePixelRatio,1.5);
      const pixelWidth=Math.round(width*ratio),pixelHeight=Math.round(height*ratio);
      if(el.width!==pixelWidth||el.height!==pixelHeight){el.width=pixelWidth;el.height=pixelHeight;}
      ctx.setTransform(ratio,0,0,ratio,0,0);
      const bg=ctx.createLinearGradient(0,0,width,height);bg.addColorStop(0,'#eeede6');bg.addColorStop(1,'#e3e2d8');ctx.fillStyle=bg;ctx.fillRect(0,0,width,height);
      const {yaw,elevation,zoom}=camera.current,s=Math.sin(yaw),c=Math.cos(yaw),se=Math.sin(elevation),ce=Math.cos(elevation);
      const right=new Vector3(c,s,0),up=new Vector3(-s*se,c*se,ce),view=new Vector3(s*ce,-c*ce,se);
      const scale=Math.min((width-95)/(plan.config.width+70),(height-115)/(plan.config.height*.85+110))*.9*zoom;
      const centerX=width*.5,centerY=height*.56;
      const project=(p:number[])=>[centerX+(p[0]*right.x+p[1]*right.y+p[2]*right.z)*scale,centerY-(p[0]*up.x+p[1]*up.y+p[2]*up.z)*scale];
      // Diffuse contact shadows from every raised tile onto the mounting plane.
      ctx.save();ctx.shadowColor='#43413242';ctx.shadowBlur=20;ctx.shadowOffsetX=8;ctx.shadowOffsetY=12;ctx.fillStyle='#746c5633';
      const w=plan.config.width/2,h=plan.config.height/2;
      const plane=[[-w,-h,-6],[w,-h,-6],[w,h,-6],[-w,h,-6]].map(project);
      ctx.beginPath();plane.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fill();ctx.restore();
      const light=new Vector3(-.48,.6,.8).normalize();
      const visible=faces.filter(f=>f.normal.dot(view)>.001).map(f=>({face:f,depth:f.points.reduce((n,p)=>n+p[0]*view.x+p[1]*view.y+p[2]*view.z,0)/3})).sort((a,b)=>a.depth-b.depth);
      for(const {face:f} of visible){
        const points=f.points.map(project),lighting=.64+Math.max(0,f.normal.dot(light))*.46;
        const color=f.color.clone().multiplyScalar(lighting);
        ctx.fillStyle=color.getStyle();ctx.strokeStyle=color.getStyle();ctx.lineWidth=.35;
        ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();ctx.fill();ctx.stroke();
      }
    }
    const schedule=()=>{if(!frame)frame=requestAnimationFrame(draw);};
    redraw.current=schedule;
    const observer=new ResizeObserver(schedule);observer.observe(el);schedule();
    const wheel=(e:WheelEvent)=>{e.preventDefault();camera.current.zoom=Math.max(.45,Math.min(2.7,camera.current.zoom*Math.exp(-e.deltaY*.001)));schedule();};
    el.addEventListener('wheel',wheel,{passive:false});
    return()=>{observer.disconnect();el.removeEventListener('wheel',wheel);cancelAnimationFrame(frame);};
  },[faces,plan]);
  return <canvas ref={canvas} className="software-canvas" aria-label="Interactive 3D sculptural surface" onPointerDown={e=>{drag.current={x:e.clientX,y:e.clientY};e.currentTarget.setPointerCapture(e.pointerId);}} onPointerMove={e=>{if(!drag.current)return;camera.current.yaw-=(e.clientX-drag.current.x)*.005;camera.current.elevation=Math.max(.25,Math.min(1.55,camera.current.elevation+(e.clientY-drag.current.y)*.004));drag.current={x:e.clientX,y:e.clientY};redraw.current();}} onPointerUp={()=>{drag.current=null;}} onLostPointerCapture={()=>{drag.current=null;}}/>;
}
