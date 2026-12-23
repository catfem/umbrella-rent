/** The app icon, drawn in place so it needs no file. Keep in step with apps/web/public/icon.svg. */
export const Logo = ({ size = 36 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 512 512" aria-hidden="true">
    <rect width="512" height="512" rx="112" fill="#24505a" />
    <path d="M120 66l-14 66M414 84l-14 66M300 40l-9 44M60 210l-8 38M458 240l-8 38" stroke="#8fb9bf" strokeWidth="10" strokeLinecap="round" opacity=".6" />
    <path d="M256 250v150a34 34 0 0 1-68 0v-8" fill="none" stroke="#f1e7d2" strokeWidth="22" strokeLinecap="round" />
    <path d="M58 300C70 190 156 112 256 110s186 80 198 190c-20-19-50-19-68 0-18-19-46-19-65 0-18-19-47-19-65 0-18-19-47-19-65 0-19-19-47-19-65 0-18-19-48-19-68 0z" fill="#a63d2f" />
    <path d="M256 110c100 2 186 80 198 190-20-19-50-19-68 0-10-90-60-160-130-190z" fill="#6e261b" />
    <path d="M256 110c62 26 104 96 130 190-18-19-46-19-65 0-18-19-47-19-65 0z" fill="#85301f" />
    <path d="M247 92h18l4 22h-26z" fill="#f1e7d2" />
  </svg>
);
