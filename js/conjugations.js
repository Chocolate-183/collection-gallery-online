/**
 * C103 verb/adjective conjugations — Dongsa Work / Professional view.
 */
import { POS_TABS, IRREGULAR_TABS, HANGUL_SYLLABLE } from './constants.js';
import { getExhibitHangulHeadword } from './utils.js';

const CONJUGATABLE_POS = [POS_TABS.VERB, POS_TABS.ADJECTIVE];

const WORK_FOUR_INDEXES = [1, 3];
const WORK_FUTURE_INDEXES = [1, 3, 5, 7];
const WORK_FOUR_LABELS = ['Informal High', 'Formal High'];
const WORK_FUTURE_LABELS = [
  'Informal High',
  'Formal High',
  'Conditional Informal High',
  'Conditional Formal High'
];
const WORK_CONNECTIVE_LABELS = ['If', 'And'];
const WORK_OTHER_LABELS = ['Past Base', 'Future Base', 'Ing'];

function pickForms(values, indexes, labels) {
  const list = Array.isArray(values) ? values : [];
  const forms = [];
  indexes.forEach((idx, i) => {
    const value = list[idx] ? String(list[idx]).trim() : '';
    if (!value) return;
    forms.push({ value, label: labels[i] || '' });
  });
  return forms;
}

export function isConjugatableRecord(record) {
  return Boolean(record) && CONJUGATABLE_POS.includes(String(record.pos || '').trim());
}

/* ------------------------------------------------------------------ */
/* Lookup cache                                                       */
/* ------------------------------------------------------------------ */

const conjugationsByLemma = new Map();
const irregularByLemma = new Map();

/** Replaces the C103 conjugation lookup table. */
export function replaceConjugationsCache(entries) {
  conjugationsByLemma.clear();
  irregularByLemma.clear();
  (Array.isArray(entries) ? entries : []).forEach(entry => {
    const lemma = String(entry?.lemma || '').trim();
    if (lemma) conjugationsByLemma.set(lemma, entry);
  });
}

export function findConjugationByLemma(lemma) {
  const key = String(lemma || '').trim();
  return (key && conjugationsByLemma.get(key)) || null;
}

/* ------------------------------------------------------------------ */
/* Irregular conjugation (불규칙 활용)                                 */
/* ------------------------------------------------------------------ */

const HANGUL_FINALS = [
  '', 'ㄱ', 'ㄲ', 'ㄳ', 'ㄴ', 'ㄵ', 'ㄶ', 'ㄷ', 'ㄹ', 'ㄺ', 'ㄻ', 'ㄼ', 'ㄽ', 'ㄾ',
  'ㄿ', 'ㅀ', 'ㅁ', 'ㅂ', 'ㅄ', 'ㅅ', 'ㅆ', 'ㅇ', 'ㅈ', 'ㅊ', 'ㅋ', 'ㅌ', 'ㅍ', 'ㅎ'
];

/** Stem-final consonant classes whose 아/어 stem changes shape when irregular. */
const FINAL_IRREGULAR_TABS = {
  'ㄷ': IRREGULAR_TABS.D,
  'ㅂ': IRREGULAR_TABS.B,
  'ㅅ': IRREGULAR_TABS.S,
  'ㅎ': IRREGULAR_TABS.H
};

/**
 * Lemmas the Dongsa dump conjugates as irregular even though standard Korean
 * keeps them regular (곧아 not 골아; 뒤따라 not 뒤딸라).
 */
const REGULAR_LEMMA_OVERRIDES = new Set(['곧다', '뒤따르다']);

/** Final consonant (종성) of a Hangul syllable, '' when there is none. */
function getFinalJamo(ch) {
  const code = typeof ch === 'string' ? ch.codePointAt(0) : NaN;
  if (!(code >= HANGUL_SYLLABLE.BASE && code <= HANGUL_SYLLABLE.END)) return null;
  return HANGUL_FINALS[(code - HANGUL_SYLLABLE.BASE) % HANGUL_SYLLABLE.FINAL_COUNT];
}

/**
 * Irregular class of a lemma, derived from its 아/어 form (present informal low).
 * Returns an `IRREGULAR_TABS` class value (ㄷ / ㅂ / ㅅ / ㅎ / 르 / 러 / 우 / 여)
 * or `null` for regular stems (including 으 탈락 / ㄹ 탈락, which stay regular).
 */
