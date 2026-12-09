import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { getIrregularClass } from '../js/conjugations.js';
import { IRREGULAR_TABS } from '../js/constants.js';

const dataJson = JSON.parse(readFileSync(resolve('C101-data.json'), 'utf-8'));

function createMockElement(props = {}) {
  const classes = new Set();
  const el = {
    innerText: '',
    innerHTML: '',
    style: {},
    dataset: {},
    classes,
    classList: {
      add: (cls) => classes.add(cls),
      remove: (cls) => classes.delete(cls),
      contains: (cls) => classes.has(cls),
      toggle: (cls, force) => (force ?? !classes.has(cls)) ? classes.add(cls) : classes.delete(cls)
    },
    setAttribute(k, v) { this[k] = v; },
    getAttribute(k) { return this[k]; },
    querySelector: () => null,
    querySelectorAll: () => [],
    appendChild() { return this; },
    ...props
  };
  return el;
}

function mockDOM(elementsMap = {}) {
  const fallbackEl = createMockElement();
  global.document = global.document || {};
  global.document.createElement = () => createMockElement();
  global.document.getElementById = (id) => elementsMap[id] || fallbackEl;
  global.document.querySelector = (sel) => {
    if (typeof sel === 'string') {
      if (sel.startsWith('#')) {
        return elementsMap[sel.slice(1)] || fallbackEl;
      }
      if (sel === '.awsui-side-navigation') {
        return elementsMap['side-navigation'] || fallbackEl;
      }
    }
    return elementsMap[sel] || fallbackEl;
  };
  global.document.querySelectorAll = () => [];
}

test('Offline dumps cover C101 C102 C103 C105 and profiles', () => {
  assert(Array.isArray(dataJson) && dataJson.length > 12);
  assert('ja_term' in dataJson[0] && 'tw_translation' in dataJson[0] && 'reading' in dataJson[0]);

  const chinaJson = JSON.parse(readFileSync(resolve('C102-data.json'), 'utf-8'));
  assert(Array.isArray(chinaJson) && chinaJson.length > 12);
  assert('ja_term' in chinaJson[0] && 'tw_translation' in chinaJson[0]);
  assert('traditional_term' in chinaJson[0]);
  assert.ok(chinaJson.some(r => r.traditional_term && r.traditional_term !== r.ja_term));

  const koreanJson = JSON.parse(readFileSync(resolve('C103-data.json'), 'utf-8'));
  assert(Array.isArray(koreanJson) && koreanJson.length > 12);
  assert.match(koreanJson[0].ja_term, /\|/);
  const posValues = [...new Set(koreanJson.map(r => String(r.pos || '').trim()).filter(Boolean))];
  for (const pos of ['名詞', '動詞', '形容詞', '副詞', '感嘆詞', '冠形詞', '代名詞', '量詞', '數詞', '依存名詞']) {
    assert.ok(posValues.includes(pos), `C103 dump missing POS ${pos}`);
  }
  assert.equal(koreanJson.filter(r => Array.isArray(r.tags) && r.tags.includes('基礎100')).length, 100);
  for (const tag of ['人名', '團體名', '公司名']) {
    assert.ok(koreanJson.some(r => Array.isArray(r.tags) && r.tags.includes(tag)), `C103 dump missing tag ${tag}`);
  }
  const etymologyValues = [...new Set(koreanJson.map(r => String(r.etymology || '').trim()).filter(Boolean))];
  for (const etym of ['漢字語', '外來語', '固有語', '混種語']) {
    assert.ok(etymologyValues.includes(etym), `C103 dump missing etymology ${etym}`);
  }
  const levelValues = [...new Set(koreanJson.map(r => String(r.level || '').trim()).filter(Boolean))];
  for (const level of ['初級', '中級', '高級', '無等級']) {
    assert.ok(levelValues.includes(level), `C103 dump missing Level ${level}`);
  }

  const conjugationsJson = JSON.parse(readFileSync(resolve('C103-conjugations.json'), 'utf-8'));
  assert(Array.isArray(conjugationsJson) && conjugationsJson.length > 12);
  const hada = conjugationsJson.find(r => r.lemma === '하다');
  assert.ok(hada);
  assert.deepEqual(hada.present, ['해', '해요', '한다', '합니다']);

  // Every Filter Irregular pill must match at least one dump lemma (pills stay in lockstep with data).
  const irregularValues = new Set(conjugationsJson.map(r => getIrregularClass(r.lemma, r)).filter(Boolean));
  for (const tab of [IRREGULAR_TABS.D, IRREGULAR_TABS.B, IRREGULAR_TABS.S, IRREGULAR_TABS.H,
    IRREGULAR_TABS.REU, IRREGULAR_TABS.REO, IRREGULAR_TABS.U, IRREGULAR_TABS.YEO,
    IRREGULAR_TABS.EU_DROP, IRREGULAR_TABS.RIEUL_DROP]) {
    assert.ok(irregularValues.has(tab), `C103 conjugations dump has no ${tab} irregular lemma`);
  }
  assert.equal(getIrregularClass('걷다', conjugationsJson.find(r => r.lemma === '걷다')), IRREGULAR_TABS.D);

  // Filter section order: POS → Irregular → Level → Etymology → Category.
  const indexHtml = readFileSync(resolve('index.html'), 'utf-8');
  const sectionOrder = ['filter-pos-section', 'filter-irregular-section', 'filter-level-section',
    'filter-etymology-section', 'filter-kind-section'].map(id => indexHtml.indexOf(id));
  assert.ok(sectionOrder.every((pos, i) => pos > 0 && (i === 0 || pos > sectionOrder[i - 1])),
    'Filter sections must be POS → Irregular → Level → Etymology → Category');
  // Irregular pills: 脫落 first, then 不規則 by frequency with the very common 여 last; no generic 不規則 pill.
  const irregularMarkup = indexHtml.slice(indexHtml.indexOf('id="irregular-tabs"'), indexHtml.indexOf('irregular-show-more'));
  assert.deepEqual(
    [...irregularMarkup.matchAll(/data-tab="([^"]+)"/g)].map(m => m[1]),
    ['ALL', '으', 'ㄹ', 'ㅂ', '르', 'ㅎ', 'ㅅ', 'ㄷ', '러', '우', '여']
  );

  const attackJson = JSON.parse(readFileSync(resolve('C105-data.json'), 'utf-8'));
  assert(Array.isArray(attackJson) && attackJson.length > 12);
  assert.equal(attackJson[0].id.startsWith('#C105-'), true);
  assert('ja_term' in attackJson[0] && 'tw_translation' in attackJson[0]);

  const profilesJson = JSON.parse(readFileSync(resolve('profiles.json'), 'utf-8'));
  const chocolate = profilesJson.find(p => p.zhName === '巧克力');
  assert.equal(chocolate.id, '#P-0002');
});

