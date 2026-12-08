'use client';

import * as React from 'react';
import { PrivateDocumentPreview } from '@/components/dynamic-form/PrivateDocumentPreview';
import {
  ShieldCheck,
  ShieldAlert,
  CheckCircle2,
  Mail,
  GraduationCap,
  Save,
  Loader2,
  AlertCircle,
  FileText,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  CardFooter,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { PortalShell } from '@/components/layout/PortalShell';
import { useAppStore } from '@/store/use-app-store';
import { portalService } from '@/services/portalService';

interface AcademicQualification {
  id: string;
  institution: string;
  degreeTitle: string;
  level?: string;
  passingYear?: number | string;
  rollNumber?: string;
  status?: string;
  isAttested?: boolean;
}

export default function ProfilePage() {
  const { studentData, loadStudentBootstrap } = useAppStore();
  const student = studentData?.student;

  const [isLoading, setIsLoading] = React.useState(!student);
  const [isSaving, setIsSaving] = React.useState(false);
  const [saveSuccess, setSaveSuccess] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);

  const [avatarReference, setAvatarReference] = React.useState<string>();
  const [profileCnic, setProfileCnic] = React.useState<string | null>(null);
  const [fullName, setFullName] = React.useState(student?.fullName || '');
  const [fatherName, setFatherName] = React.useState(
    student?.fatherOrHusbandName || ''
  );
  const [email, setEmail] = React.useState(student?.email || '');
  const [dateOfBirth, setDateOfBirth] = React.useState(
    student?.dateOfBirth || ''
  );
  const [nationality, setNationality] = React.useState(
    student?.nationality || ''
  );
  const [domicileProvince, setDomicileProvince] = React.useState(
    student?.domicileProvince || ''
  );
  const [domicileDistrict, setDomicileDistrict] = React.useState(
    student?.domicileDistrict || ''
  );
  const [mobile, setMobile] = React.useState(student?.mobileNumber || '');
  const [postalAddress, setPostalAddress] = React.useState(
    student?.postalAddress?.line1 || ''
  );
  const [city, setCity] = React.useState(student?.postalAddress?.city || '');
  const [postalCode, setPostalCode] = React.useState(
    student?.postalAddress?.postalCode || ''
  );
  const [qualifications, setQualifications] = React.useState<
    AcademicQualification[]
  >([]);

  // Sync state if student bootstrap arrives later
  React.useEffect(() => {
    if (student) {
      // Preserve user edits while synchronizing an asynchronously populated external store.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setFullName((prev) => prev || student.fullName || '');
      setFatherName((prev) => prev || student.fatherOrHusbandName || '');
      setEmail((prev) => prev || student.email || '');
      setMobile((prev) => prev || student.mobileNumber || '');
      setPostalAddress((prev) => prev || student.postalAddress?.line1 || '');
      setCity((prev) => prev || student.postalAddress?.city || '');
      setPostalCode((prev) => prev || student.postalAddress?.postalCode || '');
    }
  }, [student]);

  // Load real profile and applications on mount
  React.useEffect(() => {
    let isMounted = true;
    portalService
      .getStudentProfile()
      .then((data) => {
        if (!isMounted) return;
        if (data) {
          setDateOfBirth(data.dateOfBirth || '');
          setNationality(data.nationality || '');
          setDomicileProvince(data.domicileProvince || '');
          setDomicileDistrict(data.domicileDistrict || '');
          setProfileCnic(data.cnic || '');
          setAvatarReference(data.avatarUrl || undefined);
          if (data.fullName) setFullName(data.fullName);
          if (data.fatherOrHusbandName) setFatherName(data.fatherOrHusbandName);
          if (data.email) setEmail(data.email);
          if (data.mobileNumber) setMobile(data.mobileNumber);
          if (data.postalAddress?.line1)
            setPostalAddress(data.postalAddress.line1);
          if (data.postalAddress?.city) setCity(data.postalAddress.city);
          if (data.postalAddress?.postalCode)
            setPostalCode(data.postalAddress.postalCode);
          if (Array.isArray(data.qualifications)) {
            setQualifications(data.qualifications);
          }
        }
        setIsLoading(false);
      })
      .catch((err) => {
        if (isMounted) {
          setErrorMessage(
            err instanceof Error ? err.message : 'Unable to load profile'
          );
        }
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const cnic = (profileCnic ?? student?.cnic) || '';
  const isCnicVerified = Boolean(student?.isCnicVerified);
  const completionPercentage =
    studentData?.profileCompletionPercentage ?? (student ? 80 : 0);

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setErrorMessage(null);
    try {
      await portalService.updateStudentProfile({
        fullName,
        fatherName,
        email,
        mobileNumber: mobile,
        postalAddress,
        city,
        postalCode,
        dateOfBirth,
        nationality,
        domicileProvince,
        domicileDistrict,
      });
      setSaveSuccess(true);
      await loadStudentBootstrap();
      setTimeout(() => setSaveSuccess(false), 4000);
    } catch (err) {
      console.error('Failed to update profile:', err);
      setErrorMessage(
        err instanceof Error ? err.message : 'Failed to update profile records.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <PortalShell>
      <div className="mx-auto max-w-5xl space-y-8">
        {/* Save confirmation */}
        {saveSuccess && (
          <div className="flex items-center gap-2 rounded-xl border border-[#13c2b6]/30 bg-[#f6fbfe] p-3 text-xs text-black">
            <CheckCircle2 className="size-4 shrink-0 text-[#13c2b6]" />
            <span>
              Student profile and contact records updated successfully in HEC
              National Register!
            </span>
          </div>
        )}

        {errorMessage && (
          <div className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
            <AlertCircle className="size-4 shrink-0 text-red-600" />
            <span>{errorMessage}</span>
          </div>
        )}

        {/* Profile Header Card */}
        <div className="relative overflow-hidden rounded-2xl border border-[#e5e5e5] bg-white p-6 text-black shadow-[0_10px_28px_rgba(8,27,88,0.06)] sm:p-8">
          <div className="pointer-events-none absolute top-0 right-0 h-80 w-80 rounded-full bg-[#87cbde]/15 blur-3xl" />

          <div className="relative z-10 flex flex-col justify-between gap-6 sm:flex-row sm:items-center">
            <div className="flex items-center gap-4 sm:gap-6">
              <div className="relative">
                <div className="flex size-16 items-center justify-center rounded-2xl border-2 border-[#87cbde]/40 bg-gradient-to-br from-[#13c2b6] to-[#27b2d7] text-2xl font-bold text-black shadow-sm sm:size-20">
                  {avatarReference ? (
                    <PrivateDocumentPreview
                      reference={avatarReference}
                      compact
                    />
                  ) : fullName ? (
                    fullName
                      .split(' ')
                      .map((n) => n[0])
                      .slice(0, 2)
                      .join('')
                  ) : (
                    'HE'
                  )}
                </div>
                <div
                  className={`absolute -right-1 -bottom-1 flex size-6 items-center justify-center rounded-full ring-2 ring-white ${
                    isCnicVerified
                      ? 'bg-[#13c2b6] text-black'
                      : 'bg-amber-500 text-white'
                  }`}
                >
                  {isCnicVerified ? (
                    <CheckCircle2 className="size-4" />
                  ) : (
                    <ShieldAlert className="size-3.5" />
                  )}
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="font-heading text-2xl font-extrabold tracking-tight text-black sm:text-3xl">
                    {fullName || 'Student Applicant'}
                  </h1>
                  {isCnicVerified ? (
                    <Badge variant="approved" className="gap-1 text-[10px]">
                      <ShieldCheck className="size-3" />
                      NADRA Linked
                    </Badge>
                  ) : (
                    <Badge
                      variant="destructive"
                      className="gap-1 border-amber-300 bg-amber-100 text-[10px] font-semibold text-amber-900"
                    >
                      <ShieldAlert className="size-3 text-amber-600" />
                      NADRA Unverified
                    </Badge>
                  )}
                </div>
                <p className="font-mono text-xs text-[#666666] sm:text-sm">
                  HEC-ID:{' '}
                  {student?.id != null
                    ? String(student.id).toUpperCase()
                    : 'STD-PENDING'}{' '}
                  • CNIC: {cnic}
                </p>
              </div>
            </div>

            <div className="shrink-0 space-y-2 rounded-2xl border border-[#e5e5e5] bg-[#f6fbfe] p-4 sm:w-64">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#666666]">Profile Completeness</span>
                <span className="font-extrabold text-[#13c2b6]">
                  {completionPercentage}%
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full border border-[#e5e5e5] bg-white">
                <div
                  className="h-2 rounded-full bg-[#13c2b6] transition-all duration-500"
                  style={{ width: `${completionPercentage}%` }}
                />
              </div>
              <span className="block pt-0.5 text-[10px] text-[#666666]">
                {completionPercentage >= 80
                  ? 'Ready for Attestation & Equivalence Submission'
                  : 'Please complete all profile details'}
              </span>
            </div>
          </div>
        </div>

        {/* Profile Edit Form */}
        <form onSubmit={handleSaveProfile} className="space-y-8">
          {/* Section 1: National Identification */}
          <Card className="border-border shadow-sm">
            <CardHeader>
              <CardTitle className="text-foreground flex items-center gap-2 text-base font-bold">
                <ShieldCheck className="text-primary size-4" />
                <span>National Identity (NADRA Verified Profile)</span>
              </CardTitle>
              <CardDescription className="text-muted-foreground text-xs">
                Official citizen identity credentials recorded in the HEC
                National Register.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">
                    Full Name (as per CNIC / Matric)
                  </Label>
                  <Input
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Enter full name"
                    className="bg-muted/30 text-xs"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">
                    Father / Husband Name
                  </Label>
                  <Input
                    value={fatherName}
                    onChange={(e) => setFatherName(e.target.value)}
                    placeholder="Enter father or husband name"
                    className="bg-muted/30 text-xs"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">
                    Computerized National Identity Card (CNIC)
                  </Label>
                  <div className="relative">
                    <Input
                      value={cnic}
                      placeholder={
                        isLoading ? 'Loading CNIC...' : 'CNIC not available'
                      }
                      disabled
                      className="bg-muted/60 pr-20 font-mono text-xs"
                    />
                    <Badge
                      variant={isCnicVerified ? 'approved' : 'secondary'}
                      className="absolute top-1/2 right-2 -translate-y-1/2 text-[10px]"
                    >
                      {isCnicVerified
                        ? 'Verified'
                        : cnic
                          ? 'Registered'
                          : 'Unavailable'}
                    </Badge>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Date of Birth</Label>
                  <Input
                    type="date"
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                    className="bg-muted/60 text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">
                    Domicile District & Province
                  </Label>
                  <Input
                    value={domicileDistrict}
                    placeholder="District"
                    onChange={(e) => setDomicileDistrict(e.target.value)}
                  />
                  <Input
                    value={domicileProvince}
                    placeholder="Province"
                    onChange={(e) => setDomicileProvince(e.target.value)}
                    className="bg-muted/60 text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">Nationality</Label>
                  <Input
                    value={nationality}
                    onChange={(e) => setNationality(e.target.value)}
                    className="bg-muted/60 text-xs"
                  />
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Section 2: Contact Details */}
          <Card className="border-border shadow-sm">
            <CardHeader>
              <CardTitle className="text-foreground flex items-center gap-2 text-base font-bold">
                <Mail className="text-primary size-4" />
                <span>Contact Details & Postal Delivery Address</span>
              </CardTitle>
              <CardDescription className="text-muted-foreground text-xs">
                Your primary dispatch address for official notifications and
                secure courier delivery.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
              <div className="grid grid-cols-1 gap-4 text-xs sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">
                    Email Address (Official Updates)
                  </Label>
                  <Input
                    value={email}
                    readOnly
                    type="email"
                    placeholder="email@example.com"
                    className="bg-background text-xs"
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">
                    Mobile Phone (SMS Notifications)
                  </Label>
                  <Input
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value)}
                    placeholder="+92 3XX XXXXXXX"
                    className="bg-background text-xs"
                    required
                  />
                </div>

                <div className="space-y-1.5 sm:col-span-2">
                  <Label className="text-xs font-semibold">
                    Postal Delivery Address (Street / House / Sector)
                  </Label>
                  <Input
                    value={postalAddress}
                    onChange={(e) => setPostalAddress(e.target.value)}
                    placeholder="House / Flat #, Street, Sector / Area"
                    className="bg-background text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">City</Label>
                  <Input
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    placeholder="City name"
                    className="bg-background text-xs"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">
                    Postal / ZIP Code
                  </Label>
                  <Input
                    value={postalCode}
                    onChange={(e) => setPostalCode(e.target.value)}
                    placeholder="e.g. 44000"
                    className="bg-background font-mono text-xs"
                  />
                </div>
              </div>
            </CardContent>

            <CardFooter className="border-border flex justify-end border-t pt-4">
              <Button
                type="submit"
                disabled={isSaving || isLoading}
                className="gap-1.5 bg-[#13c2b6] text-xs font-bold text-black hover:bg-[#27b2d7]"
              >
                {isSaving ? (
                  <>
                    <Loader2 className="size-3.5 animate-spin" />
                    <span>Saving Changes...</span>
                  </>
                ) : (
                  <>
                    <Save className="size-3.5" />
                    <span>Save Profile Changes</span>
                  </>
                )}
              </Button>
            </CardFooter>
          </Card>

          {/* Section 3: Verified Academic History (PQR) */}
          <Card className="border-border shadow-sm">
            <CardHeader>
              <CardTitle className="text-foreground flex items-center gap-2 text-base font-bold">
                <GraduationCap className="text-primary size-4" />
                <span>Academic Record & PQR Linkage</span>
              </CardTitle>
              <CardDescription className="text-muted-foreground text-xs">
                Qualifications retrieved dynamically from your submitted
                applications and Pakistan Qualification Register.
              </CardDescription>
            </CardHeader>

            <CardContent className="space-y-3">
              {qualifications.length > 0 ? (
                qualifications.map((q, idx) => (
                  <div
                    key={q.id || idx}
                    className="border-border bg-card space-y-1.5 rounded-xl border p-3.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-foreground text-xs font-bold sm:text-sm">
                        {q.institution}
                      </span>
                      <Badge
                        variant={q.isAttested ? 'approved' : 'secondary'}
                        className="text-[10px]"
                      >
                        {q.isAttested
                          ? 'HEC Attested'
                          : q.status === 'terminated'
                            ? 'Terminated'
                            : 'Application In Review'}
                      </Badge>
                    </div>
                    <p className="text-muted-foreground text-xs">
                      {q.degreeTitle} • Roll # {q.rollNumber || 'N/A'} • Class
                      of {q.passingYear || '2023'}
                    </p>
                  </div>
                ))
              ) : (
                <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#e5e5e5] p-6 text-center text-xs text-[#666666]">
                  <FileText className="mb-2 size-6 text-[#13c2b6]" />
                  <p className="font-semibold text-black">
                    No academic qualifications recorded yet
                  </p>
                  <p className="mt-1 text-[11px] text-[#666666]">
                    Submit an attestation application via the Apply page to
                    index your degrees in the National Register.
                  </p>
                </div>
              )}
            </CardContent>
          </Card>
        </form>
      </div>
    </PortalShell>
  );
}
