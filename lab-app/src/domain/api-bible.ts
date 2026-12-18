export const BIBLE_COPYRIGHT = "As citações bíblicas foram extraídas da Nova Versão Internacional (NVI®), copyright © 1993, 2000, 2011 por Biblica, Inc.® Usado com permissão. Todos os direitos reservados no mundo todo.";

export type ApiBibleBook = {id: string; name: string};
export type ApiBibleChapterLink = {id: string; number: string; reference: string};
export type ApiBibleChapter = {
 id: string;
 reference: string;
 content: string;
 copyright?: string;
 fumsToken?: string;
};

export type ApiBibleResult<T> = {data: T; demo: boolean};
