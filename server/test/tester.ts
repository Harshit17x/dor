import type { User } from '../../shared/types.ts'
/** A signed-in person for tests that are not about signing in. */
export const TESTER: User = { id: 1, name: 'Tester', role: 'admin', temp: false, off: false, at: '2026-01-01T00:00:00.000Z' }
