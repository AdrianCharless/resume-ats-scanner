'use strict';

/* ══════════════════════════════════════════════════════════════════
   SECURITY MODULE 1 — INPUT VALIDATION & SANITIZATION
   OWASP: A03 Injection, A04 Insecure Design
   ══════════════════════════════════════════════════════════════════ */

const INPUT_SCHEMA = {
  resume: { minLen: 50,  maxLen: 30000, label: 'resume' },
  job:    { minLen: 30,  maxLen: 15000, label: 'job description' },
};

function validateInput(value, rule) {
  if (typeof value !== 'string')
    return { ok: false, msg: rule.label + ' must be plain text.' };
  const trimmed = value.trim();
  if (trimmed.length < rule.minLen)
    return { ok: false, msg: rule.label + ' is too short (minimum ' + rule.minLen + ' characters).' };
  if (trimmed.length > rule.maxLen)
    return { ok: false, msg: rule.label + ' exceeds the ' + rule.maxLen.toLocaleString() + ' character limit.' };
  return { ok: true, value: trimmed };
}

/* HTML-escape before any innerHTML insertion. OWASP A03. */
function esc(s) {
  return String(s ?? '')
    .replace(/&/g,  '&amp;')
    .replace(/</g,  '&lt;')
    .replace(/>/g,  '&gt;')
    .replace(/"/g,  '&quot;')
    .replace(/'/g,  '&#x27;');
}

/* Validate & sanitise the API response shape. OWASP A08. */
function validateApiResponse(r) {
  if (typeof r !== 'object' || r === null)   throw new Error('Unexpected response format.');
  if (typeof r.score !== 'number')           throw new Error('Invalid score in response.');
  if (typeof r.verdict !== 'string')         throw new Error('Invalid verdict in response.');
  if (typeof r.summary !== 'string')         throw new Error('Invalid summary in response.');
  if (!Array.isArray(r.missing_keywords))    throw new Error('Invalid keywords in response.');
  if (!Array.isArray(r.suggestions))         throw new Error('Invalid suggestions in response.');

  r.score = Math.min(100, Math.max(0, Math.round(r.score)));

  r.missing_keywords = r.missing_keywords.slice(0, 20).map(function(k) {
    return {
      keyword:  String(k.keyword  ?? '').slice(0, 100),
      priority: ['high','medium','low'].includes(k.priority) ? k.priority : 'low',
    };
  });

  r.suggestions = r.suggestions.slice(0, 10).map(function(s) {
    return {
      keyword:  String(s.keyword  ?? '').slice(0, 100),
      reason:   String(s.reason   ?? '').slice(0, 300),
      original: String(s.original ?? '').slice(0, 500),
      rewrite:  String(s.rewrite  ?? '').slice(0, 600),
    };
  });

  return r;
}

/* ══════════════════════════════════════════════════════════════════
   SECURITY MODULE 2 — CLIENT-SIDE RATE LIMITING
   The server (/api/analyse) also enforces 10 req/min/IP.
   This is a UX guard only — prevents accidental rapid submits.
   ══════════════════════════════════════════════════════════════════ */

const RATE_LIMIT = { cooldownMs: 20000, storageKey: 'ats_last_request_ts' };
let requestInFlight = false;

function checkRateLimit() {
  const last    = parseInt(sessionStorage.getItem(RATE_LIMIT.storageKey) || '0', 10);
  const elapsed = Date.now() - last;
  if (elapsed < RATE_LIMIT.cooldownMs)
    return { allowed: false, retryAfterMs: RATE_LIMIT.cooldownMs - elapsed };
  return { allowed: true };
}

function recordRequest() {
  sessionStorage.setItem(RATE_LIMIT.storageKey, String(Date.now()));
}

function startCooldownUI(retryAfterMs) {
  const btn   = document.getElementById('analyse-btn');
  const msgEl = document.getElementById('rate-limit-msg');
  btn.disabled = true;
  const end = Date.now() + retryAfterMs;
  msgEl.classList.add('show');
  var tick = function() {
    var remaining = Math.ceil((end - Date.now()) / 1000);
    if (remaining <= 0) {
      btn.disabled = false;
      msgEl.classList.remove('show');
      msgEl.textContent = '';
      return;
    }
    msgEl.textContent = 'Please wait ' + remaining + 's before analysing again.';
    setTimeout(tick, 500);
  };
  tick();
}

/* ══════════════════════════════════════════════════════════════════
   SECURITY MODULE 3 — FILE UPLOAD VALIDATION
   OWASP: A03 Injection, A04 Insecure Design
   ══════════════════════════════════════════════════════════════════ */

const FILE_RULES = {
  allowedMimeTypes: ['text/plain', 'application/pdf'],
  maxSizeBytes: 5 * 1024 * 1024,   // 5 MB for PDFs
  txtMaxBytes:  500 * 1024,         // 500 KB for plain text
};

/* PDFs are stored as base64 here and sent as document blocks to the API.
   SECURITY: data never leaves the browser except via /api/analyse. */
var pdfStore = {};

function triggerUpload(inputId) {
  document.getElementById(inputId).click();
}

function loadFile(input, taId, footerId, counterId) {
  var file = input.files[0];
  if (!file) return;

  // SECURITY: Check actual MIME type, not just the file extension.
  if (!FILE_RULES.allowedMimeTypes.includes(file.type)) {
    showErr('Invalid file type "' + esc(file.type) + '". Only .txt and .pdf files are accepted.');
    input.value = '';
    return;
  }

  // SECURITY: Enforce size cap before reading into memory.
  var sizeLimit = file.type === 'application/pdf' ? FILE_RULES.maxSizeBytes : FILE_RULES.txtMaxBytes;
  if (file.size > sizeLimit) {
    var limitLabel = file.type === 'application/pdf' ? '5 MB' : '500 KB';
    showErr('File is too large (' + Math.round(file.size / 1024) + ' KB). Maximum is ' + limitLabel + '.');
    input.value = '';
    return;
  }

  var ta = document.getElementById(taId);

  if (file.type === 'application/pdf') {
    // PDF: read as base64, store for the API call.
    ta.value = '';
    ta.placeholder = file.name + ' loaded — PDF will be sent directly to the AI';
    ta.style.color = 'var(--rust)';
    updateCounter(taId, counterId);
    document.getElementById(footerId).textContent = '\uD83D\uDCC4 ' + file.name + ' \u00B7 PDF';
    document.getElementById(counterId).textContent = Math.round(file.size / 1024) + ' KB';

    var reader = new FileReader();
    reader.onload = function(e) {
      // Strip the data URL prefix to get the raw base64 string.
      pdfStore[taId] = e.target.result.split(',')[1];
    };
    reader.onerror = function() {
      showErr('Could not read PDF. Please paste the text manually.');
      clearPdfStore(taId, ta);
      input.value = '';
    };
    reader.readAsDataURL(file);

  } else {
    // Plain text: populate the textarea directly.
    clearPdfStore(taId, ta);
    var reader2 = new FileReader();
    reader2.onload = function(e) {
      ta.value = e.target.result.slice(0, parseInt(ta.getAttribute('maxlength'), 10));
      ta.style.color = '';
      ta.placeholder = '';
      updateCounter(taId, counterId);
      var words = ta.value.trim().split(/\s+/).filter(Boolean).length;
      document.getElementById(footerId).textContent = file.name + ' \u00B7 ' + words + ' words';
    };
    reader2.onerror = function() { showErr('Could not read file. Please paste the text manually.'); };
    reader2.readAsText(file);
  }

  input.value = '';
}

function clearPdfStore(taId, ta) {
  delete pdfStore[taId];
  if (ta) {
    ta.style.color = '';
    var defaults = {
      'ta-resume': 'Paste your resume \u2014 work experience, skills, education, certifications\u2026',
      'ta-job':    'Paste the job description \u2014 requirements, responsibilities, qualifications\u2026',
    };
    ta.placeholder = defaults[taId] || '';
  }
}

function updateCounter(taId, counterId) {
  var ta  = document.getElementById(taId);
  var max = parseInt(ta.getAttribute('maxlength'), 10);
  var len = ta.value.length;
  var el  = document.getElementById(counterId);
  el.textContent = len.toLocaleString() + ' / ' + max.toLocaleString();
  el.classList.toggle('warn', len > max * 0.85);
  el.classList.toggle('over',  len >= max);
}

/* Wire up live character counters */
document.addEventListener('DOMContentLoaded', function() {
  document.getElementById('ta-resume').addEventListener('input', function() {
    updateCounter('ta-resume', 'counter-resume');
    var words = this.value.trim().split(/\s+/).filter(Boolean).length;
    document.getElementById('footer-resume').textContent =
      words ? words + ' words' : 'paste text or upload .pdf / .txt';
  });

  document.getElementById('ta-job').addEventListener('input', function() {
    updateCounter('ta-job', 'counter-job');
    var words = this.value.trim().split(/\s+/).filter(Boolean).length;
    document.getElementById('footer-job').textContent =
      words ? words + ' words' : 'paste text or upload .pdf / .txt';
  });
});

/* ══════════════════════════════════════════════════════════════════
   MAIN ANALYSIS FUNCTION
   Calls /api/analyse — our server-side proxy.
   The Anthropic API key never appears in this file.
   ══════════════════════════════════════════════════════════════════ */

async function analyse() {
  if (requestInFlight) { showErr('A request is already in progress.'); return; }

  var rl = checkRateLimit();
  if (!rl.allowed) { startCooldownUI(rl.retryAfterMs); return; }

  var resumePdf = pdfStore['ta-resume'] || null;
  var jobPdf    = pdfStore['ta-job']    || null;
  var rawResume = document.getElementById('ta-resume').value;
  var rawJob    = document.getElementById('ta-job').value;

  // Validate text inputs (PDFs skip this — their presence is sufficient)
  if (!resumePdf) {
    var rv = validateInput(rawResume, INPUT_SCHEMA.resume);
    if (!rv.ok) { markInvalid('box-resume'); showErr(rv.msg); return; }
  }
  if (!jobPdf) {
    var jv = validateInput(rawJob, INPUT_SCHEMA.job);
    if (!jv.ok) { markInvalid('box-job'); showErr(jv.msg); return; }
  }
  clearInvalid();

  var btn     = document.getElementById('analyse-btn');
  var loader  = document.getElementById('loading-panel');
  var results = document.getElementById('results');

  document.getElementById('error-msg').classList.remove('show');
  results.classList.remove('show');
  btn.disabled = true;
  btn.classList.add('loading');
  loader.classList.add('show');
  requestInFlight = true;
  recordRequest();

  // Build prompt — PDF blocks go first, then the instruction text
  var instructionText =
    'You are an expert ATS analyst and career coach. Analyse the resume against the job description provided' +
    (resumePdf || jobPdf ? ' (supplied as PDF documents above)' : ' below') + '.\n\n' +
    'Respond ONLY with valid JSON — no markdown fences, no commentary.\n\n' +
    (!resumePdf ? 'RESUME:\n' + rawResume.trim() + '\n\n' : '') +
    (!jobPdf    ? 'JOB DESCRIPTION:\n' + rawJob.trim() + '\n\n' : '') +
    'Return exactly this structure:\n' +
    '{\n' +
    '  "score": <integer 0-100>,\n' +
    '  "verdict": "<4-6 word phrase summarising the match>",\n' +
    '  "summary": "<2 sentences: match quality + key strength; biggest gap>",\n' +
    '  "missing_keywords": [\n' +
    '    { "keyword": "<exact skill/term from the JD>", "priority": "<high|medium|low>" }\n' +
    '  ],\n' +
    '  "suggestions": [\n' +
    '    {\n' +
    '      "keyword": "<must match one keyword from missing_keywords>",\n' +
    '      "reason": "<one sentence: why adding this keyword helps>",\n' +
    '      "original": "<quote an actual line from the resume>",\n' +
    '      "rewrite": "<improved version — wrap the new keyword in **double asterisks**>"\n' +
    '    }\n' +
    '  ]\n' +
    '}\n\n' +
    'Constraints:\n' +
    '- missing_keywords: 6-10 items, sorted high to low priority\n' +
    '- suggestions: one entry per HIGH priority keyword (3-5 total)\n' +
    '- rewrite: professional and natural, never keyword-stuffed\n' +
    '- Return ONLY the JSON object, nothing else';

  var contentBlocks = [];

  if (resumePdf) {
    contentBlocks.push({
      type: 'document',
      source: { type: 'base64', media_type: 'application/pdf', data: resumePdf },
      title: 'Resume',
    });
  }
  if (jobPdf) {
    contentBlocks.push({
      type: 'document',
      source: { type: 'base64', media_type: 'application/pdf', data: jobPdf },
      title: 'Job Description',
    });
  }
  contentBlocks.push({ type: 'text', text: instructionText });

  // 55s timeout — matches the server-side limit
  var controller = new AbortController();
  var timeoutId  = setTimeout(function() { controller.abort(); }, 55000);

  try {
    /*
     * SECURITY: We call /api/analyse — OUR server proxy.
     * That route injects process.env.ANTHROPIC_API_KEY server-side.
     * The key is never in this browser file.
     */
    var resp = await fetch('/api/analyse', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      signal:  controller.signal,
      body:    JSON.stringify({ messages: [{ role: 'user', content: contentBlocks }] }),
    });

    clearTimeout(timeoutId);

    if (resp.status === 429) throw new Error('RATE_LIMITED');
    if (!resp.ok)            throw new Error('API_ERROR_' + resp.status);

    var data = await resp.json();
    if (!data.content || !data.content[0] || typeof data.content[0].text !== 'string')
      throw new Error('Unexpected API response structure.');

    var raw = data.content[0].text.replace(/```json|```/g, '').trim();

    var parsed;
    try { parsed = JSON.parse(raw); }
    catch(e) { throw new Error('Response was not valid JSON. Please try again.'); }

    var r = validateApiResponse(parsed);

    render(r);
    loader.classList.remove('show');
    results.classList.add('show');
    results.scrollIntoView({ behavior: 'smooth', block: 'start' });

  } catch(e) {
    clearTimeout(timeoutId);
    loader.classList.remove('show');

    // OWASP A09: map to user-safe messages, never leak internals
    var userMessages = {
      'RATE_LIMITED':  'Too many requests. Please wait a moment and try again.',
      'API_ERROR_401': 'Authentication error — check your API key in Vercel.',
      'API_ERROR_500': 'The AI service encountered an error. Please try again.',
      'API_ERROR_502': 'Could not reach AI service. Please try again.',
      'API_ERROR_504': 'Request timed out. Please try again.',
    };
    var isTimeout = e.name === 'AbortError';
    showErr(isTimeout
      ? 'Request timed out. Please try again.'
      : (userMessages[e.message] ||
          (e.message.startsWith('API_ERROR_')
            ? 'A network error occurred. Please try again.'
            : e.message)));

  } finally {
    requestInFlight = false;
    btn.disabled    = false;
    btn.classList.remove('loading');
    var rl2 = checkRateLimit();
    if (!rl2.allowed) startCooldownUI(rl2.retryAfterMs);
  }
}

/* ══════════════════════════════════════════════════════════════════
   RENDER — all values HTML-escaped before DOM insertion
   OWASP: A03 Injection (XSS prevention)
   ══════════════════════════════════════════════════════════════════ */

function render(r) {
  var score     = r.score;
  var gaugeFill = document.getElementById('gauge-fill');
  gaugeFill.style.stroke = score >= 75 ? '#22c55e' : score >= 55 ? '#f59e0b' : '#ef4444';

  setTimeout(function() {
    gaugeFill.style.strokeDashoffset = 314 - (score / 100) * 314;
    animateNum('score-val', 0, score, 1000);
  }, 80);

  // textContent is safe — no escaping needed for plain strings
  document.getElementById('score-verdict').textContent = r.verdict;
  document.getElementById('score-summary').textContent = r.summary;

  var highMissing = r.missing_keywords.filter(function(k) { return k.priority === 'high'; }).length;
  document.getElementById('stat-matched').textContent     = String(Math.max(0, 10 - highMissing));
  document.getElementById('stat-missing').textContent     = String(r.missing_keywords.length);
  document.getElementById('stat-suggestions').textContent = String(r.suggestions.length);

  // Keywords — esc() applied to every value before innerHTML
  document.getElementById('kw-grid').innerHTML = r.missing_keywords.map(function(k) {
    return '<span class="kw-chip ' + esc(k.priority) + '">' + esc(k.keyword) + '</span>';
  }).join('');

  /*
   * SECURITY: Rewrite highlighting — esc() FIRST, then regex.
   * This order is critical: escaping after the regex would allow
   * injected HTML to survive. Never reverse the order.
   */
  document.getElementById('suggestions-list').innerHTML = r.suggestions.map(function(s, i) {
    var safeRewrite = esc(s.rewrite).replace(/\*\*(.+?)\*\*/g, '<span class="kw-highlight">$1</span>');
    return '<div class="sug-card" style="animation-delay:' + (i * 0.07) + 's">' +
      '<div class="sug-head">' +
        '<span class="sug-kw-badge">' + esc(s.keyword) + '</span>' +
        '<span class="sug-reason">' + esc(s.reason) + '</span>' +
      '</div>' +
      '<div class="sug-cols">' +
        '<div class="sug-col">' +
          '<div class="sug-col-label before"><span class="col-icon" aria-hidden="true">\u2715</span> Current</div>' +
          '<div class="sug-text">' + esc(s.original) + '</div>' +
        '</div>' +
        '<div class="sug-col">' +
          '<div class="sug-col-label after"><span class="col-icon" aria-hidden="true">\u2713</span> Suggested</div>' +
          '<div class="sug-text improved">' + safeRewrite + '</div>' +
        '</div>' +
      '</div>' +
    '</div>';
  }).join('');
}

/* ── UI helpers ─────────────────────────────────────────────────── */

function showErr(msg) {
  var el = document.getElementById('error-msg');
  el.textContent = msg;   // textContent — never innerHTML for error strings
  el.classList.add('show');
}

function markInvalid(boxId) { document.getElementById(boxId).classList.add('invalid'); }

function clearInvalid() {
  document.querySelectorAll('.input-box.invalid').forEach(function(el) {
    el.classList.remove('invalid');
  });
  document.getElementById('error-msg').classList.remove('show');
}

function animateNum(id, from, to, ms) {
  var el = document.getElementById(id);
  var t0 = performance.now();
  (function tick(t) {
    var p = Math.min((t - t0) / ms, 1);
    el.textContent = String(Math.round(from + (to - from) * (1 - Math.pow(1 - p, 3))));
    if (p < 1) requestAnimationFrame(tick);
  })(t0);
}
