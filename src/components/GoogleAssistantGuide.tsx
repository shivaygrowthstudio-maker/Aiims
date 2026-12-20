import React, { useState } from 'react';
import {
  Mic,
  PhoneCall,
  MessageCircle,
  Copy,
  Check,
  Smartphone,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { EmergencyContact } from '../types/health';

interface GoogleAssistantGuideProps {
  contacts: EmergencyContact[];
  patientName?: string;
}

function normalizeContactLabel(contact: EmergencyContact): {
  saveAs: string;
  hindiName: string;
  command: string;
} {
  const lower = contact.name.toLowerCase();
  if (lower.includes('ravi') || contact.name.includes('रवि')) {
    return {
      saveAs: 'Ravi',
      hindiName: 'रवि विश्नोई',
      command: 'Hey Google, Ravi ko call lagao',
    };
  }
  if (lower.includes('yash') || contact.name.includes('यश')) {
    return {
      saveAs: 'Yash',
      hindiName: 'यश',
      command: 'Hey Google, Yash ko call lagao',
    };
  }
  if (lower.includes('anuj') || contact.name.includes('अनुज')) {
    return {
      saveAs: 'Anuj',
      hindiName: 'अनुज',
      command: 'Hey Google, Anuj ko call lagao',
    };
  }
  if (lower.includes('gudiya') || contact.name.includes('गुड़िया')) {
    return {
      saveAs: 'Gudiya',
      hindiName: 'गुड़िया',
      command: 'Hey Google, Gudiya ko call lagao',
    };
  }
  const short = contact.name.split('(')[0].trim().split(/\s+/)[0] || contact.name;
  return {
    saveAs: short,
    hindiName: contact.name,
    command: `Hey Google, ${short} ko call lagao`,
  };
}

function buildWhatsAppHref(dial: string, patientName: string): string | null {
  const digits = dial.replace(/\D/g, '');
  if (digits.length < 10) return null;
  const full = digits.length === 10 ? `91${digits}` : digits;
  const text = `नमस्ते जी, ${patientName} आपसे बात करना चाहते हैं।`;
  return `https://wa.me/${full}?text=${encodeURIComponent(text)}`;
}

export const GoogleAssistantGuide: React.FC<GoogleAssistantGuideProps> = ({
  contacts,
  patientName = 'महाराज जी',
}) => {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showSetupTips, setShowSetupTips] = useState(false);

  const familyContacts = contacts.filter((c) => {
    const digits = c.dial.replace(/\D/g, '');
    return digits.length >= 10;
  });

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 2000);
    } catch {
      // Clipboard may be unavailable inside restricted iframes
    }
  };

  return (
    <section
      aria-label="Google Assistant और फ्री कॉल गाइड"
      className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-7 space-y-5"
    >
      <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-medium text-[#0F766E] inline-flex items-center gap-1.5">
            <Mic className="w-3.5 h-3.5" />
            100% लाइफटाइम फ्री · बिना किसी रिचार्ज या अतिरिक्त खर्च के
          </p>
          <h2 className="text-2xl font-bold text-[#112224]">
            Google Assistant से बिना टच किए कॉल करें
          </h2>
          <p className="text-base text-[#4B6063]">
            {patientName} के फोन में ये नाम Contacts में सेव कर दें — फिर सिर्फ बोलने पर उनके SIM से
            सीधे फ्री कॉल लगेगी।
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowSetupTips((prev) => !prev)}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-[#EEF2F2] hover:bg-slate-200 text-[#112224] text-sm font-semibold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors"
        >
          <Smartphone className="w-4 h-4 text-[#0F766E]" />
          सेटअप गाइड
          {showSetupTips ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
        </button>
      </div>

      {showSetupTips && (
        <div className="rounded-2xl bg-[#F6F8F8] border border-slate-200 p-4 sm:p-5 space-y-2.5 text-sm text-[#112224]">
          <p className="font-bold text-[#112224]">एक बार का आसान 2-मिनट सेटअप (Android फोन पर):</p>
          <ol className="list-decimal list-inside space-y-1.5 text-[#4B6063] leading-relaxed">
            <li>
              फोन के <strong className="text-[#112224]">Contacts</strong> में नीचे दिए गए exact
              नामों (<strong className="text-[#112224]">Ravi, Yash, Anuj, Gudiya</strong>) से नंबर
              सेव करें।
            </li>
            <li>
              <strong className="text-[#112224]">Google / Gemini ऐप → Settings → Hey Google &amp;
              Voice Match</strong> चालू कर दें ताकि लॉक स्क्रीन पर भी आवाज़ पहचान सके।
            </li>
            <li>
              बोनस (1-टच फोटो कॉल): होम स्क्रीन पर उंगली दबाकर रखें →{' '}
              <strong className="text-[#112224]">Widgets → Contacts → Direct Dial</strong> से चारों
              के फोटो होम स्क्रीन पर लगा दें।
            </li>
          </ol>
        </div>
      )}

      {familyContacts.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {familyContacts.map((contact) => {
            const meta = normalizeContactLabel(contact);
            const waHref = buildWhatsAppHref(contact.dial, patientName);
            const isCopied = copiedId === contact.id;

            return (
              <div
                key={contact.id}
                className="rounded-2xl border border-slate-200 bg-[#F6F8F8]/70 p-4 flex flex-col justify-between gap-3"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-base font-bold text-[#112224] truncate">
                      {meta.hindiName}{' '}
                      <span className="text-xs font-medium text-[#4B6063]">
                        (Contacts नाम: {meta.saveAs})
                      </span>
                    </p>
                    <p className="text-xs font-mono tabular-nums text-[#4B6063] mt-0.5">
                      {contact.phone}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void copyText(contact.id, meta.command)}
                    className="min-h-[36px] px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-[#112224] inline-flex items-center gap-1 shrink-0 transition-colors"
                  >
                    {isCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#15803D]" />
                        कॉपी हुआ
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5 text-[#0F766E]" />
                        कॉपी
                      </>
                    )}
                  </button>
                </div>

                <div className="rounded-xl bg-white border border-slate-200/80 px-3 py-2 text-sm font-medium text-[#0F766E]">
                  “{meta.command}”
                </div>

                <div className="flex items-center gap-2">
                  <a
                    href={`tel:${contact.dial}`}
                    className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-[#15803D] hover:bg-green-800 text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <PhoneCall className="w-4 h-4" />
                    SIM कॉल
                  </a>
                  {waHref && (
                    <a
                      href={waHref}
                      target="_blank"
                      rel="noreferrer"
                      className="flex-1 min-h-[44px] px-3 py-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                    >
                      <MessageCircle className="w-4 h-4" />
                      WhatsApp
                    </a>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
};
