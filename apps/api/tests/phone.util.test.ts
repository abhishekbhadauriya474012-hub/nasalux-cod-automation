import { describe, it, expect } from 'vitest';
import { normalizePhoneNumber } from '../src/utils/phone.util.js';

describe('Phone Number Normalization Utility', () => {
  it('should normalize 10-digit Indian number without country code', () => {
    expect(normalizePhoneNumber('6261234567')).toBe('+916261234567');
    expect(normalizePhoneNumber('9876543210')).toBe('+919876543210');
  });

  it('should preserve already formatted +91 number', () => {
    expect(normalizePhoneNumber('+916261234567')).toBe('+916261234567');
    expect(normalizePhoneNumber('+919876543210')).toBe('+919876543210');
  });

  it('should normalize 12-digit number starting with 91', () => {
    expect(normalizePhoneNumber('919876543210')).toBe('+919876543210');
    expect(normalizePhoneNumber('916261234567')).toBe('+916261234567');
  });

  it('should normalize 11-digit number starting with 0', () => {
    expect(normalizePhoneNumber('09876543210')).toBe('+919876543210');
  });

  it('should strip spaces, dashes, dots, and parentheses', () => {
    expect(normalizePhoneNumber('+91 6261-234-567')).toBe('+916261234567');
    expect(normalizePhoneNumber('(098) 7654-3210')).toBe('+919876543210');
    expect(normalizePhoneNumber('91 98765.43210')).toBe('+919876543210');
  });

  it('should prevent accidental double pluses', () => {
    expect(normalizePhoneNumber('++916261234567')).toBe('+916261234567');
    expect(normalizePhoneNumber('+++919876543210')).toBe('+919876543210');
  });

  it('should support valid international numbers with country code', () => {
    expect(normalizePhoneNumber('+12025550192')).toBe('+12025550192');
    expect(normalizePhoneNumber('+447911123456')).toBe('+447911123456');
  });

  it('should throw error on invalid phone numbers', () => {
    expect(() => normalizePhoneNumber('')).toThrow();
    expect(() => normalizePhoneNumber('123')).toThrow();
    expect(() => normalizePhoneNumber('invalid-phone')).toThrow();
  });
});
