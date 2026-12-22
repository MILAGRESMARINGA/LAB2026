import React from "react";
import {createRoot} from "react-dom/client";
import App from "./App";
import "./style.css";
import "./components/atlas-shell.css";
import "./components/atlas-live.css";
import "./components/journey-home.css";
import "./components/appearance.css";
import "./components/ranking.css";
import "./components/theme-surfaces.css";
import "./components/studies-and-navigation-depth.css";
import "./components/reading-contrast.css";
import "./components/large-type.css";
import "./components/web-reader-improvement.css";
import {initializeAppearance} from "./components/Appearance";
import {captureCupInvite} from "./features/cup";
initializeAppearance();
captureCupInvite();
createRoot(document.getElementById("root")!).render(<React.StrictMode><App/></React.StrictMode>);

// Cache only the public application shell. User data and Bible API remain network-only.
if(import.meta.env.PROD&&"serviceWorker" in navigator){
 window.addEventListener("load",()=>{
  void navigator.serviceWorker.register("/sw.js",{scope:"/"}).catch(error=>{
   console.warn("Modo instalável indisponível:",error);
  });
 });
}
