import {ArrowLeft,CheckCircle2,Flame} from "lucide-react";
import {BibleReader} from "../../src/components/BibleReader";
import {PanoramaScope} from "../../src/components/panorama-scope";
import "../../src/components/journey-viewport.css";
import "../../src/components/atlas-shell.css";
import "../../src/components/appearance.css";
// CI-only harness. Uses the actual production component; network is simulated by Playwright.
import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import {BibleProjectPlayer} from '../../src/components/BibleProjectPlayer';
import {getBibleProjectVideos} from '../../src/domain/bibleproject';
import '../../src/style.css';
import "../../src/components/theme-surfaces.css";
import {useAppearance} from "../../src/components/Appearance";
function Harness(){
 const {theme}=useAppearance();
 const [open,setOpen]=useState(true);
 const [xp,setXp]=useState(0);
 return <div className="game-app" data-theme={theme}><output aria-label="XP recebido">{xp}</output>{open?<BibleProjectPlayer resource={getBibleProjectVideos('Gênesis')[0]} book="Gênesis" signedIn runId="00000000-0000-4000-8000-000000000001" onClose={()=>setOpen(false)} onBonus={setXp}/>:<button onClick={()=>setOpen(true)}>Reabrir panorama</button>}</div>;
}
createRoot(document.getElementById('root')!).render(location.search.includes("reading")?<ReaderHarness/>:<Harness/>);

function ReaderHarness(){
 const {theme}=useAppearance();
 const [done,finish]=useState(false);
 return <div className="game-app is-journey-screen" data-theme={theme}>
  <header className="game-header">LABGAME</header>
  <main className="game-content"><section className="lesson-screen game-panel">
   <div className="lesson-head"><button className="lesson-back" aria-label="Voltar"><ArrowLeft/></button><div className="lesson-screen-progress"><div style={{width:"66%"}}/></div><span className="flame-indicator"><Flame/>0</span></div>
   {done?<div className="lesson-feedback">
    <div className="victory-icon"><CheckCircle2 size={47}/></div><span className="eyebrow">LEITURA REGISTRADA</span>
    <h1>Excelente!</h1><p>Você confirmou Salmos 1 e recebeu <strong>+10 XP</strong>.</p>
    <button className="primary-cta" type="button">PRÓXIMO CAPÍTULO</button>
   </div>:<div className="lesson-reading"><PanoramaScope.Provider value={{userId:"test",runId:null,completed:""}}>
    <BibleReader journeyMode chapterId="1:1" onConfirm={()=>finish(true)} onVideo={()=>undefined}/>
   </PanoramaScope.Provider></div>}
  </section></main>
  <nav className="game-main-navigation">Menu</nav>
 </div>;
}
