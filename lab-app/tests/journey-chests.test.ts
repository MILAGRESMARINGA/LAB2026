import {expect,it} from "vitest";
import {completedBooks} from "../src/components/JourneyChests";
import {createGamePlan} from "../src/domain/game-plan";
import {CHAPTERS} from "../src/domain/canon";
it("uses complete books from confirmed stages and ignores duplicates",()=>{
 const plan=createGamePlan();
 expect(completedBooks(plan,0)).toEqual([]);
 expect(completedBooks(plan,plan.length)).toHaveLength(66);
 const readings=CHAPTERS.filter(c=>c.book==="Gênesis");
 const partial={...plan[0],chapters:[...readings.slice(0,49),readings[0]]};
 expect(completedBooks([partial],1)).toEqual([]);
 const last={...plan[1],chapters:readings.slice(49)};
 expect(completedBooks([partial,last],1)).toEqual([]);
 expect(completedBooks([partial,last],2)).toEqual(["Gênesis"]);
});
