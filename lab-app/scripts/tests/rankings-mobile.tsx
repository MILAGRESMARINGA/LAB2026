import {createRoot} from "react-dom/client";
import {ReadingRankings} from "../../src/components/ReadingGroups";
import "../../src/style.css";
import "../../src/components/appearance.css";
import "../../src/components/theme-surfaces.css";
createRoot(document.getElementById("root")!).render(<section className="game-panel ranking-panel"><ReadingRankings onGroups={()=>{}}/></section>);
