let bitable = null;
async function loadBitableSdk() {
  if (bitable) return bitable;
  const sdkUrls = [
    'https://cdn.jsdelivr.net/npm/@lark-base-open/js-sdk@1.0.2/dist/index.mjs',
    'https://unpkg.com/@lark-base-open/js-sdk@1.0.2/dist/index.mjs',
    'https://esm.sh/@lark-base-open/js-sdk@1.0.2'
  ];
  let lastError = null;
  for (const url of sdkUrls) {
    try {
      const mod = await import(url);
      bitable = mod.bitable;
      if (bitable) return bitable;
    } catch (err) {
      lastError = err;
      console.warn('Base JS SDK 加载失败：', url, err);
    }
  }
  throw new Error('Base JS SDK 加载失败。请确认电脑网络可以访问 npm CDN；如果公司网络拦截 CDN，请改用 npm 版或换网络测试。' + (lastError ? ' 原始错误：' + (lastError.message || lastError) : ''));
}

const STORAGE_KEY = 'weekly_report_collector_config_v2';
const DEFAULT_EXCLUDED_FIELDS = [
  '周报时间段'
];

let running = false;
let lastPreviewRows = [];

const initialConfig = Object.assign({
  sourceNames: '周报26.5.6-5.10\n周报26.5.11-5.17',
  targetName: '个人周报汇总',
  weekField: '周报时间段',
  fieldMode: 'auto',
  manualFields: '',
  excludedFields: DEFAULT_EXCLUDED_FIELDS.join('\n'),
  dedupeFields: '姓名',
  removePrefix: true,
  skipDuplicates: true
}, loadConfig());

document.getElementById('app').innerHTML = `
  <div class="wrap">
    <div class="card">
      <div class="head">
        <div>
          <div class="title">员工周报汇总助手 <span class="badge">免 npm 版</span></div>
          <div class="sub">不用 npm 安装；输入左侧周报表名，自动把同名字段汇总到总表</div>
        </div>
      </div>
      <div class="body">
        <div>
          <label>要汇总的周报表名 / 左侧名称（每行一个，也支持逗号分隔）</label>
          <textarea id="sourceNames" placeholder="例如：\n周报26.5.6-5.10\n周报26.5.11-5.17"></textarea>
          <div class="small">这里填截图左边的每周名称。插件会按名称去多维表格里找对应数据表。</div>
        </div>

        <div class="grid2">
          <div>
            <label>汇总总表名称</label>
            <input id="targetName" placeholder="例如：个人周报汇总" />
          </div>
          <div>
            <label>总表里的周报时间字段名</label>
            <input id="weekField" placeholder="例如：周报时间段" />
          </div>
        </div>

        <div>
          <label>字段复制方式</label>
          <div class="radioRow">
            <label class="check"><input type="radio" name="fieldMode" value="auto" id="fieldModeAuto" /> 自动复制：周报表和总表里名称相同的所有字段</label>
            <label class="check"><input type="radio" name="fieldMode" value="manual" id="fieldModeManual" /> 手动复制：只复制下面写的字段</label>
          </div>
          <div class="small">推荐用自动复制。这样后面新增问题字段，只要周报表和总表字段名一致，就不用改插件。</div>
        </div>

        <div class="grid2">
          <div>
            <label>手动字段列表（选择“手动复制”时生效，每行一个）</label>
            <textarea id="manualFields" placeholder="例如：\n姓名\n所属部门\n职位\n本周工作总结\n下周计划"></textarea>
          </div>
          <div>
            <label>自动复制时要排除的字段（每行一个，可选）</label>
            <textarea id="excludedFields" placeholder="例如：\n周报时间段\n创建时间\n修改时间"></textarea>
          </div>
        </div>

        <div class="grid2">
          <div>
            <label>去重字段名（每行一个，默认按“姓名 + 周报时间段”去重）</label>
            <input id="dedupeFields" placeholder="例如：姓名" />
          </div>
          <div class="tipsBox">
            <div class="tipsTitle">说明</div>
            <div class="small">自动模式会以“总表字段”为准：只有总表存在、周报表也存在的同名字段才会写入。没有同名字段的内容会自动跳过。</div>
          </div>
        </div>

        <div class="options">
          <label class="check"><input type="checkbox" id="removePrefix" /> 周报时间段自动去掉“周报”前缀，例如“周报26.5.6-5.10”写入“26.5.6-5.10”</label>
          <label class="check"><input type="checkbox" id="skipDuplicates" /> 按“去重字段 + 周报时间段”跳过总表已存在记录</label>
        </div>

        <div class="actions">
          <button class="secondary" id="scanBtn">扫描左侧周报表</button>
          <button class="secondary" id="scanFieldsBtn">扫描可复制字段</button>
          <button class="secondary" id="saveBtn">保存配置</button>
          <button class="warn" id="previewBtn">先预览</button>
          <button class="good" id="runBtn">开始汇总写入总表</button>
          <button class="danger" id="clearLogBtn">清空日志</button>
        </div>

        <div id="log" class="log"></div>
        <div id="previewWrap" class="previewWrap"><table class="preview" id="previewTable"></table></div>
      </div>
    </div>
  </div>
`;

