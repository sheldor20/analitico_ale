'use client';

import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { ArrowRight, CalendarDays, ChartNoAxesCombined, Flag, Target, Trophy } from 'lucide-react';
import { aggregate, analyze, money, MONTHS, percent, summarize } from '@/lib/analytics.mjs';
import { prepareAgendaEntries, selectAgendaEntries } from '@/lib/consolidated-agenda.mjs';
import { buildPeriodGoalAlerts, defaultGoalAlertMonth } from '@/lib/goal-alerts.mjs';
import { analysisRows } from '@/lib/registry.mjs';
import { listWorkspaceAppointments } from '@/lib/relationship-store';
import { zonedDateTimeInput } from '@/lib/relationship.mjs';
import { useCalendarToday } from '@/lib/use-calendar-today';
import type { Dataset } from '@/lib/types';
import GoalAlerts from './goal-alerts';

type Priority = ReturnType<typeof analyze>;
type Props = {
  dataset: Dataset;
  userId: string;
  historical: boolean;
  openGoals: boolean;
  central: string;
  onAgenda: () => void;
  onCentral: (central?: string) => void;
  onPa: (row?: Priority) => void;
  onPeriods: () => void;
};

const metric = (value: number | null) => value == null ? '—' : money(value);
const dateLabel = (value: string) => value.split('-').reverse().join('/');
const shortMonth = (month: string) => month.charAt(0) + month.slice(1).toLowerCase();
const barWidth = (value: number, scale: number) => `${Math.min(100, Math.max(0, value / scale * 100))}%`;

