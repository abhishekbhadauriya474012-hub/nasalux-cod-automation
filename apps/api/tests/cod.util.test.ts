import { describe, it, expect } from 'vitest';
import { isCODOrder } from '../src/utils/cod.util.js';

describe('COD Detection Utility', () => {
  it('should detect COD by paymentMethod field', () => {
    expect(isCODOrder({ paymentMethod: 'Cash on Delivery' })).toBe(true);
    expect(isCODOrder({ paymentMethod: 'COD' })).toBe(true);
    expect(isCODOrder({ paymentMethod: 'cash_on_delivery' })).toBe(true);
    expect(isCODOrder({ paymentMethod: 'Credit Card' })).toBe(false);
  });

  it('should detect COD by gateway field', () => {
    expect(isCODOrder({ gateway: 'Cash on Delivery (COD)' })).toBe(true);
    expect(isCODOrder({ gateway: 'manual' })).toBe(false);
    expect(isCODOrder({ gateway: 'stripe' })).toBe(false);
  });

  it('should detect COD from payment_gateway_names array', () => {
    expect(isCODOrder({ payment_gateway_names: ['Cash on Delivery'] })).toBe(true);
    expect(isCODOrder({ payment_gateway_names: ['COD', 'Shopify Payments'] })).toBe(true);
    expect(isCODOrder({ payment_gateway_names: ['paypal', 'visa'] })).toBe(false);
  });

  it('should detect COD from source_name (e.g. EasySell COD Form)', () => {
    expect(isCODOrder({ source_name: 'EasySell COD Form' })).toBe(true);
    expect(isCODOrder({ source_name: 'easysell' })).toBe(true);
    expect(isCODOrder({ source_name: 'instagram' })).toBe(false);
  });

  it('should detect COD from order tags', () => {
    expect(isCODOrder({ tags: 'COD, VIP, express' })).toBe(true);
    expect(isCODOrder({ tags: ['cash on delivery', 'urgent'] })).toBe(true);
    expect(isCODOrder({ tags: 'Prepaid, Standard' })).toBe(false);
  });

  it('should detect COD from note_attributes', () => {
    expect(
      isCODOrder({
        note_attributes: [{ name: 'payment_method', value: 'Cash on Delivery' }],
      })
    ).toBe(true);
    expect(
      isCODOrder({
        note_attributes: [{ name: 'is_cod', value: 'true' }],
      })
    ).toBe(true);
  });

  it('should respect direct isCOD boolean flag if provided', () => {
    expect(isCODOrder({ isCOD: true, paymentMethod: 'Credit Card' })).toBe(true);
    expect(isCODOrder({ isCOD: false, paymentMethod: 'Cash on Delivery' })).toBe(false);
  });
});
