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
