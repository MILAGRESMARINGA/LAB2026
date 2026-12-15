import {describe, expect, it} from "vitest";
import {
  rankingDemoBoard, rankingDemoChurches, rankingDemoCities, rankingDemoCountries,
  rankingDemoGroups, rankingDemoStates, rankingDemoTotals, rankingDemoTeams, rankingDemoProfile,
  type RankingDemoFilters,
} from "../src/features/rankingDemo";

const defaults: RankingDemoFilters = {
  scope: "world", country: "BR", state: "PR", city: "Maringá",
  churchId: 9, groupId: 9, independentOnly: false,
};
const board = (filters: Partial<RankingDemoFilters>) => rankingDemoBoard({...defaults, ...filters});

describe("Demonstração do ranking", () => {
  it("mantém os participantes, as lideranças e as comunidades consistentes", () => {
    const world = board({});
    expect(rankingDemoTotals).toEqual({
      readers: 1500, groups: 100, leaders: 100, churches: 90, independentGroups: 10, independentReaders: 150, membersPerGroup: 15,
    });
    expect(new Set(world.map(reader => reader.id)).size).toBe(1500);
    expect(new Set(world.map(reader => reader.name)).size).toBe(1500);
    for (const church of rankingDemoChurches) {
      expect(board({scope: "church", churchId: church.id})).toHaveLength(15);
    }
    for (const group of rankingDemoGroups) {
      const members = board({scope: "group", groupId: group.id});
      expect(members).toHaveLength(15);
      expect(members.filter(reader => reader.role === "leader")).toHaveLength(1);
    }
    const independent = board({independentOnly: true});
    expect(independent).toHaveLength(150);
    expect(new Set(independent.map(reader => reader.groupId)).size).toBe(10);
    expect(independent.every(reader => reader.churchId === null)).toBe(true);
    expect(new Set(rankingDemoChurches.map(church => church.name)).size).toBe(90);
  });

  it("oferece 26 estados, o Distrito Federal, municípios e outros países", () => {
    expect(board({scope: "country", country: "BR"})).toHaveLength(1440);
    for (const {id} of rankingDemoCountries.slice(1)) {
      expect(board({scope: "country", country: id})).toHaveLength(15);
    }
    expect(rankingDemoStates).toHaveLength(27);
    for (const [state] of rankingDemoStates) {
      const stateBoard = board({scope: "state", state});
      expect(stateBoard.length).toBeGreaterThan(0);
      const cityBoard = rankingDemoCities(state).map(city => board({scope: "city", state, city}));
      expect(cityBoard.every(readers => readers.length > 0)).toBe(true);
      expect(cityBoard.flat()).toHaveLength(stateBoard.length);
    }
    expect(rankingDemoCities("PR")).toEqual(["Curitiba", "Maringá"]);
  });

  it("oferece períodos e liga entre igrejas e grupos de tamanho consistente", () => {
    const day = rankingDemoBoard(defaults,"day"), week = rankingDemoBoard(defaults,"week");
    expect(day.every(reader => reader.days <= 1)).toBe(true);
    expect(week.every(reader => reader.days <= 7)).toBe(true);
    expect(rankingDemoTeams("churches","month")).toHaveLength(90);
    expect(rankingDemoTeams("groups","week")).toHaveLength(100);
    expect(rankingDemoTeams("churches","week").every(row => row.count === 15)).toBe(true);
    expect(rankingDemoTeams("groups","day").every(row => row.count === 15 && row.points >= 0 && row.points <= 100)).toBe(true);
    const member = board({scope:"group", groupId:9})[0];
    expect(rankingDemoProfile(member)).toMatchObject({church:expect.any(String), pastor:expect.any(String), group:expect.any(String), leader:expect.any(String)});
    const independentTeams = rankingDemoTeams("groups","week",true);
    expect(independentTeams).toHaveLength(10);
    expect(independentTeams.every(({count}) => count === 15)).toBe(true);
    const independent = rankingDemoProfile(board({independentOnly:true})[0]);
    expect(independent).toMatchObject({group:expect.any(String),leader:expect.any(String)});
    expect(independent.church).toBeUndefined();
    expect(independent.pastor).toBeUndefined();
  });

  it("ordena todos os perfis de forma determinística para a paginação", () => {
    const world = board({});
    expect(world).toEqual(board({}).slice().sort(
      (a, b) => b.points - a.points || b.days - a.days || a.id - b.id,
    ));
    expect(world.slice(0, 8).some(reader => world.slice(8, 16).some(next => next.id === reader.id))).toBe(false);
  });
});
