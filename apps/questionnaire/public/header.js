// Static DOM equivalent of TrainLCD/Website's ServiceStatus component.
const states = new Map([
  ['operational', ['異常なし', 'indicator']],
  ['partiallyMaintenance', ['支障あり', 'warningIcon']],
  ['maintenance', ['メンテナンス中', 'warningIcon']],
  ['partiallyDegraded', ['支障あり', 'warningIcon']],
  ['degraded', ['支障あり', 'warningIcon']],
  ['outage', ['障害発生中', 'errorIcon']],
  ['unknown', ['調査中', 'errorIcon']],
]);

async function showStatus() {
  let state;
  try {
    const response = await fetch('/api/header-status');
    if (response.ok) state = states.get((await response.json()).statusLabel);
  } finally {
    const [label, icon] = state ?? states.get('unknown');
    const status = document.querySelector('.header .status');
    status.querySelector('.statusText').textContent = label;
    status.querySelector('.' + icon).hidden = false;
    status.hidden = false;
  }
}

showStatus().catch(console.error);
document.getElementById('copyright-year').textContent = new Date().getFullYear();
