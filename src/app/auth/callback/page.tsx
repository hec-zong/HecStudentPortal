'use client';

import * as React from 'react';
import {
  expireSession,
  getPortalToken,
  isPortalTokenValid,
} from '@/lib/portal-session';
import { useRouter, useSearchParams } from 'next/navigation';
import { Loader2, ShieldCheck, AlertCircle, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  exchangeKeycloakCodeForToken,
  getPKCECodeVerifier,
  isJwtExpired,
  parseJwtPayload,
} from '@/lib/keycloak';
import { useAppStore } from '@/store/use-app-store';

function AuthCallbackContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { loginAsReturning } = useAppStore();

  const code = searchParams.get('code');
  const errorParam = searchParams.get('error');
  const errorDesc = searchParams.get('error_description');
  const state = searchParams.get('state');

  const [statusMessage, setStatusMessage] = React.useState(
    'Verifying credentials with Keycloak IAM...'
  );
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  // Prevent double execution in React StrictMode
  const authProcessingRef = React.useRef(false);

  React.useEffect(() => {
    if (authProcessingRef.current) return;
    authProcessingRef.current = true;

    async function handleAuth() {
      if (errorParam) {
        setErrorMessage(
          errorDesc || errorParam || 'Keycloak authentication failed.'
        );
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
          state,
        });

        if (!tokenRes.success || !tokenRes.tokens?.access_token) {
          throw new Error(tokenRes.error || 'Keycloak token exchange failed.');
        }

        const accessToken = tokenRes.tokens.access_token;
        if (!isPortalTokenValid(accessToken)) {
          expireSession();
          throw new Error(
            'Keycloak returned an expired or invalid access token.'
          );
        }

        setStatusMessage(
          'Establishing student session from Keycloak claims...'
        );

        const claims = parseJwtPayload(accessToken);

        // Save tokens and student profile to localStorage, sessionStorage, & cookies
        if (typeof window !== 'undefined') {
          localStorage.setItem('hec_student_token', accessToken);
          if (claims?.sub) {
            localStorage.setItem('hec_student_id', String(claims.sub));
          }
          if (claims?.email) {
            localStorage.setItem('hec_student_email', String(claims.email));
          }
          if (claims?.email_verified !== undefined) {
            localStorage.setItem(
              'hec_student_email_verified',
              String(claims.email_verified)
            );
          }
          if (tokenRes.tokens.refresh_token) {
            sessionStorage.setItem(
              'kc_student_refresh_token',
              tokenRes.tokens.refresh_token
            );
          }
          if (tokenRes.tokens.id_token) {
            sessionStorage.setItem(
              'kc_student_id_token',
              tokenRes.tokens.id_token
            );
          }

          // Cookie for middleware/SSR
          const maxAge = tokenRes.tokens.expires_in || 3600;
          document.cookie = `hec_student_token=${encodeURIComponent(accessToken)}; path=/; max-age=${maxAge}; SameSite=Lax`;
        }

        await loginAsReturning();
        if (!isPortalTokenValid(getPortalToken())) return;

        const returnUrl = tokenRes.returnUrl || '/dashboard';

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
        const msg =
          err instanceof Error ? err.message : 'Authentication failed';
        setErrorMessage(msg);
      }
    }

    handleAuth();
  }, [code, errorParam, errorDesc, state, router, loginAsReturning]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-900 px-4 py-12 text-white">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-white/5 p-8 text-center shadow-2xl backdrop-blur-xl">
        <div className="mx-auto mb-6 flex size-14 items-center justify-center rounded-2xl border border-emerald-500/20 bg-emerald-500/10 text-emerald-400">
          <ShieldCheck className="size-8" />
        </div>

        {errorMessage ? (
          <div className="space-y-4">
            <div className="flex items-center justify-center gap-2 text-rose-400">
              <AlertCircle className="size-5" />
              <h2 className="text-lg font-bold">Authentication Error</h2>
            </div>
            <p className="rounded-xl border border-rose-500/20 bg-rose-500/10 p-3 text-left font-mono text-sm text-xs break-all text-slate-300">
              {errorMessage}
            </p>
            <Button
              onClick={() => router.push('/login')}
              variant="outline"
              className="mt-4 w-full border-white/20 text-white hover:bg-white/10"
            >
              <ArrowLeft className="mr-2 size-4" /> Return to Login
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <Loader2 className="mx-auto size-8 animate-spin text-emerald-400" />
            <h2 className="text-lg font-semibold tracking-tight">
              Signing you in
            </h2>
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
