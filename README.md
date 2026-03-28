# ATS Resume Scanner

Analyse any resume against a job description — get an ATS keyword score, missing keywords, and suggested rewrites. Powered by Claude Sonnet 4.5.

## Deploy to Vercel in 5 minutes

### 1. Get your Anthropic API key
Go to [console.anthropic.com/settings/keys](https://console.anthropic.com/settings/keys) and create a new key.

### 2. Push to GitHub
```bash
git init
git add .
git commit -m "initial commit"
# Create a new repo on github.com, then:
git remote add origin https://github.com/YOUR_USERNAME/ats-scanner.git
git push -u origin main
```

### 3. Deploy on Vercel
1. Go to [vercel.com](https://vercel.com) and sign in with GitHub
2. Click **Add New → Project**
3. Import your `ats-scanner` repository
4. In the **Environment Variables** section, add:
   - **Name:** `ANTHROPIC_API_KEY`
   - **Value:** `sk-ant-your-key-here`
5. Click **Deploy**

That's it. Vercel gives you a free public URL (e.g. `ats-scanner.vercel.app`) you can share with anyone.

### Running locally
```bash
cp .env.local.example .env.local
# Edit .env.local and add your real API key

npm install
npm run dev
# Open http://localhost:3000
```

## Security notes
- The API key is stored as a Vercel environment variable — never in source code or the browser
- The server-side proxy (`pages/api/analyse.js`) enforces rate limiting (10 req/min/IP)
- All user inputs are validated and sanitised before reaching the API
- OWASP Top 10 mitigations are documented inline in the code
