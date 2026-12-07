import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseCSVData,
  parseGvizResponse,
  parseAllCollectionsMetaCSVData,
  parseCSVRows,
  extractGvizTable,
  parseProfilesCSVData,
  parseProfilesGvizResponse,
  formatProfileId,
  parseConjugationCSVData
} from '../js/parser.js';
import {
  matchesKanaGroup,
  matchesHangulInitial,
  getHangulInitialTab,
  filterByQuery,
  filterByLength,
  filterByInitial,
  filterByEtymology,
  filterByPos,
  filterByLevel,
  filterByCategory,
  filterByIrregular,
  sortRecords,
  getSearchRelevanceRank,
  SEARCH_RANKS,
  getFilterSummary
} from '../js/filter.js';
import {
  LENGTH_TABS,
  KANA_TABS,
  QUICK_FILTERS,
  SORT_FIELDS,
  SORT_ORDERS,
  ETYMOLOGY_TABS,
  POS_TABS,
  POS_EXTRA_TABS,
  LEVEL_TABS,
  CATEGORY_TABS,
  IRREGULAR_TABS,
  SCRIPT_VARIANTS
} from '../js/constants.js';
import {
  escapeHtml,
  getExhibitFilterLength,
  formatExhibitTitleHtml,
  getExhibitHangulHeadword,
  getStdictSearchUrl,
  formatStdictReferenceHtml,
  isCollectionAdjusting,
  isCollectionPreparing,
  isCollectionHidden,
  getCollectionHeaderTitleParts,
  applyCollectionHeaderTitle,
  getExhibitCategoryLabel,
  getExhibitDisplayTitle
} from '../js/utils.js';
import { googleSheetsConfig, getCollectionDataUrls, getProfileUrls, collectionsConfig } from '../js/config.js';
import { getWorkProfessionalRows, isConjugatableRecord, getIrregularClass, replaceConjugationsCache } from '../js/conjugations.js';
import { resolveItemConjugationSwipe, rubberBandOffset } from '../js/components/conjugation.js';

test('CSV and GViz parsers handle quotes, newlines, and table extraction', () => {
  const sampleCSV = `ID,日語用詞,台灣意思,假名標音,建立日期,推薦條目
1,"お疲れ様","辛苦了
多行測試","おつかれさま","2024-01-01","211<br>一本"
2,"""Quotes"" Term","包含""雙引號""","クォート","2024-01-02","牛马\\n大厂"`;

  const parsed = parseCSVData(sampleCSV);
  assert.equal(parsed.length, 2);
  assert.equal(parsed[0].ja_term, 'お疲れ様');
  assert.equal(parsed[0].tw_translation, '辛苦了\n多行測試');
  assert.deepEqual(parsed[0].recommendations, ['211', '一本']);
  assert.equal(parsed[1].ja_term, '"Quotes" Term');

  const rows = parseCSVRows('a,b,c\n1,"2\n3",4');
  assert.equal(rows.length, 2);
  assert.deepEqual(rows[1], ['1', '2\n3', '4']);

  const sampleGviz = `google.visualization.Query.setResponse({"status":"ok","table":{"cols":[{"label":"id"}],"rows":[{"c":[{"v":"1"}]}]}});`;
  const table = extractGvizTable(sampleGviz);
  assert.equal(table.rows.length, 1);
  assert.equal(extractGvizTable('invalid input'), null);
});

test('Metadata parsers map hall matrix and legacy key/value sheets', () => {
  const legacy = parseAllCollectionsMetaCSVData(`項目,內容
標題,日本特色詞彙
ID,C101
狀態,調整中
標籤,"日本文化
流行新詞"`);
  assert.equal(legacy['japanese-terms'].title, '日本特色詞彙');
  assert.equal(legacy['japanese-terms'].status, '調整中');
  assert.deepEqual(legacy['japanese-terms'].tags, ['日本文化', '流行新詞']);

  const parsedMap = parseAllCollectionsMetaCSVData(`展廳名,日本特色詞彙,簡中語境破解攻略,韓語單字速成攻略,日語攻擊力
展廳ID,C101,C102,C103,C105
展廳狀態,調整中,開放中,籌備中,開放中`);
  assert.equal(parsedMap['japanese-terms'].status, '調整中');
  assert.equal(parsedMap['china-terms'].status, '開放中');
  assert.equal(parsedMap['korean-terms'].status, '籌備中');
  assert.equal(parsedMap['japanese-attack'].id, 'C105');
});

