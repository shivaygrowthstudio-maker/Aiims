import React, { useRef, useState } from 'react';
import {
  FileUp,
  CheckCircle2,
  XCircle,
  Loader2,
  ClipboardCheck,
  AlertTriangle,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  CAREGIVER_TEAM,
  ExtractedMedicine,
  MedicationSlot,
  Prescription,
  SLOT_LABELS,
} from '../types/health';
import { useLanguage } from '../lib/i18n';

interface PrescriptionOcrPanelProps {
  prescriptions: Prescription[];
  reviewerName: string;
  onReviewerChange: (name: string) => void;
  onSavePending: (input: {
    title: string;
    doctorName: string;
    notes: string;
    extractedMedicines: ExtractedMedicine[];
    dietRestrictions: string[];
  }) => Promise<void>;
  onUpdatePending: (
    rxId: string,
    updates: {
      notes: string;
      extractedMedicines: ExtractedMedicine[];
      dietRestrictions: string[];
      reviewedByName: string;
    },
  ) => Promise<void>;
  onVerify: (rx: Prescription, action: 'approved' | 'rejected', reviewerName: string) => Promise<void>;
}

export const PrescriptionOcrPanel: React.FC<PrescriptionOcrPanelProps> = ({
  prescriptions,
  reviewerName,
  onReviewerChange,
  onSavePending,
  onUpdatePending,
  onVerify,
}) => {
  const { t } = useLanguage();
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [draft, setDraft] = useState<{
    title: string;
    doctorName: string;
    notes: string;
    extractedMedicines: ExtractedMedicine[];
    dietRestrictions: string[];
  } | null>(null);

  // Full inline edit state for pending verification queue items
  const [editingRxId, setEditingRxId] = useState<string | null>(null);
  const [editBuffer, setEditBuffer] = useState<{
    notes: string;
    extractedMedicines: ExtractedMedicine[];
    dietText: string;
  } | null>(null);
  const [savingEdit, setSavingEdit] = useState(false);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setErrorMsg('कृपया केवल JPG, PNG, या WebP फोटो अपलोड करें।');
      return;
    }
    if (file.size > 6 * 1024 * 1024) {
      setErrorMsg('फ़ाइल का आकार 6MB से कम होना चाहिए।');
      return;
    }

    setAnalyzing(true);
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
          body: JSON.stringify({
            imageBase64: base64,
            mimeType: file.type,
          }),
        });
      } finally {
        window.clearTimeout(timeoutId);
      }

      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        throw new Error(
          'AI फोटो पढ़ना केवल लाइव सर्वर लिंक पर चलता है। कृपया "मैनुअली दवाई जोड़ें" से दवाइयाँ दर्ज करें या पब्लिश किया गया लाइव ऐप खोलें।',
        );
      }

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data?.error || 'AI OCR विश्लेषण पूरा नहीं हो सका।');
      }

      setDraft({
        title: data.title || file.name,
        doctorName: data.doctorName || '',
        notes: data.notes || '',
        extractedMedicines: Array.isArray(data.extractedMedicines) ? data.extractedMedicines : [],
        dietRestrictions: Array.isArray(data.dietRestrictions) ? data.dietRestrictions : [],
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        setErrorMsg('नेटवर्क धीमा होने से समय समाप्त हो गया। कृपया दोबारा प्रयास करें या मैनुअली जोड़ें।');
      } else {
        setErrorMsg(err instanceof Error ? err.message : 'प्रिस्क्रिप्शन पढ़ा नहीं जा सका।');
      }
    } finally {
      setAnalyzing(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const handleSaveToQueue = async () => {
    if (!draft) return;
    setSaving(true);
    setErrorMsg(null);
    try {
      await onSavePending(draft);
      setDraft(null);
      setSuccessMsg(
        'प्रिस्क्रिप्शन वेरिफिकेशन कतार में सेव हो गया है। Ravi Vishnoi / Yash / Anuj / Gudiya द्वारा जांच व एडिट के बाद दवाइयाँ लागू होंगी।',
      );
    } catch {
      setErrorMsg('सेव करते समय समस्या आई। कृपया पुनः प्रयास करें।');
    } finally {
      setSaving(false);
    }
  };

  const updateDraftMed = (idx: number, field: keyof ExtractedMedicine, value: string) => {
    if (!draft) return;
    const next = [...draft.extractedMedicines];
    next[idx] = { ...next[idx], [field]: value };
    setDraft({ ...draft, extractedMedicines: next });
  };

  const startEditingRx = (rx: Prescription) => {
    setEditingRxId(rx.id);
    setEditBuffer({
      notes: rx.notes || '',
      extractedMedicines: rx.extractedMedicines.map((m) => ({ ...m })),
      dietText: rx.dietRestrictions.join('\n'),
    });
  };

  const updateEditMed = (idx: number, field: keyof ExtractedMedicine, value: string) => {
    if (!editBuffer) return;
    const next = [...editBuffer.extractedMedicines];
    next[idx] = { ...next[idx], [field]: value };
    setEditBuffer({ ...editBuffer, extractedMedicines: next });
  };

  const addEditMedRow = () => {
    if (!editBuffer) return;
    setEditBuffer({
      ...editBuffer,
      extractedMedicines: [
        ...editBuffer.extractedMedicines,
        {
          name: '',
          hindiLabel: '',
          dose: '1 गोली',
          slot: 'morning',
          time: '08:00',
          foodInstruction: 'नाश्ते के बाद',
        },
      ],
    });
  };

  const removeEditMedRow = (idx: number) => {
    if (!editBuffer) return;
    setEditBuffer({
      ...editBuffer,
      extractedMedicines: editBuffer.extractedMedicines.filter((_, i) => i !== idx),
    });
  };

  const saveEditBuffer = async (rx: Prescription, alsoApprove = false) => {
    if (!editBuffer) return;
    setSavingEdit(true);
    setErrorMsg(null);
    const cleanedMeds = editBuffer.extractedMedicines
      .filter((m) => m.name.trim().length > 0)
      .slice(0, 15);
    const cleanedDiet = editBuffer.dietText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 10);

    try {
      await onUpdatePending(rx.id, {
        notes: editBuffer.notes,
        extractedMedicines: cleanedMeds,
        dietRestrictions: cleanedDiet,
        reviewedByName: reviewerName,
      });

      if (alsoApprove) {
        await onVerify(
          {
            ...rx,
            notes: editBuffer.notes,
            extractedMedicines: cleanedMeds,
            dietRestrictions: cleanedDiet,
          },
          'approved',
          reviewerName,
        );
        setSuccessMsg('संशोधित प्रिस्क्रिप्शन स्वीकार करके दवाइयाँ सक्रिय कर दी गईं।');
      } else {
        setSuccessMsg('बदलाव सुरक्षित हो गए हैं।');
      }
      setEditingRxId(null);
      setEditBuffer(null);
    } catch {
      setErrorMsg('बदलाव सेव नहीं हो सके। कृपया पुनः प्रयास करें।');
    } finally {
      setSavingEdit(false);
    }
  };

  const pendingList = prescriptions.filter((p) => p.status === 'pending_verification');
  const reviewedList = prescriptions.filter((p) => p.status !== 'pending_verification');

  return (
    <div className="space-y-6">
      {/* Upload Card */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6">
        <div className="flex flex-col gap-4">
          <div>
            <p className="text-xs font-medium text-[#0F766E] mb-1">
              AI OCR · रिपोर्ट व प्रिस्क्रिप्शन स्कैनर
            </p>
            <h2 className="text-xl font-bold text-[#112224]">
              रिपोर्ट और प्रिस्क्रिप्शन अपलोड (AI OCR)
            </h2>
            <p className="text-sm text-[#4B6063] mt-1">
              डॉक्टर की पर्ची या पैथोलॉजी रिपोर्ट की फोटो अपलोड करें — AI दवाइयों का नाम, डोज़, समय और परहेज़ निकाल देगा। लागू करने से पहले केयरगिवर एडिट व वेरिफाई कर सकते हैं।
            </p>
          </div>

          <input
            ref={fileRef}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => void handleFileChange(e)}
            className="hidden"
          />

          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const droppedFile = e.dataTransfer.files?.[0];
              if (droppedFile && fileRef.current) {
                const dt = new DataTransfer();
                dt.items.add(droppedFile);
                fileRef.current.files = dt.files;
                void handleFileChange({
                  target: fileRef.current,
                } as React.ChangeEvent<HTMLInputElement>);
              }
            }}
            onClick={() => !analyzing && fileRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if ((e.key === 'Enter' || e.key === ' ') && !analyzing) {
                e.preventDefault();
                fileRef.current?.click();
              }
            }}
            className="border-2 border-dashed border-[#0F766E]/35 hover:border-[#0F766E] bg-[#F6F8F8] hover:bg-[#EEF2F2]/70 rounded-2xl p-8 text-center transition-colors"
          >
            <div className="w-12 h-12 mx-auto rounded-2xl bg-white border border-slate-200 flex items-center justify-center text-[#0F766E] mb-3">
              {analyzing ? (
                <Loader2 className="w-6 h-6 animate-spin" />
              ) : (
                <FileUp className="w-6 h-6" />
              )}
            </div>
            <p className="text-base font-bold text-[#112224]">
              {analyzing
                ? 'AI रिपोर्ट / प्रिस्क्रिप्शन पढ़ रहा है...'
                : 'रिपोर्ट या प्रिस्क्रिप्शन फोटो यहाँ छोड़ें या क्लिक करके चुनें'}
            </p>
            <p className="text-xs text-[#4B6063] mt-1">
              JPG, PNG, या WebP (अधिकतम 6MB) · सुरक्षित AI OCR विश्लेषण
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-3">
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  fileRef.current?.click();
                }}
                disabled={analyzing}
                className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white font-semibold inline-flex items-center gap-2 whitespace-nowrap transition-colors disabled:opacity-60"
              >
                <FileUp className="w-4 h-4" />
                फोटो अपलोड करें
              </button>
            </div>
          </div>
        </div>

        {errorMsg && (
          <div className="mt-4 rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-[#991B1B] flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}
        {successMsg && (
          <div className="mt-4 rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-[#15803D] flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{successMsg}</span>
          </div>
        )}

        {/* Draft Preview before queuing */}
        {draft && (
          <div className="mt-6 pt-6 border-t border-slate-200 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <h3 className="text-base font-bold text-[#112224]">
                AI द्वारा निकाली गई जानकारी (वेरिफिकेशन हेतु भेजने से पहले एडिट करें)
              </h3>
              <button
                type="button"
                onClick={() => setDraft(null)}
                className="text-sm text-[#4B6063] hover:text-[#112224] underline self-start"
              >
                हटाएं
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs font-medium text-[#4B6063]">शीर्षक</span>
                <input
                  type="text"
                  value={draft.title}
                  onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white"
                />
              </label>
              <label className="block">
                <span className="text-xs font-medium text-[#4B6063]">डॉक्टर का नाम</span>
                <input
                  type="text"
                  value={draft.doctorName}
                  onChange={(e) => setDraft({ ...draft, doctorName: e.target.value })}
                  className="mt-1 w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white"
                />
              </label>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-[#4B6063]">
                  निकाली गई दवाइयाँ ({draft.extractedMedicines.length})
                </p>
                <button
                  type="button"
                  onClick={() =>
                    setDraft({
                      ...draft,
                      extractedMedicines: [
                        ...draft.extractedMedicines,
                        {
                          name: '',
                          hindiLabel: '',
                          dose: '1 गोली',
                          slot: 'morning',
                          time: '08:00',
                          foodInstruction: 'नाश्ते के बाद',
                        },
                      ],
                    })
                  }
                  className="text-xs font-semibold text-[#0F766E] inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> दवाई जोड़ें
                </button>
              </div>
              {draft.extractedMedicines.map((med, i) => (
                <div
                  key={i}
                  className="grid grid-cols-1 sm:grid-cols-6 gap-2 p-3 rounded-xl bg-[#F6F8F8]"
                >
                  <input
                    type="text"
                    value={med.name}
                    onChange={(e) => updateDraftMed(i, 'name', e.target.value)}
                    placeholder="दवाई नाम"
                    className="sm:col-span-2 rounded-lg border border-slate-300 px-2.5 py-2 text-sm bg-white"
                  />
                  <input
                    type="text"
                    value={med.dose}
                    onChange={(e) => updateDraftMed(i, 'dose', e.target.value)}
                    placeholder="डोज़"
                    className="rounded-lg border border-slate-300 px-2.5 py-2 text-sm bg-white"
                  />
                  <select
                    value={med.slot}
                    onChange={(e) => updateDraftMed(i, 'slot', e.target.value as MedicationSlot)}
                    className="rounded-lg border border-slate-300 px-2.5 py-2 text-sm bg-white"
                  >
                    <option value="morning">सुबह</option>
                    <option value="afternoon">दोपहर</option>
                    <option value="evening">शाम</option>
                    <option value="night">रात</option>
                  </select>
                  <input
                    type="time"
                    value={med.time}
                    onChange={(e) => updateDraftMed(i, 'time', e.target.value)}
                    className="rounded-lg border border-slate-300 px-2.5 py-2 text-sm bg-white font-mono"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setDraft({
                        ...draft,
                        extractedMedicines: draft.extractedMedicines.filter((_, idx) => idx !== i),
                      })
                    }
                    className="rounded-lg text-[#4B6063] hover:text-[#DC2626] flex items-center justify-center"
                    aria-label="दवाई हटाएं"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => void handleSaveToQueue()}
              disabled={saving}
              className="min-h-[48px] px-6 py-2.5 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white font-semibold inline-flex items-center gap-2 transition-colors disabled:opacity-60"
            >
              {saving ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ClipboardCheck className="w-4 h-4" />
              )}
              केयरगिवर वेरिफिकेशन कतार में भेजें
            </button>
          </div>
        )}
      </div>

      {/* Pending Verification Queue with FULL EDIT */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h3 className="text-lg font-bold text-[#112224]">
              केयरगिवर वेरिफिकेशन कतार ({pendingList.length})
            </h3>
            <p className="text-xs text-[#4B6063]">
              गलत OCR नाम, डोज़ या समय को “एडिट करें” दबाकर सुधारें और फिर स्वीकार करें
            </p>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <span className="text-[#4B6063] whitespace-nowrap">समीक्षक:</span>
            <select
              value={reviewerName}
              onChange={(e) => onReviewerChange(e.target.value)}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-medium bg-white"
            >
              {CAREGIVER_TEAM.map((m) => (
                <option key={m.id} value={m.name}>
                  {m.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        {pendingList.length === 0 ? (
          <p className="text-sm text-[#4B6063] py-3">
            अभी कोई प्रिस्क्रिप्शन वेरिफिकेशन के लिए लंबित नहीं है।
          </p>
        ) : (
          <div className="space-y-4">
            {pendingList.map((rx) => {
              const isEditing = editingRxId === rx.id && editBuffer !== null;
              return (
                <div
                  key={rx.id}
                  className="border border-amber-200 bg-amber-50/40 rounded-2xl p-5 space-y-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-xs font-medium text-[#B45309]">वेरिफिकेशन लंबित</p>
                      <h4 className="text-base font-bold text-[#112224]">{rx.title}</h4>
                      {rx.doctorName && (
                        <p className="text-xs text-[#4B6063]">डॉक्टर: {rx.doctorName}</p>
                      )}
                    </div>
                    {!isEditing && (
                      <button
                        type="button"
                        onClick={() => startEditingRx(rx)}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white border border-amber-300 text-[#112224] text-xs font-semibold inline-flex items-center gap-1.5 hover:bg-amber-100/60"
                      >
                        <Pencil className="w-3.5 h-3.5 text-[#B45309]" />
                        {t('editBtn')}
                      </button>
                    )}
                  </div>

                  {isEditing && editBuffer ? (
                    <div className="space-y-4 pt-2 border-t border-amber-200">
                      <label className="block">
                        <span className="text-xs font-medium text-[#4B6063]">केयरगिवर नोट</span>
                        <input
                          type="text"
                          value={editBuffer.notes}
                          onChange={(e) =>
                            setEditBuffer({ ...editBuffer, notes: e.target.value })
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                        />
                      </label>

                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-[#4B6063]">
                            दवाइयाँ सुधारें ({editBuffer.extractedMedicines.length})
                          </span>
                          <button
                            type="button"
                            onClick={addEditMedRow}
                            className="text-xs font-semibold text-[#0F766E] inline-flex items-center gap-1"
                          >
                            <Plus className="w-3.5 h-3.5" /> नई पंक्ति जोड़ें
                          </button>
                        </div>

                        {editBuffer.extractedMedicines.map((m, i) => (
                          <div
                            key={i}
                            className="grid grid-cols-1 md:grid-cols-12 gap-2 p-3 rounded-xl bg-white border border-amber-200/80"
                          >
                            <input
                              type="text"
                              value={m.name}
                              onChange={(e) => updateEditMed(i, 'name', e.target.value)}
                              placeholder="दवाई नाम (English)"
                              className="md:col-span-3 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                            />
                            <input
                              type="text"
                              value={m.hindiLabel}
                              onChange={(e) => updateEditMed(i, 'hindiLabel', e.target.value)}
                              placeholder="हिंदी नाम"
                              className="md:col-span-2 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                            />
                            <input
                              type="text"
                              value={m.dose}
                              onChange={(e) => updateEditMed(i, 'dose', e.target.value)}
                              placeholder="डोज़"
                              className="md:col-span-1 rounded-lg border border-slate-300 px-2 py-1.5 text-sm"
                            />
                            <select
                              value={m.slot}
                              onChange={(e) =>
                                updateEditMed(i, 'slot', e.target.value as MedicationSlot)
                              }
                              className="md:col-span-2 rounded-lg border border-slate-300 px-2 py-1.5 text-xs bg-white"
                            >
                              <option value="morning">सुबह</option>
                              <option value="afternoon">दोपहर</option>
                              <option value="evening">शाम</option>
                              <option value="night">रात</option>
                            </select>
                            <input
                              type="time"
                              value={m.time}
                              onChange={(e) => updateEditMed(i, 'time', e.target.value)}
                              className="md:col-span-1 rounded-lg border border-slate-300 px-1.5 py-1.5 text-xs font-mono"
                            />
                            <input
                              type="text"
                              value={m.foodInstruction}
                              onChange={(e) =>
                                updateEditMed(i, 'foodInstruction', e.target.value)
                              }
                              placeholder="निर्देश"
                              className="md:col-span-2 rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                            />
                            <button
                              type="button"
                              onClick={() => removeEditMedRow(i)}
                              className="md:col-span-1 rounded-lg text-[#4B6063] hover:text-[#DC2626] flex items-center justify-center"
                              aria-label="दवाई हटाएं"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>

                      <label className="block">
                        <span className="text-xs font-medium text-[#4B6063]">
                          डाइट परहेज़ (हर पंक्ति में एक नियम)
                        </span>
                        <textarea
                          rows={2}
                          value={editBuffer.dietText}
                          onChange={(e) =>
                            setEditBuffer({ ...editBuffer, dietText: e.target.value })
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
                        />
                      </label>

                      <div className="flex flex-wrap gap-2.5">
                        <button
                          type="button"
                          disabled={savingEdit}
                          onClick={() => void saveEditBuffer(rx, true)}
                          className="min-h-[44px] px-4 py-2 rounded-xl bg-[#15803D] hover:bg-green-800 text-white text-sm font-semibold inline-flex items-center gap-1.5 disabled:opacity-60"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          सुधार सेव करें व लागू करें
                        </button>
                        <button
                          type="button"
                          disabled={savingEdit}
                          onClick={() => void saveEditBuffer(rx, false)}
                          className="min-h-[44px] px-4 py-2 rounded-xl bg-[#0F766E] hover:bg-[#115E59] text-white text-sm font-semibold disabled:opacity-60"
                        >
                          केवल बदलाव सेव करें
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingRxId(null);
                            setEditBuffer(null);
                          }}
                          className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-slate-300 text-[#4B6063] text-sm font-semibold"
                        >
                          {t('cancelBtn')}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      {rx.notes && <p className="text-sm text-[#4B6063]">{rx.notes}</p>}
                      <div className="divide-y divide-amber-200/60">
                        {rx.extractedMedicines.map((m, i) => (
                          <div
                            key={i}
                            className="py-2 flex flex-wrap items-center justify-between gap-2 text-sm"
                          >
                            <span className="font-semibold text-[#112224]">
                              {m.name} {m.hindiLabel ? `(${m.hindiLabel})` : ''}
                            </span>
                            <span className="text-[#4B6063] tabular-nums">
                              {m.dose} · {SLOT_LABELS[m.slot] || m.slot} ({m.time}) ·{' '}
                              {m.foodInstruction}
                            </span>
                          </div>
                        ))}
                      </div>
                      {rx.dietRestrictions.length > 0 && (
                        <p className="text-xs text-[#4B6063]">
                          परहेज़: {rx.dietRestrictions.join(', ')}
                        </p>
                      )}
                      <div className="flex flex-wrap gap-3 pt-1">
                        <button
                          type="button"
                          onClick={() => void onVerify(rx, 'approved', reviewerName)}
                          className="min-h-[44px] px-4 py-2 rounded-xl bg-[#15803D] hover:bg-green-800 text-white text-sm font-semibold inline-flex items-center gap-1.5 transition-colors"
                        >
                          <CheckCircle2 className="w-4 h-4" />
                          {t('approveActivate')}
                        </button>
                        <button
                          type="button"
                          onClick={() => startEditingRx(rx)}
                          className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-50 text-[#112224] text-sm font-semibold inline-flex items-center gap-1.5 transition-colors"
                        >
                          <Pencil className="w-4 h-4" />
                          {t('editBtn')}
                        </button>
                        <button
                          type="button"
                          onClick={() => void onVerify(rx, 'rejected', reviewerName)}
                          className="min-h-[44px] px-4 py-2 rounded-xl bg-white border border-slate-300 hover:bg-red-50 text-[#991B1B] text-sm font-semibold inline-flex items-center gap-1.5 transition-colors"
                        >
                          <XCircle className="w-4 h-4" />
                          {t('rejectBtn')}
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

      {/* Reviewed History */}
      {reviewedList.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6">
          <h3 className="text-base font-bold text-[#112224] mb-3">पूर्व वेरिफिकेशन इतिहास</h3>
          <div className="divide-y divide-slate-100">
            {reviewedList.map((rx) => (
              <div
                key={rx.id}
                className="py-3 flex flex-wrap items-center justify-between gap-2 text-sm"
              >
                <div>
                  <span className="font-semibold text-[#112224]">{rx.title}</span>
                  {rx.doctorName && <span className="text-[#4B6063]"> · {rx.doctorName}</span>}
                </div>
                <span
                  className={`font-medium ${
                    rx.status === 'approved' ? 'text-[#15803D]' : 'text-[#991B1B]'
                  }`}
                >
                  {rx.status === 'approved' ? 'स्वीकृत' : 'अस्वीकृत'}
                  {rx.reviewedByName ? ` · ${rx.reviewedByName}` : ''}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
