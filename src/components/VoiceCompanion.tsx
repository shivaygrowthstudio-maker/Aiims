import React, { useEffect, useState } from 'react';
import {
  Mic,
  MicOff,
  Volume2,
  Square,
  ShieldAlert,
  Loader2,
  PhoneCall,
  X,
  MessageCircle,
  Copy,
  Check,
} from 'lucide-react';
import {
  Appointment,
  DietItem,
  Doctor,
  EmergencyContact,
  FamilyProfile,
  Medication,
  SLOT_LABELS,
} from '../types/health';
import { useTodayISO } from '../hooks/useTodayISO';
import {
  BrowserSpeechRecognition,
  YoungVoiceId,
  createHindiRecognition,
  getSavedCustomMaleVoiceURI,
  getSavedVoiceChoice,
  listAvailableHindiVoices,
  saveCustomMaleVoiceURI,
  speakHindi,
  stopAllSpeech,
  unlockSpeechOutput,
} from '../lib/voiceAudio';
import { useLanguage } from '../lib/i18n';

interface VoiceCompanionProps {
  familyProfile: FamilyProfile | null;
  medications: Medication[];
  appointments: Appointment[];
  doctors: Doctor[];
  dietItems: DietItem[];
  emergencyContacts: EmergencyContact[];
  onEmergencyVoiceTrigger: () => void;
  compact?: boolean;
}

const QUICK_PROMPTS = [
  'आज मुझे कौन सी दवाई खानी है?',
  'रवि को कॉल लगाओ',
  'गुड़िया को फोन लगाओ',
  'डॉक्टर ने क्या खाने के लिए मना किया है?',
  'मेरा अगला डॉक्टर अपॉइंटमेंट कब है?',
  'तबीयत खराब है, मदद बुलाओ',
];

function getWhatsAppUrl(dial: string, message: string): string | null {
  const digits = dial.replace(/\D/g, '');
  if (digits.length < 10) return null;
  const full = digits.length === 10 ? `91${digits}` : digits;
  return `https://wa.me/${full}?text=${encodeURIComponent(message)}`;
}

function getAssistantName(name: string): string {
  const clean = name.split('(')[0].trim();
  const map: Record<string, string> = {
    'रवि': 'Ravi',
    'रवि विश्नोई': 'Ravi',
    'यश': 'Yash',
    'अनुज': 'Anuj',
    'गुड़िया': 'Gudiya',
  };
  return map[clean] || clean.split(/\s+/)[0] || clean;
}

