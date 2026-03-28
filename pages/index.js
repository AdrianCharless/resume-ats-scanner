/**
 * pages/index.js
 *
 * ATS Resume Scanner — main page.
 * All API calls go to /api/analyse (our server-side proxy).
 * The Anthropic API key is NEVER in this file or anywhere client-side.
 */

import Head from 'next/head';
import styles from '../styles/Home.module.css';

export default function Home() {
  return (
    <>
      <Head>
        <title>ATS Resume Scanner</title>
        <meta name="description" content="Analyse your resume against any job description and get an ATS keyword score, missing keywords, and suggested rewrites." />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        {/* Fonts */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link href="https://fonts.googleapis.com/css2?family=Syne:wght@400;500;700;800&family=Instrument+Serif:ital@0;1&family=DM+Mono:wght@300;400;500&display=swap" rel="stylesheet" />
        {/*
          Content Security Policy.
          connect-src points to our own origin (/api/analyse) — NOT to api.anthropic.com.
          The browser never talks to Anthropic directly. Only the server does.
        */}
        <meta
          httpEquiv="Content-Security-Policy"
          content="
            default-src 'none';
            script-src  'self' 'unsafe-inline';
            style-src   'self' 'unsafe-inline' https://fonts.googleapis.com;
            font-src    https://fonts.gstatic.com;
            connect-src 'self';
            img-src     'self' data:;
            form-action 'none';
            base-uri    'self';
            frame-ancestors 'none';
          "
        />
      </Head>

      <div className="page">
        {/* ── Header ── */}
        <header>
          <div className="header-top">
            <div className="brand">
              <h1>Resume<br /><span className="accent">Scanner</span></h1>
              <p className="brand-sub">ATS Keyword Intelligence</p>
            </div>
            <div className="header-right">
              <div className="live-dot">Live</div>
              <div className="model-badge">Claude Sonnet 4.5</div>
            </div>
          </div>
        </header>

        {/* ── Inputs ── */}
        <div className="input-section">
          <div className="section-label">
            <span className="section-num">01</span> Upload Documents
          </div>

          <div className="input-grid">
            {/* Resume */}
            <div className="input-box" id="box-resume">
              <div className="input-header">
                <span className="input-label">Your Resume</span>
                <button className="upload-btn" onClick={() => triggerUpload('file-resume')} type="button">
                  ↑ .pdf / .txt
                </button>
                <input
                  type="file" id="file-resume" accept=".txt,.pdf"
                  onChange={(e) => loadFile(e.target, 'ta-resume', 'footer-resume', 'counter-resume')}
                  style={{ display: 'none' }}
                />
              </div>
              <textarea
                id="ta-resume"
                placeholder="Paste your resume — work experience, skills, education, certifications…"
                maxLength={30000}
                aria-label="Resume text"
              />
              <div className="input-footer">
                <span id="footer-resume">paste text or upload .pdf / .txt</span>
                <span className="char-counter" id="counter-resume">0 / 30,000</span>
              </div>
            </div>

            {/* Job Description */}
            <div className="input-box" id="box-job">
              <div className="input-header">
                <span className="input-label">Job Description</span>
                <button className="upload-btn" onClick={() => triggerUpload('file-job')} type="button">
                  ↑ .pdf / .txt
                </button>
                <input
                  type="file" id="file-job" accept=".txt,.pdf"
                  onChange={(e) => loadFile(e.target, 'ta-job', 'footer-job', 'counter-job')}
                  style={{ display: 'none' }}
                />
              </div>
              <textarea
                id="ta-job"
                placeholder="Paste the job description — requirements, responsibilities, qualifications…"
                maxLength={15000}
                aria-label="Job description text"
              />
              <div className="input-footer">
                <span id="footer-job">paste text or upload .pdf / .txt</span>
                <span className="char-counter" id="counter-job">0 / 15,000</span>
              </div>
            </div>
          </div>

          <div className="cta-row">
            <button className="analyse-btn" id="analyse-btn" onClick={analyse} type="button">
              <span>Analyse Resume</span>
              <div className="spin" aria-hidden="true" />
            </button>
            <div className="rate-limit-msg" id="rate-limit-msg" role="status" aria-live="polite" />
          </div>

          <div className="error-msg" id="error-msg" role="alert" aria-live="assertive" />
        </div>

        {/* ── Loading ── */}
        <div className="loading-panel" id="loading-panel" aria-live="polite">
          <div className="load-track" aria-hidden="true" />
          <div className="load-title">Analysing…</div>
          <div className="load-sub">Matching keywords · Scoring fit · Drafting rewrites</div>
        </div>

        {/* ── Results ── */}
        <div id="results" aria-live="polite">
          <div className="section-label">
            <span className="section-num">02</span> ATS Score
          </div>

          {/* Score hero */}
          <div className="score-hero">
            <div className="score-display">
              <div className="score-gauge">
                <svg viewBox="0 0 120 120" width="120" height="120" aria-hidden="true">
                  <circle className="gauge-track" cx="60" cy="60" r="50" />
                  <circle className="gauge-fill" id="gauge-fill" cx="60" cy="60" r="50"
                    strokeDasharray="314" strokeDashoffset="314" />
                </svg>
                <div className="score-inner">
                  <div className="score-num" id="score-val">0</div>
                  <div className="score-denom">/ 100</div>
                </div>
              </div>
            </div>
            <div className="score-text">
              <div className="score-verdict" id="score-verdict">—</div>
              <div className="score-summary" id="score-summary" />
            </div>
          </div>

          {/* Stats */}
          <div className="stats-row">
            <div className="stat-card">
              <div className="stat-value" id="stat-matched" style={{ color: 'var(--forest)' }}>—</div>
              <div className="stat-label">Matched</div>
            </div>
            <div className="stat-card">
              <div className="stat-value" id="stat-missing" style={{ color: 'var(--rust)' }}>—</div>
              <div className="stat-label">Missing</div>
            </div>
            <div className="stat-card">
              <div className="stat-value" id="stat-suggestions" style={{ color: 'var(--ink-2)' }}>—</div>
              <div className="stat-label">Rewrites</div>
            </div>
          </div>

          {/* Keywords */}
          <div className="section-label" style={{ marginTop: '44px' }}>
            <span className="section-num">03</span> Missing Keywords
          </div>
          <div className="keywords-card">
            <div className="kw-grid" id="kw-grid" />
            <div className="kw-legend">
              <div className="kw-legend-item">
                <div className="legend-swatch" style={{ background: 'var(--rust)' }} /> High priority
              </div>
              <div className="kw-legend-item">
                <div className="legend-swatch" style={{ background: 'var(--amber)' }} /> Medium
              </div>
              <div className="kw-legend-item">
                <div className="legend-swatch" style={{ background: 'var(--ink-4)' }} /> Low
              </div>
            </div>
          </div>

          {/* Rewrites */}
          <div className="section-label" style={{ marginTop: '44px' }}>
            <span className="section-num">04</span> Suggested Rewrites
          </div>
          <div id="suggestions-list" />
        </div>
      </div>

      {/* ── All client-side JS ── */}
      <script dangerouslySetInnerHTML={{ __html: clientScript }} />
    </>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// CLIENT-SIDE SCRIPT
// Inlined as a string so Next.js doesn't tree-shake it.
// All security logic from the original hardened file is preserved exactly.
// The only change: fetch('/api/analyse') instead of fetch('https://api.anthropic.com/...')
// ─────────────────────────────────────────────────────────────────────────────
const clientScript = `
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

function esc(s) {
  return String(s ?? '')
    .replace(/&/g,  '&amp;')
    .replace(/</g,  '&lt;')
    .replace(/>/g,  '&gt;')
    .replace(/"/g,  '&quot;')
    .replace(/'/g,  '&#x27;');
}

function validateApiResponse(r) {
  if (typeof r !== 'object' || r === null)   throw new Error('Unexpected response format.');
  if (typeof r.score !== 'number')           throw new Error('Invalid score in response.');
  if (typeof r.verdict !== 'string')         throw new Error('Invalid verdict in response.');
  if (typeof r.summary !== 'string')         throw new Error('Invalid summary in response.');
  if (!Array.isArray(r.missing_keywords))    throw new Error('Invalid keywords in response.');
  if (!Array.isArray(r.suggestions))         throw new Error('Invalid suggestions in response.');

  r.score = Math.min(100, Math.max(0, Math.round(r.score)));

  r.missing_keywords = r.missing_keywords.slice(0, 20).map(function(k) { return {
    keyword:  String(k.keyword  ?? '').slice(0, 100),
    priority: ['high','medium','low'].includes(k.priority) ? k.priority : 'low',
  }; });

  r.suggestions = r.suggestions.slice(0, 10).map(function(s) { return {
    keyword:  String(s.keyword  ?? '').slice(0, 100),
    reason:   String(s.reason   ?? '').slice(0, 300),
    original: String(s.original ?? '').slice(0, 500),
    rewrite:  String(s.rewrite  ?? '').slice(0, 600),
  }; });

  return r;
}

/* ══════════════════════════════════════════════════════════════════
   SECURITY MODULE 2 — CLIENT-SIDE RATE LIMITING
   Server also enforces rate limits in /api/analyse (10 req/min/IP).
   This client-side layer is a UX guard to prevent accidental hammering.
   ══════════════════════════════════════════════════════════════════ */

const RATE_LIMIT = { cooldownMs: 20000, storageKey: 'ats_last_request_ts' };
let requestInFlight = false;

function checkRateLimit() {
  const last    = parseInt(sessionStorage.getItem(RATE_LIMIT.storageKey) ?? '0', 10);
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
  const tick = function() {
    const remaining = Math.ceil((end - Date.now()) / 1000);
    if (remaining <= 0) { btn.disabled = false; msgEl.classList.remove('show'); msgEl.textContent = ''; return; }
    msgEl.textContent = 'Please wait ' + remaining + 's before analysing again.';
    setTimeout(tick, 500);
  };
  tick();
}

/* ══════════════════════════════════════════════════════════════════
   SECURITY MODULE 3 — FILE UPLOAD VALIDATION
   ══════════════════════════════════════════════════════════════════ */

const FILE_RULES = {
  allowedMimeTypes: ['text/plain', 'application/pdf'],
  maxSizeBytes: 5 * 1024 * 1024,
  txtMaxBytes:  500 * 1024,
};

const pdfStore = {};

function triggerUpload(inputId) {
  document.getElementById(inputId).click();
}

function loadFile(input, taId, footerId, counterId) {
  const file = input.files[0];
  if (!file) return;

  if (!FILE_RULES.allowedMimeTypes.includes(file.type)) {
    showErr('Invalid file type "' + esc(file.type) + '". Only .txt and .pdf files are accepted.');
    input.value = '';
    return;
  }

  const sizeLimit = file.type === 'application/pdf' ? FILE_RULES.maxSizeBytes : FILE_RULES.txtMaxBytes;
  if (file.size > sizeLimit) {
    const limitLabel = file.type === 'application/pdf' ? '5 MB' : '500 KB';
    showErr('File is too large (' + Math.round(file.size / 1024) + ' KB). Maximum for this type is ' + limitLabel + '.');
    input.value = '';
    return;
  }

  const ta = document.getElementById(taId);

  if (file.type === 'application/pdf') {
    ta.value = '';
    ta.placeholder = file.name + ' loaded — PDF will be sent directly to the AI';
    ta.style.color = 'var(--rust)';
    updateCounter(taId, counterId);
    document.getElementById(footerId).textContent = '📄 ' + esc(file.name) + ' · PDF';
    document.getElementById(counterId).textContent = Math.round(file.size / 1024) + ' KB';

    const reader = new FileReader();
    reader.onload = function(e) {
      pdfStore[taId] = e.target.result.split(',')[1];
    };
    reader.onerror = function() {
      showErr('Could not read PDF. Please try again or paste the text manually.');
      clearPdfStore(taId, ta);
      input.value = '';
    };
    reader.readAsDataURL(file);
  } else {
    clearPdfStore(taId, ta);
    const reader = new FileReader();
    reader.onload = function(e) {
      ta.value = e.target.result.slice(0, parseInt(ta.getAttribute('maxlength'), 10));
      ta.style.color = '';
      ta.placeholder = '';
      updateCounter(taId, counterId);
      const words = ta.value.trim().split(/\\s+/).filter(Boolean).length;
      document.getElementById(footerId).textContent = esc(file.name) + ' · ' + words + ' words';
    };
    reader.onerror = function() { showErr('Could not read file. Please paste the text manually.'); };
    reader.readAsText(file);
  }
  input.value = '';
}

function clearPdfStore(taId, ta) {
  delete pdfStore[taId];
  if (ta) {
    ta.style.color = '';
    const defaults = {
      'ta-resume': 'Paste your resume — work experience, skills, education, certifications…',
      'ta-job':    'Paste the job description — requirements, responsibilities, qualifications…',
    };
    ta.placeholder = defaults[taId] ?? '';
  }
}

function updateCounter(taId, counterId) {
  const ta  = document.getElementById(taId);
  const max = parseInt(ta.getAttribute('maxlength'), 10);
  const len = ta.value.length;
  const el  = document.getElementById(counterId);
  el.textContent = len.toLocaleString() + ' / ' + max.toLocaleString();
  el.classList.toggle('warn', len > max * 0.85);
  el.classList.toggle('over',  len >= max);
}

document.getElementById('ta-resume').addEventListener('input', function() {
  updateCounter('ta-resume', 'counter-resume');
  const words = this.value.trim().split(/\\s+/).filter(Boolean).length;
  document.getElementById('footer-resume').textContent = words ? words + ' words' : 'paste text or upload .pdf / .txt';
});
document.getElementById('ta-job').addEventListener('input', function() {
  updateCounter('ta-job', 'counter-job');
  const words = this.value.trim().split(/\\s+/).filter(Boolean).length;
  document.getElementById('footer-job').textContent = words ? words + ' words' : 'paste text or upload .pdf / .txt';
});

/* ══════════════════════════════════════════════════════════════════
   MAIN ANALYSIS FUNCTION
   KEY CHANGE: fetch('/api/analyse') — our own server proxy.
   The API key lives in process.env.ANTHROPIC_API_KEY on the server.
   ══════════════════════════════════════════════════════════════════ */

async function analyse() {
  if (requestInFlight) { showErr('A request is already in progress.'); return; }
  const rl = checkRateLimit();
  if (!rl.allowed) { startCooldownUI(rl.retryAfterMs); return; }

  const resumePdf = pdfStore['ta-resume'] ?? null;
  const jobPdf    = pdfStore['ta-job']    ?? null;
  const rawResume = document.getElementById('ta-resume').value;
  const rawJob    = document.getElementById('ta-job').value;

  if (!resumePdf) {
    const r = validateInput(rawResume, INPUT_SCHEMA.resume);
    if (!r.ok) { markInvalid('box-resume'); showErr(r.msg); return; }
  }
  if (!jobPdf) {
    const r = validateInput(rawJob, INPUT_SCHEMA.job);
    if (!r.ok) { markInvalid('box-job'); showErr(r.msg); return; }
  }
  clearInvalid();

  const btn     = document.getElementById('analyse-btn');
  const loader  = document.getElementById('loading-panel');
  const results = document.getElementById('results');
  document.getElementById('error-msg').classList.remove('show');
  results.classList.remove('show');
  btn.disabled = true;
  btn.classList.add('loading');
  loader.classList.add('show');
  requestInFlight = true;
  recordRequest();

  const instructionText =
    'You are an expert ATS analyst and career coach. Analyse the resume against the job description provided' +
    (resumePdf || jobPdf ? ' (supplied as PDF documents above)' : ' below') + '.\\n\\n' +
    'Respond ONLY with valid JSON — no markdown fences, no commentary before or after.\\n\\n' +
    (!resumePdf ? 'RESUME:\\n' + rawResume.trim() + '\\n\\n' : '') +
    (!jobPdf    ? 'JOB DESCRIPTION:\\n' + rawJob.trim() + '\\n\\n' : '') +
    \`Return exactly this structure:
{
  "score": <integer 0-100>,
  "verdict": "<4-6 word phrase summarising the match>",
  "summary": "<2 sentences: match quality + key strength; biggest gap>",
  "missing_keywords": [
    { "keyword": "<exact skill/term from the JD>", "priority": "<high|medium|low>" }
  ],
  "suggestions": [
    {
      "keyword": "<must match one keyword from missing_keywords>",
      "reason": "<one sentence: why adding this keyword helps>",
      "original": "<quote an actual line from the resume>",
      "rewrite": "<improved version — wrap the new keyword in **double asterisks**>"
    }
  ]
}

Constraints:
- missing_keywords: 6-10 items, sorted high to low priority
- suggestions: one entry per HIGH priority keyword (3-5 total)
- rewrite: professional and natural, never keyword-stuffed
- Return ONLY the JSON object, nothing else\`;

  const contentBlocks = [];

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

  const controller = new AbortController();
  const timeoutId  = setTimeout(function() { controller.abort(); }, 55000);

  try {
    /*
     * SECURITY: We call OUR OWN /api/analyse endpoint here.
     * That server-side route holds the API key in process.env.
     * The key is never in this browser code.
     */
    const resp = await fetch('/api/analyse', {
      method:  'POST',
      headers: { 'Content-Type': 'application/json' },
      signal:  controller.signal,
      body:    JSON.stringify({ messages: [{ role: 'user', content: contentBlocks }] }),
    });

    clearTimeout(timeoutId);

    if (resp.status === 429) throw new Error('RATE_LIMITED');
    if (!resp.ok)            throw new Error('API_ERROR_' + resp.status);

    const data = await resp.json();
    if (!data.content?.[0] || typeof data.content[0].text !== 'string')
      throw new Error('Unexpected API response structure.');

    const raw = data.content[0].text.replace(/\`\`\`(?:json)?\|\`\`\`/g, '').replace(/\`\`\`json|\`\`\`/g, '').trim();

    let parsed;
    try { parsed = JSON.parse(raw); }
    catch (e) { throw new Error('Response was not valid JSON. Please try again.'); }

    const r = validateApiResponse(parsed);

    render(r);
    loader.classList.remove('show');
    results.classList.add('show');
    results.scrollIntoView({ behavior: 'smooth', block: 'start' });

  } catch (e) {
    clearTimeout(timeoutId);
    loader.classList.remove('show');

    const userMessages = {
      'RATE_LIMITED':  'Too many requests. Please wait a moment and try again.',
      'API_ERROR_401': 'Authentication error. Please check your API key configuration.',
      'API_ERROR_500': 'The AI service encountered an error. Please try again shortly.',
      'API_ERROR_502': 'Could not reach AI service. Please try again.',
      'API_ERROR_504': 'Request timed out. Please try again.',
    };
    const isTimeout = e.name === 'AbortError';
    showErr(isTimeout
      ? 'Request timed out. Please try again.'
      : (userMessages[e.message]
          ?? (e.message.startsWith('API_ERROR_')
               ? 'A network error occurred. Please try again.'
               : e.message)));

  } finally {
    requestInFlight = false;
    btn.disabled    = false;
    btn.classList.remove('loading');
    const rl2 = checkRateLimit();
    if (!rl2.allowed) startCooldownUI(rl2.retryAfterMs);
  }
}

/* ══════════════════════════════════════════════════════════════════
   RENDER — all values HTML-escaped before DOM insertion
   ══════════════════════════════════════════════════════════════════ */

function render(r) {
  const score = r.score;
  const gaugeFill = document.getElementById('gauge-fill');
  gaugeFill.style.stroke = score >= 75 ? '#22c55e' : score >= 55 ? '#f59e0b' : '#ef4444';
  setTimeout(function() {
    gaugeFill.style.strokeDashoffset = 314 - (score / 100) * 314;
    animateNum('score-val', 0, score, 1000);
  }, 80);

  document.getElementById('score-verdict').textContent = r.verdict;
  document.getElementById('score-summary').textContent = r.summary;

  document.getElementById('stat-matched').textContent     = String(10 - Math.min(r.missing_keywords.filter(function(k) { return k.priority === 'high'; }).length, 10));
  document.getElementById('stat-missing').textContent     = String(r.missing_keywords.length);
  document.getElementById('stat-suggestions').textContent = String(r.suggestions.length);

  document.getElementById('kw-grid').innerHTML = r.missing_keywords.map(function(k) {
    return '<span class="kw-chip ' + esc(k.priority) + '">' + esc(k.keyword) + '</span>';
  }).join('');

  document.getElementById('suggestions-list').innerHTML = r.suggestions.map(function(s, i) {
    const safeRewrite = esc(s.rewrite).replace(/\\*\\*(.+?)\\*\\*/g, '<span class="kw-highlight">$1</span>');
    return '<div class="sug-card" style="animation-delay:' + (i * 0.07) + 's">' +
      '<div class="sug-head">' +
        '<span class="sug-kw-badge">' + esc(s.keyword) + '</span>' +
        '<span class="sug-reason">' + esc(s.reason) + '</span>' +
      '</div>' +
      '<div class="sug-cols">' +
        '<div class="sug-col">' +
          '<div class="sug-col-label before"><span class="col-icon" aria-hidden="true">✕</span> Current</div>' +
          '<div class="sug-text">' + esc(s.original) + '</div>' +
        '</div>' +
        '<div class="sug-col">' +
          '<div class="sug-col-label after"><span class="col-icon" aria-hidden="true">✓</span> Suggested</div>' +
          '<div class="sug-text improved">' + safeRewrite + '</div>' +
        '</div>' +
      '</div>' +
    '</div>';
  }).join('');
}

function showErr(msg) {
  const el = document.getElementById('error-msg');
  el.textContent = msg;
  el.classList.add('show');
}
function markInvalid(boxId)  { document.getElementById(boxId).classList.add('invalid'); }
function clearInvalid() {
  document.querySelectorAll('.input-box.invalid').forEach(function(el) { el.classList.remove('invalid'); });
  document.getElementById('error-msg').classList.remove('show');
}

function animateNum(id, from, to, ms) {
  const el = document.getElementById(id);
  const t0 = performance.now();
  (function tick(t) {
    const p = Math.min((t - t0) / ms, 1);
    el.textContent = String(Math.round(from + (to - from) * (1 - Math.pow(1 - p, 3))));
    if (p < 1) requestAnimationFrame(tick);
  })(t0);
}
`;
