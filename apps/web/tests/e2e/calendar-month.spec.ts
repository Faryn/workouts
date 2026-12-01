import { test, expect } from '@playwright/test'
import { buildVisibleWeeks } from '../../src/lib/schedule/selectors'
import { iso } from '../../src/lib/date'

test('month grid includes every day in four, five and six week months', () => {
  for (const [year, month, weeks] of [[2021, 1, 4], [2026, 11, 5], [2026, 2, 6]]) {
    const grid = buildVisibleWeeks(new Date(year, month, 1))
    expect(grid).toHaveLength(weeks)
    expect(grid.every(week => week.length === 7)).toBeTruthy()
    const dates = grid.flat().map(iso)
    const last = new Date(year, month + 1, 0).getDate()
    for (let day = 1; day <= last; day++) expect(dates).toContain(iso(new Date(year, month, day)))
  }
})

test('last week is visible and selectable on desktop and mobile', async ({ page }, testInfo) => {
  await page.clock.install({ time: new Date('2026-03-10T12:00:00') })
  await page.route('**://api.test/v1/**', async route => {
    const path = new URL(route.request().url()).pathname
    const data = path.endsWith('/auth/me') ? { id: 'athlete-1', email: 'athlete@example.com', role: 'athlete' } : []
    await route.fulfill({ json: data, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*' } })
  })
  await page.goto('/')
  const grid = page.locator('.schedule-calendar-grid')
  await expect(grid.locator('button')).toHaveCount(42)
  const lastDay = grid.getByRole('button', { name: 'Tuesday, March 31, 2026' })
  await expect(lastDay).toBeVisible()
  await lastDay.click()
  await expect(lastDay).toHaveAttribute('aria-pressed', 'true')
  await expect(grid.getByRole('button', { name: 'Sunday, April 5, 2026' })).toHaveClass(/outside-month/)
  await page.setViewportSize({ width: 390, height: 844 })
  await lastDay.scrollIntoViewIfNeeded()
  await expect(lastDay).toBeInViewport()
  await lastDay.click()
  await expect(lastDay).toHaveAttribute('aria-pressed', 'true')
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await grid.screenshot({ path: testInfo.outputPath('calendar-mobile.png') })
  await page.getByRole('button', { name: 'Month →' }).click()
  await expect(grid.locator('button')).toHaveCount(35)
  const aprilLast = grid.getByRole('button', { name: 'Thursday, April 30, 2026' })
  await aprilLast.scrollIntoViewIfNeeded()
  await aprilLast.click()
  await expect(aprilLast).toHaveAttribute('aria-pressed', 'true')
})
