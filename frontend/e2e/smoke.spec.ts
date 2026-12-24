import { expect, test } from '@playwright/test';

const MOCK_ENTITIES = [
  {
    id: '11111111-1111-1111-1111-111111111111',
    businessKey: 'apex-1',
    state: 'VERIFIED',
    reputation: 6.5,
    sourceNames: ['Apex Corp', 'Apex Incorporated'],
    lastMatchScore: 0.9712,
    createdAt: '2026-12-20T10:00:00.000Z',
    updatedAt: '2026-12-20T10:05:00.000Z',
  },
  {
    id: '22222222-2222-2222-2222-222222222222',
    businessKey: 'zenith-1',
    state: 'NEW',
    reputation: 2.0,
    sourceNames: ['Zenith LLC'],
    lastMatchScore: null,
    createdAt: '2026-12-20T10:01:00.000Z',
    updatedAt: '2026-12-20T10:02:00.000Z',
  },
];

test('loads entities, filters via URL-synced tabs, and inspects drawer', async ({
  page,
}) => {
  await page.route('**/entities', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ entities: MOCK_ENTITIES }),
    });
  });

  await page.route('**/review-queue', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ items: [] }),
    });
  });

  await page.route('**/stream', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'text/event-stream',
      body: ':\n\n',
    });
  });

  await page.goto('/');
  await expect(page.getByText('Apex Corp')).toBeVisible();
  await expect(page.getByText('Zenith LLC')).toBeVisible();

  await page.getByRole('button', { name: 'VERIFIED' }).click();
  await expect(page).toHaveURL(/state=VERIFIED/);
  await expect(page.getByText('Apex Corp')).toBeVisible();
  await expect(page.getByText('Zenith LLC')).not.toBeVisible();

  await page.getByText('Apex Corp').click();
  await expect(page.getByText('Apex Incorporated')).toBeVisible();
  await expect(page.getByText('97.12%')).toBeVisible();

  await page.keyboard.press('Escape');
  await expect(page.getByText('Apex Incorporated')).not.toBeVisible();
});
