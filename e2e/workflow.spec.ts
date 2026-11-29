import { test, expect, Page } from '@playwright/test';

async function registerAndLogin(page: Page) {
  const name = 'Workflow Test User';
  const email = `workflow_${Date.now()}@example.com`;
  const password = 'Password123!';

  await page.goto('/register');
  await page.getByPlaceholder('John Doe').fill(name);
  await page.getByPlaceholder('name@example.com').fill(email);
  await page.getByPlaceholder('Min. 8 characters').fill(password);
  await page.locator('#terms').check();
  await page.getByRole('button', { name: /create free account/i }).click();

  await expect(page).toHaveURL(/\/app\/dashboard/, { timeout: 15000 });
  return { name, email, password };
}

test.describe('Core Workflow', () => {
  test('should create topic from the sheet page after authenticating', async ({ page }) => {
    await registerAndLogin(page);

    await page.goto('/app/sheet');
    await expect(page).toHaveURL(/\/app\/sheet/, { timeout: 10000 });

    const addTopicButton = page.getByRole('button', { name: /add topic/i }).first();
    await expect(addTopicButton).toBeVisible({ timeout: 10000 });
    await addTopicButton.click();

    const topicInput = page.getByPlaceholder('e.g. Dynamic Programming');
    await expect(topicInput).toBeVisible({ timeout: 5000 });
    await topicInput.fill('E2E Test Topic');

    const createButton = page
      .getByRole('dialog', { name: /add new topic/i })
      .getByRole('button', { name: /^create topic$/i });
    await expect(createButton).toBeVisible({ timeout: 5000 });
    await createButton.click();

    await expect(page.getByRole('heading', { name: 'E2E Test Topic' })).toBeVisible({
      timeout: 10000,
    });
  });

  test('should navigate between app pages when authenticated', async ({ page }) => {
    await registerAndLogin(page);

    await page.goto('/app/sheet');
    await expect(page).toHaveURL(/\/app\/sheet/, { timeout: 10000 });

    await page.goto('/app/review');
    await expect(page).toHaveURL(/\/app\/review/, { timeout: 10000 });

    await page.goto('/app/dashboard');
    await expect(page).toHaveURL(/\/app\/dashboard/, { timeout: 10000 });
  });
});