export function getIrregularClass(lemma, entry) {
  const word = String(lemma || '').trim();
  const present = entry?.present?.[0] ? String(entry.present[0]).trim() : '';
  if (!word.endsWith('다') || !present) return null;
  if (REGULAR_LEMMA_OVERRIDES.has(word)) return null;

  const stem = word.slice(0, -1);
  if (!stem) return null;
  if (word.endsWith('하다')) return IRREGULAR_TABS.YEO;
  if (word.endsWith('푸다') && present.startsWith(`${stem.slice(0, -1)}퍼`)) return IRREGULAR_TABS.U;

  if (stem.endsWith('르')) {
    if (present.startsWith(`${stem}러`)) return IRREGULAR_TABS.REO;
    // 르 불규칙 adds a ㄹ 받침 to the syllable before 르 (모르다 → 몰라); 으 탈락 does not (따르다 → 따라).
    const i = stem.length - 2;
    const gainedRieul = i >= 0 && getFinalJamo(present[i]) === 'ㄹ' && getFinalJamo(stem[i]) !== 'ㄹ';
    return gainedRieul && '라러'.includes(present[i + 1] || '') ? IRREGULAR_TABS.REU : null;
  }

  const tab = FINAL_IRREGULAR_TABS[getFinalJamo(stem.slice(-1))];
  return tab && !present.startsWith(stem) ? tab : null;
}

/** Memoized irregular class for a Hangul lemma using the cached dump. */
export function getIrregularClassByLemma(lemma) {
  const key = String(lemma || '').trim();
  if (!key) return null;
  if (!irregularByLemma.has(key)) {
    irregularByLemma.set(key, getIrregularClass(key, findConjugationByLemma(key)));
  }
  return irregularByLemma.get(key);
}

export function getConjugationLemma(recordOrTerm) {
  if (!recordOrTerm) return '';
  if (typeof recordOrTerm === 'string') return getExhibitHangulHeadword(recordOrTerm);
  return getExhibitHangulHeadword(recordOrTerm.ja_term);
}

/**
 * Work / Professional forms from a parsed conjugation row (하다 example).
 * Informal High + Formal High; future also keeps the 겠어 family.
 */
function getWorkProfessionalSections(entry) {
  if (!entry) return [];
  const connectiveSource = Array.isArray(entry.other) ? entry.other.slice(0, 2) : [];
  const otherSource = Array.isArray(entry.other) ? entry.other.slice(2, 5) : [];
  const sections = [
    { id: 'present', title: 'Present', forms: pickForms(entry.present, WORK_FOUR_INDEXES, WORK_FOUR_LABELS) },
    { id: 'past', title: 'Past', forms: pickForms(entry.past, WORK_FOUR_INDEXES, WORK_FOUR_LABELS) },
    { id: 'future', title: 'Future', forms: pickForms(entry.future, WORK_FUTURE_INDEXES, WORK_FUTURE_LABELS) },
    { id: 'present-question', title: 'Present Question', forms: pickForms(entry.presentQuestion, WORK_FOUR_INDEXES, WORK_FOUR_LABELS) },
    { id: 'past-question', title: 'Past Question', forms: pickForms(entry.pastQuestion, WORK_FOUR_INDEXES, WORK_FOUR_LABELS) },
    { id: 'command', title: 'Commands', forms: pickForms(entry.command, WORK_FOUR_INDEXES, WORK_FOUR_LABELS) },
    { id: 'suggestion', title: 'Suggestions', forms: pickForms(entry.suggestion, WORK_FOUR_INDEXES, WORK_FOUR_LABELS) },
    { id: 'connective', title: 'Connective', forms: pickForms(connectiveSource, [0, 1], WORK_CONNECTIVE_LABELS) },
    { id: 'other', title: 'Other', forms: pickForms(otherSource, [0, 1, 2], WORK_OTHER_LABELS) }
  ];
  return sections.filter(section => section.forms.length > 0);
}

/** Groups Work / Professional sections into rows of three columns. */
export function getWorkProfessionalRows(entry, columnsPerRow = 3) {
  const sections = getWorkProfessionalSections(entry);
  const rows = [];
  for (let i = 0; i < sections.length; i += columnsPerRow) {
    rows.push(sections.slice(i, i + columnsPerRow));
  }
  return rows;
}
