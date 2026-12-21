import { Appointment } from '../types/health';

function toIcsTimestamp(dateStr: string, timeStr: string, addMinutes = 0): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = timeStr.split(':').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1, hh || 9, (mm || 0) + addMinutes, 0);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getFullYear()}${pad(dt.getMonth() + 1)}${pad(dt.getDate())}T${pad(
    dt.getHours(),
  )}${pad(dt.getMinutes())}00`;
}

function escapeIcs(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

export function buildGoogleCalendarUrl(appt: Appointment, patientName?: string): string {
  const start = toIcsTimestamp(appt.date, appt.time, 0);
  const end = toIcsTimestamp(appt.date, appt.time, 45);
  const title = `डॉक्टर अपॉइंटमेंट: ${appt.doctorName}${patientName ? ` (${patientName})` : ''}`;
  const details = `${appt.reason || 'नियमित स्वास्थ्य जांच'}${
    appt.specialty ? `\nविशेषज्ञता: ${appt.specialty}` : ''
  }\nAIIMS HOSPITAL परिवार कैलेंडर से सिंक`;

  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: title,
    dates: `${start}/${end}`,
    details,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

export function downloadAppointmentIcs(appt: Appointment, patientName?: string): void {
  const uid = `aiims-hospital-${appt.id}@aiims-care.local`;
  const dtStamp = toIcsTimestamp(
    new Date().toISOString().slice(0, 10),
    new Date().toTimeString().slice(0, 5),
    0,
  );
  const dtStart = toIcsTimestamp(appt.date, appt.time, 0);
  const dtEnd = toIcsTimestamp(appt.date, appt.time, 45);
  const summary = escapeIcs(
    `डॉक्टर अपॉइंटमेंट: ${appt.doctorName}${patientName ? ` (${patientName})` : ''}`,
  );
  const description = escapeIcs(
    `${appt.reason || 'स्वास्थ्य जांच'}${
      appt.specialty ? ` | विशेषज्ञता: ${appt.specialty}` : ''
    } | AIIMS HOSPITAL`,
  );

  const icsLines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//AIIMS HOSPITAL//Family Health//HI',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${uid}`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:${summary}`,
    `DESCRIPTION:${description}`,
    'BEGIN:VALARM',
    'TRIGGER:-PT2H',
    'ACTION:DISPLAY',
    `DESCRIPTION:${summary} (2 घंटे बाद)`,
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ].join('\r\n');

  const blob = new Blob([icsLines], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `appointment-${appt.date}-${appt.doctorName.replace(/\s+/g, '_')}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
