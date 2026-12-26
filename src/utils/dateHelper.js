/**
 * Auto-formats typed date inputs across the app:
 * - Typing "11122006" -> "11/12/2006"
 * - Progressive typing: "111" -> "11/1", "1112" -> "11/12", "11122006" -> "11/12/2006"
 * - Cleanly supports backspace right across "/" without re-locking.
 */
export function formatTypedDate(rawValue, prevValue = '') {
  const raw = String(rawValue ?? '');
  const prev = String(prevValue ?? '');

  // Convert ISO YYYY-MM-DD cleanly into DD/MM/YYYY instead of garbling it
  const isoMatch = raw.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  }

  // If user is deleting a trailing slash, don't immediately re-insert it
  if (raw.length < prev.length && prev.endsWith('/') && raw === prev.slice(0, -1)) {
    return raw;
  }

  // Allow users to explicitly type short day/month with slashes like "1/12/2006"
  if (raw.includes('/')) {
    const cleaned = raw.replace(/[^\d/]/g, '').replace(/\/{2,}/g, '/');
    const parts = cleaned.split('/');
    if (parts.length <= 3 && parts[0].length <= 2 && (parts[1] === undefined || parts[1].length <= 2)) {
      const p0 = parts[0].slice(0, 2);
      if (parts.length === 1) return p0;
      const p1 = (parts[1] || '').slice(0, 2);
      if (parts.length === 2) return `${p0}/${p1}`;
      const p2 = (parts[2] || '').slice(0, 4);
      return `${p0}/${p1}/${p2}`;
    }
  }

  const digits = raw.replace(/\D/g, '').slice(0, 8);
  if (digits.length >= 5) {
    return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
  }
  if (digits.length >= 3) {
    return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  }
  return digits;
}

/**
 * Auto-formats 4-digit typed time ("1130" -> "11:30", preserving AM/PM if typed).
 */
export function formatTypedTime(rawValue, prevValue = '') {
  const raw = String(rawValue ?? '');
  const prev = String(prevValue ?? '');
  if (raw.length < prev.length) return raw;

  const ampmMatch = raw.match(/(am|pm|a|p)$/i);
  const digitPart = raw.replace(/[^0-9:]/g, '');
  if (!digitPart.includes(':')) {
    const d = digitPart.replace(/\D/g, '').slice(0, 4);
    if (d.length === 3) {
      const formatted = `0${d.slice(0, 1)}:${d.slice(1)}`;
      return ampmMatch ? `${formatted} ${ampmMatch[0].toUpperCase()}` : formatted;
    }
    if (d.length === 4) {
      const formatted = `${d.slice(0, 2)}:${d.slice(2)}`;
      return ampmMatch ? `${formatted} ${ampmMatch[0].toUpperCase()}` : formatted;
    }
  }
  return raw;
}

/**
 * Converts stored "YYYY-MM-DD" or "DD/MM/YYYY" cleanly into "DD/MM/YYYY" for display & editing.
 */
export function toDisplayDmy(val) {
  const s = String(val || '').trim();
  if (!s) return '';
  const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  }
  return formatTypedDate(s);
}

/**
 * Formats "DD/MM/YYYY" or "YYYY-MM-DD" cleanly to "02 Jul 2026" for badges.
 */
export function formatPrettyDateLabel(val) {
  const s = String(val || '').trim();
  if (!s) return '';
  let dt = null;
  const dmy = s.match(/^(\d{1,2})[\/\-\.](\d{1,2})[\/\-\.](\d{2,4})$/);
  if (dmy) {
    let y = Number(dmy[3]);
    if (y < 100) y += 2000;
    const month = Number(dmy[2]);
    const day = Number(dmy[1]);
    if (month < 1 || month > 12) return s;
    const maxDay = new Date(y, month, 0).getDate();
    if (day < 1 || day > maxDay) return s;
    dt = new Date(y, month - 1, day);
  } else {
    dt = new Date(s + (s.length === 10 ? 'T00:00:00' : ''));
  }
  if (!dt || Number.isNaN(dt.getTime())) return s;
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}
