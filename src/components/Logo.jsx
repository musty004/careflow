export default function Logo({ size = 34 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 40 40" aria-hidden="true">
      <path d="M6 5h28a2 2 0 0 1 2 2v7.2a3.8 3.8 0 0 0 0 7.6V33a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-11.2a3.8 3.8 0 0 0 0-7.6V7a2 2 0 0 1 2-2z" fill="#0e2a47" />
      <circle cx="13" cy="20" r="3.2" fill="#f2a93b" />
      <circle cx="21.5" cy="20" r="3.2" fill="#7fd3c7" />
      <circle cx="30" cy="20" r="3.2" fill="#fff" />
    </svg>
  );
}
