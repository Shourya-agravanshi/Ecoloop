import type { AuthUser, UserRole } from '../types';
import { store } from './store';

const SESSION_STORAGE_KEY = 'ecoloop_auth_session';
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

// Predefined accounts with demo credentials
export const DEMO_ACCOUNTS: Record<
  string,
  {
    username: string;
    passwordHash: string; // SHA-256 simulation
    role: UserRole;
    name: string;
    id: string;
    email: string;
    phone: string;
  }
> = {
  admin: {
    username: 'admin',
    passwordHash: 'password', // Demo password
    role: 'admin',
    name: 'Municipal Administrator',
    id: 'ADM-001',
    email: 'admin.east@ecoloop.gov.in',
    phone: '+91 80 2559 1000',
  },
  worker: {
    username: 'worker',
    passwordHash: 'password', // Demo password
    role: 'worker',
    name: 'Ramesh Kumar',
    id: 'EL-W-108',
    email: 'ramesh.k@ecoloop.org',
    phone: '+91 98765 43210',
  },
  user: {
    username: 'user',
    passwordHash: 'password', // Demo password
    role: 'resident',
    name: 'Priya Sharma',
    id: 'RES-1042',
    email: 'priya.sharma@example.com',
    phone: '+91 98450 12345',
  },
  resident: {
    username: 'resident',
    passwordHash: 'password', // Demo password
    role: 'resident',
    name: 'Priya Sharma',
    id: 'RES-1042',
    email: 'priya.sharma@example.com',
    phone: '+91 98450 12345',
  },
};

export interface LoginResult {
  success: boolean;
  user?: AuthUser;
  error?: string;
  isLocked?: boolean;
  attemptsLeft?: number;
  remainingSeconds?: number;
}

class AuthService {
  private currentUser: AuthUser | null = null;
  private listeners: ((user: AuthUser | null) => void)[] = [];

  constructor() {
    // Purge any stored persistent session so credentials must be re-entered on every reload
    this.purgeStorage();
  }