const $ = (id) => document.getElementById(id);
$('sourceNames').value = initialConfig.sourceNames;
$('targetName').value = initialConfig.targetName;
$('weekField').value = initialConfig.weekField;
$('manualFields').value = initialConfig.manualFields;
$('excludedFields').value = initialConfig.excludedFields;
$('dedupeFields').value = initialConfig.dedupeFields;
$('removePrefix').checked = !!initialConfig.removePrefix;
$('skipDuplicates').checked = !!initialConfig.skipDuplicates;
$('fieldModeAuto').checked = initialConfig.fieldMode !== 'manual';
$('fieldModeManual').checked = initialConfig.fieldMode === 'manual';

$('scanBtn').onclick = scanWeeklyTables;
$('scanFieldsBtn').onclick = scanCopyableFields;
$('saveBtn').onclick = () => { saveConfig(getConfig()); log('配置已保存。', 'ok'); };
$('previewBtn').onclick = () => collectAndMaybeWrite({ dryRun: true });
$('runBtn').onclick = () => collectAndMaybeWrite({ dryRun: false });
$('clearLogBtn').onclick = () => { $('log').innerHTML = ''; $('previewWrap').style.display = 'none'; };

function loadConfig() {
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}'); } catch { return {}; }
}

function saveConfig(cfg) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
}

function getConfig() {
  return {
    sourceNames: $('sourceNames').value.trim(),
    targetName: $('targetName').value.trim(),
    weekField: $('weekField').value.trim(),
    fieldMode: $('fieldModeManual').checked ? 'manual' : 'auto',
    manualFields: $('manualFields').value.trim(),
    excludedFields: $('excludedFields').value.trim(),
    dedupeFields: $('dedupeFields').value.trim(),
    removePrefix: $('removePrefix').checked,
    skipDuplicates: $('skipDuplicates').checked
  };
}

function parseList(text) {
  return String(text || '')
    .split(/[\n,，;；]+/)
    .map(s => s.trim())
    .filter(Boolean);
}

function uniqueKeepOrder(list) {
  const seen = new Set();
  const out = [];
  for (const item of list) {
    const k = norm(item);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(item);
  }
  return out;
}

function norm(s) {
  return String(s || '').replace(/\s+/g, '').toLowerCase();
}

function deriveWeekName(tableName, removePrefix) {
  const raw = String(tableName || '').trim();
  return removePrefix ? raw.replace(/^周报\s*/i, '').trim() : raw;
}

function log(msg, type = 'info') {
  const cls = type === 'ok' ? 'ok' : type === 'err' ? 'err' : type === 'warn' ? 'warnText' : 'info';
  const time = new Date().toLocaleTimeString('zh-CN', { hour12: false });
  $('log').innerHTML += `<span class="${cls}">[${time}] ${escapeHtml(msg)}</span>\n`;
  $('log').scrollTop = $('log').scrollHeight;
}

function escapeHtml(s) {
  return String(s)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#039;');
}

function valueToText(val) {
  if (val == null) return '';
  if (typeof val === 'string' || typeof val === 'number' || typeof val === 'boolean') return String(val);
  if (Array.isArray(val)) return val.map(valueToText).filter(Boolean).join('、');
  if (typeof val === 'object') {
    if (val.text != null) return String(val.text);
    if (val.name != null) return String(val.name);
    if (val.title != null) return String(val.title);
    if (val.link != null) return String(val.link);
    return Object.values(val).map(valueToText).filter(Boolean).join(' ');
  }
  return String(val);
}

function duplicateKey(rowObj, dedupeFields, weekFieldName) {
  const parts = dedupeFields.map(f => valueToText(rowObj[f]).trim());
  if (!dedupeFields.length || parts.some(v => !v)) return '';
  parts.push(valueToText(rowObj[weekFieldName]).trim());
  return parts.map(norm).join('||');
}

