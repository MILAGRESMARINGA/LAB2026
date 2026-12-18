// @vitest-environment jsdom
import React, {act} from "react";
import {createRoot} from "react-dom/client";
import {expect, it, vi} from "vitest";
import {ApiBibleAbout, ApiBibleReader} from "../src/components/ApiBibleReader";
import {BIBLE_COPYRIGHT} from "../src/domain/api-bible";

it("renders the exact returned text as text and displays the copyright in both views", async () => {
 vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
 const text = "\n1  Exemplo <em>fictício</em>.\n";
 const response = (data: object) => Response.json({data, demo: true});
 vi.stubGlobal("fetch", vi.fn(async (url: string) => {
  const params = new URL(url, "http://localhost").searchParams;
  if (params.get("op") === "books") return response([{id: "DEM", name: "Demonstração"}]);
  if (params.get("op") === "chapters") return response([{id: "DEM.1", reference: "Demonstração 1"}]);
  return response({id: "DEM.1", reference: "Demonstração 1", content: text});
 }));
 const host = document.createElement("div");
 const root = createRoot(host);
 try {
  await act(async () => root.render(React.createElement(ApiBibleReader)));
  for (let step = 0; step < 3; step++) await act(async () => {});
  expect(host.querySelector(".api-reading-text")?.textContent).toBe(text);
  expect(host.querySelector(".api-reading-text em")).toBeNull();
  expect(host.querySelector("footer")?.textContent).toBe(BIBLE_COPYRIGHT);
  expect(host.textContent).toContain("um versículo fictício");
  await act(async () => root.render(React.createElement(ApiBibleAbout)));
  expect(host.querySelector("footer")?.textContent).toBe(BIBLE_COPYRIGHT);
 } finally {
  await act(async () => root.unmount());
  vi.unstubAllGlobals();
 }
});
