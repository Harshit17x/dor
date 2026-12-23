export const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches
export const ease = (t: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3)