async function getTableByNameExact(name) {
  await loadBitableSdk();
  const metas = await bitable.base.getTableMetaList();
  const meta = metas.find(t => norm(t.name) === norm(name));
  if (!meta) {
    throw new Error(`找不到数据表：“${name}”。请确认左侧名称是否完全一致。`);
  }
  return await bitable.base.getTableById(meta.id);
}

async function getFieldMetaMap(table) {
  const metas = await table.getFieldMetaList();
  const map = new Map();
  metas.forEach(f => map.set(norm(f.name), f));
  return { metas, map };
}

function requireField(metaMap, fieldName, tableName) {
  const meta = metaMap.get(norm(fieldName));
  if (!meta) throw new Error(`表“${tableName}”缺少字段：“${fieldName}”`);
  return meta;
}

async function getAllRecords(table, { stringValue = true } = {}) {
  const all = [];
  let pageToken = undefined;
  let guard = 0;
  do {
    const res = await table.getRecordsByPage({ pageSize: 200, pageToken, stringValue });
    all.push(...(res.records || []));
    pageToken = res.pageToken || res.page_token;
    guard += 1;
    if (guard > 500) throw new Error('分页读取超过 500 页，已自动停止，避免死循环。');
    if (!(res.hasMore || res.has_more)) break;
  } while (pageToken !== undefined && pageToken !== null && pageToken !== '');
  return all;
}

async function createCellSmart(field, value) {
  const text = valueToText(value).trim();
  if (!text) return null;

  try {
    return await field.createCell(text);
  } catch (err1) {
    const parts = text.split(/[、,，;；\n]+/).map(s => s.trim()).filter(Boolean);
    if (parts.length > 1) {
      try { return await field.createCell(parts); } catch (err2) { /* continue */ }
    }
    throw err1;
  }
}

async function buildExistingKeys(targetTable, targetMetaMap, dedupeFields, weekFieldName) {
  const fieldsForKey = [...dedupeFields, weekFieldName];
  const metas = fieldsForKey.map(name => targetMetaMap.get(norm(name)));
  if (metas.some(meta => !meta)) return new Set();

  const records = await getAllRecords(targetTable, { stringValue: true });
  const keys = new Set();
  records.forEach(r => {
    const rowObj = {};
    fieldsForKey.forEach((fieldName, idx) => {
      rowObj[fieldName] = valueToText(r.fields?.[metas[idx].id]).trim();
    });
    const key = duplicateKey(rowObj, dedupeFields, weekFieldName);
    if (key) keys.add(key);
  });
  return keys;
}

function getCopyFieldNames({ cfg, sourceMetaMap, targetMetas, targetMetaMap, sourceTableName, targetTableName }) {
  const weekNorm = norm(cfg.weekField);
  const excluded = new Set(parseList(cfg.excludedFields).map(norm));
  excluded.add(weekNorm);

  if (cfg.fieldMode === 'manual') {
    const manual = uniqueKeepOrder(parseList(cfg.manualFields)).filter(name => !excluded.has(norm(name)));
    if (!manual.length) throw new Error('你选择了“手动复制”，请先填写要复制的字段名。');
    manual.forEach(fieldName => {
      requireField(sourceMetaMap, fieldName, sourceTableName);
      requireField(targetMetaMap, fieldName, targetTableName);
    });
    return manual;
  }

  return targetMetas
    .map(meta => meta.name)
    .filter(name => !excluded.has(norm(name)))
    .filter(name => sourceMetaMap.has(norm(name)));
}

async function scanWeeklyTables() {
  try {
    setBusy(true);
    log('开始扫描当前 Base 下的数据表...', 'info');
    await loadBitableSdk();
    const metas = await bitable.base.getTableMetaList();
    const names = metas.map(m => m.name).filter(n => /^周报/i.test(n) && !/汇总/.test(n));
    if (!names.length) {
      log('未扫描到以“周报”开头的数据表。你可以手动输入左侧表名。', 'warn');
      return;
    }
    $('sourceNames').value = names.join('\n');
    saveConfig(getConfig());
    log(`已填入 ${names.length} 个周报表名。`, 'ok');
  } catch (err) {
    log(err.message || err, 'err');
  } finally {
    setBusy(false);
  }
}

