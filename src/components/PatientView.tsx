import React from 'react';
import {
  CheckCircle2,
  Volume2,
  PhoneCall,
  CalendarClock,
  AlertCircle,
  Utensils,
  Check,
  X,
  RotateCcw,
  Download,
  ExternalLink,
  FileUp,
  Loader2,
  AlertTriangle,
} from 'lucide-react';
import { buildGoogleCalendarUrl, downloadAppointmentIcs } from '../lib/calendarSync';
import { useLanguage } from '../lib/i18n';
import {
  Appointment,
  CAREGIVER_TEAM,
  DietItem,
  Doctor,
  EmergencyContact,
  ExtractedMedicine,
  FamilyProfile,
  Medication,
  PATIENT_AVATAR,
  SLOT_LABELS,
  formatDateHindi,
  formatTimeDisplay,
  isDoseEscalated,
} from '../types/health';
import { useTodayISO } from '../hooks/useTodayISO';
import { SafeImage } from './SafeImage';
import { VoiceCompanion } from './VoiceCompanion';
import { GoogleAssistantGuide } from './GoogleAssistantGuide';
import { speakHindi } from '../lib/voiceAudio';

interface PatientViewProps {
  familyProfile: FamilyProfile | null;
  medications: Medication[];
  appointments: Appointment[];
  doctors: Doctor[];
  dietItems: DietItem[];
  emergencyContacts: EmergencyContact[];
  pendingRxCount: number;
  onSavePendingPrescription: (input: {
    title: string;
    doctorName: string;
    notes: string;
    extractedMedicines: ExtractedMedicine[];
    dietRestrictions: string[];
  }) => Promise<void>;
  onOpenCaregiverOcr: () => void;
  onToggleMedication: (med: Medication, taken: boolean) => Promise<void>;
  onSetDietStatus: (item: DietItem, status: 'yes' | 'no') => Promise<void>;
  onTriggerSosVoice: () => void;
  onSeedStarter: () => Promise<void>;
  seeding: boolean;
}

