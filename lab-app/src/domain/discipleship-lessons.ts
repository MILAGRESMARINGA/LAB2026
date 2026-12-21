import first from "./discipleship/01.md?raw";
import second from "./discipleship/02.md?raw";
import third from "./discipleship/03.md?raw";
import fourth from "./discipleship/04.md?raw";
import fifth from "./discipleship/05.md?raw";
import sixth from "./discipleship/06.md?raw";

export const DISCIPLESHIP_LESSONS: Readonly<Record<string,string>>={
 "novo-nascimento":first,"salvacao-graca":second,"ler-biblia":third,
 "orar":fourth,"igreja-batismo":fifth,"discipulo-pratica":sixth,
};
export function lessonSections(markdown:string){
 return markdown.split(/^##\s+/m).slice(1).map(section=>{
  const [heading,...body]=section.trim().split("\n");
  return {heading,blocks:body.join("\n").trim().split(/\n\s*\n/).filter(Boolean)};
 });
}
