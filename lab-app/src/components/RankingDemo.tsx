import {useState} from "react";
import {ChevronLeft, ChevronRight, FlaskConical} from "lucide-react";
import {
  rankingDemoBoard, rankingDemoChurches, rankingDemoCities, rankingDemoCountries,
  rankingDemoGroups, rankingDemoScopes, rankingDemoStates, rankingDemoTotals,
  type RankingDemoFilters, type RankingDemoScope,
} from "../features/rankingDemo";
import "./ranking-demo.css";

const pageSize = 8;
const format = new Intl.NumberFormat("pt-BR");
const firstChurch = rankingDemoChurches[8];
const firstGroup = rankingDemoGroups.find(group => group.church.id === firstChurch.id)!;

const initialFilters: RankingDemoFilters = {
  scope: "world", country: "BR", state: "PR", city: "Maringá",
  churchId: firstChurch.id, groupId: firstGroup.id, independentOnly: false,
};

export function RankingDemo({onClose}: {onClose?: () => void}) {
  const [filters, setFilters] = useState(initialFilters);
  const [page, setPage] = useState(0);
  const {scope, country, state, city, churchId, groupId, independentOnly} = filters;
  const geographic = scope === "state" || scope === "city";
  const local = scope === "church" || scope === "group";
  const cities = geographic ? rankingDemoCities(state) : [];
  const groups = local ? rankingDemoGroups.filter(group => group.church.id === churchId) : [];
  const entries = rankingDemoBoard(filters);
  const totalPages = Math.max(1, Math.ceil(entries.length / pageSize));
  const start = page * pageSize;
  const end = Math.min(start + pageSize, entries.length);

  function update(patch: Partial<RankingDemoFilters>) {
    setFilters(current => ({...current, ...patch}));
    setPage(0);
  }

  return <section className="ranking-demo" aria-labelledby="ranking-demo-title">
    <header className="ranking-demo-heading">
      <div>
        <span className="ranking-demo-badge"><FlaskConical aria-hidden="true" /> Dados simulados</span>
        <h2 id="ranking-demo-title">Demonstração do ranking</h2>
        <p>Explore placares fictícios. Seus pontos e o ranking oficial ficam separados.</p>
      </div>
      {onClose && <button type="button" onClick={onClose}><ChevronLeft aria-hidden="true" /> Voltar ao ranking</button>}
    </header>
    <dl className="ranking-demo-totals" aria-label="Participantes da demonstração">
      <div><dt>Leitores</dt><dd>{format.format(rankingDemoTotals.readers)}</dd></div>
      <div><dt>Grupos</dt><dd>{rankingDemoTotals.leaders}</dd></div>
      <div><dt>Igrejas</dt><dd>{rankingDemoTotals.churches}</dd></div>
      <div><dt>Independentes</dt><dd>{rankingDemoTotals.independents}</dd></div>
    </dl>
    <p>Cada grupo tem {rankingDemoTotals.membersPerGroup} participantes, incluindo um líder.</p>
    <div className="ranking-demo-filters">
      <label>Classificação
        <select value={scope} onChange={event => {
          const next = event.currentTarget.value as RankingDemoScope;
          update(next === "church" || next === "group" ? {scope: next, independentOnly: false} : {scope: next});
        }}>
          {Object.entries(rankingDemoScopes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      {scope === "country" && <label>País
        <select value={country} onChange={event => {
          const next = rankingDemoCountries.find(choice => choice.id === event.currentTarget.value);
          if (next) update({country: next.id});
        }}>
          {rankingDemoCountries.map(choice => <option key={choice.id} value={choice.id}>{choice.label}</option>)}
        </select>
      </label>}
      {geographic && <label>Estado
        <select value={state} onChange={event => {
          const next = event.currentTarget.value;
          update({state: next, city: rankingDemoCities(next)[0] ?? ""});
        }}>
          {rankingDemoStates.map(([code, label]) => <option key={code} value={code}>{label}</option>)}
        </select>
      </label>}
      {scope === "city" && <label>Município
        <select value={city} onChange={event => update({city: event.currentTarget.value})}>
          {cities.map(choice => <option key={choice}>{choice}</option>)}
        </select>
      </label>}
      {local && <label>Igreja
        <select value={churchId} onChange={event => {
          const next = Number(event.currentTarget.value);
          const group = rankingDemoGroups.find(choice => choice.church.id === next);
          if (group) update({churchId: next, groupId: group.id});
        }}>
          {rankingDemoChurches.map(church => <option key={church.id} value={church.id}>{church.name}</option>)}
        </select>
      </label>}
      {scope === "group" && <label>Grupo
        <select value={groupId} onChange={event => update({groupId: Number(event.currentTarget.value)})}>
          {groups.map(group => <option key={group.id} value={group.id}>{group.name}</option>)}
        </select>
      </label>}
    </div>
    {!local && <label className="ranking-demo-check">
      <input type="checkbox" checked={independentOnly}
        onChange={event => update({independentOnly: event.currentTarget.checked})} />
      Mostrar apenas leitores independentes
    </label>}
    <p className="ranking-demo-count" role="status">
      {entries.length ? `${format.format(start + 1)}–${format.format(end)} de ${format.format(entries.length)} participantes` : "Sem participantes para estes filtros."}
    </p>
    <ol className="ranking-demo-entries" start={start + 1}>
      {entries.slice(start, end).map((reader, index) => <li key={reader.id}>
        <span className="ranking-demo-position" aria-hidden="true">#{format.format(start + index + 1)}</span>
        <span className="ranking-demo-reader">
          <strong>{reader.name}</strong>
          <small>{reader.city}, {reader.country === "BR" ? reader.state : reader.country} · {reader.days} {reader.days === 1 ? "dia lido" : "dias lidos"}</small>
        </span>
        <strong className="ranking-demo-points">{format.format(reader.points)} pts</strong>
      </li>)}
    </ol>
    {totalPages > 1 && <nav className="ranking-demo-pages" aria-label="Páginas do ranking simulado">
      <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>
        <ChevronLeft aria-hidden="true" /> Anterior
      </button>
      <span>{format.format(page + 1)} / {format.format(totalPages)}</span>
      <button type="button" disabled={page + 1 >= totalPages} onClick={() => setPage(page + 1)}>
        Próxima <ChevronRight aria-hidden="true" />
      </button>
    </nav>}
  </section>;
}
