import {useId} from "react";

type Geo = readonly [lon: number, lat: number];
type MapStop = {name: string; point: Geo; note: string};
type MapFrame = readonly [west: number, south: number, east: number, north: number];
export type ReadingMapId = "patriarcas" | "exodo" | "canaa" | "reinos" | "exilio" | "persia" | "jesus-atos";
type ReadingMap = {
  id: ReadingMapId; title: string; ref: string; url: string;
  frame: MapFrame; story: string; caution: string; stops: readonly MapStop[];
  routes: readonly (readonly number[])[];
};

export const historicalReadingMaps: readonly ReadingMap[] = [
  {
    id: "patriarcas", title: "1. Os patriarcas: da Mesopotâmia ao Egito",
    ref: "Gênesis 11:27–12:9; 13:18; 46:1–7, 28–34", url: "https://bible.usccb.org/bible/genesis/12",
    frame: [28, 28, 48, 39],
    story: "A promessa a Abraão leva a família para Canaã. Mais tarde, a fome e a presença de José levam a casa de Jacó ao Egito, abrindo caminho para Êxodo.",
    caution: "Linhas unem os lugares narrados, sem reconstituir estradas antigas. Ur aparece na sua identificação tradicional, no sul da Mesopotâmia; Gósen é indicado como região aproximada.",
    stops: [
      {name:"Ur (localização tradicional)", point:[46.10,30.96], note:"Gênesis 11 menciona Ur dos caldeus como ponto de partida da família de Terá."},
      {name:"Harã", point:[39.03,36.87], note:"A família se estabelece aqui antes de Abrão seguir para Canaã."},
      {name:"Siquém", point:[35.28,32.21], note:"Em Canaã, Abrão ouve a promessa de que a terra seria dada à sua descendência."},
      {name:"Hebrom", point:[35.10,31.53], note:"A família patriarcal vive nos arredores de Manre e Hebrom."},
      {name:"Gósen (região)", point:[31.62,30.68], note:"José acolhe a família de Jacó no Egito."},
    ],
    routes: [[0,1,2,3],[3,4]],
  },
  {
    id:"exodo", title:"2. Do Egito ao Jordão: Êxodo, Sinai e deserto",
    ref:"Êxodo 12:37; 14; 19:1–6; Números 13:26; 33; Deuteronômio 34:1–8",
    url:"https://bible.usccb.org/bible/numbers/33", frame:[29,26.9,37,33.3],
    story:"A libertação do Egito leva à aliança, à caminhada no deserto e às campinas de Moabe. Ali, uma nova geração fica diante de Canaã.",
    caution:"As localizações da travessia do mar, do monte Sinai e de várias paradas são discutidas. O ponto na península serve apenas para ilustrar uma hipótese; não é coordenada certa nem reconstrução do itinerário.",
    stops:[
      {name:"Delta oriental (região)", point:[31.83,30.79], note:"A narrativa começa com a saída de Ramessés, no Egito."},
      {name:"Sinai (representação ilustrativa)", point:[33.97,28.55], note:"Êxodo situa no Sinai a aliança e a entrega da Lei; a localização do monte é debatida."},
      {name:"Cades-Barneia (região)", point:[34.42,30.63], note:"A volta dos espias e a crise de confiança ocorrem em Cades."},
      {name:"Campinas de Moabe (região)", point:[35.72,31.83], note:"A geração que sucedeu a do Êxodo prepara-se para atravessar o Jordão."},
    ],
    routes:[[0,1,2,3]],
  },
  {
    id:"canaa", title:"3. Canaã: Josué, Juízes e Rute",
    ref:"Josué 3–4; 6; 24:1–28; Juízes 4–5; Rute 1:1–6, 19–22",
    url:"https://bible.usccb.org/bible/joshua/3", frame:[33.6,30.6,36.8,33.7],
    story:"Depois do Jordão, Josué narra a entrada na terra e a renovação da aliança. Juízes mostra conflitos regionais; Rute põe em foco uma família entre Belém e Moabe, no mesmo pano de fundo.",
    caution:"O mapa situa episódios narrados em regiões diferentes. Não indica a ordem de ocupação, o traçado de campanhas, fronteiras tribais ou comprovação arqueológica.",
    stops:[
      {name:"Jericó", point:[35.44,31.87], note:"Do outro lado do Jordão, Jericó é o cenário da primeira grande ação narrada em Josué."},
      {name:"Siquém", point:[35.28,32.21], note:"Josué reúne as tribos para reafirmar sua lealdade à aliança."},
      {name:"Monte Tabor", point:[35.39,32.69], note:"Débora convoca Baraque para reunir forças na região, na história de Juízes 4."},
      {name:"Belém", point:[35.20,31.70], note:"Noemi e Rute chegam a Belém, cenário da colheita e do encontro com Boaz."},
      {name:"Moabe (região)", point:[35.72,31.31], note:"Da terra de Moabe, Rute acompanha Noemi de volta à terra de Judá."},
    ],
    routes:[[4,3]],
  },
  {
    id:"reinos", title:"4. Dois reinos e a ameaça assíria",
    ref:"1 Reis 12:1–24; 2 Crônicas 10; 2 Reis 17:1–6; 18:13; 19:32–36; Isaías 37",
    url:"https://bible.usccb.org/bible/2kings/17", frame:[32,29.7,45.4,38.6],
    story:"Após Salomão, Israel, ao norte, e Judá, ao sul, já não são o mesmo reino. A Assíria toma Samaria, enquanto o relato de Ezequias põe Jerusalém no centro de outra crise.",
    caution:"As linhas indicam alcance regional do poder assírio, não rotas de tropas nem fronteiras. A capital do reino do Norte variou; Samaria tornou-se capital depois da divisão.",
    stops:[
      {name:"Siquém", point:[35.28,32.21], note:"Roboão enfrenta a ruptura política narrada tanto em Reis quanto em Crônicas."},
      {name:"Samaria (Israel, Norte)", point:[35.19,32.27], note:"A tomada assíria de Samaria marca a queda do reino do Norte."},
      {name:"Jerusalém (Judá, Sul)", point:[35.23,31.78], note:"A crise de Ezequias é abordada em 2 Reis 19, Isaías 37 e 2 Crônicas 32."},
      {name:"Nínive (Assíria)", point:[43.15,36.37], note:"A cidade assíria aparece em Jonas, Naum e nos relatos ligados a Senaqueribe."},
    ],
    routes:[[3,1],[3,2]],
  },
  {
    id:"exilio", title:"5. Jerusalém, Babilônia e o exílio",
    ref:"2 Reis 24–25; Jeremias 39; Ezequiel 1:1–3; Daniel 1; Lamentações 1",
    url:"https://bible.usccb.org/bible/2kings/25", frame:[32,28.9,46.8,37.6],
    story:"O leitor acompanha a queda de Jerusalém pelo olhar de Reis e Jeremias. Lamentações dá voz à perda; Ezequiel e Daniel mudam o ponto de vista para quem está no exílio.",
    caution:"As linhas conectam o lugar de origem e o de destino, sem supor rota única ou simultaneidade de todas as deportações. O rio Quebar não recebe localização exata neste quadro.",
    stops:[
      {name:"Jerusalém", point:[35.23,31.78], note:"A cidade e o templo são queimados pelos babilônios; os textos narram deportações em momentos diferentes."},
      {name:"Babilônia (cidade)", point:[44.42,32.54], note:"A narrativa de Daniel liga a deportação de jovens de Judá à corte da Babilônia."},
    ],
    routes:[[0,1]],
  },
  {
    id:"persia", title:"6. Sob a Pérsia: Esdras, Ester e Neemias",
    ref:"Esdras 1; 5:1–2; 6:14–15; 7:1–10; Ester 1:1–3; Neemias 1:1; 2:1–11",
    url:"https://bible.usccb.org/bible/esther/1", frame:[32,28,50.4,38.1],
    story:"A reconstrução do templo sob Dario em Esdras 6 dá lugar à história dos judeus em Susã, em Ester. Depois a leitura retorna a Jerusalém com Esdras e os muros de Neemias.",
    caution:"A ligação com Susã é um salto do ponto de vista do leitor, não uma viagem de Ester nem uma mudança de toda a população judaica.",
    stops:[
      {name:"Babilônia", point:[44.42,32.54], note:"O decreto de Ciro permite que exilados retornem a Jerusalém; Esdras acompanha o retorno e a reconstrução."},
      {name:"Jerusalém", point:[35.23,31.78], note:"O templo volta a ser construído em Esdras 5–6; em Neemias, o foco passa aos muros e à vida da cidade."},
      {name:"Susã", point:[48.24,32.19], note:"É o cenário persa em que Ester começa; Neemias 1 também abre em Susã, em outro momento."},
    ],
    routes:[[0,1],[2,1]],
  },
  {
    id:"jesus-atos", title:"7. De Lucas para Atos: de Jerusalém ao Mediterrâneo",
    ref:"Lucas 4:14–16; 9:51; 24:44–53; Atos 1:8; 11:19–26; 16:11–12; 28:11–16",
    url:"https://bible.usccb.org/bible/acts/1", frame:[10.6,28.9,38,44.2],
    story:"O Evangelho acompanha Jesus da Galileia até Jerusalém. Atos abre retomando a promessa do Ressuscitado e segue o testemunho da Igreja, até a chegada de Paulo a Roma.",
    caution:"Os pontos representam episódios selecionados. As linhas não traçam um único itinerário contínuo de Jesus ou de Paulo nem todas as rotas de Atos.",
    stops:[
      {name:"Nazaré (Galileia)", point:[35.30,32.70], note:"Lucas apresenta Jesus na Galileia e narra sua passagem pela sinagoga de Nazaré."},
      {name:"Jerusalém", point:[35.23,31.78], note:"Aqui o Evangelho chega à paixão e à ressurreição; daqui Atos retoma a narrativa."},
      {name:"Antioquia da Síria", point:[36.16,36.20], note:"Atos 11 mostra a comunidade de onde partiria a missão de Barnabé e Saulo."},
      {name:"Filipos", point:[24.28,41.01], note:"A cidade da Macedônia marca a expansão narrada em Atos 16."},
      {name:"Roma", point:[12.48,41.89], note:"Atos encerra com Paulo em Roma anunciando o Reino de Deus."},
    ],
    routes:[[0,1],[1,2,3,4]],
  },
];

