import type { Platform } from '../../shared/types.ts'
const P: Record<string, string> = {
  today: 'M4 4h7v9H4zM13 4h7v5h-7zM13 11h7v9h-7zM4 15h7v5H4z',
  cases: 'M4 7.5V18a1.5 1.5 0 0 0 1.5 1.5h13A1.5 1.5 0 0 0 20 18V9.5A1.5 1.5 0 0 0 18.5 8H12L10 5.5H5.500A1.5 1.5 0 0 0 4 7z',
  matches: 'M10 14a4 4 0 0 0 6 .4l3-3a4 4 0 0 0-5.700-5.700L12 7M14 10a4 4 0 0 0-6-.4l-3 3a4 4 0 0 0 5.700 5.700L12 17',
  connections: 'M9 4v4M15 4v4M7 8h10v3a5 5 0 0 1-10 0zM12 16v4',
  record: 'M9 6h11M9 12h11M9 18h11M4.500 6v.01M4.500 12v.01M4.500 18v.01',
  // fraud types
  investment: 'M4 17l5-5 4 3 7-8M15 7h5v5', employment: 'M4 8.500h16V19H4zM9 8.500V5.500h6v3M4 13h16', task: 'M12 4l2.400 5 5.600.7-4.100 3.800 1.100 5.500-5-2.800L7 19l1.100-5.500L4 9.700 9.600 9z', ecommerce: 'M5 8h14l-1 12H6zM9 10.500V7a3 3 0 0 1 6 0v3.500', customer_care: 'M5 14v-2a7 7 0 0 1 14 0v2M5 13h2.500v5H5zM16.500 13H19v5h-2.500zM19 18c0 2-2 2.500-5 2.500', loan: 'M4 7h16v10H4zM12 14.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5zM7 12v.01M17 12v.01', other: 'M12 4.500 21 19.500H3zM12 10v4.500M12 17v.01',
  // details
  upi: 'M7 5h10M7 9h10M7 5h3a4 4 0 0 1 0 8H7l7 7', amount: 'M7 5h10M7 9h10M7 5h3a4 4 0 0 1 0 8H7l7 7', bank: 'M4 9.500 12 5l8 4.500zM6 10v7M10 10v7M14 10v7M18 10v7M4 19h16', ifsc: 'M4 9.500 12 5l8 4.500zM6 10v7M10 10v7M14 10v7M18 10v7M4 19h16', wallet: 'M4 7h14v12H4zM18 10.500h3v5h-3a2.500 2.500 0 0 1 0-5zM4 7l11-3v3',
  phone: 'M8 4H5.500A1.500 1.500 0 0 0 4 5.600C4.500 13.500 10.500 19.500 18.400 20a1.500 1.500 0 0 0 1.600-1.500V16l-4.500-2-2 2.500A13 13 0 0 1 7.500 10.500L10 8.500z', email: 'M4 6h16v12H4zM4 7l8 6 8-6', handle: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM16 8v5.500a2.500 2.500 0 0 0 4.500 1.500A8.500 8.500 0 1 0 16 19.500', url: 'M12 20.500a8.500 8.500 0 1 0 0-17 8.500 8.500 0 0 0 0 17zM3.500 12h17M12 3.500c5 5 5 12 0 17M12 3.500c-5 5-5 12 0 17',
  name: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.500 20c.5-4 3.500-5.500 7.500-5.500s7 1.500 7.500 5.500', location: 'M12 21c4-4.500 6.500-7.500 6.500-11a6.500 6.500 0 0 0-13 0c0 3.500 2.500 6.500 6.500 11zM12 12.500a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z', organisation: 'M6 20V4.500h8V20M14 9.500h4V20M4 20h16M9 8h2M9 12h2M9 16h2',
  down: 'M6 9.500l6 6 6-6', replay: 'M5 12a7 7 0 1 0 2.500-5.400M5 4v4h4',
  check: 'M5 12.500 10 17l9-10', cross: 'M6 6l12 12M18 6 6 18', edit: 'M5 19l1-4L16 5l3 3L9 18zM14 7l3 3',
  pause: 'M9 6v12M15 6v12', play: 'M8 5.500v13l10-6.500z', stop: 'M7 7h10v10H7z',
  hand: 'M7 12V7a1.500 1.500 0 0 1 3 0v4V5.500a1.500 1.500 0 0 1 3 0V11V7a1.500 1.500 0 0 1 3 0v7c0 4-2 6-5 6s-4-1-6-4l-2-3c0-1.500 1.500-2 2.500-1z',
  arrow: 'M5 12h14M13 6l6 6-6 6', plus: 'M12 5v14M5 12h14', shield: 'M12 4l7 2.500V12c0 4-3 7-7 8-4-1-7-4-7-8V6.500zM9 12l2 2 4-4',
  telegram: 'M4 11.500 20 5l-3 14-5-4-2.500 3-.5-5L17 8', instagram: 'M8 4.500h8A3.500 3.500 0 0 1 19.500 8v8a3.500 3.500 0 0 1-3.500 3.500H8A3.500 3.500 0 0 1 4.500 16V8A3.500 3.500 0 0 1 8 4.500zM12 15.500a3.500 3.500 0 1 0 0-7 3.500 3.500 0 0 0 0 7zM16.500 7.500v.01',
  whatsapp: 'M5 19l1-3.500A7.500 7.500 0 1 1 9 18.300zM9.500 9c0 3 2.500 5.500 5.500 5.500', messenger: 'M12 4.500c4.500 0 8 3 8 7s-3.500 7-8 7c-1 0-1.800-.1-2.600-.4L6.500 20v-3A6.700 6.700 0 0 1 4 11.500c0-4 3.500-7 8-7zM8 13l3-3 2 2 3-2.500',
  x: 'M5 5l14 14M19 5 5 19', web: 'M5 10v9h14v-9M4 10l1.500-5h13L20 10c0 1.500-1 2.500-2.700 2.500S14.700 11.500 14.700 10c0 1.500-1 2.500-2.700 2.500S9.300 11.500 9.300 10c0 1.500-1 2.500-2.700 2.500S4 11.500 4 10zM10 19v-4h4v4',
}
export const Icon = ({ name, size = 18 }: { name: keyof typeof P | Platform; size?: number }) => (
  <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[name]} /></svg>
)
/** An account is shown by its platform, never by a face. */
export const Badge = ({ p, size = 40 }: { p: Platform; size?: number }) => <span className="badge" style={{ width: size, height: size }}><Icon name={p} size={Math.round(size * .52)} /></span>
