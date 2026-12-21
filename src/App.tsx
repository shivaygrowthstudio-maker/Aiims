import { useState } from 'react';
import { Bot, LogOut, Loader2, Languages } from 'lucide-react';
import { useFamilyHealth } from './hooks/useFamilyHealth';
import { AppMode } from './types/health';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AuthLanding } from './components/AuthLanding';
import { PatientView } from './components/PatientView';
import { CaregiverTab, CaregiverView } from './components/CaregiverView';
import { SosModal, SosFloatingButton } from './components/SosModal';
import { HindiAiAgent } from './components/HindiAiAgent';
import { PWAInstallButton, OfflineIndicator } from './components/PWAInstallButton';
import { AppLang, LANG_LABELS, LanguageProvider, useLanguage } from './lib/i18n';
import { unlockSpeechOutput } from './lib/voiceAudio';

function AiimsHospitalShell() {
  const health = useFamilyHealth();
  const { lang, setLang, t } = useLanguage();
  const [mode, setMode] = useState<AppMode>('patient');
  const [caregiverTab, setCaregiverTab] = useState<CaregiverTab>('overview');
  const [sosOpen, setSosOpen] = useState(false);
  const [sosSource, setSosSource] = useState<'button' | 'voice'>('button');
  const [agentOpen, setAgentOpen] = useState(false);

  const openCaregiverOcr = () => {
    setCaregiverTab('ocr');
    setMode('caregiver');
  };

  const openSos = (source: 'button' | 'voice') => {
    setSosSource(source);
    setSosOpen(true);
  };

  return (
    <div className="min-h-screen bg-[#F6F8F8] text-[#112224] flex flex-col">
      {/* Clean 3-Zone Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-sm border-b border-slate-200 pt-[env(safe-area-inset-top)]">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-6">
          <a
            href="#top"
            onClick={(e) => {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
            className="text-base sm:text-lg font-bold tracking-tight text-[#112224] whitespace-nowrap shrink-0"
          >
            {t('brand')}
          </a>

          {health.user ? (
            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#4B6063]">
              <button
                type="button"
                onClick={() => setMode('patient')}
                className={`whitespace-nowrap shrink-0 hover:text-[#112224] transition-colors ${
                  mode === 'patient' ? 'text-[#0F766E] font-semibold' : ''
                }`}
              >
                {t('patientNav')}
              </button>
              <button
                type="button"
                onClick={() => setMode('caregiver')}
                className={`whitespace-nowrap shrink-0 hover:text-[#112224] transition-colors ${
                  mode === 'caregiver' ? 'text-[#0F766E] font-semibold' : ''
                }`}
              >
                {t('caregiverNav')}
              </button>
            </nav>
          ) : (
            <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-[#4B6063]">
              <span className="whitespace-nowrap shrink-0">वॉइस साथी</span>
              <span className="whitespace-nowrap shrink-0">SOS सुरक्षा</span>
              <span className="whitespace-nowrap shrink-0">केयरगिवर टीम</span>
            </nav>
          )}

          <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0 min-w-0">
            <PWAInstallButton />
            {health.user ? (
              <button
                type="button"
                onClick={() => void health.logout()}
                className="min-h-[40px] px-2.5 sm:px-4 py-2 text-xs font-semibold text-[#112224] bg-[#EEF2F2] hover:bg-slate-200 rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{t('logout')}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void health.signInWithGoogle()}
                className="min-h-[40px] px-3 sm:px-4 py-2 text-xs font-semibold text-white bg-[#0F766E] hover:bg-[#115E59] rounded-xl whitespace-nowrap shrink-0 transition-colors"
              >
                {t('signIn')}
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main id="top" className="flex-1 max-w-7xl w-full mx-auto px-3.5 sm:px-6 pt-4 sm:pt-6 pb-36">
        {/* Language Toggle Toolbar (Hindi / English for doctors & reports) */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 sm:gap-3 mb-5">
          {health.user ? (
            <div className="inline-flex items-center gap-1 p-1 bg-[#EEF2F2] rounded-xl">
              <button
                type="button"
                onClick={() => setMode('patient')}
                className={`min-h-[42px] px-4 py-2 text-sm font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                  mode === 'patient'
                    ? 'bg-white text-[#112224] shadow-sm'
                    : 'text-[#4B6063] hover:text-[#112224]'
                }`}
              >
                {t('patientMode')}
              </button>
              <button
                type="button"
                onClick={() => setMode('caregiver')}
                className={`min-h-[42px] px-4 py-2 text-sm font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                  mode === 'caregiver'
                    ? 'bg-white text-[#112224] shadow-sm'
                    : 'text-[#4B6063] hover:text-[#112224]'
                }`}
              >
                {t('caregiverMode')}
              </button>
            </div>
          ) : (
            <div />
          )}

          <div className="flex flex-wrap items-center gap-2">
            {health.user && health.familyId && (
              <button
                type="button"
                onClick={() => {
                  unlockSpeechOutput();
                  setAgentOpen(true);
                }}
                aria-label="हिंदी AI एजेंट खोलें"
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 shadow-sm transition-colors"
              >
                <Bot className="w-4 h-4 shrink-0" />
                AI एजेंट
              </button>
            )}

            <div
              className="inline-flex items-center gap-1 p-1 bg-[#EEF2F2] rounded-xl"
              role="group"
              aria-label={t('languageLabel')}
            >
              <Languages className="w-4 h-4 text-[#4B6063] ml-2 mr-1 shrink-0" />
              {(['hi', 'en'] as AppLang[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLang(code)}
                  className={`min-h-[36px] px-3 py-1.5 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 transition-colors ${
                    lang === code
                      ? 'bg-white text-[#0F766E] shadow-sm'
                      : 'text-[#4B6063] hover:text-[#112224]'
                  }`}
                >
                  {LANG_LABELS[code]}
                </button>
              ))}
            </div>
          </div>
        </div>

        {!health.authReady || health.loadingWorkspace ? (
          <div className="min-h-[60vh] flex flex-col items-center justify-center gap-3 text-[#4B6063]">
            <Loader2 className="w-7 h-7 animate-spin text-[#0F766E]" />
            <p className="text-sm font-medium">AIIMS HOSPITAL लोड हो रहा है...</p>
          </div>
        ) : !health.user ? (
          <AuthLanding
            contacts={health.emergencyContacts}
            onSignIn={() => void health.signInWithGoogle()}
            onTriggerSos={() => openSos('button')}
            authError={health.authError}
          />
        ) : mode === 'patient' ? (
          <PatientView
            familyProfile={health.familyProfile}
            medications={health.medications}
            appointments={health.appointments}
            doctors={health.doctors}
            dietItems={health.dietItems}
            emergencyContacts={health.emergencyContacts}
            pendingRxCount={
              health.prescriptions.filter((p) => p.status === 'pending_verification').length
            }
            onSavePendingPrescription={health.savePendingPrescription}
            onOpenCaregiverOcr={openCaregiverOcr}
            onToggleMedication={health.toggleMedicationTaken}
            onSetDietStatus={health.setDietStatus}
            onTriggerSosVoice={() => openSos('voice')}
            onSeedStarter={health.seedStarterPlan}
            seeding={health.seeding}
          />
        ) : (
          <CaregiverView
            familyProfile={health.familyProfile}
            medications={health.medications}
            doctors={health.doctors}
            appointments={health.appointments}
            prescriptions={health.prescriptions}
            dietItems={health.dietItems}
            sosAlerts={health.sosAlerts}
            seeding={health.seeding}
            onSeedStarter={health.seedStarterPlan}
            onToggleMedication={health.toggleMedicationTaken}
            onAddMedication={health.addMedication}
            onDeleteMedication={health.deleteMedication}
            onAddDoctor={health.addDoctor}
            onAddAppointment={health.addAppointment}
            onUpdateAppointmentStatus={health.updateAppointmentStatus}
            onSavePendingPrescription={health.savePendingPrescription}
            onUpdatePendingPrescription={health.updatePendingPrescription}
            onVerifyPrescription={health.verifyPrescription}
            onAddDietItem={health.addDietItem}
            onUpdateSosStatus={health.updateSosStatus}
            onUpdateProfile={health.updateFamilyProfile}
            emergencyContacts={health.emergencyContacts}
            onSaveEmergencyContacts={health.saveEmergencyContacts}
            requestedTab={caregiverTab}
          />
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-5 pb-24 sm:py-5 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-[#4B6063]">
          <span>© 2026 AIIMS HOSPITAL · निजी परिवार स्वास्थ्य ट्रैकर (आधिकारिक AIIMS ऐप नहीं)</span>
          <span>{t('encryptedNote')}</span>
        </div>
      </footer>

      {/* Controlled Hindi Gemini AI Agent Drawer (opened from top toolbar AI एजेंट button) */}
      {health.user && health.familyId && (
        <HindiAiAgent
          open={agentOpen}
          onOpenChange={setAgentOpen}
          familyProfile={health.familyProfile}
          medications={health.medications}
          doctors={health.doctors}
          appointments={health.appointments}
          dietItems={health.dietItems}
          emergencyContacts={health.emergencyContacts}
          onToggleMedication={health.toggleMedicationTaken}
          onAddMedication={health.addMedication}
          onAddAppointment={health.addAppointment}
          onAddDietItem={health.addDietItem}
          onTriggerSos={() => openSos('voice')}
        />
      )}

      {/* Always-Visible Floating SOS Emergency Button (68dp+, bottom-right, aria-label="आपातकालीन मदद") */}
      <SosFloatingButton onTrigger={() => openSos('button')} />

      {/* Subtle Offline Connectivity Indicator */}
      <OfflineIndicator />

      {/* Emergency SOS Modal */}
      <SosModal
        open={sosOpen}
        triggerSource={sosSource}
        familyProfile={health.familyProfile}
        contacts={health.emergencyContacts}
        onClose={() => setSosOpen(false)}
        onConfirmTrigger={async (payload) => {
          if (health.user && health.familyId) {
            await health.createSosAlert(payload);
          }
        }}
      />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <AiimsHospitalShell />
      </LanguageProvider>
    </ErrorBoundary>
  );
}
