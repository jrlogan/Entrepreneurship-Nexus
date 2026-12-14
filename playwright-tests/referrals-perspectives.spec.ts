import { test, expect, type Browser, type Page } from '@playwright/test';

const PASSWORD = 'Password123!';

async function signInAs(browser: Browser, email: string, landingText: string) {
  const context = await browser.newContext();
  const page = await context.newPage();

  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await page.getByPlaceholder('Email').nth(1).fill(email);
  await page.locator('input[type="password"]').nth(1).fill(PASSWORD);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();

  const main = page.locator('main');
  const gate = page.getByRole('button', { name: /continue to workspace/ });
  for (let i = 0; i < (landingText === 'Referrals' ? 1 : 2); i++) {
    if (!await gate.waitFor({ timeout: i === 0 ? 5500 : 1800 }).then(() => true, () => false)) break;
    const label = gate.locator('..').locator('label');
    const agreement = await label.innerText();
    await label.getByRole('checkbox').check();
    await gate.click();
    await expect(page.locator('label').filter({ hasText: agreement })).toHaveCount(0);
  }
  if (landingText === 'Referrals') {
    await expect(main).toContainText(/Read the agreements|Quick Referral/, { timeout: 40_000 });
    if (await main.getByText('Read the agreements').isVisible()) {
      await main.getByText('Read the agreements').click();
      for (let i = 0; i < 3; i++) {
        const checkbox = main.getByRole('checkbox');
        await checkbox.check();
        await main.getByText('Sign for my organization').click();
        await expect(main.getByRole('checkbox', { checked: true })).toHaveCount(0);
      }
      await expect(main).toContainText('has joined');
      await page.locator('nav').getByText('Referrals', { exact: true }).click();
    }
  }
  await expect(main).toContainText(landingText, { timeout: 30_000 });

  return { context, page };
}

async function openReferral(page: Page, referralId: string) {
  await page.locator(`[data-referral-id="${referralId}"]`).click();
  await expect(page.getByRole('heading', { name: 'Manage Referral' })).toBeVisible();
}

async function closeReferralModal(page: Page) {
  await page.locator('button').filter({ hasText: '×' }).click();
  await expect(page.getByRole('heading', { name: 'Manage Referral' })).not.toBeVisible();
}

async function createReferralAsSender(page: Page, note: string) {
  await expect(page.getByRole('heading', { name: 'Referrals' })).toBeVisible();
  await page.getByRole('button', { name: 'Quick Referral' }).click();

  await expect(page.getByRole('heading', { name: 'New Referral' })).toBeVisible();
  await page.getByLabel('Organization to Refer').selectOption({ label: 'DarkStar Marine' });
  await expect(page.locator('#referral-subject-person option')).toHaveCount(2);
  await page.locator('#referral-subject-person').selectOption({index: 1});
  await page.getByLabel('Recipient Organization (ESO)').selectOption({ label: 'MakeHaven' });
  await page.getByLabel('Introduction / Notes').fill(note);
  await page.getByLabel(/I confirm the entrepreneur/).check();
  await page.getByRole('button', { name: 'Send Referral' }).click();

  await expect(page.getByLabel('Organization to Refer')).not.toBeVisible();
  await page.getByRole('button', { name: 'Outgoing (Sent)' }).click();
  const latestRow = page.locator('tbody tr').filter({ hasText: 'DarkStar Marine' }).first();
  await expect(latestRow).toContainText('DarkStar Marine');
  await expect(latestRow).toContainText('MakeHaven');
  await expect(latestRow).toContainText(/awaiting acceptance/i);
  const referralId = (await latestRow.getAttribute('data-referral-id'))!;
  await openReferral(page, referralId);
  await expect(page.getByText(note, { exact: true })).toBeVisible();
  await expect(page.getByText('Waiting on the receiving organization')).toBeVisible();
  await closeReferralModal(page);
  return referralId;
}

test('referral assignment and acceptance are visible from sender, receiver, assignee, and entrepreneur views', async ({ browser }) => {
  const note = `Playwright referral ${Date.now()} prototyping support`;
  let referralId = '';

  const sender = await signInAs(browser, 'eso.admin@ctinnovations.org', 'Referrals');
  try {
    referralId = await createReferralAsSender(sender.page, note);
  } finally {
    await sender.context.close();
  }

  const receiverAdmin = await signInAs(browser, 'eso.admin@makehaven.org', 'Referrals');
  try {
    await expect(receiverAdmin.page.locator(`[data-referral-id="${referralId}"]`)).toContainText('DarkStar Marine');
    await openReferral(receiverAdmin.page, referralId);
    await receiverAdmin.page.getByRole('button', { name: 'Assign' }).click();
    await receiverAdmin.page.getByLabel('Choose Reviewer').fill('MakeHaven Staff');
    await receiverAdmin.page.getByRole('button', { name: /MakeHaven Staff/i }).click();
    await expect(receiverAdmin.page.getByRole('button', { name: 'Assign reviewer' })).toBeEnabled();
    await receiverAdmin.page.getByRole('button', { name: 'Assign reviewer' }).click();
    await expect(receiverAdmin.page.locator('main')).toContainText('Reviewer assignment saved');
    await expect(receiverAdmin.page.locator(`[data-referral-id="${referralId}"]`)).toContainText('MakeHaven Staff');
  } finally {
    await receiverAdmin.context.close();
  }

  const reviewer = await signInAs(browser, 'eso.staff@makehaven.org', 'Referrals');
  try {
    await expect(reviewer.page.locator(`[data-referral-id="${referralId}"]`)).toContainText('DarkStar Marine');
    await openReferral(reviewer.page, referralId);
    await reviewer.page.getByRole('button', { name: 'Accept', exact: true }).first().click();
    await reviewer.page.getByRole('button', { name: 'Accept', exact: true }).last().click();
    await expect(reviewer.page.locator(`[data-referral-id="${referralId}"]`)).toContainText(/accepted/i);
  } finally {
    await reviewer.context.close();
  }

  const senderReview = await signInAs(browser, 'eso.admin@ctinnovations.org', 'Referrals');
  try {
    await senderReview.page.getByRole('button', { name: 'Outgoing (Sent)' }).click();
    await expect(senderReview.page.locator(`[data-referral-id="${referralId}"]`)).toContainText(/accepted/i);
    await openReferral(senderReview.page, referralId);
    await expect(senderReview.page.getByText(note, { exact: true })).toBeVisible();
    await closeReferralModal(senderReview.page);
  } finally {
    await senderReview.context.close();
  }

  const entrepreneur = await signInAs(browser, 'founder@darkstarmarine.com', 'Support Cases');
  try {
    await expect(entrepreneur.page.locator('main')).toContainText('accepted / in progress');
    await expect(entrepreneur.page.locator('main')).toContainText('CT Innovations');
    await expect(entrepreneur.page.locator('main')).toContainText('MakeHaven');
  } finally {
    await entrepreneur.context.close();
  }
});
