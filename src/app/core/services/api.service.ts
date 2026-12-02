import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiEnvelope } from '../models/api.models';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = environment.apiUrl;

  get<T>(path: string, query?: Record<string, string | number | boolean | undefined>): Observable<ApiEnvelope<T>> {
    let params = new HttpParams();
    if (query) {
      for (const [k, v] of Object.entries(query)) {
        if (v !== undefined && v !== null && v !== '') {
          params = params.set(k, String(v));
        }
      }
    }
    return this.http.get<ApiEnvelope<T>>(`${this.baseUrl}${path}`, { params, withCredentials: true });
  }

  post<T>(path: string, body: unknown = {}): Observable<ApiEnvelope<T>> {
    return this.http.post<ApiEnvelope<T>>(`${this.baseUrl}${path}`, body, { withCredentials: true });
  }

  patch<T>(path: string, body: unknown = {}): Observable<ApiEnvelope<T>> {
    return this.http.patch<ApiEnvelope<T>>(`${this.baseUrl}${path}`, body, { withCredentials: true });
  }

  put<T>(path: string, body: unknown = {}): Observable<ApiEnvelope<T>> {
    return this.http.put<ApiEnvelope<T>>(`${this.baseUrl}${path}`, body, { withCredentials: true });
  }

  delete<T>(path: string): Observable<ApiEnvelope<T>> {
    return this.http.delete<ApiEnvelope<T>>(`${this.baseUrl}${path}`, { withCredentials: true });
  }

  upload<T>(path: string, file: File): Observable<ApiEnvelope<T>> {
    const form = new FormData();
    form.append('file', file);
    return this.http.post<ApiEnvelope<T>>(`${this.baseUrl}${path}`, form, { withCredentials: true });
  }

  downloadBlob(path: string): Observable<Blob> {
    return this.http.get(`${this.baseUrl}${path}`, {
      responseType: 'blob',
      withCredentials: true,
    });
  }

  resolveAssetUrl(url: string | null | undefined): string {
    if (!url) return '';
    if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('data:')) {
      return url;
    }
    const base = environment.assetBaseUrl || this.baseUrl.replace(/\/api\/v1\/?$/, '');
    return `${base}${url.startsWith('/') ? '' : '/'}${url}`;
  }
}