async function scanCopyableFields() {
  try {
    setBusy(true);
    const cfg = getConfig();
    saveConfig(cfg);
    const sourceNames = parseList(cfg.sourceNames);
    if (!sourceNames.length) return log('请先填写要汇总的周报表名。', 'err');
    if (!cfg.targetName) return log('请先填写汇总总表名称。', 'err');
    if (!cfg.weekField) return log('请先填写周报时间字段名。', 'err');

    log('开始扫描可复制字段...', 'info');
    const targetTable = await getTableByNameExact(cfg.targetName);
    const targetTableName = await targetTable.getName();
    const { metas: targetMetas, map: targetMetaMap } = await getFieldMetaMap(targetTable);
    requireField(targetMetaMap, cfg.weekField, targetTableName);

    const resultMap = new Map();
    for (const sourceName of sourceNames) {
      const sourceTable = await getTableByNameExact(sourceName);
      const sourceActualName = await sourceTable.getName();
      const { map: sourceMetaMap } = await getFieldMetaMap(sourceTable);
      const copyFields = getCopyFieldNames({ cfg: { ...cfg, fieldMode: 'auto' }, sourceMetaMap, targetMetas, targetMetaMap, sourceTableName: sourceActualName, targetTableName });
      log(`  ${sourceName}：可复制 ${copyFields.length} 个字段。`, copyFields.length ? 'info' : 'warn');
      copyFields.forEach(name => resultMap.set(norm(name), name));
    }

    const all = Array.from(resultMap.values());
    if (!all.length) {
      log('没有扫描到可复制字段。请检查周报表和总表的字段名是否一致。', 'warn');
      return;
    }
    $('manualFields').value = all.join('\n');
    saveConfig(getConfig());
    log(`已把 ${all.length} 个可复制字段填到“手动字段列表”，方便你查看或改成手动模式。自动模式不需要依赖这个列表。`, 'ok');
  } catch (err) {
    console.error(err);
    log(err.message || String(err), 'err');
  } finally {
    setBusy(false);
  }
}

function setBusy(flag) {
  running = flag;
  ['scanBtn', 'scanFieldsBtn', 'saveBtn', 'previewBtn', 'runBtn'].forEach(id => { $(id).disabled = flag; });
}