test('Offline preload uses local JSON only; refresh hits Google Sheets', async () => {
  mockDOM({});
  const fetched = [];
  const originalFetch = global.fetch;
  global.fetch = async (url) => {
    fetched.push(String(url));
    const path = String(url);
    const body = path.endsWith('.json') ? readFileSync(resolve(path), 'utf-8') : '[]';
    return {
      ok: true,
      text: async () => body
    };
  };

  const { preloadAllCollections, refreshGalleryData, collectionsCache, collectionsMetaCache, profilesCache } = await import('../js/data.js');
  await preloadAllCollections();

  assert.ok(collectionsCache['japanese-terms']?.length > 12);
  assert.ok(collectionsCache['china-terms']?.length > 12);
  assert.ok(collectionsCache['korean-terms']?.length > 12);
  assert.ok(fetched.every(url => !url.includes('docs.google.com')), 'boot must not hit Google Sheets');
  assert.ok(fetched.some(url => url === 'C101-data.json'));
  assert.ok(fetched.some(url => url === 'C103-data.json'));

  fetched.length = 0;
  const originalSetTimeout = global.setTimeout;
  global.setTimeout = (fn, ms, ...args) => originalSetTimeout(fn, ms === 5000 ? 0 : ms, ...args);
  await refreshGalleryData('japanese-terms');
  global.setTimeout = originalSetTimeout;
  assert.ok(fetched.some(url => url.includes('docs.google.com')), 'header refresh must request Google Sheets');

  Object.keys(collectionsCache).forEach(k => { delete collectionsCache[k]; });
  Object.keys(collectionsMetaCache).forEach(k => { delete collectionsMetaCache[k]; });
  profilesCache.length = 0;
  global.fetch = originalFetch;
});

