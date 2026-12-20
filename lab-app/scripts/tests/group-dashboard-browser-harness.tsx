import {useState} from "react";
import {createRoot} from "react-dom/client";
import {GroupReadingAlerts} from "../../src/components/GroupReaders";
import {ReadingGroups} from "../../src/components/ReadingGroups";
import "../../src/style.css";
import "../../src/components/appearance.css";
import "../../src/components/theme-surfaces.css";

function GroupHarness(){
 const [revision,refresh]=useState(0);
 return <div className="game-app">
  <main className="game-content">
   <GroupReadingAlerts userId="browser-reader" onRead={()=>{}}/>
   <section className="group-tab-content">
    <ReadingGroups revision={revision} joined={false} onChanged={()=>refresh(value=>value+1)} onRead={()=>{}} onLeave={async()=>{}}/>
   </section>
  </main>
 </div>;
}

createRoot(document.getElementById("root")!).render(<GroupHarness/>);
