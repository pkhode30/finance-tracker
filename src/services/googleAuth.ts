import { GOOGLE_CLIENT_ID } from '../config';
import { FinanceError, generateId, Member, memberFromEmail } from '../core/models';

const SHEETS_SCOPE = 'https://www.googleapis.com/auth/spreadsheets';
const OAUTH_SCOPES = [SHEETS_SCOPE, 'openid', 'email', 'profile'].join(' ');
const OAUTH_STATE_KEY = 'sp_home_oauth_state';
const TOKEN_EXPIRY_BUFFER_MS = 60_000;

interface TokenResponse {
  access_token?: string;
  expires_in?: number;
  scope?: string;
  error?: string;
  error_description?: string;
}

interface GoogleTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

interface GoogleAccountsGlobal {
  accounts?: {
    oauth2?: {
      initTokenClient: (config: {
        client_id: string;
        scope: string;
        callback: (resp: TokenResponse) => void;
        error_callback?: (err: { type?: string; message?: string }) => void;
      }) => GoogleTokenClient;
      revoke?: (token: string, done?: () => void) => void;
    };
  };
}

declare global {
  interface Window {
    google?: GoogleAccountsGlobal;
  }
}

export function isStandalonePWA(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = window.navigator as Navigator & { standalone?: boolean };
  return (
    nav.standalone === true ||
    window.matchMedia?.('(display-mode: standalone)').matches === true
  );
}

export function isIOSSafariBrowser(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent;
  const isIOS = /iP(hone|ad|od)/.test(ua) || (ua.includes('Mac') && 'ontouchend' in document);
  return isIOS && !isStandalonePWA();
}

let gisLoadPromise: Promise<void> | null = null;

function loadGISScript(): Promise<void> {
  if (typeof window === 'undefined') {
    return Promise.reject(new FinanceError('network', 'Browser environment required for Google Sign-In.'));
  }
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve();
  }
  if (!gisLoadPromise) {
    gisLoadPromise = new Promise<void>((resolve, reject) => {
      const existing = document.querySelector<HTMLScriptElement>(
        'script[src="https://accounts.google.com/gsi/client"]'
      );
      if (existing) {
        existing.addEventListener('load', () => resolve(), { once: true });
        existing.addEventListener(
          'error',
          () => {
            gisLoadPromise = null;
            reject(new FinanceError('network', 'Could not load Google Sign-In. Check your connection.'));
          },
          { once: true }
        );
        return;
      }
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.defer = true;
      script.onload = () => resolve();
      script.onerror = () => {
        gisLoadPromise = null;
        reject(new FinanceError('network', 'Could not load Google Sign-In. Check your connection.'));
      };
      document.head.appendChild(script);
    });
  }
  return gisLoadPromise;
}

export interface AuthSession {
  member: Member;
  accessToken: string;
  expiresAt: number;
}

export class GoogleAuthService {
  // Access token is kept strictly in memory — never written to localStorage or IndexedDB.
  private session: AuthSession | null = null;

  get isConfigured(): boolean {
    return (
      GOOGLE_CLIENT_ID.endsWith('.apps.googleusercontent.com') &&
      !GOOGLE_CLIENT_ID.includes('YOUR_CLIENT_ID')
    );
  }

  get currentMember(): Member | null {
    return this.session?.member ?? null;
  }

  async handleRedirectCallback(): Promise<Member | null> {
    if (typeof window === 'undefined' || !window.location.hash) return null;
    const rawHash = window.location.hash.startsWith('#')
      ? window.location.hash.slice(1)
      : window.location.hash;
    const params = new URLSearchParams(rawHash);
    const accessToken = params.get('access_token');
    const error = params.get('error');
    const state = params.get('state');

    if (!accessToken && !error) return null;

    // Immediately strip token/error fragment from URL history.
    window.history.replaceState(null, '', window.location.pathname + window.location.search);

    const expectedState = sessionStorage.getItem(OAUTH_STATE_KEY);
    sessionStorage.removeItem(OAUTH_STATE_KEY);

    if (!expectedState || state !== expectedState) {
      throw new FinanceError('network', 'Sign-in session expired or did not match. Please try again.');
    }

    if (error) {
      if (error === 'access_denied') {
        throw new FinanceError('sheetsScopeMissing');
      }
      throw new FinanceError('network', `Google Sign-In failed (${error}). Please try again.`);
    }

    if (!accessToken) {
      throw new FinanceError('network', 'Google did not return an access token. Please try again.');
    }

    const grantedScope = params.get('scope') ?? '';
    const expiresIn = Number(params.get('expires_in') ?? '3600');
    return this.finalizeSession(accessToken, grantedScope, expiresIn);
  }

