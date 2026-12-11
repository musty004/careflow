// Phone number helpers. CareFlow stores only what it needs to send a queue
// update: a phone number. Staff screens only ever show the last 4 digits.

export function normalizePhone(input) {
  const raw = String(input || '').trim();
  const plus = raw.startsWith('+');
  const digits = raw.replace(/\D/g, '');
  return (plus ? '+' : '') + digits;
}

// Accepts local (07012345678) and international (+2347012345678) styles.
// Deliberately forgiving: 7 to 15 digits.
export function isValidPhone(input) {
  const digits = String(input || '').replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

export function maskPhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return 'No phone';
  return `••• ${digits.slice(-4)}`;
}

export function samePhone(a, b) {
  const x = String(a || '').replace(/\D/g, '');
  const y = String(b || '').replace(/\D/g, '');
  if (!x || !y) return false;
  // Compare the last 9 digits so 0701... and +234701... match.
  return x.slice(-9) === y.slice(-9);
}
