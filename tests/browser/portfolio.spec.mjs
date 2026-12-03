import { openPortalView, openAnalysis, openGoals } from './portal-navigation.mjs';
import { operationalFixture } from './operational-fixture.mjs';
import { registerCnvTests } from './cnv-cases.mjs';
import { registerAnalysisJourneyTests } from './analysis-journey-cases.mjs';
import { registerAnalysisPeriodTests } from './analysis-period-cases.mjs';
import { registerAnalysisDesignTests } from './analysis-design-cases.mjs';
import { step, disclosure, customize, emailDelivery, whatsappDelivery, openIndividualCommunication } from './composer-navigation.mjs';
import { registerFollowupTests } from './followup-cases.mjs';
import { registerPortalV2Tests } from './portal-v2-cases.mjs';
import { registerPeriodTests } from './period-cases.mjs';
import { registerUxTests } from './ux-cases.mjs';
import { registerScenarioTests } from "./scenario-cases.mjs";
import { registerDashboardTests } from "./dashboard-cases.mjs";
import { registerRelationshipTests } from './relationship-cases.mjs';
import { registerGoalExportTests } from './goal-export-cases.mjs';
import { registerConsolidatedAgendaTests } from './consolidated-agenda-cases.mjs';
import { registerPaScenarioTests } from './pa-scenario-cases.mjs';
import { registerCooperativeScenarioTests } from './cooperative-scenario-cases.mjs';
import { registerWorkflowTests } from './workflow-cases.mjs';
import { registerPriorityTests } from './priority-cases.mjs';
import { registerManagementPeriodTests } from './management-period-cases.mjs';
import { registerContactImportTests } from './contact-import-cases.mjs';
import { registerPeriodShareTests } from './period-share-cases.mjs';
import { registerFilteredSharingTests } from './filtered-sharing-cases.mjs';
import { registerRegistryOnboardingTests } from './registry-onboarding-cases.mjs';
import { registerUploadLimitTests } from './upload-limit-cases.mjs';
import { test, expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { portfolioFixture } from '../portfolio-fixture.mjs';
const owner = '00000000-0000-0000-0000-000000000001';
const created = '2026-09-10T12:00:00Z';
const user = { id: owner, aud: 'authenticated', role: 'authenticated', email: 'browser-test@example.com', app_metadata: { provider: 'email' }, user_metadata: {}, created_at: created };
function contact(entity, name, email, index) { return { id: `00000000-0000-0000-0000-${String(100 + index).padStart(12,'0')}`, owner_id: owner, workspace_year: 2026, entity_id: entity.id, entity_kind: entity.kind, central: entity.central, cooperative: entity.cooperative ?? null, pa: entity.pa ?? null, name, job_title: 'Gerente', teams: '', whatsapp: '(71) 99999-9999', emails: [email], created_at: created, updated_at: created }; }
async function setup(page, transform = value => value, relationshipSeed = {}) {
  await page.clock.setFixedTime(new Date("2026-09-10T15:00:00Z"));
  const dataset = transform(portfolioFixture());
  const errors = [];
  const writes = [];
  const drafts = [];
  const templates = new Map();
  const relationshipWrites = [];
  const relationshipReads = [];
  const contactReads = [];
  const contactImports = [];
  const workspaceWrites = [];
  const workspaceRows = relationshipSeed.workspaceMissing ? [] : [{ id: '00000000-0000-0000-0000-000000000010', owner_id: owner, year: 2026, revision: 1, updated_at: created, dataset }];
  const operational=operationalFixture(owner);
  const profileRows = structuredClone(relationshipSeed.profiles || []);
  const appointmentRows = structuredClone(relationshipSeed.appointments || []);
  const goalStateRows = structuredClone(relationshipSeed.goalStates || []);
  const relationshipTables = {
    commercial_entity_profiles: profileRows,
    commercial_entity_appointments: appointmentRows,
    commercial_goal_alert_states: goalStateRows,
  };
  let nextRelationshipId = 300;
  page.on('pageerror', (error) => errors.push(error.message));
  const names = { 'cooperative:1002:3017': ['Ana Teste', 'ana@example.com'], 'cooperative:1002:3025': ['Bruno Teste','bruno@example.com'], 'central:1002': ['Celia Teste','celia@example.com'], 'pa:1002:3017:0': ['Paula Teste','paula@example.com'] };
  const contacts = structuredClone(relationshipSeed.contacts ?? dataset.registry.entities.flatMap((entity, index) => names[entity.id] ? [contact(entity, ...names[entity.id], index)] : []));
  await page.route('http://127.0.0.1:4600/**', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if(await operational.handle(route))return;
    if (url.pathname.startsWith('/auth/') || url.pathname === '/rest/v1/rpc/commercial_session_allowed') return route.continue();
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const answer = (body) => route.fulfill({ status: 200, headers, contentType: 'application/json', body: JSON.stringify(body) });
    if (url.pathname === '/auth/v1/token') {
      const encode = (value) => Buffer.from(JSON.stringify(value)).toString('base64url');
      const token = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub: owner, aud: 'authenticated', role: 'authenticated', exp: Math.floor(Date.now()/1000)+3600, iat: Math.floor(Date.now()/1000) })}.synthetic-test-signature`;
      return answer({ access_token: token, token_type: 'bearer', refresh_token: 'synthetic-refresh', expires_in: 3600, expires_at: Math.floor(Date.now()/1000)+3600, user });
    }
    if (url.pathname === '/auth/v1/user') return answer(user);
    if (url.pathname === '/auth/v1/logout') return answer({});
    if (url.pathname === '/rest/v1/commercial_workspaces') {
      if (relationshipSeed.workspaceMissing && request.method() === 'GET' && url.searchParams.get('owner_id') !== `eq.${owner}`) errors.push('Workspace: incorrect read owner');
      if (relationshipSeed.workspaceMissing && ['POST', 'PATCH'].includes(request.method())) {
        const payload = request.postDataJSON();workspaceWrites.push({method:request.method(),payload,filters:Object.fromEntries(url.searchParams)});
        if (request.method() === 'POST') {
          if (payload.owner_id !== owner || payload.revision !== 1) errors.push('Workspace: incorrect initial owner or revision');
          workspaceRows.push({id:'00000000-0000-0000-0000-000000000010',updated_at:created,...payload});
        } else {
          if (url.searchParams.get('owner_id') !== `eq.${owner}`) errors.push('Workspace: incorrect update owner');
          const row=workspaceRows.find(item=>`eq.${item.year}`===url.searchParams.get('year')&&`eq.${item.revision}`===url.searchParams.get('revision'));
          if (!row) return answer(null);
          operational.archive(row,payload.change_reason);Object.assign(row,payload,{updated_at:created});
        }
      }
      const selected=relationshipSeed.workspaceMissing ? workspaceRows.filter(row=>!url.searchParams.has('year')||`eq.${row.year}`===url.searchParams.get('year')) : workspaceRows;
      return answer((request.headers().accept || '').includes('vnd.pgrst.object') ? selected[0] || null : selected);
    }
    if (url.pathname === '/rest/v1/commercial_message_templates') {
      const key = `${url.searchParams.get('entity_kind')}:${url.searchParams.get('metric')}`;
      if (['POST','PATCH'].includes(request.method())) {
        const row = request.postDataJSON(); templates.set(`eq.${row.entity_kind}:eq.${row.metric}`, row); return answer(row);
      }
      return answer(templates.get(key) || null);
    }
    const relationshipTable = url.pathname.slice('/rest/v1/'.length);
    const relationshipRows = relationshipTables[relationshipTable];
    if (relationshipRows) {
      const method = request.method();
      const isState = relationshipTable === 'commercial_goal_alert_states';
      const isWorkspaceAgenda = relationshipTable === 'commercial_entity_appointments' && method === 'GET' && !url.searchParams.has('entity_id');
      const identityColumns = ['owner_id', 'workspace_year', 'entity_id'];
      const matches = (entry) => [...url.searchParams].every(([column, filter]) => filter.startsWith('eq.') ? String(entry[column]) === filter.slice(3) : filter.startsWith('gt.') ? String(entry[column]) > filter.slice(3) : true);
      const response = (rows) => answer((request.headers().accept || '').includes('vnd.pgrst.object') ? rows[0] || null : rows);
      if (method !== 'POST') {
        const required = method === 'HEAD' ? ['owner_id', 'workspace_year', 'central'] : isWorkspaceAgenda ? ['owner_id', 'workspace_year'] : isState ? (method === 'GET' ? ['owner_id', 'workspace_year', 'month'] : [...identityColumns, 'month', 'metric']) : identityColumns;
        for (const column of required) if (!url.searchParams.get(column)?.startsWith('eq.')) errors.push(`${relationshipTable}: missing ${column} scope`);
        if (url.searchParams.get('owner_id') !== `eq.${owner}`) errors.push(`${relationshipTable}: incorrect owner scope`);
      }
      if (method === 'HEAD') {
        const count = relationshipRows.filter(matches).length;
        return route.fulfill({ status: 200, headers: { ...headers, 'content-range': `0-${Math.max(0, count - 1)}/${count}`, 'access-control-expose-headers': 'content-range' }, body: '' });
      }
      if (method === 'GET') {
        relationshipReads.push({ table: relationshipTable, filters: Object.fromEntries(url.searchParams) });
        const selected = relationshipRows.filter(matches);
        if (url.searchParams.get('order') === 'id.asc') selected.sort((a, b) => a.id.localeCompare(b.id));
        const limit = Number(url.searchParams.get('limit')) || selected.length;
        return response(selected.slice(0, limit));
      }
      const payload = request.postDataJSON();
      relationshipWrites.push({ table: relationshipTable, method, payload });
      if (method === 'POST') {
        if (payload.owner_id !== owner) errors.push(`${relationshipTable}: incorrect write owner`);
        const unique = isState ? [...identityColumns, 'month', 'metric'] : identityColumns;
        const previous = relationshipTable === 'commercial_entity_appointments' ? undefined : relationshipRows.find(entry => unique.every(column => entry[column] === payload[column]));
        const saved = { id: `00000000-0000-0000-0000-${String(nextRelationshipId++).padStart(12, '0')}`, created_at: created, updated_at: created, ...(isState ? { read_at: null, notified_at: null } : {}), ...previous, ...payload };
        if (previous) relationshipRows.splice(relationshipRows.indexOf(previous), 1, saved); else relationshipRows.push(saved);
        return response([saved]);
      }
      const selected = relationshipRows.filter(matches);
      if (method === 'PATCH') {
        selected.forEach(entry => Object.assign(entry, payload, { updated_at: created }));
        return response(selected);
      }
      if (method === 'DELETE') {
        selected.forEach(entry => relationshipRows.splice(relationshipRows.indexOf(entry), 1));
        return answer([]);
      }
    }
    if (url.pathname === '/rest/v1/commercial_entity_contacts') {
      contactReads.push(Object.fromEntries(url.searchParams));
      if (request.method() !== 'GET') errors.push(`Unexpected contact request: ${request.method()}`);
      if (url.searchParams.get('owner_id') !== `eq.${owner}`) errors.push('Contacts: incorrect owner scope');
      if (!url.searchParams.get('workspace_year')?.startsWith('eq.')) errors.push('Contacts: missing year scope');
      if (!url.searchParams.has('entity_id') && url.searchParams.get('entity_kind') !== 'eq.cooperative') errors.push('Contacts: annual import list must be limited to cooperatives');
      const rows = contacts.filter(entry => [...url.searchParams].every(([column, filter]) => filter.startsWith('eq.') ? String(entry[column]) === filter.slice(3) : true));
      if (url.searchParams.get('order') === 'id.asc') rows.sort((a, b) => a.id.localeCompare(b.id));
      const offset = Number(url.searchParams.get('offset')) || 0;
      const limit = Math.min(Number(url.searchParams.get('limit')) || rows.length, relationshipSeed.contactPageSize || Number.POSITIVE_INFINITY);
      return answer(rows.slice(offset, offset + limit));
    }
    if (url.pathname === '/rest/v1/rpc/import_commercial_contacts') {
      const payload = request.postDataJSON(); contactImports.push(payload);
      if (payload.p_expected_owner !== owner || payload.p_year !== dataset.year || payload.p_expected_revision !== 1) errors.push('Contact import: incorrect owner, year or saved revision');
      if (typeof relationshipSeed.importContacts !== 'function') {
        errors.push('Unexpected contact import');
        return route.fulfill({ status: 400, headers, contentType: 'application/json', body: JSON.stringify({ message: 'No synthetic import handler configured.' }) });
      }
      const result = await relationshipSeed.importContacts(payload, contacts);
      return route.fulfill({ status: result.status ?? 200, headers, contentType: 'application/json', body: JSON.stringify(result.body) });
    }
    if (url.pathname === '/rest/v1/commercial_communication_drafts') {
      if (request.method() === 'POST') {
        const payload = request.postDataJSON(); writes.push(payload);
        const saved = { ...payload, id: '00000000-0000-0000-0000-000000000099', created_at: created }; drafts.push(saved); return answer(saved);
      }
      if (request.method() === 'DELETE') return answer([]);
      return answer(drafts.filter((entry) => `eq.${entry.entity_id}` === url.searchParams.get('entity_id')));
    }
    if (request.method() === 'GET' && ['/rest/v1/commercial_cnv_actions', '/rest/v1/commercial_proposal_positions'].includes(url.pathname)) {
      if (url.searchParams.get('owner_id') !== `eq.${owner}`) errors.push('Unexpected owner scope');
      if (url.pathname.endsWith('commercial_proposal_positions') && url.searchParams.get('year') !== `eq.${dataset.year}`)
        errors.push('Unexpected proposal year');
      return answer([]);
    }
    if (['/rest/v1/commercial_imports', '/rest/v1/commercial_actions'].includes(url.pathname)) return answer([]);
    errors.push(`Unexpected test request: ${request.method()} ${url.pathname}`); return answer([]);
  });
  await page.goto('/');
  const login = page.getByRole('form', { name: 'Entrar na conta' });
  await login.getByLabel('E-mail', { exact: true }).fill(user.email);
  await login.getByLabel('Senha', { exact: true }).fill('Synthetic-only-password-123!');
  await login.getByRole('button', { name: 'Entrar', exact: true }).click();
  await expect(login).toBeHidden();
  await expect(page.getByRole('heading', { name: 'Dashboard de gestão', level: 1, exact: true })).toBeVisible();
  if (relationshipSeed.workspaceMissing) await expect(page.getByRole('button', { name: 'Começar pelo cadastro manual', exact: true })).toBeVisible();
  else {
    await expect(page.getByRole('region', { name: 'Resultado consolidado', exact: true })).toBeVisible();
    if (!relationshipSeed.managementHome) {
      await page.goto('/?area=overview&tab=overview');
      await expect(page.getByRole('region', { name: 'Resultado do período', exact: true })).toBeVisible();
    }
  }
  // Existing scenario tests start with controls exposed; dedicated UX tests
  // exercise the compact initial state before making this explicit choice.
  if (!relationshipSeed.workspaceMissing && !relationshipSeed.compactPortal && !relationshipSeed.managementHome) {
    await openAnalysis(page, 'Cooperativas');
    const toggle=page.locator('.filter-toggle[aria-expanded="false"]');if(await toggle.count())await toggle.click();
  }

  return { operational, errors, writes, workspaceWrites, workspaceRows, relationshipWrites, relationshipReads, profileRows, appointmentRows, goalStateRows, contactRows: contacts, contactReads, contactImports };
}
const composer = (page) => page.getByRole('dialog', { name: 'Comunicar resultado' });
async function selectAugust(dialog) { await dialog.getByLabel('Período da mensagem').selectOption('month'); await dialog.getByLabel('Mês de referência').selectOption('7'); }

test('management home consolidates the monthly base and opens the mobile analysis menu', async ({ page }) => {
  const { errors } = await setup(page, value => value, { managementHome: true });
  const result = page.getByRole('region', { name: 'Resultado consolidado', exact: true });
  await expect(result).toContainText(/R\$\s*81\.592,00/);
  await expect(result).toContainText('31/08/2026');
  await expect(page.getByRole('region', { name: 'Agenda de hoje', exact: true })).toBeVisible();
  await expect(page.getByRole('region', { name: 'PAs que precisam de ação', exact: true })).toContainText('PA Beta zero');
  await openGoals(page);
  await expect(page.getByRole('region', { name: 'Metas atingidas por período', exact: true })).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  await openAnalysis(page, 'PAs');
  await expect(page.getByRole('heading', { name: 'PAs', level: 1, exact: true })).toBeFocused();
  await expect(page.getByRole('button', { name: 'Abrir menu', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('management goals follow the selected central and restore it from the URL', async ({ page }) => {
  const { errors } = await setup(page, value => value, { managementHome: true });
  const central = page.getByRole('combobox', { name: 'Central dos resultados', exact: true });
  const result = page.getByRole('region', { name: 'Resultado consolidado', exact: true });
  const target = label => result.locator('dl > div').filter({ has: page.getByText(label, { exact: true }) });

  await expect(central).toHaveValue('all');
  await expect(target('Meta de Venda Nova')).toContainText(/R\$\s*122\.388,00/);
  await expect(target('Meta de Arrecadação')).toContainText(/R\$\s*12\.000,00/);
  await expect(target('Meta de Arrecadação')).toContainText('1 de 3 unidades com meta');

  await central.selectOption('1002');
  await expect(target('Meta de Venda Nova')).toContainText(/R\$\s*2\.400,00/);
  await expect(target('Meta de Arrecadação')).toContainText(/R\$\s*12\.000,00/);
  await expect(page).toHaveURL(/[?&]central=1002(?:&|$)/);
  await page.reload();
  await expect(central).toHaveValue('1002');

  await page.setViewportSize({ width: 320, height: 844 });
  await central.selectOption('2007');
  await expect(target('Meta de Venda Nova')).toContainText(/R\$\s*119\.988,00/);
  await expect(target('Meta de Arrecadação')).toContainText('Sem meta cadastrada');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
  expect(errors).toEqual([]);
});

test('proposal dashboard filters cooperative balances and saves a cutoff before annual forecasting', async ({ page }) => {
  const { errors } = await setup(page);
  let position = { year: 2026, position_date: null, accumulated_since_january: false, revision: 1, amounts: {
    3017: { accepted: 0, cancelled: 10000, inReview: 5000, pending: 2500, rejected: 7500 },
    3025: { accepted: 100, cancelled: 20000, inReview: 10000, pending: 1500, rejected: 1000 },
  } };
  await page.route('**/rest/v1/commercial_proposal_positions?*', async route => {
    const request = route.request();
    const headers = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET, PATCH, OPTIONS' };
    if (request.method() === 'OPTIONS') return route.fulfill({ status: 204, headers });
    const scope = new URL(request.url()).searchParams;
    expect(scope.get('owner_id')).toBe(`eq.${owner}`);
    expect(scope.get('year')).toBe('eq.2026');
    if (request.method() === 'PATCH') {
      expect(scope.get('revision')).toBe(`eq.${position.revision}`);
      position = { ...position, ...request.postDataJSON(), revision: position.revision + 1 };
    }
    return route.fulfill({ status: 200, headers, json: (request.headers().accept || '').includes('vnd.pgrst.object') ? position : [position] });
  });

  await openPortalView(page, 'Projeções de proposta');
  const cards = page.getByRole('region', { name: 'Posição informada' });
  const cancelled = cards.getByRole('article', { name: 'Canceladas' });
  await expect(cancelled).toContainText(/R\$\s*300,00/);
  await expect(cancelled).toContainText('Sem projeção');
  await page.getByRole('region', { name: 'Filtros de propostas' }).getByLabel('Cooperativa').selectOption('3017');
  await expect(cancelled).toContainText(/R\$\s*100,00/);
  const table = page.getByRole('table');
  await expect(table.getByRole('rowheader', { name: /3025/ })).toHaveCount(0);
  await page.getByLabel('Resolução em análise (%)').fill('50');
  await expect(cards.getByRole('article', { name: 'Em análise' })).toContainText(/Projeção 31\/12.*25,00/);

  await page.getByRole('button', { name: 'Atualizar base', exact: true }).click();
  await page.getByLabel('Data-base', { exact: true }).fill('2026-06-30');
  await page.getByLabel('Canceladas e recusadas acumuladas desde 1º de janeiro').check();
  await page.getByRole('button', { name: 'Salvar base', exact: true }).click();
  await expect(page.getByText('Base de propostas salva.')).toBeVisible();
  await expect(cancelled).toContainText(/Projeção 31\/12.*201,66/);

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Projeções de proposta', level: 1 })).toBeVisible();
  await expect(cards.getByText('Data-base 30/06/2026')).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(cancelled).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
  expect(errors).toEqual([]);
});

test('desktop: contact isolation, dashboard, Outlook, WhatsApp, file and saved draft', async ({ page }, testInfo) => {
  const { errors, writes } = await setup(page);
  await openIndividualCommunication(page);
  const dialog = composer(page);
  await dialog.getByLabel('Unidade selecionada').selectOption('cooperative:1002:3017');
  await selectAugust(dialog);
  await expect(dialog.getByText('Ana Teste', { exact: true })).toBeVisible();
  await dialog.getByLabel('E-mails adicionais').fill('ANA@example.com; extra@example.com');
  await disclosure(dialog, 'Personalizar abertura e assinatura');
  await dialog.getByLabel('Abertura personalizada').fill('Vamos priorizar as oportunidades desta carteira.');
  await dialog.getByLabel('Assinatura / orientação final').fill('Equipe Comercial teste');
  await dialog.getByLabel('Incluir Venda Nova e Arrecadação, separadamente').check();
  await step(dialog, 2);
  const frame = page.frameLocator('iframe[title="Painel do e-mail da carteira"]');
  await expect(frame.getByRole('heading', { level: 1 })).toHaveText('Central Bahia teste');
  await expect(frame.locator('[data-communication-context]')).toContainText('Cooperativa Alfa');
  await expect(frame.getByRole('heading', { name: 'Arrecadação', exact: true })).toBeVisible();
  await emailDelivery(dialog);
  const outlook = new URL(await dialog.getByRole('link', { name: 'Abrir Outlook somente texto', exact: true }).getAttribute('href'));
  expect(outlook.hostname).toBe('outlook.office.com');
  expect(outlook.searchParams.get('to').split(';').sort()).toEqual(['ana@example.com', 'extra@example.com']);
  expect(outlook.searchParams.get('body')).toContain('Vamos priorizar');
  const emailBody = outlook.searchParams.get('body').replace(/\s+/g, ' ');
  expect(emailBody).toContain('Meta: R$ 100,00 · Realizado: R$ 50,00');
  expect(emailBody).toContain('Meta: R$ 1.000,00 · Realizado: R$ 700,00');
  expect(emailBody).not.toContain('Cenário anual');
  await whatsappDelivery(dialog);
  const wa = new URL(await dialog.getByRole('link', { name: 'Abrir WhatsApp', exact: true }).getAttribute('href'));
  expect(wa.pathname).toBe('/5571999999999');
  expect(wa.searchParams.get('text')).toContain('Olá, Ana Teste!');
  const whatsappBody = wa.searchParams.get('text').replace(/\s+/g, ' ');
  expect(whatsappBody).toContain('Meta: R$ 100,00 · Realizado: R$ 50,00');
  expect(whatsappBody).toContain('Meta: R$ 1.000,00 · Realizado: R$ 700,00');
  expect(whatsappBody).not.toContain('Cenário anual');
  await dialog.evaluate((node) => { node.scrollTop = 0; });
  await page.screenshot({ path: testInfo.outputPath('desktop-portfolio.png'), fullPage: true });
  await emailDelivery(dialog);
  const fileEvent = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Baixar e-mail (.eml)', exact: true }).click();
  const file = await fileEvent;
  const eml = await readFile(await file.path(), 'utf8');
  expect(eml).toContain('X-Unsent: 1'); expect(eml).toContain('multipart/alternative');
  await dialog.getByRole('button', { name: 'Salvar rascunho', exact: true }).click();
  await expect(dialog.getByRole('status')).toContainText('Rascunho salvo');
  expect(writes).toHaveLength(1); expect(writes[0].entity_id).toBe('cooperative:1002:3017');
  expect(writes[0].recipients.sort()).toEqual(['ana@example.com','extra@example.com']);
  await dialog.getByLabel('Unidade selecionada').selectOption('cooperative:1002:3025');
  await expect(dialog.getByText('Bruno Teste', { exact: true })).toBeVisible();
  await expect(dialog.getByLabel('E-mails adicionais')).toHaveValue('');
  await emailDelivery(dialog);
  const next = new URL(await dialog.getByRole('link', { name: 'Abrir Outlook somente texto', exact: true }).getAttribute('href'));
  expect(next.searchParams.get('to')).toBe('bruno@example.com');
  expect(errors).toEqual([]);
});

test('central and PA use their own responsible contacts and original level', async ({ page }, testInfo) => {
  const { errors } = await setup(page);
  await openAnalysis(page, 'Central');
  await page.getByRole('button', { name: 'Compartilhar cenário de Central Bahia teste', exact: true }).click();
  const dialog = composer(page);
  await selectAugust(dialog);
  await expect(dialog.getByText('Celia Teste', { exact: true })).toBeVisible();
  await expect(dialog.getByLabel('Unidade selecionada')).toHaveValue('central:1002');
  await step(dialog, 2);
  await dialog.getByRole('button', { name: 'Texto do e-mail', exact: true }).click();
  const centralText = (await dialog.getByLabel('E-mail gerado').inputValue()).replace(/\s+/g, ' ');
  expect(centralText).toContain('Gestão comercial · Venda nova Central Bahia teste Mensal · AGO/2026');
  // Both cooperative results contribute to the central; PA production is a separate source.
  expect(centralText).toContain('Meta: R$ 200,00 · Realizado: R$ 200,00');
  expect(centralText).toContain('GAP das cooperativas: R$ 50,00');
  expect(centralText).toContain('Cooperativa Alfa: R$ 50,00');
  expect(centralText).not.toContain('PA Alfa zero');
  await dialog.getByRole('button', { name: 'Fechar comunicação', exact: true }).click();
  await openAnalysis(page, 'PAs');
  await page.getByRole('button', { name: 'Compartilhar cenário de PA Alfa zero', exact: true }).click();
  await selectAugust(composer(page));
  await expect(composer(page).getByText('Paula Teste', { exact: true })).toBeVisible();
  await expect(composer(page).getByLabel('Unidade selecionada')).toHaveValue('pa:1002:3017:0');
  await step(composer(page), 2);
  await composer(page).getByRole('button', { name: 'Texto do e-mail', exact: true }).click();
  const paText = (await composer(page).getByLabel('E-mail gerado').inputValue()).replace(/\s+/g, ' ');
  expect(paText).toContain('PA 0 · PA Alfa zero');
  expect(paText).toContain('Gestão comercial · Venda nova Central Bahia teste Mensal · AGO/2026');
  expect(paText).toContain('Cooperativa 3017');
  expect(paText).toContain('Meta: R$ 450,00 · Realizado: R$ 225,00');
  await emailDelivery(composer(page));
  expect(new URL(await composer(page).getByRole('link', { name: 'Abrir Outlook somente texto', exact: true }).getAttribute('href')).searchParams.get('to')).toBe('paula@example.com');
  await page.screenshot({ path: testInfo.outputPath('pa-portfolio.png'), fullPage: true });
  expect(errors).toEqual([]);
});

test('mobile: fixed registry entry exposes usable communication without horizontal overflow', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 390, height: 844 });
  const { errors } = await setup(page);
  await openPortalView(page, 'Cadastro e metas');
  await page.getByRole('button', { name: /PA Alfa zero/ }).click();
  await page.getByRole('button', { name: 'Gerar e-mail / WhatsApp', exact: true }).click();
  const dialog = composer(page);
  await expect(dialog.getByLabel('Unidade selecionada')).toHaveValue('pa:1002:3017:0');
  await expect(dialog.getByText('Paula Teste', { exact: true })).toBeVisible();
  expect(await dialog.evaluate((node) => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
  await dialog.evaluate((node) => { node.scrollTop = 0; });
  await page.screenshot({ path: testInfo.outputPath('mobile-portfolio.png'), fullPage: true });
  await step(dialog, 2);
  await dialog.getByRole('button', { name: 'Painel do WhatsApp', exact: true }).click();
  await disclosure(dialog, 'Ver texto do WhatsApp');
  await expect(dialog.getByLabel('WhatsApp gerado')).toHaveValue(/Paula Teste/);
  await page.screenshot({ path: testInfo.outputPath('mobile-whatsapp.png'), fullPage: true });
  expect(errors).toEqual([]);
});

test('long valid recipient list keeps complete EML export and draft while Outlook link is unavailable', async ({ page }) => {
  const { errors, writes } = await setup(page);
  await openIndividualCommunication(page);
  const dialog = composer(page);
  await dialog.getByLabel('Unidade selecionada').selectOption('cooperative:1002:3017');
  await expect(dialog.getByText('Ana Teste', { exact: true })).toBeVisible();
  const addresses = Array.from({ length: 35 }, (_, i) => `${'a'.repeat(60)}${i}@${'b'.repeat(60)}.${'c'.repeat(60)}.${'d'.repeat(60)}.com`);
  await dialog.getByLabel('E-mails adicionais').fill(addresses.join(';'));
  await emailDelivery(dialog);
  await expect(dialog.getByText('Muitos destinatários para um link. Reduza a seleção ou baixe o arquivo de e-mail.', { exact: true })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Abrir Outlook somente texto', exact: true })).toBeDisabled();
  await expect(dialog.getByRole('button', { name: 'Baixar e-mail (.eml)', exact: true })).toBeEnabled();
  const download = page.waitForEvent('download');
  await dialog.getByRole('button', { name: 'Baixar e-mail (.eml)', exact: true }).click();
  const file = await download;
  const eml = await readFile(await file.path(), 'utf8');
  for (const address of addresses) expect(eml).toContain(address);
  await dialog.getByRole('button', { name: 'Salvar rascunho', exact: true }).click();
  await expect(dialog.getByRole('status')).toContainText('Rascunho salvo');
  expect(writes).toHaveLength(1); expect(writes[0].recipients).toHaveLength(36);
  expect(errors).toEqual([]);
});

registerDashboardTests({ setup, composer, selectAugust });

registerScenarioTests({ test, expect, setup, composer, owner, created });

registerUxTests({test,expect,setup,owner,created});

registerPeriodTests({ test, expect, setup, composer });

registerPortalV2Tests({ test, expect, setup });

registerFollowupTests({test,expect,setup,composer,selectAugust});

registerRelationshipTests({ test, expect, setup, owner, created });

registerGoalExportTests({ test, expect, setup, owner, created });

registerConsolidatedAgendaTests({ test, expect, setup, owner, created });

registerPaScenarioTests({ test, expect, setup });

registerCooperativeScenarioTests({ test, expect, setup });

registerWorkflowTests({ test, expect, setup });

registerPriorityTests({ test, expect, setup });

registerManagementPeriodTests({ test, expect, setup });

registerContactImportTests({ test, expect, setup, owner, created });

registerPeriodShareTests({ test, expect, setup });

registerFilteredSharingTests({ test, expect, setup });

registerRegistryOnboardingTests({ test, expect, setup, owner });

registerUploadLimitTests({ test, expect, setup, owner });

registerAnalysisJourneyTests({test,expect,setup});
registerAnalysisPeriodTests({test,expect,setup,owner,created});
registerAnalysisDesignTests({test,expect,setup});

registerCnvTests({test,expect,setup,owner,created});
