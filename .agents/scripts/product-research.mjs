const productAgents = new Set(["ux-designer", "frontend-ux-engineer", "gamification-engineer"]);

const sources = [
  {
    url: "https://www.nngroup.com/articles/progressive-disclosure/",
    topic: "Ensinar as ações no momento em que são usadas",
    passages: /defer|initially show|secondary screen/i,
    baseline: "Mostre primeiro a ação principal. Deixe opções avançadas e regras menos usadas para quando forem necessárias.",
  },
  {
    url: "https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html",
    topic: "Tamanho de alvos de toque",
    passages: /24 by 24 CSS pixels/i,
    baseline: "A WCAG 2.2 usa 24 × 24 pixels CSS como alvo mínimo, com exceções previstas pelo critério 2.5.8.",
  },
  {
    url: "https://www.w3.org/WAI/WCAG22/Understanding/status-messages.html",
    topic: "Feedback perceptível ao concluir uma ação",
    passages: /without receiving focus|assistive technologies/i,
    baseline: "Comunique mudanças de estado e resultados a tecnologias assistivas sem exigir que o usuário mova o foco.",
  },
];

async function readReference(source, fetchSource) {
  try {
    const response = await fetchSource(source.url, {
      headers: { accept: "text/html" },
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    if (!response.ok || !response.headers.get("content-type")?.includes("text/html") || !response.body) {
      return null;
    }
    // Reads are limited to public, fixed URLs. Never send prompts, issue text or credentials to a source.
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let html = "";
    try {
      while (html.length < 200_000) {
        const { done, value } = await reader.read();
        if (done) break;
        html += decoder.decode(value, { stream: true });
      }
    } finally {
      await reader.cancel().catch(() => {});
    }
    const paragraph = Array.from(html.slice(0, 200_000).matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi))
      .map((match) => match[1].replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim())
      .find((paragraph) => source.passages.test(paragraph));
    if (!paragraph) return null;
    const start = paragraph.search(source.passages);
    return paragraph.slice(start).split(" ").slice(0, 23).join(" ");
  } catch {
    return null;
  }
}

export async function researchProduct(agent, fetchSource = fetch) {
  if (!productAgents.has(agent)) return [];
  return Promise.all(sources.map(async ({ url, topic, baseline, passages }) => {
    const excerpt = await readReference({ url, passages }, fetchSource);
    return { url, topic, guidance: baseline, retrieved: excerpt !== null, excerpt };
  }));
}
