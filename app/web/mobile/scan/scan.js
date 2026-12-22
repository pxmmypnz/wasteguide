/* Manual sorting: choose a waste type and open the nearest matching bin. */
import './scan.css';
import { api, esc } from '../../shared/api.js';
import { icon } from '../../shared/icons.js';
import { $, S, t, iname, bname, toast } from '../state.js';
import { getPosition } from '../geo.js';

const root = () => $('#s-scan');
let selectedKey = '', saving = false, suggesting = false;

function home() {
  const groups = Object.entries(S.cfg.bins).map(([binKey, bin]) => {
    const items = Object.entries(S.cfg.items).filter(([, item]) => item.bin === binKey && item.active !== false);
    if (!items.length) return '';
    return `<section class="manual-group" style="--mc:${bin.color};--mi:${bin.ink};--mt:${bin.tint}">
      <h2><span>${icon(bin.icons[0])}</span>${esc(bname(binKey))}</h2>
      <div class="manual-items">${items.map(([key, item]) => `<button type="button" class="manual-item" data-item="${esc(key)}">
        ${icon(item.icon || 'other')}<span>${esc(iname(key))}</span></button>`).join('')}</div>
    </section>`;
  }).join('');
  root().innerHTML = `<div class="manual-home">
    <header><h1>${esc(t(S.kidMode ? 'kids_scan_h' : 'scan_h'))}</h1>
      <p class="sub">${esc(t('manual_scan_sub'))}</p></header>
    <p class="manual-label">${esc(t('trash_types'))}</p>
    <div class="manual-groups">${groups}</div>
    <button class="manual-suggest-link" type="button" id="suggestOpen">${esc(t('suggest_type'))}</button>
  </div>`;
  $('#suggestOpen').onclick = () => { suggesting = true; renderScan(); };
}

function findingView() {
  const item = S.cfg.items[selectedKey];
  const bin = S.cfg.bins[item.bin];
  const hazard = item.bin === 'hazardous'
    ? `<p class="manual-hazard" role="note">${icon('warn')}${esc(t(S.kidMode ? 'kids_hazard_help' : 'hazard_help'))}</p>` : '';
  root().innerHTML = `<div class="manual-flow">
    <div class="manual-selected" style="--mc:${bin.color};--mi:${bin.ink}">
      <span>${icon(item.icon || 'other')}</span><div><small>${esc(bname(item.bin))}</small><h1>${esc(iname(selectedKey))}</h1></div>
    </div>
    ${hazard}
    <div class="manual-finding" role="status" aria-live="polite">
      <span class="manual-spinner" aria-hidden="true"></span>
      <strong>${esc(t('finding_nearest'))}</strong>
    </div>
  </div>`;
}

function suggestionView() {
  root().innerHTML = `<div class="manual-flow">
    <button type="button" class="manual-back" id="suggestBack">${icon('back')}${esc(t('select_another'))}</button>
    <h1>${esc(t('suggest_type'))}</h1><p class="sub">${esc(t('suggest_help'))}</p>
    <form class="manual-suggest" id="suggestForm">
      <label>${esc(t('suggest_name'))}<input id="suggestName" maxlength="80" required></label>
      <label>${esc(t('suggest_bin'))}<select id="suggestBin">${Object.entries(S.cfg.bins).map(([key]) =>
        `<option value="${key}">${esc(bname(key))}</option>`).join('')}</select></label>
      <label>${esc(t('suggest_note'))}<textarea id="suggestNote" maxlength="250" rows="3"></textarea></label>
      <button class="btn" type="submit">${esc(t('suggest_send'))}</button>
    </form>
  </div>`;
  $('#suggestBack').onclick = () => { suggesting = false; renderScan(); };
  $('#suggestForm').onsubmit = submitSuggestion;
}

async function saveAndFind(key) {
  if (saving) return;
  selectedKey = key;
  saving = true;
  suggesting = false;
  renderScan();
  try {
    const position = await getPosition(3000);
    const result = await api('/api/scans', {
      method: 'POST',
      body: {
        item: key,
        source: 'app',
        manual: true,
        ...(position ? { lat: position.lat, lng: position.lng } : {})
      }
    });
    S.scanType = result.bin;
    S.autoSelectNearest = true;
    selectedKey = '';
    saving = false;
    location.hash = '#map';
  } catch (error) {
    selectedKey = '';
    saving = false;
    renderScan();
    toast(t('manual_error', { e: error.message }), true);
  }
}

async function submitSuggestion(e) {
  e.preventDefault();
  const button = e.currentTarget.querySelector('button[type=submit]');
  button.disabled = true;
  try {
    await api('/api/waste-type-suggestions', {
      method: 'POST',
      body: { name: $('#suggestName').value, bin: $('#suggestBin').value, note: $('#suggestNote').value }
    });
    suggesting = false;
    renderScan();
    toast(t('suggest_sent'));
  } catch (error) {
    button.disabled = false;
    toast(error.message, true);
  }
}

export function initScan() {
  root().onclick = e => {
    const button = e.target.closest('button[data-item]');
    if (button) saveAndFind(button.dataset.item);
  };
}

export function renderScan() {
  if (suggesting) return suggestionView();
  if (saving && selectedKey) return findingView();
  home();
}

export function leaveScan() {}
