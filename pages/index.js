import Head from 'next/head';
import Script from 'next/script';

export default function Home() {
  return (
    <>
      <Head>
        <title>ATS Resume Scanner</title>
        <meta name="description" content="Analyse your resume against any job description — get an ATS score, missing keywords, and suggested rewrites." />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Syne:wght@400;500;700;800&family=Instrument+Serif:ital@0;1&family=DM+Mono:wght@300;400;500&display=swap"
          rel="stylesheet"
        />
        {/*
          CSP: connect-src points to 'self' only.
          The browser talks to /api/analyse — never directly to Anthropic.
          The API key lives server-side in process.env.ANTHROPIC_API_KEY.
        */}
        <meta
          httpEquiv="Content-Security-Policy"
          content="default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; connect-src 'self'; img-src 'self' data:; form-action 'none'; base-uri 'self'; frame-ancestors 'none';"
        />
      </Head>

      {/* Load client logic from /public — Next.js does not parse or execute this at build time */}
      <Script src="/app.js" strategy="afterInteractive" />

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
                <button
                  className="upload-btn"
                  onClick={() => triggerUpload('file-resume')}
                  type="button"
                >
                  ↑ .pdf / .txt
                </button>
                <input
                  type="file"
                  id="file-resume"
                  accept=".txt,.pdf"
                  style={{ display: 'none' }}
                  onChange={(e) => loadFile(e.target, 'ta-resume', 'footer-resume', 'counter-resume')}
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
                <button
                  className="upload-btn"
                  onClick={() => triggerUpload('file-job')}
                  type="button"
                >
                  ↑ .pdf / .txt
                </button>
                <input
                  type="file"
                  id="file-job"
                  accept=".txt,.pdf"
                  style={{ display: 'none' }}
                  onChange={(e) => loadFile(e.target, 'ta-job', 'footer-job', 'counter-job')}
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
            <button
              className="analyse-btn"
              id="analyse-btn"
              onClick={() => analyse()}
              type="button"
            >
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

          <div className="score-hero">
            <div className="score-display">
              <div className="score-gauge">
                <svg viewBox="0 0 120 120" width="120" height="120" aria-hidden="true">
                  <circle className="gauge-track" cx="60" cy="60" r="50" />
                  <circle
                    className="gauge-fill"
                    id="gauge-fill"
                    cx="60" cy="60" r="50"
                    strokeDasharray="314"
                    strokeDashoffset="314"
                  />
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

          <div className="section-label" style={{ marginTop: '44px' }}>
            <span className="section-num">04</span> Suggested Rewrites
          </div>
          <div id="suggestions-list" />

        </div>
      </div>
    </>
  );
}
