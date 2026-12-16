import { test, expect } from '@playwright/test';

// E2E smoke & critical journey spec (requires running frontend + backend + PostgreSQL)
test.describe('CodeDrishti End-to-End Flow', () => {
  test('landing page loads and navigates to signup/workspace', async ({ page }) => {
    await page.goto('/');
    await expect(page.getByText('Understand Every Line.')).toBeVisible();
    await expect(page.getByRole('link', { name: 'Start Coding' })).toBeVisible();
  });

  test('authenticated user can sign up, run code, and inspect output', async ({ page }) => {
    const email = `e2e-${Date.now()}@codedrishti.ai`;
    await page.goto('/signup');
    await page.getByPlaceholder('Aarav Sharma').fill('E2E Student');
    await page.getByPlaceholder('aarav@example.com').fill(email);
    await page.locator('input[type="password"]').fill('StrongPass123!');
    await page.getByRole('button', { name: 'Create Account' }).click();

    await expect(page).toHaveURL(/\/workspace/);
    await page.getByRole('button', { name: 'Run' }).click();
    await expect(page.getByText('Program Output')).toBeVisible();
  });
});