  async signIn(): Promise<Member> {
    if (!this.isConfigured) {
      throw new FinanceError('configuration');
    }

    // In iOS Home Screen standalone PWA mode, OAuth popups frequently fail to postMessage back.
    // Use a CSRF-protected redirect flow instead.
    if (isStandalonePWA()) {
      this.startRedirectSignIn();
      // Navigation is triggered; return a pending promise until page redirects.
      return new Promise<Member>(() => {});
    }

    await loadGISScript();
    const oauth2 = window.google?.accounts?.oauth2;
    if (!oauth2) {
      throw new FinanceError('network', 'Unable to initialize Google Sign-In. Please refresh and try again.');
    }

    const tokenResp = await new Promise<TokenResponse>((resolve, reject) => {
      const client = oauth2.initTokenClient({
        client_id: GOOGLE_CLIENT_ID,
        scope: OAUTH_SCOPES,
        callback: (resp) => resolve(resp),
        error_callback: (err) => {
          if (err.type === 'popup_closed') {
            reject(new FinanceError('network', 'CANCELLED'));
            return;
          }
          if (err.type === 'popup_failed_to_open') {
            // Fall back to redirect flow if popup was blocked.
            this.startRedirectSignIn();
            return;
          }
          reject(
            new FinanceError(
              'network',
              err.message || 'Unable to open Google Sign-In. Please try again.'
            )
          );
        },
      });
      client.requestAccessToken({ prompt: 'select_account' });
    });

    if (tokenResp.error) {
      if (tokenResp.error === 'access_denied') {
        throw new FinanceError('sheetsScopeMissing');
      }
      throw new FinanceError(
        'network',
        tokenResp.error_description || `Google Sign-In failed (${tokenResp.error}).`
      );
    }

    if (!tokenResp.access_token) {
      throw new FinanceError('network', 'Google did not return an access token.');
    }

    return this.finalizeSession(
      tokenResp.access_token,
      tokenResp.scope ?? '',
      tokenResp.expires_in ?? 3600
    );
  }

  private startRedirectSignIn(): void {
    const state = generateId();
    sessionStorage.setItem(OAUTH_STATE_KEY, state);
    const redirectUri = `${window.location.origin}/`;
    const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
    authUrl.searchParams.set('client_id', GOOGLE_CLIENT_ID);
    authUrl.searchParams.set('redirect_uri', redirectUri);
    authUrl.searchParams.set('response_type', 'token');
    authUrl.searchParams.set('scope', OAUTH_SCOPES);
    authUrl.searchParams.set('include_granted_scopes', 'true');
    authUrl.searchParams.set('prompt', 'select_account');
    authUrl.searchParams.set('state', state);
    window.location.assign(authUrl.toString());
  }

  private async finalizeSession(
    accessToken: string,
    grantedScope: string,
    expiresInSeconds: number
  ): Promise<Member> {
    const scopes = grantedScope.split(/\s+/).filter(Boolean);
    if (scopes.length > 0 && !scopes.includes(SHEETS_SCOPE)) {
      this.revokeQuietly(accessToken);
      throw new FinanceError('sheetsScopeMissing');
    }

    const userInfoRes = await fetch('https://www.googleapis.com/oauth2/v3/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });

    if (!userInfoRes.ok) {
      throw new FinanceError(
        'network',
        'Could not verify your Google account. Please sign in again.'
      );
    }

    const profile = (await userInfoRes.json()) as { email?: string };
    const member = profile.email ? memberFromEmail(profile.email) : null;
    if (!member) {
      this.revokeQuietly(accessToken);
      throw new FinanceError(
        'invalid',
        'This household is set up for Prathamesh and Sheetal. Sign in with one of your configured Google accounts.'
      );
    }

    this.session = {
      member,
      accessToken,
      expiresAt: Date.now() + expiresInSeconds * 1000,
    };
    return member;
  }

  async getAccessToken(): Promise<string> {
    if (!this.session || Date.now() >= this.session.expiresAt - TOKEN_EXPIRY_BUFFER_MS) {
      this.session = null;
      throw new FinanceError('signedOut');
    }
    return this.session.accessToken;
  }

  signOut(): void {
    const token = this.session?.accessToken;
    this.session = null;
    if (token) {
      this.revokeQuietly(token);
    }
  }

  private revokeQuietly(token: string): void {
    try {
      window.google?.accounts?.oauth2?.revoke?.(token, () => {});
    } catch {
      // Best-effort revoke; local session is already cleared.
    }
  }
}
