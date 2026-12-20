export const groupHierarchyFields = [
 ["church","Igreja"],
 ["president","Pastor Presidente"],
 ["coordinator","Coordenador de Grupos"],
 ["advisor","Conselheiro"],
 ["leader","Líder"],
 ["coleader","Colíder"],
] as const;

export type GroupHierarchy = Partial<Record<(typeof groupHierarchyFields)[number][0],string>>;
export type GroupIdentity = {name:string;official:boolean;hierarchy:GroupHierarchy;participants:string[]};
export type GroupTrendPeriod = "week"|"month";
export type GroupReaderActivity = {
 id:string;name:string;role:"Líder"|"Colíder"|"Participante";days:number;last_reading:string|null;read_today:boolean;
};
export type GroupDashboard = GroupIdentity & {
 day:number;week:number;month:number;previous_week:number;previous_month:number;
 member_count:number;active:number;inactive:number;consistency:number;
 members:GroupReaderActivity[];trend:{date:string;percent:number}[];
 achievements?:{medals:number;galardoes:number;talents:number;xp:number};
};

export const groupStatus = (official:boolean,formed=false) => official ? "Grupo de Leitura Oficial" : formed ? "Grupo ativo" : "Em formação";
export const percentage = (value:number) => value.toLocaleString("pt-BR",{maximumFractionDigits:1})+"%";
export const groupDate = (value:string) => value.slice(8,10)+"/"+value.slice(5,7);

export function filledGroupHierarchy(hierarchy:GroupHierarchy) {
 return groupHierarchyFields.flatMap(([key,label])=>{
  const name=hierarchy[key]?.trim();
  return name ? [{key,label,name}] : [];
 });
}

export function groupTrend(report:GroupDashboard,period:GroupTrendPeriod) {
 return report.trend.slice(period==="week"?-7:-30);
}

export async function renderGroupShareCard(report:GroupDashboard,period:GroupTrendPeriod):Promise<File> {
 const canvas=document.createElement("canvas");
 const context=canvas.getContext("2d");
 if(!context)throw Error("Não foi possível criar a imagem neste navegador.");
 const width=1080, margin=72, contentWidth=width-2*margin;
 function wrap(text:string,font:string) {
  context!.font=font;
  const lines:string[]=[];
  let line="";
  for(const word of text.split(/\s+/)){
   const next=line?line+" "+word:word;
   if(line&&context!.measureText(next).width>contentWidth){
    lines.push(line);line=word;
   }else line=next;
  }
  if(line)lines.push(line);
  return lines;
 }

 const titleFont="bold 68px system-ui";
 const copyFont="36px system-ui";
 const title=wrap(report.name,titleFont);
 const hierarchy=filledGroupHierarchy(report.hierarchy).map(({label,name})=>({label,lines:wrap(name,copyFont)}));
 const limit=24;
 const participants=wrap(report.participants.slice(0,limit).join(" • "),copyFont);
 const extra=Math.max(0,report.participants.length-limit);
 canvas.width=width;
 canvas.height=1000+title.length*78+hierarchy.reduce((sum,item)=>sum+55+item.lines.length*44,0)
  +(participants.length?60+participants.length*44:0)+(extra?50:0);

 const ctx=context;
 ctx.fillStyle="#102422";
 ctx.fillRect(0,0,width,canvas.height);
 ctx.fillStyle="#163632";
 ctx.fillRect(28,28,width-56,canvas.height-56);
 ctx.textBaseline="top";
 function write(text:string,x:number,y:number,font:string,color="#f1f7f2",maxWidth=contentWidth){
  ctx.font=font;ctx.fillStyle=color;ctx.fillText(text,x,y,maxWidth);
 }
 let y=margin;
 write("LABGAME  /  GRUPOS DE LEITURA",margin,y,"bold 26px system-ui","#bfe99d");
 y+=65;
 for(const line of title){write(line,margin,y,titleFont);y+=78;}
 if(report.official){
  ctx.fillStyle="#c8ea9e";ctx.fillRect(margin,y,526,52);
  write(groupStatus(true),margin+18,y+10,"bold 29px system-ui","#132c22",490);
  y+=80;
 }else{
  write(groupStatus(false,report.member_count>=3),margin,y,"bold 30px system-ui","#b9d8cb");
  y+=78;
 }
 for(const {label,lines} of hierarchy){
  write(label,margin,y,"bold 28px system-ui","#b9d8cb");
  y+=36;
  for(const line of lines){write(line,margin,y,copyFont);y+=44;}
  y+=19;
 }
 if(participants.length){
  write("Participantes ativos",margin,y,"bold 28px system-ui","#b9d8cb");y+=40;
  for(const line of participants){write(line,margin,y,copyFont);y+=44;}
  if(extra){write(`+ ${extra} participantes ativos`,margin,y,copyFont);y+=50;}
  y+=20;
 }
 const stats=[["Hoje",report.day],["Últimos 7 dias",report.week],["Últimos 30 dias",report.month]] as const;
 stats.forEach(([label,value],index)=>{
  const x=margin+index*320;
  ctx.fillStyle="#224943";ctx.fillRect(x,y,296,142);
  write(label,x+18,y+18,"bold 24px system-ui","#d3eddf",260);
  write(percentage(value),x+18,y+59,"bold 59px system-ui","#f1f7f2",260);
 });
 y+=174;
 write(`${report.active} ativos · ${report.inactive} inativos`,margin,y,"bold 33px system-ui");y+=55;
 const chart=groupTrend(report,period);
 const days=period==="week"?7:30;
 const value=period==="week"?report.week:report.month;
 const previous=period==="week"?report.previous_week:report.previous_month;
 write(`Leitura nos últimos ${days} dias`,margin,y,"bold 39px system-ui");y+=60;
 write(`Atual ${percentage(value)}  ·  Anterior ${percentage(previous)}`,margin,y,"31px system-ui","#b9d8cb");y+=69;
 const chartHeight=240,step=contentWidth/Math.max(chart.length,1);
 ctx.strokeStyle="#52746a";ctx.lineWidth=2;
 for(const line of [0,0.5,1]){
  const lineY=y+chartHeight*line;
  ctx.beginPath();ctx.moveTo(margin,lineY);ctx.lineTo(width-margin,lineY);ctx.stroke();
 }
 for(const [index,point] of chart.entries()){
  const height=Math.max(3,point.percent/100*chartHeight);
  ctx.fillStyle=point.percent?"#c8ea9e":"#688779";
  ctx.fillRect(margin+index*step+step*0.12,y+chartHeight-height,step*0.76,height);
 }
 y+=257;
 if(chart.length){
  const start=groupDate(chart[0].date),end=groupDate(chart[chart.length-1].date);
  write(start,margin,y,"27px system-ui","#b9d8cb");
  write(end,width-margin-80,y,"27px system-ui","#b9d8cb",80);
 }
 const png=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(
  blob=>blob?resolve(blob):reject(Error("Não foi possível salvar a imagem.")),"image/png"));
 return new File([png],"labgame-grupo-de-leitura.png",{type:"image/png"});
}
