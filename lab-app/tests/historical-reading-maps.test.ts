// @vitest-environment jsdom
import React from "react";
import {renderToStaticMarkup} from "react-dom/server";
import {describe,expect,it} from "vitest";
import {HistoricalReadingMaps,historicalReadingMaps} from "../src/components/HistoricalReadingMaps";

describe("original historical reading maps",()=>{
  it("has seven bounded maps with only valid links between stops",()=>{
    expect(historicalReadingMaps.map(map=>map.id)).toEqual([
      "patriarcas","exodo","canaa","reinos","exilio","persia","jesus-atos",
    ]);
    for(const map of historicalReadingMaps){
      const [west,south,east,north]=map.frame;
      expect(map.stops.length).toBeGreaterThanOrEqual(2);
      for(const {point:[lon,lat]} of map.stops){
        expect(lon).toBeGreaterThan(west);
        expect(lon).toBeLessThan(east);
        expect(lat).toBeGreaterThan(south);
        expect(lat).toBeLessThan(north);
      }
      expect(map.routes.every(route=>route.length>=2&&route.every(stop=>map.stops[stop]))).toBe(true);
    }
    expect(historicalReadingMaps.find(map=>map.id==="exodo")?.caution).toMatch(/discutidas/i);
    expect(historicalReadingMaps.find(map=>map.id==="persia")?.caution).toMatch(/não uma viagem de Ester/i);
  });

  it("renders responsive SVGs with full text legends and distinct identifiers across instances",()=>{
    const render=(initialMap?:"exodo")=>renderToStaticMarkup(
      React.createElement(React.Fragment,null,
        React.createElement(HistoricalReadingMaps,{initialMap}),
        React.createElement(HistoricalReadingMaps,{}),
      ),
    );
    // Two mounted components in one React tree share the document's SVG namespace.
    const host=document.createElement("div");
    host.innerHTML=render("exodo");
    expect(host.querySelectorAll("details")).toHaveLength(14);
    expect(host.querySelectorAll("details[open]")).toHaveLength(1);
    expect(host.querySelector("details[open] summary")?.textContent).toMatch(/Sinai/);
    const ids=Array.from(host.querySelectorAll("[id]")).map(node=>node.id);
    expect(new Set(ids).size).toBe(ids.length);
    for(const svg of host.querySelectorAll("svg")){
      expect(svg.style.width).toBe("100%");
      expect(svg.style.height).toBe("auto");
      expect(svg.getAttribute("role")).toBe("img");
      expect(svg.getAttribute("aria-labelledby")?.split(" ").every(id=>ids.includes(id))).toBe(true);
      expect(svg.parentElement?.querySelectorAll("ol li").length).toBe(svg.querySelectorAll("text[dominant-baseline]").length);
    }
  });
});
