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

const membershipSize = 20;
const groupsPerChurch = 20;
const independentCount = 200;
const number = (value: number, length: number) => String(value).padStart(length, "0");

export const rankingDemoChurches = headquarters.map(([state, city], index) => ({
  id: index + 1,
  name: `Igreja simulada ${number(index + 1, 2)} · ${city}`,
  state,
  city,
}));

export const rankingDemoGroups = rankingDemoChurches.flatMap(church =>
  Array.from({length: groupsPerChurch}, (_, index) => {
    const id = (church.id - 1) * groupsPerChurch + index + 1;
    return {id, church, name: `Grupo simulado ${number(id, 3)}`};
  }),
);

type Country = typeof rankingDemoCountries[number]["id"];
type DemoReader = {
  id: number;
  name: string;
  country: Country;
  state: string;
  city: string;
  churchId: number | null;
  groupId: number | null;
  role: "leader" | "member" | "independent";
  days: number;
  points: number;
};

function score(id: number) {
  // Keep the data reproducible across sessions. Points are illustrative, not live league calculations.
  const seed = (id * 7919 + 104729) % 5003;
  const days = 1 + seed % 30;
  return {days, points: days * 20 + (seed % 11) * 3};
}

const groupedCount = rankingDemoGroups.length * membershipSize;
const groupReaders: DemoReader[] = rankingDemoGroups.flatMap(group =>
  Array.from({length: membershipSize}, (_, index) => {
    const id = (group.id - 1) * membershipSize + index + 1;
    const leader = index === 0;
    return {
      id, name: `${leader ? "Líder" : "Leitor"} simulado ${number(id, 4)}`,
      country: "BR", state: group.church.state, city: group.church.city,
      churchId: group.church.id, groupId: group.id, role: leader ? "leader" : "member",
      ...score(id),
    };
  }),
);

const foreignLocations = [
  {country: "PT", state: "Lisboa", city: "Lisboa"},
  {country: "AO", state: "Luanda", city: "Luanda"},
  {country: "MZ", state: "Maputo", city: "Maputo"},
  {country: "US", state: "FL", city: "Orlando"},
] as const;

const independentReaders: DemoReader[] = Array.from({length: independentCount}, (_, index) => {
  const id = groupedCount + index + 1;
  const [state, , city] = rankingDemoStates[index % rankingDemoStates.length];
  const location = index < 180
    ? {country: "BR" as const, state, city}
    : foreignLocations[(index - 180) % foreignLocations.length];
  return {
    id, name: `Leitor independente simulado ${number(index + 1, 3)}`,
    ...location, churchId: null, groupId: null, role: "independent", ...score(id),
  };
});

const readers = [...groupReaders, ...independentReaders].sort(
  (a, b) => b.points - a.points || b.days - a.days || a.id - b.id,
);

export const rankingDemoTotals = {
  readers: readers.length,
  leaders: rankingDemoGroups.length,
  churches: rankingDemoChurches.length,
  independents: independentReaders.length,
  membersPerGroup: membershipSize,
};

export const rankingDemoScopes = {
  world: "Mundial",
  country: "Nacional",
  state: "Estadual",
  city: "Municipal",
  church: "Igreja",
  group: "Grupo",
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
    ...rankingDemoChurches.filter(church => church.state === state).map(church => church.city),
  ];
  return [...new Set(cities)].sort((a, b) => a.localeCompare(b, "pt-BR"));
}

export function rankingDemoBoard(filters: RankingDemoFilters) {
  return readers.filter(reader => {
    if (filters.independentOnly && reader.role !== "independent") return false;
    switch (filters.scope) {
      case "world": return true;
      case "country": return reader.country === filters.country;
      case "state": return reader.country === "BR" && reader.state === filters.state;
      case "city": return reader.country === "BR" && reader.state === filters.state && reader.city === filters.city;
      case "church": return reader.churchId === filters.churchId;
      case "group": return reader.groupId === filters.groupId;
    }
  });
}
