const $ = (s) => document.querySelector(s);

async function health() {
  try {
    const h = await (await fetch('/api/health')).json();
    $('#mode').textContent = h.live
      ? `LIVE MODE — escrow funded (${h.available} µUSDC available), wallet ${h.wallet}`
      : `DEMO MODE — ${h.reason}`;
    $('#mode').className = 'mode ' + (h.live ? 'live' : 'demo');
  } catch { $('#mode').textContent = 'mode check failed'; }
}

function esc(s) { return String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

$('#go').addEventListener('click', async () => {
  const btn = $('#go'); btn.disabled = true; btn.textContent = 'Buying figures through Telegraph…';
  try {
    const symbols = encodeURIComponent($('#symbols').value);
    const brief = await (await fetch(`/api/brief?symbols=${symbols}`)).json();
    $('#out').hidden = false;
    $('#title').textContent = brief.title + (brief.mode === 'demo' ? ' (DEMO)' : '');
    if (brief.servedNote) { $('#demoNote').hidden = false; $('#demoNote').textContent = brief.servedNote; }
    else if (brief.demoNote) { $('#demoNote').hidden = false; $('#demoNote').textContent = brief.demoNote + (brief.demoReason ? ` Reason: ${brief.demoReason}` : ''); }
    else $('#demoNote').hidden = true;
    $('#lines').innerHTML = brief.lines.map((l) => `<li>${esc(l)}</li>`).join('');
    $('#cost').textContent = brief.costLine;
    const rows = brief.figures.map((f) => `<tr>
      <td>${esc(f.label)}</td><td>${esc(f.intent)}</td>
      <td>${f.ok ? esc(f.minerName || ('Miner ' + (f.miner ?? '—'))) : '— (no usable answer)'}</td>
      <td>${f.costUusdc ? '$' + (f.costUusdc / 1e6).toFixed(4) : '$0.00'}</td>
      <td class="hash">${esc(f.receiptHash || 'none — no purchase')}</td>
      <td>${f.receiptHash ? `<a target="_blank" href="https://devnode.telegraphprotocol.com/v1/blocks/${f.epochId}/deliveries/${f.receiptHash}">epoch proof</a>` : '—'}</td></tr>`).join('');
    const claimRows = brief.claims.map((c) => `<tr><td>Fact-check: ${esc(c.text.slice(0, 60))}…</td><td>FACT_CHECK_GENERAL</td><td>${c.verdict ? esc(c.verdict) : 'abstained'}</td><td>${c.costUusdc ? '$' + (c.costUusdc / 1e6).toFixed(4) : '$0.00'}</td><td class="hash">${esc(c.receiptHash || 'none')}</td><td>${c.flagged ? '⚠️ FLAGGED' : '✓'}</td></tr>`).join('');
    document.querySelector('#receipts tbody').innerHTML = rows + claimRows;
    $('#thread').innerHTML = brief.thread.length
      ? brief.thread.map((p) => `<p class="post">${esc(p)}</p>`).join('')
      : '<p>No thread — no verdict.</p>';
  } catch (e) {
    alert('Brief failed: ' + e.message);
  } finally { btn.disabled = false; btn.textContent = 'Generate receipted brief'; }
});

health();
