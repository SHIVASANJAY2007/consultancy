import { describe, it, expect, beforeEach } from 'vitest';
import { parseSmsCommand, buildSmsSpeech, buildMissingLocationMessage, buildSmsSpeechPlan } from '../../frontend/src/services/smsNlu.js';
import { dispatchRequest, configureExternalDb, setDbCache } from '../../frontend/src/services/mockBackend.js';
import { buildInitialMockDb } from '../../frontend/src/services/mockSeedData.js';

describe('SMS Voice-Guided Product Picking NLU & Session Workflow', () => {
  const sampleItems = [
    { productId: 1, productName: 'Ponni Boiled Rice 5kg', productNameTa: 'பொன்னி புழுங்கல் அரிசி 5 கிலோ', unitCode: 'pkt', requiredQty: 2, position: 'Rack number 10' },
    { productId: 3, productName: 'Tata Iodized Salt 1kg', productNameTa: 'டாடா உப்பு 1 கிலோ', unitCode: 'pkt', requiredQty: 3, position: null },
  ];

  it('recognizes English, Tamil, and Tanglish commands and preserves language', () => {
    expect(parseSmsCommand('Collected.', sampleItems, 'en')).toMatchObject({ intent: 'COLLECTED', language: 'en' });
    expect(parseSmsCommand('எடுத்தாச்சு.', sampleItems, 'en')).toMatchObject({ intent: 'COLLECTED', language: 'ta' });
    expect(parseSmsCommand('எடுத்து ஆச்சு', sampleItems, 'en')).toMatchObject({ intent: 'COLLECTED', language: 'ta' });
    expect(parseSmsCommand('Eduthachu.', sampleItems, 'en')).toMatchObject({ intent: 'COLLECTED', language: 'tanglish' });
    expect(parseSmsCommand('yeduthachi', sampleItems, 'en')).toMatchObject({ intent: 'COLLECTED', language: 'tanglish' });

    expect(parseSmsCommand('Next product sollu', sampleItems, 'en')).toMatchObject({ intent: 'NEXT', language: 'tanglish' });
    expect(parseSmsCommand('அடுத்த பொருள்', sampleItems, 'en')).toMatchObject({ intent: 'NEXT', language: 'ta' });
    expect(parseSmsCommand('Previous product.', sampleItems, 'en')).toMatchObject({ intent: 'PREVIOUS', language: 'en' });
    expect(parseSmsCommand('Repeat pannunga', sampleItems, 'en')).toMatchObject({ intent: 'REPEAT', language: 'tanglish' });
    expect(parseSmsCommand('thirumbi sollunga', sampleItems, 'en')).toMatchObject({ intent: 'REPEAT', language: 'tanglish' });
    expect(parseSmsCommand('மீண்டும் சொல்லுங்கள்', sampleItems, 'en')).toMatchObject({ intent: 'REPEAT', language: 'ta' });
    expect(parseSmsCommand('Innum ethana products pending?', sampleItems, 'en')).toMatchObject({ intent: 'REMAINING', language: 'tanglish' });
    expect(parseSmsCommand('Where is Tata Salt?', sampleItems, 'en')).toMatchObject({ intent: 'FIND_PRODUCT', productId: 3, language: 'en' });
    expect(parseSmsCommand('பொன்னி அரிசி எங்க இருக்கு?', sampleItems, 'en')).toMatchObject({ intent: 'FIND_PRODUCT', productId: 1, language: 'ta' });
    expect(parseSmsCommand('Mark this product as unavailable.', sampleItems, 'en')).toMatchObject({ intent: 'UNAVAILABLE', language: 'en' });
    expect(parseSmsCommand('kedaikala', sampleItems, 'en')).toMatchObject({ intent: 'UNAVAILABLE', language: 'tanglish' });
  });

  it('never invents missing locations and speaks exact fallback warning', () => {
    const missingMsg = buildMissingLocationMessage(sampleItems[1], 'en');
    expect(missingMsg).toBe(
      "I couldn't find a registered rack location for this product. Please locate it manually or update its inventory location."
    );
    expect(buildSmsSpeech('PROMPT_ITEM', { item: sampleItems[1] }, 'en')).toBe(missingMsg);
    expect(buildSmsSpeech('PROMPT_ITEM', { item: sampleItems[0], lead: 'first' }, 'en')).toBe(
      'Please collect 2 packets of Ponni Boiled Rice 5kg from Rack number 10.'
    );
    expect(buildSmsSpeech('ALL_DONE', {}, 'en')).toBe(
      'All products have been collected successfully. Your order is ready.'
    );

    // Tanglish speech plan uses natural Tamil spoken segments (never raw Romanized Tamil through English TTS)
    const tanglishPlan = buildSmsSpeechPlan('PROMPT_ITEM', { item: sampleItems[0], lead: 'first' }, 'tanglish');
    expect(tanglishPlan.displayText).toContain('Rack number 10-la irundhu');
    expect(tanglishPlan.segments[0].lang).toBe('ta');
    expect(tanglishPlan.segments[0].text).toContain('ரேக் நம்பர் 10');
    expect(tanglishPlan.fallbackText).toContain('Ponni Boiled Rice 5 kg');

    // Custom product without productNameTa splits Tamil & English segments cleanly
    const customItem = { productId: 99, productName: 'Organic Jaggery 1kg', unitCode: 'pkt', requiredQty: 1, position: 'Rack number 4' };
    const customTaPlan = buildSmsSpeechPlan('PROMPT_ITEM', { item: customItem, lead: 'first' }, 'ta');
    expect(customTaPlan.segments.map((s) => s.lang)).toEqual(['ta', 'en', 'ta']);
    expect(customTaPlan.language).toBe('ta');
    expect(customTaPlan.tanglishText).toContain('Rack number 4-la irundhu');
    expect(customTaPlan.tanglishText).toContain('Organic Jaggery 1 kg edunga.');
  });

  describe('Picking Session API Lifecycle & Inventory Safety', () => {
    beforeEach(() => {
      const fresh = buildInitialMockDb();
      configureExternalDb({ disableStorage: true });
      setDbCache(fresh);
    });

    it('creates exactly one picking session on checkout and never double-deducts stock when marking collected', () => {
      const authHeader = { Authorization: 'Bearer staff-token-1' };

      const beforeProd = dispatchRequest({
        method: 'GET',
        url: '/products/1',
        headers: authHeader,
      }).data;
      const initialStock = beforeProd.availableStock;

      const checkoutRes = dispatchRequest({
        method: 'POST',
        url: '/pos/checkout',
        headers: authHeader,
        data: {
          idempotencyKey: 'PICK-TEST-001',
          items: [{ productId: 1, quantity: 2 }],
          payments: [{ method: 'CASH', amount: 620 }],
        },
      });
      const sale = checkoutRes.data;
      expect(sale.pickingSessionId).toBeTruthy();

      const afterCheckoutProd = dispatchRequest({
        method: 'GET',
        url: '/products/1',
        headers: authHeader,
      }).data;
      expect(afterCheckoutProd.availableStock).toBe(initialStock - 2);

      // Idempotent call must return the exact same picking session without duplicating
      const secondCall = dispatchRequest({
        method: 'POST',
        url: `/picking/sessions/from-sale/${sale.id}`,
        headers: authHeader,
      }).data;
      expect(secondCall.id).toBe(sale.pickingSessionId);
      expect(secondCall.items[0].position).toBe('Rack number 10');

      const allSessions = dispatchRequest({
        method: 'GET',
        url: '/picking/sessions',
        headers: authHeader,
      }).data;
      expect(allSessions.filter((s) => s.saleId === sale.id)).toHaveLength(1);

      // Marking collected completes session and must NOT deduct stock again
      const updated = dispatchRequest({
        method: 'PATCH',
        url: `/picking/sessions/${secondCall.id}/items/1`,
        headers: authHeader,
        data: { status: 'COLLECTED', currentIndex: 0, language: 'en' },
      }).data;

      expect(updated.status).toBe('COMPLETED');
      expect(updated.items[0].status).toBe('COLLECTED');
      expect(updated.items[0].collectedQty).toBe(2);

      const afterPickProd = dispatchRequest({
        method: 'GET',
        url: '/products/1',
        headers: authHeader,
      }).data;
      expect(afterPickProd.availableStock).toBe(initialStock - 2);
    });
  });
});
