import {jsPDF} from 'jspdf';
import type {Plan,Piece} from './model';
import {pieceColor,tileMapPolygon,clipPolygon} from './model';
const ink='#303b32',muted='#68716a';
function header(doc:jsPDF,title:string,sub:string){
  doc.setFillColor(ink);doc.rect(0,0,210,4,'F');doc.setTextColor(ink);doc.setFont('helvetica','bold');doc.setFontSize(21);doc.text(title,15,23);
  doc.setFont('helvetica','normal');doc.setFontSize(9);doc.setTextColor(muted);doc.text(sub,15,31);
}
function footer(doc:jsPDF,text:string){doc.setFontSize(8);doc.setTextColor(muted);doc.text(text,15,286);doc.text(String(doc.getNumberOfPages()),195,286,{align:'right'});}
function polygon(doc:jsPDF,points:[number,number][],color:string){
  if(points.length<3)return;
  doc.setFillColor(color);doc.setDrawColor('#b2b7af');doc.setLineWidth(.15);
  doc.lines(points.slice(1).map((p,i)=>[p[0]-points[i][0],p[1]-points[i][1]]),points[0][0],points[0][1],[1,1],'FD',true);
}
export function assemblyPDF(plan:Plan){
  const doc=new jsPDF({unit:'mm',format:'a4'}),c=plan.config;
  header(doc,'A surface, piece by piece.',c.name+' / '+c.layout+' layout / assembly guide / millimeters');
  doc.setFontSize(10);doc.setTextColor(ink);
  doc.text(c.columns+' columns × '+c.rows+' rows · '+c.width+' × '+c.height+' mm',15,43);
  const scale=Math.min(180/c.width,153/c.height),w=c.width*scale,h=c.height*scale,x=(210-w)/2,y=54;
  plan.tiles.forEach(p=>{
    polygon(doc,tileMapPolygon(plan,p).map(([a,b])=>[x+a*scale,y+b*scale]),pieceColor(p,c));
    const color=pieceColor(p,c).slice(1),n=parseInt(color,16),light=((n>>16)*.299+((n>>8)&255)*.587+(n&255)*.114)>150;
    doc.setTextColor(light?ink:'#ffffff');doc.setFontSize(Math.min(7,plan.tileWidth*scale*.55));
    doc.text(p.id.slice(1),x+(p.position[0]+c.width/2)*scale,y+(c.height/2-p.position[1])*scale+1,{align:'center'});
  });
  doc.setDrawColor(ink);doc.setLineWidth(.25);doc.rect(x,y,w,h);
  doc.setTextColor(muted);doc.setFontSize(8);doc.text(c.layout==='Honeycomb'?'TOP / staggered rows / row 01':'TOP / row 01',105,50,{align:'center'});
  doc.text('Overview scale 1:'+ (1/scale).toFixed(2)+' · print following sheets at 100% / Actual size',15,220);
  let ly=231;
  c.colors.forEach((color,i)=>{doc.setFillColor(color);doc.rect(15,ly-3,4,4,'F');doc.setTextColor(ink);doc.text(String.fromCharCode(65+i)+' · '+color+' · '+plan.colorStats[i].count+' tiles',22,ly);ly+=7;});
  footer(doc,'RELIEF STUDIO · Match every filename to its row-column ID.');
  const pagesX=Math.ceil(c.width/180),pagesY=Math.ceil(c.height/210);
  for(let py=0;py<pagesY;py++)for(let px=0;px<pagesX;px++){
    doc.addPage();header(doc,'Assembly sheet '+(py*pagesX+px+1),c.name+' · 1:1 · column '+(px+1)+'/'+pagesX+' · row '+(py+1)+'/'+pagesY);
    const sx=px*180,sy=py*210,sw=Math.min(180,c.width-sx),sh=Math.min(210,c.height-sy);
    for(const p of plan.tiles){
      const clipped=clipPolygon(tileMapPolygon(plan,p),sx,sy,sx+sw,sy+sh);
      if(clipped.length<3)continue;
      polygon(doc,clipped.map(([a,b])=>[15+a-sx,47+b-sy]),pieceColor(p,c));
      const cx=p.position[0]+c.width/2,cy=c.height/2-p.position[1];
      if(cx>=sx&&cx<sx+sw&&cy>=sy&&cy<sy+sh){doc.setTextColor(ink);doc.setFontSize(7);doc.text(p.id,15+cx-sx,44+cy-sy,{align:'center'});doc.circle(15+cx-sx,47+cy-sy,1.2);}

    }
    doc.setDrawColor(ink);doc.setLineWidth(.3);doc.rect(15,47,sw,sh);
    doc.setTextColor(muted);doc.setFontSize(8);doc.text('Origin '+sx+', '+sy+' mm · circles locate peg centers · TOP',15,38);
    doc.setLineWidth(.5);doc.line(15,273,65,273);doc.line(15,271,15,275);doc.line(65,271,65,275);doc.text('50 mm check scale',70,274);
    footer(doc,'A4 · Actual size / 100% · tape adjacent sheet edges together.');
  }
  if(c.baseplates||c.frame){
    doc.addPage();header(doc,'The mounting grid.',c.name+' / rear carrier arrangement viewed from the FRONT');
    const scale=Math.min(170/(c.width+18),180/(c.height+18)),ox=105-c.width*scale/2,oy=53;
    const mounting=plan.pieces.filter(p=>p.kind!=='tile');
    for(const p of mounting){
      const box=p.geometry.boundingBox!;
      const x=ox+(p.position[0]+box.min.x+c.width/2)*scale;
      const y=oy+(c.height/2-p.position[1]-box.max.y)*scale;
      doc.setFillColor(p.kind==='base'?'#eceee6':'#65735b');doc.setDrawColor('#819473');doc.setLineWidth(.3);
      doc.rect(x,y,p.size[0]*scale,p.size[1]*scale,'FD');
      doc.setTextColor(p.kind==='base'?ink:'#ffffff');doc.setFontSize(p.kind==='base'?10:6);
      doc.text(p.id,x+p.size[0]*scale/2,y+p.size[1]*scale/2+1,{align:'center'});
    }
    doc.setTextColor(muted);doc.setFontSize(9);
    doc.text('TOP / row 01',105,45,{align:'center'});
    doc.text(doc.splitTextToSize('B IDs identify carrier sections. F IDs identify the decorative bezel sections. Match the relative positions shown here before fixing anything to the wall. Two screw holes are provided in each baseplate. The tile faces point toward you.',178),16,250);
    footer(doc,'Front-view arrangement · grid joints include '+c.clearance.toFixed(2)+' mm clearance · dimensions in the print checklist.');
  }
  doc.addPage();header(doc,'Build your surface.',c.name+' / assembly sequence');
  const steps=[
    '1. Print a tile and its split peg baseplate as a fit check. The modeled diametric clearance is '+c.clearance.toFixed(2)+' mm. Tune clearance for your printer before a full batch.',
    '2. Keep every tile paired with its STL filename or print checklist ID. Tile T01-01 is the top-left corner when viewed from the front. Mark the top edge of each tile before removing it from the bed: print-bed +Y points upward on the map.',
    c.baseplates?'3. Arrange baseplates in their numbered grid positions. Slide the edge tabs into the matching recesses, then check alignment against the numbered map.':'3. Use the full-size sheets to mark tile centers on a suitable carrier. This design has no exported baseplates.',
    c.baseplates?'4. Secure each baseplate to a suitable wall or mounting board through the two 3.6 mm holes. Choose fixings for the wall and assembled weight. Hardware is not included.':'4. Choose an attachment suitable for your carrier and tile weight.',
    '5. Press each tile straight onto its split peg. The peg lip seats inside the blind receiver. Work row by row, following color letters and IDs.',
    c.frame?'6. Join the numbered bezel sections at the edge tabs. Secure the bezel to the wall or carrier with mounting tape appropriate to its weight. The frame is decorative.':'6. Check all tile positions and the alignment of the surface before hanging.',
    'Print settings are starting points. Use 0.20 mm layers, 3 perimeters and 15% infill with matte PLA. Solid PLA weights are upper-bound estimates and exclude supports and waste.',
  ];
  let sy=49;for(const text of steps){const lines=doc.splitTextToSize(text,177);doc.setFontSize(10);doc.setTextColor(ink);doc.text(lines,16,sy);sy+=lines.length*5+11;}
  const bases=plan.pieces.filter(p=>p.kind==='base'),frames=plan.pieces.filter(p=>p.kind==='frame');
  doc.setFontSize(9);doc.text('Backplates '+bases.map(p=>p.id).join(', '),16,252,{maxWidth:177});
  doc.text('Frame '+frames.map(p=>p.id).join(', '),16,265,{maxWidth:177});
  footer(doc,'Keep this guide with your project JSON and print checklist.');
  return doc.output('arraybuffer');
}
export function checklistPDF(plan:Plan){
  const doc=new jsPDF({unit:'mm',format:'a4'}),c=plan.config;
  let page=0,y=0;
  const newPage=()=>{if(page++)doc.addPage();header(doc,'The print checklist.',c.name+' / '+plan.pieces.length+' printable parts');doc.setFontSize(8);doc.setTextColor(muted);doc.text('DONE',15,44);doc.text('PIECE / COLOR',35,44);doc.text('BOUNDING BOX, MM',105,44);doc.text('SOLID PLA, G',193,44,{align:'right'});y=53;};
  newPage();
  const ordered=[...plan.pieces].sort((a,b)=>a.kind===b.kind?a.color-b.color||a.id.localeCompare(b.id):a.kind.localeCompare(b.kind));
  for(const p of ordered){
    if(y>264){footer(doc,'Tick each part as you print it. Labels correspond to the assembly map.');newPage();}
    doc.setDrawColor('#afb5ac');doc.rect(17,y-3,3.5,3.5);
    doc.setFillColor(pieceColor(p,c));doc.rect(28,y-3,3.5,3.5,'F');doc.setTextColor(ink);doc.setFontSize(8);
    const group=p.color>=0?String.fromCharCode(65+p.color):p.kind==='base'?'BASE':'FRAME';
    doc.text(p.id+' / '+group,35,y);doc.text(p.size.map(x=>x.toFixed(1)).join(' × '),105,y);doc.text((p.volume/1000*1.24).toFixed(1),193,y,{align:'right'});y+=6;
  }
  footer(doc,'Weights assume 100% solid PLA at 1.24 g/cm³. Sliced consumption will differ.');
  return doc.output('arraybuffer');
}
