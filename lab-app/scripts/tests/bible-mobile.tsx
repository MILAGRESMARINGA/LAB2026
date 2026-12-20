import {createRoot} from "react-dom/client";
import {BibleLibrary} from "../../src/components/BibleLibrary";
import "../../src/style.css";
import "../../src/components/appearance.css";
import "../../src/components/theme-surfaces.css";
createRoot(document.getElementById("root")!).render(<BibleLibrary signedIn onVideo={resource=>document.title=resource.title}/>);
