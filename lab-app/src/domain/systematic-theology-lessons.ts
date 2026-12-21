import first from "./systematic-theology/01.md?raw";
import second from "./systematic-theology/02.md?raw";
import third from "./systematic-theology/03.md?raw";
import fourth from "./systematic-theology/04.md?raw";
import fifth from "./systematic-theology/05.md?raw";
import sixth from "./systematic-theology/06.md?raw";
import seventh from "./systematic-theology/07.md?raw";
import eighth from "./systematic-theology/08.md?raw";

export const SYSTEMATIC_THEOLOGY_LESSONS: Readonly<Record<string,string>>={
 "bibliologia":first,"teologia-propria":second,"cristologia":third,
 "pneumatologia":fourth,"antropologia-hamartiologia":fifth,"soteriologia":sixth,
 "eclesiologia":seventh,"escatologia":eighth,
};
