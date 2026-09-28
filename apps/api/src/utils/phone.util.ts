/**
 * Normalizes phone numbers to standard E.164 format.
 * Primary focus on Indian phone numbers (+91), while supporting international formats.
 */
export function normalizePhoneNumber(rawPhone: string): string {
  if (!rawPhone || typeof rawPhone !== 'string') {
    throw new Error('Phone number must be a valid non-empty string');
  }

  // 1. Remove all whitespace, hyphens, brackets, dots, and unwanted non-digit chars except '+'
  let cleaned = rawPhone.trim().replace(/[\s\-\(\)\.]/g, '');

  // 2. Remove accidental double/multiple leading pluses (e.g. "++91...")
  cleaned = cleaned.replace(/^\++/, '+');

  // If already starts with '+', validate and return
  if (cleaned.startsWith('+')) {
    const digitsOnly = cleaned.slice(1);
    if (!/^\d{7,15}$/.test(digitsOnly)) {
      throw new Error(`Invalid phone number digits: ${rawPhone}`);
    }
    return `+${digitsOnly}`;
  }

  // 3. Handle Indian formats without leading '+'
  // e.g. "09876543210" (11 digits starting with 0) -> "+919876543210"
  if (cleaned.startsWith('0') && cleaned.length === 11) {
    const withoutZero = cleaned.slice(1);
    if (/^\d{10}$/.test(withoutZero)) {
      return `+91${withoutZero}`;
    }
  }

  // e.g. "919876543210" (12 digits starting with 91) -> "+919876543210"
  if (cleaned.startsWith('91') && cleaned.length === 12) {
    return `+${cleaned}`;
  }

  // e.g. "9876543210" or "6261234567" (Standard 10-digit Indian mobile number) -> "+919876543210"
  if (/^\d{10}$/.test(cleaned)) {
    return `+91${cleaned}`;
  }

  // If generic international digits without '+' (e.g., 11 to 15 digits), prefix with '+'
  if (/^\d{11,15}$/.test(cleaned)) {
    return `+${cleaned}`;
  }

  throw new Error(`Unable to normalize phone number format: "${rawPhone}"`);
}
