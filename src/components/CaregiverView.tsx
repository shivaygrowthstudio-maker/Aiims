import React, { useState } from 'react';
import {
  AlertCircle,
  CalendarPlus,
  CheckCircle2,
  Download,
  ExternalLink,
  FileUp,
  MapPin,
  PhoneCall,
  Plus,
  ShieldAlert,
  Trash2,
  UserPlus,
} from 'lucide-react';
import {
  Appointment,
  CAREGIVER_TEAM,
  DietItem,
  Doctor,
  EmergencyContact,
  ExtractedMedicine,
  FamilyProfile,
  Medication,
  MedicationSlot,
  PATIENT_AVATAR,
  Prescription,
  SLOT_LABELS,
  SosAlert,
  formatDateHindi,
  formatTimeDisplay,
  getTodayISO,
  isDoseEscalated,
} from '../types/health';
import { useTodayISO } from '../hooks/useTodayISO';
import { SafeImage } from './SafeImage';
import { PrescriptionOcrPanel } from './PrescriptionOcrPanel';
import { SosSettingsPanel } from './SosSettingsPanel';
import { buildGoogleCalendarUrl, downloadAppointmentIcs } from '../lib/calendarSync';
import { useLanguage } from '../lib/i18n';

interface CaregiverViewProps {
  familyProfile: FamilyProfile | null;
  medications: Medication[];
  doctors: Doctor[];
  appointments: Appointment[];
  prescriptions: Prescription[];
  dietItems: DietItem[];
  sosAlerts: SosAlert[];
  seeding: boolean;
  onSeedStarter: () => Promise<void>;
  onToggleMedication: (med: Medication, taken: boolean) => Promise<void>;
  onAddMedication: (input: {
    name: string;
    hindiLabel: string;
    dose: string;
    slot: MedicationSlot;
    time: string;
    foodInstruction: string;
  }) => Promise<void>;
  onDeleteMedication: (id: string) => Promise<void>;
  onAddDoctor: (input: {
    name: string;
    specialty: string;
    phone: string;
    clinic: string;
    notes: string;
  }) => Promise<void>;
  onAddAppointment: (input: {
    doctorName: string;
    specialty: string;
    date: string;
    time: string;
    reason: string;
  }) => Promise<void>;
  onUpdateAppointmentStatus: (
    id: string,
    status: 'upcoming' | 'completed' | 'cancelled',
  ) => Promise<void>;
  onSavePendingPrescription: (input: {
    title: string;
    doctorName: string;
    notes: string;
    extractedMedicines: ExtractedMedicine[];
    dietRestrictions: string[];
  }) => Promise<void>;
  onUpdatePendingPrescription: (
    rxId: string,
    updates: {
      notes: string;
      extractedMedicines: ExtractedMedicine[];
      dietRestrictions: string[];
      reviewedByName: string;
    },
  ) => Promise<void>;
  onVerifyPrescription: (
    rx: Prescription,
    action: 'approved' | 'rejected',
    reviewerName: string,
  ) => Promise<void>;
  onAddDietItem: (label: string, type: 'recommended' | 'avoid') => Promise<void>;
  onUpdateSosStatus: (
    alert: SosAlert,
    status: 'acknowledged' | 'resolved',
    actorName: string,
  ) => Promise<void>;
  onUpdateProfile: (input: Partial<Omit<FamilyProfile, 'ownerId'>>) => Promise<void>;
  emergencyContacts: EmergencyContact[];
  onSaveEmergencyContacts: (next: EmergencyContact[]) => Promise<void>;
  requestedTab?: CaregiverTab;
}

export type CaregiverTab = 'overview' | 'meds' | 'ocr' | 'doctors' | 'diet' | 'settings' | 'sos';

