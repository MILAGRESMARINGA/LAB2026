import {createRoot} from "react-dom/client";
import {StudyLibrary} from "../../src/components/StudyLibrary";
import "../../src/style.css";
import "../../src/components/appearance.css";
import "../../src/components/theme-surfaces.css";
createRoot(document.getElementById("root")!).render(<section className="game-panel daily-studies-panel"><header><h1>Estudos</h1></header><StudyLibrary completedDays={7} v2Game={null} onVideo={resource=>document.title=resource.title} onReward={async()=>{}}/></section>);