export default function ManagementDashboard({ dataset, userId, historical, openGoals, central, onAgenda, onCentral, onPa, onPeriods }: Props) {
  const today = useCalendarToday();
  const todayLabel = new Intl.DateTimeFormat('pt-BR', {
    weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC',
  }).format(new Date(`${today}T12:00:00Z`));
  const currentYear = today.startsWith(`${dataset.year}-`);
  const [agenda, setAgenda] = useState<{
    scope: string;
    entries: ReturnType<typeof prepareAgendaEntries>;
    error?: boolean;
  }>();
  const [goalsOpen, setGoalsOpen] = useState(openGoals);
  const [visitedGoals, setVisitedGoals] = useState(openGoals);
  const agendaScope = `${userId}:${dataset.year}:${today}`;

  useEffect(() => {
    if (historical || !currentYear) return;
    let active = true;
    listWorkspaceAppointments(dataset.year, userId)
      .then(appointments => {
        if (active) setAgenda({ scope: agendaScope, entries: prepareAgendaEntries(appointments, dataset.registry?.entities ?? []) });
      })
      .catch(() => {
        if (active) setAgenda({ scope: agendaScope, entries: [], error: true });
      });
    return () => { active = false; };
  }, [agendaScope, currentYear, dataset.registry, dataset.year, historical, userId]);

  const agendaState = agenda?.scope === agendaScope ? agenda : undefined;
  const commitments = agendaState && !historical && currentYear
    ? selectAgendaEntries(agendaState.entries, { month: today.slice(0, 7), date: today }).visible
    : [];

  const { annual, centrals, cutoff, latestCutoff, monthly, priorities, paCount, goalTargets, goals, goalMonth } = useMemo(() => {
    const rows = analysisRows(dataset);
    const scopedRows = central === 'all' ? rows : rows.filter(row => row.central === central);
    const baseRows = scopedRows.filter(row => row.source === 'base');
    const base = aggregate(baseRows.filter(row => row.metric === 'VN'), 'central');
    const options = { year: dataset.year, period: 'annual', month: 11 };
    const centrals = base.map(row => analyze(row, options))
      .sort((a, b) => (b.actual ?? -Infinity) - (a.actual ?? -Infinity));
    const dates = base.filter(row => row.actuals.some((value: number | null) => value != null))
      .flatMap(row => [row.cutoffMin ?? row.cutoff, row.cutoff])
      .filter(date => date.startsWith(`${dataset.year}-`)).sort();
    const monthly = MONTHS.map((label, month) => ({
      label, ...summarize(base.map(row => analyze(row, { ...options, period: 'month', month }))),
    }));
    const points = aggregate(scopedRows.filter(row => row.source === 'cadence' && row.metric === 'VN' && row.pa != null), 'pa');
    const priorities = points.map(row => analyze(row, options))
      .filter(row => row.complete && !row.annualConflict && (row.projectionGap ?? (row.remainingDays === 0 ? row.gap : 0) ?? 0) > 0)
      .sort((a, b) => ((b.projectionGap ?? b.gap) ?? 0) - ((a.projectionGap ?? a.gap) ?? 0) || a.name.localeCompare(b.name, 'pt-BR'));
    const units = aggregate(baseRows, 'cooperative');
    const goalTargets = [
      { label: 'Meta de Venda Nova', portfolio: 'VN' },
      { label: 'Meta de Arrecadação', portfolio: 'AR' },
    ].map(({ label, portfolio }) => {
      const results = units.filter(row => row.metric === portfolio).map(row => analyze(row, options));
      const registered = results.filter(row => row.target != null);
      return { label, value: summarize(registered).target, count: registered.length, total: results.length };
    });
    const goalMonth = defaultGoalAlertMonth(dataset);
    return {
      annual: summarize(centrals), centrals, cutoff: dates[0], latestCutoff: dates.at(-1), monthly,
      priorities, paCount: points.length, goalTargets, goals: buildPeriodGoalAlerts(dataset, { month: goalMonth }), goalMonth,
    };
  }, [dataset, central]);

  const chartMax = Math.max(1, ...monthly.flatMap(row => [row.actual ?? 0, row.target ?? 0]));
  const chartMin = Math.min(0, ...monthly.flatMap(row => [row.actual ?? 0, row.target ?? 0]));
  const chartRange = chartMax - chartMin;
  const zero = -chartMin / chartRange * 100;
  const position = cutoff
    ? cutoff === latestCutoff ? `Corte em ${dateLabel(cutoff)}` : `Cortes entre ${dateLabel(cutoff)} e ${dateLabel(latestCutoff!)}`
    : 'Sem produção registrada';
  const latestMonth = latestCutoff ? Number(latestCutoff.slice(5, 7)) - 1 : -1;
  const latest = monthly[latestMonth];

  return <div className="management-grid">
    <section className="management-card management-hero" aria-labelledby="management-result">
      <header><span className="management-icon"><Target size={21} aria-hidden="true"/></span><span>Venda nova · {dataset.year}</span></header>
      <h2 id="management-result">Resultado consolidado</h2>
      <strong className="management-value">{metric(annual.actual)}</strong>
      <p>{position}</p>
      <h3 className="management-targets-heading" id="management-targets">Metas anuais</h3>
      <dl className="management-stats management-targets" aria-labelledby="management-targets">
        {goalTargets.map(({ label, value, count, total }) => <div key={label}>
          <dt>{label}</dt><dd>{value == null ? 'Sem meta cadastrada' : money(value)}</dd>
          {count > 0 && count < total && <small>{count} de {total} unidades com meta</small>}
        </div>)}
      </dl>
      <dl className="management-stats management-vn-stats">
        <div><dt>Atingimento</dt><dd>{annual.attainment == null ? '—' : percent(annual.attainment)}</dd></div>
        <div><dt>{latest ? shortMonth(latest.label) + ' até o corte' : 'Último mês'}</dt><dd>{metric(latest?.actual ?? null)}</dd></div>
      </dl>
      <p className="management-coverage">{annual.actual != null && !annual.complete ? 'Cobertura parcial ou metas divergentes. ' : ''}A base tem granularidade mensal.</p>
    </section>

    <section className="management-card management-agenda" aria-labelledby="management-agenda">
      <header><span className="management-icon"><CalendarDays size={20} aria-hidden="true"/></span><h2 id="management-agenda">Agenda de hoje</h2></header>
      <p className="management-date">{todayLabel}</p>
      {historical || !currentYear ? <p className="management-empty">A agenda de hoje usa o cadastro do ano atual.</p>
        : !agendaState ? <p className="management-empty" role="status">Carregando compromissos…</p>
        : agendaState.error ? <p className="management-empty" role="status">A agenda está indisponível.</p>
        : !commitments.length ? <p className="management-empty">Nenhum compromisso agendado.</p>
        : <ul className="management-list">{commitments.slice(0, 3).map(({ appointment, entity, hierarchy }) => {
          const start = zonedDateTimeInput(appointment.startsAt, appointment.timezone);
          return <li key={appointment.id}><time dateTime={appointment.startsAt}>{start.startsWith(today) ? start.slice(11, 16) : 'Em curso'}</time>
            <div><strong>{appointment.title}</strong><small>{entity?.name || hierarchy}</small></div></li>;
        })}</ul>}
      <button className="management-link" type="button" onClick={onAgenda}>Abrir agenda <ArrowRight size={16} aria-hidden="true"/></button>
    </section>

    <section className="management-card management-trend" aria-labelledby="management-trend">
      <header><span className="management-icon"><ChartNoAxesCombined size={20} aria-hidden="true"/></span><h2 id="management-trend">Venda nova por mês</h2></header>
      <div className="management-chart-key"><span>Realizado</span><span>Meta</span></div>
      <div className="management-chart" style={{ '--chart-zero': `${zero}%` } as CSSProperties}>
        {monthly.map(({ label, actual, target }) => <div className="management-month" key={label}>
          <div className="management-column" aria-hidden="true" title={`${label} · Realizado ${metric(actual)} · Meta ${metric(target)}`}>
            {[actual, target].map((value, index) => value == null ? null : <i key={index} style={{
              height: `${Math.abs(value) / chartRange * 100}%`, bottom: `${zero + Math.min(0, value) / chartRange * 100}%`,
            }} className={index === 0 ? 'management-bar-actual' : 'management-bar-target'}/>)}
          </div><span aria-hidden="true">{shortMonth(label)}</span>
          <span className="sr-only">{label}, realizado {metric(actual)}, meta {metric(target)}</span>
        </div>)}
      </div>
      <details className="management-chart-data"><summary>Valores por mês</summary>
        <table><thead><tr><th scope="col">Mês</th><th scope="col">Realizado</th><th scope="col">Meta</th></tr></thead>
          <tbody>{monthly.map(row => <tr key={row.label}><th scope="row">{shortMonth(row.label)}</th><td>{metric(row.actual)}</td><td>{metric(row.target)}</td></tr>)}</tbody>
        </table>
      </details>
      <button className="management-link" type="button" onClick={onPeriods}>Analisar período <ArrowRight size={16} aria-hidden="true"/></button>
    </section>

    <section className="management-card management-priorities" aria-labelledby="management-priorities">
      <header><span className="management-icon"><Flag size={20} aria-hidden="true"/></span><h2 id="management-priorities">PAs que precisam de ação</h2></header>
      <p className="management-note">Maior déficit previsto na meta anual de venda nova.</p>
      {priorities.length ? <ol className="management-list">{priorities.slice(0, 4).map(row => <li key={row.key}>
        <button type="button" onClick={() => onPa(row)}>
          <div><strong>{row.name}</strong><small>PA {row.pa} · Coop. {row.cooperative}</small></div>
          <span>{money(row.projectionGap ?? row.gap)}</span><ArrowRight size={15} aria-hidden="true"/>
        </button></li>)}</ol> : <p className="management-empty">{paCount ? 'Nenhum déficit identificado nos PAs com dados suficientes.' : 'Importe a cadência para identificar os PAs prioritários.'}</p>}
      <button className="management-link" type="button" onClick={() => onPa()}>{central === 'all' ? 'Ver todos os PAs' : 'Ver PAs da central'} <ArrowRight size={16} aria-hidden="true"/></button>
    </section>

    <section className="management-card management-centrals" aria-labelledby="management-centrals">
      <header><span className="management-icon"><ChartNoAxesCombined size={20} aria-hidden="true"/></span><h2 id="management-centrals">Resultado por central</h2></header>
      {centrals.length ? <ul className="management-central-list">{centrals.map(row => <li key={row.key}><button type="button" onClick={() => onCentral(row.central)}>
        <span>{row.name}</span><strong>{metric(row.actual)}</strong><small>{row.attainment == null ? 'Sem atingimento comparável' : `${percent(row.attainment)} da meta`}</small>
        {row.attainment != null && <span className="management-track" aria-hidden="true"><i style={{width: barWidth(row.attainment, 1)}}/></span>}
      </button></li>)}</ul> : <p className="management-empty">Nenhuma central com venda nova cadastrada.</p>}
      <button className="management-link" type="button" onClick={() => onCentral()}>Ver análise das centrais <ArrowRight size={16} aria-hidden="true"/></button>
    </section>

    <details className="management-card management-goals" id="metas-atingidas" open={goalsOpen}
      onToggle={event => {
        setGoalsOpen(event.currentTarget.open);
        if (event.currentTarget.open) setVisitedGoals(true);
      }}>
      <summary><span className="management-icon"><Trophy size={20} aria-hidden="true"/></span><div>
        <h2>Metas atingidas</h2><p>{goals.length} {goals.length === 1 ? 'meta atingida' : 'metas atingidas'} · {shortMonth(MONTHS[goalMonth])}/{dataset.year}</p>
      </div><ArrowRight className="management-goals-arrow" size={18} aria-hidden="true"/></summary>
      {visitedGoals && <GoalAlerts dataset={dataset} userId={userId}/>}
    </details>
  </div>;
}
