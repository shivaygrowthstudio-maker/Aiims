export type AppMode = 'patient' | 'caregiver';
export type MedicationSlot = 'morning' | 'afternoon' | 'evening' | 'night';
export type PrescriptionStatus = 'pending_verification' | 'approved' | 'rejected';
export type SosStatus = 'active' | 'acknowledged' | 'resolved';

export interface UserProfile {
  uid: string;
  displayName: string;
  email?: string;
  familyId: string;
  role: 'owner' | 'caregiver' | 'patient';
}

export interface FamilyProfile {
  ownerId: string;
  patientName: string;
  patientAge?: string;
  bloodGroup: string;
  conditions: string;
  allergies: string;
  address?: string;
  emergencyContactsEncrypted?: string;
}

export interface Medication {
  id: string;
  familyId: string;
  name: string;
  hindiLabel?: string;
  dose: string;
  slot: MedicationSlot;
  time: string; // HH:MM
  foodInstruction: string;
  active: boolean;
  takenTodayDate: string; // YYYY-MM-DD
  takenAtText?: string;
  createdBy: string;
}

export interface Doctor {
  id: string;
  familyId: string;
  name: string;
  specialty: string;
  phone: string;
  clinic: string;
  notes?: string;
  createdBy: string;
}

export interface Appointment {
  id: string;
  familyId: string;
  doctorName: string;
  specialty?: string;
  date: string; // YYYY-MM-DD
  time: string; // HH:MM
  reason: string;
  status: 'upcoming' | 'completed' | 'cancelled';
  createdBy: string;
}

export interface ExtractedMedicine {
  name: string;
  hindiLabel: string;
  dose: string;
  slot: MedicationSlot;
  time: string;
  foodInstruction: string;
}

export interface Prescription {
  id: string;
  familyId: string;
  title: string;
  doctorName?: string;
  notes?: string;
  status: PrescriptionStatus;
  extractedMedicines: ExtractedMedicine[];
  dietRestrictions: string[];
  uploadedBy: string;
  reviewedByName?: string;
}

export interface DietItem {
  id: string;
  familyId: string;
  label: string;
  type: 'recommended' | 'avoid';
  todayStatus: 'pending' | 'yes' | 'no';
  statusDate: string; // YYYY-MM-DD
  createdBy: string;
}

export interface SosAlert {
  id: string;
  familyId: string;
  triggeredBy: string;
  triggerSource: 'button' | 'voice';
  status: SosStatus;
  locationText: string;
  mapsUrl?: string;
  medicalSummary: string;
  note?: string;
  acknowledgedByName?: string;
  createdAt?: { seconds: number } | null;
}

export interface EmergencyContact {
  id: string;
  name: string;
  hindiRole: string;
  phone: string;
  dial: string;
  priority: 'critical' | 'family';
}

export interface CaregiverMember {
  id: string;
  name: string;
  role: string;
  phone: string;
  avatar: string;
  avatarClass?: string;
  responsibilities: string;
}

const APP_BASE = import.meta.env.BASE_URL || '/';
export function resolveAsset(path: string): string {
  if (/^(https?:|data:|blob:)/.test(path)) return path;
  const clean = path.replace(/^\/+/, '');
  return `${APP_BASE.replace(/\/?$/, '/')}${clean}`;
}

export const CAREGIVER_TEAM: CaregiverMember[] = [
  {
    id: 'ravi',
    name: 'Ravi Vishnoi',
    role: 'मुख्य केयरगिवर (Primary Admin)',
    phone: '+91 9897676469',
    avatar: resolveAsset('assets/aistudio/IMG_20251024_114650_bf562528.jpg'),
    avatarClass: 'object-cover [transform:scale(1.45)_translate(-8%,6%)]',
    responsibilities: 'SOS अलर्ट, दवाई वेरिफिकेशन व डॉक्टर समन्वय',
  },
  {
    id: 'yash',
    name: 'Yash',
    role: 'केयरगिवर टीम सदस्य',
    phone: '+91 6397610587',
    avatar: resolveAsset('assets/aistudio/IMG_20251023_111740_aa6a1168.jpg'),
    avatarClass: 'object-cover [transform:scale(1.65)_translate(-19%,12%)]',
    responsibilities: 'मिस्ड डोज़ फॉलो-अप व प्रिस्क्रिप्शन जांच',
  },
  {
    id: 'anuj',
    name: 'Anuj',
    role: 'केयरगिवर टीम सदस्य',
    phone: '+91 9259638078',
    avatar: resolveAsset('src/assets/images/caregiver_anuj_avatar_1797757147925.jpg'),
    responsibilities: 'आपातकालीन सहायता, दवा व स्वास्थ्य देखभाल सहयोग',
  },
  {
    id: 'gudiya',
    name: 'Gudiya',
    role: 'केयरगिवर टीम सदस्य',
    phone: '+91 9027792144',
    avatar: resolveAsset('src/assets/images/caregiver_gudiya_avatar_1797651843439.jpg'),
    responsibilities: 'डाइट ट्रैकिंग, अपॉइंटमेंट व दैनिक देखभाल',
  },
];

export const PATIENT_AVATAR = resolveAsset('assets/aistudio/IMG_20261219_095747_1e10fe8e.jpg');
export const HERO_IMAGE = resolveAsset('src/assets/images/aiims_hospital_hero_1797758121875.jpg');

export const SLOT_LABELS: Record<MedicationSlot, string> = {
  morning: 'सुबह',
  afternoon: 'दोपहर',
  evening: 'शाम',
  night: 'रात',
};

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentMinutes(): number {
  const now = new Date();
  return now.getHours() * 60 + now.getMinutes();
}

export function parseTimeToMinutes(timeStr: string): number {
  const [h, m] = timeStr.split(':').map((n) => Number(n));
  if (Number.isNaN(h) || Number.isNaN(m)) return 0;
  return h * 60 + m;
}

export function isDoseEscalated(med: Medication, today: string): boolean {
  if (!med.active || med.takenTodayDate === today) return false;
  const scheduled = parseTimeToMinutes(med.time);
  const nowMins = getCurrentMinutes();
  return nowMins - scheduled >= 30;
}

export function formatTimeDisplay(timeStr: string): string {
  const [hRaw, mRaw] = timeStr.split(':').map(Number);
  if (Number.isNaN(hRaw) || Number.isNaN(mRaw)) return timeStr;
  const period = hRaw >= 12 ? 'शाम/दोप.' : 'सुबह';
  const h12 = hRaw % 12 === 0 ? 12 : hRaw % 12;
  return `${String(h12).padStart(2, '0')}:${String(mRaw).padStart(2, '0')} ${period}`;
}

export function formatDateHindi(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('hi-IN', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function formatTimeNowHindi(): string {
  return new Date().toLocaleTimeString('hi-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
}