// Original diagram outlines, drawn for this atlas; no embedded images or map datasets.
// Longitude/latitude anchors locate the stops; shapes are simplified and are not a projection for navigation.
const seas: readonly Geo[][] = [
  // Mediterranean: African shore eastward, then Levant, Anatolia, Greece, and Italy westward.
  [[-5.6,36],[ -5.2,35.75],[0.1,35.85],[3,36.75],[8.15,36.95],
   [10.35,37.15],[11,36.85],[10.57,35.8],[10.91,34.7],[11.33,33.12],[13.19,32.88],[15.22,32.41],[16.21,31.35],[18.9,30.4],[20,32.04],[22,32.84],[24.1,31.91],[25.1,31.53],[27.22,31.36],[29.91,31.17],[31.20,31.58],[32.30,31.26],[34.3,31.38],[34.76,32.11],[35.53,33.93],[35.85,35.48],[36.22,36.35],
   [35.20,36.69],[34.64,36.80],[32.02,36.10],[30.64,36.86],[29.66,36.24],[28.26,36.70],[27.14,37.0],[27.13,38.44],[26.23,39.50],[26.40,40.08],[26.31,40.50],[26.86,40.35],[27.52,40.99],[28.86,40.96],[29.10,41.22],[28.91,40.97],[27.51,40.82],[26.47,40.62],
   [25.70,40.85],[24.48,40.84],[24.05,40.25],[23.33,40.45],[22.94,40.60],[22.93,39.91],[22.70,39.35],[23.27,39.17],[23.34,38.86],[24.56,38.17],[24,37.67],[23.42,37.99],[23,37.65],[23.2,36.47],[22.55,36.43],[22.54,36.76],[22.33,36.42],[22.13,36.79],[21.68,36.79],[21.55,37.64],[21.11,38.33],[20.72,38.75],[20.43,39.0],[20.04,39.7],[19.36,40.45],[19.49,41.32],[19.17,41.87],[18.53,42.37],[17.92,42.67],[16.41,43.49],[15.23,44.0],[14.83,44.99],[13.53,45.61],[12.40,45.42],[12.32,44.55],[12.61,44.06],[13.68,43.51],[14.1,42.73],[15.07,41.93],[16.17,41.92],[16.28,41.50],[17.93,40.80],[18.50,40.15],[18.35,39.80],[17.22,40.49],[16.64,39.96],[16.58,39.57],[17.14,38.91],[16,37.92],[15.63,38.18],[15.84,39.05],[15.59,39.68],[15.0,40.05],[14.27,40.79],[13.62,41.19],[12.27,41.74],[11.13,42.39],[10.19,43.85],[9.84,44.08],[8.9,44.42],[8.13,43.91],[7.3,43.66],[5.37,43.28],[3.94,43.42],[3.2,43.34],[3.04,42.28],[2.18,41.38],[0.97,41.05],[-0.1,39.46],[-0.45,38.35],[-0.77,37.59],[-2.46,36.81],[-4.42,36.66],[-5.4,36.06]],
  // Red Sea and adjacent gulfs along the Sinai peninsula.
  [[36.7,23],[35.2,24.1],[34.26,25.55],[33.94,27.0],[33.2,28.05],[32.52,29.97],[32.8,29.63],[33.18,29.05],[33.58,28.48],[34.24,27.74],[34.44,28.3],[34.63,28.65],[34.80,29.12],[34.98,29.56],[35.0,29.15],[34.95,28.70],[34.57,27.82],[35.65,27.64],[36.62,26.62],[37.2,25.58],[38.0,24.25],[39.1,22.6]],
  // South-west corner of the Black Sea where visible on the Acts frame.
  [[27.25,42.1],[28.04,41.98],[28.3,41.56],[28.98,41.27],[29.92,41.13],[30.5,41.06],[32.1,41.55],[33.27,42.03],[35.14,42.07],[36,41.68],[37.2,41.18],[39.3,41.08],[40.52,41.05],[42,43],[42,46],[36,47],[28,46.4]],
];
const islands: readonly Geo[][] = [
  [[32.25,35.15],[32.60,35.31],[34.60,35.65],[33.95,34.93],[33.02,34.63],[32.61,34.68]],
  [[23.53,35.32],[24.22,35.48],[25.14,35.32],[26.31,35.23],[25.71,35.00],[24.5,35.02],[23.60,35.11]],
  [[12.39,37.82],[13.55,38.17],[15.64,38.23],[15.18,37.44],[15.16,36.67],[14.18,36.68],[13.27,37.33]],
];
const rivers: readonly Geo[][] = [
  [[31.15,31.37],[31.22,30.03],[31.25,29.69],[31,29.3],[30.95,28.95],[30.78,28.58],[30.86,27.62],[31.2,27.18],[31.55,26.58],[32.83,25.7]],
  [[36.22,38.75],[38.9,37.15],[38.97,35.96],[40.17,35.32],[41.03,34.41],[42.88,34.47],[43.85,33.55],[44.42,32.54],[46.10,30.96],[47.72,30.50]],
  [[40.25,38.38],[42.28,37.32],[43.15,36.37],[43.56,35.4],[43.68,35.08],[44.39,33.31],[45.33,32.53],[47.72,30.50]],
  [[35.62,33.11],[35.59,32.81],[35.56,32.66],[35.55,32.36],[35.56,32.15],[35.52,31.76]],
];
const lakes: ReadonlyArray<{point:Geo; rx:number; ry:number}> = [
  {point:[35.5,31.54],rx:.105,ry:.21}, {point:[35.58,32.81],rx:.056,ry:.075},
];
const regionLabels: ReadonlyArray<{name:string; point:Geo}> = [
  {name:"Mar Mediterrâneo",point:[21,34.2]},
  {name:"Mediterrâneo oriental",point:[30.75,34.5]},
  {name:"Mar Vermelho",point:[34.57,27.05]},
  {name:"Egito",point:[30.18,29.3]}, {name:"Deserto da Arábia",point:[40.60,29.6]},
  {name:"Mar Negro",point:[32.9,42.6]},
];

