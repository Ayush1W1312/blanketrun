'use strict';
/**
 * Rule-based English + Hinglish need parser. No LLM, fully deterministic.
 *
 * parseNeedMessage("humein 40 kambal chahiye urgent, 12 bachche hain")
 *   => { items: [{ category: 'BLANKET', quantityNeeded: 40, urgency: 'HIGH', confidence: 1 }],
 *        urgency: 'HIGH', confidence: 0.9, unparsed: ['12 bachche'] }
 *
 * The shelter reviews the draft before anything is saved. The function is the
 * only interface the rest of the app uses, so an LLM parser can replace it later.
 */

const CATEGORY_WORDS = {
  BLANKET: ['blanket', 'blankets', 'blanky', 'kambal', 'kambals', 'kambalon', 'kambl', 'kamble', 'kammal', 'razai', 'razaai', 'rajai', 'rajaai', 'quilt', 'quilts', 'comforter', 'comforters', 'chaddar', 'chadar'],
  JACKET: ['jacket', 'jackets', 'jaket', 'jakets', 'jackit', 'coat', 'coats', 'koat', 'hoodie', 'hoodies'],
  SWEATER: ['sweater', 'sweaters', 'swetar', 'swetaar', 'sweatar', 'sweter', 'switer', 'swaiter', 'jumper', 'jumpers', 'pullover', 'pullovers', 'cardigan', 'cardigans'],
  CAP_GLOVES: ['cap', 'caps', 'topi', 'topiyan', 'topiya', 'beanie', 'beanies', 'gloves', 'glove', 'dastane', 'dastana', 'dastaane', 'mittens', 'muffler', 'mufflers', 'scarf', 'scarves'],
};
const WORD_TO_CATEGORY = new Map(Object.entries(CATEGORY_WORDS).flatMap(([cat, words]) => words.map((w) => [w, cat])));

// Checked in order; first match wins. Multi-word phrases come first.
const URGENCY_PHRASES = [
  { urgency: 'CRITICAL', phrases: ['bahut urgent', 'bohot urgent', 'bahot urgent', 'very urgent', 'extremely urgent', 'life threatening', 'abhi ke abhi', 'critical', 'abhi'] },
  { urgency: 'HIGH', phrases: ['urgent', 'urgently', 'turant', 'jaldi', 'jldi', 'emergency', 'asap', 'immediately', 'fauran'] },
  { urgency: 'LOW', phrases: ['no hurry', 'koi jaldi nahi', 'jab ho sake', 'whenever'] },
];

const NUMBER_WORDS = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, fifty: 50, hundred: 100,
  // Hindi "do" (two) is left out: "40 kambal do" means "give 40 blankets".
  ek: 1, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, saat: 7, aath: 8, nau: 9, das: 10,
  barah: 12, pandrah: 15, bees: 20, tees: 30, chalis: 40, chaalis: 40, pachas: 50, pachaas: 50, sau: 100,
};

const MAX_QTY = 10000;
const WINDOW = 3; // how many tokens away a number may be from its item word

function tokenize(text) {
  // "40-50" keeps the first number; "40kambal" splits into "40", "kambal".
  return String(text)
    .toLowerCase()
    .replace(/(\d+)\s*-\s*\d+/g, '$1')
    .replace(/(\d)([a-z])/g, '$1 $2')
    .replace(/([a-z])(\d)/g, '$1 $2')
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

function toNumber(token) {
  if (/^\d+$/.test(token)) return Number(token);
  return NUMBER_WORDS[token] ?? null;
}

function detectUrgency(text) {
  const t = ` ${String(text).toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `;
  for (const { urgency, phrases } of URGENCY_PHRASES) {
    if (phrases.some((p) => t.includes(` ${p} `))) return { urgency, explicit: true };
  }
  return { urgency: 'MEDIUM', explicit: false };
}

function parseNeedMessage(text) {
  const tokens = tokenize(text);
  const { urgency, explicit } = detectUrgency(text);
  const numbers = tokens.map(toNumber);
  const used = new Set();
  const byCategory = new Map();

  tokens.forEach((tok, i) => {
    const category = WORD_TO_CATEGORY.get(tok);
    if (!category) return;
    // Prefer the closest number; on a tie prefer the one before the word ("40 kambal").
    let best = null;
    for (let d = 1; d <= WINDOW && best === null; d += 1) {
      for (const j of [i - d, i + d]) {
        if (j < 0 || j >= tokens.length || used.has(j)) continue;
        if (numbers[j] !== null && !WORD_TO_CATEGORY.has(tokens[j])) {
          best = { index: j, distance: d };
          break;
        }
      }
    }
    const entry = byCategory.get(category) || { category, quantityNeeded: null, confidence: 0 };
    if (best) {
      used.add(best.index);
      entry.quantityNeeded = Math.min(MAX_QTY, (entry.quantityNeeded || 0) + numbers[best.index]);
      entry.confidence = Math.max(entry.confidence, best.distance === 1 ? 1 : 0.75);
    } else if (entry.quantityNeeded === null) {
      entry.confidence = Math.max(entry.confidence, 0.4); // item named, quantity missing
    }
    byCategory.set(category, entry);
  });

  const items = [...byCategory.values()]
    .filter((e) => e.quantityNeeded === null || e.quantityNeeded > 0)
    .map((e) => ({ ...e, urgency }));

  // Numbers that were not attached to any item (e.g. "12 bachche") are shown back to the user.
  const unparsed = [];
  numbers.forEach((n, i) => {
    if (n !== null && !used.has(i) && !WORD_TO_CATEGORY.has(tokens[i])) {
      unparsed.push(tokens.slice(i, Math.min(tokens.length, i + 2)).join(' '));
    }
  });

  let confidence = 0;
  if (items.length) {
    confidence = items.reduce((s, it) => s + it.confidence, 0) / items.length;
    if (unparsed.length) confidence *= 0.9;
    if (!explicit) confidence *= 0.95;
  }
  return { items, urgency, confidence: Math.round(confidence * 100) / 100, unparsed };
}

module.exports = { parseNeedMessage, CATEGORY_WORDS };
