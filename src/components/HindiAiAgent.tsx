import React, { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Check,
  CheckCircle2,
  Loader2,
  MessageCircle,
  Mic,
  MicOff,
  PhoneCall,
  Send,
  ShieldAlert,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { AgentAction, AgentMessage } from '../types/agent';
import {
  Appointment,
  DietItem,
  Doctor,
  EmergencyContact,
  FamilyProfile,
  Medication,
  MedicationSlot,
  SLOT_LABELS,
} from '../types/health';
import { useTodayISO } from '../hooks/useTodayISO';
import {
  BrowserSpeechRecognition,
  createHindiRecognition,
  getSavedVoiceChoice,
  speakHindi,
  stopAllSpeech,
  unlockSpeechOutput,
} from '../lib/voiceAudio';

interface HindiAiAgentProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  familyProfile: FamilyProfile | null;
  medications: Medication[];
  doctors: Doctor[];
  appointments: Appointment[];
  dietItems: DietItem[];
  emergencyContacts: EmergencyContact[];
  onToggleMedication: (med: Medication, markTaken: boolean) => Promise<void>;
  onAddMedication: (input: {
    name: string;
    hindiLabel: string;
    dose: string;
    slot: MedicationSlot;
    time: string;
    foodInstruction: string;
  }) => Promise<void>;
  onAddAppointment: (input: {
    doctorName: string;
    specialty: string;
    date: string;
    time: string;
    reason: string;
  }) => Promise<void>;
  onAddDietItem: (label: string, type: 'recommended' | 'avoid') => Promise<void>;
  onTriggerSos: () => void;
}

const QUICK_PROMPTS = [
  'आज की पूरी स्वास्थ्य रिपोर्ट बताओ',
  'रवि को कॉल लगाओ',
  'क्या खाने से परहेज़ करना है?',
  'नमक कम खाने की सलाह जोड़ो',
  'कल सुबह 10 बजे डॉक्टर अपॉइंटमेंट जोड़ो',
];

