import {expect, it, vi} from "vitest";
import {createBibleHandler} from "../server/api-bible";

const request = (params: string, method = "GET") =>
 new Request(`http://localhost/api/bible?${params}`, {method});

it("serves one fictional verse when both server settings are empty", async () => {
 const upstream = vi.fn<typeof fetch>();
 const handle = createBibleHandler({}, upstream);
 expect(await (await handle(request("op=books"))).json()).toMatchObject({data: [{id: "DEM"}], demo: true});
 expect(await (await handle(request("op=chapters&id=DEM"))).json()).toMatchObject({data: [{id: "DEM.1"}], demo: true});
 const result = await handle(request("op=chapter&id=DEM.1"));
 expect(result.headers.get("cache-control")).toBe("no-store");
 expect(await result.json()).toMatchObject({data: {content: /^1 [^\n]+$/}, demo: true});
 expect((await handle(request("op=chapter&id=DEM.2"))).status).toBe(404);
 expect(upstream).not.toHaveBeenCalled();
});

it("uses only the configured edition and returns chapter content verbatim", async () => {
 const content = "\n1 Texto fictício.  \n2 <trecho de teste>\n";
 const upstream = vi.fn<typeof fetch>()
  .mockResolvedValueOnce(Response.json({data: [{id: "GEN", name: "Gênesis"}]}))
  .mockResolvedValueOnce(Response.json({data: [{id: "GEN.1", number: "1", reference: "Gênesis 1"}]}))
  .mockResolvedValueOnce(Response.json({data: {id: "GEN.1", reference: "Gênesis 1", content}, meta: {fumsToken: "fixture-token"}}));
 const handle = createBibleHandler({API_BIBLE_KEY: "mock-test-key", BIBLE_ID: "fixture-id"}, upstream);
 await handle(request("op=books&bibleId=ignored"));
 await handle(request("op=chapters&id=GEN"));
 const result = await handle(request("op=chapter&id=GEN.1"));
 expect(upstream.mock.calls.map(([url]) => String(url))).toEqual([
  "https://api.scripture.api.bible/v1/bibles/fixture-id/books",
  "https://api.scripture.api.bible/v1/bibles/fixture-id/books/GEN/chapters",
  "https://api.scripture.api.bible/v1/bibles/fixture-id/chapters/GEN.1?content-type=text",
 ]);
 expect(upstream.mock.calls[2][1]).toMatchObject({headers: {"api-key": "mock-test-key"}, redirect: "error"});
 const body = await result.text();
 expect(body).not.toContain("mock-test-key");
 expect(JSON.parse(body)).toMatchObject({data: {content, fumsToken: "fixture-token"}, demo: false});
});

it("rejects bad routes and keeps upstream errors out of the user response", async () => {
 const upstream = vi.fn<typeof fetch>().mockResolvedValue(new Response("private upstream details", {status: 401}));
 const handle = createBibleHandler({API_BIBLE_KEY: "mock-test-key", BIBLE_ID: "fixture-id"}, upstream);
 expect((await handle(request("op=chapter&id=GEN.1%2f.."))).status).toBe(400);
 expect((await handle(request("op=books", "POST"))).status).toBe(405);
 expect(upstream).not.toHaveBeenCalled();
 const response = await handle(request("op=books"));
 expect(response.status).toBe(502);
 expect(await response.text()).not.toContain("private upstream details");
 const partial = createBibleHandler({BIBLE_ID: "fixture-id"}, upstream);
 expect((await partial(request("op=books"))).status).toBe(503);
});
