const membershipSize = 15;
const churchCount = 90;
const independentGroupCount = 10;
const branches = ["do Bosque", "da Colina", "do Vale", "do Jardim", "da Estação", "da Ponte", "do Lago", "das Palmeiras", "do Horizonte"];
const firstNames = ["Ana", "Bruno", "Camila", "Daniel", "Elisa", "Felipe", "Gabriela", "Henrique", "Isabela", "Júlia", "Lucas", "Marina", "Nicolas", "Olívia", "Paulo", "Rafaela", "Samuel", "Teresa", "Vicente", "Yasmin", "Lívia", "Miguel"];
const surnames = ["Almeida", "Barros", "Campos", "Dias", "Esteves", "Freitas", "Gomes", "Lima", "Macedo", "Neves", "Pereira", "Reis", "Silveira", "Teixeira"];
const lastNames = ["Azevedo", "Batista", "Cardoso", "Duarte", "Farias", "Lopes", "Miranda", "Nogueira", "Oliveira", "Ribeiro", "Santos", "Soares", "Vieira", "Xavier"];
const ministries = ["Fonte Serena", "Veredas da Fé", "Casa da Oliveira", "Pão e Esperança", "Semeadores da Luz", "Novo Caminho", "Porto da Graça", "Jardim da Palavra", "Harmonia da Vida", "Manancial da Paz"];
const groupNames = ["Raízes", "Boa Terra", "Peregrinos", "Estrela da Manhã", "Farol da Fé", "Mesa Aberta", "Caminho Vivo", "Monte das Oliveiras", "Sementes", "Horizonte", "Fonte Viva", "Água e Vida", "Nova Aliança", "Jardim", "Barco da Esperança", "Pão Diário", "Companheiros", "Voz e Vida", "Ponte de Luz", "Roda da Palavra"];

function fictionalName(id: number) {
  const index = id - 1;
  const first = index % firstNames.length;
  const middle = Math.floor(index / firstNames.length) % surnames.length;
  const last = (Math.floor(index / (firstNames.length * surnames.length)) + middle) % surnames.length;
  return [firstNames[first], surnames[middle], lastNames[last]].join(" ");
}

export const rankingDemoChurches = Array.from({length: churchCount}, (_, index) => ({
  id: index + 1,
  name: `Comunidade ${ministries[index % ministries.length]} ${branches[Math.floor(index / ministries.length)]}`,
  pastor: fictionalName(4501 + index * 37),
}));
type DemoGroup = {id: number; name: string; church: typeof rankingDemoChurches[number] | null};
export const rankingDemoGroups: DemoGroup[] = [
  ...rankingDemoChurches.map((church, index) => ({
    id: church.id, church, name: groupNames[index % groupNames.length],
  })),
  ...Array.from({length: independentGroupCount}, (_, index) => ({
    id: churchCount + index + 1, name: groupNames[index], church: null,
  })),
];

export type DemoReader = {
  id: number;
  name: string;
  churchId: number | null;
  groupId: number;
  role: "leader" | "member";
  days: number;
  activity: boolean[];
  streak: number;
  best: number;
  rewards: number;
  studies: number;
  videos: number;
  points: number;
};

function score(id: number) {
  const seed = (id * 7919 + 104729) % 5003;
  const activity = Array.from({length: 30}, (_, i) => (seed * (i + 5) + i * 41) % 101 < 30 + seed % 65);
  let streak = 0, best = 0;
  for (const completed of activity) {
    streak = completed ? streak + 1 : 0;
    best = Math.max(best, streak);
  }
  const days = activity.filter(Boolean).length;
  return {
    activity, streak, best, days, points: days * 120,
    rewards: Math.floor(days / 7), studies: Math.floor(days / 2),
    videos: Math.floor(days / 3),
  };
}

const readers: DemoReader[] = rankingDemoGroups.flatMap(group =>
  Array.from({length: membershipSize}, (_, index) => {
    const id = (group.id - 1) * membershipSize + index + 1;
    return {
      id, name: fictionalName(id),
      churchId: group.church?.id ?? null, groupId: group.id, role: index === 0 ? "leader" : "member",
      ...score(id),
    };
  }),
);

export const rankingDemoTotals = {
  readers: readers.length,
  groups: rankingDemoGroups.length,
  leaders: rankingDemoGroups.length,
  churches: rankingDemoChurches.length,
  independentGroups: rankingDemoGroups.length - rankingDemoChurches.length,
  independentReaders: readers.filter(reader => reader.churchId === null).length,
  membersPerGroup: membershipSize,
};

export const rankingDemoScopes = {
  individual: "Individual",
  churches: "Copa das igrejas",
  groups: "Liga dos GCs",
  church: "Leitores da igreja",
  group: "Leitores do grupo",
} as const;

export type RankingDemoScope = keyof typeof rankingDemoScopes;

export type RankingDemoFilters = {
  scope: RankingDemoScope;
  churchId: number;
  groupId: number;
  independentOnly: boolean;
};

export type DemoPeriod = "day" | "week" | "month";

export function rankingDemoBoard(filters: RankingDemoFilters, period: DemoPeriod = "month") {
  return readers.filter(reader => {
    if (filters.independentOnly && reader.churchId !== null) return false;
    switch (filters.scope) {
      case "individual": return true;
      case "churches": return reader.churchId !== null;
      case "groups": return true;
      case "church": return reader.churchId === filters.churchId;
      case "group": return reader.groupId === filters.groupId;
    }
  }).map(reader => {
    const days = reader.activity.slice(period === "day" ? -1 : period === "week" ? -7 : -30).filter(Boolean).length;
    return {...reader, days, points: days * 120};
  }).sort((a, b) => b.points - a.points || b.days - a.days || a.id - b.id);
}

export function rankingDemoTeams(scope: "churches" | "groups", period: DemoPeriod, independentOnly = false) {
  const teams = scope === "churches" ? rankingDemoChurches : rankingDemoGroups.filter(group => !independentOnly || !group.church);
  const window = period === "day" ? 1 : period === "week" ? 7 : 30;
  const totals = new Map<number, {readers:number; days:number}>();
  for (const reader of readers) {
    const id = scope === "churches" ? reader.churchId : reader.groupId;
    if (id === null) continue;
    const stats = totals.get(id) ?? {readers:0, days:0};
    stats.readers++;
    stats.days += reader.activity.slice(-window).filter(Boolean).length;
    totals.set(id, stats);
  }
  return teams.map(team => {
    const {readers:count, days} = totals.get(team.id) ?? {readers:0, days:0};
    return {team, count, points: count ? Math.round(10000 * days / (count * window))/100 : 0};
  }).sort((a,b) => b.points-a.points || a.team.id-b.team.id);
}

export function rankingDemoProfile(reader: DemoReader) {
  const church = rankingDemoChurches.find(church => church.id === reader.churchId);
  const group = rankingDemoGroups.find(group => group.id === reader.groupId);
  const leader = group ? readers.find(person => person.groupId === group.id && person.role === "leader")?.name : undefined;
  return {church:church?.name, pastor:church?.pastor, group:group?.name, leader};
}
