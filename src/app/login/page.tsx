'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import {
  ShieldCheck,
  GraduationCap,
  LogIn,
  UserPlus,
  AlertCircle,
  CheckCircle2,
  Mail,
  ArrowRight,
  RefreshCw,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Navbar } from '@/components/layout/Navbar';
import { Footer } from '@/components/layout/Footer';
import { useAppStore } from '@/store/use-app-store';
import { getApiBaseUrl, isMockMode } from '@/services/portalService';
import { initiateKeycloakLogin } from '@/lib/keycloak';

function LoginFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();

  const isVerifiedParam = searchParams.get('verified') === '1';
  const emailParam = searchParams.get('email') || '';
  const errorParam = searchParams.get('error') || '';

  const { loginAsReturning } = useAppStore();

  const [mode, setMode] = React.useState<'signin' | 'signup'>('signin');

  // Sign In State
  const [identifier, setIdentifier] = React.useState(emailParam);
  const [password, setPassword] = React.useState('');

  // Sign Up State
  const [signupFullName, setSignupFullName] = React.useState('');
  const [signupEmail, setSignupEmail] = React.useState('');
  const [signupCnic, setSignupCnic] = React.useState('');
  const [signupPhone, setSignupPhone] = React.useState('');
  const [signupPassword, setSignupPassword] = React.useState('');
  const [signupConfirmPassword, setSignupConfirmPassword] = React.useState('');
  const [signupTerms, setSignupTerms] = React.useState(true);

  // Status State
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(errorParam || null);
  const [successMessage, setSuccessMessage] = React.useState<string | null>(
    isVerifiedParam
      ? 'Email verified successfully! Your account is now active. Please sign in below.'
      : null
  );

  // Resend Verification State
  const [isResending, setIsResending] = React.useState(false);
  const [resendStatus, setResendStatus] = React.useState<string | null>(null);

  // Keycloak SSO Redirect State
  const [isKeycloakRedirecting, setIsKeycloakRedirecting] = React.useState(false);

  const handleKeycloakSSO = async () => {
    setIsKeycloakRedirecting(true);
    setErrorMessage(null);
    try {
      await initiateKeycloakLogin({ callbackUrl: '/dashboard' });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to redirect to Keycloak SSO';
      setErrorMessage(msg);
      setIsKeycloakRedirecting(false);
    }
  };

  // Update identifier if query param changes
  React.useEffect(() => {
    if (emailParam && !identifier) {
      setIdentifier(emailParam);
    }
    if (errorParam) {
      setErrorMessage(errorParam);
    }
    if (isVerifiedParam) {
      setSuccessMessage('Email verified successfully! Your account is now active. Please sign in below.');
      if (typeof window !== 'undefined') {
        localStorage.setItem('hec_student_email_verified', 'true');
      }
    }
  }, [emailParam, errorParam, isVerifiedParam]);

  const handleManualLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setErrorMessage(null);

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

      setSuccessMessage('Student registration successful! A verification email has been sent. Please check your inbox to activate your account.');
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

  const handleResendVerification = async () => {
    const targetEmail = identifier.includes('@') ? identifier : signupEmail;
    if (!targetEmail) {
      setErrorMessage('Please enter your email address in the field above to resend the verification link.');
      return;
    }

    setIsResending(true);
    setResendStatus(null);
    try {
      const res = await fetch(`${getApiBaseUrl()}/student/auth/resend-verification`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: targetEmail }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok) {
        setResendStatus('Verification link dispatched! Please check your inbox.');
        setErrorMessage(null);
      } else {
        setErrorMessage(data.message || 'Failed to resend verification email.');
      }
    } catch {
      setErrorMessage('Network error while resending verification email.');
    } finally {
      setIsResending(false);
    }
  };

  return (
    <div className="mx-auto w-full max-w-lg rounded-2xl border border-[#e5e5e5] bg-white p-6 shadow-xl sm:p-8">
      {/* Header crest */}
      <div className="mb-6 flex flex-col items-center text-center">
        <div className="mb-3 flex size-14 items-center justify-center rounded-2xl bg-[#13c2b6] text-black shadow-md">
          <GraduationCap className="size-8 text-black" />
        </div>
        <h1 className="font-heading text-2xl font-bold tracking-tight text-black">
          {mode === 'signin' ? 'Sign in to HEC E-Portal' : 'Register New Student Account'}
        </h1>
        <p className="mt-1 text-xs text-[#666666]">
          Higher Education Commission Pakistan • Official Attestation Registry
        </p>
      </div>

      {/* Prominent Verification Success Alert Banner */}
      {successMessage && (
        <div className="mb-5 flex items-start gap-3 rounded-xl border border-emerald-300 bg-emerald-50 p-4 text-emerald-900 shadow-xs">
          <CheckCircle2 className="mt-0.5 size-5 shrink-0 text-emerald-600" />
          <div className="text-xs">
            <p className="font-bold">{successMessage}</p>
            {isVerifiedParam && (
              <p className="mt-1 text-emerald-700">
                You can now sign in using your credentials to access your dashboard.
              </p>
            )}
          </div>
        </div>
      )}

      {/* Prominent Verification Error Alert Banner */}
      {errorMessage && (
        <div className="mb-5 rounded-xl border border-red-300 bg-red-50 p-4 text-red-900 shadow-xs">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 size-5 shrink-0 text-red-600" />
            <div className="flex-1 text-xs">
              <p className="font-bold">{errorMessage}</p>
              <p className="mt-1 text-red-700">
                If your link has expired, you can request a new verification link below.
              </p>
            </div>
          </div>
          <div className="mt-3 flex items-center justify-between border-t border-red-200/80 pt-3">
            <span className="text-[11px] text-red-800">
              Need a new activation link?
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleResendVerification}
              disabled={isResending}
              className="h-7 border-red-300 bg-white text-xs font-semibold text-red-800 hover:bg-red-100"
            >
              {isResending ? (
                <>
                  <RefreshCw className="mr-1 size-3 animate-spin" />
                  Sending...
                </>
              ) : (
                <>
                  <Mail className="mr-1 size-3" />
                  Resend Link
                </>
              )}
            </Button>
          </div>
        </div>
      )}

      {/* Resend Status feedback */}
      {resendStatus && (
        <div className="mb-5 flex items-center gap-2 rounded-xl border border-blue-200 bg-blue-50 p-3 text-xs text-blue-800">
          <CheckCircle2 className="size-4 shrink-0 text-blue-600" />
          <span className="font-medium">{resendStatus}</span>
        </div>
      )}

      {/* Mode Switcher Tabs */}
      <div className="mb-6 grid grid-cols-2 gap-1 rounded-xl bg-[#f6fbfe] p-1 text-xs font-semibold border border-[#e5e5e5]">
        <button
          type="button"
          onClick={() => {
            setMode('signin');
            setErrorMessage(null);
          }}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-2 transition-all ${
            mode === 'signin'
              ? 'bg-white text-black shadow-xs font-bold'
              : 'text-[#666666] hover:text-black'
          }`}
        >
          <LogIn className="size-4 text-[#13c2b6]" />
          <span>Sign In</span>
        </button>
        <button
          type="button"
          onClick={() => {
            setMode('signup');
            setErrorMessage(null);
          }}
          className={`flex items-center justify-center gap-1.5 rounded-lg py-2 transition-all ${
            mode === 'signup'
              ? 'bg-white text-black shadow-xs font-bold'
              : 'text-[#666666] hover:text-black'
          }`}
        >
          <UserPlus className="size-4 text-[#13c2b6]" />
          <span>New Student Signup</span>
        </button>
      </div>

      {/* SIGN IN FORM */}
      {mode === 'signin' ? (
        <div className="space-y-4">
          {/* Keycloak Hosted SSO Button */}
          <div className="space-y-3 pb-1">
            <Button
              type="button"
              onClick={handleKeycloakSSO}
              disabled={isKeycloakRedirecting}
              className="w-full h-11 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 text-white font-semibold text-sm shadow-md flex items-center justify-center gap-2 rounded-xl transition-all"
            >
              {isKeycloakRedirecting ? (
                <>
                  <RefreshCw className="size-4 animate-spin" />
                  Redirecting to Keycloak SSO...
                </>
              ) : (
                <>
                  <ShieldCheck className="size-5" />
                  Sign In with Keycloak IAM (Official SSO)
                </>
              )}
            </Button>
            <div className="relative flex items-center justify-center pt-2 pb-1">
              <div className="w-full border-t border-slate-200" />
              <span className="bg-white px-2 text-[10px] font-semibold tracking-wider text-slate-400 uppercase absolute">
                Or enter credentials below
              </span>
            </div>
          </div>

          <form onSubmit={handleManualLogin} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="login-identifier" className="text-xs font-semibold text-black">
              National ID (CNIC / NICOP) or Email Address
            </Label>
            <Input
              id="login-identifier"
              value={identifier}
              onChange={(e) => setIdentifier(e.target.value)}
              placeholder="35202-1234567-1 or student@example.com"
              required
              className="h-10 text-sm"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <Label htmlFor="login-password" className="font-semibold text-black">
                Password
              </Label>
              <button
                type="button"
                onClick={handleResendVerification}
                className="text-xs font-medium text-[#13c2b6] hover:underline"
              >
                Resend activation email?
              </button>
            </div>
            <Input
              id="login-password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your account password"
              required
              className="h-10 text-sm"
            />
          </div>

          <Button
            type="submit"
            disabled={isSubmitting}
            className="w-full h-11 bg-[#13c2b6] text-black font-bold hover:bg-[#13c2b6]/90 shadow-sm text-sm"
          >
            {isSubmitting ? (
              <span className="flex items-center gap-2">
                <RefreshCw className="size-4 animate-spin" />
                Authenticating...
              </span>
            ) : (
              <span className="flex items-center gap-2">
                <LogIn className="size-4" />
                Sign In to Portal
              </span>
            )}
          </Button>

          <div className="pt-2 text-center text-xs text-[#666666]">
            Don&apos;t have an account?{' '}
            <button
              type="button"
              onClick={() => {
                setMode('signup');
                setErrorMessage(null);
              }}
              className="font-bold text-black hover:text-[#13c2b6] hover:underline"
            >
              Register as New Student
            </button>
          </div>
        </form>
        </div>
      ) : (
        /* SIGN UP FORM */
        <form onSubmit={handleSignupSubmit} className="space-y-3.5">
          <div className="space-y-1">
            <Label htmlFor="signup-name" className="text-xs font-semibold text-black">
              Full Name (as on CNIC / Matric Certificate)
            </Label>
            <Input
              id="signup-name"
              value={signupFullName}
              onChange={(e) => setSignupFullName(e.target.value)}
              placeholder="e.g. Muhammad Ali Khan"
              required
              className="h-9 text-xs"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="signup-email" className="text-xs font-semibold text-black">
                Email Address
              </Label>
              <Input
                id="signup-email"
                type="email"
                value={signupEmail}
                onChange={(e) => setSignupEmail(e.target.value)}
                placeholder="name@example.com"
                required
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="signup-cnic" className="text-xs font-semibold text-black">
                CNIC / NICOP
              </Label>
              <Input
                id="signup-cnic"
                value={signupCnic}
                onChange={(e) => setSignupCnic(e.target.value)}
                placeholder="35202-1234567-1"
                required
                className="h-9 text-xs"
              />
            </div>
          </div>

          <div className="space-y-1">
            <Label htmlFor="signup-phone" className="text-xs font-semibold text-black">
              Mobile Number (Optional)
            </Label>
            <Input
              id="signup-phone"
              value={signupPhone}
              onChange={(e) => setSignupPhone(e.target.value)}
              placeholder="+92 300 1234567"
              className="h-9 text-xs"
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <Label htmlFor="signup-password" className="text-xs font-semibold text-black">
                Password
              </Label>
              <Input
                id="signup-password"
                type="password"
                value={signupPassword}
                onChange={(e) => setSignupPassword(e.target.value)}
                placeholder="Min 8 characters"
                required
                className="h-9 text-xs"
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="signup-confirm" className="text-xs font-semibold text-black">
                Confirm Password
              </Label>
              <Input
                id="signup-confirm"
                type="password"
                value={signupConfirmPassword}
                onChange={(e) => setSignupConfirmPassword(e.target.value)}
                placeholder="Repeat password"
                required
                className="h-9 text-xs"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 pt-1">
            <Checkbox
              id="terms"
              checked={signupTerms}
              onCheckedChange={(c) => setSignupTerms(Boolean(c))}
            />
            <Label htmlFor="terms" className="text-[11px] text-[#666666] font-normal leading-tight">
              I agree to the HEC Student Terms of Service & Privacy Guidelines.
            </Label>
          </div>

          <Button
            type="submit"
            disabled={isSubmitting}
            className="w-full h-11 bg-[#13c2b6] text-black font-bold hover:bg-[#13c2b6]/90 shadow-sm text-sm mt-2"
          >
            {isSubmitting ? (
              <span className="flex items-center gap-2">
                <RefreshCw className="size-4 animate-spin" />
                Registering Account...
              </span>
            ) : (
              <span className="flex items-center gap-2">
                <UserPlus className="size-4" />
                Complete Registration
              </span>
            )}
          </Button>

          <div className="pt-2 text-center text-xs text-[#666666]">
            Already registered?{' '}
            <button
              type="button"
              onClick={() => {
                setMode('signin');
                setErrorMessage(null);
              }}
              className="font-bold text-black hover:text-[#13c2b6] hover:underline"
            >
              Sign In
            </button>
          </div>
        </form>
      )}
    </div>
  );
}

export default function LoginPage() {
  return (
    <div className="bg-background text-foreground flex min-h-screen flex-col antialiased">
      {/* Navigation */}
      <Navbar />

      {/* Main Login Area */}
      <main className="relative flex flex-1 items-center justify-center px-4 py-12 sm:px-6 lg:px-8">
        {/* Subtle Background pattern */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_80%_60%_at_50%_-10%,rgba(135,203,222,0.18),rgba(255,255,255,0))]" />
        <div className="absolute inset-0 bg-[linear-gradient(to_right,#e5e5e520_1px,transparent_1px),linear-gradient(to_bottom,#e5e5e520_1px,transparent_1px)] bg-[size:3rem_3rem]" />

        <div className="relative z-10 w-full">
          <React.Suspense
            fallback={
              <div className="mx-auto w-full max-w-lg rounded-2xl border border-[#e5e5e5] bg-white p-8 text-center shadow-xl">
                <div className="flex items-center justify-center py-12">
                  <RefreshCw className="size-8 animate-spin text-[#13c2b6]" />
                </div>
              </div>
            }
          >
            <LoginFormContent />
          </React.Suspense>
        </div>
      </main>

      {/* Footer */}
      <Footer />
    </div>
  );
}