const WIDTH=496, HEIGHT=312, PAD=20;
type XY = readonly [x:number, y:number];
function toXY(frame: MapFrame, point: Geo): XY {
  const [west, south, east, north] = frame;
  return [PAD + (point[0]-west)/(east-west)*(WIDTH-2*PAD),
    PAD + (north-point[1])/(north-south)*(HEIGHT-2*PAD)];
}
function svgPoints(frame: MapFrame, points: readonly Geo[]) {
  return points.map(point=>toXY(frame,point).map(value=>value.toFixed(2)).join(",")).join(" ");
}
// Gently offset overlapping numbered circles; the thin leader still anchors the city.
function layoutMarkers(originals: readonly XY[]): XY[] {
  const placed: XY[] = [];
  const candidates: XY[] = [[0,0],[-30,-18],[30,18],[30,-18],[-30,18],[-33,0],[33,0],[0,-33],[0,33]];
  for (const [x,y] of originals) {
    const result = candidates
      .map(([dx,dy]):XY => [x+dx,y+dy])
      .find(([px,py])=>px>=15&&px<=WIDTH-15&&py>=15&&py<=HEIGHT-15&&
        placed.every(([qx,qy])=>Math.hypot(px-qx,py-qy)>=29));
    placed.push(result??[x,y]);
  }
  return placed;
}

