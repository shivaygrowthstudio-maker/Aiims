import React, { useEffect, useRef, useState } from 'react';
import {
  PhoneCall,
  MapPin,
  MessageCircle,
  Send,
  ShieldAlert,
  X,
  Volume2,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { EmergencyContact, FamilyProfile } from '../types/health';
import { useLanguage } from '../lib/i18n';

interface SosModalProps {
  open: boolean;
  triggerSource: 'button' | 'voice';
  familyProfile: FamilyProfile | null;
  contacts: EmergencyContact[];
  onClose: () => void;
  onConfirmTrigger: (payload: {
    triggerSource: 'button' | 'voice';
    locationText: string;
    mapsUrl: string;
    note: string;
  }) => Promise<void>;
}

export const SosModal: React.FC<SosModalProps> = ({
  open,
  triggerSource,
  familyProfile,
  contacts,
  onClose,
  onConfirmTrigger,
}) => {
  const [phase, setPhase] = useState<'countdown' | 'dispatched'>('countdown');
  const [secondsLeft, setSecondsLeft] = useState(5);
  const [locating, setLocating] = useState(false);
  const [locationText, setLocationText] = useState('GPS लोकेशन ली जा रही है...');
  const [mapsUrl, setMapsUrl] = useState('');
  const [savingAlert, setSavingAlert] = useState(false);
  const [alertSaved, setAlertSaved] = useState(false);
  const dispatchedRef = useRef(false);

  const medicalLine = `रोगी: ${familyProfile?.patientName || 'महाराज जी'} | ब्लड ग्रुप: ${
    familyProfile?.bloodGroup || 'B+'
  } | बीमारी: ${familyProfile?.conditions || 'उच्च रक्तचाप/शुगर'} | एलर्जी: ${
    familyProfile?.allergies || 'पेनिसिलिन'
  }`;

  const emergencyMessage = encodeURIComponent(
    `आपातकालीन मदद की ज़रूरत है! (SOS Alert)\n${medicalLine}\n${
      mapsUrl ? `लाइव GPS लोकेशन: ${mapsUrl}` : `पता/स्थिति: ${locationText}`
    }\nकृपया तुरंत कॉल करें या पहुँचें। — AIIMS HOSPITAL (Family Care)`,
  );

  // Reset when modal opens
  useEffect(() => {
    if (!open) {
      dispatchedRef.current = false;
      setPhase('countdown');
      setSecondsLeft(5);
      setAlertSaved(false);
      setLocationText('GPS लोकेशन ली जा रही है...');
      setMapsUrl('');
      return;
    }

    // Grab GPS location immediately
    setLocating(true);
    if (typeof navigator !== 'undefined' && navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = pos.coords.latitude.toFixed(5);
          const lng = pos.coords.longitude.toFixed(5);
          setLocationText(`अक्षांश ${lat}, देशांतर ${lng}`);
          setMapsUrl(`https://maps.google.com/?q=${lat},${lng}`);
          setLocating(false);
        },
        () => {
          setLocationText(familyProfile?.address || 'GPS अनुमति नहीं मिली — कृपया घर का पता जांचें');
          setMapsUrl('');
          setLocating(false);
        },
        { enableHighAccuracy: true, timeout: 6000 },
      );
    } else {
      setLocationText(familyProfile?.address || 'ब्राउज़र GPS उपलब्ध नहीं है');
      setLocating(false);
    }
  }, [open, familyProfile?.address]);

  // Countdown timer to prevent accidental tap
  useEffect(() => {
    if (!open || phase !== 'countdown') return;
    if (secondsLeft <= 0) {
      setPhase('dispatched');
      return;
    }
    const timer = window.setTimeout(() => {
      setSecondsLeft((prev) => prev - 1);
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [open, phase, secondsLeft]);

  // Persist alert once dispatched
  useEffect(() => {
    if (!open || phase !== 'dispatched' || dispatchedRef.current) return;
    dispatchedRef.current = true;
    setSavingAlert(true);
    void onConfirmTrigger({
      triggerSource,
      locationText,
      mapsUrl,
      note:
        triggerSource === 'voice'
          ? 'वॉइस असिस्टेंट के ज़रिए आपातकालीन मदद मांगी गई।'
          : 'वन-टच SOS बटन से अलर्ट भेजा गया।',
    })
      .then(() => {
        setAlertSaved(true);
      })
      .catch(() => {
        // Error handled upstream / non-blocking during emergency dialing
      })
      .finally(() => {
        setSavingAlert(false);
      });
  }, [open, phase, triggerSource, locationText, mapsUrl, onConfirmTrigger]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sos-dialog-title"
    >
      <div className="w-full max-w-2xl max-h-[90dvh] overflow-y-auto bg-white rounded-3xl border border-red-200 shadow-2xl">
        <div className="bg-[#DC2626] text-white px-4 sm:px-6 py-4 sm:py-5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <ShieldAlert className="w-8 h-8 shrink-0" />
            <div>
              <h2 id="sos-dialog-title" className="text-xl sm:text-2xl font-bold leading-tight">
                {phase === 'countdown'
                  ? 'आपातकालीन SOS अलर्ट शुरू हो रहा है'
                  : 'आपातकालीन मदद सक्रिय (SOS Active)'}
              </h2>
              <p className="text-sm text-red-100 mt-0.5">
                {phase === 'countdown'
                  ? 'गलती से दब गया हो तो नीचे रद्द करें दबाएं'
                  : 'Ravi Vishnoi, Yash, Anuj व Gudiya को अलर्ट भेज दिया गया है'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="बंद करें"
            className="min-h-[44px] min-w-[44px] rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {phase === 'countdown' ? (
          <div className="p-8 text-center">
            <div className="w-28 h-28 mx-auto rounded-full bg-red-50 border-4 border-[#DC2626] flex items-center justify-center mb-5">
              <span className="text-5xl font-bold font-mono tabular-nums text-[#DC2626]">
                {secondsLeft}
              </span>
            </div>
            <p className="text-lg font-semibold text-[#112224] mb-2">
              {secondsLeft} सेकंड में लाइव लोकेशन अलर्ट और इमरजेंसी कॉलिंग खुल जाएगी
            </p>
            <p className="text-sm text-[#4B6063] mb-8">
              लोकेशन स्थिति: {locating ? 'GPS खोजा जा रहा है...' : locationText}
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[56px] px-8 py-3 rounded-2xl bg-[#EEF2F2] hover:bg-slate-200 text-[#112224] font-bold text-lg transition-colors"
              >
                रद्द करें (Cancel)
              </button>
              <button
                type="button"
                onClick={() => setPhase('dispatched')}
                className="min-h-[56px] px-8 py-3 rounded-2xl bg-[#DC2626] hover:bg-[#991B1B] text-white font-bold text-lg transition-colors"
              >
                अभी तुरंत अलर्ट भेजें
              </button>
            </div>
          </div>
        ) : (
          <div className="p-6 space-y-6">
            {/* Live Alert Status Summary */}
            <div className="rounded-2xl bg-red-50 border border-red-200 p-4 space-y-2">
              <div className="flex items-start gap-2.5 text-[#991B1B] font-semibold">
                {alertSaved ? (
                  <CheckCircle2 className="w-5 h-5 shrink-0 mt-0.5 text-[#15803D]" />
                ) : (
                  <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
                )}
                <span>
                  {savingAlert
                    ? 'केयरगिवर डैशबोर्ड पर लाइव अलर्ट सेव हो रहा है...'
                    : alertSaved
                      ? 'लाइव डैशबोर्ड अलर्ट Ravi Vishnoi, Yash, Anuj और Gudiya के लिए रिकॉर्ड हो गया है।'
                      : 'तुरंत नीचे दिए गए नंबरों पर कॉल और WhatsApp/SMS भेजें।'}
                </span>
              </div>
              <div className="flex items-center gap-2 text-sm text-[#112224] pt-1">
                <MapPin className="w-4 h-4 text-[#DC2626] shrink-0" />
                <span className="break-words">{locationText}</span>
              </div>
              {mapsUrl && (
                <a
                  href={mapsUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-block text-sm font-semibold text-[#0F766E] underline"
                >
                  Google Maps में लाइव लोकेशन खोलें
                </a>
              )}
              <p className="text-xs text-[#4B6063] pt-1 border-t border-red-200/70">
                मेडिकल जानकारी: {medicalLine}
              </p>
            </div>

            {/* Speakerphone reminder + Critical Call Buttons */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-3">
                <h3 className="text-base font-bold text-[#112224]">
                  1. तुरंत इमरजेंसी कॉल लगाएं
                </h3>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-[#4B6063]">
                  <Volume2 className="w-3.5 h-3.5" />
                  कॉल लगने पर स्पीकरफोन चालू करें
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {contacts.map((c) => (
                  <a
                    key={c.id}
                    href={`tel:${c.dial}`}
                    className={`min-h-[60px] flex items-center justify-between px-4 py-3 rounded-2xl border font-semibold transition-colors ${
                      c.priority === 'critical'
                        ? 'bg-[#B91C1C] text-white border-[#B91C1C] hover:bg-[#991B1B]'
                        : 'bg-white text-[#112224] border-slate-200 hover:bg-[#EEF2F2]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-base font-bold truncate">{c.name}</div>
                      <div
                        className={`text-xs font-mono tabular-nums ${
                          c.priority === 'critical' ? 'text-red-100' : 'text-[#4B6063]'
                        }`}
                      >
                        {c.phone}
                      </div>
                    </div>
                    <PhoneCall className="w-5 h-5 shrink-0 ml-2" />
                  </a>
                ))}
              </div>
            </div>

            {/* WhatsApp & SMS Alert Share */}
            <div>
              <h3 className="text-base font-bold text-[#112224] mb-3">
                2. सभी परिवार नंबरों पर लोकेशन व मेडिकल अलर्ट भेजें
              </h3>
              {(() => {
                const familyContacts = contacts.filter((c) => c.priority === 'family');
                const primaryWa = (familyContacts[0]?.dial || contacts[0]?.dial || '').replace(/\D/g, '');
                const smsTargets = familyContacts.map((c) => c.dial).join(',');
                return (
                  <div className="flex flex-col sm:flex-row gap-3">
                    <a
                      href={`https://wa.me/${primaryWa}?text=${emergencyMessage}`}
                      target="_blank"
                      rel="noreferrer"
                      className="flex-1 min-h-[52px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#15803D] hover:bg-green-800 text-white font-semibold transition-colors"
                    >
                      <MessageCircle className="w-5 h-5" />
                      WhatsApp पर {familyContacts[0]?.name.split(' ')[0] || 'परिवार'} को भेजें
                    </a>
                    <a
                      href={`sms:${smsTargets}?body=${emergencyMessage}`}
                      className="flex-1 min-h-[52px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white font-semibold transition-colors"
                    >
                      <Send className="w-5 h-5" />
                      सभी {familyContacts.length} नंबरों पर SMS अलर्ट
                    </a>
                  </div>
                );
              })()}
              <p className="text-xs text-[#4B6063] mt-3">
                सुरक्षा नोट: यह ऐप बिना किसी शुल्क या बाहरी सेटअप के सीधे आपके फोन के SIM डायलर, SMS और WhatsApp से सुरक्षित रूप से जुड़ता है।
              </p>
            </div>

            <div className="pt-2 flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[48px] px-6 py-2.5 rounded-xl bg-[#EEF2F2] hover:bg-slate-200 text-[#112224] font-semibold transition-colors"
              >
                स्क्रीन बंद करें
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

interface SosButtonProps {
  onTrigger: () => void;
}

export const SosFloatingButton: React.FC<SosButtonProps> = ({ onTrigger }) => {
  const { t } = useLanguage();
  const [holding, setHolding] = useState(false);
  const timerRef = useRef<number | null>(null);
  const triggeredByHoldRef = useRef(false);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const startHold = () => {
    triggeredByHoldRef.current = false;
    setHolding(true);
    timerRef.current = window.setTimeout(() => {
      timerRef.current = null;
      triggeredByHoldRef.current = true;
      setHolding(false);
      onTrigger();
    }, 1800);
  };

  const cancelHold = () => {
    setHolding(false);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  };

  const handleClick = () => {
    if (triggeredByHoldRef.current) {
      triggeredByHoldRef.current = false;
      return;
    }
    onTrigger();
  };

  return (
    <button
      type="button"
      onClick={handleClick}
      onPointerDown={startHold}
      onPointerUp={cancelHold}
      onPointerLeave={cancelHold}
      onPointerCancel={cancelHold}
      aria-label="आपातकालीन मदद"
      title="आपातकालीन मदद"
      className={`fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-[max(1rem,env(safe-area-inset-right))] z-40 min-h-[68px] min-w-[68px] px-5 sm:px-6 py-3.5 rounded-full bg-[#B91C1C] hover:bg-[#991B1B] text-white font-bold border-2 border-white shadow-2xl flex items-center justify-center gap-2 transition-transform active:scale-95 ${
        holding ? 'scale-105 ring-4 ring-red-300' : ''
      }`}
    >
      <ShieldAlert className="w-7 h-7 shrink-0" />
      <span className="text-base sm:text-lg tracking-tight whitespace-nowrap">
        {holding ? t('sosHoldText') : t('sosButtonText')}
      </span>
    </button>
  );
};
