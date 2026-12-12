import {createContext} from "react";

// The app is remounted on account changes. A V2 reward belongs to a single run.
export const PanoramaScope=createContext<{userId:string;runId:string|null;completed:string}|null>(null);
