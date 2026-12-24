// Builds the text of the calendar file (iCalendar, RFC 5545) that calendar apps subscribe to.
import type { Database } from '../_shared/supabase-generated.types.ts';

export type FeedEvent = Database['public']['Functions']['calendar_feed_events']['Returns'][number];

/** `all`: the feed with every event that isn't declined, instead of only the accepted ones. */
export function buildCalendar(events: FeedEvent[], all: boolean): string {
  const now = new Date();
  const dtstamp = formatDateUTC(now);

  // ICS bauen (UTC-Variante; am stabilsten und ohne VTIMEZONE-Probleme)
  let ics =
    [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//yourdomain//user-ical//DE',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      all ? 'X-WR-CALNAME:Roundnet Events (alle)' : 'X-WR-CALNAME:Roundnet Events',
      'X-WR-TIMEZONE:UTC',
    ].join('\r\n') + '\r\n';

  for (const e of events) {
    const uid = `${e.id}@yourdomain`;
    const dtStart = formatDateUTC(e.startingDateTime);
    const dtEnd = formatDateUTC(e.endDateTime);

    // Without the mark, an event still waiting for an answer looks like one the user said yes to.
    const title = e.unanswered ? `${e.title ?? 'Event'} (ohne Antwort)` : (e.title ?? 'Event');

    const locLines = icsLocationLines(JSON.parse(e.place));

    ics +=
      [
        'BEGIN:VEVENT',
        `UID:${uid}`,
        `DTSTAMP:${dtstamp}`,
        `DTSTART:${dtStart}`,
        `DTEND:${dtEnd}`,
        `SUMMARY:${icsEscape(title)}`,
        ...locLines,
        e.description ? `DESCRIPTION:${icsEscape(e.description)}` : null,
        `LAST-MODIFIED:${dtstamp}`,
        'END:VEVENT',
      ]
        .filter(Boolean)
        .join('\r\n') + '\r\n';
  }

  ics += 'END:VCALENDAR\r\n';
  return foldLines(ics);
}

function icsEscape(text: string) {
  return (text ?? '')
    .replaceAll('\\', '\\\\')
    .replaceAll(';', '\\;')
    .replaceAll(',', '\\,')
    .replaceAll('\r', '')
    .replaceAll('\n', '\\n');
}

function foldLines(s: string) {
  // iCal: maximal 75 octets pro Zeile; simpel: auf 74 Zeichen umbrechen mit CRLF + Space
  const lines = s.split('\r\n');
  const out: string[] = [];
  for (const line of lines) {
    if (line.length <= 74) {
      out.push(line);
      continue;
    }
    let rest = line;
    while (rest.length > 74) {
      out.push(rest.slice(0, 74));
      rest = ' ' + rest.slice(74);
    }
    out.push(rest);
  }
  return out.join('\r\n');
}

function formatDateUTC(d: string | Date) {
  const dt = typeof d === 'string' ? new Date(d) : d;
  // YYYYMMDDTHHMMSSZ
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${dt.getUTCFullYear()}${pad(dt.getUTCMonth() + 1)}${pad(dt.getUTCDate())}T${pad(dt.getUTCHours())}${pad(dt.getUTCMinutes())}${pad(dt.getUTCSeconds())}Z`;
}

// Wandelt dein JSON-Location-Objekt in ICS-Zeilen um
function icsLocationLines(loc: any): string[] {
  if (!loc) return [];

  // name
  const lines: string[] = [];

  // GEO (RFC5545: "lat;lon")
  if (loc?.lat && loc?.lon && loc?.name) {
    lines.push(`LOCATION:${icsEscape(loc.name)}`);
    lines.push(`GEO:${loc.lat};${loc.lon}`);

    // Parameter values with , ; or : must be quoted, and may not contain quotes themselves.
    const param = `"${String(loc.name).replaceAll('"', "'")}"`;
    lines.push(
      `X-APPLE-STRUCTURED-LOCATION;VALUE=URI;X-ADDRESS=${param};X-APPLE-RADIUS=49;X-TITLE=${param}:geo:${loc.lat},${loc.lon}`
    );
  }

  return lines;
}
