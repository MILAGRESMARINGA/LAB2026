import overview from "./historical-guide-2027.json";
import daily from "./historical-daily-context.json";

const anchors=[1,28,93,139,191,263,328,357] as const;
// The seven Old Testament phases and the final synthesis organize this view.
// The New Testament runs in parallel throughout the schedule; no chapter is moved.
const bridges=[
 "O chamado de Abraão conduz à história de sua família. A chegada ao Egito prepara a abertura de Êxodo.",
 "A saída do Egito leva à aliança no Sinai. As leis e a caminhada no deserto preparam a geração que vai entrar em Canaã.",
 "A vida em Canaã alterna fidelidade e crise. Rute preserva a linhagem de Davi; Samuel faz a transição para a monarquia.",
 "A promessa feita a Davi e a construção do templo marcam o reino unido. As escolhas que se seguem ajudam a entender sua divisão.",
 "Os relatos de Reis e Crônicas situam os profetas no meio da crise dos dois reinos. Após a queda de Samaria, o relato acompanha Judá.",
 "A queda de Jerusalém abre o exílio. Lamentações dá voz à perda, enquanto Ezequiel e Daniel mostram perspectivas diferentes da vida longe da terra.",
 "A reconstrução de Jerusalém não esgota as promessas. Esdras e Neemias acompanham quem voltou; Ester mostra os judeus que permaneceram na Pérsia.",
 "Do jardim em Gênesis à cidade-jardim em Apocalipse, o rio e a árvore da vida ajudam a reconhecer o fio que chegou até aqui: Deus habita com seu povo.",
] as const;

const questions=[
 ["Em quais cenas a iniciativa de Deus vem antes da resposta humana?","Anote uma palavra ou imagem recorrente e confira o que muda de uma passagem para outra."],
 ["Como a libertação no Êxodo dá sentido à aliança, em vez de ser uma recompensa por obedecê-la?","Separe no texto o que Deus faz, o que o povo responde e o que ainda precisa aprender."],
 ["Como as escolhas da comunidade afetam as pessoas que têm menos poder?","Identifique um contraste entre a infidelidade recorrente em Juízes e a fidelidade cotidiana vista em Rute."],
 ["Que diferença aparece entre o poder que o rei exerce e a responsabilidade que Deus lhe confia?","Quando houver dois relatos, compare o que um destaca e o outro deixa em segundo plano."],
 ["Que injustiças ou falsas seguranças o profeta confronta no contexto do seu povo?","Separe o acontecimento político, a reação do povo e a interpretação que o texto oferece."],
 ["Como o texto dá lugar ao lamento sem tratar a esperança como negação da perda?","Ao comparar os livros, identifique quem fala, a quem fala e se a passagem narra o fato ou responde a ele."],
 ["Quem age para reconstruir e quem cuida do povo longe de Jerusalém?","Distinga o cenário de cada passagem: carta, corte persa, templo ou muros da cidade. Compare sem confundir épocas."],
 ["O que reaparece, transformado, quando você compara o começo de Gênesis e a nova criação em Apocalipse?","Escolha uma imagem em cada livro e explique o que significa em seu próprio contexto antes de ligar as duas."],
] as const;

export const historicalBlocks=overview.map((phase,index)=>({...phase,first:anchors[index],last:(anchors[index+1]??366)-1,bridge:bridges[index],study:questions[index]}));
export function historicalReadingFlow(day:number){
 if(!Number.isInteger(day)||day<1||day>365)return undefined;
 const block=historicalBlocks.find(b=>day>=b.first&&day<=b.last);
 const entry=daily[day-1];
 if(!block||!entry)return undefined;
 return {block,context:entry[0],connection:entry[1],relation:entry[2]};
}
