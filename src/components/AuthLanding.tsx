import React from 'react';
import { ShieldAlert, Mic, FileScan, Users } from 'lucide-react';
import { CAREGIVER_TEAM, EmergencyContact, HERO_IMAGE, PATIENT_AVATAR } from '../types/health';
import { SafeImage } from './SafeImage';

interface AuthLandingProps {
  contacts: EmergencyContact[];
  onSignIn: () => void;
  onTriggerSos: () => void;
  authError: string | null;
}

export const AuthLanding: React.FC<AuthLandingProps> = ({
  contacts,
  onSignIn,
  onTriggerSos,
  authError,
}) => {
  return (
    <div className="space-y-14 pt-6 pb-28 sm:py-10">
      {/* Split Hero */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
        <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
          <div className="flex items-center gap-3.5">
            <SafeImage
              src={PATIENT_AVATAR}
              alt="महाराज जी"
              fallbackLabel="म"
              className="w-16 h-16 rounded-2xl object-cover object-top border border-slate-200 shrink-0"
            />
            <div>
              <p className="text-base font-bold text-[#112224]">महाराज जी</p>
              <p className="text-xs font-medium text-[#0F766E]">
                ज़ीरो-टाइपिंग · वॉइस-फर्स्ट फैमिली हेल्थकेयर
              </p>
            </div>
          </div>
          <h1 className="text-3xl sm:text-5xl font-bold text-[#112224] leading-[1.15] tracking-tight text-balance">
            दवाई, डॉक्टर और आपातकालीन सुरक्षा — सब एक सरल हिंदी आवाज़ में
          </h1>
          <p className="text-base sm:text-lg text-[#4B6063] leading-relaxed max-w-xl">
            AIIMS HOSPITAL महाराज जी के लिए बड़े बटन और बोलकर बात करने वाला हिंदी AI साथी देता है, और Ravi Vishnoi, Yash, Anuj व Gudiya को लाइव डैशबोर्ड, मिस्ड डोज़ अलर्ट और SOS लोकेशन सिंक से जोड़ता है।
          </p>

          {authError && (
            <p className="text-sm text-[#991B1B] bg-red-50 border border-red-200 rounded-xl px-4 py-3">
              {authError}
            </p>
          )}

          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-3 pt-1">
            <button
              type="button"
              onClick={onSignIn}
              className="w-full sm:w-auto min-h-[56px] px-7 py-3.5 rounded-2xl bg-[#0F766E] hover:bg-[#115E59] text-white font-bold text-base inline-flex items-center justify-center transition-colors whitespace-nowrap"
            >
              Google से साइन-इन करें
            </button>
            <button
              type="button"
              onClick={onTriggerSos}
              className="w-full sm:w-auto min-h-[56px] px-6 py-3.5 rounded-2xl bg-[#DC2626] hover:bg-[#991B1B] text-white font-bold text-base inline-flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
            >
              <ShieldAlert className="w-5 h-5" />
              तुरंत SOS कॉल
            </button>
          </div>

          <p className="text-xs text-[#4B6063] font-mono tabular-nums break-words leading-relaxed">
            एन्क्रिप्टेड SOS संपर्क: {contacts.map((c) => c.phone).join(' · ')}
          </p>
        </div>

        <div className="lg:col-span-6 self-center w-full rounded-3xl overflow-hidden border border-slate-200 bg-[#EEF2F2] aspect-[3/2] shadow-sm">
          <SafeImage
            src={HERO_IMAGE}
            alt="AIIMS HOSPITAL भवन का मुख्य प्रवेश द्वार"
            fallbackLabel="A"
            className="w-full h-full object-cover object-center"
          />
        </div>
      </section>

      {/* Core Capabilities Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-px bg-slate-200 border border-slate-200 rounded-2xl overflow-hidden">
        <div className="bg-white p-5 sm:p-6 space-y-2">
          <ShieldAlert className="w-5 h-5 text-[#DC2626]" />
          <h2 className="font-bold text-[#112224]">वन-टच SOS सुरक्षा</h2>
          <p className="text-sm text-[#4B6063]">
            5 सेकंड रद्द काउंटडाउन, लाइव GPS लोकेशन और 112 / 108 व 4 परिवार नंबरों पर तुरंत कॉल।
          </p>
        </div>
        <div className="bg-white p-5 sm:p-6 space-y-2">
          <Mic className="w-5 h-5 text-[#0F766E]" />
          <h2 className="font-bold text-[#112224]">लाइव हिंदी वॉइस साथी</h2>
          <p className="text-sm text-[#4B6063]">
            बोलकर दवाइयाँ, परहेज़ और अपॉइंटमेंट जानें; “तबीयत खराब है” सुनते ही SOS विकल्प।
          </p>
        </div>
        <div className="bg-white p-5 sm:p-6 space-y-2">
          <FileScan className="w-5 h-5 text-[#0F766E]" />
          <h2 className="font-bold text-[#112224]">AI प्रिस्क्रिप्शन OCR</h2>
          <p className="text-sm text-[#4B6063]">
            फोटो से दवाई व डोज़ निकालें और सक्रिय करने से पहले केयरगिवर वेरिफिकेशन पाएं।
          </p>
        </div>
        <div className="bg-white p-5 sm:p-6 space-y-2">
          <Users className="w-5 h-5 text-[#0F766E]" />
          <h2 className="font-bold text-[#112224]">30-मि. एस्केलेशन अलर्ट</h2>
          <p className="text-sm text-[#4B6063]">
            दवाई छूटने पर Ravi Vishnoi, Yash, Anuj व Gudiya के डैशबोर्ड पर तुरंत अलर्ट दिखेगा।
          </p>
        </div>
      </section>

      {/* Caregiver Team Preview */}
      <section className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="text-2xl font-bold text-[#112224]">परिवार केयरगिवर टीम</h2>
            <p className="text-sm text-[#4B6063]">
              सभी चारों सदस्य लाइव डैशबोर्ड व SOS लोकेशन अलर्ट से जुड़े रहते हैं
            </p>
          </div>
          <span className="text-xs font-mono tabular-nums text-[#4B6063]">
            {contacts.length} आपातकालीन संपर्क एन्क्रिप्टेड रूप में सुरक्षित
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {CAREGIVER_TEAM.map((m) => (
            <div key={m.id} className="bg-white border border-slate-200 rounded-2xl p-5 flex items-center gap-4">
              <div className="w-16 h-16 rounded-2xl overflow-hidden shrink-0 border border-slate-200 bg-[#EEF2F2]">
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
                <p className="text-xs text-[#4B6063] font-mono tabular-nums mt-1">
                  {m.phone || 'सेटिंग्स में नंबर जोड़ें'}
                </p>
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
