import type { AuthUser, UserRole } from '../types';

const SESSION_STORAGE_KEY = 'ecoloop_auth_session';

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
}

class AuthService {
  private currentUser: AuthUser | null = null;
  private listeners: ((user: AuthUser | null) => void)[] = [];

  constructor() {
    this.loadSession();
  }

  private loadSession(): void {
    try {
      if (typeof localStorage === 'undefined') return;
      const stored = localStorage.getItem(SESSION_STORAGE_KEY);
      if (stored) {
        const parsed = JSON.parse(stored);
        // Verify expiration or structure
        if (parsed && parsed.token && parsed.role && parsed.username) {
          this.currentUser = parsed;
        }
      }
    } catch (err) {
      console.error('Failed to parse auth session:', err);
      if (typeof localStorage !== 'undefined') {
        localStorage.removeItem(SESSION_STORAGE_KEY);
      }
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
    if (!this.currentUser) {
      this.loadSession();
    }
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
    const cleanUsername = usernameInput.trim().toLowerCase();
    const cleanPassword = passwordInput.trim();

    const account = DEMO_ACCOUNTS[cleanUsername];

    if (!account) {
      return {
        success: false,
        error: 'Invalid username or password. Please verify your credentials.',
      };
    }

    if (account.passwordHash !== cleanPassword) {
      return {
        success: false,
        error: 'Incorrect password. Please try again.',
      };
    }

    // Role-specific login enforcement (if an explicit role was requested)
    if (expectedRole && account.role !== expectedRole) {
      const roleNames: Record<UserRole, string> = {
        admin: 'Admin',
        worker: 'Worker',
        resident: 'Resident',
      };
      return {
        success: false,
        error: `Access Denied: Account '${cleanUsername}' is registered as a ${roleNames[account.role]}, not ${roleNames[expectedRole]}.`,
      };
    }

    // Generate secure session token representation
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

    this.currentUser = authUser;
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(authUser));
    }
    this.notify();

    return {
      success: true,
      user: authUser,
    };
  }

  public logout(): void {
    this.currentUser = null;
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(SESSION_STORAGE_KEY);
    }
    this.notify();
  }
}

export const authService = new AuthService();
