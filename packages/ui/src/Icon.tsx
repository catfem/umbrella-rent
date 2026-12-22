const PATHS = {
  card: 'M3 7.5A2.5 2.5 0 0 1 5.500 5h13A2.500 2.500 0 0 1 21 7.500v9a2.500 2.500 0 0 1-2.500 2.500h-13A2.500 2.500 0 0 1 3 16.500zM3 10h18M7 15h4',
  qr: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h2v2M20 14v2h-2M14 18v2h2M18 20h2v-2',
  map: 'M12 21s7-6.200 7-11.500A7 7 0 0 0 5 9.500C5 14.800 12 21 12 21zM12 12a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z',
  clock: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM12 7v5l3.500 2',
  user: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.500 20c.8-3.800 3.800-6 7.500-6s6.700 2.200 7.500 6',
  check: 'M4.500 12.500l5 5 10-11',
  alert: 'M12 4l9 16H3zM12 10v4.500M12 17.500v.2',
  back: 'M14.500 5l-7 7 7 7',
  next: 'M9.500 5l7 7-7 7',
  down: 'M12 4v15M5.500 12.500L12 19l6.500-6.500',
  key: 'M8 15a4 4 0 1 1 3.400-6H20v3h-2v3h-3v-3h-3.600A4 4 0 0 1 8 15zM8 11v.1',
  rain: 'M7 15a4 4 0 0 1-.500-8A5.500 5.500 0 0 1 17 8a3.500 3.500 0 0 1 .500 7M9 17l-1 3M13 17l-1 3M17 17l-1 3',
  sun: 'M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600L7 7M17 17l1.400 1.400M18.400 5.600L17 7M7 17l-1.400 1.400',
  tool: 'M14.500 6.500a4 4 0 0 1 5-1l-2.700 2.700 1 2 2 .200a4 4 0 0 1-5.800 3L8 19.500a2.100 2.100 0 0 1-3-3l6-6a4 4 0 0 1 3.500-4z',
  close: 'M6 6l12 12M18 6L6 18',
  erase: 'M9 6h11v12H9l-5.500-6zM12 9.500l5 5M17 9.500l-5 5',
  phone: 'M8 3h8a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zM11 18h2',
  globe: 'M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM3 12h18M12 3c5 5.500 5 12.500 0 18M12 3c-5 5.500-5 12.500 0 18',
  pin: 'M9 4h6l-1 6 3 3H7l3-3zM12 13v7',
  signal: 'M12 13.500v6.500M12 12a1.500 1.500 0 1 0 0-3 1.500 1.500 0 0 0 0 3zM8 14.500a5.500 5.500 0 1 1 8 0M5.300 17a9.300 9.300 0 1 1 13.400 0',
} as const;
export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 24 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
