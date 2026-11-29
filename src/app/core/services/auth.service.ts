import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { ApiService } from './api.service';
import { AuthUser } from '../models/api.models';

const TOKEN_KEY = 'qb_access_token';
const REFRESH_KEY = 'qb_refresh_token';

interface AuthResponse {
  user: AuthUser;
  accessToken: string;
  refreshToken: string;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);

  readonly accessToken = signal<string | null>(localStorage.getItem(TOKEN_KEY));
  readonly refreshToken = signal<string | null>(localStorage.getItem(REFRESH_KEY));
  readonly currentUser = signal<AuthUser | null>(null);
  readonly serverWaking = signal<boolean>(false);
  readonly isAuthenticated = computed(() => Boolean(this.accessToken()));

  private refreshPromise: Promise<string | null> | null = null;

  async initSession(): Promise<void> {
    if (!this.accessToken()) return;
    try {
      await this.loadMe();
    } catch {
      // Interceptor handles 401 refresh; if still invalid, clear
    }
  }

  async loadMe(): Promise<AuthUser> {
    const res = await firstValueFrom(this.api.get<AuthUser>('/me'));
    this.currentUser.set(res.data);
    return res.data;
  }

  async login(identifier: string, password: string): Promise<AuthUser> {
    const res = await firstValueFrom(
      this.api.post<AuthResponse>('/auth/login', { identifier, password })
    );
    this.setSession(res.data);
    await this.loadMe().catch(() => undefined);
    return res.data.user;
  }

  async register(input: {
    email: string;
    username: string;
    password: string;
    displayName?: string;
    timeZone?: string;
  }): Promise<AuthUser> {
    const res = await firstValueFrom(this.api.post<AuthResponse>('/auth/register', input));
    this.setSession(res.data);
    await this.loadMe().catch(() => undefined);
    return res.data.user;
  }

  async refreshAccessToken(): Promise<string | null> {
    if (this.refreshPromise) return this.refreshPromise;
    const rt = this.refreshToken();
    if (!rt) {
      this.clearSession();
      return null;
    }
    this.refreshPromise = (async () => {
      try {
        const res = await firstValueFrom(
          this.api.post<{ accessToken: string; refreshToken: string }>('/auth/refresh', {
            refreshToken: rt,
          })
        );
        localStorage.setItem(TOKEN_KEY, res.data.accessToken);
        localStorage.setItem(REFRESH_KEY, res.data.refreshToken);
        this.accessToken.set(res.data.accessToken);
        this.refreshToken.set(res.data.refreshToken);
        return res.data.accessToken;
      } catch {
        this.clearSession();
        return null;
      } finally {
        this.refreshPromise = null;
      }
    })();
    return this.refreshPromise;
  }

  async logout(): Promise<void> {
    try {
      await firstValueFrom(
        this.api.post('/auth/logout', { refreshToken: this.refreshToken() })
      );
    } catch {
      // ignore network error during logout
    } finally {
      this.clearSession();
      await this.router.navigateByUrl('/login');
    }
  }

  private setSession(payload: AuthResponse): void {
    localStorage.setItem(TOKEN_KEY, payload.accessToken);
    localStorage.setItem(REFRESH_KEY, payload.refreshToken);
    this.accessToken.set(payload.accessToken);
    this.refreshToken.set(payload.refreshToken);
    this.currentUser.set(payload.user);
  }

  clearSession(): void {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(REFRESH_KEY);
    this.accessToken.set(null);
    this.refreshToken.set(null);
    this.currentUser.set(null);
  }
}
