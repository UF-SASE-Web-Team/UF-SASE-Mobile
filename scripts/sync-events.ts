/// <reference types="node" />

import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

// Types
export type EventType = 'gbm' | 'career' | 'social' | 'service' | 'sports' | 'team' | 'other';

export interface StandardLocation {
  location_name: string;
  address: string | null;
  lat: number | null;
  lng: number | null;
}

export interface ParsedEventLink {
  title: string;
  url: string;
}

export interface ParsedEvent {
  id?: string;
  title: string;
  description: string | null;
  starts_at: string;
  ends_at: string;
  location_name: string;
  address: string | null;
  lat: number | null;
  lng: number | null;
  type: EventType;
  checkin_code?: string;
  points_value: number;
  links: ParsedEventLink[];
}

// Patterns identifying application deadlines, form closures, etc. (to ignore)
const DEADLINE_PATTERNS = [
  /\bapps?\s+close/i,
  /\bapplications?\s+close/i,
  /\bapps?\s+open/i,
  /\bapplications?\s+open/i,
  /\bapps?\s+due\b/i,
  /\bapplications?\s+due\b/i,
  /\bdeadline\b/i,
  /\bdue!\b/i,
  /\bscholarship\s+due/i,
  /\bforms?\s+close/i,
  /\border\s+forms?\b/i,
  /\borders?\s+close/i,
  /\bregistration\s+closes?\b/i,
  /\bsign\s*ups?\s+close\b/i,
  /\brosters?\s+close\b/i,
  /\bcycle\s+\d+\s+closes?\b/i,
];

function isApplicationDeadline(title: string): boolean {
  return DEADLINE_PATTERNS.some((pattern) => pattern.test(title));
}

// Common UF Buildings & Campus Locations Directory
// Formats location_name into short recognizable building codes (e.g. TUR 2319, LIT 0121)
// and address into descriptive full building location + street address.
interface BuildingRule {
  pat: RegExp;
  nameTpl: string;
  addr: string;
  lat: number;
  lng: number;
}

