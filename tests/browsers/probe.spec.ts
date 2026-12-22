import { test, expect } from '@playwright/test'
import { allPaths } from '../../src/data/routes'
import { HEADLINE, DELHI } from '../../src/data/site'

test('probe import', async () => {
  console.log(allPaths().length, HEADLINE.eventsLabel, DELHI.when)
  expect(allPaths().length).toBeGreaterThan(10)
})