test('Notice Panel stays open until work and 5s hold finish', async () => {
  const mockModal = createMockElement();
  const mockMsg = createMockElement();
  const mockCountdown = createMockElement({ style: {} });
  const mockBtn = createMockElement();
  mockDOM({
    'notice-modal': mockModal,
    'notice-modal-message': mockMsg,
    'notice-modal-countdown': mockCountdown,
    'btn-refresh-data': mockBtn
  });

  let holdFn;
  const originalSetTimeout = global.setTimeout;
  const originalSetInterval = global.setInterval;
  const originalClearInterval = global.clearInterval;
  global.setTimeout = (fn, ms) => {
    if (ms === 80) {
      holdFn = fn;
      return 1;
    }
    return originalSetTimeout(fn, ms);
  };
  global.setInterval = () => 99;
  global.clearInterval = () => {};

  const { showNoticeUntil, NOTICE_MIN_VISIBLE_MS } = await import('../js/components/notice.js');
  assert.equal(NOTICE_MIN_VISIBLE_MS, 5000);

  let resolveWork;
  const work = new Promise((resolve) => { resolveWork = resolve; });
  const done = showNoticeUntil(work, { message: '展廳同步中', minVisibleMs: 80 });

  assert(mockModal.classes.has('open'));
  resolveWork();
  await Promise.resolve();
  assert(mockModal.classes.has('open'), 'must stay open after fast work until hold elapses');
  holdFn();
  await done;
  assert(!mockModal.classes.has('open'));
  global.setTimeout = originalSetTimeout;
  global.setInterval = originalSetInterval;
  global.clearInterval = originalClearInterval;
});

test('Router sends 調整中 / 籌備中 halls to maintenance and sidebar badges follow status', async () => {
  const mockTitle = createMockElement();
  const mockViewMaint = createMockElement({ style: { display: 'none' } });
  const mockBadge = createMockElement({ style: { display: 'inline-block' } });
  mockDOM({
    'maintenance-title': mockTitle,
    'view-maintenance': mockViewMaint,
    'side-nav-count-japanese-terms': mockBadge,
    'side-nav-count-china-terms': mockBadge,
    'side-nav-count-korean-terms': mockBadge
  });

  const { collectionsMetaCache } = await import('../js/data.js');
  const { store } = await import('../js/state.js');
  const { switchView } = await import('../js/router.js');
  const { updateSidebarBadge } = await import('../js/components/sidebar.js');

  collectionsMetaCache['japanese-terms'] = { title: '日本特色詞彙', status: '調整中' };
  store.set({ currentCollectionId: 'japanese-terms' });
  switchView('dictionary', null, false);
  assert.equal(mockTitle.innerText, 'ADJUSTING');

  collectionsMetaCache['korean-terms'] = { title: '韓語單字速成攻略', status: '籌備中' };
  store.set({ currentCollectionId: 'korean-terms' });
  switchView('dictionary', null, false);
  assert.equal(mockTitle.innerText, 'COMING SOON');

  collectionsMetaCache['japanese-terms'] = { title: '日本特色詞彙', status: '開放中' };
  updateSidebarBadge('japanese-terms');
  assert.equal(mockBadge.style.display, 'none');

  collectionsMetaCache['japanese-terms'] = { title: '日本特色詞彙', status: '調整中' };
  updateSidebarBadge('japanese-terms');
  assert.equal(mockBadge.innerText, 'ADJUSTING');
});

