import { test, expect } from '@playwright/test'
import { SHOP, ADMIN, API } from '../playwright.config.js'

const SHOPPER = { email: 'shopper@e2e.test', password: 'shopper-pass-1' }
const ADMIN_LOGIN = { email: 'admin@e2e.test', password: 'admin-pass-e2e-1' }

// Collects console errors and Content Security Policy violations, so a page that quietly
// breaks (a blocked script, a failed request) fails the test
const watch = async (page) => {
  const problems = []
  page.on('console', (message) => {
    // Google Fonts may be unreachable on some test machines; the pages still work
    if (message.type() === 'error' && !/fonts\.(googleapis|gstatic)\.com/.test(message.text())) {
      problems.push(message.text())
    }
  })
  page.on('pageerror', (error) => problems.push(`Page error: ${error.message}`))
  await page.addInitScript(() => {
    document.addEventListener('securitypolicyviolation', (event) => {
      console.error(`CSP blocked ${event.blockedURI} (${event.violatedDirective})`)
    })
  })
  return problems
}

test('a shopper orders with cash on delivery and sees the order shipped', async ({ browser }) => {
  const shop = await (await browser.newContext()).newPage()
  const shopProblems = await watch(shop)

  // Sign in
  await shop.goto(`${SHOP}/login`)
  await shop.getByLabel('Email', { exact: true }).fill(SHOPPER.email)
  await shop.getByLabel('Password').fill(SHOPPER.password)
  await shop.getByRole('button', { name: 'Sign In' }).click()
  await expect(shop).not.toHaveURL(/\/login$/)

  // Find a product and add it to the cart
  await shop.goto(`${SHOP}/collection`)
  await shop.getByRole('link', { name: /Linen Summer Shirt/ }).first().click()
  await expect(shop.getByRole('heading', { name: 'Linen Summer Shirt' })).toBeVisible()
  await shop.getByRole('button', { name: 'M', exact: true }).click()
  await shop.getByRole('button', { name: 'ADD TO CART' }).click()
  await expect(shop.locator('a[href="/cart"] [data-count]')).toHaveText('1')

  // Check out with cash on delivery
  await shop.goto(`${SHOP}/placeorder`)
  const address = {
    'First name': 'Asha',
    'Last name': 'Verma',
    'Email address': SHOPPER.email,
    'Street address': '12 MG Road',
    City: 'Bengaluru',
    State: 'Karnataka',
    'PIN / ZIP code': '560001',
    Country: 'India',
    Phone: '9876543210',
  }
  for (const [label, value] of Object.entries(address)) {
    await shop.getByLabel(label, { exact: true }).fill(value)
  }
  await shop.getByRole('radio', { name: /^Cash on delivery/ }).click()
  await shop.getByRole('button', { name: 'PLACE ORDER' }).click()

  await expect(shop).toHaveURL(/\/orders$/)
  const order = shop.locator('article').first()
  await expect(order).toContainText('Linen Summer Shirt')
  await expect(order).toContainText('Order Placed')

  // The admin signs in and ships it
  const admin = await (await browser.newContext()).newPage()
  const adminProblems = await watch(admin)
  await admin.goto(ADMIN)
  await admin.getByLabel('Email').fill(ADMIN_LOGIN.email)
  await admin.getByLabel('Password').fill(ADMIN_LOGIN.password)
  await admin.getByRole('button', { name: 'Sign in' }).click()
  await expect(admin.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible()
  await admin.getByRole('navigation', { name: 'Admin sections' }).getByRole('link', { name: /^Orders/ }).click()
  const status = admin.getByLabel(/^Status of order /).first()
  await status.selectOption('Shipped')
  await expect(status).toHaveValue('Shipped')

  // The shopper's open orders page updates by itself (live updates)
  await expect(order).toContainText('Shipped')

  expect(shopProblems, 'storefront console errors').toEqual([])
  expect(adminProblems, 'admin console errors').toEqual([])
})

test('too many sign-in attempts are refused with a clear message', async ({ page, request }) => {
  const email = 'someone@e2e.test'
  // Ten wrong passwords for one email use up its sign-in attempts
  for (let attempt = 0; attempt < 10; attempt += 1) {
    const response = await request.post(`${API}/api/user/login`, { data: { email, password: 'wrong-password' } })
    expect(response.status()).toBe(200)
  }

  await page.goto(`${SHOP}/login`)
  await page.getByLabel('Email', { exact: true }).fill(email)
  await page.getByLabel('Password').fill('wrong-password')
  await page.getByRole('button', { name: 'Sign In' }).click()
  await expect(page.getByText(/^Too many sign-in attempts\. Try again in \d+ minutes\.$/)).toBeVisible()

  // Other shoppers can still sign in
  await page.getByLabel('Email', { exact: true }).fill(SHOPPER.email)
  await page.getByLabel('Password').fill(SHOPPER.password)
  await page.getByRole('button', { name: 'Sign In' }).click()
  await expect(page).not.toHaveURL(/\/login$/)
})

test('the API is healthy and sends security headers', async ({ request }) => {
  const response = await request.get(`${API}/health`)
  expect(response.ok()).toBe(true)
  expect(await response.json()).toEqual({ status: 'ok', database: true })
  expect(response.headers()['x-content-type-options']).toBe('nosniff')
})