export const VoiceCompanion: React.FC<VoiceCompanionProps> = ({
  familyProfile,
  medications,
  appointments,
  doctors,
  dietItems,
  emergencyContacts,
  onEmergencyVoiceTrigger,
  compact = false,
}) => {
  const { lang } = useLanguage();
  const [listening, setListening] = useState(false);
  const [loading, setLoading] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [replyText, setReplyText] = useState(
    'नमस्ते जी! माइक दबाकर बोलें — जैसे “रवि को कॉल लगाओ”, “आज की दवाई बताओ”, या “डॉक्टर का अपॉइंटमेंट कब है?”।',
  );
  const [urgency, setUrgency] = useState<'normal' | 'warning' | 'emergency'>('normal');
  const [triggerSosBanner, setTriggerSosBanner] = useState(false);
  const [callTarget, setCallTarget] = useState<{ name: string; phone: string; dial: string } | null>(
    null,
  );
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [recognitionRef, setRecognitionRef] = useState<BrowserSpeechRecognition | null>(null);
  const [voiceChoice, setVoiceChoice] = useState<YoungVoiceId>(() => getSavedVoiceChoice());
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const [hindiVoices, setHindiVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [selectedMaleVoiceURI, setSelectedMaleVoiceURI] = useState<string>(() =>
    getSavedCustomMaleVoiceURI(),
  );

  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const syncVoices = () => setHindiVoices(listAvailableHindiVoices());
    syncVoices();
    window.speechSynthesis.addEventListener('voiceschanged', syncVoices);
    return () => window.speechSynthesis.removeEventListener('voiceschanged', syncVoices);
  }, []);

  const handleMaleVoiceSelect = (uri: string) => {
    unlockSpeechOutput();
    setSelectedMaleVoiceURI(uri);
    saveCustomMaleVoiceURI(uri);
    setErrorMsg(null);
    void speakHindi(
      'नमस्ते जी! अब मैं इसी हिंदी पुरुष आवाज़ में बात करूँगा।',
      {
        onStart: () => setSpeaking(true),
        onEnd: () => setSpeaking(false),
        onError: (msg) => setErrorMsg(msg),
        onVoiceNote: (note) => setVoiceNote(note),
      },
      'Puck',
    );
  };

  const handleVoiceChoice = (next: YoungVoiceId) => {
    unlockSpeechOutput();
    setVoiceChoice(next);
    try {
      window.localStorage.setItem('sahara_young_voice', next);
    } catch {
      // ignore storage errors
    }
    const sample =
      next === 'Puck'
        ? 'नमस्ते जी! अब मैं आपकी युवा पुरुष आवाज़ में तुरंत मदद करूँगा।'
        : 'नमस्ते जी! अब मैं आपकी युवा महिला आवाज़ में तुरंत मदद करूँगी।';
    setErrorMsg(null);
    void speakHindi(
      sample,
      {
        onStart: () => setSpeaking(true),
        onEnd: () => setSpeaking(false),
        onError: (msg) => setErrorMsg(msg),
        onVoiceNote: (note) => setVoiceNote(note),
      },
      next,
    );
  };

  const handleCopyCommand = async (cmd: string) => {
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCmd(true);
      setTimeout(() => setCopiedCmd(false), 2000);
    } catch {
      // Clipboard may be blocked in restricted iframes
    }
  };

  const today = useTodayISO();

  const buildContext = () => ({
    preferredLanguage: lang === 'en' ? 'English' : 'Hindi',
    patient: familyProfile
      ? {
          name: familyProfile.patientName,
          age: familyProfile.patientAge,
          bloodGroup: familyProfile.bloodGroup,
          conditions: familyProfile.conditions,
          allergies: familyProfile.allergies,
        }
      : null,
    todayDate: today,
    medications: medications.map((m) => ({
      name: m.name,
      hindiLabel: m.hindiLabel || '',
      dose: m.dose,
      slot: SLOT_LABELS[m.slot],
      time: m.time,
      foodInstruction: m.foodInstruction,
      takenToday: m.takenTodayDate === today,
    })),
    avoidDiet: dietItems.filter((d) => d.type === 'avoid').map((d) => d.label),
    recommendedDiet: dietItems.filter((d) => d.type === 'recommended').map((d) => d.label),
    upcomingAppointments: appointments
      .filter((a) => a.status === 'upcoming')
      .map((a) => ({
        doctorName: a.doctorName,
        date: a.date,
        time: a.time,
        reason: a.reason,
      })),
    doctors: doctors.map((d) => ({ name: d.name, specialty: d.specialty, phone: d.phone })),
    emergencyContacts: emergencyContacts.map((c) => ({
      name: c.name,
      role: c.hindiRole,
      phone: c.phone,
      dial: c.dial,
    })),
  });

  const buildLocalVoiceFallback = (question: string) => {
    const q = question.toLowerCase();
    const pendingMeds = medications.filter((m) => m.active && m.takenTodayDate !== today);

    // 1. Emergency / SOS intent
    if (/(मदद|तबीयत खराब|चक्कर|दर्द|सीने|गिर|बचाओ|एम्बुलेंस|sos|help|emergency|ambulance)/.test(q)) {
      return {
        replyText:
          'घबराएँ नहीं जी, मैंने तुरंत आपातकालीन SOS बटन खोल दिया है। नीचे लाल बटन दबाकर तुरंत 108, 112 या परिवार को कॉल करें।',
        urgency: 'emergency' as const,
        triggerEmergencySos: true,
        callTarget: null as { name: string; phone: string; dial: string } | null,
      };
    }

    // 2. Call intent (matches family contacts by Hindi/English name)
    if (/(कॉल|फोन|बात|लगाओ|call|phone|dial)/.test(q)) {
      const matched = emergencyContacts.find((c) => {
        const nameLower = c.name.toLowerCase();
        if (q.includes('रवि') || q.includes('ravi')) return nameLower.includes('ravi') || c.name.includes('रवि');
        if (q.includes('यश') || q.includes('yash')) return nameLower.includes('yash') || c.name.includes('यश');
        if (q.includes('अनुज') || q.includes('anuj')) return nameLower.includes('anuj') || c.name.includes('अनुज');
        if (q.includes('गुड़िया') || q.includes('गुडिया') || q.includes('gudiya')) {
          return nameLower.includes('gudiya') || c.name.includes('गुड़िया');
        }
        if (q.includes('एम्बुलेंस') || q.includes('ambulance') || q.includes('108')) return c.dial === '108';
        if (q.includes('112') || q.includes('पुलिस') || q.includes('police')) return c.dial === '112';
        return false;
      });

      if (matched) {
        return {
          replyText: `${matched.name} को कॉल लगाने के लिए नीचे हरा "अभी कॉल लगाएं (SIM)" बटन दबाएँ।`,
          urgency: 'normal' as const,
          triggerEmergencySos: false,
          callTarget: {
            name: matched.name,
            phone: matched.phone,
            dial: matched.dial.replace(/[^\d+]/g, ''),
          },
        };
      }
    }

    // 3. Diet / Food intent (checked BEFORE appointment because queries often say "डॉक्टर ने क्या खाने के लिए मना किया है?")
    if (/(खाने|खाना|खाऊं|खाऊँ|परहेज़|परहेज|डाइट|मना|भोजन|diet|food|eat|avoid)/.test(q)) {
      const avoids = dietItems.filter((d) => d.type === 'avoid').map((d) => d.label);
      const recommended = dietItems.filter((d) => d.type === 'recommended').map((d) => d.label);
      const asksAvoid = /(मना|परहेज़|परहेज|avoid|नहीं खा)/.test(q);
      if (asksAvoid || (!recommended.length && avoids.length)) {
        return {
          replyText: avoids.length
            ? `डॉक्टर के अनुसार कृपया इन चीज़ों से परहेज़ करें: ${avoids.join(', ')}।`
            : 'अभी कोई विशेष परहेज़ दर्ज नहीं है। हल्का और संतुलित भोजन लें और पानी पीते रहें।',
          urgency: 'normal' as const,
          triggerEmergencySos: false,
          callTarget: null,
        };
      }
      if (recommended.length) {
        return {
          replyText: `आप हल्का और अच्छा भोजन लें जैसे: ${recommended.join(', ')}।${
            avoids.length ? ` और कृपया ${avoids.join(', ')} से परहेज़ करें।` : ''
          }`,
          urgency: 'normal' as const,
          triggerEmergencySos: false,
          callTarget: null,
        };
      }
      return {
        replyText: 'अभी कोई विशेष डाइट या परहेज़ दर्ज नहीं है। हल्का और संतुलित भोजन लें और पानी पीते रहें।',
        urgency: 'normal' as const,
        triggerEmergencySos: false,
        callTarget: null,
      };
    }

    // 4. Appointment intent
    if (/(अपॉइंटमेंट|डॉक्टर|चेकअप|मिलने|appointment|doctor)/.test(q)) {
      const next = appointments.find((a) => a.status === 'upcoming');
      const reasonText = next?.reason?.trim() ? ` (${next.reason.trim()})` : '';
      return {
        replyText: next
          ? `आपका अगला अपॉइंटमेंट ${next.doctorName} के साथ ${next.date} को ${next.time} बजे${reasonText} तय है।`
          : 'फिलहाल कोई आगामी डॉक्टर अपॉइंटमेंट दर्ज नहीं है।',
        urgency: 'normal' as const,
        triggerEmergencySos: false,
        callTarget: null,
      };
    }

    // 5. Medicine intent
    if (/(दवाई|दवा|गोली|मेडिसिन|medicine|dose|tablet)/.test(q)) {
      if (pendingMeds.length === 0) {
        return {
          replyText: 'बहुत बढ़िया जी! आज की आपकी सभी दवाइयाँ समय पर ले ली गई हैं।',
          urgency: 'normal' as const,
          triggerEmergencySos: false,
          callTarget: null,
        };
      }
      const list = pendingMeds
        .slice(0, 3)
        .map((m) => `${SLOT_LABELS[m.slot]} की ${m.hindiLabel || m.name} (${m.foodInstruction})`)
        .join(', ');
      return {
        replyText: `आज आपकी ये दवाइयाँ बाकी हैं: ${list}। दवाई लेने के बाद बड़ा हरा बटन दबा दें।`,
        urgency: 'normal' as const,
        triggerEmergencySos: false,
        callTarget: null,
      };
    }

    return {
      replyText:
        'जी, आप मुझसे दवाई, डॉक्टर अपॉइंटमेंट, डाइट परहेज़, या किसी परिवारजन को कॉल लगाने के लिए बोल सकते हैं।',
      urgency: 'normal' as const,
      triggerEmergencySos: false,
      callTarget: null,
    };
  };

  const askVoiceAssistant = async (question: string) => {
    const trimmed = question.trim();
    if (!trimmed) return;
    unlockSpeechOutput();
    setTranscript(trimmed);
    setErrorMsg(null);
    setLoading(true);
    setTriggerSosBanner(false);
    setCallTarget(null);
    setCopiedCmd(false);

    try {
      let text = '';
      let nextUrgency: 'normal' | 'warning' | 'emergency' = 'normal';
      let nextSos = false;
      let nextCallTarget: { name: string; phone: string; dial: string } | null = null;

      try {
        const controller = new AbortController();
        const timeoutId = window.setTimeout(() => controller.abort(), 8000);
        let res: Response;
        try {
          res = await fetch('/api/voice/ask', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              query: trimmed,
              context: buildContext(),
            }),
          });
        } finally {
          window.clearTimeout(timeoutId);
        }
        const contentType = res.headers.get('content-type') || '';
        if (!res.ok || !contentType.includes('application/json')) {
          throw new Error('STATIC_FALLBACK');
        }
        const data = await res.json();
        text = String(data.replyText || '').trim();
        nextUrgency = data.urgency || 'normal';
        nextSos = Boolean(data.triggerEmergencySos);
        if (data.callTarget?.dial && data.callTarget?.name) {
          const cleanDial = String(data.callTarget.dial).replace(/[^\d+]/g, '');
          if (cleanDial) {
            nextCallTarget = {
              name: String(data.callTarget.name),
              phone: String(data.callTarget.phone || cleanDial),
              dial: cleanDial,
            };
          }
        }
      } catch {
        // Static hosting fallback (e.g. GitHub Pages with no backend)
        const fallback = buildLocalVoiceFallback(trimmed);
        text = fallback.replyText;
        nextUrgency = fallback.urgency;
        nextSos = fallback.triggerEmergencySos;
        nextCallTarget = fallback.callTarget;
      }

      setReplyText(text);
      setUrgency(nextUrgency);
      setTriggerSosBanner(nextSos);
      if (nextCallTarget) setCallTarget(nextCallTarget);
      setLoading(false);

      if (text) {
        void speakHindi(
          text,
          {
            onStart: () => setSpeaking(true),
            onEnd: () => setSpeaking(false),
            onError: (msg) => setErrorMsg(msg),
            onVoiceNote: (note) => setVoiceNote(note),
          },
          voiceChoice,
        );
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'आवाज़ सहायक से संपर्क नहीं हो पाया।');
      setLoading(false);
    }
  };

  const handleMicToggle = () => {
    unlockSpeechOutput();
    setErrorMsg(null);
    if (listening && recognitionRef) {
      recognitionRef.stop();
      setListening(false);
      return;
    }

    const rec = createHindiRecognition();
    if (!rec) {
      setErrorMsg(
        'आपके ब्राउज़र में सीधी माइक पहचान उपलब्ध नहीं है। कृपया नीचे दिए गए बोलने वाले बटन दबाएं।',
      );
      return;
    }

    setRecognitionRef(rec);
    setListening(true);
    stopAllSpeech();

    rec.onresult = (event) => {
      const spoken = event.results?.[0]?.[0]?.transcript || '';
      setListening(false);
      if (spoken) {
        void askVoiceAssistant(spoken);
      }
    };
    rec.onerror = () => {
      setListening(false);
      setErrorMsg('आवाज़ स्पष्ट नहीं सुनाई दी। कृपया दोबारा बोलें या नीचे दिया गया प्रश्न चुनें।');
    };
    rec.onend = () => {
      setListening(false);
    };

    try {
      rec.start();
    } catch {
      setListening(false);
      setErrorMsg('माइक शुरू करने के लिए ब्राउज़र अनुमति दें।');
    }
  };

  const handleReadAloud = async () => {
    unlockSpeechOutput();
    setErrorMsg(null);
    await speakHindi(
      replyText,
      {
        onStart: () => setSpeaking(true),
        onEnd: () => setSpeaking(false),
        onError: (msg) => setErrorMsg(msg),
        onVoiceNote: (note) => setVoiceNote(note),
      },
      voiceChoice,
    );
  };

  const handleProactiveReminder = async () => {
    unlockSpeechOutput();
    const nextPending = medications.find((m) => m.active && m.takenTodayDate !== today);
    const message = nextPending
      ? `नमस्ते जी, आपकी ${SLOT_LABELS[nextPending.slot]} की ${
          nextPending.hindiLabel || nextPending.name
        } (${nextPending.foodInstruction}) लेने का समय हो गया है। दवाई लेने के बाद हरा बटन दबा दें।`
      : 'बहुत बढ़िया जी! आज की आपकी सभी दवाइयाँ समय पर ले ली गई हैं। अपना ध्यान रखें और पानी पीते रहें।';
    setTranscript('प्रोएक्टिव दवाई रिमाइंडर');
    setReplyText(message);
    setUrgency('normal');
    setTriggerSosBanner(false);
    setErrorMsg(null);
    await speakHindi(
      message,
      {
        onStart: () => setSpeaking(true),
        onEnd: () => setSpeaking(false),
        onError: (msg) => setErrorMsg(msg),
        onVoiceNote: (note) => setVoiceNote(note),
      },
      voiceChoice,
    );
  };

  return (
    <section
      aria-label="हिंदी AI वॉइस साथी"
      className={`bg-white border border-slate-200 rounded-3xl ${compact ? 'p-5' : 'p-6 sm:p-7'}`}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
        <div>
          <p className="text-xs font-medium text-[#0F766E] mb-1">
            लाइव हिंदी वॉइस असिस्टेंट · 100% फ्री तेज़ युवा आवाज़
          </p>
          <h2 className={`${compact ? 'text-xl' : 'text-2xl'} font-bold text-[#112224]`}>
            बोलकर पूछें (AI वॉइस साथी)
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            role="group"
            aria-label="आवाज़ चुनें"
            className="inline-flex items-center gap-1 p-1 bg-[#EEF2F2] rounded-xl"
          >
            <button
              type="button"
              onClick={() => handleVoiceChoice('Zephyr')}
              className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap transition-colors ${
                voiceChoice === 'Zephyr'
                  ? 'bg-white text-[#0F766E] shadow-sm'
                  : 'text-[#4B6063] hover:text-[#112224]'
              }`}
            >
              युवा महिला
            </button>
            <button
              type="button"
              onClick={() => handleVoiceChoice('Puck')}
              className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap transition-colors ${
                voiceChoice === 'Puck'
                  ? 'bg-white text-[#0F766E] shadow-sm'
                  : 'text-[#4B6063] hover:text-[#112224]'
              }`}
            >
              युवा पुरुष
            </button>
          </div>
          <button
            type="button"
            onClick={() => void handleProactiveReminder()}
            disabled={loading}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-[#EEF2F2] hover:bg-slate-200 text-[#112224] text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors disabled:opacity-60"
          >
            <Volume2 className="w-4 h-4 text-[#0F766E]" />
            दवाई बोलकर सुनें
          </button>
        </div>
      </div>

      {/* Response Readout */}
      <div
        className={`rounded-2xl p-5 mb-5 border ${
          urgency === 'emergency'
            ? 'bg-red-50 border-red-200'
            : urgency === 'warning'
              ? 'bg-amber-50 border-amber-200'
              : 'bg-[#F6F8F8] border-slate-200/80'
        }`}
      >
        {transcript && (
          <p className="text-xs text-[#4B6063] mb-2">आपने पूछा: “{transcript}”</p>
        )}
        <p className="text-lg sm:text-xl font-medium text-[#112224] leading-relaxed">
          {loading ? 'मैं आपकी जानकारी देख रहा हूँ...' : replyText}
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-3">
          {speaking ? (
            <button
              type="button"
              onClick={() => {
                stopAllSpeech();
                setSpeaking(false);
              }}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#112224] text-white text-sm font-semibold inline-flex items-center gap-2"
            >
              <Square className="w-4 h-4" />
              आवाज़ रोकें
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void handleReadAloud()}
              disabled={loading}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-[#112224] text-sm font-semibold inline-flex items-center gap-2 transition-colors"
            >
              <Volume2 className="w-4 h-4 text-[#0F766E]" />
              दोबारा सुनाएं
            </button>
          )}

          {triggerSosBanner && (
            <button
              type="button"
              onClick={onEmergencyVoiceTrigger}
              className="min-h-[48px] px-5 py-2.5 rounded-xl bg-[#DC2626] hover:bg-[#991B1B] text-white font-bold text-base inline-flex items-center gap-2 transition-colors"
            >
              <ShieldAlert className="w-5 h-5" />
              अभी SOS मदद बुलाएं
            </button>
          )}
        </div>

        {/* Free Direct SIM Call + WhatsApp + Google Assistant Card */}
        {callTarget && (() => {
          const waUrl = getWhatsAppUrl(
            callTarget.dial,
            `नमस्ते ${callTarget.name}, ${familyProfile?.patientName || 'महाराज जी'} आपसे बात करना चाहते हैं।`,
          );
          const assistantName = getAssistantName(callTarget.name);
          const gCmd = `Hey Google, ${assistantName} ko call lagao`;

          return (
            <div className="mt-4 rounded-2xl border border-emerald-300 bg-emerald-50/70 p-4 flex flex-col gap-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-full bg-[#15803D] text-white flex items-center justify-center shrink-0">
                    <PhoneCall className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="font-bold text-[#112224]">{callTarget.name}</p>
                    <p className="text-xs font-mono tabular-nums text-[#4B6063]">
                      {callTarget.phone} · आपके SIM से फ्री कॉल
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <a
                    href={`tel:${callTarget.dial}`}
                    className="min-h-[48px] px-5 py-2.5 rounded-xl bg-[#15803D] hover:bg-green-800 text-white text-sm font-bold inline-flex items-center gap-1.5"
                  >
                    <PhoneCall className="w-4 h-4" />
                    अभी कॉल लगाएं (SIM)
                  </a>
                  {waUrl && (
                    <a
                      href={waUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="min-h-[48px] px-4 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-bold inline-flex items-center gap-1.5"
                    >
                      <MessageCircle className="w-4 h-4" />
                      WhatsApp
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setCallTarget(null);
                      setCopiedCmd(false);
                    }}
                    aria-label="कॉल बंद करें"
                    className="min-h-[48px] px-3 py-2 rounded-xl bg-white border border-slate-300 text-[#112224] text-sm font-semibold inline-flex items-center gap-1"
                  >
                    <X className="w-4 h-4" />
                    बंद करें
                  </button>
                </div>
              </div>
              <div className="border-t border-emerald-200/80 pt-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <p className="text-xs text-[#112224]/85">
                  बिना टच किए कॉल के लिए फोन के Google Assistant से बोलें:{' '}
                  <span className="font-semibold text-[#0F766E]">“{gCmd}”</span>
                </p>
                <button
                  type="button"
                  onClick={() => void handleCopyCommand(gCmd)}
                  className="self-start sm:self-auto px-3 py-1.5 rounded-lg bg-white border border-emerald-200 hover:bg-emerald-100/60 text-xs font-semibold text-[#112224] inline-flex items-center gap-1.5 shrink-0"
                >
                  {copiedCmd ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#15803D]" />
                      कॉपी हो गया
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[#0F766E]" />
                      कमांड कॉपी
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })()}
      </div>

      {voiceChoice === 'Puck' && hindiVoices.length > 1 && (
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 bg-[#F6F8F8] border border-slate-200 rounded-xl px-4 py-2.5 mb-4">
          <label htmlFor="hindi-male-voice-select" className="text-xs font-semibold text-[#112224] shrink-0">
            फ़ोन की हिंदी आवाज़ चुनें:
          </label>
          <select
            id="hindi-male-voice-select"
            value={selectedMaleVoiceURI}
            onChange={(e) => handleMaleVoiceSelect(e.target.value)}
            className="w-full sm:w-auto min-h-[36px] px-3 py-1 rounded-lg border border-slate-300 bg-white text-xs text-[#112224]"
          >
            <option value="">ऑटो (पुरुष आवाज़ खोजें)</option>
            {hindiVoices.map((v) => (
              <option key={v.voiceURI} value={v.voiceURI}>
                {v.name} ({v.lang})
              </option>
            ))}
          </select>
        </div>
      )}

      {voiceNote && !errorMsg && (
        <p className="text-xs text-[#4B6063] bg-[#F6F8F8] border border-slate-200 rounded-xl px-4 py-2.5 mb-4 leading-relaxed">
          {voiceNote}
        </p>
      )}

      {errorMsg && (
        <p className="text-sm text-[#B45309] bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 mb-4">
          {errorMsg}
        </p>
      )}

      {/* Primary Mic CTA + Quick Zero-Typing Prompts */}
      <div className="flex flex-col lg:flex-row gap-4 items-stretch">
        <button
          type="button"
          onClick={handleMicToggle}
          disabled={loading}
          className={`min-h-[68px] lg:w-64 shrink-0 px-6 py-4 rounded-2xl font-bold text-lg inline-flex items-center justify-center gap-3 transition-colors ${
            listening
              ? 'bg-[#DC2626] text-white hover:bg-[#991B1B]'
              : 'bg-[#0F766E] text-white hover:bg-[#115E59]'
          } disabled:opacity-60`}
        >
          {loading ? (
            <>
              <Loader2 className="w-6 h-6 animate-spin" />
              उत्तर तैयार...
            </>
          ) : listening ? (
            <>
              <MicOff className="w-6 h-6" />
              सुन रहा हूँ... रोकें
            </>
          ) : (
            <>
              <Mic className="w-6 h-6" />
              माइक दबाकर बोलें
            </>
          )}
        </button>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 flex-1">
          {QUICK_PROMPTS.map((q) => (
            <button
              key={q}
              type="button"
              disabled={loading}
              onClick={() => void askVoiceAssistant(q)}
              className={`min-h-[52px] text-left px-4 py-3 rounded-xl border text-sm sm:text-base font-medium transition-colors disabled:opacity-60 ${
                q.includes('मदद बुलाओ')
                  ? 'border-red-200 bg-red-50/70 text-[#991B1B] hover:bg-red-100'
                  : 'border-slate-200 bg-[#F6F8F8] text-[#112224] hover:bg-[#EEF2F2]'
              }`}
            >
              “{q}”
            </button>
          ))}
        </div>
      </div>
    </section>
  );
};
