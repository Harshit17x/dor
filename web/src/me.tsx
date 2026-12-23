import { createContext, useContext } from 'react'
import type { User } from '../../shared/types.ts'
/** The signed-in person. The copy on the first page is read-only, so it counts as a viewer. */
export const MeCtx = createContext<User | null>(null)
export const useMe = () => useContext(MeCtx)
/** Whether this person may change anything. The server checks this too. */
export const useCan = () => { const u = useMe(); return !!u && u.role !== 'viewer' }
