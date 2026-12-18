'use strict';

const { test, expect } = require('@playwright/test');

async function signIn(page, role) {
  await page.goto('/#/login');
  await page.getByRole('button', { name: role === 'staff' ? 'Staff' : 'Student' }).click();
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page.locator('#user-area .role')).toHaveText(role);
}

test('J1 → J2 → J3: browse, report a problem, staff resolve it', async ({ page, browser }) => {
  // J1: search + filter; rendered rows match client state and the API.
  await page.goto('/');
  await page.getByLabel('Search').fill('projector');
  await page.getByLabel('Status').selectOption('Open');
  await expect(page).toHaveURL(/status=Open/);
  const rows = page.locator('#requests-body tr');
  await expect(rows.first()).toBeVisible();
  const api = await (await page.request.get('/api/requests?status=Open&q=projector')).json();
  await expect(rows).toHaveCount(api.count);
  const stateCount = await page.evaluate(() => window.campusfix.state.items.length);
  expect(stateCount).toBe(api.count);

  await page.getByLabel('Search').fill('zzzz-nothing');
  await expect(page.getByRole('heading', { name: 'No matching requests' })).toBeVisible();

  // J2: student submits a request using the keyboard.
  await signIn(page, 'student');
  await page.goto('/#/new');
  const form = page.locator('#new-form');
  await form.getByLabel('Title').fill('Hi'); // too short → server rejects
  await form.getByLabel('Title').press('Enter');
  await expect(page.locator('#n-title-error')).toContainText('between 5 and 100');
  await expect(page.locator('#n-title')).toHaveAttribute('aria-invalid', 'true');

  const title = `E2E broken socket ${Date.now()}`;
  await form.getByLabel('Title').fill(title);
  await form.getByLabel('Category').selectOption('Electrical / Lighting');
  await form.getByLabel('Priority').selectOption('Medium');
  await form.getByLabel('Building').selectOption('Building C');
  await form.getByLabel('Room or area').fill('C-210');
  await form.getByLabel('Description').fill('The wall socket next to the door sparks when a plug is inserted.');
  await form.getByLabel('Description').focus();
  await page.keyboard.press('Tab'); // → submit button
  await page.keyboard.press('Enter');

  await expect(page.locator('#flash')).toContainText('has been submitted');
  await expect(page.locator('#detail-title')).toHaveText(title);
  await expect(page.locator('#detail-status')).toHaveText('Open');
  await expect(page.locator('#staff-panel')).toBeHidden(); // students cannot update
  const id = page.url().match(/requests\/(\d+)/)[1];

  // J3: staff progress Open → In Progress → Resolved in a separate session.
  const staffContext = await browser.newContext();
  const staffPage = await staffContext.newPage();
  await signIn(staffPage, 'staff');
  await staffPage.goto(`/#/requests/${id}`);
  await staffPage.getByRole('button', { name: 'Move to In Progress' }).click();
  await expect(staffPage.locator('#detail-status')).toHaveText('In Progress');

  await staffPage.getByRole('button', { name: 'Mark as resolved' }).click();
  await expect(staffPage.locator('#s-note-error')).toContainText('required');
  await staffPage.getByLabel(/Resolution note/).fill('Replaced the faulty socket and tested it.');
  await staffPage.getByRole('button', { name: 'Mark as resolved' }).click();
  await expect(staffPage.locator('#detail-status')).toHaveText('Resolved');
  await expect(staffPage.locator('.resolution')).toHaveText('Replaced the faulty socket and tested it.');
  await expect(staffPage.locator('#status-hint')).toContainText('can no longer be changed');
  await staffContext.close();

  // The student sees the resolved status in the list.
  await page.goto(`/#/?q=${encodeURIComponent(title)}`);
  await expect(page.locator('#requests-body tr')).toHaveCount(1);
  await expect(page.locator('#requests-body .badge')).toHaveText('Resolved');
});

test('layout: cards on narrow screens, table on wide screens', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/');
  await expect(page.locator('#requests-body tr').first()).toBeVisible();
  await expect(page.locator('.requests-table thead')).toBeHidden();

  await page.setViewportSize({ width: 1200, height: 800 });
  await expect(page.locator('.requests-table thead')).toBeVisible();
});

test('stored text is shown as text, never executed', async ({ page }) => {
  let dialog = false;
  page.on('dialog', (d) => { dialog = true; d.dismiss(); });
  await signIn(page, 'student');
  const res = await page.request.post('/api/requests', {
    data: {
      title: 'Room temp < 16 & "cold"', category: 'Air Conditioning', building: 'Library',
      room: '1st floor', description: 'Heater shows 1<2 && 3>2 then stops working.', priority: 'Low',
    },
  });
  expect(res.status()).toBe(201);
  const { id } = await res.json();
  await page.goto(`/#/requests/${id}`);
  await expect(page.locator('#detail-title')).toHaveText('Room temp < 16 & "cold"');
  expect(dialog).toBe(false);
});
