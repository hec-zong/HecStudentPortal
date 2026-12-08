'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { useAppStore } from '@/store/use-app-store';
import { initiateKeycloakLogin } from '@/lib/keycloak';
import { ShieldCheck } from 'lucide-react';

export function AuthModal() {
  const router = useRouter();
  const { activeModal, setActiveModal } = useAppStore();
  const [error, setError] = React.useState<string | null>(null);
  const started = React.useRef(false);
  const isOpen = activeModal === 'login';
  const signIn = React.useCallback(async (register = false) => {
    try {
      await initiateKeycloakLogin({
        callbackUrl: '/dashboard',
        action: register ? 'register' : undefined,
      });
    } catch (reason: unknown) {
      setError(
        reason instanceof Error ? reason.message : 'Unable to open Keycloak.'
      );
    }
  }, []);
  React.useEffect(() => {
    if (!isOpen) {
      started.current = false;
      return;
    }
    if (!started.current) {
      started.current = true;
      void signIn();
    }
  }, [isOpen, signIn]);
  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => !open && setActiveModal(null)}
    >
      <DialogContent className="bg-card border-border sm:max-w-md">
        <DialogHeader>
          <ShieldCheck className="text-primary size-8" />
          <DialogTitle>Sign in to HEC E-Portal</DialogTitle>
          <DialogDescription>
            Sign in or register securely on the Keycloak page. Your credentials
            are entered there.
          </DialogDescription>
        </DialogHeader>
        {error && (
          <p role="alert" className="text-destructive text-sm">
            {error}
          </p>
        )}
        <Button onClick={() => void signIn()}>Continue to Keycloak</Button>
        <Button
          variant="outline"
          onClick={() => {
            setActiveModal(null);
            router.push('/signup');
          }}
        >
          Create student account
        </Button>
      </DialogContent>
    </Dialog>
  );
}