const BUILDING_PATTERNS: BuildingRule[] = [
  {
    pat: /(?:turlington(?:\s+hall)?|turl?)\s*([a-z]?\s*\d+)/i,
    nameTpl: 'TUR $1',
    addr: 'Turlington Hall, 330 Newell Dr, Gainesville, FL 32611',
    lat: 29.6499,
    lng: -82.3439,
  },
  {
    pat: /turlington(?:\s+hall)?/i,
    nameTpl: 'TUR',
    addr: 'Turlington Hall, 330 Newell Dr, Gainesville, FL 32611',
    lat: 29.6499,
    lng: -82.3439,
  },
  {
    pat: /(?:little(?:\s+hall)?|lit)\s*([a-z]?\s*\d+)/i,
    nameTpl: 'LIT $1',
    addr: 'Little Hall, 1400 Stadium Rd, Gainesville, FL 32611',
    lat: 29.6487,
    lng: -82.3406,
  },
  {
    pat: /little(?:\s+hall)?/i,
    nameTpl: 'LIT',
    addr: 'Little Hall, 1400 Stadium Rd, Gainesville, FL 32611',
    lat: 29.6487,
    lng: -82.3406,
  },
  {
    pat: /(?:wei[lm](?:\s+hall)?)\s*([a-z]?\s*\d+)/i,
    nameTpl: 'WEIL $1',
    addr: 'Weil Hall, 1949 Stadium Rd, Gainesville, FL 32611',
    lat: 29.6484,
    lng: -82.3488,
  },
  {
    pat: /wei[lm](?:\s+hall)?/i,
    nameTpl: 'WEIL',
    addr: 'Weil Hall, 1949 Stadium Rd, Gainesville, FL 32611',
    lat: 29.6484,
    lng: -82.3488,
  },
  {
    pat: /npb\s*([a-z]?\s*\d+)/i,
    nameTpl: 'NPB $1',
    addr: 'New Physics Building, 2001 Museum Rd, Gainesville, FL 32611',
    lat: 29.6441,
    lng: -82.3508,
  },
  {
    pat: /mcca\s*([a-z]?\s*\d+)/i,
    nameTpl: 'MCCA $1',
    addr: 'Matherly Hall, 1405 W University Ave, Gainesville, FL 32611',
    lat: 29.6515,
    lng: -82.3424,
  },
  {
    pat: /cse\s*([a-z]?\s*\d+)/i,
    nameTpl: 'CSE $1',
    addr: 'Computer Science & Engineering, 432 Newell Dr, Gainesville, FL 32611',
    lat: 29.6484,
    lng: -82.3441,
  },
  {
    pat: /arrend?ondo\s+cafe/i,
    nameTpl: 'Reitz (Arredondo Cafe)',
    addr: 'J. Wayne Reitz Union, 655 Reitz Union Drive, Gainesville, FL 32611',
    lat: 29.6465,
    lng: -82.3477,
  },
  {
    pat: /matthew\'?s\s+suite/i,
    nameTpl: 'Reitz (Matthews Suite)',
    addr: 'J. Wayne Reitz Union, 655 Reitz Union Drive, Gainesville, FL 32611',
    lat: 29.6465,
    lng: -82.3477,
  },
  {
    pat: /reitz\s+(?:union\s+)?auditorium/i,
    nameTpl: 'Reitz Auditorium',
    addr: 'J. Wayne Reitz Union, 655 Reitz Union Drive, Gainesville, FL 32611',
    lat: 29.6465,
    lng: -82.3477,
  },
  {
    pat: /reitz(?:\s+union)?\s*(?:room\s*)?(\d+)/i,
    nameTpl: 'Reitz $1',
    addr: 'J. Wayne Reitz Union, 655 Reitz Union Drive, Gainesville, FL 32611',
    lat: 29.6465,
    lng: -82.3477,
  },
  {
    pat: /reitz(?:\s+union)?\s+food\s+court/i,
    nameTpl: 'Reitz (Food Court)',
    addr: 'J. Wayne Reitz Union, 655 Reitz Union Drive, Gainesville, FL 32611',
    lat: 29.6465,
    lng: -82.3477,
  },
  {
    pat: /reitz(?:\s+union)?/i,
    nameTpl: 'Reitz',
    addr: 'J. Wayne Reitz Union, 655 Reitz Union Drive, Gainesville, FL 32611',
    lat: 29.6465,
    lng: -82.3477,
  },
  {
    pat: /(?:malachowsky(?:\s+hall)?|mala)\s*([a-z]?\s*\d+)/i,
    nameTpl: 'MALA $1',
    addr: 'Malachowsky Hall, 1889 Museum Rd, Gainesville, FL 32611',
    lat: 29.6445,
    lng: -82.3482,
  },
  {
    pat: /malachowsky(?:\s+hall)?|mala/i,
    nameTpl: 'MALA',
    addr: 'Malachowsky Hall, 1889 Museum Rd, Gainesville, FL 32611',
    lat: 29.6445,
    lng: -82.3482,
  },
  {
    pat: /marston(?:\s+science\s+library|\s+library)?/i,
    nameTpl: 'Marston Library',
    addr: 'Marston Science Library, 444 Newell Dr, Gainesville, FL 32611',
    lat: 29.648,
    lng: -82.3438,
  },
  {
    pat: /(?:herbert\s+wertheim(?:\s+college\s+of\s+engineering)?|wertheim(?:\s+hall)?|wert)\s*([a-z]?\s*\d+)/i,
    nameTpl: 'WERT $1',
    addr: 'Herbert Wertheim College of Engineering, Gainesville, FL 32611',
    lat: 29.6484,
    lng: -82.3488,
  },
  {
    pat: /(?:herbert\s+wertheim(?:\s+college\s+of\s+engineering)?|wertheim(?:\s+hall)?|wert)(?:\s+lobby)?/i,
    nameTpl: 'WERT',
    addr: 'Herbert Wertheim College of Engineering, Gainesville, FL 32611',
    lat: 29.6484,
    lng: -82.3488,
  },
  {
    pat: /flavet\s+field/i,
    nameTpl: 'Flavet Field',
    addr: 'Flavet Field, Woodlawn Dr, Gainesville, FL 32603',
    lat: 29.6468,
    lng: -82.3551,
  },
  {
    pat: /lake\s+wauburg/i,
    nameTpl: 'Lake Wauburg',
    addr: 'Lake Wauburg, 133 Wave Rd, Micanopy, FL 32667',
    lat: 29.5297,
    lng: -82.3023,
  },
  {
    pat: /lake\s+alice(?:\s+field)?/i,
    nameTpl: 'Lake Alice Field',
    addr: 'Lake Alice Field, Museum Rd, Gainesville, FL 32611',
    lat: 29.6429,
    lng: -82.3582,
  },
  {
    pat: /plaza\s+of\s+the\s+americas/i,
    nameTpl: 'Plaza of the Americas',
    addr: 'Plaza of the Americas, Gainesville, FL 32611',
    lat: 29.6504,
    lng: -82.3429,
  },
  {
    pat: /depot\s+park/i,
    nameTpl: 'Depot Park',
    addr: 'Depot Park, 874 SE 4th St, Gainesville, FL 32601',
    lat: 29.6436,
    lng: -82.323,
  },
  {
    pat: /vilano\s+beach/i,
    nameTpl: 'Vilano Beach',
    addr: 'Vilano Beach, St. Augustine, FL 32084',
    lat: 29.9175,
    lng: -81.2987,
  },
  {
    pat: /icbr(?:\s+room)?\s*(\d+)?/i,
    nameTpl: 'ICBR $1',
    addr: 'ICBR Room 189, 2033 Mowry Rd, Gainesville, FL 32608',
    lat: 29.6405,
    lng: -82.3533,
  },
  {
    pat: /seattle\s+convention\s+center/i,
    nameTpl: 'Seattle Convention Center',
    addr: '705 Pike St, Seattle, WA 98101',
    lat: 47.6114,
    lng: -122.3327,
  },
  {
    pat: /4501\s+sw\s+20th\s+ave/i,
    nameTpl: 'Adopt-A-Street',
    addr: '4501 SW 20th Ave, Gainesville, FL 32607',
    lat: 29.6268,
    lng: -82.3882,
  },
];

function unescapeIcs(str: string): string {
  return str
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\');
}

const KNOWN_ACRONYMS = new Set([
  'SASE',
  'UF',
  'ICBR',
  'SC',
  'FAQ',
  'GBM',
  'STEM',
  'TA',
  'EST',
  'EDT',
  'AI',
  'Q&A',
]);