test('Empty catalog, Collection modal, Description modal, and Profile panel', async () => {
  const mockContainer = createMockElement();
  const mockModal = createMockElement();
  const mockTitle = createMockElement();
  const mockEnTitle = createMockElement();
  const mockCuratorSection = createMockElement();
  const mockCurator = createMockElement();
  const mockDesc = createMockElement();
  const mockTotal = createMockElement();
  const mockCreatedAt = createMockElement();
  const mockId = createMockElement();
  const mockHeaderTitle = createMockElement();
  const mockDescModal = createMockElement();
  const mockDescText = createMockElement();
  const mockMeaning = createMockElement({ clientHeight: 100, scrollHeight: 200, 'data-row-index': '1' });
  mockMeaning.classList.add('has-scroll');
  const mockProfileModal = createMockElement();
  const mockName = createMockElement();
  const mockEnSection = createMockElement();
  const mockEn = createMockElement();
  const mockIgSection = createMockElement();
  const mockIg = createMockElement();
  const mockYtSection = createMockElement();
  const mockYt = createMockElement();
  const mockGmSection = createMockElement();
  const mockGm = createMockElement();
  const mockDescSection = createMockElement();
  const mockProfileDesc = createMockElement();
  const mockSocialRow = createMockElement();
  const mockProfileId = createMockElement();
  mockCurator.innerText = '巧克力';
  mockModal.classes.add('open');

  mockDOM({
    'card-grid': mockContainer,
    'collection-modal': mockModal,
    'collection-modal-title': mockTitle,
    'collection-modal-entitle': mockEnTitle,
    'collection-modal-curator-section': mockCuratorSection,
    'collection-modal-curator': mockCurator,
    'collection-modal-description': mockDesc,
    'collection-modal-total-items': mockTotal,
    'collection-modal-created-at': mockCreatedAt,
    'collection-modal-id': mockId,
    'collection-header-title': mockHeaderTitle,
    'description-modal': mockDescModal,
    'description-modal-text': mockDescText,
    'modal-meaning-text': mockMeaning,
    'profile-modal': mockProfileModal,
    'profile-modal-name': mockName,
    'profile-modal-en-section': mockEnSection,
    'profile-modal-en': mockEn,
    'profile-modal-ig-section': mockIgSection,
    'profile-modal-ig': mockIg,
    'profile-modal-youtube-section': mockYtSection,
    'profile-modal-youtube': mockYt,
    'profile-modal-gmail-section': mockGmSection,
    'profile-modal-gmail': mockGm,
    'profile-modal-description-section': mockDescSection,
    'profile-modal-description': mockProfileDesc,
    'profile-modal-social-row': mockSocialRow,
    'profile-modal-id': mockProfileId
  });

  const { store } = await import('../js/state.js');
  const { renderCards } = await import('../js/components/cards.js');
  const { collectionsMetaCache, collectionsCache, profilesCache } = await import('../js/data.js');
  const {
    openCollectionModal,
    closeCollectionModal,
    openDescriptionModal,
    handleCollectionDescriptionClick,
    handleCuratorClick,
    closeProfileModal
  } = await import('../js/components/modal.js');

  store.set({
    currentCollectionId: 'japanese-terms',
    allRecords: [{ id: '1', ja_term: '測試' }],
    filteredRecords: [],
    invalidTerm: '查無此詞',
    searchQuery: ''
  });
  renderCards();
  assert(mockContainer.innerHTML.includes('尚無相符展品'));
  assert.equal((mockContainer.innerHTML.match(/awsui-card-placeholder/g) || []).length, 15);

  store.set({
    filteredRecords: [{ id: '1', ja_term: '測試', tw_translation: '說明', row_index: 1 }],
    pageSize: 15,
    currentPage: 1,
    invalidTerm: null
  });
  renderCards();
  assert.equal(mockContainer.innerHTML.includes('尚無相符展品'), false);
  assert.equal((mockContainer.innerHTML.match(/awsui-card-placeholder/g) || []).length, 14);
  assert.match(mockContainer.innerHTML, /data-row-index="1"/);

  collectionsMetaCache['china-terms'] = {
    title: '簡中語境破解攻略',
    enTitle: 'Decoding Simplified Chinese: The Ultimate Guide',
    id: 'C102',
    tags: ['大陸', '語彙'],
    description: '簡中語境破解攻略說明內容',
    notice: '詞彙僅供參考',
    timestamp: '2026-09-04'
  };
  collectionsCache['china-terms'] = [{ id: '1' }, { id: '2' }];
  openCollectionModal('china-terms', false);
  assert(mockModal.classes.has('open'));
  assert.equal(mockTitle.innerText, '簡中語境破解攻略');
  assert.equal(mockTotal.innerText, 2);
  assert.equal(mockId.innerText, 'C102');
  closeCollectionModal(false);
  assert(!mockModal.classes.has('open'));

  store.set({
    currentCollectionId: 'japanese-terms',
    allRecords: [{ row_index: 1, ja_term: '測試詞彙', reading: 'チェシー', tw_translation: '測試詳細說明內容', created_at: '2024-01-01', id: 'J101' }]
  });
  openDescriptionModal(1, false);
  assert.equal(mockDescText.innerText, '測試詳細說明內容');
  mockDesc.innerText = '展廳詳細介紹說明內容';
  handleCollectionDescriptionClick();
  assert.equal(mockDescText.innerText, '展廳詳細介紹說明內容');

  const prevWin = global.window;
  global.window = { ...(prevWin || {}), innerWidth: 390 };
  mockDescModal.classes.delete('open');
  mockDescText.innerText = '';
  openDescriptionModal(1, false);
  handleCollectionDescriptionClick();
  assert(!mockDescModal.classes.has('open'));
  assert.equal(mockDescText.innerText, '');
  global.window = prevWin;

  profilesCache.length = 0;
  profilesCache.push({
    id: '#P-0002',
    enName: 'Chocolate',
    zhName: '巧克力',
    ig: '不公開',
    youtube: '不公開',
    gmail: '不公開',
    description: 'CGO Master'
  });
  handleCuratorClick();
  assert(mockProfileModal.classes.has('open'));
  assert.equal(mockName.innerText, '巧克力');
  closeProfileModal(false);
  assert(!mockProfileModal.classes.has('open'));
});

