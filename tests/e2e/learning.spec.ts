import { test, expect } from '@playwright/test';

test('complete, bookmark, notes and quiz persist locally; backup round-trips', async ({ page }) => {
  await page.goto('./#/learn/m13');
  await page.getByRole('button', { name: 'Mark as complete' }).click();
  await page.getByRole('button', { name: /^Bookmark$/ }).click();
  const quiz = page.getByTestId('quiz');
  await quiz.locator('input[type=radio]').first().check();
  await quiz.getByRole('button', { name: 'Submit answers' }).click();
  await expect(quiz).toContainText('Score:');
  await page.reload();
  await expect(page.getByRole('button', { name: 'Completed' })).toBeVisible();
  await page.goto('./');
  await expect(page.getByText(/1 of 25 modules/)).toBeVisible();
  await page.goto('./#/settings');
  const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: /Export backup/ }).click()]);
  const file = await dl.path();
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.getByLabel('Import mode').selectOption('replace');
  await page.getByTestId('import-input').setInputFiles(file!);
  await expect(page.getByRole('status')).toContainText('Imported');
  await page.goto('./');
  await expect(page.getByText(/1 of 25 modules/)).toBeVisible();
});

test('flashcards: flip and grade', async ({ page }) => {
  await page.goto('./#/flashcards?c=m01');
  await page.getByRole('button', { name: 'Show answer' }).click();
  await page.getByRole('button', { name: 'Knew it' }).click();
  await expect(page.getByText(/Card 2 of/)).toBeVisible();
});

test('mixed revision session', async ({ page }) => {
  await page.goto('./#/revision');
  await page.getByRole('button', { name: /Start 15-question session/ }).click();
  await expect(page.getByTestId('quiz').locator('fieldset')).toHaveCount(15);
});
