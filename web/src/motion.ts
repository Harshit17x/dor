export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
export const ease = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3)
/** Scrolls only the list the element is in. scrollIntoView would also move the page around the app window. */
export function bring(el: Element | null | undefined) {
  let box = el?.parentElement
  while (box && !(/auto|scroll/.test(getComputedStyle(box).overflowY) && box.scrollHeight > box.clientHeight)) box = box.parentElement
  if (!el || !box) return
  const a = el.getBoundingClientRect(), b = box.getBoundingClientRect()
  box.scrollTo({ top: box.scrollTop + a.top - b.top - (b.height - a.height) / 2, behavior: still() ? 'auto' : 'smooth' })
}