test('Filter modal shows hall-specific sections and resets Display', async () => {
  const mockFilterModal = createMockElement();
  const mockDisplayModal = createMockElement();
  const mockHangul = createMockElement({ style: { display: 'none' } });
  const mockKana = createMockElement({ style: { display: 'none' } });
  const mockKind = createMockElement({ style: { display: 'none' } });
  const mockEtymology = createMockElement({ style: { display: 'none' } });
  const mockPos = createMockElement({ style: { display: 'none' } });
  const mockLevel = createMockElement({ style: { display: 'none' } });
  const mockIrregular = createMockElement({ style: { display: 'none' } });
  const mockBasic100 = createMockElement({ style: { display: 'none' } });
  const mockPerson = createMockElement({ style: { display: 'none' } });
  const mockGroup = createMockElement({ style: { display: 'none' } });
  const mockCompany = createMockElement({ style: { display: 'none' } });
  const mockQuickBasic100 = createMockElement({ style: { display: 'none' } });
  const mockQuickBeginner = createMockElement({ style: { display: 'none' } });
  const mockQuickIntermediate = createMockElement({ style: { display: 'none' } });
  const mockQuickAdvanced = createMockElement({ style: { display: 'none' } });
  const mockReading = createMockElement({ style: {} });
  const mockGloss = createMockElement({ style: { display: 'none' } });
  const mockSummary = createMockElement();
  const mockTrigger = createMockElement();

  mockDOM({
    'filter-modal': mockFilterModal,
    'display-modal': mockDisplayModal,
    'filter-hangul-section': mockHangul,
    'filter-kana-section': mockKana,
    'filter-kind-section': mockKind,
    'filter-etymology-section': mockEtymology,
    'filter-pos-section': mockPos,
    'filter-level-section': mockLevel,
    'filter-irregular-section': mockIrregular,
    'kind-basic100': mockBasic100,
    'kind-person': mockPerson,
    'kind-group': mockGroup,
    'kind-company': mockCompany,
    'quick-basic100': mockQuickBasic100,
    'quick-beginner': mockQuickBeginner,
    'quick-intermediate': mockQuickIntermediate,
    'quick-advanced': mockQuickAdvanced,
    'sort-field-reading': mockReading,
    'sort-field-subtitle': mockGloss,
    'filter-summary': mockSummary,
    'btn-open-filter-modal': mockTrigger
  });

  const originalWindow = global.window;
  const originalLocation = global.location;
  const originalFetch = global.fetch;
  const pendingTimers = [];
  const fakeSetTimeout = (fn, ms) => {
    const id = pendingTimers.length + 1;
    pendingTimers.push({ id, fn, ms });
    return id;
  };
  const fakeClearTimeout = (id) => {
    const idx = pendingTimers.findIndex(t => t.id === id);
    if (idx >= 0) pendingTimers.splice(idx, 1);
  };
  const flushTimers = () => {
    const due = pendingTimers.splice(0);
    due.forEach(t => t.fn());
  };
  global.location = { hash: '' };
  global.window = {
    switchView: () => {},
    scrollTo: () => {},
    innerWidth: 1200,
    setTimeout: fakeSetTimeout,
    clearTimeout: fakeClearTimeout,
    syncFilterUi: undefined,
    location: global.location
  };
  global.fetch = async (url) => {
    const path = String(url);
    if (path.endsWith('.json')) {
      return { ok: true, text: async () => readFileSync(resolve(path), 'utf-8') };
    }
    return { ok: false, text: async () => '' };
  };

  const { store } = await import('../js/state.js');
  const { switchCollection } = await import('../js/components/sidebar.js');
  const { openFilterModal, closeCatalogPanels, resetFineFilters, resetDisplaySettings, countActiveFineFilters, DISPLAY_FOLLOW_DELAY_MS } = await import('../js/filter.js');

  store.set({ currentCollectionId: 'japanese-terms', allRecords: [], filteredRecords: [] });
  switchCollection('korean-terms', false);
  await new Promise(resolve => setTimeout(resolve, 30));
  assert.equal(mockHangul.style.display, '');
  assert.equal(mockEtymology.style.display, '');
  assert.equal(mockPos.style.display, '');
  assert.equal(mockLevel.style.display, '');
  assert.equal(mockIrregular.style.display, '');
  assert.equal(mockPerson.style.display, '');
  assert.equal(mockGroup.style.display, '');
  assert.equal(mockCompany.style.display, '');
  assert.equal(mockQuickBeginner.style.display, '');
  assert.equal(mockQuickIntermediate.style.display, '');
  assert.equal(mockQuickAdvanced.style.display, '');
  assert.equal(mockKana.style.display, 'none');

  openFilterModal();
  assert(mockFilterModal.classes.has('open'));
  assert.equal(pendingTimers[0].ms, DISPLAY_FOLLOW_DELAY_MS);
  flushTimers();
  assert(mockDisplayModal.classes.has('open'));
  closeCatalogPanels();

  global.window.innerWidth = 390;
  openFilterModal();
  assert.equal(pendingTimers.length, 0, 'mobile does not schedule Display follow');
  closeCatalogPanels();

  store.set({ currentLengthTab: '2', currentInitialTab: 'ㄱ', etymologyTab: '外來語', posTab: '名詞', currentCollectionId: 'korean-terms' });
  assert.equal(countActiveFineFilters() >= 4, true);
  resetFineFilters();
  assert.equal(store.get().currentLengthTab, 'ALL');
  assert.equal(store.get().etymologyTab, 'ALL');

  store.set({ currentSortField: 'id', currentSortOrder: 'desc', pageSize: 50, currentCollectionId: 'korean-terms' });
  resetDisplaySettings();
  assert.equal(store.get().currentSortField, 'title');
  assert.equal(store.get().pageSize, 15);

  switchCollection('japanese-terms', false);
  await new Promise(resolve => setTimeout(resolve, 30));
  assert.equal(mockKana.style.display, '');
  assert.equal(mockHangul.style.display, 'none');
  assert.equal(mockIrregular.style.display, 'none');
  assert.equal(mockPerson.style.display, 'none');
  assert.equal(mockGroup.style.display, 'none');
  assert.equal(mockCompany.style.display, 'none');
  assert.equal(mockQuickBeginner.style.display, 'none');
  assert.equal(mockQuickIntermediate.style.display, 'none');
  assert.equal(mockQuickAdvanced.style.display, 'none');

  global.window = originalWindow;
  global.location = originalLocation;
  global.fetch = originalFetch;
});

