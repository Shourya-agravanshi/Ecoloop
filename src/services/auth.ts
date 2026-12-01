import {
  onIdTokenChanged,
  signInWithEmailAndPassword,
  signOut,
} from 'firebase/auth';
import {
  getFirebaseClientAuth,
  isFirebaseClientConfigured,
} from '../lib/firebaseClient';
import type { AuthUser, UserRole } from '../types';

const AUTH_SESSION_KEY = 'ecoloop_session_tokens';
const LOGIN_ATTEMPTS_STORAGE_KEY = 'ecoloop_login_attempts';

// Maximum login attempts allowed within the sliding window
export const MAX_LOGIN_ATTEMPTS = 5;
// Window duration: 10 minutes (600,000 ms)
export const LOCKOUT_WINDOW_MS = 10 * 60 * 1000;

export interface RateLimitStatus {
  isLocked: boolean;
  attemptsLeft: number;
  remainingSeconds: number;
  lockoutEndTime?: number;
}

export interface LoginResult {
  success: boolean;
  user?: AuthUser;
  token?: string;
  error?: string;
  isLocked?: boolean;
  attemptsLeft?: number;
  remainingSeconds?: number;
}

interface StoredSessionTokens {
  token: string;
  refreshToken: string;
  expiresAt: string;
  user: AuthUser;
}

class AuthService {
  private currentUser: AuthUser | null = null;
  private token: string | null = null;
  private refreshToken: string | null = null;
  private expiresAt: string | null = null;
  private listeners: ((user: AuthUser | null) => void)[] = [];
  private restorePromise: Promise<AuthUser | null> | null = null;

  constructor() {
    this.hydrateTokenFromStorage();
  }

  private hydrateTokenFromStorage(): void {
    try {
      if (typeof localStorage === 'undefined') return;
      const raw = localStorage.getItem(AUTH_SESSION_KEY);
      if (!raw) return;
      const parsed: StoredSessionTokens = JSON.parse(raw);
      if (parsed && parsed.token && parsed.user) {
        this.token = parsed.token;
        this.refreshToken = parsed.refreshToken || null;
        this.expiresAt = parsed.expiresAt || null;
        this.currentUser = { ...parsed.user, token: parsed.token };
      }
      if (typeof window !== 'undefined' && isFirebaseClientConfigured()) {
        const fbAuth = getFirebaseClientAuth();
        if (fbAuth) {
          onIdTokenChanged(fbAuth, async (fbUser) => {
            if (fbUser && this.token && !this.token.startsWith('ecoloop_')) {
              try {
                const freshIdToken = await fbUser.getIdToken();
                this.token = freshIdToken;
                if (this.currentUser) {
                  this.currentUser = { ...this.currentUser, token: freshIdToken };
                }
              } catch {
                // Keep existing token until explicit re-auth
              }
            }
          });
        }
      }
    } catch {
      this.clearStoredTokens();
    }
  }

