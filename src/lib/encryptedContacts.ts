import { EmergencyContact } from '../types/health';

export const DEFAULT_EMERGENCY_CONTACTS: EmergencyContact[] = [
  {
    id: 'national',
    name: 'नेशनल इमरजेंसी (112)',
    hindiRole: 'तुरंत पुलिस / एम्बुलेंस / मदद',
    phone: '112',
    dial: '112',
    priority: 'critical',
  },
  {
    id: 'ambulance',
    name: 'एम्बुलेंस (108)',
    hindiRole: 'आपातकालीन चिकित्सा वाहन',
    phone: '108',
    dial: '108',
    priority: 'critical',
  },
  {
    id: 'fam1',
    name: 'Ravi Vishnoi (परिवार 1)',
    hindiRole: 'प्राइमरी केयरगिवर',
    phone: '+91 9897676469',
    dial: '+919897676469',
    priority: 'family',
  },
  {
    id: 'fam2',
    name: 'Yash (परिवार 2)',
    hindiRole: 'केयरगिवर संपर्क',
    phone: '+91 6397610587',
    dial: '+916397610587',
    priority: 'family',
  },
  {
    id: 'fam3',
    name: 'Anuj (परिवार 3)',
    hindiRole: 'केयरगिवर संपर्क',
    phone: '+91 9259638078',
    dial: '+919259638078',
    priority: 'family',
  },
  {
    id: 'fam4',
    name: 'Gudiya (परिवार 4)',
    hindiRole: 'केयरगिवर संपर्क',
    phone: '+91 9027792144',
    dial: '+919027792144',
    priority: 'family',
  },
];

const STORAGE_KEY = 'sahara_care_encrypted_contacts_v1';
const KEY_STORAGE = 'sahara_care_crypto_key_v1';

function bytesToBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const buf = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buf).set(bytes);
  return buf;
}

async function getOrCreateCryptoKey(familyScope?: string): Promise<CryptoKey | null> {
  if (typeof window === 'undefined' || !window.crypto?.subtle) {
    return null;
  }

  // When synced with a familyId, derive a deterministic AES-256-GCM key via PBKDF2
  // so the encrypted payload can also be decrypted across devices in the same workspace.
  if (familyScope) {
    const enc = new TextEncoder();
    const baseKey = await window.crypto.subtle.importKey(
      'raw',
      enc.encode(`sahara-care:${familyScope}:emergency-contacts`),
      'PBKDF2',
      false,
      ['deriveKey'],
    );
    return window.crypto.subtle.deriveKey(
      {
        name: 'PBKDF2',
        salt: enc.encode('sahara-care-sos-salt-v1'),
        iterations: 100000,
        hash: 'SHA-256',
      },
      baseKey,
      { name: 'AES-GCM', length: 256 },
      false,
      ['encrypt', 'decrypt'],
    );
  }

  const stored = window.localStorage.getItem(KEY_STORAGE);
  if (stored) {
    try {
      const raw = base64ToBytes(stored);
      return await window.crypto.subtle.importKey(
        'raw',
        toArrayBuffer(raw),
        { name: 'AES-GCM' },
        false,
        ['encrypt', 'decrypt'],
      );
    } catch {
      // Regenerate below
    }
  }

  const generated = window.crypto.getRandomValues(new Uint8Array(32));
  window.localStorage.setItem(KEY_STORAGE, bytesToBase64(generated));
  return window.crypto.subtle.importKey(
    'raw',
    toArrayBuffer(generated),
    { name: 'AES-GCM' },
    false,
    ['encrypt', 'decrypt'],
  );
}

export function normalizeDial(phone: string): string {
  return phone.replace(/[^\d+]/g, '');
}

export async function encryptContacts(
  contacts: EmergencyContact[],
  familyScope?: string,
): Promise<string> {
  const key = await getOrCreateCryptoKey(familyScope);
  const json = JSON.stringify(contacts);
  if (!key) {
    return `plain:${bytesToBase64(new TextEncoder().encode(json))}`;
  }
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const cipher = await window.crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    new TextEncoder().encode(json),
  );
  return `aesgcm:${bytesToBase64(iv)}:${bytesToBase64(new Uint8Array(cipher))}`;
}

export async function decryptContacts(
  payload: string,
  familyScope?: string,
): Promise<EmergencyContact[] | null> {
  if (!payload || typeof payload !== 'string') return null;

  try {
    if (payload.startsWith('plain:')) {
      const raw = base64ToBytes(payload.slice(6));
      const parsed = JSON.parse(new TextDecoder().decode(raw));
      return Array.isArray(parsed) ? (parsed as EmergencyContact[]) : null;
    }

    if (payload.startsWith('aesgcm:')) {
      const parts = payload.split(':');
      if (parts.length !== 3) return null;
      const key = await getOrCreateCryptoKey(familyScope);
      if (!key) return null;
      const iv = base64ToBytes(parts[1]);
      const data = base64ToBytes(parts[2]);
      const plain = await window.crypto.subtle.decrypt(
        { name: 'AES-GCM', iv: toArrayBuffer(iv) },
        key,
        toArrayBuffer(data),
      );
      const parsed = JSON.parse(new TextDecoder().decode(plain));
      return Array.isArray(parsed) ? (parsed as EmergencyContact[]) : null;
    }
  } catch {
    return null;
  }
  return null;
}

export async function loadLocalEncryptedContacts(): Promise<EmergencyContact[]> {
  if (typeof window === 'undefined') return DEFAULT_EMERGENCY_CONTACTS;
  const raw = window.localStorage.getItem(STORAGE_KEY);
  if (!raw) return DEFAULT_EMERGENCY_CONTACTS;
  const decoded = await decryptContacts(raw);
  if (!decoded || decoded.length === 0) return DEFAULT_EMERGENCY_CONTACTS;
  return decoded.map((c) => {
    const digits = c.phone.replace(/\D/g, '');
    if (digits.endsWith('9259638078') && c.name.includes('Gudiya')) {
      return { ...c, name: 'Anuj (परिवार 3)', hindiRole: 'परिवार आपातकालीन संपर्क' };
    }
    if (digits.endsWith('9027792144') && c.name.includes('आपातकालीन फैमिली नंबर 4')) {
      return { ...c, name: 'Gudiya (परिवार 4)', hindiRole: 'केयरगिवर संपर्क' };
    }
    return c;
  });
}

export async function saveLocalEncryptedContacts(contacts: EmergencyContact[]): Promise<void> {
  if (typeof window === 'undefined') return;
  const encrypted = await encryptContacts(contacts);
  window.localStorage.setItem(STORAGE_KEY, encrypted);
}
