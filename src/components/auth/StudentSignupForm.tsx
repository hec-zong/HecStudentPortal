'use client';

import * as React from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  GraduationCap,
  CheckCircle2,
  AlertCircle,
  Loader2,
  ArrowRight,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { getApiBaseUrl } from '@/services/portalService';

export function StudentSignupForm() {
  const router = useRouter();

  const [fullName, setFullName] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [cnic, setCnic] = React.useState('');
  const [phoneNumber, setPhoneNumber] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [passwordConfirmation, setPasswordConfirmation] = React.useState('');
  const [termsAgreed, setTermsAgreed] = React.useState(false);

  const [isPending, setIsPending] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = React.useState<Record<
    string,
    string[]
  > | null>(null);
  const [registeredData, setRegisteredData] = React.useState<{
    student_id: number;
    email: string;
    message?: string;
  } | null>(null);
  const [serverMessage, setServerMessage] = React.useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFieldErrors(null);
    setServerMessage(null);

    if (password !== passwordConfirmation) {
      const msg = 'Password and confirmation password do not match.';
      setFormError(msg);
      setServerMessage({ type: 'error', text: msg });
      return;
    }

    if (!termsAgreed) {
      const msg = 'You must accept the terms and conditions to register.';
      setFormError(msg);
      setServerMessage({ type: 'error', text: msg });
      return;
    }

    setIsPending(true);
    try {
      const response = await fetch(`${getApiBaseUrl()}/student/auth/signup`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          full_name: fullName.trim(),
          email: email.trim(),
          cnic: cnic.trim(),
          phone_number: phoneNumber.trim(),
          password,
          password_confirmation: passwordConfirmation,
          terms_agreed: termsAgreed,
        }),
      });

      const json = (await response.json().catch(() => ({}))) as {
        success?: boolean;
        message?: string;
        errors?: Record<string, string[]>;
        data?: {
          student_id?: number;
          id?: number;
          email?: string;
        };
      };

      if (!response.ok || !json.success) {
        const errMsg =
          json.message || `Registration failed (HTTP ${response.status}).`;
        setFormError(errMsg);
        setServerMessage({ type: 'error', text: errMsg });
        if (json.errors) {
          setFieldErrors(json.errors);
        }
        return;
      }

      const okMsg =
        json.message ||
        'Student account created in Keycloak. Sign in using Keycloak.';
      setServerMessage({ type: 'success', text: okMsg });
      setRegisteredData({
        student_id: json.data?.student_id ?? json.data?.id ?? 0,
        email: json.data?.email ?? email.trim(),
        message: okMsg,
      });
    } catch (err: unknown) {
      const errMsg =
        err instanceof Error
          ? err.message
          : 'An unexpected network error occurred.';
      setFormError(errMsg);
      setServerMessage({ type: 'error', text: errMsg });
    } finally {
      setIsPending(false);
    }
  };

  if (registeredData) {
    return (
      <Card className="border-border/60 w-full max-w-md shadow-xl backdrop-blur-sm">
        <CardHeader className="space-y-3 text-center">
          {registeredData.message && (
            <div
              role="status"
              className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-left text-xs font-semibold text-emerald-700 dark:text-emerald-400"
            >
              {registeredData.message}
            </div>
          )}
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
            <CheckCircle2 className="h-10 w-10" />
          </div>
          <CardTitle className="text-2xl font-bold">
            Registration Successful
          </CardTitle>
          <CardDescription className="text-sm">
            Your student account has been created in Keycloak.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="bg-muted/40 space-y-2 rounded-lg border p-4 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Student ID:</span>
              <span className="font-mono font-semibold">
                {registeredData.student_id}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Registered Email:</span>
              <span className="font-semibold">{registeredData.email}</span>
            </div>
          </div>
        </CardContent>
        <CardFooter>
          <Button
            onClick={() => router.push('/login')}
            className="w-full bg-emerald-600 text-white hover:bg-emerald-700"
          >
            Proceed to Student Login
            <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
        </CardFooter>
      </Card>
    );
  }

  return (
    <Card className="border-border/60 w-full max-w-md shadow-xl backdrop-blur-sm">
      <CardHeader className="space-y-1 pb-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-600/10 text-emerald-600 dark:bg-emerald-500/10 dark:text-emerald-400">
              <GraduationCap className="h-5 w-5" />
            </div>
            <div>
              <CardTitle className="text-xl font-bold">
                Student Registration
              </CardTitle>
              <CardDescription className="text-xs">
                Create your HEC applicant account
              </CardDescription>
            </div>
          </div>
          <Badge
            variant="outline"
            className="border-emerald-500/30 bg-emerald-500/10 font-mono text-[11px] text-emerald-700 dark:text-emerald-400"
          >
            HEC Portal
          </Badge>
        </div>
      </CardHeader>

      <form onSubmit={handleSubmit}>
        <CardContent className="space-y-4">
          {serverMessage && (
            <div
              role={serverMessage.type === 'error' ? 'alert' : 'status'}
              className={`flex items-start gap-2.5 rounded-lg border p-3 text-sm ${
                serverMessage.type === 'error'
                  ? 'border-red-500/20 bg-red-500/10 text-red-600 dark:text-red-400'
                  : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
              }`}
            >
              {serverMessage.type === 'error' ? (
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
              ) : (
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
              )}
              <div className="space-y-1">
                <p className="text-xs leading-relaxed font-semibold">
                  {serverMessage.text}
                </p>
                {fieldErrors && (
                  <ul className="list-disc space-y-0.5 pl-4 text-[11px]">
                    {Object.entries(fieldErrors).map(([field, msgs]) => (
                      <li key={field}>
                        <span className="font-semibold">{field}:</span>{' '}
                        {msgs.join(', ')}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          )}

          <div className="space-y-1">
            <Label htmlFor="full_name" className="text-xs">
              Full Name *
            </Label>
            <Input
              id="full_name"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Zainab Bibi"
              required
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="email" className="text-xs">
              Email Address *
            </Label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="student@university.edu.pk"
              required
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="cnic" className="text-xs">
              CNIC *
            </Label>
            <Input
              id="cnic"
              value={cnic}
              onChange={(e) => setCnic(e.target.value)}
              placeholder="e.g. 35202-1234567-2"
              required
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="phone_number" className="text-xs">
              Contact Number *
            </Label>
            <Input
              id="phone_number"
              value={phoneNumber}
              onChange={(e) => setPhoneNumber(e.target.value)}
              placeholder="+923005551234"
              required
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="password" className="text-xs">
              Password *
            </Label>
            <Input
              id="password"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Min 8 characters"
              required
            />
          </div>

          <div className="space-y-1">
            <Label htmlFor="password_confirmation" className="text-xs">
              Confirm Password *
            </Label>
            <Input
              id="password_confirmation"
              type="password"
              value={passwordConfirmation}
              onChange={(e) => setPasswordConfirmation(e.target.value)}
              placeholder="Re-enter password"
              required
            />
          </div>

          <div className="bg-muted/30 rounded-lg border p-3">
            <div className="flex items-start gap-2.5">
              <input
                type="checkbox"
                id="terms_agreed"
                checked={termsAgreed}
                onChange={(e) => setTermsAgreed(e.target.checked)}
                className="border-input mt-0.5 h-4 w-4 rounded text-emerald-600 focus:ring-emerald-500"
                required
              />
              <label
                htmlFor="terms_agreed"
                className="text-muted-foreground cursor-pointer text-xs leading-relaxed"
              >
                I agree to the HEC Portal Terms of Service and confirm my
                details are accurate.
              </label>
            </div>
          </div>
        </CardContent>

        <CardFooter className="flex flex-col gap-3 pt-2">
          <Button
            type="submit"
            className="w-full bg-emerald-600 font-medium text-white hover:bg-emerald-700"
            disabled={isPending}
          >
            {isPending ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Creating Account...
              </>
            ) : (
              <>
                Create Student Account
                <ArrowRight className="ml-2 h-4 w-4" />
              </>
            )}
          </Button>

          <div className="text-muted-foreground flex items-center justify-center gap-1.5 text-xs">
            <span>Already have an account?</span>
            <Link
              href="/login"
              className="font-semibold text-emerald-600 hover:underline dark:text-emerald-400"
            >
              Sign In Instead
            </Link>
          </div>
        </CardFooter>
      </form>
    </Card>
  );
}