test('Utils escape HTML and count C103 exhibit titles before the pipe', () => {
  assert.equal(escapeHtml('<script>alert("xss")</script>'), '&lt;script&gt;alert(&quot;xss&quot;)&lt;/script&gt;');
  assert.equal(getExhibitFilterLength('가능 | 可能'), 2);
  assert.equal(getExhibitFilterLength('강하다 | 強하다'), 3);
  assert.equal(formatExhibitTitleHtml('가능 | 可能'), '가능 <span class="awsui-title-separator">|</span><span class="awsui-title-suffix"> 可能</span>');
  assert.equal(getExhibitHangulHeadword('가게'), '가게');
  assert.equal(getExhibitHangulHeadword('가능 | 可能'), '가능');
  assert.equal(
    getStdictSearchUrl('가게'),
    'https://stdict.korean.go.kr/search/searchResult.do?pageSize=10&searchKeyword=%EA%B0%80%EA%B2%8C'
  );
  const refHtml = formatStdictReferenceHtml('가게');
  assert.match(refHtml, />國立國語院標準國語大辭典</);
  assert.equal(refHtml.includes('|'), false);
  assert.equal(refHtml.includes('가게'), false);
  assert.match(refHtml, /searchKeyword=%EA%B0%80%EA%B2%8C/);
  assert.equal(formatStdictReferenceHtml('가능 | 可能').includes('가능'), false);
  assert.equal(formatStdictReferenceHtml('가능 | 可能').includes('可能'), false);
});

