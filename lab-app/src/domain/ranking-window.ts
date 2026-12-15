export const RANKING_LIMIT=100;
export const RANKING_PAGE_SIZE=10;
export const rankingCount=(total:number)=>Math.min(total,RANKING_LIMIT);
export const rankingPages=(total:number,size=RANKING_PAGE_SIZE)=>Math.ceil(rankingCount(total)/size);
