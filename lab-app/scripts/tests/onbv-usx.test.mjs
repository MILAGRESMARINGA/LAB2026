import {spawnSync} from "node:child_process";
import {fileURLToPath} from "node:url";
import assert from "node:assert/strict";
import {test} from "node:test";

const script = fileURLToPath(new URL("../import-onbv-usx.py", import.meta.url));

function python(program) {
 const result = spawnSync("python3", ["-c", `
import runpy, sys
from xml.etree import ElementTree as ET
parse = runpy.run_path(sys.argv[1])["parse_book"]
${program}
`, script], {encoding: "utf8"});
 assert.ifError(result.error);
 assert.equal(result.status, 0, result.stderr);
}

test("USX parser preserves inline whitespace, notes, titles and continued verses", () => {
 python(`
root = ET.fromstring("""<usx version="3.0"><book code="GEN"/>
<chapter sid="GEN 1" number="1"/>
<para style="s1">Título <char style="it">da seção</char></para>
<para style="p">
 <verse sid="GEN 1:1" number="1"/>Texto  <char style="nd">Senhor</char> <note><char>nota</char></note> fim
</para>
<para style="q2">continuação<verse eid="GEN 1:1"/></para>
<chapter eid="GEN 1"/></usx>""")
blocks, = parse(root, "GEN", {1: 1})
assert [block["style"] for block in blocks] == ["s1", "p", "q2"]
assert blocks[1]["parts"] == [
    {"verse": 1}, {"text": "Texto  "}, {"text": "Senhor", "style": "nd"},
    {"text": " "}, {"note": "nota"}, {"text": " fim\u005cn"},
]
assert blocks[2]["parts"] == [{"text": "continuação"}]
`);
});

test("USX parser rejects verse counts that disagree with the versification", () => {
 python(`
root = ET.fromstring("""<usx version="3.0"><book code="GEN"/>
<chapter sid="GEN 1" number="1"/>
<para style="p"><verse sid="GEN 1:1" number="1"/>Texto<verse eid="GEN 1:1"/></para>
<chapter eid="GEN 1"/></usx>""")
try:
    parse(root, "GEN", {1: 2})
except ValueError as error:
    assert "versification" in str(error)
else:
    raise AssertionError("Mismatched versification accepted")
`);
});
