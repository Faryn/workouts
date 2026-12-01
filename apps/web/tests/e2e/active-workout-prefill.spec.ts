import { expect, test } from '@playwright/test'

async function fulfillJson(route: any, body: unknown, methods = 'GET,POST,OPTIONS') {
  if (route.request().method() === 'OPTIONS') {
    await route.fulfill({
      status: 204,
      headers: {
        'access-control-allow-origin': '*',
        'access-control-allow-methods': methods,
        'access-control-allow-headers': '*',
      },
    })
    return
  }

  await route.fulfill({
    status: 200,
    contentType: 'application/json',
    headers: { 'access-control-allow-origin': '*' },
    body: JSON.stringify(body),
  })
}

test('active workout prefills pending sets with planned values', async ({ page }, testInfo) => {
  const session = {
    id: 'session-1',
    athlete_id: 'athlete-1',
    scheduled_workout_id: 'scheduled-1',
    status: 'in_progress',
    notes: null as string | null,
    started_at: '2026-06-06T18:00:00Z',
    ended_at: null,
    duration_seconds: null,
    last_saved_at: null,
    updated_at: '2026-06-06T18:00:00Z',
    version: 2,
    logged_exercises: [
      {
        id: 'logged-exercise-1',
        exercise_id: 'exercise-1',
        sort_order: 1,
        sets: [
          {
            id: 'set-1',
            set_number: 1,
            planned_weight: 20,
            planned_reps: 8,
            actual_weight: 20,
            actual_reps: 7,
            status: 'done',
          },
          {
            id: 'set-2',
            set_number: 2,
            planned_weight: 20,
            planned_reps: 8,
            actual_weight: null,
            actual_reps: null,
            status: 'pending',
          },
          {
            id: 'set-3',
            set_number: 3,
            planned_weight: 20,
            planned_reps: 8,
            actual_weight: null,
            actual_reps: null,
            status: 'pending',
          },
        ],
      },
    ],
  }

  let savedNotes: any = null
  let loggedSet: any = null
  let failSet = false
  await page.route('**://api.test/v1/sessions/session-1/autosave', async route => {
    if (route.request().method() === 'OPTIONS') return fulfillJson(route, null)
    savedNotes = route.request().postDataJSON()
    session.notes = savedNotes.notes
    session.version++
    await fulfillJson(route, { notes: session.notes, version: session.version })
  })
  await page.route('**://api.test/v1/sessions/session-1/sets', async route => {
    if (route.request().method() === 'OPTIONS') return fulfillJson(route, null)
    if (failSet) return route.abort('failed')
    loggedSet = route.request().postDataJSON()
    await fulfillJson(route, { session_version: ++session.version })
  })
  await page.route('**://api.test/v1/sessions/session-1?**', route => fulfillJson(route, session))

  await page.route('**://api.test/v1/auth/me**', route => fulfillJson(route, { id: 'athlete-1', email: 'athlete@example.com', role: 'athlete' }))
  await page.route('**://api.test/v1/auth/assigned-athletes**', route => fulfillJson(route, [{ id: 'athlete-1', email: 'athlete@example.com' }]))
  await page.route('**://api.test/v1/sessions/in-progress**', route => fulfillJson(route, session))
  await page.route('**://api.test/v1/sessions/?**', route => fulfillJson(route, []))
  await page.route('**://api.test/v1/templates/**', route => fulfillJson(route, []))
  await page.route('**://api.test/v1/scheduled-workouts/?**', route => fulfillJson(route, []))
  await page.route('**://api.test/v1/exercises/**', route => fulfillJson(route, [
    { id: 'exercise-1', name: 'Dumbbell Press', type: 'strength', owner_scope: 'global' },
  ]))

  await page.goto('/')
  await expect(page.getByRole('heading', { name: 'Dashboard', exact: true })).toBeVisible()
  await page.evaluate(() => {
    sessionStorage.setItem('auth-session', '1')
    localStorage.setItem('active-session-backup:athlete-1', JSON.stringify({ sessionId: 'session-1', draftValues: { 'logged-exercise-1:2': { actual_weight: '23', actual_reps: '8', status: 'done' } }, activeSetKey: 'logged-exercise-1:2', notes: '', savedAt: new Date().toISOString() }))
  })
  await page.getByRole('link', { name: 'Train', exact: true }).click()

  await expect(page.getByText('Set 2 of 3')).toBeVisible()
  await expect(page.getByLabel('Weight')).toHaveValue('23')
  await page.getByLabel('Weight').fill('20')
  await expect(page.getByLabel('Repetitions')).toHaveValue('8')

  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.getByRole('button', { name: 'Done', exact: true })).toBeInViewport()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
  await page.screenshot({ path: testInfo.outputPath('active-workout-mobile.png'), fullPage: true })

  const completedSet = page.getByRole('button', { name: /Set 1/ })
  await expect(completedSet).toContainText('Logged: 20 kg × 7 reps')

  await page.getByRole('button', { name: /Set 3/ }).click()
  await expect(page.getByLabel('Weight')).toHaveValue('20')
  await expect(page.getByLabel('Repetitions')).toHaveValue('8')

  await page.getByText('Session notes', { exact: true }).click()
  await page.getByPlaceholder('How did this session feel?').fill('Strong today')
  await expect.poll(() => savedNotes?.notes).toBe('Strong today')
  expect(savedNotes.session_version).toBe(2)

  failSet = true
  await page.evaluate(() => Object.defineProperty(navigator, 'onLine', { configurable: true, value: false }))
  await page.getByRole('button', { name: 'Done', exact: true }).click()
  await expect.poll(async () => page.evaluate(() => JSON.parse(localStorage.getItem('pending-set-logs:athlete-1') || '[]').length)).toBe(1)
  failSet = false
  session.version = 9
  await page.evaluate(() => { Object.defineProperty(navigator, 'onLine', { configurable: true, value: true }); window.dispatchEvent(new Event('online')) })
  await expect.poll(() => loggedSet?.session_version).toBe(9)
  expect(loggedSet).toMatchObject({ set_number: 3, actual_weight: 20, actual_reps: 8, status: 'done' })
  await expect.poll(async () => page.evaluate(() => JSON.parse(localStorage.getItem('pending-set-logs:athlete-1') || '[]').length)).toBe(0)
})