  private purgeStorage(): void {
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(SESSION_STORAGE_KEY);
      }
      if (typeof sessionStorage !== 'undefined') {
        sessionStorage.removeItem(SESSION_STORAGE_KEY);
      }
    } catch {
      // Ignore storage errors in restricted environments
    }
  }

  // Rate Limiting Logic: Max 5 attempts within 10 minutes (600,000 ms)
  private getAttemptTimestamps(): number[] {
    try {
      if (typeof localStorage === 'undefined') return [];
      const raw = localStorage.getItem(LOGIN_ATTEMPTS_STORAGE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const now = Date.now();
        // Filter out attempts older than the 10-minute sliding window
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
    const attempts = this.getAttemptTimestamps();
    if (attempts.length >= MAX_LOGIN_ATTEMPTS) {
      // Oldest attempt in the 5-attempt burst window determines unlock time
      const oldestAttempt = Math.min(...attempts);
      const lockoutEndTime = oldestAttempt + LOCKOUT_WINDOW_MS;
      const remainingMs = Math.max(0, lockoutEndTime - Date.now());
      const remainingSeconds = Math.ceil(remainingMs / 1000);

      if (remainingSeconds > 0) {
        return {
          isLocked: true,
          attemptsLeft: 0,
          remainingSeconds,
          lockoutEndTime,
        };
      }
    }

    const attemptsLeft = Math.max(0, MAX_LOGIN_ATTEMPTS - attempts.length);
    return {
      isLocked: false,
      attemptsLeft,
      remainingSeconds: 0,
    };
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
    // Ephemeral in-memory state only: always returns null upon page reload until user logs in
    return this.currentUser;
  }

  public isAuthenticated(requiredRole?: UserRole): boolean {
    const user = this.getCurrentUser();
    if (!user) return false;
    if (requiredRole && user.role !== requiredRole) return false;
    return true;
  }

  public login(
    usernameInput: string,
    passwordInput: string,
    expectedRole?: UserRole
  ): LoginResult {
    // 1. Check rate limit first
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

    const cleanUsername = usernameInput.trim().toLowerCase();
    const cleanPassword = passwordInput.trim();

    // 1. First check hardcoded demo accounts
    let account = DEMO_ACCOUNTS[cleanUsername];

    // 2. If not found in DEMO_ACCOUNTS, search dynamically registered residents in store
    if (!account) {
      const dynamicResident = store.getResidents().find(
        (r) =>
          (r.username && r.username.trim().toLowerCase() === cleanUsername) ||
          r.id.trim().toLowerCase() === cleanUsername
      );

      if (dynamicResident) {
        account = {
          username: dynamicResident.username || dynamicResident.id.toLowerCase(),
          passwordHash: 'password', // Standard default pilot password for enrolled residents
          role: 'resident',
          name: dynamicResident.name,
          id: dynamicResident.id,
          email: dynamicResident.email || `${dynamicResident.id.toLowerCase()}@resident.ecoloop.in`,
          phone: dynamicResident.phone,
        };
      }
    }

    // 3. Also support dynamically registered workers in store
    if (!account) {
      const dynamicWorker = store.getWorkers().find(
        (w) =>
          (w.username && w.username.trim().toLowerCase() === cleanUsername) ||
          w.id.trim().toLowerCase() === cleanUsername
      );

      if (dynamicWorker) {
        account = {
          username: dynamicWorker.username || dynamicWorker.id.toLowerCase(),
          passwordHash: 'password', // Standard default pilot password for enrolled field staff
          role: 'worker',
          name: dynamicWorker.name,
          id: dynamicWorker.id,
          email: dynamicWorker.email || `${dynamicWorker.id.toLowerCase()}@worker.ecoloop.in`,
          phone: dynamicWorker.phone,
        };
      }
    }

    if (!account) {
      const updatedLimit = this.recordFailedAttempt();
      const remainingMsg = updatedLimit.isLocked
        ? 'Maximum 5 attempts reached. Locked for 10 minutes.'
        : `${updatedLimit.attemptsLeft} attempt${updatedLimit.attemptsLeft === 1 ? '' : 's'} remaining before temporary lockout.`;
      return {
        success: false,
        isLocked: updatedLimit.isLocked,
        attemptsLeft: updatedLimit.attemptsLeft,
        remainingSeconds: updatedLimit.remainingSeconds,
        error: `Invalid username or password. ${remainingMsg}`,
      };
    }

    if (account.passwordHash !== cleanPassword) {
      const updatedLimit = this.recordFailedAttempt();
      const remainingMsg = updatedLimit.isLocked
        ? 'Maximum 5 attempts reached. Locked for 10 minutes.'
        : `${updatedLimit.attemptsLeft} attempt${updatedLimit.attemptsLeft === 1 ? '' : 's'} remaining before temporary lockout.`;
      return {
        success: false,
        isLocked: updatedLimit.isLocked,
        attemptsLeft: updatedLimit.attemptsLeft,
        remainingSeconds: updatedLimit.remainingSeconds,
        error: `Incorrect password. ${remainingMsg}`,
      };
    }

    // Role-specific login enforcement (if an explicit role was requested)
    if (expectedRole && account.role !== expectedRole) {
      const roleNames: Record<UserRole, string> = {
        admin: 'Admin',
        worker: 'Worker',
        resident: 'Resident',
      };
      const updatedLimit = this.recordFailedAttempt();
      return {
        success: false,
        isLocked: updatedLimit.isLocked,
        attemptsLeft: updatedLimit.attemptsLeft,
        remainingSeconds: updatedLimit.remainingSeconds,
        error: `Access Denied: Account '${cleanUsername}' is registered as a ${roleNames[account.role]}, not ${roleNames[expectedRole]}.`,
      };
    }

    // Successful login: clear failed attempt history
    this.clearRateLimit();

    // Generate secure session token representation (in-memory only for current page lifecycle)
    const token = `eco_${account.role}_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;
    const authUser: AuthUser = {
      id: account.id,
      username: account.username,
      role: account.role,
      name: account.name,
      email: account.email,
      phone: account.phone,
      token,
      meta: {
        loginTime: new Date().toISOString(),
      },
    };

    // Keep session strictly in-memory; do not save to localStorage so reloading requires credentials
    this.currentUser = authUser;
    this.purgeStorage();
    this.notify();

    return {
      success: true,
      user: authUser,
    };
  }

  public logout(): void {
    this.currentUser = null;
    this.purgeStorage();
    this.notify();
  }
}

export const authService = new AuthService();
