'use strict';
const { parseNeedMessage } = require('../src/modules/needs/parser');

const pick = (r) => r.items.map(({ category, quantityNeeded, urgency }) => ({ category, quantityNeeded, urgency }));

describe('parseNeedMessage (rule-based English + Hinglish)', () => {
  test('1. Hinglish: number before item, urgency word, extra number reported as unparsed', () => {
    const r = parseNeedMessage('humein 40 kambal chahiye urgent, 12 bachche hain');
    expect(pick(r)).toEqual([{ category: 'BLANKET', quantityNeeded: 40, urgency: 'HIGH' }]);
    expect(r.unparsed).toEqual(['12 bachche']);
    expect(r.confidence).toBeGreaterThan(0.8);
  });

  test('2. English with several items', () => {
    const r = parseNeedMessage('We need 50 blankets and 20 jackets please');
    expect(pick(r)).toEqual([
      { category: 'BLANKET', quantityNeeded: 50, urgency: 'MEDIUM' },
      { category: 'JACKET', quantityNeeded: 20, urgency: 'MEDIUM' },
    ]);
  });

  test('3. "bahut urgent" is CRITICAL and wins over "urgent"', () => {
    const r = parseNeedMessage('bahut urgent hai, 30 razai bhejo');
    expect(pick(r)).toEqual([{ category: 'BLANKET', quantityNeeded: 30, urgency: 'CRITICAL' }]);
  });

  test('4. number after the item word', () => {
    const r = parseNeedMessage('kambal 25, sweater 10 jaldi');
    expect(pick(r)).toEqual([
      { category: 'BLANKET', quantityNeeded: 25, urgency: 'HIGH' },
      { category: 'SWEATER', quantityNeeded: 10, urgency: 'HIGH' },
    ]);
  });

  test('5. Hinglish spellings: swetar, topi, dastane', () => {
    const r = parseNeedMessage('15 swetar, 40 topi aur 20 dastane chahiye turant');
    expect(pick(r)).toEqual([
      { category: 'SWEATER', quantityNeeded: 15, urgency: 'HIGH' },
      { category: 'CAP_GLOVES', quantityNeeded: 60, urgency: 'HIGH' }, // topi + dastane both map to CAP_GLOVES
    ]);
  });

  test('6. number glued to the word and a range ("40-50") keeps the first number', () => {
    expect(pick(parseNeedMessage('40kambal chahiye'))).toEqual([{ category: 'BLANKET', quantityNeeded: 40, urgency: 'MEDIUM' }]);
    expect(pick(parseNeedMessage('around 40-50 blankets'))).toEqual([{ category: 'BLANKET', quantityNeeded: 40, urgency: 'MEDIUM' }]);
  });

  test('7. item without a quantity is returned with null quantity and low confidence', () => {
    const r = parseNeedMessage('kambal chahiye abhi');
    expect(pick(r)).toEqual([{ category: 'BLANKET', quantityNeeded: null, urgency: 'CRITICAL' }]);
    expect(r.confidence).toBeLessThan(0.5);
  });

  test('8. number words (English and Hindi)', () => {
    expect(pick(parseNeedMessage('twenty blankets needed'))).toEqual([{ category: 'BLANKET', quantityNeeded: 20, urgency: 'MEDIUM' }]);
    expect(pick(parseNeedMessage('pachas kambal emergency'))).toEqual([{ category: 'BLANKET', quantityNeeded: 50, urgency: 'HIGH' }]);
  });

  test('9. "do" (give) is not read as the number two', () => {
    const r = parseNeedMessage('40 kambal do');
    expect(pick(r)).toEqual([{ category: 'BLANKET', quantityNeeded: 40, urgency: 'MEDIUM' }]);
  });

  test('10. adjacent items do not steal each other\'s numbers', () => {
    const r = parseNeedMessage('40 kambal 20 jacket');
    expect(pick(r)).toEqual([
      { category: 'BLANKET', quantityNeeded: 40, urgency: 'MEDIUM' },
      { category: 'JACKET', quantityNeeded: 20, urgency: 'MEDIUM' },
    ]);
  });

  test('11. text with no items gives an empty draft and zero confidence', () => {
    const r = parseNeedMessage('hello, kya haal hai? 5 baje aana');
    expect(r.items).toEqual([]);
    expect(r.confidence).toBe(0);
    expect(r.unparsed).toEqual(['5 baje']);
  });

  test('12. "no hurry" is LOW urgency; huge numbers are capped', () => {
    const r = parseNeedMessage('no hurry, 999999 blankets');
    expect(pick(r)).toEqual([{ category: 'BLANKET', quantityNeeded: 10000, urgency: 'LOW' }]);
  });
});
