import {createRoot} from "react-dom/client";
import {ReadingGroups} from "../../src/components/ReadingGroups";
import "../../src/style.css";
import "../../src/components/appearance.css";
import "../../src/components/theme-surfaces.css";

// The browser test supplies the RPC responses separately from the SQL test.
createRoot(document.getElementById("root")!).render(
 <div className="game-app">
  <main className="game-content">
   <section className="game-panel">
    <ReadingGroups revision={0} joined={false} onCreate={()=>{}} onChurch={()=>{}}
     onManage={()=>{}} onLeave={async()=>{}}/>
   </section>
  </main>
 </div>,
);
