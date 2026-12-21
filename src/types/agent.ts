import { MedicationSlot } from './health';

export type AgentAction =
  | {
      id: string;
      type: 'mark_medication_taken';
      medicationId: string;
      medicationName: string;
      taken: boolean;
      summary: string;
      status: 'pending' | 'done' | 'cancelled' | 'error';
    }
  | {
      id: string;
      type: 'add_medication';
      name: string;
      hindiLabel: string;
      dose: string;
      slot: MedicationSlot;
      time: string;
      foodInstruction: string;
      summary: string;
      status: 'pending' | 'done' | 'cancelled' | 'error';
    }
  | {
      id: string;
      type: 'add_appointment';
      doctorName: string;
      specialty: string;
      date: string;
      time: string;
      reason: string;
      summary: string;
      status: 'pending' | 'done' | 'cancelled' | 'error';
    }
  | {
      id: string;
      type: 'add_diet_item';
      label: string;
      dietType: 'recommended' | 'avoid';
      summary: string;
      status: 'pending' | 'done' | 'cancelled' | 'error';
    }
  | {
      id: string;
      type: 'prepare_call';
      name: string;
      phone: string;
      dial: string;
      summary: string;
      status: 'pending' | 'done' | 'cancelled' | 'error';
    }
  | {
      id: string;
      type: 'trigger_sos';
      reason: string;
      summary: string;
      status: 'pending' | 'done' | 'cancelled' | 'error';
    };

export interface AgentMessage {
  id: string;
  role: 'user' | 'agent';
  text: string;
  urgency?: 'normal' | 'warning' | 'emergency';
  actions?: AgentAction[];
  mode?: 'gemini' | 'local';
}
