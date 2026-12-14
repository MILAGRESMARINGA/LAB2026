import {describe, expect, it} from "vitest";
import {
  rankingDemoBoard, rankingDemoChurches, rankingDemoCities, rankingDemoCountries,
  rankingDemoGroups, rankingDemoStates, rankingDemoTotals, rankingDemoTeams, rankingDemoProfile,
  type RankingDemoFilters,
} from "../src/features/rankingDemo";

const defaults: RankingDemoFilters = {
  scope: "world", country: "BR", state: "PR", city: "Maringá",
  churchId: 9, groupId: 161, independentOnly: false,
};
const board = (filters: Partial<RankingDemoFilters>) => rankingDemoBoard({...defaults, ...filters});

describe("Demonstração do ranking", () => {
  it("mantém os participantes, as lideranças e as comunidades consistentes", () => {
    const world = board({});
    expect(rankingDemoTotals).toEqual({
      readers: 4200, leaders: 200, churches: 10, independents: 200, membersPerGroup: 20,
    });
    expect(new Set(world.map(reader => reader.id)).size).toBe(4200);
    expect(new Set(world.map(reader => reader.name)).size).toBe(4200);
    for (const church of rankingDemoChurches) {
      expect(board({scope: "church", churchId: church.id})).toHaveLength(400);
    }
    for (const group of rankingDemoGroups) {
      const members = board({scope: "group", groupId: group.id});
      expect(members).toHaveLength(20);
      expect(members.filter(reader => reader.role === "leader")).toHaveLength(1);
    }
    expect(board({independentOnly: true})).toHaveLength(200);
    expect(board({independentOnly: true}).every(reader => reader.groupId === null && reader.churchId === null)).toBe(true);
  });

  it("oferece 26 estados, o Distrito Federal, municípios e outros países", () => {
    expect(board({scope: "country", country: "BR"})).toHaveLength(4180);
    for (const {id} of rankingDemoCountries.slice(1)) {
      expect(board({scope: "country", country: id})).toHaveLength(5);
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
    expect(rankingDemoTeams("churches","month")).toHaveLength(10);
    expect(rankingDemoTeams("groups","week")).toHaveLength(200);
    expect(rankingDemoTeams("churches","week").every(row => row.count === 400)).toBe(true);
    expect(rankingDemoTeams("groups","day").every(row => row.count === 20 && row.points >= 0 && row.points <= 100)).toBe(true);
    const member = board({scope:"group", groupId:161})[0];
    expect(rankingDemoProfile(member)).toMatchObject({church:expect.any(String), pastor:expect.any(String), group:expect.any(String), leader:expect.any(String)});
    expect(rankingDemoProfile(board({independentOnly:true})[0]).group).toBeUndefined();
  });

  it("ordena todos os perfis de forma determinística para a paginação", () => {
    const world = board({});
    expect(world).toEqual(board({}).slice().sort(
      (a, b) => b.points - a.points || b.days - a.days || a.id - b.id,
    ));
    expect(world.slice(0, 8).some(reader => world.slice(8, 16).some(next => next.id === reader.id))).toBe(false);
  });
});