  private persistTokens(data: StoredSessionTokens): void {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(data));
      }
    } catch {
      // Ignore storage errors
    }
  }

  private clearStoredTokens(): void {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(AUTH_SESSION_KEY);
      }
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem(AUTH_SESSION_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }

  // Client-side rate limit tracking synchronized with backend enforcement
  private getAttemptTimestamps(): number[] {
    try {
      if (typeof localStorage === 'undefined') return [];
      const raw = localStorage.getItem(LOGIN_ATTEMPTS_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const now = Date.now();
        return parsed.filter((ts) => typeof ts === 'number' && now - ts < LOCKOUT_WINDOW_MS);
      }
      return [];
    } catch {
      return [];
    }
  }

  private saveAttemptTimestamps(timestamps: number[]): void {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(LOGIN_ATTEMPTS_STORAGE_KEY, JSON.stringify(timestamps));
      }
    } catch {
      // Ignore
    }
  }

  public getRateLimitStatus(): RateLimitStatus {
    const validAttempts = this.getAttemptTimestamps();
    if (validAttempts.length !== this.getRawCount()) {
      this.saveAttemptTimestamps(validAttempts);
    }

    const attemptsLeft = Math.max(0, MAX_LOGIN_ATTEMPTS - validAttempts.length);
    const isLocked = validAttempts.length >= MAX_LOGIN_ATTEMPTS;

    if (isLocked) {
      const oldestValid = Math.min(...validAttempts);
      const lockoutEndTime = oldestValid + LOCKOUT_WINDOW_MS;
      const remainingMs = Math.max(0, lockoutEndTime - Date.now());
      return {
        isLocked: remainingMs > 0,
        attemptsLeft: 0,
        remainingSeconds: Math.ceil(remainingMs / 1000),
        lockoutEndTime,
      };
    }

    return {
      isLocked: false,
      attemptsLeft,
      remainingSeconds: 0,
    };
  }

  private getRawCount(): number {
    try {
      if (typeof localStorage === 'undefined') return 0;
      const raw = localStorage.getItem(LOGIN_ATTEMPTS_STORAGE_KEY);
      return raw ? JSON.parse(raw).length : 0;
    } catch {
      return 0;
    }
  }

  private recordFailedAttempt(): RateLimitStatus {
    const attempts = this.getAttemptTimestamps();
    attempts.push(Date.now());
    this.saveAttemptTimestamps(attempts);
    return this.getRateLimitStatus();
  }

  public clearRateLimit(): void {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(LOGIN_ATTEMPTS_STORAGE_KEY);
      }
    } catch {
      // Ignore
    }
  }

  public subscribe(callback: (user: AuthUser | null) => void): () => void {
    this.listeners.push(callback);
    return () => {
      this.listeners = this.listeners.filter((cb) => cb !== callback);
    };
  }

  private notify(): void {
    this.listeners.forEach((cb) => cb(this.currentUser));
  }

  public getCurrentUser(): AuthUser | null {
    return this.currentUser;
  }

  public getToken(): string | null {
    return this.token;
  }

  public isAuthenticated(requiredRole?: UserRole): boolean {
    const user = this.getCurrentUser();
    if (!user || !this.token) return false;
    if (requiredRole && user.role !== requiredRole) return false;
    return true;
  }

  /**
   * Validates persisted session against backend server on page refresh / app boot.
   * Attempts silent refresh token rotation if access token is expiring/expired.
   */
  public async restoreSession(): Promise<AuthUser | null> {
    if (this.restorePromise) return this.restorePromise;

    this.restorePromise = (async () => {
      if (!this.token) {
        return null;
      }

      try {
        const res = await fetch('/api/auth/me', {
          headers: {
            Authorization: `Bearer ${this.token}`,
            'Cache-Control': 'no-store',
          },
        });

        if (res.ok) {
          const body = await res.json();
          if (body.success && body.user) {
            this.currentUser = { ...body.user, token: this.token };
            this.persistTokens({
              token: this.token,
              refreshToken: this.refreshToken || '',
              expiresAt: this.expiresAt || '',
              user: this.currentUser,
            });
            this.notify();
            return this.currentUser;
          }
        }

        // Access token expired -> attempt refresh token exchange
        if (this.refreshToken) {
          const refreshed = await this.refreshAccessToken();
          if (refreshed) return this.currentUser;
        }

        // Invalid session on server
        this.currentUser = null;
        this.token = null;
        this.refreshToken = null;
        this.clearStoredTokens();
        this.notify();
        return null;
      } catch {
        // Network temporarily unreachable; keep cached token in memory for retry when back online
        return this.currentUser;
      } finally {
        this.restorePromise = null;
      }
    })();

    return this.restorePromise;
  }

  public async refreshAccessToken(): Promise<boolean> {
    if (isFirebaseClientConfigured()) {
      const fbAuth = getFirebaseClientAuth();
      if (fbAuth?.currentUser) {
        try {
          const freshToken = await fbAuth.currentUser.getIdToken(true);
          this.token = freshToken;
          if (this.currentUser) {
            this.currentUser = { ...this.currentUser, token: freshToken };
            this.persistTokens({
              token: freshToken,
              refreshToken: this.refreshToken || '',
              expiresAt: this.expiresAt || '',
              user: this.currentUser,
            });
            this.notify();
          }
          return true;
        } catch {
          // Fall through to backend refresh endpoint
        }
      }
    }

    if (!this.refreshToken) return false;
    try {
      const res = await fetch('/api/auth/refresh', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refreshToken: this.refreshToken }),
      });
      if (!res.ok) return false;
      const body = await res.json();
      if (body.success && body.token && body.user) {
        this.token = body.token;
        this.refreshToken = body.refreshToken || this.refreshToken;
        this.expiresAt = body.expiresAt || this.expiresAt;
        this.currentUser = { ...body.user, token: body.token };
        this.persistTokens({
          token: body.token,
          refreshToken: this.refreshToken || '',
          expiresAt: this.expiresAt || '',
          user: this.currentUser,
        });
        this.notify();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }

  public async login(
    usernameInput: string,
    passwordInput: string,
    expectedRole?: UserRole
  ): Promise<LoginResult> {
    const rateLimit = this.getRateLimitStatus();
    if (rateLimit.isLocked) {
      const minutes = Math.floor(rateLimit.remainingSeconds / 60);
      const seconds = rateLimit.remainingSeconds % 60;
      const timeStr = minutes > 0 ? `${minutes}m ${seconds}s` : `${seconds}s`;
      return {
        success: false,
        isLocked: true,
        attemptsLeft: 0,
        remainingSeconds: rateLimit.remainingSeconds,
        error: `Too many failed login attempts (maximum 5 tries allowed in 10 minutes). Access is temporarily locked. Please try again in ${timeStr}.`,
      };
    }

    try {
      // If Firebase Client Auth is configured, authenticate via Firebase Auth first
      // while preserving EcoLoop's short-username sign-in experience
      if (isFirebaseClientConfigured()) {
        const fbAuth = getFirebaseClientAuth();
        if (fbAuth) {
          try {
            let resolvedEmail = usernameInput.trim();
            if (!resolvedEmail.includes('@')) {
              const resolveRes = await fetch('/api/auth/resolve-identifier', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ identifier: resolvedEmail }),
              });
              const resolvedData = await resolveRes.json().catch(() => null);
              if (resolveRes.ok && resolvedData?.email) {
                resolvedEmail = resolvedData.email;
              }
            }

            if (resolvedEmail.includes('@')) {
              const cred = await signInWithEmailAndPassword(
                fbAuth,
                resolvedEmail,
                passwordInput.trim()
              );
              const idToken = await cred.user.getIdToken();
              const verifyRes = await fetch('/api/auth/firebase-session', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ idToken, expectedRole }),
              });
              const verifyData = await verifyRes.json().catch(() => null);
              if (verifyRes.ok && verifyData?.success && verifyData.user) {
                this.clearRateLimit();
                this.token = idToken;
                this.refreshToken = cred.user.refreshToken || '';
                this.expiresAt = new Date(Date.now() + 55 * 60 * 1000).toISOString();
                this.currentUser = { ...verifyData.user, token: idToken };
                this.persistTokens({
                  token: idToken,
                  refreshToken: this.refreshToken,
                  expiresAt: this.expiresAt,
                  user: this.currentUser,
                });
                this.notify();
                return {
                  success: true,
                  user: this.currentUser,
                  token: idToken,
                };
              }
              await signOut(fbAuth).catch(() => {});
              if (verifyRes.status === 403 && verifyData?.error) {
                const localLimit = this.recordFailedAttempt();
                return {
                  success: false,
                  isLocked: localLimit.isLocked,
                  attemptsLeft: localLimit.attemptsLeft,
                  remainingSeconds: localLimit.remainingSeconds,
                  error: verifyData.error,
                };
              }
            }
          } catch {
            // If account isn't migrated into Firebase Auth yet or credentials mismatch,
            // fall through to standard server /api/auth/login rate-limited verification
          }
        }
      }

      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: usernameInput.trim(),
          password: passwordInput.trim(),
          expectedRole,
          deviceInfo:
            typeof navigator !== 'undefined' ? navigator.userAgent.slice(0, 120) : 'Web Browser',
        }),
      });

      const rawText = await res.text();
      let data: any = null;
      try {
        data = rawText ? JSON.parse(rawText) : null;
      } catch {
        data = null;
      }

      if (!res.ok || !data?.success) {
        if (res.status >= 500 || !data) {
          return {
            success: false,
            error: data?.error || `Authentication service returned HTTP ${res.status}. Please retry in a moment.`,
          };
        }
        const localLimit = this.recordFailedAttempt();
        return {
          success: false,
          isLocked: Boolean(data.isLocked ?? localLimit.isLocked),
          attemptsLeft: data.attemptsLeft ?? localLimit.attemptsLeft,
          remainingSeconds: data.remainingSeconds ?? localLimit.remainingSeconds,
          error: data.error || 'Authentication failed.',
        };
      }

      this.clearRateLimit();
      this.token = data.token;
      this.refreshToken = data.refreshToken || null;
      this.expiresAt = data.expiresAt || null;
      this.currentUser = { ...data.user, token: data.token };

      this.persistTokens({
        token: data.token,
        refreshToken: data.refreshToken || '',
        expiresAt: data.expiresAt || '',
        user: this.currentUser,
      });

      this.notify();

      return {
        success: true,
        user: this.currentUser,
        token: data.token,
      };
    } catch {
      return {
        success: false,
        error: 'Unable to reach authentication server. Please check your connection and try again.',
      };
    }
  }

  public async logout(): Promise<void> {
    const tok = this.token;
    this.currentUser = null;
    this.token = null;
    this.refreshToken = null;
    this.expiresAt = null;
    this.clearStoredTokens();
    this.notify();

    if (isFirebaseClientConfigured()) {
      const fbAuth = getFirebaseClientAuth();
      if (fbAuth?.currentUser) {
        await signOut(fbAuth).catch(() => {});
      }
    }

    if (tok && tok.startsWith('ecoloop_')) {
      try {
        await fetch('/api/auth/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${tok}` },
        });
      } catch {
        // Best-effort server session revocation
      }
    }
  }
}

export const authService = new AuthService();