export const HindiAiAgent: React.FC<HindiAiAgentProps> = ({
  open,
  onOpenChange,
  familyProfile,
  medications,
  doctors,
  appointments,
  dietItems,
  emergencyContacts,
  onToggleMedication,
  onAddMedication,
  onAddAppointment,
  onAddDietItem,
  onTriggerSos,
}) => {
  const today = useTodayISO();
  const [input, setInput] = useState('');
  const [sending, setSending] = useState(false);
  const [listening, setListening] = useState(false);
  const [speakingMsgId, setSpeakingMsgId] = useState<string | null>(null);
  const [actionBusyId, setActionBusyId] = useState<string | null>(null);
  const [recognitionRef, setRecognitionRef] = useState<BrowserSpeechRecognition | null>(null);
  const endRef = useRef<HTMLDivElement | null>(null);

  const [messages, setMessages] = useState<AgentMessage[]>([
    {
      id: 'welcome',
      role: 'agent',
      text: `नमस्ते जी! मैं AIIMS HOSPITAL का हिंदी Gemini AI एजेंट हूँ। आप बोलकर या लिखकर ${
        familyProfile?.patientName || 'महाराज जी'
      } की दवाइयाँ मार्क कर सकते हैं, नई दवाई/अपॉइंटमेंट या परहेज़ जोड़ सकते हैं, और एक टच में कॉल लगा सकते हैं।`,
      urgency: 'normal',
      mode: 'gemini',
    },
  ]);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [open, messages, sending]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') onOpenChange(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onOpenChange]);

  const buildContext = () => ({
    todayDate: today,
    patient: familyProfile
      ? {
          name: familyProfile.patientName,
          age: familyProfile.patientAge || '',
          bloodGroup: familyProfile.bloodGroup,
          conditions: familyProfile.conditions,
          allergies: familyProfile.allergies,
        }
      : { name: 'महाराज जी' },
    medications: medications.map((m) => ({
      id: m.id,
      name: m.name,
      hindiLabel: m.hindiLabel || '',
      dose: m.dose,
      slot: m.slot,
      slotHindi: SLOT_LABELS[m.slot],
      time: m.time,
      foodInstruction: m.foodInstruction,
      takenToday: m.takenTodayDate === today,
    })),
    dietRecommended: dietItems.filter((d) => d.type === 'recommended').map((d) => d.label),
    dietAvoid: dietItems.filter((d) => d.type === 'avoid').map((d) => d.label),
    appointments: appointments
      .filter((a) => a.status === 'upcoming')
      .map((a) => ({
        doctorName: a.doctorName,
        specialty: a.specialty || '',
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

  const buildLocalFallback = (text: string): Omit<AgentMessage, 'id' | 'role'> => {
    const q = text.toLowerCase();
    const pendingMeds = medications.filter((m) => m.active && m.takenTodayDate !== today);

    if (/(मदद|तबीयत खराब|सीने|चक्कर|गिर|बचाओ|सांस|sos|emergency|ambulance|एम्बुलेंस)/.test(q)) {
      return {
        text: 'घबराएँ नहीं जी, मैंने तुरंत आपातकालीन SOS बटन नीचे तैयार कर दिया है। लाल बटन दबाकर 108, 112 या परिवार को कॉल करें।',
        urgency: 'emergency',
        mode: 'local',
        actions: [
          {
            id: `sos_${Date.now()}`,
            type: 'trigger_sos',
            reason: 'आपातकालीन स्थिति',
            summary: 'तुरंत SOS आपातकालीन मदद खोलें',
            status: 'pending',
          },
        ],
      };
    }

    if (/(कॉल|फोन|बात|लगाओ|call|phone)/.test(q)) {
      const matched = emergencyContacts.find((c) => {
        const lower = c.name.toLowerCase();
        if (q.includes('रवि') || q.includes('ravi')) return lower.includes('ravi') || c.name.includes('रवि');
        if (q.includes('यश') || q.includes('yash')) return lower.includes('yash') || c.name.includes('यश');
        if (q.includes('अनुज') || q.includes('anuj')) return lower.includes('anuj') || c.name.includes('अनुज');
        if (q.includes('गुड़िया') || q.includes('गुडिया') || q.includes('gudiya')) {
          return lower.includes('gudiya') || c.name.includes('गुड़िया');
        }
        if (q.includes('108') || q.includes('एम्बुलेंस')) return c.dial === '108';
        if (q.includes('112')) return c.dial === '112';
        return false;
      });
      if (matched) {
        return {
          text: `${matched.name} को कॉल करने के लिए नीचे बटन दबाएं।`,
          urgency: 'normal',
          mode: 'local',
          actions: [
            {
              id: `call_${Date.now()}`,
              type: 'prepare_call',
              name: matched.name,
              phone: matched.phone,
              dial: matched.dial.replace(/[^\d+]/g, ''),
              summary: `${matched.name} (${matched.phone}) को सीधे फ्री कॉल लगाएं`,
              status: 'pending',
            },
          ],
        };
      }
    }

    if (/(खाने|खाना|परहेज़|परहेज|डाइट|मना|भोजन|diet|food|avoid)/.test(q)) {
      const avoids = dietItems.filter((d) => d.type === 'avoid').map((d) => d.label);
      const recs = dietItems.filter((d) => d.type === 'recommended').map((d) => d.label);
      return {
        text:
          avoids.length || recs.length
            ? `${recs.length ? `अच्छा भोजन: ${recs.join(', ')}। ` : ''}${
                avoids.length ? `इनसे परहेज़ करें: ${avoids.join(', ')}।` : ''
              }`.trim()
            : 'अभी कोई विशेष डाइट या परहेज़ दर्ज नहीं है। हल्का और संतुलित भोजन लें।',
        urgency: 'normal',
        mode: 'local',
      };
    }

    if (/(अपॉइंटमेंट|डॉक्टर|चेकअप|appointment|doctor)/.test(q)) {
      const next = appointments.find((a) => a.status === 'upcoming');
      const reasonText = next?.reason?.trim() ? ` (${next.reason.trim()})` : '';
      return {
        text: next
          ? `अगला अपॉइंटमेंट ${next.doctorName} के साथ ${next.date} को ${next.time} बजे${reasonText} है।`
          : 'फिलहाल कोई आगामी डॉक्टर अपॉइंटमेंट दर्ज नहीं है।',
        urgency: 'normal',
        mode: 'local',
      };
    }

    const total = medications.filter((m) => m.active).length;
    const taken = total - pendingMeds.length;
    return {
      text: `आज की रिपोर्ट: कुल ${total} दवाइयों में से ${taken} ले ली गई हैं और ${pendingMeds.length} बाकी हैं।${
        pendingMeds.length > 0
          ? ` अगली दवाई: ${pendingMeds[0].hindiLabel || pendingMeds[0].name} (${SLOT_LABELS[pendingMeds[0].slot]} ${pendingMeds[0].time})।`
          : ''
      }`,
      urgency: 'normal',
      mode: 'local',
    };
  };

  const handleSend = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || sending) return;
    unlockSpeechOutput();
    setInput('');

    const userMsg: AgentMessage = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: trimmed,
    };
    const nextHistory = [...messages, userMsg].slice(-8);
    setMessages((prev) => [...prev, userMsg]);
    setSending(true);

    try {
      const controller = new AbortController();
      const timeoutId = window.setTimeout(() => controller.abort(), 15000);
      let res: Response;
      try {
        res = await fetch('/api/agent/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            message: trimmed,
            history: nextHistory.map((m) => ({ role: m.role, text: m.text })),
            context: buildContext(),
          }),
        });
      } finally {
        window.clearTimeout(timeoutId);
      }

      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('application/json')) {
        throw new Error('FALLBACK');
      }

      const data = await res.json();
      const agentMsg: AgentMessage = {
        id: `a_${Date.now()}`,
        role: 'agent',
        text: String(data.replyText || 'जी, बताइए कैसे मदद करूँ?'),
        urgency: data.urgency || 'normal',
        actions: Array.isArray(data.actions) ? data.actions : [],
        mode: 'gemini',
      };
      setMessages((prev) => [...prev, agentMsg]);

      if (agentMsg.urgency === 'emergency') {
        onTriggerSos();
      }
      void speakHindi(
        agentMsg.text,
        {
          onStart: () => setSpeakingMsgId(agentMsg.id),
          onEnd: () => setSpeakingMsgId((prev) => (prev === agentMsg.id ? null : prev)),
        },
        getSavedVoiceChoice(),
      );
    } catch {
      const fb = buildLocalFallback(trimmed);
      const agentMsg: AgentMessage = {
        id: `a_${Date.now()}`,
        role: 'agent',
        ...fb,
      };
      setMessages((prev) => [...prev, agentMsg]);
      void speakHindi(
        agentMsg.text,
        {
          onStart: () => setSpeakingMsgId(agentMsg.id),
          onEnd: () => setSpeakingMsgId((prev) => (prev === agentMsg.id ? null : prev)),
        },
        getSavedVoiceChoice(),
      );
    } finally {
      setSending(false);
    }
  };

  const updateActionStatus = (
    msgId: string,
    actionId: string,
    status: AgentAction['status'],
  ) => {
    setMessages((prev) =>
      prev.map((m) =>
        m.id !== msgId
          ? m
          : {
              ...m,
              actions: (m.actions || []).map((a) =>
                a.id === actionId ? { ...a, status } : a,
              ),
            },
      ),
    );
  };

  const handleConfirmAction = async (msgId: string, action: AgentAction) => {
    setActionBusyId(action.id);
    try {
      if (action.type === 'mark_medication_taken') {
        const med = medications.find((m) => m.id === action.medicationId);
        if (!med) throw new Error('Medication not found');
        await onToggleMedication(med, action.taken);
      } else if (action.type === 'add_medication') {
        await onAddMedication({
          name: action.name,
          hindiLabel: action.hindiLabel,
          dose: action.dose,
          slot: action.slot,
          time: action.time,
          foodInstruction: action.foodInstruction,
        });
      } else if (action.type === 'add_appointment') {
        await onAddAppointment({
          doctorName: action.doctorName,
          specialty: action.specialty,
          date: action.date,
          time: action.time,
          reason: action.reason,
        });
      } else if (action.type === 'add_diet_item') {
        await onAddDietItem(action.label, action.dietType);
      } else if (action.type === 'trigger_sos') {
        onTriggerSos();
      }
      updateActionStatus(msgId, action.id, 'done');
    } catch {
      updateActionStatus(msgId, action.id, 'error');
    } finally {
      setActionBusyId(null);
    }
  };

  const handleMicToggle = () => {
    unlockSpeechOutput();
    if (listening && recognitionRef) {
      recognitionRef.stop();
      setListening(false);
      return;
    }
    const rec = createHindiRecognition();
    if (!rec) return;
    setRecognitionRef(rec);
    setListening(true);
    rec.onresult = (ev) => {
      const spoken = ev.results?.[0]?.[0]?.transcript || '';
      setListening(false);
      if (spoken.trim()) void handleSend(spoken);
    };
    rec.onerror = () => setListening(false);
    rec.onend = () => setListening(false);
    try {
      rec.start();
    } catch {
      setListening(false);
    }
  };

  const handleSpeakToggle = (msg: AgentMessage) => {
    unlockSpeechOutput();
    if (speakingMsgId === msg.id) {
      stopAllSpeech();
      setSpeakingMsgId(null);
      return;
    }
    void speakHindi(
      msg.text,
      {
        onStart: () => setSpeakingMsgId(msg.id),
        onEnd: () => setSpeakingMsgId((prev) => (prev === msg.id ? null : prev)),
      },
      getSavedVoiceChoice(),
    );
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:justify-end bg-black/50 backdrop-blur-[2px] p-0 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label="हिंदी Gemini AI एजेंट"
    >
      <div className="w-full sm:max-w-md h-[88dvh] sm:h-[680px] sm:max-h-[90dvh] bg-[#F6F8F8] rounded-t-3xl sm:rounded-3xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-[#0F766E] text-white px-5 py-4 flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Bot className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-lg font-bold leading-tight truncate">
                हिंदी Gemini AI एजेंट
              </h2>
              <p className="text-xs text-teal-100 truncate">
                बोलकर या लिखकर सीधे काम करवाएं
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              stopAllSpeech();
              setSpeakingMsgId(null);
              onOpenChange(false);
            }}
            aria-label="AI एजेंट बंद करें"
            className="min-h-[40px] min-w-[40px] rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center shrink-0 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

            {/* Messages */}
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${
                    msg.role === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-[92%] rounded-2xl px-4 py-3 text-sm sm:text-[15px] leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-[#0F766E] text-white rounded-br-md'
                        : msg.urgency === 'emergency'
                          ? 'bg-red-50 text-[#991B1B] border border-red-200 rounded-bl-md'
                          : 'bg-white text-[#112224] border border-slate-200 rounded-bl-md'
                    }`}
                  >
                    <p>{msg.text}</p>

                    {msg.role === 'agent' && (
                      <div className="mt-2 pt-2 border-t border-slate-100 flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => handleSpeakToggle(msg)}
                          className="text-xs font-semibold text-[#0F766E] hover:text-[#115E59] inline-flex items-center gap-1.5"
                        >
                          {speakingMsgId === msg.id ? (
                            <>
                              <Square className="w-3.5 h-3.5 fill-current" />
                              रोकें
                            </>
                          ) : (
                            <>
                              <Volume2 className="w-3.5 h-3.5" />
                              सुनें
                            </>
                          )}
                        </button>
                        {msg.mode === 'local' && (
                          <span className="text-[11px] text-[#4B6063]">ऑफ़लाइन सहायता</span>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Action Confirmation Cards */}
                  {msg.actions && msg.actions.length > 0 && (
                    <div className="w-full max-w-[92%] mt-2 space-y-2">
                      {msg.actions.map((action) => {
                        if (action.type === 'prepare_call') {
                          const waNum = action.dial.replace(/\D/g, '');
                          return (
                            <div
                              key={action.id}
                              className="bg-white border border-slate-200 rounded-2xl p-3 space-y-2"
                            >
                              <p className="text-xs font-semibold text-[#112224]">
                                {action.summary}
                              </p>
                              <div className="flex flex-wrap gap-2">
                                <a
                                  href={`tel:${action.dial}`}
                                  className="flex-1 min-h-[42px] px-3 py-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                                >
                                  <PhoneCall className="w-4 h-4" />
                                  SIM कॉल
                                </a>
                                {waNum.length >= 10 && (
                                  <a
                                    href={`https://wa.me/${waNum}`}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="flex-1 min-h-[42px] px-3 py-2 rounded-xl bg-[#15803D] hover:bg-green-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
                                  >
                                    <MessageCircle className="w-4 h-4" />
                                    WhatsApp
                                  </a>
                                )}
                              </div>
                            </div>
                          );
                        }

                        if (action.type === 'trigger_sos') {
                          return (
                            <button
                              key={action.id}
                              type="button"
                              onClick={() => {
                                onOpenChange(false);
                                onTriggerSos();
                              }}
                              className="w-full min-h-[48px] px-4 py-2.5 rounded-2xl bg-[#DC2626] hover:bg-[#991B1B] text-white text-sm font-bold inline-flex items-center justify-center gap-2"
                            >
                              <ShieldAlert className="w-5 h-5" />
                              {action.summary}
                            </button>
                          );
                        }

                        return (
                          <div
                            key={action.id}
                            className="bg-white border border-slate-200 rounded-2xl p-3 space-y-2.5"
                          >
                            <p className="text-xs sm:text-sm font-semibold text-[#112224]">
                              {action.summary}
                            </p>
                            {action.status === 'done' ? (
                              <p className="text-xs font-bold text-[#15803D] inline-flex items-center gap-1.5">
                                <CheckCircle2 className="w-4 h-4" />
                                सफलतापूर्वक लागू हो गया
                              </p>
                            ) : action.status === 'cancelled' ? (
                              <p className="text-xs text-[#4B6063]">रद्द किया गया</p>
                            ) : (
                              <>
                                {action.status === 'error' && (
                                  <p className="text-xs text-[#991B1B]">
                                    सेव करते समय समस्या आई, दोबारा कोशिश करें।
                                  </p>
                                )}
                                <div className="flex gap-2">
                                  <button
                                    type="button"
                                    disabled={actionBusyId === action.id}
                                    onClick={() => void handleConfirmAction(msg.id, action)}
                                    className="flex-1 min-h-[42px] px-3 py-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 disabled:opacity-60"
                                  >
                                    {actionBusyId === action.id ? (
                                      <Loader2 className="w-4 h-4 animate-spin" />
                                    ) : (
                                      <Check className="w-4 h-4" />
                                    )}
                                    हाँ, लागू करें
                                  </button>
                                  <button
                                    type="button"
                                    disabled={actionBusyId === action.id}
                                    onClick={() =>
                                      updateActionStatus(msg.id, action.id, 'cancelled')
                                    }
                                    className="min-h-[42px] px-4 py-2 rounded-xl bg-[#EEF2F2] hover:bg-slate-200 text-[#112224] text-xs font-semibold"
                                  >
                                    रद्द करें
                                  </button>
                                </div>
                              </>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              ))}

              {sending && (
                <div className="flex items-start">
                  <div className="bg-white border border-slate-200 rounded-2xl rounded-bl-md px-4 py-3 inline-flex items-center gap-2 text-sm text-[#4B6063]">
                    <Loader2 className="w-4 h-4 animate-spin text-[#0F766E]" />
                    एजेंट सोच रहा है...
                  </div>
                </div>
              )}

              <div ref={endRef} />
            </div>

            {/* Quick Hindi Prompts */}
            <div className="px-4 py-2 border-t border-slate-200 bg-white flex gap-2 overflow-x-auto no-scrollbar shrink-0">
              {QUICK_PROMPTS.map((prompt) => (
                <button
                  key={prompt}
                  type="button"
                  disabled={sending}
                  onClick={() => void handleSend(prompt)}
                  className="px-3 py-1.5 rounded-xl bg-[#EEF2F2] hover:bg-slate-200 text-[#112224] text-xs font-medium whitespace-nowrap shrink-0 transition-colors disabled:opacity-50"
                >
                  {prompt}
                </button>
              ))}
            </div>

            {/* Composer */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleSend(input);
              }}
              className="px-3 py-3 border-t border-slate-200 bg-white flex items-center gap-2 pb-[max(0.75rem,env(safe-area-inset-bottom))] shrink-0"
            >
              <button
                type="button"
                onClick={handleMicToggle}
                aria-label={listening ? 'सुनना बंद करें' : 'बोलकर पूछें'}
                className={`min-h-[46px] min-w-[46px] rounded-xl flex items-center justify-center shrink-0 transition-colors ${
                  listening
                    ? 'bg-[#DC2626] text-white animate-pulse'
                    : 'bg-[#EEF2F2] hover:bg-slate-200 text-[#0F766E]'
                }`}
              >
                {listening ? <MicOff className="w-5 h-5" /> : <Mic className="w-5 h-5" />}
              </button>
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="हिंदी में लिखें या माइक दबाएं..."
                className="flex-1 min-w-0 min-h-[46px] px-3.5 py-2 rounded-xl border border-slate-200 bg-[#F6F8F8] text-sm text-[#112224] placeholder:text-[#4B6063] focus:outline-none focus:border-[#0F766E]"
              />
              <button
                type="submit"
                disabled={sending || !input.trim()}
                aria-label="संदेश भेजें"
                className="min-h-[46px] min-w-[46px] rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white flex items-center justify-center shrink-0 transition-colors disabled:opacity-50"
              >
                <Send className="w-5 h-5" />
              </button>
            </form>
          </div>
        </div>
  );
};
