import { test, expect } from '@playwright/test';

test('gera uma conquista simulada e volta ao dashboard', async ({ page }) => {
  await page.goto('/');
  const cards = page.locator('a.card');
  const initial = await cards.count();
  const button = page.getByRole('button', { name: 'Destilar Conquista' });
  await expect(button).toBeDisabled();
  await page
    .getByLabel('O que você conquistou?')
    .fill('Automatizei relatórios');
  await button.click();
  await expect(page.getByText('Destilando...')).toBeVisible();
  await expect(cards).toHaveCount(initial + 1);
  await cards.first().click();
  await expect(page).toHaveURL(/\/detail\/\d+$/);
  for (const name of ['Contexto', 'Impacto', 'Métricas', 'Tecnologias']) {
    await expect(page.getByRole('heading', { name })).toBeVisible();
  }
  await page.getByText('Voltar ao Dashboard').click();
  await expect(cards).toHaveCount(initial + 1);
});
