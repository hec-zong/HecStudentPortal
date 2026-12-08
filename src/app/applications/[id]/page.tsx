'use client';

import * as React from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  FileText,
  GraduationCap,
  User,
  Building,
  CreditCard,
  Download,
  ExternalLink,
  ArrowLeft,
  Activity,
  CheckCircle2,
  Clock,
  AlertCircle,
  FileCheck2,
  Calendar,
  School,
  FileSearch,
} from 'lucide-react';
import { PortalShell } from '@/components/layout/PortalShell';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
} from '@/components/ui/card';
import {
  portalService,
  type ApplicationDossier,
} from '@/services/portalService';

export default function ApplicationDetailPage() {
  const params = useParams();
  const router = useRouter();
  const applicationId = typeof params.id === 'string' ? params.id : '';

  const [application, setApplication] =
    React.useState<ApplicationDossier | null>(null);
  const [isLoading, setIsLoading] = React.useState(true);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!applicationId) return;

    let isMounted = true;
    portalService
      .getApplicationDetail(applicationId)
      .then((data) => {
        if (isMounted) {
          setApplication(data);
          setIsLoading(false);
        }
      })
      .catch((err) => {
        console.error('Failed to load application:', err);
        if (isMounted) {
          setError(err.message || 'Application not found');
          setIsLoading(false);
        }
      });

    return () => {
      isMounted = false;
    };
  }, [applicationId]);

  if (isLoading) {
    return (
      <PortalShell>
        <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3">
          <Activity className="size-8 animate-spin text-[#13c2b6]" />
          <p className="text-sm font-medium text-[#666666]">
            Retrieving application dossier from WIRE Workflow Engine...
          </p>
        </div>
      </PortalShell>
    );
  }

  if (error || !application) {
    return (
      <PortalShell>
        <div className="mx-auto max-w-2xl py-12 text-center">
          <AlertCircle className="mx-auto size-12 text-red-500" />
          <h2 className="mt-4 text-lg font-bold text-black">
            Unable to Retrieve Application
          </h2>
          <p className="mt-1 text-sm text-[#666666]">
            {error || `The dossier for #${applicationId} could not be loaded.`}
          </p>
          <div className="mt-6 flex justify-center gap-3">
            <Button
              variant="outline"
              onClick={() => router.push('/dashboard')}
              className="gap-2 text-xs"
            >
              <ArrowLeft className="size-4" />
              <span>Back to Dashboard</span>
            </Button>
          </div>
        </div>
      </PortalShell>
    );
  }

  const applicant = application.applicant || {};
  const challan = application.challan || {};
  const documents = Array.isArray(application.documents)
    ? application.documents
    : [];

  const statusVariant =
    application.status === 'approved' || application.status === 'completed'
      ? 'approved'
      : application.status === 'terminated' || application.status === 'rejected'
        ? 'destructive'
        : 'default';

  return (
    <PortalShell>
      <div className="mx-auto max-w-5xl space-y-8">
        {/* Navigation & Header */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="icon"
              onClick={() => router.push('/dashboard')}
              className="size-9 rounded-xl border-[#e5e5e5]"
            >
              <ArrowLeft className="size-4" />
            </Button>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-heading text-xl font-extrabold text-black sm:text-2xl">
                  Application #{application.applicationNumber}
                </h1>
                <Badge
                  variant={statusVariant}
                  className="font-mono text-[11px]"
                >
                  {application.statusLabel || application.status}
                </Badge>
              </div>
              <p className="font-mono text-xs text-[#666666]">
                Tracking ID: {application.trackingId} • Submitted on{' '}
                {new Date(application.submittedAt).toLocaleDateString([], {
                  dateStyle: 'medium',
                })}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href={`/track/${application.applicationNumber}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#13c2b6] px-3 py-1.5 text-xs font-bold text-black shadow-2xs transition-colors hover:bg-[#27b2d7]"
            >
              <FileSearch className="size-3.5" />
              <span>Track Live Progress</span>
            </Link>
          </div>
        </div>

        {/* Section 1: Candidate Personal Dossier */}
        <Card className="border-[#e5e5e5] shadow-xs">
          <CardHeader className="border-b border-[#f0f0f0] bg-[#f8fafc] pb-3">
            <CardTitle className="flex items-center gap-2 text-sm font-bold text-black">
              <User className="size-4 text-[#13c2b6]" />
              <span>1. Candidate Identification Details</span>
            </CardTitle>
            <CardDescription className="text-xs text-[#666666]">
              Identity snapshot submitted and validated with NADRA.
            </CardDescription>
          </CardHeader>

          <CardContent className="grid grid-cols-1 gap-4 pt-4 text-xs sm:grid-cols-3">
            <div className="space-y-1">
              <span className="text-[11px] font-medium text-[#666666]">
                Full Name
              </span>
              <p className="font-bold text-black">
                {applicant.fullName || 'N/A'}
              </p>
            </div>

            <div className="space-y-1">
              <span className="text-[11px] font-medium text-[#666666]">
                Father / Husband Name
              </span>
              <p className="font-bold text-black">
                {applicant.fatherName || 'N/A'}
              </p>
            </div>

            <div className="space-y-1">
              <span className="text-[11px] font-medium text-[#666666]">
                CNIC / Identity Number
              </span>
              <p className="font-mono font-bold text-black">
                {applicant.cnic || 'N/A'}
              </p>
            </div>

            <div className="space-y-1">
              <span className="text-[11px] font-medium text-[#666666]">
                Email Address
              </span>
              <p className="text-black">{applicant.email || 'N/A'}</p>
            </div>

            <div className="space-y-1">
              <span className="text-[11px] font-medium text-[#666666]">
                Mobile Phone
              </span>
              <p className="font-mono text-black">{applicant.phone || 'N/A'}</p>
            </div>

            <div className="space-y-1">
              <span className="text-[11px] font-medium text-[#666666]">
                Date of Birth
              </span>
              <p className="font-mono text-black">{applicant.dob || 'N/A'}</p>
            </div>

            <div className="space-y-1 sm:col-span-2">
              <span className="text-[11px] font-medium text-[#666666]">
                Postal Delivery Address
              </span>
              <p className="text-black">{applicant.address || 'N/A'}</p>
            </div>

            <div className="space-y-1">
              <span className="text-[11px] font-medium text-[#666666]">
                City
              </span>
              <p className="text-black">{applicant.city || 'N/A'}</p>
            </div>
          </CardContent>
        </Card>

        {/* Section 2: Target Degree & Academic Credentials */}
        <Card className="border-[#e5e5e5] shadow-xs">
          <CardHeader className="border-b border-[#f0f0f0] bg-[#f8fafc] pb-3">
            <CardTitle className="flex items-center gap-2 text-sm font-bold text-black">
              <GraduationCap className="size-4 text-[#13c2b6]" />
              <span>2. Higher Education Degree Submitted for Attestation</span>
            </CardTitle>
            <CardDescription className="text-xs text-[#666666]">
              PQR-indexed qualification records from recognized Pakistani higher
              education institutions.
            </CardDescription>
          </CardHeader>

          <CardContent className="grid grid-cols-1 gap-4 pt-4 text-xs sm:grid-cols-3">
            <div className="space-y-1 sm:col-span-2">
              <span className="text-[11px] font-medium text-[#666666]">
                Degree Program Title
              </span>
              <p className="font-bold text-black">{application.degreeTitle}</p>
            </div>

            <div className="space-y-1">
              <span className="text-[11px] font-medium text-[#666666]">
                Degree Level
              </span>
              <p className="text-black">{application.degreeLevel}</p>
            </div>

            <div className="space-y-1 sm:col-span-2">
              <span className="text-[11px] font-medium text-[#666666]">
                Awarding University / Institute
              </span>
              <p className="font-bold text-black">
                {application.universityName}
              </p>
            </div>

            <div className="space-y-1">
              <span className="text-[11px] font-medium text-[#666666]">
                Passing Year
              </span>
              <p className="font-mono font-bold text-black">
                {application.passingYear}
              </p>
            </div>

            <div className="space-y-1">
              <span className="text-[11px] font-medium text-[#666666]">
                Roll / Registration Number
              </span>
              <p className="font-mono text-black">{application.rollNumber}</p>
            </div>

            <div className="space-y-1">
              <span className="text-[11px] font-medium text-[#666666]">
                Total Marks / CGPA Scale
              </span>
              <p className="font-mono text-black">
                {application.totalMarksCgpa}
              </p>
            </div>

            <div className="space-y-1">
              <span className="text-[11px] font-medium text-[#666666]">
                Obtained Marks / CGPA
              </span>
              <p className="font-mono text-black">
                {application.obtainedMarksCgpa}
              </p>
            </div>
          </CardContent>
        </Card>

        {/* Section 3: High School & Intermediate Foundation Records */}
        <Card className="border-[#e5e5e5] shadow-xs">
          <CardHeader className="border-b border-[#f0f0f0] bg-[#f8fafc] pb-3">
            <CardTitle className="flex items-center gap-2 text-sm font-bold text-black">
              <School className="size-4 text-[#13c2b6]" />
              <span>3. Secondary & Intermediate Educational Foundation</span>
            </CardTitle>
            <CardDescription className="text-xs text-[#666666]">
              Prerequisite school qualifications matching IBCC equivalence and
              gazettes.
            </CardDescription>
          </CardHeader>

          <CardContent className="grid grid-cols-1 gap-4 pt-4 text-xs sm:grid-cols-2">
            <div className="space-y-1 rounded-xl border border-[#e5e5e5] bg-[#f8fafc] p-3.5">
              <span className="font-semibold text-black">
                Secondary School Certificate (Matric / SSC)
              </span>
              <p className="pt-1 text-[#666666]">
                Institute: {application.matricInstitute}
              </p>
              <p className="text-[#666666]">Board: {application.matricBoard}</p>
            </div>

            <div className="space-y-1 rounded-xl border border-[#e5e5e5] bg-[#f8fafc] p-3.5">
              <span className="font-semibold text-black">
                Higher Secondary School Certificate (HSSC / Inter)
              </span>
              <p className="pt-1 text-[#666666]">
                Institute: {application.interInstitute}
              </p>
              <p className="text-[#666666]">Board: {application.interBoard}</p>
            </div>
          </CardContent>
        </Card>

        {/* Section 4: Attached Documents */}
        <Card className="border-[#e5e5e5] shadow-xs">
          <CardHeader className="border-b border-[#f0f0f0] bg-[#f8fafc] pb-3">
            <CardTitle className="flex items-center gap-2 text-sm font-bold text-black">
              <FileCheck2 className="size-4 text-[#13c2b6]" />
              <span>4. Attached Official Scans & Documents</span>
            </CardTitle>
            <CardDescription className="text-xs text-[#666666]">
              Uploaded files stored securely in HEC Digital Storage (Ceph RGW).
            </CardDescription>
          </CardHeader>

          <CardContent className="pt-4">
            {documents.length > 0 ? (
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {documents.map((doc, idx) => (
                  <div
                    key={doc.key || idx}
                    className="flex items-center justify-between rounded-xl border border-[#e5e5e5] p-3.5 transition-all hover:bg-[#f6fbfe]"
                  >
                    <div className="flex items-center gap-3 overflow-hidden">
                      <FileText className="size-5 shrink-0 text-[#13c2b6]" />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-black">
                          {doc.label}
                        </p>
                        <p className="truncate font-mono text-[10px] text-[#666666]">
                          {doc.fileName}
                        </p>
                      </div>
                    </div>

                    <a
                      href={doc.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-[#e5e5e5] bg-white px-2.5 py-1 text-[11px] font-semibold text-black shadow-2xs hover:bg-[#f8fafc]"
                    >
                      <span>View</span>
                      <ExternalLink className="size-3 text-[#666666]" />
                    </a>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#666666]">
                No files uploaded for this application.
              </p>
            )}
          </CardContent>
        </Card>

        {/* Section 5: Challan & Billing Info */}
        <Card className="border-[#e5e5e5] shadow-xs">
          <CardHeader className="border-b border-[#f0f0f0] bg-[#f8fafc] pb-3">
            <CardTitle className="flex items-center gap-2 text-sm font-bold text-black">
              <CreditCard className="size-4 text-[#13c2b6]" />
              <span>5. 1-Link PSID E-Challan & Payment Verification</span>
            </CardTitle>
            <CardDescription className="text-xs text-[#666666]">
              Official 1-Link fee assessment and transaction reconciliation.
            </CardDescription>
          </CardHeader>

          <CardContent className="grid grid-cols-1 gap-4 pt-4 text-xs sm:grid-cols-3">
            <div className="space-y-1">
              <span className="text-[11px] font-medium text-[#666666]">
                Challan Number
              </span>
              <p className="font-mono font-bold text-black">
                {challan.challanNumber || 'N/A'}
              </p>
            </div>

            <div className="space-y-1">
              <span className="text-[11px] font-medium text-[#666666]">
                1-Link PSID
              </span>
              <p className="font-mono font-bold text-[#13c2b6]">
                {challan.psid || 'N/A'}
              </p>
            </div>

            <div className="space-y-1">
              <span className="text-[11px] font-medium text-[#666666]">
                Total Amount Paid
              </span>
              <p className="font-mono font-bold text-black">
                PKR {challan.totalAmount || challan.amount || 2700}
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </PortalShell>
  );
}
