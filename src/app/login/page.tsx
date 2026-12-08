'use client';

import * as React from 'react';
import { useSearchParams } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { initiateKeycloakLogin } from '@/lib/keycloak';

function LoginContent() {
  const params = useSearchParams();
  const queryError = params.get('error');
  const loggedOut = params.get('logged_out') === '1';
  const verified = params.get('verified') === '1';
  const callbackUrl = params.get('callbackUrl') || '/dashboard';
  const register = params.get('register') === 'true';
  const [error, setError] = React.useState<string | null>(queryError);
  const started = React.useRef(false);
  const signIn = React.useCallback(
    async (registration = false) => {
      try {
        if (registration) {
          window.location.assign('/signup');
          return;
        }
        await initiateKeycloakLogin({
          callbackUrl,
          action: registration ? 'register' : undefined,
        });
      } catch (reason: unknown) {
        setError(
          reason instanceof Error ? reason.message : 'Unable to open Keycloak.'
        );
      }
    },
    [callbackUrl]
  );
  React.useEffect(() => {
    if (!queryError && !loggedOut && !verified && !started.current) {
      started.current = true;
      void signIn(register);
    }
  }, [queryError, loggedOut, verified, register, signIn]);
  return (
    <>
      <Navbar />
      <main className="bg-background flex min-h-[70vh] items-center justify-center px-4 py-12">
        <Card className="w-full max-w-md">
          <CardHeader>
            <ShieldCheck className="text-primary size-10" />
            <CardTitle>HEC Student Sign In</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-muted-foreground text-sm">
              Continue to Keycloak to sign in or register. You will return to
              your dashboard after signing in.
            </p>
            {verified && (
              <p
                role="status"
                className="rounded-md bg-emerald-50 p-3 text-sm font-semibold text-emerald-800"
              >
                Email verified successfully. Your student account is activated.
                Please sign in.
              </p>
            )}
            {error && (
              <p role="alert" className="text-destructive text-sm">
                {error}
              </p>
            )}
            <Button className="w-full" onClick={() => void signIn()}>
              Continue to Keycloak
            </Button>
            <Button
              className="w-full"
              variant="outline"
              onClick={() => void signIn(true)}
            >
              Create student account
            </Button>
          </CardContent>
        </Card>
      </main>
      <Footer />
    </>
  );
}
export default function LoginPage() {
  return (
    <React.Suspense fallback={<p>Opening secure sign-in...</p>}>
      <LoginContent />
    </React.Suspense>
  );
}
