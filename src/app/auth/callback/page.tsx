'use client';

import * as React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2, ShieldCheck, AlertCircle, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { exchangeKeycloakCodeForToken, getPKCECodeVerifier } from '@/lib/keycloak';
import { getApiBaseUrl } from '@/services/portalService';
import { useAppStore } from '@/store/use-app-store';

function AuthCallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { loginAsReturning } = useAppStore();

  const code = searchParams.get('code');
  const errorParam = searchParams.get('error');
  const errorDesc = searchParams.get('error_description');
  const state = searchParams.get('state');

  const [statusMessage, setStatusMessage] = React.useState('Verifying credentials with Keycloak IAM...');
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  // Prevent double execution in React StrictMode
  const authProcessingRef = React.useRef(false);

  React.useEffect(() => {
    // 0. If user already has an active session (e.g. from page reload or first React mount)
    if (typeof window !== 'undefined') {
      const existingToken = localStorage.getItem('hec_student_token');
      if (existingToken) {
        loginAsReturning().catch(() => {});
        router.replace('/dashboard');
        return;
      }
    }

    if (authProcessingRef.current) return;
    authProcessingRef.current = true;

    async function handleAuth() {
      if (errorParam) {
        setErrorMessage(errorDesc || errorParam || 'Keycloak authentication failed.');
        return;
      }

      if (!code) {
        setErrorMessage('No authorization code received from Keycloak.');
        return;
      }

      try {
        // 1. Retrieve code_verifier from helper (sessionStorage, localStorage, or cookie)
        const verifier = getPKCECodeVerifier();

        if (!verifier) {
          throw new Error(
            'PKCE code verifier is missing. Please return to the login page and try signing in again.'
          );
        }

        setStatusMessage('Exchanging authorization code for Keycloak token...');
        const tokenRes = await exchangeKeycloakCodeForToken({
          code,
          codeVerifier: verifier,
        });

        if (!tokenRes.success || !tokenRes.tokens?.access_token) {
          if (typeof window !== 'undefined') {
            const tokenSaved = localStorage.getItem('hec_student_token');
            if (tokenSaved) {
              await loginAsReturning();
              router.replace('/dashboard');
              return;
            }
          }

          throw new Error(tokenRes.error || 'Failed to exchange authorization code for token.');
        }

        const accessToken = tokenRes.tokens.access_token;
        const refreshToken = tokenRes.tokens.refresh_token;

        setStatusMessage('Syncing student profile with HEC backend...');

        // 2. Pass Keycloak access token to Laravel backend
        const backendRes = await fetch(`${getApiBaseUrl()}/student/auth/login`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({
            access_token: accessToken,
          }),
        });

        const backendData = await backendRes.json().catch(() => ({}));

        if (!backendRes.ok || !backendData.success) {
          throw new Error(backendData.message || 'HEC Backend failed to validate Keycloak token.');
        }

        // 3. Save tokens and student profile to localStorage & cookies
        if (typeof window !== 'undefined') {
          localStorage.setItem('hec_student_token', accessToken);
          if (refreshToken) {
            localStorage.setItem('hec_student_refresh_token', refreshToken);
          }
          if (backendData.data?.student?.id) {
            localStorage.setItem('hec_student_id', String(backendData.data.student.id));
          }
          if (backendData.data?.student?.email) {
            localStorage.setItem('hec_student_email', String(backendData.data.student.email));
          }
          if (backendData.data?.student?.cnic) {
            localStorage.setItem('hec_student_cnic', String(backendData.data.student.cnic));
          }
          if (backendData.data?.student?.email_verified !== undefined) {
            localStorage.setItem('hec_student_email_verified', String(backendData.data.student.email_verified));
          }

          // Cookie for middleware/SSR
          const maxAge = tokenRes.tokens.expires_in || 3600;
          document.cookie = `hec_student_token=${encodeURIComponent(accessToken)}; path=/; max-age=${maxAge}; SameSite=Lax`;
          document.cookie = `KEYCLOAK_TOKEN=${encodeURIComponent(accessToken)}; path=/; max-age=${maxAge}; SameSite=Lax`;
        }

        await loginAsReturning();

        // Determine destination
        let returnUrl = '/dashboard';
        if (state) {
          try {
            const decoded = decodeURIComponent(state);
            if (decoded.startsWith('/') && !decoded.startsWith('//') && !decoded.startsWith('/login') && !decoded.startsWith('/auth')) {
              returnUrl = decoded;
            }
          } catch {
            // ignore
          }
        }

        // Clean up PKCE verifier
        try {
          sessionStorage.removeItem('kc_code_verifier');
          localStorage.removeItem('kc_code_verifier');
        } catch {
          // ignore
        }
        document.cookie = 'kc_code_verifier=; path=/; max-age=0; SameSite=Lax';

        router.replace(returnUrl);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Authentication failed';
        setErrorMessage(msg);
      }
    }

    handleAuth();
  }, [code, errorParam, errorDesc, state, router, loginAsReturning]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-900 px-4 py-12 text-white">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-white/5 p-8 backdrop-blur-xl shadow-2xl text-center">
        <div className="mx-auto mb-6 flex size-14 items-center justify-center rounded-2xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-400">
          <ShieldCheck className="size-8" />
        </div>

        {errorMessage ? (
          <div className="space-y-4">
            <div className="flex items-center justify-center gap-2 text-rose-400">
              <AlertCircle className="size-5" />
              <h2 className="text-lg font-bold">Authentication Error</h2>
            </div>
            <p className="text-sm text-slate-300 bg-rose-500/10 border border-rose-500/20 rounded-xl p-3 text-left font-mono text-xs break-all">
              {errorMessage}
            </p>
            <Button
              onClick={() => router.push('/login')}
              variant="outline"
              className="w-full border-white/20 text-white hover:bg-white/10 mt-4"
            >
              <ArrowLeft className="mr-2 size-4" /> Return to Login
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <Loader2 className="mx-auto size-8 animate-spin text-emerald-400" />
            <h2 className="text-lg font-semibold tracking-tight">Signing you in</h2>
            <p className="text-xs text-slate-400">{statusMessage}</p>
          </div>
        )}
      </div>
    </div>
  );
}

export default function AuthCallbackPage() {
  return (
    <React.Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-900 text-white">
          <Loader2 className="size-8 animate-spin text-emerald-400" />
        </div>
      }
    >
      <AuthCallbackContent />
    </React.Suspense>
  );
}