test('Gallery header title is Collection number plus Chinese hall name', () => {
  assert.deepEqual(
    getCollectionHeaderTitleParts('korean-terms', { id: 'C103', title: '韓語單字量最強速成攻略' }),
    { hall: 'Collection 103', name: '韓語單字量最強速成攻略' }
  );
  assert.deepEqual(
    getCollectionHeaderTitleParts('japanese-attack', null, collectionsConfig['japanese-attack']),
    { hall: 'Collection 105', name: '日語攻擊力' }
  );
  const el = { innerHTML: '', textContent: '' };
  applyCollectionHeaderTitle(el, 'korean-terms', { id: 'C103', title: '韓語單字量最強速成攻略' });
  assert.match(el.innerHTML, /collection-header-hall">Collection 103</);
  assert.match(el.innerHTML, /collection-header-name">韓語單字量最強速成攻略</);
});

test('Filter engine chains query, length, initials, etymology, POS, and sort', () => {
  assert.equal(matchesKanaGroup('ありがとう', 'あ'), true);
  assert.equal(getHangulInitialTab('가능 | 可能'), 'ㄱ');
  assert.equal(getHangulInitialTab('까치'), 'ㄱ');
  assert.equal(matchesHangulInitial('실수 | 失手', 'ㅅ'), true);

  const mockRecords = [
    { id: '1', ja_term: 'A', tw_translation: '意思A' },
    { id: '2', ja_term: 'B', tw_translation: '意思B' }
  ];
  assert.deepEqual(filterByQuery(mockRecords, '意思a').map(r => r.id), ['1']);

  const lengthRecords = [
    { id: '1', ja_term: '一' },
    { id: '4', ja_term: '四字詞語' },
    { id: '5', ja_term: '五字詞語長' }
  ];
  assert.deepEqual(filterByLength(lengthRecords, LENGTH_TABS.ONE).map(r => r.id), ['1']);
  assert.deepEqual(filterByLength(lengthRecords, LENGTH_TABS.FIVE_PLUS).map(r => r.id), ['5']);
  assert.equal(filterByLength([{ id: 'k2', ja_term: '가능 | 可能' }], LENGTH_TABS.TWO)[0].id, 'k2');

  const records = [
    { id: '#C103-0003', ja_term: '가능 | 可能', reading: '가능', row_index: 3 },
    { id: '#C103-0001', ja_term: '컴퓨터 | computer', reading: '컴퓨터', row_index: 1 },
    { id: '#C103-0002', ja_term: '강하다 | 強하다', reading: '강하다', row_index: 2 }
  ];
  assert.equal(filterByInitial(records, 'ㄱ').length, 2);
  assert.equal(filterByLength(filterByInitial(records, 'ㄱ'), LENGTH_TABS.THREE).length, 1);
  assert.deepEqual(filterByInitial([{ id: 'a', reading: 'あめ' }, { id: 'k', reading: 'かさ' }], 'か').map(r => r.id), ['k']);

  const etymologyRecords = [
    { id: 'hanja', etymology: '漢字語', pos: '名詞' },
    { id: 'loan', etymology: '外來語', pos: '名詞' },
    { id: 'native', etymology: '固有語', pos: '動詞' },
    { id: 'hybrid', etymology: '混種語', pos: '名詞' }
  ];
  assert.deepEqual(filterByEtymology(etymologyRecords, ETYMOLOGY_TABS.HYBRID).map(r => r.id), ['hybrid']);
  assert.deepEqual(filterByPos(etymologyRecords, POS_TABS.VERB).map(r => r.id), ['native']);
  assert.equal(filterByPos(etymologyRecords, POS_TABS.ALL).length, 4);
  assert.deepEqual(filterByLevel([{ id: 'a', level: '初級' }, { id: 'b', level: '中級' }], LEVEL_TABS.BEGINNER).map(r => r.id), ['a']);
  assert.ok(POS_EXTRA_TABS.includes(POS_TABS.BOUND_NOUN));

  const byIdDesc = sortRecords(records, { sortField: SORT_FIELDS.ID, sortOrder: SORT_ORDERS.DESC });
  assert.deepEqual(byIdDesc.map(r => r.id), ['#C103-0003', '#C103-0002', '#C103-0001']);

  const dated = [
    { id: 'old', created_at: '2026-09-01', row_index: 1 },
    { id: 'same-a', created_at: '2026-09-15', row_index: 2 },
    { id: 'same-b', created_at: '2026-09-15', row_index: 3 }
  ];
  const latest = sortRecords(dated, { sortField: SORT_FIELDS.CREATED_AT, sortOrder: SORT_ORDERS.DESC });
  assert.deepEqual(latest.map(r => r.id), ['same-b', 'same-a', 'old']);
});

test('Search relevance ranks title exact > prefix > partial > other, then the chosen sort', () => {
  const records = [
    { id: 'other', ja_term: 'とり', tw_translation: 'かさ的朋友', row_index: 1 },
    { id: 'partial', ja_term: 'あまかさ', row_index: 2 },
    { id: 'exact', ja_term: 'かさ', row_index: 3 },
    { id: 'prefix', ja_term: 'かさなる', row_index: 4 },
    { id: 'prefix-trad', ja_term: '우산', traditional_term: 'かさブランド', row_index: 5 }
  ];

  assert.equal(getSearchRelevanceRank(records[2], 'かさ'), SEARCH_RANKS.EXACT);
  assert.equal(getSearchRelevanceRank(records[3], 'かさ'), SEARCH_RANKS.PREFIX);
  assert.equal(getSearchRelevanceRank(records[4], 'かさ'), SEARCH_RANKS.PREFIX);
  assert.equal(getSearchRelevanceRank(records[1], 'かさ'), SEARCH_RANKS.PARTIAL);
  assert.equal(getSearchRelevanceRank(records[0], 'かさ'), SEARCH_RANKS.OTHER);
  assert.equal(getSearchRelevanceRank(records[2], 'KASA'), SEARCH_RANKS.OTHER);
  assert.equal(getSearchRelevanceRank({ ja_term: 'Kasa' }, 'kasa'), SEARCH_RANKS.EXACT);

  const sorted = sortRecords(records, { sortField: SORT_FIELDS.ID, sortOrder: SORT_ORDERS.ASC, searchQuery: 'かさ' });
  assert.deepEqual(sorted.map(r => r.id), ['exact', 'prefix', 'prefix-trad', 'partial', 'other']);

  // Within one relevance tier the selected sort still applies.
  const tied = sortRecords(
    [
      { id: 'b', ja_term: 'かさなる', row_index: 1 },
      { id: 'a', ja_term: 'かさぶた', row_index: 2 }
    ],
    { sortField: SORT_FIELDS.ID, sortOrder: SORT_ORDERS.ASC, searchQuery: 'かさ' }
  );
  assert.deepEqual(tied.map(r => r.id), ['a', 'b']);

  // No query: relevance is inert, sheet/sort order is untouched.
  const unsearched = sortRecords(records, { sortField: SORT_FIELDS.ID, sortOrder: SORT_ORDERS.ASC });
  assert.deepEqual(unsearched.map(r => r.id), ['exact', 'other', 'partial', 'prefix', 'prefix-trad']);
});

test('Sheets URL builders', () => {
  assert.equal(
    googleSheetsConfig.getCsvUrl('SHEET_ID', '123'),
    'https://docs.google.com/spreadsheets/d/SHEET_ID/export?format=csv&gid=123'
  );
  assert.equal(googleSheetsConfig.getCsvUrl('', '123'), null);

  const krCol = collectionsConfig['korean-terms'];
  const krUrls = getCollectionDataUrls(krCol);
  assert.ok(krUrls.csvUrl.includes(`/${krCol.sheetId}/`) && krUrls.csvUrl.includes(`gid=${krCol.gid}`));
  assert.ok(krUrls.gvizUrl.includes('tqx=out:json'));
  assert.deepEqual(getCollectionDataUrls({ id: 'x', localFallback: 'x.json' }), { csvUrl: null, gvizUrl: null, localFallback: 'x.json' });
  assert.equal(getProfileUrls().localFallback, 'profiles.json');
});

test('Gallery CSV maps C103 columns, tags, and GViz formatted ids', () => {
  const krCsv = `ID,顯示,諺文,副標,發音,意思,新增日期,推薦條目,詞源,詞性,Level,標籤
#C103-0002,가능 | 可能,가능,可能,가능,可能,2026-09-15,,漢字語,名詞,初級,基礎100
#C103-0005,실수 | 失手,실수,失手,실수,失誤,2026-09-15,,漢字語,名詞,中級,`;
  const kr = parseCSVData(krCsv, 'korean-terms');
  assert.equal(kr[0].ja_term, '가능 | 可能');
  assert.equal(kr[0].tw_translation, '可能');
  assert.equal(kr[0].etymology, '漢字語');
  assert.equal(kr[0].pos, '名詞');
  assert.equal(kr[0].level, '初級');
  assert.equal(kr[1].level, '中級');
  assert.deepEqual(kr[0].tags, ['基礎100']);
  assert.deepEqual(filterByCategory(kr, CATEGORY_TABS.BASIC100).map(r => r.id), ['#C103-0002']);
  const named = [
    { id: 'p', tags: ['人名'] },
    { id: 'g', tags: ['團體名'] },
    { id: 'c', tags: ['公司名'] },
    { id: 'b', tags: ['基礎100'] }
  ];
  assert.deepEqual(filterByCategory(named, CATEGORY_TABS.PERSON).map(r => r.id), ['p']);
  assert.deepEqual(filterByCategory(named, CATEGORY_TABS.GROUP).map(r => r.id), ['g']);
  assert.deepEqual(filterByCategory(named, CATEGORY_TABS.COMPANY).map(r => r.id), ['c']);
  assert.deepEqual(filterByCategory(named, CATEGORY_TABS.BASIC100).map(r => r.id), ['b']);
  assert.equal(getExhibitCategoryLabel(named[0]), '人名');
  assert.equal(getExhibitCategoryLabel(named[3]), '');

  const atkCsv = `ID,詞彙,解釋,新增日期,推薦條目,標籤
#C105-0002,どけ,滾開、讓開,2026-10-13,"失せろ
出てけ",`;
  const atk = parseCSVData(atkCsv, 'japanese-attack');
  assert.equal(atk[0].id, '#C105-0002');
  assert.equal(atk[0].ja_term, 'どけ');
  assert.equal(atk[0].tw_translation, '滾開、讓開');
  assert.equal(atk[0].reading, '');
  assert.deepEqual(atk[0].recommendations, ['失せろ', '出てけ']);

  const jpCsv = `ID,日語用詞,台灣用詞,読み方,新增日期,推薦條目,標籤
#C101-0002,1LDK,一房一廳一廚（格局）,ワンエルディーケー,2026-09-02,物件,基礎100`;
  const jp = parseCSVData(jpCsv, 'japanese-terms');
  assert.deepEqual(jp[0].tags, ['基礎100']);

  const cnCsv = `ID,大陆,繁體中文,台灣用詞,新增日期,推薦條目,標籤
#C102-0007,二维码,二維碼,QR Code,2026-09-04,微信,基礎100`;
  const cn = parseCSVData(cnCsv, 'china-terms');
  assert.equal(cn[0].ja_term, '二维码');
  assert.equal(cn[0].traditional_term, '二維碼');
  assert.equal(cn[0].tw_translation, 'QR Code');
  assert.equal(getExhibitDisplayTitle(cn[0], SCRIPT_VARIANTS.SIMPLIFIED), '二维码');
  assert.equal(getExhibitDisplayTitle(cn[0], SCRIPT_VARIANTS.TRADITIONAL), '二維碼');
  assert.deepEqual(filterByQuery(cn, '二維碼').map(r => r.id), ['#C102-0007']);

  const sampleGviz = `google.visualization.Query.setResponse(${JSON.stringify({
    status: 'ok',
    table: {
      cols: [
        { label: 'ID' }, { label: '顯示' }, { label: '諺文' }, { label: '副標' },
        { label: '發音' }, { label: '意思' }, { label: '新增日期' }, { label: '推薦條目' },
        { label: '詞源' }, { label: '詞性' }, { label: 'Level' }, { label: '標籤' }
      ],
      rows: [{
        c: [
          { v: 2.0, f: '#C103-0002' },
          { v: '가능 | 可能' },
          { v: '가능' },
          { v: '可能' },
          { v: '가능' },
          { v: '可能' },
          { v: 'Date(2026,8,15)', f: '2026-09-15' },
          { v: '' },
          { v: '漢字語' },
          { v: '名詞' },
          { v: '初級' },
          { v: '基礎100' }
        ]
      }, {
        c: [
          { v: 1047 },
          { v: '실수 | 失手' },
          { v: '실수' },
          { v: '失手' },
          { v: '실수' },
          { v: '失誤' },
          { v: 'Date(2026,8,15)' },
          { v: '' },
          { v: '漢字語' },
          { v: '名詞' },
          { v: '中級' },
          { v: '' }
        ]
      }]
    }
  })});`;
  const parsed = parseGvizResponse(sampleGviz, 'korean-terms');
  assert.equal(parsed[0].id, '#C103-0002');
  assert.equal(parsed[0].created_at, '2026-09-15');
  assert.equal(parsed[0].level, '初級');
  assert.equal(parsed[1].id, '#C103-1047');
  assert.equal(parsed[1].level, '中級');
});

test('Profile parsers and hall status helpers', () => {
  assert.equal(formatProfileId(2), '#P-0002');
  const csv = `ID,English Name,Chinese Name,IG,Youtube,Gmail,Description
#P-0002,Chocolate,巧克力,不公開,不公開,不公開,"CGO Master
歡迎大家來玩"`;
  const parsed = parseProfilesCSVData(csv);
  assert.equal(parsed[0].zhName, '巧克力');
  assert.equal(parsed[0].description, 'CGO Master\n歡迎大家來玩');

  const gviz = `google.visualization.Query.setResponse({"status":"ok","table":{"cols":[{"label":"ID"},{"label":"English Name"},{"label":"Chinese Name"},{"label":"IG"},{"label":"Youtube"},{"label":"Gmail"},{"label":"Description"}],"rows":[{"c":[{"v":2.0,"f":"#P-0002"},{"v":"Chocolate"},{"v":"巧克力"},{"v":"不公開"},{"v":"不公開"},{"v":"不公開"},{"v":"CGO Master\\\\n歡迎大家來玩"}]}]}});`;
  const fromGviz = parseProfilesGvizResponse(gviz);
  assert.equal(fromGviz[0].id, '#P-0002');

  assert.equal(isCollectionAdjusting({ status: '調整中' }), true);
  assert.equal(isCollectionPreparing({ status: '籌備中' }), true);
  assert.equal(isCollectionHidden({ status: '不顯示' }), true);
  assert.equal(isCollectionHidden({ status: '開放中' }), false);
});

test('Catalog quick filters map Latest / Random / 基礎100 / Level', async () => {
  const makePill = (tab) => {
    const classes = new Set();
    return {
      getAttribute: () => tab,
      classList: {
        toggle(name, on) {
          if (name !== 'active') return;
          if (on) classes.add('active');
          else classes.delete('active');
        },
        add(name) { if (name === 'active') classes.add('active'); },
        remove(name) { if (name === 'active') classes.delete('active'); },
        contains(name) { return classes.has(name); }
      }
    };
  };
  const pills = {
    LATEST10: makePill('LATEST10'),
    RANDOM10: makePill('RANDOM10'),
    BASIC100: makePill('BASIC100'),
    [QUICK_FILTERS.BEGINNER]: makePill(QUICK_FILTERS.BEGINNER),
    [QUICK_FILTERS.INTERMEDIATE]: makePill(QUICK_FILTERS.INTERMEDIATE),
    [QUICK_FILTERS.ADVANCED]: makePill(QUICK_FILTERS.ADVANCED)
  };
  const activeQuickTabs = () => Object.entries(pills)
    .filter(([, el]) => el.classList.contains('active'))
    .map(([tab]) => tab);
  global.document = {
    getElementById: () => null,
    querySelectorAll: (sel) => sel.includes('#quick-filter-tabs') ? Object.values(pills) : [],
    querySelector: () => null
  };

  const { store } = await import('../js/state.js');
  const { selectQuickFilter } = await import('../js/filter.js');

  store.set({
    currentLengthTab: LENGTH_TABS.ALL,
    currentInitialTab: KANA_TABS.ALL,
    loanwordOnly: false,
    categoryTab: CATEGORY_TABS.ALL,
    levelTab: LEVEL_TABS.ALL,
    currentSortField: SORT_FIELDS.STANDARD,
    currentSortOrder: SORT_ORDERS.ASC,
    currentCollectionId: 'japanese-terms',
    allRecords: [],
    filteredRecords: [],
    pageSize: 50
  });
  assert.equal(getFilterSummary(), '読み方 正序');

  selectQuickFilter(QUICK_FILTERS.LATEST10);
  assert.equal(store.get().currentSortField, SORT_FIELDS.CREATED_AT);
  assert.equal(store.get().pageSize, 10);
  assert.deepEqual(activeQuickTabs(), ['LATEST10']);

  selectQuickFilter(QUICK_FILTERS.RANDOM10);
  assert.equal(store.get().currentSortField, SORT_FIELDS.RANDOM);
  assert.equal(store.get().pageSize, 10);
  assert.deepEqual(activeQuickTabs(), ['RANDOM10']);

  selectQuickFilter(QUICK_FILTERS.BASIC100);
  assert.equal(store.get().categoryTab, CATEGORY_TABS.BASIC100);
  assert.equal(store.get().pageSize, 100);
  assert.equal(store.get().currentSortField, SORT_FIELDS.STANDARD);
  assert.deepEqual(activeQuickTabs(), ['BASIC100']);

  selectQuickFilter(QUICK_FILTERS.LATEST10);
  assert.equal(store.get().categoryTab, CATEGORY_TABS.ALL);
  assert.equal(store.get().currentSortField, SORT_FIELDS.CREATED_AT);
  assert.equal(store.get().pageSize, 10);
  assert.deepEqual(activeQuickTabs(), ['LATEST10']);

  store.set({
    currentCollectionId: 'korean-terms',
    currentSortField: SORT_FIELDS.TITLE,
    currentSortOrder: SORT_ORDERS.ASC,
    categoryTab: CATEGORY_TABS.ALL,
    levelTab: LEVEL_TABS.ALL,
    pageSize: 10
  });
  selectQuickFilter(QUICK_FILTERS.BEGINNER);
  assert.equal(store.get().levelTab, LEVEL_TABS.BEGINNER);
  assert.equal(store.get().categoryTab, CATEGORY_TABS.ALL);
  assert.equal(store.get().pageSize, 100);
  assert.equal(store.get().currentSortField, SORT_FIELDS.TITLE);
  assert.deepEqual(activeQuickTabs(), [QUICK_FILTERS.BEGINNER]);

  selectQuickFilter(QUICK_FILTERS.INTERMEDIATE);
  assert.equal(store.get().levelTab, LEVEL_TABS.INTERMEDIATE);
  assert.deepEqual(activeQuickTabs(), [QUICK_FILTERS.INTERMEDIATE]);

  selectQuickFilter(QUICK_FILTERS.ADVANCED);
  assert.equal(store.get().levelTab, LEVEL_TABS.ADVANCED);
  assert.deepEqual(activeQuickTabs(), [QUICK_FILTERS.ADVANCED]);

  selectQuickFilter(QUICK_FILTERS.BASIC100);
  assert.equal(store.get().categoryTab, CATEGORY_TABS.BASIC100);
  assert.equal(store.get().levelTab, LEVEL_TABS.ALL);
  assert.deepEqual(activeQuickTabs(), ['BASIC100']);

  selectQuickFilter(QUICK_FILTERS.BEGINNER);
  assert.equal(store.get().levelTab, LEVEL_TABS.BEGINNER);
  assert.equal(store.get().categoryTab, CATEGORY_TABS.ALL);
  selectQuickFilter(QUICK_FILTERS.BEGINNER);
  assert.equal(store.get().levelTab, LEVEL_TABS.ALL);
  assert.equal(store.get().pageSize, 100);
  assert.deepEqual(activeQuickTabs(), []);
});

test('C103 irregular classes come from the 아/어 form, not the lemma spelling', () => {
  const entry = present => ({ present: [present] });
  const cases = [
    ['걷다', '걸어', IRREGULAR_TABS.D],
    ['깨닫다', '깨달아', IRREGULAR_TABS.D],
    ['춥다', '추워', IRREGULAR_TABS.B],
    ['짓다', '지어', IRREGULAR_TABS.S],
    ['빨갛다', '빨개', IRREGULAR_TABS.H],
    ['모르다', '몰라', IRREGULAR_TABS.REU],
    ['서두르다', '서둘러', IRREGULAR_TABS.REU],
    ['푸르다', '푸르러', IRREGULAR_TABS.REO],
    ['푸다', '퍼', IRREGULAR_TABS.U],
    ['공부하다', '공부해', IRREGULAR_TABS.YEO],
    ['쓰다', '써', IRREGULAR_TABS.EU_DROP],
    ['바쁘다', '바빠', IRREGULAR_TABS.EU_DROP],
    ['따르다', '따라', IRREGULAR_TABS.EU_DROP],
    ['들르다', '들러', IRREGULAR_TABS.EU_DROP]
  ];
  for (const [lemma, present, expected] of cases) {
    assert.equal(getIrregularClass(lemma, entry(present)), expected, `${lemma} → ${expected}`);
  }

  // ㄹ 탈락 only shows up in the formal-high form (살아 but 삽니다).
  assert.equal(
    getIrregularClass('살다', { present: ['살아', '살아요', '산다', '삽니다'] }),
    IRREGULAR_TABS.RIEUL_DROP
  );
  assert.equal(
    getIrregularClass('만들다', { present: ['만들어', '만들어요', '만든다', '만듭니다'] }),
    IRREGULAR_TABS.RIEUL_DROP
  );

  // Stems that never change shape, plus Dongsa rows that over-apply ㄷ / 르.
  const regular = [
    ['받다', '받아'], ['웃다', '웃어'], ['입다', '입어'], ['좋다', '좋아'],
    ['곧다', '골아'], ['뒤따르다', '뒤딸라']
  ];
  for (const [lemma, present] of regular) {
    assert.equal(getIrregularClass(lemma, entry(present)), null, `${lemma} should stay regular`);
  }
  assert.equal(getIrregularClass('가방', null), null);
});

test('Filter Irregular keeps only conjugatable stems of that class', () => {
  replaceConjugationsCache([
    { lemma: '걷다', present: ['걸어', '걸어요', '걷는다', '걷습니다'] },
    { lemma: '춥다', present: ['추워', '추워요', '춥다', '춥습니다'] },
    { lemma: '받다', present: ['받아', '받아요', '받는다', '받습니다'] },
    { lemma: '살다', present: ['살아', '살아요', '산다', '삽니다'] }
  ]);
  const records = [
    { ja_term: '걷다', pos: POS_TABS.VERB },
    { ja_term: '춥다', pos: POS_TABS.ADJECTIVE },
    { ja_term: '받다', pos: POS_TABS.VERB },
    { ja_term: '살다', pos: POS_TABS.VERB },
    { ja_term: '가방 | bag', pos: POS_TABS.NOUN }
  ];

  assert.equal(filterByIrregular(records, IRREGULAR_TABS.ALL).length, 5);
  assert.deepEqual(filterByIrregular(records, IRREGULAR_TABS.RIEUL_DROP).map(r => r.ja_term), ['살다']);
  assert.deepEqual(filterByIrregular(records, IRREGULAR_TABS.D).map(r => r.ja_term), ['걷다']);
  assert.deepEqual(filterByIrregular(records, IRREGULAR_TABS.B).map(r => r.ja_term), ['춥다']);
  assert.deepEqual(filterByIrregular(records, IRREGULAR_TABS.S), []);
  replaceConjugationsCache([]);
});

test('C103 conjugations parse and Work/Professional keep 해요/합니다', () => {
  const csv = `기본형,현재형,과거형,미래형,현재 의문형,과거 의문형,명령형,청유형,연결형 / 기타
하다,"해
해요
한다
합니다","했어
했어요
했다
했습니다","할 거야
할 거예요
할 거다
할 겁니다
하겠어
하겠어요
하겠다
하겠습니다","해?
해요?
하니?
합니까?","했어?
했어요?
했니?
했습니까?","해
하세요
해라
하십시오","해
해요
하자
합시다","하면
하고
했
할
함"`;
  const parsed = parseConjugationCSVData(csv);
  assert.equal(parsed.length, 1);
  assert.deepEqual(parsed[0].present, ['해', '해요', '한다', '합니다']);
  const work = getWorkProfessionalRows(parsed[0]).flat();
  const byId = Object.fromEntries(work.map(s => [s.id, s.forms.map(f => f.value)]));
  assert.deepEqual(byId.present, ['해요', '합니다']);
  assert.deepEqual(byId.past, ['했어요', '했습니다']);
  assert.deepEqual(byId.future, ['할 거예요', '할 겁니다', '하겠어요', '하겠습니다']);
  assert.deepEqual(byId['present-question'], ['해요?', '합니까?']);
  assert.deepEqual(byId['past-question'], ['했어요?', '했습니까?']);
  assert.deepEqual(byId.command, ['하세요', '하십시오']);
  assert.deepEqual(byId.suggestion, ['해요', '합시다']);
  assert.deepEqual(byId.connective, ['하면', '하고']);
  assert.deepEqual(byId.other, ['했', '할', '함']);
  const rows = getWorkProfessionalRows(parsed[0]);
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[0].map(s => s.title), ['Present', 'Past', 'Future']);
  assert.deepEqual(rows[1].map(s => s.title), ['Present Question', 'Past Question', 'Commands']);
  assert.deepEqual(rows[2].map(s => s.title), ['Suggestions', 'Connective', 'Other']);
  assert.equal(isConjugatableRecord({ pos: '動詞' }), true);
  assert.equal(isConjugatableRecord({ pos: '形容詞' }), true);
  assert.equal(isConjugatableRecord({ pos: '名詞' }), false);
});

test('C103 mobile Item/Conjugation swipe opens from left page and rubber-bands at edges', () => {
  const width = 390;

  const open = resolveItemConjugationSwipe(-80, 0, width, { canGoConjugation: true, onConjugation: false });
  assert.equal(open.action, 'open-conjugation');
  assert.equal(open.rubberBand, false);
  assert.equal(open.itemDrag, -80);
  assert.equal(open.conjDrag, -80);

  const stay = resolveItemConjugationSwipe(-20, 0, width, { canGoConjugation: true, onConjugation: false });
  assert.equal(stay.action, 'stay');

  const edgeRight = resolveItemConjugationSwipe(80, 0, width, { canGoConjugation: true, onConjugation: false });
  assert.equal(edgeRight.action, 'rubber');
  assert.equal(edgeRight.rubberBand, true);
  assert.equal(edgeRight.itemDrag, rubberBandOffset(80, width));
  assert.ok(Math.abs(edgeRight.itemDrag) < 80);

  const noun = resolveItemConjugationSwipe(-80, 0, width, { canGoConjugation: false, onConjugation: false });
  assert.equal(noun.action, 'rubber');

  const back = resolveItemConjugationSwipe(80, 0, width, { canGoConjugation: true, onConjugation: true });
  assert.equal(back.action, 'close-conjugation');
  assert.equal(back.itemDrag, 80);
  assert.equal(back.conjDrag, 80);

  const farRight = resolveItemConjugationSwipe(-80, 0, width, { canGoConjugation: true, onConjugation: true });
  assert.equal(farRight.action, 'rubber');
  assert.equal(farRight.conjDrag, rubberBandOffset(-80, width));
  assert.ok(Math.abs(farRight.conjDrag) < 80);

  const vertical = resolveItemConjugationSwipe(-80, 90, width, { canGoConjugation: true, onConjugation: false });
  assert.equal(vertical.action, 'ignore');
});