test('C103 Item Modal hides Pronunciation and shows Etymology/POS; cards toggle active', async () => {
  const mockReadingSection = createMockElement({ style: { display: 'none' } });
  const mockReadingRow = createMockElement();
  const mockMeaning = createMockElement();
  const mockModal = createMockElement();
  const mockEtymPosRow = createMockElement({ style: { display: 'none' } });
  const mockEtymSection = createMockElement({ style: { display: 'none' } });
  const mockEtym = createMockElement();
  const mockPosSection = createMockElement({ style: { display: 'none' } });
  const mockPos = createMockElement();
  const mockLevelSection = createMockElement({ style: { display: 'none' } });
  const mockLevel = createMockElement();
  const mockReferenceSection = createMockElement({ style: { display: 'none' } });
  const mockReference = createMockElement();
  const mockViewConjugation = createMockElement({ style: { display: 'none' } });
  const mockConjugationModal = createMockElement();
  const mockConjugationTitle = createMockElement();
  const mockConjugationBody = createMockElement();
  const card1 = createMockElement({ 'data-row-index': '1' });
  const card2 = createMockElement({ 'data-row-index': '2' });

  mockDOM({
    'detail-modal': mockModal,
    'modal-meaning-text': mockMeaning,
    'modal-reading-section': mockReadingSection,
    'modal-reading-row': mockReadingRow,
    'modal-etymology-pos-row': mockEtymPosRow,
    'modal-etymology-section': mockEtymSection,
    'modal-etymology': mockEtym,
    'modal-pos-section': mockPosSection,
    'modal-pos': mockPos,
    'modal-level-section': mockLevelSection,
    'modal-level': mockLevel,
    'modal-reference-section': mockReferenceSection,
    'modal-reference': mockReference,
    'modal-view-conjugation': mockViewConjugation,
    'conjugation-modal': mockConjugationModal,
    'conjugation-modal-title': mockConjugationTitle,
    'conjugation-modal-body': mockConjugationBody
  });
  global.document.querySelectorAll = (sel) => {
    if (sel === '.awsui-card') return [card1, card2];
    return [];
  };

  const { store } = await import('../js/state.js');
  const { replaceConjugationsCache } = await import('../js/data.js');
  const { openMeaningModal, closeDetailModal } = await import('../js/components/modal.js');
  const { openConjugationModal } = await import('../js/components/conjugation.js');

  replaceConjugationsCache([{
    lemma: '하다',
    present: ['해', '해요', '한다', '합니다'],
    past: ['했어', '했어요', '했다', '했습니다'],
    future: ['할 거야', '할 거예요', '할 거다', '할 겁니다', '하겠어', '하겠어요', '하겠다', '하겠습니다'],
    presentQuestion: ['해?', '해요?', '하니?', '합니까?'],
    pastQuestion: ['했어?', '했어요?', '했니?', '했습니까?'],
    command: ['해', '하세요', '해라', '하십시오'],
    suggestion: ['해', '해요', '하자', '합시다'],
    other: ['하면', '하고', '했', '할', '함']
  }]);

  store.set({
    currentCollectionId: 'japanese-terms',
    allRecords: [{ row_index: 1, ja_term: '神経衰弱', reading: 'しんけいすいじゃく', tw_translation: '神經衰弱' }]
  });
  openMeaningModal(1, false);
  assert.equal(mockReadingRow.innerText, 'しんけいすいじゃく');
  assert.equal(mockReadingSection.style.display, 'block');
  assert.equal(mockReferenceSection.style.display, 'none');
  assert.equal(mockLevelSection.style.display, 'none');
  assert.equal(mockViewConjugation.style.display, 'none');

  store.set({
    currentCollectionId: 'korean-terms',
    allRecords: [{
      row_index: 1,
      ja_term: '가능 | 可能',
      reading: '가능',
      tw_translation: '可能',
      etymology: '漢字語',
      pos: '名詞',
      level: '初級',
      tags: ['人名']
    }]
  });
  openMeaningModal(1, false);
  assert.equal(mockReadingSection.style.display, 'none');
  assert.equal(mockEtym.innerText, '漢字語');
  assert.equal(mockPos.innerText, '名詞');
  assert.equal(mockLevel.innerText, '初級');
  assert.equal(mockEtymPosRow.style.display, '');
  assert.equal(mockLevelSection.style.display, '');
  assert.equal(mockPosSection.style.display, '');
  assert.equal(mockEtymSection.style.display, '');
  assert.equal(mockReferenceSection.style.display, 'none');
  assert.equal(mockReference.innerHTML, '');

  store.set({
    currentCollectionId: 'korean-terms',
    allRecords: [{
      row_index: 1,
      ja_term: '가능 | 可能',
      reading: '가능',
      tw_translation: '可能',
      etymology: '漢字語',
      pos: '名詞',
      tags: ['基礎100']
    }]
  });
  openMeaningModal(1, false);
  assert.equal(mockReferenceSection.style.display, '');
  assert.match(mockReference.innerHTML, /searchKeyword=%EA%B0%80%EB%8A%A5/);
  assert.match(mockReference.innerHTML, />國立國語院標準國語大辭典</);
  assert.equal(mockReference.innerHTML.includes('가능'), false);

  store.set({
    currentCollectionId: 'korean-terms',
    allRecords: [{
      row_index: 1,
      ja_term: '가능 | 可能',
      tags: ['團體名']
    }]
  });
  openMeaningModal(1, false);
  assert.equal(mockReferenceSection.style.display, 'none');

  store.set({
    currentCollectionId: 'korean-terms',
    allRecords: [{
      row_index: 1,
      ja_term: '가능 | 可能',
      tags: ['公司名']
    }]
  });
  openMeaningModal(1, false);
  assert.equal(mockReferenceSection.style.display, 'none');

  store.set({
    currentCollectionId: 'japanese-terms',
    allRecords: [
      { row_index: 1, ja_term: '詞彙一', tw_translation: '說明一' },
      { row_index: 2, ja_term: '詞彙二', tw_translation: '說明二' }
    ],
    filteredRecords: [
      { row_index: 1, ja_term: '詞彙一', tw_translation: '說明一' },
      { row_index: 2, ja_term: '詞彙二', tw_translation: '說明二' }
    ],
    currentPage: 1,
    pageSize: 15,
    invalidTerm: null
  });
  openMeaningModal(1, false);
  assert.equal(card1.classList.contains('active'), true);
  openMeaningModal(2, false);
  assert.equal(card2.classList.contains('active'), true);
  closeDetailModal(false);
  assert.equal(card1.classList.contains('active'), false);
  assert.equal(card2.classList.contains('active'), false);

  store.set({
    currentCollectionId: 'korean-terms',
    allRecords: [{
      row_index: 1,
      ja_term: '하다',
      tw_translation: '做',
      pos: '動詞',
      etymology: '固有語',
      level: '初級'
    }]
  });
  openMeaningModal(1, false);
  assert.equal(mockViewConjugation.style.display, '');
  openConjugationModal(1, false);
  assert.equal(mockConjugationModal.classes.has('open'), true);
  assert.equal(mockConjugationTitle.innerText, '하다');
  assert.match(mockConjugationBody.innerHTML, />해요</);
  assert.match(mockConjugationBody.innerHTML, />합니다</);
  assert.equal(mockConjugationBody.innerHTML.includes('해</div>'), false);
  assert.equal(mockViewConjugation.classList.contains('active'), true);

  store.set({
    currentCollectionId: 'korean-terms',
    allRecords: [{
      row_index: 1,
      ja_term: '가게',
      tw_translation: '店',
      pos: '名詞'
    }]
  });
  openMeaningModal(1, false);
  assert.equal(mockViewConjugation.style.display, 'none');
  assert.equal(mockConjugationModal.classes.has('open'), false);
});


