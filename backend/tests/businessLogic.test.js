import { describe, it, expect } from 'vitest';
import { calculateLineAndSaleTotals } from '../src/services/posService';
import { determineLoyaltyTier, classifyOverdueBucket } from '../src/services/customerService';
import { computeProductStock } from '../src/services/productService';
import { computeTrendPct } from '../src/services/analyticsService';

describe('SmartMart Core Business Logic Unit Tests', () => {
  it('calculates per-product GST, item discounts, bill discount, and loyalty redemption accurately', () => {
    const result = calculateLineAndSaleTotals(
      [
        { productId: 1, quantity: 2, unitPrice: 100, taxRate: 5, discountAmount: 0 },
        { productId: 2, quantity: 1, unitPrice: 200, taxRate: 18, discountAmount: 20 },
      ],
      10,
      25
    );

    // Line 1: 200 net + 10 tax (5%) = 210
    // Line 2: (200 - 20) = 180 net + 32.40 tax (18%) = 212.40
    // Subtotal = 380, Tax = 42.40, Bill Discount = 10, Loyalty = 25 -> Total = 387.40
    expect(result.subtotal).toBe(380);
    expect(result.taxAmount).toBe(42.4);
    expect(result.discountAmount).toBe(10);
    expect(result.loyaltyDiscount).toBe(25);
    expect(result.totalAmount).toBe(387.4);
  });

  it('determines loyalty tiers from configurable thresholds', () => {
    const settings = { silverTierPoints: 500, goldTierPoints: 1500, platinumTierPoints: 3500 };
    expect(determineLoyaltyTier(100, settings)).toBe('BRONZE');
    expect(determineLoyaltyTier(500, settings)).toBe('SILVER');
    expect(determineLoyaltyTier(1600, settings)).toBe('GOLD');
    expect(determineLoyaltyTier(4000, settings)).toBe('PLATINUM');
  });

  it('excludes expired and discarded batches from available sellable stock', () => {
    const future = new Date(Date.now() + 20 * 86400000).toISOString();
    const past = new Date(Date.now() - 2 * 86400000).toISOString();

    const stock = computeProductStock([
      { status: 'ACTIVE', availableQty: 20, reservedQty: 5, expiryDate: future },
      { status: 'ACTIVE', availableQty: 10, reservedQty: 0, expiryDate: past },
      { status: 'DISCARDED', availableQty: 8, reservedQty: 0, expiryDate: future },
    ]);

    expect(stock.availableStock).toBe(15);
    expect(stock.reservedStock).toBe(5);
    expect(stock.expiredStock).toBe(10);
  });

  it('classifies customer credit overdue aging buckets accurately', () => {
    const now = new Date('2026-12-04T12:00:00Z');
    expect(classifyOverdueBucket(null, now)).toEqual({ daysOverdue: 0, agingBucket: 'CURRENT' });
    expect(classifyOverdueBucket('2026-12-06T12:00:00Z', now)).toEqual({ daysOverdue: 0, agingBucket: 'CURRENT' });
    expect(classifyOverdueBucket('2026-12-01T12:00:00Z', now)).toEqual({ daysOverdue: 3, agingBucket: '1-7D' });
    expect(classifyOverdueBucket('2026-11-20T12:00:00Z', now)).toEqual({ daysOverdue: 14, agingBucket: '8-30D' });
    expect(classifyOverdueBucket('2026-10-15T12:00:00Z', now)).toEqual({ daysOverdue: 50, agingBucket: '30D+' });
  });

  it('computes month-over-month trend percentages safely', () => {
    expect(computeTrendPct(1250, 1000)).toBe(25);
    expect(computeTrendPct(750, 1000)).toBe(-25);
    expect(computeTrendPct(500, 0)).toBe(100);
    expect(computeTrendPct(0, 0)).toBe(0);
  });
});
