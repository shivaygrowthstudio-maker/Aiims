import React, { useEffect, useState } from 'react';
import {
  Lock,
  Plus,
  Trash2,
  RotateCcw,
  CheckCircle2,
  PhoneCall,
} from 'lucide-react';
import { EmergencyContact } from '../types/health';
import { DEFAULT_EMERGENCY_CONTACTS, normalizeDial } from '../lib/encryptedContacts';
import { useLanguage } from '../lib/i18n';

interface SosSettingsPanelProps {
  contacts: EmergencyContact[];
  onSaveContacts: (next: EmergencyContact[]) => Promise<void>;
}

export const SosSettingsPanel: React.FC<SosSettingsPanelProps> = ({
  contacts,
  onSaveContacts,
}) => {
  const { t } = useLanguage();
  const [draft, setDraft] = useState<EmergencyContact[]>(contacts);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDraft(contacts);
  }, [contacts]);
  const [savedMsg, setSavedMsg] = useState(false);
  const [newContact, setNewContact] = useState({
    name: '',
    hindiRole: '',
    phone: '',
    priority: 'family' as 'critical' | 'family',
  });

  const handleFieldChange = (
    idx: number,
    field: keyof EmergencyContact,
    value: string,
  ) => {
    const next = [...draft];
    const updated = { ...next[idx], [field]: value };
    if (field === 'phone') {
      updated.dial = normalizeDial(value);
    }
    next[idx] = updated;
    setDraft(next);
  };

  const handleAddContact = () => {
    if (!newContact.name.trim() || !newContact.phone.trim()) return;
    setDraft((prev) => [
      ...prev,
      {
        id: `c_${Date.now()}`,
        name: newContact.name.trim(),
        hindiRole: newContact.hindiRole.trim() || 'आपातकालीन संपर्क',
        phone: newContact.phone.trim(),
        dial: normalizeDial(newContact.phone),
        priority: newContact.priority,
      },
    ]);
    setNewContact({ name: '', hindiRole: '', phone: '', priority: 'family' });
  };

  const handleRemove = (id: string) => {
    setDraft((prev) => prev.filter((c) => c.id !== id));
  };

  const handleSave = async () => {
    setSaving(true);
    setSavedMsg(false);
    try {
      await onSaveContacts(draft);
      setSavedMsg(true);
      window.setTimeout(() => setSavedMsg(false), 3000);
    } finally {
      setSaving(false);
    }
  };

  const handleResetDefaults = () => {
    setDraft(DEFAULT_EMERGENCY_CONTACTS);
  };

  return (
    <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-[#112224]">
            SOS आपातकालीन नंबर सेटिंग्स (एडिटेबल)
          </h2>
          <p className="text-xs text-[#4B6063] mt-1 inline-flex items-center gap-1.5">
            <Lock className="w-3.5 h-3.5 text-[#0F766E]" />
            {t('encryptedNote')} · ऐप कोड में नंबर हार्डकोड नहीं हैं
          </p>
        </div>
        <button
          type="button"
          onClick={handleResetDefaults}
          className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#EEF2F2] hover:bg-slate-200 text-[#112224] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap self-start"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          डिफ़ॉल्ट सूची लोड करें
        </button>
      </div>

      {/* Editable contact rows */}
      <div className="space-y-3">
        {draft.map((c, idx) => (
          <div
            key={c.id}
            className="grid grid-cols-1 md:grid-cols-12 gap-2.5 p-3.5 rounded-xl bg-[#F6F8F8] border border-slate-200/80 items-center"
          >
            <input
              type="text"
              value={c.name}
              onChange={(e) => handleFieldChange(idx, 'name', e.target.value)}
              placeholder="नाम"
              className="md:col-span-3 rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            />
            <input
              type="text"
              value={c.hindiRole}
              onChange={(e) => handleFieldChange(idx, 'hindiRole', e.target.value)}
              placeholder="भूमिका"
              className="md:col-span-3 rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
            />
            <input
              type="tel"
              value={c.phone}
              onChange={(e) => handleFieldChange(idx, 'phone', e.target.value)}
              placeholder="फोन नंबर"
              className="md:col-span-3 rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white font-mono tabular-nums"
            />
            <select
              value={c.priority}
              onChange={(e) =>
                handleFieldChange(idx, 'priority', e.target.value as 'critical' | 'family')
              }
              className="md:col-span-2 rounded-lg border border-slate-300 px-2.5 py-2 text-xs bg-white font-medium"
            >
              <option value="critical">प्राथमिक (112/108)</option>
              <option value="family">परिवार संपर्क</option>
            </select>
            <div className="md:col-span-1 flex justify-end gap-1">
              <a
                href={`tel:${normalizeDial(c.phone)}`}
                aria-label={`${c.name} को कॉल जांचें`}
                className="p-2 rounded-lg text-[#0F766E] hover:bg-white"
              >
                <PhoneCall className="w-4 h-4" />
              </a>
              <button
                type="button"
                onClick={() => handleRemove(c.id)}
                aria-label="नंबर हटाएं"
                className="p-2 rounded-lg text-[#4B6063] hover:text-[#DC2626] hover:bg-white"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Add new contact */}
      <div className="pt-4 border-t border-slate-200 space-y-3">
        <p className="text-xs font-semibold text-[#4B6063]">+ नया आपातकालीन नंबर जोड़ें</p>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
          <input
            type="text"
            value={newContact.name}
            onChange={(e) => setNewContact({ ...newContact, name: e.target.value })}
            placeholder="नाम (उदा. पड़ोसी शर्मा जी)"
            className="md:col-span-3 rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
          />
          <input
            type="text"
            value={newContact.hindiRole}
            onChange={(e) => setNewContact({ ...newContact, hindiRole: e.target.value })}
            placeholder="संबंध / भूमिका"
            className="md:col-span-3 rounded-xl border border-slate-300 px-3 py-2.5 text-sm"
          />
          <input
            type="tel"
            value={newContact.phone}
            onChange={(e) => setNewContact({ ...newContact, phone: e.target.value })}
            placeholder="+91 98XXXXXXXX"
            className="md:col-span-3 rounded-xl border border-slate-300 px-3 py-2.5 text-sm font-mono"
          />
          <select
            value={newContact.priority}
            onChange={(e) =>
              setNewContact({
                ...newContact,
                priority: e.target.value as 'critical' | 'family',
              })
            }
            className="md:col-span-2 rounded-xl border border-slate-300 px-2.5 py-2.5 text-xs bg-white font-medium"
          >
            <option value="family">परिवार संपर्क</option>
            <option value="critical">प्राथमिक आपातकालीन</option>
          </select>
          <button
            type="button"
            onClick={handleAddContact}
            className="md:col-span-1 min-h-[42px] rounded-xl bg-[#EEF2F2] hover:bg-slate-200 text-[#112224] font-semibold inline-flex items-center justify-center"
            aria-label="नंबर जोड़ें"
          >
            <Plus className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3 pt-2">
        <button
          type="button"
          onClick={() => void handleSave()}
          disabled={saving}
          className="min-h-[46px] px-6 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white font-semibold text-sm transition-colors disabled:opacity-60"
        >
          {saving ? 'एन्क्रिप्ट व सेव हो रहा है...' : 'एन्क्रिप्टेड रूप में सेव करें'}
        </button>
        {savedMsg && (
          <span className="text-sm text-[#15803D] inline-flex items-center gap-1.5 font-medium">
            <CheckCircle2 className="w-4 h-4" />
            सुरक्षित रूप से सेव हो गया
          </span>
        )}
      </div>
    </div>
  );
};
