import { expect, test } from '@playwright/test';

const appPath = '/vanilla-js-web-app-example/';

test.beforeEach(async ({ page }) => {
  await page.goto(appPath);
  await page.evaluate(() => localStorage.removeItem('tdd-ew-db'));
  await page.goto(appPath);
});

test('app loads and shows expected cards', async ({ page }) => {
  await expect(page).toHaveTitle(/TDD Frontend Example/i);

  const cards = page.getByRole('heading', { level: 4 });
  await expect(cards).toHaveCount(3);
  await expect(page.getByRole('heading', { level: 4, name: 'AI Alien' })).toBeVisible();
});

test('submitting the form appends a new card to the list', async ({ page }) => {
  const titleInput = page.getByRole('textbox', { name: 'Image Title' });
  const urlInput = page.getByRole('textbox', { name: 'Image URL' });
  const submitButton = page.getByRole('button', { name: 'Submit Form' });

  await titleInput.fill('New Image Title');
  await urlInput.fill('https://example.com/new-image.jpg');
  await submitButton.click();

  const cards = page.getByRole('heading', { level: 4 });
  await expect(cards).toHaveCount(4);
  await expect(page.getByRole('heading', { level: 4, name: 'New Image Title' })).toBeVisible();
});

test('form validation prevents submit and shows validation state', async ({ page }) => {
  const submitButton = page.getByRole('button', { name: 'Submit Form' });

  await submitButton.click();

  const form = page.locator('form.needs-validation');
  await expect(form).toHaveClass(/was-validated/);
  await expect(page.getByRole('textbox', { name: 'Image Title' })).toBeFocused();
  await expect(page.getByRole('heading', { level: 4 })).toHaveCount(3);
});
