# S&P Home — Web App & iOS PWA

Hosted web application and iOS Home Screen Progressive Web App (PWA) for Prathamesh and Sheetal, sharing the exact Google Sheets contract, money/rounding rules, conflict checks, and UI design of the native iOS app.

## Local development

```sh
cd web
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:5173`. You can click **Explore the demo** without signing in, or sign in with one of the configured household Google accounts.

## Verification commands

```sh
npm test
npm run typecheck
npm run build
```

## Google Cloud Console OAuth setup

In Google Cloud Console → **APIs & Services → Credentials**, open your **Web application** OAuth 2.0 Client ID (`769484519824-d5nvohs7fvn7o4koeiod9m516spj0j4b.apps.googleusercontent.com`) and ensure:

1. **Authorized JavaScript origins** includes:
   - `http://localhost:5173`
   - `https://<your-vercel-app>.vercel.app` (and any custom domain)
2. **Authorized redirect URIs** includes (used automatically when launched as an iOS Home Screen standalone PWA):
   - `http://localhost:5173/`
   - `https://<your-vercel-app>.vercel.app/`
3. **Google Sheets API** is enabled in the project and both household emails (`prathameshkhode@gmail.com`, `gupta.sheetal2015@gmail.com`) are added as test users with Editor access on the spreadsheet.

## Deploy to Vercel

1. Import this repository in [Vercel](https://vercel.com/).
2. Set **Root Directory** to `web`.
3. Framework Preset: **Vite** (Build Command: `npm run build`, Output Directory: `dist`).
4. Add environment variables in Vercel Project Settings:
   - `VITE_GOOGLE_CLIENT_ID`: `769484519824-d5nvohs7fvn7o4koeiod9m516spj0j4b.apps.googleusercontent.com`
   - `VITE_SPREADSHEET_ID`: `16z45Ify_kEojiqfZDdxTz-JIPkZT4X6De3e61-Q8uRY`
5. Deploy, then add your production Vercel URL to Google Cloud Console's **Authorized JavaScript origins** and **Authorized redirect URIs** (with trailing `/`).

## Install on iPhone (Add to Home Screen)

1. Open your deployed Vercel URL in **Safari** on iPhone.
2. Tap the **Share** button, then tap **Add to Home Screen**.
3. Launch **S&P Home** from your Home Screen. It opens full-screen without Safari chrome and automatically uses the iOS standalone OAuth redirect flow when signing in with Google.