export const PatientView: React.FC<PatientViewProps> = ({
  familyProfile,
  medications,
  appointments,
  doctors,
  dietItems,
  emergencyContacts,
  pendingRxCount,
  onSavePendingPrescription,
  onOpenCaregiverOcr,
  onToggleMedication,
  onSetDietStatus,
  onTriggerSosVoice,
  onSeedStarter,
  seeding,
}) => {
  const { t } = useLanguage();
  const uploadRef = React.useRef<HTMLInputElement | null>(null);
  const [uploadingRx, setUploadingRx] = React.useState(false);
  const [uploadMsg, setUploadMsg] = React.useState<string | null>(null);
  const [uploadErr, setUploadErr] = React.useState<string | null>(null);
  const today = useTodayISO();

  const handleQuickUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadMsg(null);
    setUploadErr(null);

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setUploadErr('कृपया केवल JPG, PNG या WebP फोटो चुनें।');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setUploadErr('फोटो का आकार 6MB से कम रखें।');
      return;
    }

    setUploadingRx(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('फोटो पढ़ी नहीं जा सकी।'));
        reader.readAsDataURL(file);
      });
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 25000);
      let res: Response;
      try {
        res = await fetch('/api/prescription/ocr', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({ imageBase64: base64, mimeType: file.type }),
        });
      } finally {
        window.clearTimeout(timeoutId);
      }
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error(
          'AI रिपोर्ट पढ़ना केवल लाइव सर्वर लिंक पर उपलब्ध है। कृपया केयरगिवर पैनल से मैनुअली दवाई जोड़ें।',
        );
      }
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'AI रिपोर्ट पढ़ नहीं सका।');
      }
      await onSavePendingPrescription({
        title: data.title || file.name,
        doctorName: data.doctorName || '',
        notes: data.notes || '',
        extractedMedicines: Array.isArray(data.extractedMedicines) ? data.extractedMedicines : [],
        dietRestrictions: Array.isArray(data.dietRestrictions) ? data.dietRestrictions : [],
      });
      setUploadMsg(
        'रिपोर्ट / प्रिस्क्रिप्शन सफलतापूर्वक पढ़कर Ravi Vishnoi, Yash, Anuj व Gudiya के वेरिफिकेशन के लिए भेज दिया गया है।',
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setUploadErr('नेटवर्क धीमा होने से समय समाप्त हो गया। कृपया दोबारा प्रयास करें।');
      } else {
        setUploadErr(err instanceof Error ? err.message : 'अपलोड के दौरान समस्या आई।');
      }
    } finally {
      setUploadingRx(false);
      if (uploadRef.current) uploadRef.current.value = '';
    }
  };
  const activeMeds = medications.filter((m) => m.active);
  const takenCount = activeMeds.filter((m) => m.takenTodayDate === today).length;
  const upcomingAppt = appointments.find((a) => a.status === 'upcoming');

  const announceMed = async (med: Medication) => {
    const text = `नमस्ते जी, यह आपकी ${SLOT_LABELS[med.slot]} की दवाई है: ${
      med.hindiLabel || med.name
    }, मात्रा ${med.dose}, ${med.foodInstruction}। दवाई लेने के बाद बड़ा हरा बटन दबा दें।`;
    await speakHindi(text);
  };

  return (
    <div className="space-y-8">
      {/* Warm Patient Hero */}
      <section className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="flex items-center gap-5">
            <SafeImage
              src={PATIENT_AVATAR}
              alt={familyProfile?.patientName || 'महाराज जी'}
              fallbackLabel="म"
              className="w-20 h-20 sm:w-24 sm:h-24 rounded-2xl object-cover object-top border border-slate-200 shrink-0"
            />
            <div>
              <p className="text-sm font-medium text-[#0F766E] mb-1">
                {formatDateHindi(today)} · पेशेंट मोड (बड़े बटन)
              </p>
              <h1 className="text-2xl sm:text-4xl font-bold text-[#112224] tracking-tight">
                नमस्ते, {familyProfile?.patientName || 'महाराज जी'}
              </h1>
              <p className="text-base text-[#4B6063] mt-1.5 tabular-nums">
                ब्लड ग्रुप: {familyProfile?.bloodGroup || 'B+'} · आज ली गई दवाइयाँ: {takenCount}/
                {activeMeds.length}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onTriggerSosVoice}
            className="min-h-[60px] px-6 py-3 rounded-2xl bg-[#DC2626] hover:bg-[#991B1B] text-white font-bold text-lg whitespace-nowrap shrink-0 transition-colors"
          >
            आपातकालीन SOS दबाएं
          </button>
        </div>
      </section>

      {/* Live Voice Companion */}
      <VoiceCompanion
        familyProfile={familyProfile}
        medications={medications}
        appointments={appointments}
        doctors={doctors}
        dietItems={dietItems}
        emergencyContacts={emergencyContacts}
        onEmergencyVoiceTrigger={onTriggerSosVoice}
      />

      {/* Today's Medications — Big Accessible Cards */}
      <section aria-label="आज की दवाइयाँ" className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold text-[#112224]">आज की दवाइयाँ</h2>
            <p className="text-base text-[#4B6063]">
              दवाई लेने के बाद बड़ा हरा बटन दबा दें
            </p>
          </div>
          <span className="text-base font-mono tabular-nums font-semibold text-[#0F766E]">
            {takenCount} / {activeMeds.length} पूरी
          </span>
        </div>

        {activeMeds.length === 0 ? (
          <div className="bg-white border border-slate-200 rounded-3xl p-8 text-center">
            <p className="text-lg text-[#4B6063] mb-4">
              अभी कोई दवाई सूची में नहीं जोड़ी गई है। केयरगिवर डैशबोर्ड से जोड़ें या प्रारंभिक सेटअप शुरू करें।
            </p>
            <button
              type="button"
              onClick={() => void onSeedStarter()}
              disabled={seeding}
              className="min-h-[52px] px-6 py-3 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white font-semibold transition-colors disabled:opacity-60"
            >
              {seeding ? 'लोड हो रहा है...' : 'प्रारंभिक दवाई व डाइट योजना जोड़ें'}
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {activeMeds.map((med) => {
              const taken = med.takenTodayDate === today;
              const overdue = isDoseEscalated(med, today);

              return (
                <article
                  key={med.id}
                  className={`rounded-3xl border p-6 flex flex-col justify-between gap-5 ${
                    taken
                      ? 'bg-emerald-50/50 border-emerald-200'
                      : overdue
                        ? 'bg-red-50/60 border-red-300'
                        : 'bg-white border-slate-200'
                  }`}
                >
                  <div>
                    <div className="flex items-start justify-between gap-3 mb-2">
                      <span className="text-sm font-medium text-[#4B6063] tabular-nums">
                        {SLOT_LABELS[med.slot]} · {formatTimeDisplay(med.time)}
                      </span>
                      {taken ? (
                        <span className="text-sm font-semibold text-[#15803D] inline-flex items-center gap-1">
                          <CheckCircle2 className="w-4 h-4" />
                          ले ली गई
                        </span>
                      ) : overdue ? (
                        <span className="text-sm font-semibold text-[#DC2626] inline-flex items-center gap-1">
                          <AlertCircle className="w-4 h-4" />
                          30+ मि. देरी
                        </span>
                      ) : (
                        <span className="text-sm font-medium text-[#B45309]">बाकी है</span>
                      )}
                    </div>

                    <h3 className="text-2xl font-bold text-[#112224]">
                      {med.hindiLabel || med.name}
                    </h3>
                    <p className="text-base text-[#4B6063] mt-1">
                      {med.name} · {med.dose} · {med.foodInstruction}
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3">
                    {taken ? (
                      <button
                        type="button"
                        onClick={() => void onToggleMedication(med, false)}
                        className="flex-1 min-h-[58px] px-5 py-3 rounded-2xl bg-white border border-emerald-300 text-[#15803D] font-bold text-base inline-flex items-center justify-center gap-2 hover:bg-emerald-50 transition-colors"
                      >
                        <RotateCcw className="w-5 h-5" />
                        बदलें ({med.takenAtText || 'आज ली गई'})
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void onToggleMedication(med, true)}
                        className="flex-1 min-h-[62px] px-6 py-3 rounded-2xl bg-[#15803D] hover:bg-green-800 text-white font-bold text-xl inline-flex items-center justify-center gap-2.5 transition-colors"
                      >
                        <CheckCircle2 className="w-6 h-6" />
                        हाँ, दवाई ले ली
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void announceMed(med)}
                      className="min-h-[58px] px-5 py-3 rounded-2xl bg-[#EEF2F2] hover:bg-slate-200 text-[#112224] font-semibold text-base inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
                    >
                      <Volume2 className="w-5 h-5 text-[#0F766E]" />
                      सुनें
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* Report & Prescription Upload (AI OCR) — Immediately Visible */}
      <section
        aria-label="रिपोर्ट और प्रिस्क्रिप्शन अपलोड"
        className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-7 space-y-4"
      >
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <p className="text-xs font-medium text-[#0F766E] mb-1">
              स्मार्ट रिपोर्ट व प्रिस्क्रिप्शन अपलोड (AI OCR)
            </p>
            <h2 className="text-2xl font-bold text-[#112224]">
              डॉक्टर की पर्ची या रिपोर्ट फोटो अपलोड करें
            </h2>
            <p className="text-base text-[#4B6063] mt-1">
              फोटो डालते ही AI दवाइयाँ निकालकर केयरगिवर टीम को वेरिफिकेशन के लिए भेज देगा।
              {pendingRxCount > 0 ? ` (${pendingRxCount} रिपोर्ट जांच हेतु लंबित)` : ''}
            </p>
          </div>
          <div className="flex flex-wrap gap-3 shrink-0">
            <input
              ref={uploadRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => void handleQuickUpload(e)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => uploadRef.current?.click()}
              disabled={uploadingRx}
              className="min-h-[56px] px-6 py-3 rounded-2xl bg-[#0F766E] hover:bg-[#115E59] text-white font-bold text-base inline-flex items-center gap-2 whitespace-nowrap transition-colors disabled:opacity-60"
            >
              {uploadingRx ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  AI पढ़ रहा है...
                </>
              ) : (
                <>
                  <FileUp className="w-5 h-5" />
                  रिपोर्ट / पर्ची चुनें
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onOpenCaregiverOcr}
              className="min-h-[56px] px-5 py-3 rounded-2xl bg-[#EEF2F2] hover:bg-slate-200 text-[#112224] font-semibold text-base whitespace-nowrap transition-colors"
            >
              वेरिफिकेशन कतार देखें ({pendingRxCount})
            </button>
          </div>
        </div>
        {uploadErr && (
          <p className="text-sm text-[#991B1B] bg-red-50 border border-red-200 rounded-xl px-4 py-3 flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{uploadErr}</span>
          </p>
        )}
        {uploadMsg && (
          <p className="text-sm text-[#15803D] bg-emerald-50 border border-emerald-200 rounded-xl px-4 py-3 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{uploadMsg}</span>
          </p>
        )}
      </section>

      {/* Diet Yes/No + Next Appointment */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-3xl p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <Utensils className="w-5 h-5 text-[#0F766E]" />
            <h2 className="text-xl font-bold text-[#112224]">आज की डाइट (हाँ / नहीं)</h2>
          </div>

          {dietItems.length === 0 ? (
            <p className="text-base text-[#4B6063] py-4">
              आज के लिए कोई डाइट नियम अभी नहीं जुड़ा है।
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {dietItems.map((item) => {
                const answered = item.statusDate === today ? item.todayStatus : 'pending';
                return (
                  <div
                    key={item.id}
                    className="py-4 first:pt-1 last:pb-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <p className="text-xs font-medium text-[#4B6063] mb-0.5">
                        {item.type === 'avoid' ? 'परहेज़ करें' : 'लें (ज़रूरी)'}
                      </p>
                      <p className="text-lg font-medium text-[#112224]">{item.label}</p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void onSetDietStatus(item, 'yes')}
                        className={`min-h-[48px] px-5 py-2 rounded-xl font-bold text-base inline-flex items-center gap-1.5 transition-colors ${
                          answered === 'yes'
                            ? 'bg-[#15803D] text-white'
                            : 'bg-[#EEF2F2] text-[#112224] hover:bg-emerald-100'
                        }`}
                      >
                        <Check className="w-4 h-4" />
                        हाँ
                      </button>
                      <button
                        type="button"
                        onClick={() => void onSetDietStatus(item, 'no')}
                        className={`min-h-[48px] px-5 py-2 rounded-xl font-bold text-base inline-flex items-center gap-1.5 transition-colors ${
                          answered === 'no'
                            ? 'bg-[#DC2626] text-white'
                            : 'bg-[#EEF2F2] text-[#112224] hover:bg-red-100'
                        }`}
                      >
                        <X className="w-4 h-4" />
                        नहीं
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 flex flex-col gap-6">
          {/* Upcoming Appointment */}
          <div className="bg-white border border-slate-200 rounded-3xl p-6">
            <div className="flex items-center gap-2.5 mb-3">
              <CalendarClock className="w-5 h-5 text-[#0F766E]" />
              <h2 className="text-xl font-bold text-[#112224]">अगला डॉक्टर अपॉइंटमेंट</h2>
            </div>
            {upcomingAppt ? (
              <div className="space-y-3">
                <div className="space-y-1">
                  <p className="text-xl font-bold text-[#112224]">{upcomingAppt.doctorName}</p>
                  <p className="text-base text-[#4B6063]">{upcomingAppt.reason}</p>
                  <p className="text-base font-mono tabular-nums font-semibold text-[#0F766E] pt-1">
                    {formatDateHindi(upcomingAppt.date)} · {formatTimeDisplay(upcomingAppt.time)}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <a
                    href={buildGoogleCalendarUrl(upcomingAppt, familyProfile?.patientName)}
                    target="_blank"
                    rel="noreferrer"
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-semibold inline-flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-4 h-4" />
                    {t('addToGoogleCal')}
                  </a>
                  <button
                    type="button"
                    onClick={() =>
                      downloadAppointmentIcs(upcomingAppt, familyProfile?.patientName)
                    }
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-[#EEF2F2] hover:bg-slate-200 text-[#112224] text-sm font-semibold inline-flex items-center gap-1.5"
                  >
                    <Download className="w-4 h-4" />
                    {t('downloadIcs')}
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-base text-[#4B6063]">
                फिलहाल कोई आगामी अपॉइंटमेंट तय नहीं है।
              </p>
            )}
          </div>

          {/* Quick Call Caregivers */}
          <div className="bg-white border border-slate-200 rounded-3xl p-6 flex-1">
            <h2 className="text-xl font-bold text-[#112224] mb-4">
              परिवार को एक टच में कॉल करें
            </h2>
            <div className="space-y-3">
              {CAREGIVER_TEAM.map((member) =>
                member.phone ? (
                  <a
                    key={member.id}
                    href={`tel:${member.phone.replace(/\s+/g, '')}`}
                    className="min-h-[60px] flex items-center justify-between gap-3 p-3 rounded-2xl border border-slate-200 hover:bg-[#F6F8F8] transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-full overflow-hidden shrink-0 bg-[#EEF2F2]">
                        <SafeImage
                          src={member.avatar}
                          alt={member.name}
                          fallbackLabel={member.name}
                          className={`w-full h-full ${member.avatarClass || 'object-cover object-top'}`}
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-[#112224] truncate">{member.name}</p>
                        <p className="text-xs text-[#4B6063] font-mono tabular-nums">
                          {member.phone}
                        </p>
                      </div>
                    </div>
                    <PhoneCall className="w-5 h-5 text-[#0F766E] shrink-0 mr-1" />
                  </a>
                ) : (
                  <div
                    key={member.id}
                    className="min-h-[60px] flex items-center justify-between gap-3 p-3 rounded-2xl border border-slate-200 bg-[#F6F8F8]/60"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-full overflow-hidden shrink-0 bg-[#EEF2F2]">
                        <SafeImage
                          src={member.avatar}
                          alt={member.name}
                          fallbackLabel={member.name}
                          className={`w-full h-full ${member.avatarClass || 'object-cover object-top'}`}
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="font-bold text-[#112224] truncate">{member.name}</p>
                        <p className="text-xs text-[#4B6063]">सेटिंग्स में नंबर जोड़ें</p>
                      </div>
                    </div>
                  </div>
                ),
              )}
            </div>
          </div>
        </div>
      </section>

      {/* 100% Lifetime Free Google Assistant & Direct Dial Guide */}
      <GoogleAssistantGuide
        contacts={emergencyContacts}
        patientName={familyProfile?.patientName || 'महाराज जी'}
      />
    </div>
  );
};
