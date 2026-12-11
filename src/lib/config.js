// CareFlow configuration. Everything that shapes queue behaviour lives here
// so clinics (and judges) can read the rules in one place.

export const SERVICES = {
  general: { id: 'general', label: 'General consultation', short: 'General', prefix: 'G' },
  maternal: { id: 'maternal', label: 'Maternal and child health', short: 'Maternal & child', prefix: 'M' },
  pharmacy: { id: 'pharmacy', label: 'Pharmacy', short: 'Pharmacy', prefix: 'P' },
};
export const SERVICE_IDS = Object.keys(SERVICES);

// Staff-assisted priority guidance. Lower rank is seen sooner.
// This is NOT a medical triage tool. Staff always make the final call.
export const PRIORITIES = {
  urgent: {
    id: 'urgent', rank: 1, label: 'Urgent concern', tone: 'urgent',
    help: 'You feel something is serious. Tell clinic staff straight away.',
    rule: 'Seen first. Staff confirm every urgent flag in person.',
  },
  pregnant: {
    id: 'pregnant', rank: 2, label: 'Pregnant patient', tone: 'high',
    help: 'Pregnant women are seen ahead of standard visits.',
    rule: 'Seen after urgent cases.',
  },
  child: {
    id: 'child', rank: 3, label: 'Child', tone: 'high',
    help: 'A parent or guardian registers a young child.',
    rule: 'Seen after pregnant patients.',
  },
  elderly: {
    id: 'elderly', rank: 4, label: 'Elderly patient', tone: 'high',
    help: 'Older patients who find long waits hard.',
    rule: 'Seen after children.',
  },
  disability: {
    id: 'disability', rank: 5, label: 'Person with disability', tone: 'high',
    help: 'Anyone who finds waiting or moving around difficult.',
    rule: 'Seen after elderly patients.',
  },
  standard: {
    id: 'standard', rank: 6, label: 'Standard', tone: 'standard',
    help: 'A normal visit. First come, first served.',
    rule: 'First come, first served within the group.',
  },
};
export const PRIORITY_IDS = Object.keys(PRIORITIES).sort((a, b) => PRIORITIES[a].rank - PRIORITIES[b].rank);

// Fairness guard: after waiting this long, a patient moves up one priority
// step (never into "urgent"). Keeps standard visits from waiting forever.
export const FAIRNESS_AFTER_MIN = 60;

// Send the "your turn is near" notice when this many patients are ahead.
export const APPROACHING_AHEAD = 2;

// Tell patients to arrive this many minutes before their estimated turn.
export const ARRIVAL_BUFFER_MIN = 15;

export const STATUSES = {
  waiting: { id: 'waiting', label: 'Waiting' },
  called: { id: 'called', label: 'Called' },
  in_consultation: { id: 'in_consultation', label: 'In consultation' },
  completed: { id: 'completed', label: 'Completed' },
  skipped: { id: 'skipped', label: 'Skipped' },
  absent: { id: 'absent', label: 'Absent' },
};
export const ACTIVE_STATUSES = ['waiting', 'called', 'in_consultation'];
export const CLOSED_STATUSES = ['completed', 'skipped', 'absent'];

// Demo clinics. avgMin = average minutes per patient (editable estimate).
export const CLINICS = {
  sunrise: {
    id: 'sunrise', name: 'Sunrise Community Clinic', area: 'Eastside neighbourhood',
    hours: '8:00 to 17:00',
    services: {
      general: { avgMin: 12, staff: 2 },
      maternal: { avgMin: 18, staff: 1 },
      pharmacy: { avgMin: 6, staff: 1 },
    },
  },
  newdawn: {
    id: 'newdawn', name: 'New Dawn Primary Health Centre', area: 'Riverside district',
    hours: '7:30 to 16:30',
    services: {
      general: { avgMin: 15, staff: 2 },
      maternal: { avgMin: 20, staff: 1 },
      pharmacy: { avgMin: 8, staff: 1 },
    },
  },
  hopewell: {
    id: 'hopewell', name: 'Hopewell Clinic', area: 'Hilltop village',
    hours: '8:00 to 15:00',
    services: {
      general: { avgMin: 14, staff: 1 },
      maternal: { avgMin: 16, staff: 1 },
      pharmacy: { avgMin: 7, staff: 1 },
    },
  },
};
export const CLINIC_IDS = Object.keys(CLINICS);
export const DEFAULT_CLINIC = 'sunrise';

export const APP = {
  name: 'CareFlow',
  tagline: 'Less waiting. Better care.',
  support: 'CareFlow helps patients know when to arrive and helps clinics manage queues fairly, even with unreliable internet.',
  ussdCode: '*384*7#',
};
