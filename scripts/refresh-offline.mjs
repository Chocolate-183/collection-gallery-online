
import { parseCSVData } from '../js/parser.js';
import { collectionsConfig, getCollectionDataUrls } from '../js/config.js';
import fs from 'node:fs';

const colId = process.argv[2];
const col = collectionsConfig[colId];
if (!col) { console.error('unknown collection', colId, Object.keys(collectionsConfig)); process.exit(1); }
const { csvUrl } = getCollectionDataUrls(col);
const res = await fetch(csvUrl);
if (!res.ok) { console.error('fetch failed', res.status); process.exit(1); }
const csv = await res.text();
const rows = parseCSVData(csv, colId) || [];
console.log('rows:', rows.length);
fs.writeFileSync(new URL('../' + col.localFallback, import.meta.url), JSON.stringify(rows, null, 2) + '\n');
console.log('wrote', col.localFallback);