test('Keyboard paging moves the Catalog one page and stops at both edges', async () => {
  const { store } = await import('../js/state.js');
  const { goToRelativePage, getTotalPages } = await import('../js/components/pagination.js');

  mockDOM({});
  global.window = global.window || {};
  global.window.scrollY = 0;
  global.window.scrollTo = () => {};

  const records = Array.from({ length: 35 }, (_, i) => ({
    row_index: i + 1,
    ja_term: `term-${i + 1}`,
    tw_translation: 'x'
  }));
  store.set({ allRecords: records, filteredRecords: records, pageSize: 15, currentPage: 1 });

  assert.equal(getTotalPages(), 3);
  assert.equal(goToRelativePage(-1), false, 'first page has no previous page');
  assert.equal(store.get().currentPage, 1);

  assert.equal(goToRelativePage(1), true);
  assert.equal(store.get().currentPage, 2);
  assert.equal(goToRelativePage(1), true);
  assert.equal(store.get().currentPage, 3);
  assert.equal(goToRelativePage(1), false, 'last page has no next page');
  assert.equal(store.get().currentPage, 3);

  assert.equal(goToRelativePage(-1), true);
  assert.equal(store.get().currentPage, 2);

  store.set({ allRecords: [], filteredRecords: [], currentPage: 1 });
});