async function collectAndMaybeWrite({ dryRun }) {
  if (running) return;
  const cfg = getConfig();
  saveConfig(cfg);

  const sourceNames = parseList(cfg.sourceNames);
  const targetName = cfg.targetName;
  const weekFieldName = cfg.weekField;
  const dedupeFields = uniqueKeepOrder(parseList(cfg.dedupeFields));

  if (!sourceNames.length) return log('请先填写要汇总的周报表名。', 'err');
  if (!targetName) return log('请先填写汇总总表名称。', 'err');
  if (!weekFieldName) return log('请先填写周报时间字段名。', 'err');

  try {
    setBusy(true);
    $('previewWrap').style.display = 'none';
    lastPreviewRows = [];
    log(dryRun ? '--- 开始预览，不写入总表 ---' : '--- 开始汇总并写入总表 ---', 'info');

    const targetTable = await getTableByNameExact(targetName);
    const { metas: targetMetas, map: targetMetaMap } = await getFieldMetaMap(targetTable);
    const targetTableName = await targetTable.getName();

    requireField(targetMetaMap, weekFieldName, targetTableName);

    if (cfg.skipDuplicates) {
      const missing = dedupeFields.filter(name => !targetMetaMap.has(norm(name)));
      if (missing.length) {
        log(`总表缺少去重字段：${missing.join('、')}，本次不会启用去重。`, 'warn');
      }
    }

    let existingKeys = new Set();
    const canDedupe = cfg.skipDuplicates && dedupeFields.length && dedupeFields.every(name => targetMetaMap.has(norm(name)));
    if (canDedupe) {
      existingKeys = await buildExistingKeys(targetTable, targetMetaMap, dedupeFields, weekFieldName);
      log(`总表现有去重键：${existingKeys.size} 条。`, 'info');
    }

    const targetFieldCache = new Map();
    async function getTargetField(fieldName) {
      const meta = requireField(targetMetaMap, fieldName, targetTableName);
      if (!targetFieldCache.has(meta.id)) targetFieldCache.set(meta.id, await targetTable.getFieldById(meta.id));
      return targetFieldCache.get(meta.id);
    }

    const cellRows = [];
    const previewRows = [];
    const allPreviewColumns = new Map();
    let skippedEmpty = 0;
    let skippedDuplicate = 0;
    const skippedFields = new Set();

    for (const sourceName of sourceNames) {
      const weekValue = deriveWeekName(sourceName, cfg.removePrefix);
      log(`读取周报表：${sourceName} → 周报时间段：${weekValue}`, 'info');
      const sourceTable = await getTableByNameExact(sourceName);
      const sourceActualName = await sourceTable.getName();
      const { map: sourceMetaMap } = await getFieldMetaMap(sourceTable);

      const copyFields = getCopyFieldNames({ cfg, sourceMetaMap, targetMetas, targetMetaMap, sourceTableName: sourceActualName, targetTableName });
      if (!copyFields.length) {
        log(`  ${sourceName} 没有可复制的同名字段，已跳过。`, 'warn');
        continue;
      }
      log(`  本表将复制 ${copyFields.length} 个字段：${copyFields.join('、')}`, 'info');
      copyFields.forEach(f => allPreviewColumns.set(norm(f), f));

      const records = await getAllRecords(sourceTable, { stringValue: true });
      log(`  读取到 ${records.length} 条记录。`, 'info');

      const fieldsNeedRead = uniqueKeepOrder([...copyFields, ...dedupeFields].filter(name => sourceMetaMap.has(norm(name))));
      const readMetas = fieldsNeedRead.map(name => [name, sourceMetaMap.get(norm(name))]);

      for (const record of records) {
        const rowObj = {};
        let hasAnyValue = false;
        for (const [fieldName, srcMeta] of readMetas) {
          const text = valueToText(record.fields?.[srcMeta.id]).trim();
          rowObj[fieldName] = text;
          if (copyFields.includes(fieldName) && text) hasAnyValue = true;
        }
        rowObj[weekFieldName] = weekValue;

        if (!hasAnyValue) {
          skippedEmpty += 1;
          continue;
        }

        const key = canDedupe ? duplicateKey(rowObj, dedupeFields, weekFieldName) : '';
        if (key && existingKeys.has(key)) {
          skippedDuplicate += 1;
          continue;
        }

        const cells = [];
        for (const fieldName of copyFields) {
          const text = rowObj[fieldName];
          if (!text) continue;
          try {
            const targetField = await getTargetField(fieldName);
            const cell = await createCellSmart(targetField, text);
            if (cell) cells.push(cell);
          } catch (err) {
            skippedFields.add(fieldName);
            log(`  字段“${fieldName}”写入格式不匹配，已跳过这个单元格。建议把总表该字段改为文本，或检查选项是否存在。`, 'warn');
          }
        }

        const weekField = await getTargetField(weekFieldName);
        const weekCell = await createCellSmart(weekField, weekValue);
        if (weekCell) cells.push(weekCell);

        if (cells.length) {
          cellRows.push(cells);
          previewRows.push(rowObj);
          if (key) existingKeys.add(key);
        }
      }
    }

    allPreviewColumns.set(norm(weekFieldName), weekFieldName);
    lastPreviewRows = previewRows;
    renderPreview(previewRows, Array.from(allPreviewColumns.values()));
    log(`准备新增：${cellRows.length} 条；空白跳过：${skippedEmpty} 条；重复跳过：${skippedDuplicate} 条。`, 'ok');
    if (skippedFields.size) log(`有这些字段部分单元格因类型不匹配被跳过：${Array.from(skippedFields).join('、')}`, 'warn');

    if (dryRun) {
      log('预览结束：没有写入总表。确认无误后点击“开始汇总写入总表”。', 'ok');
      return;
    }

    if (!cellRows.length) {
      log('没有需要新增的记录，已结束。', 'warn');
      return;
    }

    let added = 0;
    for (let i = 0; i < cellRows.length; i += 200) {
      const chunk = cellRows.slice(i, i + 200);
      await targetTable.addRecords(chunk);
      added += chunk.length;
      log(`已写入 ${added}/${cellRows.length} 条。`, 'ok');
    }
    log(`完成：已新增 ${added} 条到“${targetName}”。`, 'ok');
  } catch (err) {
    console.error(err);
    log(err.message || String(err), 'err');
    log('如果报字段类型错误：请把总表对应字段改成“文本”，或确保单选/多选选项名称已存在。', 'warn');
  } finally {
    setBusy(false);
  }
}

function renderPreview(rows, columns) {
  const wrap = $('previewWrap');
  const table = $('previewTable');
  if (!rows.length) {
    table.innerHTML = '';
    wrap.style.display = 'none';
    return;
  }
  const maxRows = rows.slice(0, 80);
  table.innerHTML = `
    <thead><tr>${columns.map(c => `<th>${escapeHtml(c)}</th>`).join('')}</tr></thead>
    <tbody>
      ${maxRows.map(row => `<tr>${columns.map(c => `<td>${escapeHtml(row[c] || '')}</td>`).join('')}</tr>`).join('')}
    </tbody>
  `;
  wrap.style.display = 'block';
  if (rows.length > maxRows.length) log(`预览区只显示前 ${maxRows.length} 条，实际准备新增 ${rows.length} 条。`, 'warn');
}