export const CaregiverView: React.FC<CaregiverViewProps> = ({
  familyProfile,
  medications,
  doctors,
  appointments,
  prescriptions,
  dietItems,
  sosAlerts,
  seeding,
  onSeedStarter,
  onToggleMedication,
  onAddMedication,
  onDeleteMedication,
  onAddDoctor,
  onAddAppointment,
  onUpdateAppointmentStatus,
  onSavePendingPrescription,
  onUpdatePendingPrescription,
  onVerifyPrescription,
  onAddDietItem,
  onUpdateSosStatus,
  onUpdateProfile,
  emergencyContacts,
  onSaveEmergencyContacts,
  requestedTab,
}) => {
  const { t } = useLanguage();
  const [tab, setTab] = useState<CaregiverTab>(requestedTab || 'overview');

  React.useEffect(() => {
    if (requestedTab) setTab(requestedTab);
  }, [requestedTab]);
  const [activeReviewer, setActiveReviewer] = useState(CAREGIVER_TEAM[0].name);

  // Forms state
  const [medForm, setMedForm] = useState({
    name: '',
    hindiLabel: '',
    dose: '1 गोली',
    slot: 'morning' as MedicationSlot,
    time: '08:00',
    foodInstruction: 'नाश्ते के बाद',
  });
  const [showDocForm, setShowDocForm] = useState(false);
  const [docForm, setDocForm] = useState({
    name: '',
    specialty: '',
    phone: '',
    clinic: '',
    notes: '',
  });
  const [apptForm, setApptForm] = useState({
    doctorName: '',
    specialty: '',
    date: getTodayISO(),
    time: '10:30',
    reason: '',
  });
  const [dietLabel, setDietLabel] = useState('');
  const [dietType, setDietType] = useState<'recommended' | 'avoid'>('recommended');
  const [profileDraft, setProfileDraft] = useState<FamilyProfile | null>(null);
  const [profileSaved, setProfileSaved] = useState(false);

  const today = useTodayISO();
  const activeMeds = medications.filter((m) => m.active);
  const takenCount = activeMeds.filter((m) => m.takenTodayDate === today).length;
  const escalatedMeds = activeMeds.filter((m) => isDoseEscalated(m, today));
  const pendingRx = prescriptions.filter((p) => p.status === 'pending_verification');
  const activeSos = sosAlerts.filter((a) => a.status === 'active');

  const tabs: Array<{ id: CaregiverTab; label: string }> = [
    { id: 'overview', label: t('tabOverview') },
    { id: 'meds', label: `${t('tabMeds')} (${activeMeds.length})` },
    { id: 'ocr', label: `${t('tabOcr')} (${pendingRx.length})` },
    { id: 'doctors', label: t('tabDoctors') },
    { id: 'diet', label: t('tabDiet') },
    { id: 'settings', label: t('tabSettings') },
    { id: 'sos', label: `${t('tabSos')} (${activeSos.length})` },
  ];

  const handleCreateMed = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!medForm.name.trim()) return;
    await onAddMedication(medForm);
    setMedForm({
      name: '',
      hindiLabel: '',
      dose: '1 गोली',
      slot: 'morning',
      time: '08:00',
      foodInstruction: 'नाश्ते के बाद',
    });
  };

  const handleCreateDoctor = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!docForm.name.trim() || !docForm.specialty.trim()) return;
    await onAddDoctor(docForm);
    setDocForm({ name: '', specialty: '', phone: '', clinic: '', notes: '' });
    setShowDocForm(false);
  };

  const handleCreateAppt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!apptForm.doctorName.trim() || !apptForm.date) return;
    await onAddAppointment(apptForm);
    setApptForm({ doctorName: '', specialty: '', date: getTodayISO(), time: '10:30', reason: '' });
  };

  const handleCreateDiet = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dietLabel.trim()) return;
    await onAddDietItem(dietLabel, dietType);
    setDietLabel('');
  };

  const currentProfile = profileDraft || familyProfile;

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentProfile) return;
    await onUpdateProfile(currentProfile);
    setProfileSaved(true);
    setTimeout(() => setProfileSaved(false), 3000);
  };

  return (
    <div className="space-y-6">
      {/* Header + Live Active Reviewer */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="flex items-center gap-4">
          <SafeImage
            src={PATIENT_AVATAR}
            alt={familyProfile?.patientName || 'महाराज जी'}
            fallbackLabel="म"
            className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl object-cover object-top border border-slate-200 shrink-0"
          />
          <div>
            <p className="text-xs font-medium text-[#0F766E] mb-0.5">
              केयरगिवर एडमिन डैशबोर्ड · लाइव सिंक सक्रिय
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold text-[#112224]">
              {familyProfile?.patientName || 'महाराज जी'} की देखभाल
            </h1>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <label className="flex items-center gap-2 text-sm">
            <span className="text-[#4B6063] whitespace-nowrap">सक्रिय केयरगिवर:</span>
            <select
              value={activeReviewer}
              onChange={(e) => setActiveReviewer(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm font-semibold bg-white text-[#112224]"
            >
              {CAREGIVER_TEAM.map((m) => (
                <option key={m.id} value={m.name}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
        </div>
      </div>

      {/* Live Critical SOS Banner */}
      {activeSos.length > 0 && (
        <div className="rounded-2xl bg-red-50 border border-red-300 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-6 h-6 text-[#DC2626] shrink-0 mt-0.5" />
            <div>
              <h2 className="text-base font-bold text-[#991B1B]">
                सक्रिय आपातकालीन SOS अलर्ट ({activeSos.length})
              </h2>
              <p className="text-sm text-[#991B1B]/90 mt-0.5">
                {activeSos[0].locationText} · {activeSos[0].medicalSummary}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setTab('sos')}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#DC2626] hover:bg-[#991B1B] text-white text-sm font-semibold whitespace-nowrap shrink-0"
          >
            SOS विवरण देखें
          </button>
        </div>
      )}

      {/* Segmented Dashboard Navigation */}
      <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1 border-b border-slate-200">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-4 py-2.5 text-sm font-semibold rounded-t-xl whitespace-nowrap shrink-0 border-b-2 transition-colors ${
              tab === t.id
                ? 'border-[#0F766E] text-[#0F766E] bg-white'
                : 'border-transparent text-[#4B6063] hover:text-[#112224]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB: OVERVIEW */}
      {tab === 'overview' && (
        <div className="space-y-6">
          {/* 4-column flat KPI strip */}
          <div className="grid grid-cols-2 lg:grid-cols-4 bg-white border border-slate-200 rounded-2xl divide-y lg:divide-y-0 lg:divide-x divide-slate-200">
            <div className="p-5">
              <p className="text-xs text-[#4B6063]">आज की दवाइयाँ</p>
              <p className="text-3xl font-bold font-mono tabular-nums text-[#112224] mt-1">
                {takenCount}/{activeMeds.length}
              </p>
              <p className="text-xs text-[#15803D] mt-1">पूरी हो चुकीं</p>
            </div>
            <div className="p-5">
              <p className="text-xs text-[#4B6063]">मिस्ड डोज़ (30+ मि.)</p>
              <p
                className={`text-3xl font-bold font-mono tabular-nums mt-1 ${
                  escalatedMeds.length > 0 ? 'text-[#DC2626]' : 'text-[#112224]'
                }`}
              >
                {escalatedMeds.length}
              </p>
              <p className="text-xs text-[#4B6063] mt-1">एस्केलेशन अलर्ट</p>
            </div>
            <div className="p-5">
              <p className="text-xs text-[#4B6063]">वेरिफिकेशन लंबित</p>
              <p
                className={`text-3xl font-bold font-mono tabular-nums mt-1 ${
                  pendingRx.length > 0 ? 'text-[#B45309]' : 'text-[#112224]'
                }`}
              >
                {pendingRx.length}
              </p>
              <p className="text-xs text-[#4B6063] mt-1">AI प्रिस्क्रिप्शन</p>
            </div>
            <div className="p-5">
              <p className="text-xs text-[#4B6063]">सक्रिय SOS अलर्ट</p>
              <p
                className={`text-3xl font-bold font-mono tabular-nums mt-1 ${
                  activeSos.length > 0 ? 'text-[#DC2626]' : 'text-[#112224]'
                }`}
              >
                {activeSos.length}
              </p>
              <p className="text-xs text-[#4B6063] mt-1">इमरजेंसी स्थिति</p>
            </div>
          </div>

          {/* Direct Report & Prescription Upload (AI OCR) Card */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5">
              <div className="w-11 h-11 rounded-xl bg-[#EEF2F2] text-[#0F766E] flex items-center justify-center shrink-0">
                <FileUp className="w-5 h-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-[#112224]">
                  रिपोर्ट और प्रिस्क्रिप्शन अपलोड (AI OCR)
                </h2>
                <p className="text-sm text-[#4B6063] mt-0.5">
                  डॉक्टर की पर्ची या रिपोर्ट फोटो अपलोड करें, AI द्वारा निकाली गई दवाइयाँ एडिट करें और फिर लागू करें।
                  {pendingRx.length > 0 ? ` · ${pendingRx.length} जांच हेतु लंबित` : ''}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setTab('ocr')}
              className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-semibold whitespace-nowrap shrink-0 inline-flex items-center gap-2 transition-colors"
            >
              <FileUp className="w-4 h-4" />
              रिपोर्ट अपलोड व समीक्षा करें
            </button>
          </div>

          {activeMeds.length === 0 && (
            <div className="bg-white border border-slate-200 rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-[#112224]">
                  शुरुआती केयर प्लान तैयार करें
                </h2>
                <p className="text-sm text-[#4B6063] mt-0.5">
                  महाराज जी की नमूना बीपी/शुगर दवाइयाँ, डॉक्टर रिकॉर्ड और दैनिक डाइट एक क्लिक में जोड़ें ताकि लाइव टेस्टिंग तुरंत शुरू हो सके।
                </p>
              </div>
              <button
                type="button"
                onClick={() => void onSeedStarter()}
                disabled={seeding}
                className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white font-semibold whitespace-nowrap shrink-0 disabled:opacity-60"
              >
                {seeding ? 'जोड़ रहे हैं...' : 'प्रारंभिक सेटअप जोड़ें'}
              </button>
            </div>
          )}

          {/* Escalation Alerts */}
          {escalatedMeds.length > 0 && (
            <div className="bg-white border border-red-200 rounded-2xl p-6 space-y-3">
              <div className="flex items-center gap-2 text-[#DC2626] font-bold">
                <AlertCircle className="w-5 h-5" />
                <span>30 मिनट से अधिक देरी वाली दवाइयाँ (एस्केलेशन अलर्ट)</span>
              </div>
              <div className="divide-y divide-slate-100">
                {escalatedMeds.map((med) => (
                  <div
                    key={med.id}
                    className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <p className="font-semibold text-[#112224]">
                        {med.hindiLabel || med.name} · {med.dose}
                      </p>
                      <p className="text-xs text-[#4B6063] tabular-nums">
                        तय समय: {formatTimeDisplay(med.time)} · {med.foodInstruction}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => void onToggleMedication(med, true)}
                        className="min-h-[40px] px-4 py-1.5 rounded-lg bg-[#15803D] text-white text-sm font-semibold"
                      >
                        ली गई चिह्नित करें
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Caregiver Team Grid */}
          <div className="bg-white border border-slate-200 rounded-2xl p-6">
            <h2 className="text-lg font-bold text-[#112224] mb-4">
              नियुक्त केयरगिवर टीम (Ravi Vishnoi, Yash, Anuj, Gudiya)
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
              {CAREGIVER_TEAM.map((m) => (
                <div
                  key={m.id}
                  className="border border-slate-200 rounded-2xl p-4 flex flex-col justify-between gap-3"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-14 h-14 rounded-full overflow-hidden shrink-0 bg-[#EEF2F2]">
                      <SafeImage
                        src={m.avatar}
                        alt={m.name}
                        fallbackLabel={m.name}
                        className={`w-full h-full ${m.avatarClass || 'object-cover object-top'}`}
                      />
                    </div>
                    <div className="min-w-0">
                      <p className="font-bold text-[#112224] truncate">{m.name}</p>
                      <p className="text-xs text-[#0F766E] font-medium truncate">{m.role}</p>
                      <p className="text-xs text-[#4B6063] font-mono tabular-nums mt-0.5">
                        {m.phone || 'सेटिंग्स में नंबर जोड़ें'}
                      </p>
                    </div>
                  </div>
                  <p className="text-xs text-[#4B6063]">{m.responsibilities}</p>
                  {m.phone ? (
                    <a
                      href={`tel:${m.phone.replace(/\s+/g, '')}`}
                      className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#EEF2F2] hover:bg-slate-200 text-[#112224] text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <PhoneCall className="w-3.5 h-3.5 text-[#0F766E]" />
                      कॉल करें
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setTab('settings')}
                      className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#EEF2F2] hover:bg-slate-200 text-[#0F766E] text-xs font-semibold inline-flex items-center justify-center transition-colors"
                    >
                      नंबर सेटिंग्स खोलें
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB: MEDICATIONS */}
      {tab === 'meds' && (
        <div className="space-y-6">
          <form
            onSubmit={(e) => void handleCreateMed(e)}
            className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
          >
            <h2 className="text-lg font-bold text-[#112224]">+ नई दवाई जोड़ें</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                type="text"
                required
                placeholder="दवाई का नाम (उदा. Telmisartan 40mg)"
                value={medForm.name}
                onChange={(e) => setMedForm({ ...medForm, name: e.target.value })}
                className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
              <input
                type="text"
                placeholder="आसान हिंदी नाम (उदा. बीपी की गोली)"
                value={medForm.hindiLabel}
                onChange={(e) => setMedForm({ ...medForm, hindiLabel: e.target.value })}
                className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
              <input
                type="text"
                required
                placeholder="डोज़ (उदा. 1 गोली)"
                value={medForm.dose}
                onChange={(e) => setMedForm({ ...medForm, dose: e.target.value })}
                className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
              <select
                value={medForm.slot}
                onChange={(e) =>
                  setMedForm({ ...medForm, slot: e.target.value as MedicationSlot })
                }
                className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white"
              >
                <option value="morning">सुबह</option>
                <option value="afternoon">दोपहर</option>
                <option value="evening">शाम</option>
                <option value="night">रात</option>
              </select>
              <input
                type="time"
                required
                value={medForm.time}
                onChange={(e) => setMedForm({ ...medForm, time: e.target.value })}
                className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono"
              />
              <input
                type="text"
                placeholder="निर्देश (उदा. नाश्ते के बाद)"
                value={medForm.foodInstruction}
                onChange={(e) => setMedForm({ ...medForm, foodInstruction: e.target.value })}
                className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>
            <button
              type="submit"
              className="min-h-[44px] px-5 py-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-semibold inline-flex items-center gap-2"
            >
              <Plus className="w-4 h-4" />
              दवाई सूची में सेव करें
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-2xl overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[640px]">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-[#4B6063]">
                  <th className="py-3.5 px-5">दवाई</th>
                  <th className="py-3.5 px-4">समय</th>
                  <th className="py-3.5 px-4">डोज़ व निर्देश</th>
                  <th className="py-3.5 px-4">आज की स्थिति</th>
                  <th className="py-3.5 px-5 text-right">कार्रवाई</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {medications.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-[#4B6063]">
                      अभी कोई दवाई नहीं है। ऊपर फॉर्म से जोड़ें।
                    </td>
                  </tr>
                ) : (
                  medications.map((med) => {
                    const taken = med.takenTodayDate === today;
                    const overdue = isDoseEscalated(med, today);
                    return (
                      <tr key={med.id} className="hover:bg-[#F6F8F8]">
                        <td className="py-3.5 px-5">
                          <div className="font-semibold text-[#112224]">
                            {med.hindiLabel || med.name}
                          </div>
                          <div className="text-xs text-[#4B6063]">{med.name}</div>
                        </td>
                        <td className="py-3.5 px-4 font-mono tabular-nums text-[#112224]">
                          {SLOT_LABELS[med.slot]} · {med.time}
                        </td>
                        <td className="py-3.5 px-4 text-[#4B6063]">
                          {med.dose} · {med.foodInstruction}
                        </td>
                        <td className="py-3.5 px-4 font-medium">
                          {taken ? (
                            <span className="text-[#15803D]">
                              ली गई ({med.takenAtText || 'आज'})
                            </span>
                          ) : overdue ? (
                            <span className="text-[#DC2626]">मिस्ड अलर्ट (30+ मि.)</span>
                          ) : (
                            <span className="text-[#B45309]">बाकी है</span>
                          )}
                        </td>
                        <td className="py-3.5 px-5 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => void onToggleMedication(med, !taken)}
                              className="px-3 py-1.5 rounded-lg bg-[#EEF2F2] hover:bg-slate-200 text-xs font-semibold text-[#112224]"
                            >
                              {taken ? 'पूर्ववत करें' : 'ली गई चिह्नित करें'}
                            </button>
                            <button
                              type="button"
                              onClick={() => void onDeleteMedication(med.id)}
                              aria-label="दवाई हटाएं"
                              className="p-2 rounded-lg text-[#4B6063] hover:text-[#DC2626] hover:bg-red-50"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB: AI PRESCRIPTION OCR */}
      {tab === 'ocr' && (
        <PrescriptionOcrPanel
          prescriptions={prescriptions}
          reviewerName={activeReviewer}
          onReviewerChange={setActiveReviewer}
          onSavePending={onSavePendingPrescription}
          onUpdatePending={onUpdatePendingPrescription}
          onVerify={onVerifyPrescription}
        />
      )}

      {/* TAB: DOCTORS & APPOINTMENTS */}
      {tab === 'doctors' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-lg font-bold text-[#112224]">डॉक्टर डायरेक्टरी</h2>
              <button
                type="button"
                onClick={() => setShowDocForm((v) => !v)}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-semibold inline-flex items-center gap-1.5"
              >
                <UserPlus className="w-4 h-4" />+ नया डॉक्टर जोड़ें
              </button>
            </div>

            {showDocForm && (
              <form
                onSubmit={(e) => void handleCreateDoctor(e)}
                className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 pb-4 border-b border-slate-200"
              >
                <input
                  type="text"
                  required
                  placeholder="डॉक्टर का नाम"
                  value={docForm.name}
                  onChange={(e) => setDocForm({ ...docForm, name: e.target.value })}
                  className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
                <input
                  type="text"
                  required
                  placeholder="विशेषज्ञता (उदा. हृदय रोग)"
                  value={docForm.specialty}
                  onChange={(e) => setDocForm({ ...docForm, specialty: e.target.value })}
                  className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
                <input
                  type="text"
                  placeholder="फोन नंबर"
                  value={docForm.phone}
                  onChange={(e) => setDocForm({ ...docForm, phone: e.target.value })}
                  className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
                <input
                  type="text"
                  placeholder="अस्पताल / क्लिनिक पता"
                  value={docForm.clinic}
                  onChange={(e) => setDocForm({ ...docForm, clinic: e.target.value })}
                  className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
                <input
                  type="text"
                  placeholder="अतिरिक्त नोट"
                  value={docForm.notes}
                  onChange={(e) => setDocForm({ ...docForm, notes: e.target.value })}
                  className="sm:col-span-2 rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
                <div>
                  <button
                    type="submit"
                    className="min-h-[44px] px-5 py-2 rounded-xl bg-[#0F766E] text-white text-sm font-semibold"
                  >
                    डॉक्टर सेव करें
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {doctors.length === 0 ? (
                <p className="text-sm text-[#4B6063]">अभी कोई डॉक्टर जोड़ा नहीं गया है।</p>
              ) : (
                doctors.map((d) => (
                  <div key={d.id} className="border border-slate-200 rounded-xl p-4 space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="font-bold text-[#112224]">{d.name}</p>
                        <p className="text-xs text-[#0F766E] font-medium">{d.specialty}</p>
                      </div>
                      {d.phone && (
                        <a
                          href={`tel:${d.phone.replace(/\s+/g, '')}`}
                          className="p-2 rounded-lg bg-[#EEF2F2] text-[#0F766E]"
                          aria-label={`${d.name} को कॉल करें`}
                        >
                          <PhoneCall className="w-4 h-4" />
                        </a>
                      )}
                    </div>
                    {d.clinic && <p className="text-xs text-[#4B6063]">{d.clinic}</p>}
                    {d.phone && (
                      <p className="text-xs font-mono tabular-nums text-[#4B6063]">{d.phone}</p>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <h2 className="text-lg font-bold text-[#112224]">नया अपॉइंटमेंट तय करें</h2>
            <form
              onSubmit={(e) => void handleCreateAppt(e)}
              className="grid grid-cols-1 sm:grid-cols-4 gap-3"
            >
              <input
                type="text"
                required
                placeholder="डॉक्टर का नाम"
                value={apptForm.doctorName}
                onChange={(e) => setApptForm({ ...apptForm, doctorName: e.target.value })}
                className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
              <input
                type="date"
                required
                value={apptForm.date}
                onChange={(e) => setApptForm({ ...apptForm, date: e.target.value })}
                className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono"
              />
              <input
                type="time"
                required
                value={apptForm.time}
                onChange={(e) => setApptForm({ ...apptForm, time: e.target.value })}
                className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono"
              />
              <input
                type="text"
                placeholder="कारण (उदा. बीपी जांच)"
                value={apptForm.reason}
                onChange={(e) => setApptForm({ ...apptForm, reason: e.target.value })}
                className="rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
              <div className="sm:col-span-4">
                <button
                  type="submit"
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-[#0F766E] text-white text-sm font-semibold inline-flex items-center gap-2"
                >
                  <CalendarPlus className="w-4 h-4" />
                  अपॉइंटमेंट जोड़ें
                </button>
              </div>
            </form>

            <div className="divide-y divide-slate-100 pt-2">
              {appointments.map((a) => (
                <div
                  key={a.id}
                  className="py-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3 text-sm"
                >
                  <div>
                    <span className="font-semibold text-[#112224]">{a.doctorName}</span>
                    <span className="text-[#4B6063]"> · {a.reason}</span>
                    <div className="text-xs text-[#4B6063] font-mono tabular-nums mt-0.5">
                      {formatDateHindi(a.date)} · {formatTimeDisplay(a.time)}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`text-xs font-medium ${
                        a.status === 'completed'
                          ? 'text-[#15803D]'
                          : a.status === 'cancelled'
                            ? 'text-[#991B1B]'
                            : 'text-[#0F766E]'
                      }`}
                    >
                      {a.status === 'upcoming'
                        ? 'आगामी'
                        : a.status === 'completed'
                          ? 'पूर्ण'
                          : 'रद्द'}
                    </span>
                    {a.status === 'upcoming' && (
                      <>
                        <a
                          href={buildGoogleCalendarUrl(a, familyProfile?.patientName)}
                          target="_blank"
                          rel="noreferrer"
                          className="min-h-[36px] px-3 py-1 rounded-lg bg-[#EEF2F2] hover:bg-slate-200 text-xs font-semibold text-[#0F766E] inline-flex items-center gap-1 whitespace-nowrap"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          {t('addToGoogleCal')}
                        </a>
                        <button
                          type="button"
                          onClick={() => downloadAppointmentIcs(a, familyProfile?.patientName)}
                          className="min-h-[36px] px-3 py-1 rounded-lg bg-[#EEF2F2] hover:bg-slate-200 text-xs font-semibold text-[#112224] inline-flex items-center gap-1 whitespace-nowrap"
                        >
                          <Download className="w-3.5 h-3.5" />
                          {t('downloadIcs')}
                        </button>
                        <button
                          type="button"
                          onClick={() => void onUpdateAppointmentStatus(a.id, 'completed')}
                          className="min-h-[36px] px-3 py-1 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-[#112224] whitespace-nowrap"
                        >
                          पूर्ण चिह्नित करें
                        </button>
                      </>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB: DIET & PATIENT PROFILE */}
      {tab === 'diet' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <h2 className="text-lg font-bold text-[#112224]">डाइट ट्रैकिंग नियम</h2>
            <form onSubmit={(e) => void handleCreateDiet(e)} className="space-y-3">
              <input
                type="text"
                required
                placeholder="नया डाइट निर्देश लिखें (उदा. मीठा बंद करें)"
                value={dietLabel}
                onChange={(e) => setDietLabel(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
              <div className="flex flex-wrap items-center gap-3">
                <select
                  value={dietType}
                  onChange={(e) => setDietType(e.target.value as 'recommended' | 'avoid')}
                  className="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="recommended">लें (ज़रूरी)</option>
                  <option value="avoid">परहेज़ करें</option>
                </select>
                <button
                  type="submit"
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0F766E] text-white text-sm font-semibold"
                >
                  जोड़ें
                </button>
              </div>
            </form>
            <div className="divide-y divide-slate-100">
              {dietItems.map((item) => {
                const st = item.statusDate === today ? item.todayStatus : 'pending';
                return (
                  <div key={item.id} className="py-3 flex items-center justify-between gap-2 text-sm">
                    <div>
                      <p className="font-medium text-[#112224]">{item.label}</p>
                      <p className="text-xs text-[#4B6063]">
                        {item.type === 'avoid' ? 'परहेज़ करें' : 'लें'}
                      </p>
                    </div>
                    <span
                      className={`text-xs font-semibold ${
                        st === 'yes'
                          ? 'text-[#15803D]'
                          : st === 'no'
                            ? 'text-[#DC2626]'
                            : 'text-[#4B6063]'
                      }`}
                    >
                      {st === 'yes' ? 'हाँ' : st === 'no' ? 'नहीं' : 'बाकी'}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <form
            onSubmit={(e) => void handleSaveProfile(e)}
            className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4"
          >
            <h2 className="text-lg font-bold text-[#112224]">
              पेशेंट मेडिकल प्रोफ़ाइल (SOS में भेजी जाती है)
            </h2>
            {currentProfile && (
              <div className="space-y-3">
                <label className="block">
                  <span className="text-xs font-medium text-[#4B6063]">रोगी का नाम</span>
                  <input
                    type="text"
                    value={currentProfile.patientName}
                    onChange={(e) =>
                      setProfileDraft({ ...currentProfile, patientName: e.target.value })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </label>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="text-xs font-medium text-[#4B6063]">उम्र</span>
                    <input
                      type="text"
                      value={currentProfile.patientAge || ''}
                      onChange={(e) =>
                        setProfileDraft({ ...currentProfile, patientAge: e.target.value })
                      }
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                    />
                  </label>
                  <label className="block">
                    <span className="text-xs font-medium text-[#4B6063]">ब्लड ग्रुप</span>
                    <input
                      type="text"
                      value={currentProfile.bloodGroup}
                      onChange={(e) =>
                        setProfileDraft({ ...currentProfile, bloodGroup: e.target.value })
                      }
                      className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono"
                    />
                  </label>
                </div>
                <label className="block">
                  <span className="text-xs font-medium text-[#4B6063]">बीमारियाँ / स्थितियाँ</span>
                  <input
                    type="text"
                    value={currentProfile.conditions}
                    onChange={(e) =>
                      setProfileDraft({ ...currentProfile, conditions: e.target.value })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-[#4B6063]">एलर्जी</span>
                  <input
                    type="text"
                    value={currentProfile.allergies}
                    onChange={(e) =>
                      setProfileDraft({ ...currentProfile, allergies: e.target.value })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </label>
                <label className="block">
                  <span className="text-xs font-medium text-[#4B6063]">
                    घर का पता (GPS अनुपलब्ध होने पर काम आएगा)
                  </span>
                  <input
                    type="text"
                    value={currentProfile.address || ''}
                    onChange={(e) =>
                      setProfileDraft({ ...currentProfile, address: e.target.value })
                    }
                    className="mt-1 w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </label>
                <div className="flex items-center gap-3 pt-1">
                  <button
                    type="submit"
                    className="min-h-[44px] px-5 py-2 rounded-xl bg-[#0F766E] text-white text-sm font-semibold"
                  >
                    प्रोफ़ाइल सुरक्षित करें
                  </button>
                  {profileSaved && (
                    <span className="text-sm text-[#15803D] inline-flex items-center gap-1">
                      <CheckCircle2 className="w-4 h-4" /> सेव हो गया
                    </span>
                  )}
                </div>
              </div>
            )}
          </form>
        </div>
      )}

      {/* TAB: SOS & ENCRYPTED NUMBER SETTINGS */}
      {tab === 'settings' && (
        <SosSettingsPanel
          contacts={emergencyContacts}
          onSaveContacts={onSaveEmergencyContacts}
        />
      )}

      {/* TAB: SOS ALERTS */}
      {tab === 'sos' && (
        <div className="space-y-4">
          <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
            <h2 className="text-lg font-bold text-[#112224]">लाइव SOS अलर्ट इतिहास</h2>
            {sosAlerts.length === 0 ? (
              <p className="text-sm text-[#4B6063] py-4">
                अभी तक कोई आपातकालीन SOS अलर्ट दर्ज नहीं हुआ है।
              </p>
            ) : (
              <div className="space-y-3">
                {sosAlerts.map((alert) => (
                  <div
                    key={alert.id}
                    className={`rounded-2xl border p-5 space-y-2 ${
                      alert.status === 'active'
                        ? 'border-red-300 bg-red-50/50'
                        : alert.status === 'acknowledged'
                          ? 'border-amber-200 bg-amber-50/40'
                          : 'border-slate-200 bg-[#F6F8F8]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span
                        className={`text-sm font-bold ${
                          alert.status === 'active'
                            ? 'text-[#DC2626]'
                            : alert.status === 'acknowledged'
                              ? 'text-[#B45309]'
                              : 'text-[#15803D]'
                        }`}
                      >
                        {alert.status === 'active'
                          ? 'सक्रिय अलर्ट'
                          : alert.status === 'acknowledged'
                            ? 'केयरगिवर ने देख लिया'
                            : 'हल हो गया'}
                        {' · '}
                        {alert.triggerSource === 'voice' ? 'वॉइस ट्रिगर' : 'SOS बटन'}
                      </span>
                      {alert.acknowledgedByName && (
                        <span className="text-xs text-[#4B6063]">
                          अपडेट: {alert.acknowledgedByName}
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-[#112224]">{alert.medicalSummary}</p>
                    <div className="flex items-center gap-2 text-xs text-[#4B6063]">
                      <MapPin className="w-3.5 h-3.5 text-[#DC2626]" />
                      <span>{alert.locationText}</span>
                      {alert.mapsUrl && (
                        <a
                          href={alert.mapsUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="text-[#0F766E] font-semibold underline ml-1"
                        >
                          मैप खोलें
                        </a>
                      )}
                    </div>
                    {alert.status !== 'resolved' && (
                      <div className="flex flex-wrap gap-2 pt-2">
                        {alert.status === 'active' && (
                          <button
                            type="button"
                            onClick={() =>
                              void onUpdateSosStatus(alert, 'acknowledged', activeReviewer)
                            }
                            className="min-h-[40px] px-4 py-1.5 rounded-xl bg-[#B45309] text-white text-xs font-semibold"
                          >
                            स्वीकार करें ({activeReviewer})
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void onUpdateSosStatus(alert, 'resolved', activeReviewer)}
                          className="min-h-[40px] px-4 py-1.5 rounded-xl bg-[#15803D] text-white text-xs font-semibold"
                        >
                          सुरक्षित / हल हो गया चिह्नित करें
                        </button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