test('Every interaction is delegated: no inline handler attributes, every data-action is registered', async () => {
  mockDOM({});
  const sources = ['index.html', 'js/components/cards.js', 'js/components/pagination.js', 'js/components/modal.js', 'js/components/conjugation.js']
    .map(f => [f, readFileSync(resolve(f), 'utf-8')]);

  // 1. No HTML event handler attributes and no onclick-property assignments anywhere.
  for (const [file, src] of sources) {
    const inline = src.match(/\son(click|dblclick|input|change|submit|keyup|keydown|mouse[a-z]+|focus|blur)\s*=/g);
    assert.equal(inline, null, `${file} still uses inline event handler attributes: ${inline}`);
    assert.equal(/\.(onclick|oninput|onchange|ondblclick)\s*=/.test(src), false,
      `${file} still assigns an event handler property`);
  }

  // 2. Every declared action resolves to a handler in the delegation registry.
  const { ACTIONS, dispatchAction } = await import('../js/events.js');
  const declared = new Set();
  for (const [, src] of sources) {
    for (const m of src.matchAll(/data-(?:dblclick-|input-)?action="([^"${]+)"/g)) declared.add(m[1]);
    for (const m of src.matchAll(/setAttribute\('data-action',\s*'([^']+)'\)/g)) declared.add(m[1]);
  }
  assert.ok(declared.size > 20, `expected the markup to declare many actions, found ${declared.size}`);
  for (const name of declared) {
    assert.equal(typeof ACTIONS[name], 'function', `data-action="${name}" has no handler in ACTIONS`);
  }

  // 3. dispatchAction walks up to the nearest element carrying the attribute and forwards data-arg.
  const calls = [];
  const original = ACTIONS.selectPosTab;
  ACTIONS.selectPosTab = (ctx) => calls.push(ctx.arg);
  const button = createMockElement({ 'data-action': 'selectPosTab', 'data-arg': '動詞' });
  const icon = createMockElement({ closest: (sel) => (sel === '[data-action]' ? button : null) });
  assert.equal(dispatchAction({ target: icon }, 'data-action'), true);
  assert.deepEqual(calls, ['動詞']);
  assert.equal(dispatchAction({ target: createMockElement({ closest: () => null }) }, 'data-action'), false);
  ACTIONS.selectPosTab = original;
});
