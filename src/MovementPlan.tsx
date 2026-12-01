import {useRef} from 'react';
import {movementAt,tileMapPolygon,type MovementKind,type Plan,clamp} from './model';

type Props={plan:Plan;selected:string|null;tool:MovementKind;onSelect:(id:string)=>void;onPlace:(x:number,y:number)=>void;onMove:(id:string,x:number,y:number)=>void};
export function MovementPlan({plan,selected,tool,onSelect,onPlace,onMove}:Props){
  const svg=useRef<SVGSVGElement>(null),drag=useRef<string|null>(null);
  const c=plan.config,w=c.width,h=c.height;
  const position=(e:React.PointerEvent)=>{
    const el=svg.current!,matrix=el.getScreenCTM();
    if(!matrix)return {x:0,y:0};
    const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(matrix.inverse());
    return {x:clamp(p.x/w*2-1,-1,1),y:clamp(1-p.y/h*2,-1,1)};
  };
  return <div className="movement-sheet"><svg ref={svg} viewBox={[-25,-25,w+50,h+50].join(' ')} aria-label="Movement point placement plan" onPointerDown={e=>{
    if((e.target as Element).closest('[data-movement]'))return;
    if(c.movement.length>=8)return;
    const p=position(e);onPlace(p.x,p.y);
  }} onPointerMove={e=>{if(drag.current){const p=position(e);onMove(drag.current,p.x,p.y);}}} onPointerUp={e=>{drag.current=null;if(e.currentTarget.hasPointerCapture(e.pointerId))e.currentTarget.releasePointerCapture(e.pointerId);}} onPointerCancel={()=>{drag.current=null;}}>
    <rect width={w} height={h} fill="#e7e9df" stroke="#a5ae99"/>
    {plan.tiles.map(p=>{
      const tw=plan.tileWidth,th=plan.tileHeight,x=p.position[0]+w/2-tw/2,y=h/2-p.position[1]-th/2;
      const motion=movementAt((x+tw/2)/w*2-1,1-(y+th/2)/h*2,c),length=Math.min(tw,th)*.28;
      return <g key={p.id} pointerEvents="none"><polygon points={tileMapPolygon(plan,p).map(v=>v.join(',')).join(' ')} fill={c.colors[p.color]} stroke="#fff" strokeWidth=".5" opacity=".8"/><g transform={`translate(${x+tw/2} ${y+th/2}) rotate(${-motion.angle*180/Math.PI})`} stroke="#263b32" strokeWidth={Math.max(.7,tw*.025)} fill="none" opacity={motion.influence?1:.15}><path d={`M${-length} 0H${length}m${-length*.35} ${-length*.3}L${length} 0l${-length*.35} ${length*.3}`}/></g></g>;
    })}
    {c.movement.map((p,i)=>{const x=(p.x+1)*w/2,y=(1-p.y)*h/2,r=Math.min(w,h)*.027;
      return <g data-movement={p.id} key={p.id} role="button" tabIndex={0} aria-label={`Movement point ${i+1} ${p.kind}`} aria-pressed={selected===p.id} className="movement-point" onPointerDown={e=>{e.stopPropagation();onSelect(p.id);drag.current=p.id;svg.current!.setPointerCapture(e.pointerId);}} onKeyDown={e=>{const delta=e.shiftKey?.1:.02;const dirs:Record<string,[number,number]>={ArrowLeft:[-delta,0],ArrowRight:[delta,0],ArrowUp:[0,delta],ArrowDown:[0,-delta]};if(dirs[e.key]){e.preventDefault();onSelect(p.id);onMove(p.id,clamp(p.x+dirs[e.key][0],-1,1),clamp(p.y+dirs[e.key][1],-1,1));}if(e.key==='Enter'||e.key===' '){e.preventDefault();onSelect(p.id);}}}>
        {selected===p.id&&<circle cx={x} cy={y} r={p.radius*Math.min(w,h)/2} fill="#f3d27c" fillOpacity=".08" stroke="#8b713c" strokeWidth="1" strokeDasharray="5 4" pointerEvents="none"/>}
        <circle cx={x} cy={y} r={r+3} fill="white"/><circle cx={x} cy={y} r={r} fill={selected===p.id?'#b68c3b':'#435442'}/><text x={x} y={y+r*.1} dominantBaseline="middle" textAnchor="middle" fill="white" fontSize={r*1.15} fontWeight="600" pointerEvents="none">{i+1}</text>
      </g>;
    })}
  </svg><span className="movement-plan-hint">Click to place a {tool.toLowerCase()} · drag points to move · arrow keys for fine positioning</span></div>;
}
