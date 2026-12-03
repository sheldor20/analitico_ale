export const analysisMenu = page => page.locator('.portal-subnav');
export const analysisItem = (page, name) => analysisMenu(page).getByRole('button', { name, exact: true });
export const portalMenu = page => page.getByRole('navigation', { name: 'Navegação principal', exact: true });

export async function revealPortalMenu(page) {
  await page.locator('.portal .topbar').waitFor();
  const mobile = page.getByRole('button', { name: 'Abrir menu', exact: true });
  if (await mobile.isVisible()) await mobile.click();
}

export async function revealAnalysisMenu(page) {
  await revealPortalMenu(page);
  const disclosure = portalMenu(page).getByRole('button', { name: 'Análises', exact: true });
  if (await disclosure.getAttribute('aria-expanded') !== 'true') await disclosure.click();
}

export async function openPortalView(page, name) {
  await revealPortalMenu(page);
  await portalMenu(page).getByRole('button', { name, exact: true }).click();
}

export async function openAnalysis(page, name) {
  if (name === 'Central') {
    if (await page.getByRole('heading', { name: 'Centrais', level: 1, exact: true }).isVisible()) return;
    const breadcrumb = page.getByRole('navigation', { name: 'Trilha da análise', exact: true })
      .getByRole('button', { name: 'Centrais', exact: true });
    if (await breadcrumb.isVisible()) await breadcrumb.click();
    else {
      await openPortalView(page, 'Dashboard de gestão');
      await page.getByRole('button', { name: 'Ver análise das centrais', exact: true }).click();
    }
    return;
  }
  await revealAnalysisMenu(page);
  await analysisItem(page, name).click();
}

export async function openGoals(page) {
  await openPortalView(page, 'Dashboard de gestão');
  const goals = page.locator('#metas-atingidas');
  if (await goals.getAttribute('open') === null) await goals.locator('summary').click();
}
