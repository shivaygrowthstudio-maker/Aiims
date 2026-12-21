import express from 'express';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

function getGeminiApiKey(): string {
  return (process.env.GEMINI_API_KEY || '').trim();
}

function getAiClient(): GoogleGenAI {
  return new GoogleGenAI({
    apiKey: getGeminiApiKey(),
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

const TEXT_OCR_MODELS = ['gemini-helium', 'gemini-3.5-flash-lite'] as const;

function isFallbackEligibleError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return (
    msg.includes('RESOURCE_EXHAUSTED') ||
    msg.includes('429') ||
    msg.includes('NOT_FOUND') ||
    msg.includes('404')
  );
}

async function runWithModelFallback<T>(
  runner: (model: (typeof TEXT_OCR_MODELS)[number]) => Promise<T>,
): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < TEXT_OCR_MODELS.length; i += 1) {
    const model = TEXT_OCR_MODELS[i];
    try {
      return await runner(model);
    } catch (err) {
      lastErr = err;
      const canRetry = i < TEXT_OCR_MODELS.length - 1 && isFallbackEligibleError(err);
      if (!canRetry) throw err;
    }
  }
  throw lastErr;
}

function parseJsonSafe<T>(raw: string): T {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(cleaned) as T;
}

function formatApiError(err: unknown): { status: number; message: string } {
  const msg = err instanceof Error ? err.message : String(err);
  if (msg.includes('API_KEY_INVALID') || msg.includes('PERMISSION_DENIED') || msg.includes('403')) {
    return {
      status: 403,
      message: 'GEMINI_API_KEY अमान्य है या अनुमति नहीं है। कृपया सर्वर Environment में सही key जांचें।',
    };
  }
  if (msg.includes('RESOURCE_EXHAUSTED') || msg.includes('429')) {
    return {
      status: 429,
      message: 'AI कोटा अभी पूरा हो गया है। कृपया थोड़ी देर बाद दोबारा कोशिश करें।',
    };
  }
  if (msg.includes('NOT_FOUND') || msg.includes('404')) {
    return {
      status: 502,
      message: 'चयनित AI मॉडल इस API key पर उपलब्ध नहीं है। कृपया थोड़ी देर बाद प्रयास करें।',
    };
  }
  if (msg.includes('fetch failed') || msg.includes('ETIMEDOUT') || msg.includes('ECONNRESET')) {
    return {
      status: 504,
      message: 'AI सेवा से संपर्क में समय लग रहा है। कृपया दोबारा प्रयास करें।',
    };
  }
  return {
    status: 500,
    message: msg || 'AI सेवा अभी उपलब्ध नहीं है। कृपया थोड़ी देर बाद प्रयास करें।',
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '12mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'aiims-hospital',
      aiConfigured: Boolean(getGeminiApiKey()),
    });
  });

  // 1. Live Hindi AI Voice Companion Q&A + Emergency Intent Trigger
  app.post('/api/voice/ask', async (req, res) => {
    try {
      if (!getGeminiApiKey()) {
        return res.status(503).json({
          error: 'GEMINI_API_KEY कॉन्फ़िगर नहीं है। कृपया सर्वर Environment में जोड़कर री-डिप्लॉय करें।',
        });
      }

      const { query, context } = req.body ?? {};
      if (!query || typeof query !== 'string' || query.trim().length === 0 || query.length > 600) {
        return res.status(400).json({ error: 'कृपया अपना सवाल स्पष्ट रूप से बोलें या चुनें।' });
      }

      const safeContext = context && typeof context === 'object' ? JSON.stringify(context).slice(0, 6000) : '{}';

      const interaction = await runWithModelFallback((model) =>
        getAiClient().interactions.create({
          model,
          store: false,
          generation_config: {
            thinking_level: 'minimal',
          },
        system_instruction: [
          'आप "AIIMS HOSPITAL" परिवार स्वास्थ्य ऐप के युवा, मिलनसार, आदरपूर्ण हिंदी वॉइस असिस्टेंट हैं जो महाराज जी से बात कर रहे हैं।',
          'हमेशा सरल, साफ़, ताज़गी भरी हिंदी (देवनागरी) में बहुत छोटा जवाब दें (अधिकतम 1-2 छोटे वाक्य) ताकि तुरंत बोलकर सुनाया जा सके।',
          'नीचे दिए गए परिवार के हेल्थ डेटा (दवाइयाँ, डॉक्टर अपॉइंटमेंट, खाने-पीने की सलाह, मेडिकल प्रोफाइल, emergencyContacts, doctors) के आधार पर सटीक जवाब दें।',
          'वॉइस कॉलिंग नियम: अगर यूज़र किसी को फोन/कॉल लगाने को कहे (जैसे "रवि को कॉल लगाओ", "Ravi ko phone lagao", "गुड़िया को फोन करो", "यश को कॉल", "अनुज को कॉल", "डॉक्टर साहब को फोन लगाओ", "108/एम्बुलेंस को कॉल", "112 पर कॉल"), तो context में मौजूद emergencyContacts या doctors में से सबसे सही संपर्क चुनकर callTarget में { name, phone, dial } भरें और replyText में कहें कि "जी महाराज जी, मैं अभी [नाम] को कॉल लगा रहा हूँ।" अगर कोई मैच न मिले तो callTarget में name/phone/dial को खाली स्ट्रिंग रखें।',
          'महत्वपूर्ण सुरक्षा नियम: अगर यूज़र कहे कि "तबीयत खराब है", "सीने में दर्द है", "चक्कर आ रहे हैं", "सांस नहीं आ रही", "गिर गया हूँ", "मदद बुलाओ", "SOS", या किसी गंभीर इमरजेंसी का संकेत दे, तो triggerEmergencySos को true और urgency को "emergency" सेट करें और शांत तरीके से तुरंत SOS / 112 मदद बुलाने की सलाह दें।',
          'अगर यूज़र हल्की परेशानी बताए (जैसे सिरदर्द, थोड़ी कमजोरी), तो urgency "warning" रखें और परिवार को बताने की सलाह दें।',
          'बिना मेडिकल डेटा में मौजूद किसी दवाई की नई खुराक अपनी तरफ से न सुझाएं।',
        ].join(' '),
        input: `मरीज़ का सवाल या आदेश: "${query.trim()}"\n\nपरिवार का वर्तमान स्वास्थ्य डेटा और संपर्क सूची (JSON): ${safeContext}`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              replyText: {
                type: 'string',
                description: 'Brief, cheerful, respectful young Hindi (Devanagari) reply (1-2 short sentences) ready to be spoken aloud.',
              },
              triggerEmergencySos: {
                type: 'boolean',
                description: 'True if the patient expresses feeling unwell urgently, chest pain, fall, dizziness, or asking for help/SOS.',
              },
              urgency: {
                type: 'string',
                enum: ['normal', 'warning', 'emergency'],
              },
              suggestedAction: {
                type: 'string',
                description: 'Optional short Hindi label like "SOS मदद बुलाएं" or "कॉल लगाएं" or empty string.',
              },
              callTarget: {
                type: 'object',
                properties: {
                  name: { type: 'string', description: 'Matched contact or doctor name, or empty string if no call requested.' },
                  phone: { type: 'string', description: 'Display phone number, or empty string.' },
                  dial: { type: 'string', description: 'Digits and optional leading + for tel: link, or empty string.' },
                },
                required: ['name', 'phone', 'dial'],
              },
            },
            required: ['replyText', 'triggerEmergencySos', 'urgency', 'suggestedAction', 'callTarget'],
          },
        },
        }),
      );

      const raw = interaction.output_text?.trim();
      if (!raw) {
        return res.status(502).json({ error: 'वॉइस असिस्टेंट से उत्तर नहीं मिला।' });
      }
      const parsed = parseJsonSafe<Record<string, unknown>>(raw);
      return res.json(parsed);
    } catch (err) {
      const formatted = formatApiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  // 2. Smart Prescription & Medical Report AI OCR
  app.post('/api/prescription/ocr', async (req, res) => {
    try {
      if (!getGeminiApiKey()) {
        return res.status(503).json({
          error: 'GEMINI_API_KEY कॉन्फ़िगर नहीं है। कृपया सर्वर Environment में जोड़कर री-डिप्लॉय करें।',
        });
      }

      const { imageBase64, mimeType } = req.body ?? {};
      const allowedMimes = ['image/jpeg', 'image/png', 'image/webp'];
      if (
        !imageBase64 ||
        typeof imageBase64 !== 'string' ||
        imageBase64.length > 9_000_000 ||
        !allowedMimes.includes(mimeType)
      ) {
        return res.status(400).json({
          error: 'कृपया सही प्रिस्क्रिप्शन फोटो (JPG, PNG, या WebP) अपलोड करें।',
        });
      }

      const cleanBase64 = imageBase64.includes(',') ? imageBase64.split(',')[1] : imageBase64;

      const interaction = await runWithModelFallback((model) =>
        getAiClient().interactions.create({
          model,
          store: false,
          generation_config: {
            thinking_level: 'minimal',
          },
        system_instruction: [
          'आप एक सावधान मेडिकल प्रिस्क्रिप्शन OCR सहायक हैं।',
          'फोटो में लिखी दवाइयों के नाम, डोज़, खाने का समय (morning/afternoon/evening/night), भोजन निर्देश (हिंदी में, जैसे नाश्ते के बाद), डॉक्टर का नाम, और खाने-पीने के परहेज़ निकालें।',
          'अगर कोई शब्द अस्पष्ट हो तो अनुमान न लगाएं; notes में लिख दें कि केयरगिवर (Ravi Vishnoi / Yash / Anuj / Gudiya) इसे स्वयं जांच लें।',
          'दवाइयों की सूची अधिकतम 12 रखें और परहेज़ की सूची अधिकतम 8 रखें।',
        ].join(' '),
        input: [
          {
            type: 'image',
            mime_type: mimeType,
            data: cleanBase64,
          },
          {
            type: 'text',
            text: 'इस मेडिकल प्रिस्क्रिप्शन या रिपोर्ट से सारी जानकारी JSON फॉर्मेट में निकालें ताकि केयरगिवर टीम वेरिफाई कर सके।',
          },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string', description: 'Short Hindi/English title for the prescription or report.' },
              doctorName: { type: 'string', description: 'Doctor name if visible, otherwise empty string.' },
              notes: { type: 'string', description: 'Clinical summary or verification caution note in Hindi.' },
              extractedMedicines: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    name: { type: 'string' },
                    hindiLabel: { type: 'string', description: 'Simple Hindi purpose/label e.g. बीपी की गोली' },
                    dose: { type: 'string' },
                    slot: { type: 'string', enum: ['morning', 'afternoon', 'evening', 'night'] },
                    time: { type: 'string', description: '24-hour HH:MM e.g. 08:00' },
                    foodInstruction: { type: 'string', description: 'e.g. नाश्ते के बाद' },
                  },
                  required: ['name', 'hindiLabel', 'dose', 'slot', 'time', 'foodInstruction'],
                },
              },
              dietRestrictions: {
                type: 'array',
                items: { type: 'string' },
                description: 'Dietary advice or restrictions in Hindi.',
              },
            },
            required: ['title', 'doctorName', 'notes', 'extractedMedicines', 'dietRestrictions'],
          },
        },
        }),
      );

      const raw = interaction.output_text?.trim();
      if (!raw) {
        return res.status(502).json({ error: 'प्रिस्क्रिप्शन पढ़ा नहीं जा सका। कृपया साफ़ फोटो लें।' });
      }
      const parsed = parseJsonSafe<{
        title?: unknown;
        doctorName?: unknown;
        notes?: unknown;
        extractedMedicines?: unknown;
        dietRestrictions?: unknown;
      }>(raw);
      return res.json({
        title: String(parsed.title || 'नया प्रिस्क्रिप्शन').slice(0, 140),
        doctorName: String(parsed.doctorName || '').slice(0, 120),
        notes: String(parsed.notes || 'कृपया सेव करने से पहले दवाइयों की जांच करें।').slice(0, 500),
        extractedMedicines: Array.isArray(parsed.extractedMedicines)
          ? parsed.extractedMedicines.slice(0, 12)
          : [],
        dietRestrictions: Array.isArray(parsed.dietRestrictions)
          ? parsed.dietRestrictions.slice(0, 8).map((s: unknown) => String(s).slice(0, 160))
          : [],
      });
    } catch (err) {
      const formatted = formatApiError(err);
      return res.status(formatted.status).json({ error: formatted.message });
    }
  });

  if (process.env.NODE_ENV === 'production' && fs.existsSync(path.join(__dirname, 'dist'))) {
    app.use(express.static(path.join(__dirname, 'dist')));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(__dirname, 'dist', 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`AIIMS HOSPITAL server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start AIIMS HOSPITAL server:', err);
  process.exit(1);
});
