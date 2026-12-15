export const rankingDemoCountries = [
  {id: "BR", label: "Brasil"},
  {id: "PT", label: "Portugal"},
  {id: "AO", label: "Angola"},
  {id: "MZ", label: "Moçambique"},
  {id: "US", label: "Estados Unidos"},
] as const;

export const rankingDemoStates = [
  ["AC", "Acre", "Rio Branco"],
  ["AL", "Alagoas", "Maceió"],
  ["AP", "Amapá", "Macapá"],
  ["AM", "Amazonas", "Manaus"],
  ["BA", "Bahia", "Salvador"],
  ["CE", "Ceará", "Fortaleza"],
  ["DF", "Distrito Federal", "Brasília"],
  ["ES", "Espírito Santo", "Vitória"],
  ["GO", "Goiás", "Goiânia"],
  ["MA", "Maranhão", "São Luís"],
  ["MT", "Mato Grosso", "Cuiabá"],
  ["MS", "Mato Grosso do Sul", "Campo Grande"],
  ["MG", "Minas Gerais", "Belo Horizonte"],
  ["PA", "Pará", "Belém"],
  ["PB", "Paraíba", "João Pessoa"],
  ["PR", "Paraná", "Curitiba"],
  ["PE", "Pernambuco", "Recife"],
  ["PI", "Piauí", "Teresina"],
  ["RJ", "Rio de Janeiro", "Rio de Janeiro"],
  ["RN", "Rio Grande do Norte", "Natal"],
  ["RS", "Rio Grande do Sul", "Porto Alegre"],
  ["RO", "Rondônia", "Porto Velho"],
  ["RR", "Roraima", "Boa Vista"],
  ["SC", "Santa Catarina", "Florianópolis"],
  ["SP", "São Paulo", "São Paulo"],
  ["SE", "Sergipe", "Aracaju"],
  ["TO", "Tocantins", "Palmas"],
] as const;

const headquarters = [
  ["AM", "Manaus"], ["PA", "Belém"], ["BA", "Salvador"], ["PE", "Recife"],
  ["GO", "Goiânia"], ["DF", "Brasília"], ["MG", "Belo Horizonte"], ["SP", "São Paulo"],
  ["PR", "Maringá"], ["RS", "Porto Alegre"],
] as const;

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

type Country = typeof rankingDemoCountries[number]["id"];
type Location = {country: Country; state: string; city: string};

const churchLocations = [...headquarters, ...rankingDemoStates.map(([state, , city]) => [state, city] as const)];
export const rankingDemoChurches = Array.from({length: churchCount}, (_, index) => {
  const [state, city] = churchLocations[index % churchLocations.length];
  return {
    id: index + 1, state, city,
    name: `Comunidade ${ministries[index % ministries.length]} ${branches[Math.floor(index / ministries.length)]}`,
    pastor: fictionalName(4501 + index * 37),
  };
});

const foreignLocations = [
  {country: "PT", state: "Lisboa", city: "Lisboa"},
  {country: "AO", state: "Luanda", city: "Luanda"},
  {country: "MZ", state: "Maputo", city: "Maputo"},
  {country: "US", state: "FL", city: "Orlando"},
] as const;
const independentLocations: Location[] = [
  ...headquarters.slice(0, independentGroupCount - foreignLocations.length).map(([state, city]) => ({country:"BR" as const, state, city})),
  ...foreignLocations,
];

type DemoGroup = Location & {id: number; name: string; church: typeof rankingDemoChurches[number] | null};
export const rankingDemoGroups: DemoGroup[] = [
  ...rankingDemoChurches.map((church, index) => ({
    id: church.id, church, name: groupNames[index % groupNames.length],
    country: "BR" as const, state: church.state, city: church.city,
  })),
  ...independentLocations.map((location, index) => ({
    ...location, id: churchCount + index + 1, name: groupNames[index], church: null,
  })),
];

export type DemoReader = {
  id: number;
  name: string;
  country: Country;
  state: string;
  city: string;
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
      country: group.country, state: group.state, city: group.city,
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
  world: "Mundial",
  country: "Nacional",
  state: "Estadual",
  city: "Municipal",
  churches: "Copa das igrejas",
  groups: "Liga dos grupos",
  church: "Leitores da igreja",
  group: "Leitores do grupo",
} as const;

export type RankingDemoScope = keyof typeof rankingDemoScopes;

export type RankingDemoFilters = {
  scope: RankingDemoScope;
  country: Country;
  state: string;
  city: string;
  churchId: number;
  groupId: number;
  independentOnly: boolean;
};

export function rankingDemoCities(state: string) {
  const cities = [
    ...rankingDemoStates.filter(([code]) => code === state).map(([, , city]) => city),
    ...rankingDemoGroups.filter(group => group.country === "BR" && group.state === state).map(group => group.city),
  ];
  return [...new Set(cities)].sort((a, b) => a.localeCompare(b, "pt-BR"));
}

export type DemoPeriod = "day" | "week" | "month";

export function rankingDemoBoard(filters: RankingDemoFilters, period: DemoPeriod = "month") {
  return readers.filter(reader => {
    if (filters.independentOnly && reader.churchId !== null) return false;
    switch (filters.scope) {
      case "world": return true;
      case "country": return reader.country === filters.country;
      case "state": return reader.country === "BR" && reader.state === filters.state;
      case "city": return reader.country === "BR" && reader.state === filters.state && reader.city === filters.city;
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
