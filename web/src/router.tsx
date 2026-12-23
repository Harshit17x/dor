import { useSyncExternalStore, type AnchorHTMLAttributes } from 'react'
const subs = new Set<() => void>()
addEventListener('popstate', () => subs.forEach(s => s()))
export function go(to: string) { history.pushState(null, '', to); subs.forEach(s => s()); scrollTo(0, 0) }
export const usePath = () => useSyncExternalStore(f => { subs.add(f); return () => { subs.delete(f) } }, () => location.pathname + location.search)
export function Link({ to, onClick, ...p }: { to: string } & AnchorHTMLAttributes<HTMLAnchorElement>) {
  return <a href={to} {...p} onClick={e => {
    onClick?.(e)
    if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return
    e.preventDefault(); go(to)
  }} />
}
