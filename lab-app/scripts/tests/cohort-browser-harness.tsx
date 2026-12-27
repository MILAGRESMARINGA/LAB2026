/* Local harness only: original group screens, original application shell. */
import {createRoot} from "react-dom/client";
import {Award,Flame,Trophy} from "lucide-react";
import {ReadingGroups} from "../../src/components/ReadingGroups";
import {MainNavigation} from "../../src/components/MainNavigation";
import {initializeAppearance,useAppearance} from "../../src/components/Appearance";
import "../../src/style.css";
import "../../src/components/journey-viewport.css";
import "../../src/components/atlas-shell.css";
import "../../src/components/atlas-live.css";
import "../../src/components/journey-home.css";
import "../../src/components/appearance.css";
import "../../src/components/ranking.css";
import "../../src/components/theme-surfaces.css";
import "../../src/components/studies-and-navigation-depth.css";
import "../../src/components/reading-contrast.css";
import "../../src/components/large-type.css";
import "../../src/components/web-reader-improvement.css";

function Harness(){
 const {theme,control}=useAppearance();
 return <div data-theme={theme} className="game-app">
  <header className="game-header"><div className="brandmark"><span className="brand-symbol"><Flame size={23}/></span><div><strong>LAB<span>GAME</span></strong><small>LEITURA ANUAL DA BÍBLIA</small></div></div><div className="header-status"><div className="journey-header-metrics"><span className="xp-counter"><Award size={18}/>273 XP</span><span className="talents-counter"><Trophy size={17}/>0 Talentos</span></div>{control}</div></header>
  <main className="game-content"><section className="group-tab-content"><ReadingGroups revision={0} joined={false} onChanged={()=>{}} onLeave={async()=>{throw Error("Not exercised")}} onRead={()=>{}}/></section></main>
  <MainNavigation activeTab="groups" onNavigate={()=>{}}/>
 </div>;
}
initializeAppearance();
createRoot(document.getElementById("root")!).render(<Harness/>);
