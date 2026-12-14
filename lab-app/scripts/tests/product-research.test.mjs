import test from "node:test";
import assert from "node:assert/strict";
import { researchProduct } from "../../../.agents/scripts/product-research.mjs";

test("product specialists retrieve only public references and tolerate failed sources", async () => {
  const calls = [];
  const references = await researchProduct("ux-designer", async (url, options) => {
    calls.push({ url, options });
    if (url.includes("nngroup")) throw Error("temporarily unavailable");
    return new Response("<p>Interactive targets are 24 by 24 CSS pixels.</p>", {
      headers: { "content-type": "text/html" },
    });
  });
  assert.equal(calls.length, 3);
  assert.ok(calls.every(({ options }) => options.redirect === "error" && !options.headers.authorization));
  assert.deepEqual(references.filter(({ retrieved }) => retrieved).map(({ topic }) => topic), ["Tamanho de alvos de toque"]);
  assert.ok(references.every(({ guidance }) => guidance.length > 30));
  assert.deepEqual(await researchProduct("database-engineer", () => assert.fail("unexpected lookup")), []);
});
