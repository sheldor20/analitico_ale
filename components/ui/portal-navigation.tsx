'use client';
import { useId, useState } from 'react';
import { Building2, CalendarDays, ChartNoAxesCombined, ChevronDown, ClipboardList, History, LayoutDashboard, ListChecks, Megaphone, ShieldCheck } from 'lucide-react';
import { ANALYSIS_TABS, type AnalysisTab } from '../analysis-workspace';
export type PortalView = 'dashboard' | 'overview' | 'cadence' | 'actions' | 'audit' | 'imports' | 'registry' | 'alerts' | 'agenda' | 'cnv' | 'proposals';
export const VIEW_TITLES: Record<PortalView, string> = {
  dashboard: 'Dashboard de gestão', overview: 'Análises', cadence: 'Cadência dos PAs', actions: 'Plano de ação',
  audit: 'Conferência da base', imports: 'Importações', registry: 'Cadastro e metas', alerts: 'Metas atingidas', agenda: 'Agenda', cnv: 'Ações CNV', proposals: 'Projeções de proposta',
};
const mainItems = [
  { id: 'actions', icon: ClipboardList }, { id: 'cnv', icon: Megaphone },
  { id: 'proposals', icon: ListChecks }, { id: 'agenda', icon: CalendarDays },
] as const;
const adminItems = [
  { id: 'audit', icon: ShieldCheck }, { id: 'imports', icon: History },
  { id: 'registry', icon: Building2 },
] as const;
const analysisItems = ANALYSIS_TABS.filter(tab => tab.id !== 'overview');

export default function PortalNavigation({ view, analysisTab, disabled, issueCount, onNavigate, onAnalysis, collapsed, onExpand }: {
  view: PortalView;
  analysisTab: AnalysisTab;
  disabled: boolean;
  issueCount: number;
  onNavigate: (view: PortalView) => boolean;
  onAnalysis: (tab: AnalysisTab) => void;
  collapsed: boolean;
  onExpand: () => void;
}) {
  const [showAnalysis, setShowAnalysis] = useState<boolean | null>(null);
  const analysisId = useId();
  const onManagement = view === 'dashboard' || view === 'alerts';
  const onAnalysisPage = view === 'overview' || view === 'cadence';
  const expanded = !collapsed && (showAnalysis ?? onAnalysisPage);
  return <nav aria-label="Navegação principal">
    <div className="nav-group">
      <button type="button" className={`nav-item ${onManagement ? 'active' : ''}`} aria-current={onManagement ? 'page' : undefined}
        title={VIEW_TITLES.dashboard} aria-label={VIEW_TITLES.dashboard} disabled={disabled} onClick={() => onNavigate('dashboard')}>
        <LayoutDashboard size={19} aria-hidden="true"/><span>{VIEW_TITLES.dashboard}</span>
      </button>
      <button type="button" className={`nav-item ${onAnalysisPage ? 'section-active' : ''}`} aria-expanded={expanded} aria-controls={analysisId}
        title="Análises" aria-label="Análises" disabled={disabled} onClick={() => {
          if (collapsed) onExpand();
          setShowAnalysis(!expanded);
        }}>
        <ChartNoAxesCombined size={19} aria-hidden="true"/><span>Análises</span><ChevronDown className="nav-chevron" size={15} aria-hidden="true"/>
      </button>
      <div id={analysisId} className="portal-subnav" hidden={!expanded}>
        {analysisItems.map(tab => <button key={tab.id} id={`analysis-tab-${tab.id}`} type="button"
          aria-current={onAnalysisPage && analysisTab === tab.id ? 'page' : undefined} disabled={disabled}
          onClick={() => onAnalysis(tab.id)}><tab.icon size={15} aria-hidden="true"/>{tab.label}</button>)}
      </div>
      {mainItems.map(({id, icon: Icon}) => <button type="button" key={id} className={`nav-item ${view === id ? 'active' : ''}`}
        title={VIEW_TITLES[id]} aria-label={VIEW_TITLES[id]} aria-current={view === id ? 'page' : undefined} disabled={disabled} onClick={() => onNavigate(id)}>
        <Icon size={19} aria-hidden="true"/><span>{VIEW_TITLES[id]}</span>
      </button>)}
    </div>
    <div className="nav-group portal-admin">
      <p className="nav-label">Administração</p>
      {adminItems.map(({id, icon: Icon}) => <button type="button" key={id} className={`nav-item ${view === id ? 'active' : ''}`}
        title={VIEW_TITLES[id]} aria-label={VIEW_TITLES[id]} aria-current={view === id ? 'page' : undefined} disabled={disabled} onClick={() => onNavigate(id)}>
        <Icon size={19} aria-hidden="true"/><span>{VIEW_TITLES[id]}</span>
        {id === 'audit' && issueCount > 0 && <span className="nav-count">{issueCount}</span>}
      </button>)}
    </div>
  </nav>;
}