function IllustratedMap({map}:{map:ReadingMap}) {
  const uid=useId();
  const clip=uid+"-clip", title=uid+"-title", desc=uid+"-summary";
  const frame=map.frame;
  const originals=map.stops.map(stop=>toXY(frame,stop.point));
  const markerPositions=layoutMarkers(originals);
  return (
    <figure style={{margin:0,minWidth:0}}>
      <svg viewBox={"0 0 "+WIDTH+" "+HEIGHT} role="img" aria-labelledby={title+" "+desc}
        style={{display:"block",width:"100%",height:"auto",maxWidth:"48rem",borderRadius:"0.75rem",margin:"0.75rem auto"}}>
        <title id={title}>{map.title}</title>
        <desc id={desc}>{map.story} Os pontos numerados estão descritos na lista abaixo.</desc>
        <defs>
          <clipPath id={clip}><rect width={WIDTH} height={HEIGHT} rx="12"/></clipPath>
        </defs>
        <g clipPath={"url(#"+clip+")"}>
          <rect width={WIDTH} height={HEIGHT} fill="#18352f"/>
          <path d={"M0 0H"+WIDTH+"V"+HEIGHT+"H0Z"} fill="none" stroke="#569087" strokeWidth="3"/>
          <g fill="#0a2536" fillOpacity=".8" stroke="#75acae" strokeOpacity=".78" strokeWidth="2.1">
            {seas.map((sea,index)=><polygon key={index} points={svgPoints(frame,sea)}/>)}
          </g>
          <g fill="#22483b" stroke="#75acae" strokeWidth="1.3">
            {islands.map((island,index)=><polygon key={index} points={svgPoints(frame,island)}/>)}
          </g>
          <g fill="none" stroke="#6bafb8" strokeWidth="2" strokeOpacity=".72" aria-hidden="true">
            {rivers.map((river,index)=><polyline key={index} points={svgPoints(frame,river)}/>)}
          </g>
          {lakes.map(({point,rx,ry},index)=>{
            const [x,y]=toXY(frame,point);
            return <ellipse key={index} cx={x} cy={y} rx={rx*(WIDTH-2*PAD)/(frame[2]-frame[0])}
              ry={ry*(HEIGHT-2*PAD)/(frame[3]-frame[1])} fill="#0a2536" stroke="#75acae"/>;
          })}
          {regionLabels.map(({name,point})=>{
            const [x,y]=toXY(frame,point);
            return (name!=="Mediterrâneo oriental"||frame[0]>=26)&&x>70&&x<WIDTH-70&&y>25&&y<HEIGHT-24
              ?<text key={name} x={x} y={y} fill="#b6dce1" fontSize="15" textAnchor="middle" opacity=".85">{name}</text>
              :null;
          })}
          <g aria-hidden="true" fill="none" stroke="#f5cb62" strokeWidth="3" strokeDasharray="6 6" strokeLinecap="round">
            {map.routes.map((route,index)=><polyline key={index} points={svgPoints(frame,route.map(point=>map.stops[point].point))}/>)}
          </g>
          {map.stops.map((stop,i)=>{
            const [x,y]=originals[i], [px,py]=markerPositions[i];
            return <g key={stop.name} aria-hidden="true">
              {(x!==px||y!==py)&&<><line x1={x} y1={y} x2={px} y2={py} stroke="#eaf8fc" strokeWidth="2"/><circle cx={x} cy={y} r="2.5" fill="#eaf8fc"/></>}
              <circle cx={px} cy={py} r="12" fill="#f5cb62" stroke="#3d2b05" strokeWidth="2"/>
              <text x={px} y={py} fill="#172019" fontSize="17" fontWeight="800" textAnchor="middle" dominantBaseline="central">{i+1}</text>
            </g>;
          })}
          <g aria-hidden="true" fill="#eaf8fc" transform={"translate("+(WIDTH-33)+" 40)"}>
            <text x="0" y="-14" fontSize="14" fontWeight="700" textAnchor="middle">N</text>
            <path d="M0 -9L5 4L0 1L-5 4Z"/>
          </g>
        </g>
      </svg>
      <figcaption>
        <p><strong>Como ler o mapa:</strong> os números correspondem à lista. O tracejado indica ligações narrativas ou regionais, não estradas antigas.</p>
        <ol style={{display:"grid",gap:"0.45rem",paddingInlineStart:"1.5rem"}}>
          {map.stops.map(stop=><li key={stop.name}><strong>{stop.name}:</strong> {stop.note}</li>)}
        </ol>
        <p><strong>O que o mapa não mostra:</strong> {map.caution}</p>
        <p><strong>Textos-base:</strong> {map.ref}. <a href={map.url}>Consultar a referência principal (em inglês)</a>.</p>
      </figcaption>
    </figure>
  );
}

/** Read-only atlas: native disclosure works by keyboard, touch and without timers or network calls. */
export function HistoricalReadingMaps({initialMap,anchorLinks=false}:{initialMap?:ReadingMapId;anchorLinks?:boolean}) {
  const heading=useId();
  return (
    <section aria-labelledby={heading} style={{minWidth:0,overflowWrap:"anywhere"}}>
      <h2 id={heading}>Mapas da Jornada Histórica</h2>
      <p>Sete mapas originais para localizar os cenários da Bíblia. São esquemas geográficos sem escala cartográfica; as notas distinguem o que o texto narra do que é apenas uma aproximação.</p>
      {historicalReadingMaps.map(map=>(
        <details key={map.id} id={anchorLinks?"mapa-"+map.id:undefined} open={initialMap===map.id?true:undefined} style={{marginBlockEnd:"0.75rem"}}>
          <summary style={{cursor:"pointer",fontWeight:700,minHeight:"44px",paddingBlock:"0.65rem",boxSizing:"border-box"}}>{map.title}</summary>
          <p>{map.story}</p>
          <IllustratedMap map={map}/>
        </details>
      ))}
    </section>
  );
}