export function toTitleCase(str: string): string {
  const words = str.split(/\s+/).filter(Boolean);
  const isAllCaps = str === str.toUpperCase() && /[A-Z]/.test(str);

  return words
    .map((word, i) => {
      const clean = word.replace(/[^a-zA-Z0-9&]/g, '');
      if (KNOWN_ACRONYMS.has(clean.toUpperCase())) {
        return word.replace(clean, clean.toUpperCase());
      }
      if (isAllCaps || word === word.toUpperCase()) {
        const lower = clean.toLowerCase();
        if (
          i > 0 &&
          [
            'a',
            'an',
            'the',
            'and',
            'but',
            'or',
            'for',
            'nor',
            'on',
            'at',
            'to',
            'by',
            'with',
            'in',
            'of',
          ].includes(lower)
        ) {
          return word.replace(clean, lower);
        }
        return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
      }
      return word;
    })
    .join(' ')
    .trim();
}

export function cleanText(raw: string): string {
  return raw
    .replace(/^[\s\p{Emoji}\u200d\uFE0F•\-–—:;*#~().!?]+/gu, '')
    .replace(/[\s\p{Emoji}\u200d\uFE0F•\-–—:;*#~().!?]+$/gu, '')
    .trim();
}

export function parseLinkTitle(anchorText: string, beforeText: string, url: string): string {
  const cleanAnchor = cleanText(anchorText);
  const cleanBefore = cleanText(beforeText);
  const combined = `${cleanBefore} ${cleanAnchor}`.toLowerCase();

  // 1. High priority semantic categories
  if (combined.includes('carpool')) return 'Carpool Form';
  if (combined.includes('mentor')) return 'Mentor Signup';
  if (combined.includes('potluck')) return 'Potluck Form';
  if (combined.includes('roommate')) return 'Roommate Preferences Form';
  if (combined.includes('food sign-up') || combined.includes('food signup'))
    return 'Food Sign-Up Form';
  if (combined.includes('itinerary')) return 'Full Itinerary';

  // 2. Platform checks
  if (url.includes('discord.gg') || cleanAnchor.toLowerCase().includes('discord')) {
    if (cleanAnchor.toLowerCase().includes('discord') && cleanAnchor.length > 7) {
      return toTitleCase(cleanAnchor);
    }
    return 'Discord';
  }
  if (url.includes('zoom.us')) return 'Zoom Link';

  const isGenericWord = (s: string) =>
    /^(?:here|link|apply|this form|form|click here|url|now)$/i.test(cleanText(s));
  const isGenericRsvp = (s: string) =>
    /^(?:rsvp|sign\s*up|signup|sign-up|register|registration)(?:\s*(?:here|form|link|now|sheet|today))?$/i.test(
      cleanText(s),
    );

  // 3. Anchor text is specific (not just "HERE", "link", etc.)
  if (cleanAnchor && !isGenericWord(cleanAnchor)) {
    if (isGenericRsvp(cleanAnchor)) return 'RSVP Form';
    let candidate = cleanAnchor.replace(/\s+HERE!?$/i, '').trim();
    // If it is just a generic RSVP phrase (e.g. "RSVP form can be found here")
    if (
      /rsvp|can be found/i.test(candidate) &&
      !/lab|tour|workshop|guide|faq|interest|preferences|potluck/i.test(candidate)
    ) {
      return 'RSVP Form';
    }
    candidate = candidate.replace(/^(?:sign\s*up|rsvp|register)\s*:\s*/i, '');
    return toTitleCase(candidate);
  }

  // 4. Anchor is generic, inspect beforeText / combined
  if (
    combined.includes('rsvp') ||
    isGenericRsvp(cleanBefore) ||
    /sign\s*up|signup|register/i.test(combined)
  ) {
    return 'RSVP Form';
  }

  if (cleanBefore) {
    let candidate = cleanBefore
      .replace(
        /^(?:please\s+review|view\s+the|complete\s+the|feel\s+free\s+to\s+review|join\s+the|check\s+out\s+our|review\s+the|reference\s+our)\s+/i,
        '',
      )
      .replace(/^(?:link|form|signup|sign-up|rsvp)\s*:\s*/i, '');

    // Strip trailing parenthetical instructions like "(ask him questions"
    if (/\s*\(/.test(candidate)) {
      candidate = candidate.replace(/\s*\(.*$/, '');
    }

    candidate = candidate.replace(/\s+(?:with|at|for|in|the|a|an|this|form|to)$/i, '').trim();
    if (candidate.includes('.')) candidate = candidate.split('.').pop()!.trim();
    if (candidate.includes('!')) candidate = candidate.split('!').pop()!.trim();
    if (candidate.includes('?')) candidate = candidate.split('?').pop()!.trim();
    candidate = cleanText(candidate);
    if (candidate.length > 0 && !isGenericWord(candidate)) {
      return toTitleCase(candidate);
    }
  }

  // 5. URL pattern fallbacks
  if (url.includes('forms.gle') || url.includes('docs.google.com/forms')) return 'RSVP Form';
  return 'Event Link';
}

export function processDescription(rawHtml: string | undefined): {
  description: string | null;
  links: ParsedEventLink[];
} {
  if (!rawHtml) return { description: null, links: [] };
  let text = unescapeIcs(rawHtml);

  // Normalize HTML block tags into newlines
  text = text.replace(/<\/(p|div|li|h[1-6])>/gi, '\n');
  text = text.replace(/<br\s*[\/]?>/gi, '\n');

  // Insert newlines before inline date/time/location/questions markers
  text = text.replace(/([^\n])((?:📆|📅|🗓️)\s*Dates?:)/giu, '$1\n$2');
  text = text.replace(/([^\n])((?:🕚|⏰|⌚|🕢)\s*(?:[a-z0-9_\-\s]+)?Times?:)/giu, '$1\n$2');
  text = text.replace(/([^\n])((?:📍|📌|💻)\s*(?:[a-z0-9_\-\s]+)?Locations?:)/giu, '$1\n$2');
  text = text.replace(/([^\n])(If you have any questions)/giu, '$1\n\n$2');

  // Decode HTML entities
  text = text
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");

  const rawLines = text.split('\n');
  const filteredLines: string[] = [];
  const rawLinks: ParsedEventLink[] = [];

  for (const rawLine of rawLines) {
    const lineWithoutTags = rawLine.replace(/<[^>]+>/g, '').trim();
    if (!lineWithoutTags) continue;

    // Check if Date, Time, Location line
    if (/^(?:[^\w\s]*\s*)*(?:dates?|date\s*\/\s*time)\s*:/iu.test(lineWithoutTags)) continue;
    if (/^(?:[^\w\s]*\s*)*(?:[a-z0-9_\-\s]+)?times?\s*:/iu.test(lineWithoutTags)) continue;
    if (/^(?:[^\w\s]*\s*)*(?:[a-z0-9_\-\s]+)?locations?\s*:/iu.test(lineWithoutTags)) continue;

    // Detect links on this line
    let lineHasLinks = false;

    // Case A: <a> tags
    if (/<a\s+[^>]*href=/i.test(rawLine)) {
      const anchorRegex = /<a\s+[^>]*href=["']([^"']+)["'][^>]*>(.*?)<\/a>/gi;
      let match: RegExpExecArray | null;
      let lastIndex = 0;

      while ((match = anchorRegex.exec(rawLine)) !== null) {
        lineHasLinks = true;
        const url = match[1].trim();
        const anchor = match[2].replace(/<[^>]+>/g, '').trim();
        const beforeText = rawLine
          .slice(lastIndex, match.index)
          .replace(/<[^>]+>/g, '')
          .trim();
        lastIndex = match.index + match[0].length;

        const title = parseLinkTitle(anchor, beforeText, url);
        rawLinks.push({ title, url });
      }
    } else {
      // Case B: parenthesized or plain URLs
      const parenRegex =
        /(?:([^\n()]+?)\s*)?\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>"{}|\\^`]+)/gi;
      let match: RegExpExecArray | null;
      let lastIndex = 0;

      while ((match = parenRegex.exec(lineWithoutTags)) !== null) {
        lineHasLinks = true;
        if (match[2]) {
          const url = match[2].trim();
          const anchor = (match[1] || '').trim();
          const before = lineWithoutTags.slice(lastIndex, match.index).trim();
          lastIndex = match.index + match[0].length;
          const title = parseLinkTitle(anchor, before, url);
          rawLinks.push({ title, url });
        } else if (match[3]) {
          const url = match[3].replace(/[).,]+$/, '');
          const before = lineWithoutTags.slice(lastIndex, match.index).trim();
          lastIndex = match.index + match[0].length;
          const title = parseLinkTitle('', before, url);
          rawLinks.push({ title, url });
        }
      }
    }

    // If the line contained any links, omit it from the final description
    if (lineHasLinks) {
      continue;
    }

    // Clean up empty section dividers and headers
    if (/^[-–—_*~=]{3,}$/.test(lineWithoutTags)) continue;
    if (
      /^(?:[-–—_*~=]+\s*)*(?:event\s+details|forms\s*&?\s*sign-?ups?|how\s+to\s+register)\s*[:!]*$/iu.test(
        lineWithoutTags,
      )
    ) {
      continue;
    }

    filteredLines.push(lineWithoutTags);
  }

  // Deduplicate links by URL (keeping first occurrence)
  const uniqueLinks: ParsedEventLink[] = [];
  const seenUrls = new Set<string>();
  for (const l of rawLinks) {
    if (!seenUrls.has(l.url)) {
      seenUrls.add(l.url);
      uniqueLinks.push(l);
    }
  }

  const cleanDesc = filteredLines
    .join('\n\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  return { description: cleanDesc || null, links: uniqueLinks };
}

export function cleanDescription(html: string | undefined): string | null {
  return processDescription(html).description;
}

function parseIcsDate(dateStr: string | undefined, defaultOffsetHours = 0): string | null {
  if (!dateStr) return null;
  const clean = dateStr.trim();

  // All-day date (YYYYMMDD)
  if (clean.length === 8 && /^\d{8}$/.test(clean)) {
    const y = clean.slice(0, 4);
    const m = clean.slice(4, 6);
    const d = clean.slice(6, 8);
    // UF is America/New_York (UTC-4 during daylight savings, UTC-5 during standard time)
    const monthNum = parseInt(m, 10);
    const isEDT = monthNum >= 4 && monthNum <= 10;
    const tzOffset = isEDT ? '-04:00' : '-05:00';
    return new Date(`${y}-${m}-${d}T00:00:00${tzOffset}`).toISOString();
  }

  // UTC timestamp (YYYYMMDDTHHMMSSZ)
  if (clean.endsWith('Z')) {
    const match = clean.match(/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/);
    if (match) {
      const [, y, m, d, h, min, s] = match;
      return new Date(Date.UTC(+y, +m - 1, +d, +h, +min, +s)).toISOString();
    }
  }

  // Fallback to standard Date parsing
  const parsed = new Date(clean);
  if (!Number.isNaN(parsed.getTime())) {
    if (defaultOffsetHours) {
      return new Date(parsed.getTime() + defaultOffsetHours * 3600000).toISOString();
    }
    return parsed.toISOString();
  }

  return null;
}

export function extractLocationFromDescription(desc: string | null): string | null {
  if (!desc) return null;
  // Clean HTML tags and decode entities first to prevent leftover tags. Line
  // breaks stay line breaks, so the location ends where its line does.
  const text = unescapeIcs(desc)
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&');
  // Look for "Location: <value>" or "📍 Location: <value>"
  const match = text.match(/Location:\s*([^\n\r•;|]+)/i);
  if (match) {
    let loc = match[1].trim();
    // Strip trailing markers like sign-up links, questions, emojis
    loc = loc.replace(
      /(🔗|\bSign-up\b|\bRSVP\b|\bAttire:\b|\bIf you have any questions\b|--|👔|⏰|🗓️).*/i,
      '',
    );
    loc = loc.replace(/[\s\u00A0.,-]+$/, '').trim();
    if (loc.length > 0 && loc.toLowerCase() !== 'tbd') {
      return loc;
    }
  }
  return null;
}

function resolveStandardLocation(
  rawLocation: string | undefined,
  rawDescription: string | undefined,
): StandardLocation {
  const cleanLoc = rawLocation ? unescapeIcs(rawLocation).trim() : '';
  const descLoc =
    extractLocationFromDescription(rawDescription ? unescapeIcs(rawDescription) : null) || '';
  const locationSource = `${cleanLoc} ${descLoc}`.trim();
  const desc = rawDescription ? unescapeIcs(rawDescription) : '';

  // 1. Check physical buildings first in locationSource
  for (const b of BUILDING_PATTERNS) {
    const m = locationSource.match(b.pat);
    if (m) {
      let locName = b.nameTpl;
      if (locName.includes('$1')) {
        const rm = m[1] ? m[1].replace(/\s+/g, '').toUpperCase() : '';
        locName = locName.replace('$1', rm);
      }
      return {
        location_name: locName.trim(),
        address: b.addr,
        lat: b.lat,
        lng: b.lng,
      };
    }
  }

  // 2. Check Discord specifically in locationSource (or if explicitly a Discord event)
  if (/\bdiscord\b/i.test(locationSource)) {
    const linkMatch = desc.match(/https?:\/\/discord\.(?:gg|com\/invite)\/[^\s\)"<]+/i);
    const chanMatch = desc.match(/#([a-zA-Z0-9_-]+)/);
    const address = linkMatch ? linkMatch[0] : chanMatch ? `#${chanMatch[1]}` : 'SASE Discord';
    return {
      location_name: 'Discord',
      address,
      lat: null,
      lng: null,
    };
  }

  // 3. Check Zoom / Virtual in locationSource
  if (/\bzoom\b/i.test(locationSource) || /\bvirtual\b/i.test(locationSource)) {
    const linkMatch = desc.match(/https?:\/\/[a-zA-Z0-9_-]+\.zoom\.us\/[^\s\)"<]+/i);
    const address = linkMatch ? linkMatch[0] : 'Virtual via Zoom';
    return {
      location_name: 'Zoom',
      address,
      lat: null,
      lng: null,
    };
  }

  // 4. Fallback if a location string was specified
  if (descLoc && descLoc.toLowerCase() !== 'tbd') {
    return { location_name: descLoc, address: null, lat: null, lng: null };
  }
  if (cleanLoc && cleanLoc.toLowerCase() !== 'tbd') {
    return { location_name: cleanLoc, address: null, lat: null, lng: null };
  }

  return { location_name: 'TBD', address: null, lat: null, lng: null };
}

export function classifyEventType(title: string, desc: string | null = ''): EventType {
  const combined = `${title} ${desc || ''}`.toLowerCase();
  const cleanTitle = (title || '').toLowerCase();

  // Strip contact lines so organizer roles (e.g. "@Maryanne | Community Outreach") do not misclassify events
  const descWithoutContacts = (desc || '')
    .replace(/If you have any questions[\s\S]*$/i, '')
    .toLowerCase();
  const bodyCombined = `${title} ${descWithoutContacts}`.toLowerCase();

  // 1. GBM (highest priority)
  if (
    /\bgbm\b/i.test(combined) ||
    /general body meeting/i.test(combined) ||
    /\bgbm\s*\d+/i.test(combined)
  ) {
    return 'gbm';
  }

  // 2. Service (volunteer, community service, cleanups, blood drives)
  if (
    /adopt-a-street|adopt a street/i.test(combined) ||
    /blood drive/i.test(combined) ||
    /\bservice committee\b/i.test(descWithoutContacts) ||
    /\bcommunity service\b/i.test(bodyCombined) ||
    /\b(?:volunteer|volunteering|volunteer\s+with)\b/i.test(cleanTitle) ||
    /\bclean-?up\b/i.test(bodyCombined) ||
    /\b(?:donation|food|clothing|toy)\s+drive\b/i.test(bodyCombined)
  ) {
    return 'service';
  }

  // 3. Sports (athletics, intramural, tournaments, athletic field games)
  // Evaluated before career (so e.g. "Volleyball Workshop" is sports) and before generic social ("Pickleball Social")
  if (
    /\b(?:sports coordinator|sasesports|sase sports)\b/i.test(combined) ||
    /\bpickleball\b/i.test(combined) ||
    /\bvolleyball\b/i.test(combined) ||
    /\b(?:ultimate frisbee|frisbee)\b/i.test(combined) ||
    /\bfield day\b/i.test(combined) ||
    /\bsase-?ian games\b/i.test(combined) ||
    /\b(?:dodgeball|soccer|basketball|tennis|intramurals?)\b/i.test(combined) ||
    (/\btournament\b/i.test(combined) && /\b(?:bump|set|spike|court|ball|team)\b/i.test(combined))
  ) {
    return 'sports';
  }

  // 4. Cultural food / cooking workshops are social, not career
  if (/\b(?:gimbap|kimbap|cooking|baking|culinary)\b/i.test(combined)) {
    return 'social';
  }

  // 5. Welcome orientation / socials
  if (/\bwelcome\b/i.test(cleanTitle)) {
    return 'social';
  }

  // 6. Career / Professional / Academic Development
  if (
    /\b(?:resume|career|interview|elevator pitch|pitch|networking|sponsor|build night|tech talk)\b/i.test(
      combined,
    ) ||
    /\b(?:info session|company info|info zoom|information session)\b/i.test(combined) ||
    /\b(?:industry|internship|internships|internshpe|apply-a-thon)\b/i.test(combined) ||
    /\b(?:headshot|professional headshot)\b/i.test(combined) ||
    /\b(?:research|symposium|poster symposium|lab tour|curbs)\b/i.test(combined) ||
    /\b(?:grad school|graduate school|phd|masters|4\+1)\b/i.test(combined) ||
    /\b(?:class scheduling|degree audit)\b/i.test(combined) ||
    /\b(?:evening with professors|professors|faculty)\b/i.test(combined) ||
    /\bworkshop\b/i.test(combined) ||
    /\bconference\b/i.test(combined)
  ) {
    return 'career';
  }

  // 7. Social
  if (
    /\b(?:social|hunt|scavenger|game|games|banquet|ball run|picnic|retreat|party|dinner|lunch|ice cream|karaoke|potluck)\b/i.test(
      combined,
    ) ||
    /\b(?:speed friending|munch [&+]\s*mingle|beach trip|single\x27s inferno|reunion|welcome|sasegiving|showdown)\b/i.test(
      combined,
    ) ||
    /\b(?:mentor-mentee|mentor mentee|m&m)\b/i.test(combined)
  ) {
    return 'social';
  }

  // 8. Team (internal officer/committee/board meetings)
  if (
    /\b(?:committee meeting|board meeting|general board|executive board|officer meeting)\b/i.test(
      combined,
    )
  ) {
    return 'team';
  }

  return 'other';
}

export function generateEventId(uid?: string, title?: string, startsAt?: string): string {
  const seed = (uid && uid.trim()) || `${(title || '').trim().toLowerCase()}_${startsAt || ''}`;
  const hash = crypto.createHash('sha256').update(seed).digest('hex');
  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

function parseIcsContent(icsData: string): ParsedEvent[] {
  // 1. Unfold lines according to RFC 5545
  const rawLines = icsData.split(/\r?\n/);
  const unfolded: string[] = [];
  for (const line of rawLines) {
    if (line.startsWith(' ') || line.startsWith('\t')) {
      if (unfolded.length > 0) {
        unfolded[unfolded.length - 1] += line.slice(1);
      }
    } else {
      unfolded.push(line);
    }
  }

  // 2. Extract VEVENT blocks
  let inEvent = false;
  let cur: Record<string, string> = {};
  const rawEvents: Record<string, string>[] = [];

  for (const line of unfolded) {
    if (line === 'BEGIN:VEVENT') {
      inEvent = true;
      cur = {};
    } else if (line === 'END:VEVENT') {
      inEvent = false;
      rawEvents.push(cur);
    } else if (inEvent) {
      const idx = line.indexOf(':');
      if (idx !== -1) {
        const fullKey = line.slice(0, idx);
        const val = line.slice(idx + 1);
        const key = fullKey.split(';')[0];
        cur[key] = val;
      }
    }
  }

  // 3. Transform to ParsedEvent
  const parsedEvents: ParsedEvent[] = [];
  let skippedDeadlines = 0;

  for (const raw of rawEvents) {
    const title = unescapeIcs(raw.SUMMARY || 'Untitled Event').trim();

    // Skip application deadlines, form closures, etc.
    if (isApplicationDeadline(title)) {
      skippedDeadlines++;
      continue;
    }

    const rawDesc = raw.DESCRIPTION;
    const { description, links } = processDescription(rawDesc);

    const startsAt = parseIcsDate(raw.DTSTART);
    if (!startsAt) continue;

    let endsAt = parseIcsDate(raw.DTEND);
    if (!endsAt || endsAt <= startsAt) {
      endsAt = new Date(new Date(startsAt).getTime() + 60 * 60 * 1000).toISOString();
    }

    const eventId = generateEventId(raw.UID, title, startsAt);

    // Standardize location: short code for location_name, full address for address
    const standardLoc = resolveStandardLocation(raw.LOCATION, rawDesc);
    const type = classifyEventType(title, description);

    parsedEvents.push({
      id: eventId,
      title,
      description,
      starts_at: startsAt,
      ends_at: endsAt,
      location_name: standardLoc.location_name,
      address: standardLoc.address,
      lat: standardLoc.lat,
      lng: standardLoc.lng,
      type,
      points_value: 1,
      links,
    });
  }

  console.log(`Filtered out ${skippedDeadlines} application/form deadlines.`);

  // Sort chronologically by starts_at
  parsedEvents.sort((a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime());

  return parsedEvents;
}

/**
 * Events SASE held that never made it onto the public calendar. Members checked
 * in to them on the attendance form, so they need to exist in the app for those
 * check-ins to count. Times come from when the check-ins were submitted.
 */
export const OFF_CALENDAR_EVENTS: ParsedEvent[] = [
  {
    id: generateEventId(
      undefined,
      'KUSA x JSA x SASE Volleyball Social',
      '2026-11-06T19:30:00.000Z',
    ),
    title: 'KUSA x JSA x SASE Volleyball Social',
    description: null,
    starts_at: '2026-11-06T19:30:00.000Z',
    ends_at: '2026-11-06T21:30:00.000Z',
    location_name: 'TBD',
    address: null,
    lat: null,
    lng: null,
    type: 'sports',
    points_value: 1,
    links: [],
  },
];

/** Adds the off-calendar events, skipping any the calendar now has, in date order. */
export function withOffCalendarEvents(events: ParsedEvent[]): ParsedEvent[] {
  const ids = new Set(events.map((event) => event.id));
  return [...events, ...OFF_CALENDAR_EVENTS.filter((event) => !ids.has(event.id))].sort(
    (a, b) => new Date(a.starts_at).getTime() - new Date(b.starts_at).getTime(),
  );
}

const DEFAULT_CALENDAR_URL =
  process.env.SASE_CALENDAR_URL ||
  'https://calendar.google.com/calendar/ical/e24a44ee200ef77976669ed34b153649852357066a2137c9a9fb6e0888fad00c%40group.calendar.google.com/public/basic.ics';

async function loadIcsContent(sourceArg?: string): Promise<{ data: string; source: string }> {
  // 1. Explicit argument provided (URL or local file)
  if (sourceArg) {
    if (sourceArg.startsWith('http://') || sourceArg.startsWith('https://')) {
      console.log(`Fetching ICS from URL: ${sourceArg}`);
      const res = await fetch(sourceArg);
      if (!res.ok) {
        throw new Error(`Failed to fetch ICS from ${sourceArg}: ${res.status} ${res.statusText}`);
      }
      return { data: await res.text(), source: sourceArg };
    }

    let filePath = sourceArg;
    if (filePath.startsWith('~/')) {
      filePath = path.join(os.homedir(), filePath.slice(2));
    } else {
      filePath = path.resolve(filePath);
    }
    console.log(`Reading ICS from file: ${filePath}`);
    return { data: fs.readFileSync(filePath, 'utf-8'), source: filePath };
  }

  // 2. Default: fetch live from the SASE Google Calendar URL
  console.log(`Fetching live calendar from SASE Google Calendar...`);
  try {
    const res = await fetch(DEFAULT_CALENDAR_URL);
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} ${res.statusText}`);
    }
    const data = await res.text();
    return { data, source: DEFAULT_CALENDAR_URL };
  } catch (err: any) {
    console.warn(
      `Could not reach Google Calendar URL (${err?.message}). Checking local fallbacks...`,
    );
    const defaultHomeIcs = path.join(os.homedir(), 'Downloads', 'sase.ics');
    if (fs.existsSync(defaultHomeIcs)) {
      console.log(`Using fallback: ${defaultHomeIcs}`);
      return { data: fs.readFileSync(defaultHomeIcs, 'utf-8'), source: defaultHomeIcs };
    }
    const localIcs = path.resolve('./sase.ics');
    if (fs.existsSync(localIcs)) {
      console.log(`Using fallback: ${localIcs}`);
      return { data: fs.readFileSync(localIcs, 'utf-8'), source: localIcs };
    }
    throw err;
  }
}

function escapeSqlString(val: string | null): string {
  if (val === null || val === undefined) return 'NULL';
  return `'${val.replace(/'/g, "''")}'`;
}

export function generateSql(events: ParsedEvent[]): string {
  if (events.length === 0) {
    return '-- No events to seed.\n';
  }

  const sqlParts: string[] = ['BEGIN;'];

  const lines: string[] = [
    '-- Generated SASE Events Seed',
    'INSERT INTO public.events (',
    '  id,',
    '  title,',
    '  description,',
    '  type,',
    '  starts_at,',
    '  ends_at,',
    '  location_name,',
    '  address,',
    '  lat,',
    '  lng,',
    '  points_value',
    ') VALUES',
  ];

  const values = events.map((e, i) => {
    const isLast = i === events.length - 1;
    return (
      `  (` +
      `'${e.id}', ` +
      `${escapeSqlString(e.title)}, ` +
      `${escapeSqlString(e.description)}, ` +
      `'${e.type}', ` +
      `'${e.starts_at}'::timestamptz, ` +
      `'${e.ends_at}'::timestamptz, ` +
      `${escapeSqlString(e.location_name)}, ` +
      `${escapeSqlString(e.address)}, ` +
      `${e.lat !== null ? e.lat : 'NULL'}, ` +
      `${e.lng !== null ? e.lng : 'NULL'}, ` +
      `${e.points_value}` +
      `)${isLast ? '' : ','}`
    );
  });

  const onConflict = [
    'ON CONFLICT (id) DO UPDATE SET',
    '  title = EXCLUDED.title,',
    '  description = EXCLUDED.description,',
    '  type = EXCLUDED.type,',
    '  starts_at = EXCLUDED.starts_at,',
    '  ends_at = EXCLUDED.ends_at,',
    '  location_name = EXCLUDED.location_name,',
    '  address = EXCLUDED.address,',
    '  lat = EXCLUDED.lat,',
    '  lng = EXCLUDED.lng,',
    '  points_value = EXCLUDED.points_value;',
  ].join('\n');

  sqlParts.push(`${lines.join('\n')}\n${values.join('\n')}\n${onConflict}`);

  // Collect links
  const allLinks: { eventId: string; title: string; url: string; displayOrder: number }[] = [];
  const eventIdsWithLinks = new Set<string>();

  for (const e of events) {
    if (e.id && e.links && e.links.length > 0) {
      eventIdsWithLinks.add(e.id);
      e.links.forEach((l, idx) => {
        allLinks.push({
          eventId: e.id!,
          title: l.title,
          url: l.url,
          displayOrder: idx,
        });
      });
    }
  }

  if (allLinks.length > 0) {
    const deleteIds = Array.from(eventIdsWithLinks)
      .map((id) => `'${id}'`)
      .join(', ');

    sqlParts.push(
      `-- Clean existing links for the seeded events to avoid duplicate links\nDELETE FROM public.event_links\nWHERE event_id IN (${deleteIds});`,
    );

    const linkLines: string[] = [
      '-- Generated SASE Event Links Seed',
      'INSERT INTO public.event_links (',
      '  event_id,',
      '  title,',
      '  url,',
      '  display_order',
      ') VALUES',
    ];
    const linkValues = allLinks.map((l, i) => {
      const isLast = i === allLinks.length - 1;
      return (
        `  (` +
        `'${l.eventId}', ` +
        `${escapeSqlString(l.title)}, ` +
        `${escapeSqlString(l.url)}, ` +
        `${l.displayOrder}` +
        `)${isLast ? ';' : ','}`
      );
    });
    sqlParts.push(`${linkLines.join('\n')}\n${linkValues.join('\n')}`);

    sqlParts.push(
      [
        '-- Link event.rsvp to active RSVP form links',
        'UPDATE public.events e',
        'SET rsvp = el.id',
        'FROM public.event_links el',
        'WHERE el.event_id = e.id',
        "  AND (el.title ILIKE '%rsvp%' OR el.title ILIKE '%sign%up%')",
        '  AND e.rsvp IS DISTINCT FROM el.id;',
      ].join('\n'),
    );
  }

  sqlParts.push('COMMIT;\n');

  return `${sqlParts.join('\n\n')}\n`;
}

export async function main(overrideArgs?: string[]) {
  const args = overrideArgs || process.argv.slice(2);
  const isSql = args.includes('--sql');
  const isDryRun = args.includes('--dry-run');
  const fileArg = args.find((a) => !a.startsWith('--'));

  const { data: rawData, source } = await loadIcsContent(fileArg);
  console.log(`Loaded calendar data from: ${source}`);

  const events = withOffCalendarEvents(parseIcsContent(rawData));
  console.log(`Parsed ${events.length} valid events from ICS (excluding application deadlines).`);

  const typeCounts = events.reduce(
    (acc, e) => {
      acc[e.type] = (acc[e.type] || 0) + 1;
      return acc;
    },
    {} as Record<string, number>,
  );
  console.log('Event breakdown by type:', typeCounts);

  const locatedCount = events.filter((e) => e.location_name !== 'TBD').length;
  console.log(`Resolved locations for ${locatedCount} of ${events.length} events.`);

  const totalLinks = events.reduce((acc, e) => acc + (e.links ? e.links.length : 0), 0);
  console.log(`Extracted ${totalLinks} links across ${events.length} events.`);

  const sql = generateSql(events);

  if (isSql) {
    console.log('\n--- SQL Output ---\n');
    console.log(sql);
  } else if (isDryRun) {
    console.log('\n🔍 [DRY RUN] Generated SQL preview:');
    console.log(`   Events: ${events.length} | Links: ${totalLinks}`);
    console.log('   (No files written)');
  } else {
    const seedPath06 = path.resolve('supabase/seeds/06_events.sql');
    const seedPathLegacy = path.resolve('supabase/seeds/events.sql');
    fs.mkdirSync(path.dirname(seedPath06), { recursive: true });
    fs.writeFileSync(seedPath06, sql, 'utf-8');
    if (fs.existsSync(seedPathLegacy)) {
      fs.writeFileSync(seedPathLegacy, sql, 'utf-8');
    }
    console.log(`\n✨ Successfully generated SQL seeds:`);
    console.log(`   • ${seedPath06}`);
    console.log(`\nTo deploy events to production, run: node scripts/seed.ts --prod --only=events`);
  }
}

const isMain =
  (typeof require !== 'undefined' && require.main === module) ||
  Boolean(process.argv[1] && process.argv[1].includes('sync-events'));

if (isMain) {
  main().catch((err) => {
    console.error('Fatal error:', err);
    process.exit(1);
  });
}
