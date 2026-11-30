'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { useAppStore } from '@/store/use-app-store';
import { ShieldCheck, Sparkles, UserPlus, LogIn, AlertCircle } from 'lucide-react';
import { getApiBaseUrl, isMockMode } from '@/services/portalService';

export function AuthModal() {
  const router = useRouter();
  const { activeModal, setActiveModal, loginAsFirstTime, loginAsReturning } =
    useAppStore();

  const [mode, setMode] = React.useState<'signin' | 'signup'>('signin');

  // Sign In State
  const [identifier, setIdentifier] = React.useState('');
  const [password, setPassword] = React.useState('');

  // Sign Up State
  const [signupFullName, setSignupFullName] = React.useState('');
  const [signupEmail, setSignupEmail] = React.useState('');
  const [signupCnic, setSignupCnic] = React.useState('');
  const [signupPhone, setSignupPhone] = React.useState('');
  const [signupPassword, setSignupPassword] = React.useState('');
  const [signupConfirmPassword, setSignupConfirmPassword] = React.useState('');
  const [signupTerms, setSignupTerms] = React.useState(true);

  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(null);

  const isOpen = activeModal === 'login';

  const handleManualLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMessage(null);

    // If running in live mode, attempt backend student login
    if (!isMockMode()) {
      try {
        const res = await fetch(`${getApiBaseUrl()}/student/auth/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            username: identifier,
            email: identifier.includes('@') ? identifier : undefined,
            cnic: !identifier.includes('@') ? identifier : undefined,
            password,
          }),
        });

        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          throw new Error(json.message || 'Authentication failed. Please verify credentials.');
        }

        if (json.data?.token?.access_token) {
          localStorage.setItem('hec_student_token', json.data.token.access_token);
        }
        if (json.data?.student?.id) {
          localStorage.setItem('hec_student_id', String(json.data.student.id));
        }
        if (json.data?.student?.email) {
          localStorage.setItem('hec_student_email', String(json.data.student.email));
        }
        if (json.data?.student?.cnic) {
          localStorage.setItem('hec_student_cnic', String(json.data.student.cnic));
        }
        if (json.data?.student?.email_verified !== undefined) {
          localStorage.setItem('hec_student_email_verified', String(json.data.student.email_verified));
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Invalid credentials';
        setErrorMessage(msg);
        setIsSubmitting(false);
        return;
      }
    }

    await loginAsReturning();
    router.push('/dashboard');
    setIsSubmitting(false);
    setActiveModal(null);
  };

  const handleSignupSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    if (signupPassword !== signupConfirmPassword) {
      setErrorMessage('Passwords do not match. Please retype password.');
      setIsSubmitting(false);
      return;
    }

    if (signupPassword.length < 8) {
      setErrorMessage('Password must be at least 8 characters long.');
      setIsSubmitting(false);
      return;
    }

    if (!signupTerms) {
      setErrorMessage('Please accept the HEC Terms and Privacy Conditions.');
      setIsSubmitting(false);
      return;
    }

    try {
      if (!isMockMode()) {
        const res = await fetch(`${getApiBaseUrl()}/student/auth/signup`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            full_name: signupFullName,
            email: signupEmail,
            identity_number: signupCnic,
            identity_type: 'CNIC',
            phone_number: signupPhone || undefined,
            password: signupPassword,
            password_confirmation: signupConfirmPassword,
            terms_agreed: true,
          }),
        });

        const json = await res.json().catch(() => ({}));
        if (!res.ok) {
          const detailErr = json.errors ? Object.values(json.errors).flat().join(', ') : json.message;
          throw new Error(detailErr || 'Student registration failed.');
        }
      }

      setSuccessMessage('Student registration successful! You can now sign in.');
      setIdentifier(signupCnic || signupEmail);
      setPassword(signupPassword);
      setMode('signin');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Registration failed';
      setErrorMessage(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => !open && setActiveModal(null)}
    >
      <DialogContent className="bg-card border-border sm:max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader className="space-y-2 text-left">
          <div className="bg-primary/10 text-primary mb-1 flex size-10 items-center justify-center rounded-lg">
            <ShieldCheck className="size-6" />
          </div>
          <DialogTitle className="text-xl font-bold tracking-tight">
            {mode === 'signin' ? 'Sign in to HEC E-Portal' : 'Register New Student Account'}
          </DialogTitle>
          <DialogDescription className="text-muted-foreground text-sm">
            {mode === 'signin'
              ? 'Access your degree attestation files, PQR accreditations, and 1-Link PSID billing records.'
              : 'Create your student applicant account in the HEC verification registry to initiate attestation.'}
          </DialogDescription>
        </DialogHeader>

        {/* Mode Switcher Tabs */}
        <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted/60 p-1 text-xs font-semibold">
          <button
            type="button"
            onClick={() => {
              setMode('signin');
              setErrorMessage(null);
            }}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 transition-all ${
              mode === 'signin'
                ? 'bg-background text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <LogIn className="size-3.5" />
            <span>Sign In</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('signup');
              setErrorMessage(null);
            }}
            className={`flex items-center justify-center gap-1.5 rounded-lg py-1.5 transition-all ${
              mode === 'signup'
                ? 'bg-background text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            <UserPlus className="size-3.5" />
            <span>New Student Signup</span>
          </button>
        </div>

        {/* Alerts */}
        {errorMessage && (
          <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 p-2.5 text-xs text-red-700">
            <AlertCircle className="size-4 shrink-0 mt-0.5 text-red-600" />
            <span>{errorMessage}</span>
          </div>
        )}

        {successMessage && (
          <div className="flex items-start gap-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-700">
            <ShieldCheck className="size-4 shrink-0 mt-0.5 text-emerald-600" />
            <span>{successMessage}</span>
          </div>
        )}

        {/* 1. SIGN IN FORM */}
        {mode === 'signin' ? (
          <form onSubmit={handleManualLogin} className="space-y-4 pt-1">
            <div className="space-y-1.5">
              <Label htmlFor="identifier-input" className="text-xs font-medium">
                National ID (CNIC / NICOP) or Email
              </Label>
              <Input
                id="identifier-input"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="35202-1234567-1 or student@example.com"
                required
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <Label htmlFor="password-input" className="font-medium">
                  Password
                </Label>
                <a
                  href="#forgot"
                  className="text-primary font-medium hover:underline"
                >
                  Forgot password?
                </a>
              </div>
              <Input
                id="password-input"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
              />
            </div>

            <Button
              type="submit"
              disabled={isSubmitting}
              className="w-full font-semibold"
            >
              {isSubmitting ? 'Authenticating...' : 'Sign In'}
            </Button>

            <p className="text-muted-foreground text-center text-[11px]">
              Don&apos;t have an account?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('signup');
                  setErrorMessage(null);
                }}
                className="text-primary font-semibold hover:underline"
              >
                Register as New Student
              </button>
            </p>
          </form>
        ) : (
          /* 2. SIGN UP FORM */
          <form onSubmit={handleSignupSubmit} className="space-y-3 pt-1">
            <div className="space-y-1">
              <Label htmlFor="signup-name" className="text-xs font-medium">
                Full Name (as on CNIC / Matric)
              </Label>
              <Input
                id="signup-name"
                value={signupFullName}
                onChange={(e) => setSignupFullName(e.target.value)}
                placeholder="e.g. Muhammad Ali Khan"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label htmlFor="signup-email" className="text-xs font-medium">
                  Email Address
                </Label>
                <Input
                  id="signup-email"
                  type="email"
                  value={signupEmail}
                  onChange={(e) => setSignupEmail(e.target.value)}
                  placeholder="name@example.com"
                  required
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="signup-cnic" className="text-xs font-medium">
                  CNIC / NICOP
                </Label>
                <Input
                  id="signup-cnic"
                  value={signupCnic}
                  onChange={(e) => setSignupCnic(e.target.value)}
                  placeholder="35202-1234567-1"
                  required
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="signup-phone" className="text-xs font-medium">
                Mobile Number (Optional)
              </Label>
              <Input
                id="signup-phone"
                value={signupPhone}
                onChange={(e) => setSignupPhone(e.target.value)}
                placeholder="+92 300 1234567"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <Label htmlFor="signup-password" className="text-xs font-medium">
                  Password
                </Label>
                <Input
                  id="signup-password"
                  type="password"
                  value={signupPassword}
                  onChange={(e) => setSignupPassword(e.target.value)}
                  placeholder="Min 8 characters"
                  required
                />
              </div>

              <div className="space-y-1">
                <Label htmlFor="signup-confirm" className="text-xs font-medium">
                  Confirm Password
                </Label>
                <Input
                  id="signup-confirm"
                  type="password"
                  value={signupConfirmPassword}
                  onChange={(e) => setSignupConfirmPassword(e.target.value)}
                  placeholder="Repeat password"
                  required
                />
              </div>
            </div>

            <div className="flex items-center gap-2 pt-1">
              <Checkbox
                id="terms"
                checked={signupTerms}
                onCheckedChange={(c) => setSignupTerms(Boolean(c))}
              />
              <Label htmlFor="terms" className="text-[11px] text-muted-foreground font-normal leading-tight">
                I agree to the HEC Student Terms of Service & Privacy Guidelines.
              </Label>
            </div>

            <Button
              type="submit"
              disabled={isSubmitting}
              className="w-full font-semibold mt-2"
            >
              {isSubmitting ? 'Creating Student Account...' : 'Complete Registration'}
            </Button>

            <p className="text-muted-foreground text-center text-[11px]">
              Already registered?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setErrorMessage(null);
                }}
                className="text-primary font-semibold hover:underline"
              >
                Sign In
              </button>
            </p>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
