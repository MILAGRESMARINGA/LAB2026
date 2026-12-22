/** Public metadata and original editorial notes, never a copy of the source book. */
type Source = {
 title: string;
 author?: string;
 url: `https://${string}`;
 kind: "Texto bíblico" | "Leitura doutrinária" | "Comentário teológico";
 locator?: string;
 use: string;
};
export const FORMATION_SOURCES = {
 "efesios-2": {
  title: "Carta aos Efésios", locator: "2:1–10", url: "https://www.ebible.org/poronbv/EPH02.htm",
  kind: "Texto bíblico",
  use: "Observe a ordem do argumento: Deus dá vida, a salvação é recebida pela fé e as boas obras aparecem como propósito da nova vida."
 },
 "romanos-3": {
  title: "Carta aos Romanos", locator: "3:21–28", url: "https://www.ebible.org/poronbv/ROM03.htm",
  kind: "Texto bíblico",
  use: "Leia o argumento sobre a justificação gratuita em Cristo e por que ele exclui a vanglória."
 },
 "andrade-verdades-centrais": {
  author: "Claudionor Corrêa de Andrade", title: "As Verdades Centrais da Fé Cristã",
  url: "https://www.cpad.com.br/as-verdades-centrais-da-fe-crista/p", kind: "Leitura doutrinária",
  use: "Sugestão complementar para estudar a doutrina da salvação em uma obra pentecostal brasileira. O link identifica a obra; não reproduz o livro."
 },
 "barth-romanos": {
  author: "Karl Barth", title: "Carta aos Romanos",
  url: "https://fonteeditorial.com.br/loja/carta-aos-romanos/", kind: "Comentário teológico",
  use: "Leitura complementar para dialogar com outra tradição, sem tomar suas posições como a linha teológica do LABGAME. O link é uma referência bibliográfica."
 },
} as const satisfies Record<string, Source>;

type SourceKey = keyof typeof FORMATION_SOURCES;
const sourcesByLesson: Readonly<Partial<Record<string, readonly SourceKey[]>>> = {
 "salvacao-graca": ["efesios-2", "romanos-3", "andrade-verdades-centrais", "barth-romanos"],
};
export function formationSourcesFor(lessonId: string): readonly Source[] {
 return (sourcesByLesson[lessonId] ?? []).map(key => FORMATION_SOURCES[key]);
}

const connectionsByLesson: Readonly<Partial<Record<string, readonly string[]>>> = {
 "salvacao-graca": ["Efésios 2 apresenta a passagem da morte para a vida em Cristo e o lugar das boas obras. Romanos 3 trata de como Deus justifica o pecador e exclui o orgulho religioso. Lidos juntos, os textos ajudam a distinguir o fundamento da salvação, a graça de Deus em Cristo, da mudança de vida que se segue.", "Romanos trata da relação entre judeus e gentios diante de Deus. Nessa passagem, a Lei e os Profetas testemunham da justiça de Deus; não são uma caricatura de religião sem graça. Essa distinção evita confundir a crítica à vanglória com uma rejeição do Antigo Testamento."],
};
export function formationConnectionsFor(lessonId: string): readonly string[] {
 return connectionsByLesson[lessonId] ?? [];
}
