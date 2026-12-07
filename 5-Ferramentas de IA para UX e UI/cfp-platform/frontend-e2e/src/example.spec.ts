import { test, expect } from '@playwright/test';

test('opens the CFP form with submission disabled', async ({ page }) => {
  await page.goto('/');

  await expect(page.getByRole('heading', { name: 'Envie uma proposta de palestra' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Enviar proposta' })).toBeDisabled();
});
