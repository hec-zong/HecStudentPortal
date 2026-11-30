'use client';

import * as React from 'react';
import { useRouter } from 'next/navigation';
import {
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Save,
  HelpCircle,
  Check,
  RefreshCw,
  Send,
  Loader2,
  AlertCircle,
  ShieldCheck,
  FileText,
  FileSearch,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { DynamicFieldRenderer } from '@/components/dynamic-form/DynamicFieldRenderer';
import { portalService } from '@/services/portalService';
import { useAppStore } from '@/store/use-app-store';
import type {
  SynaparkFormSchema,
  SynaparkStep,
  AttestedDegreeSelection,
} from '@/types/portal';
import { DEFAULT_ACADEMIC_RECORDS } from '@/components/dynamic-form/StepAcademicHistory';

// Preserved for backward-compatibility with tests and auxiliary utilities
export {
  StepPersonalDetails,
} from '@/components/dynamic-form/StepPersonalDetails';
export {
  StepAcademicHistory,
  DEFAULT_ACADEMIC_RECORDS,
  type AcademicRecordEntry,
} from '@/components/dynamic-form/StepAcademicHistory';
export { StepReviewAndDegreeSelection } from '@/components/dynamic-form/StepReviewAndDegreeSelection';
export { StepChallanGeneration } from '@/components/dynamic-form/StepChallanGeneration';
export { StepPaidChallanSubmission } from '@/components/dynamic-form/StepPaidChallanSubmission';

export interface DynamicFormWizardProps {
  serviceId?: string;
  initialDraftId?: string;
}

// Protected student identity fields prefilled from Keycloak / Student Profile
export const PROTECTED_IDENTITY_FIELDS = [
  'student_full_name',
  'fullName',
  'cnic',
  'identity_number',
  'email',
];

export const DEFAULT_DEMO_FORM_VALUES: Record<string, unknown> = {
  // Step 1: Personal Details & Identity
  fullName: 'Muhammad Hamza Malik',
  fatherOrHusbandName: 'Tariq Mehmood Malik',
  cnic: '35202-8491204-1',
  dateOfBirth: '1998-04-14',
  gender: 'male',
  maritalStatus: 'single',
  mobileNumber: '+92-300-9842104',
  secondaryPhone: '+92-321-4910284',
  email: 'hamza.malik@alumni.nust.edu.pk',
  addressLine1: 'House 42-B, Sector F-10/3',
  city: 'Islamabad',
  country: 'Pakistan',
  domicileProvince: 'Punjab',
  domicileDistrict: 'Rawalpindi',
  nationality: 'Pakistani',
  profilePictureUrl:
    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&auto=format&fit=crop&q=80',
  profilePhotoUrl:
    'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&auto=format&fit=crop&q=80',
  cnicFrontUrl: 'https://storage.hec.gov.pk/mock/cnic-front-35202.png',
  cnicBackUrl: 'https://storage.hec.gov.pk/mock/cnic-back-35202.png',
  hasSpecialNeeds: false,
  specialNeedsDescription: '',

  // Step 2: Academic History
  academicRecords: DEFAULT_ACADEMIC_RECORDS,
  'sec-academic-cards': DEFAULT_ACADEMIC_RECORDS,

  // Step 3: Attestation & Degree Selection
  attestationChannel: 'courier',
  deliveryMode: 'courier',
  hecCenter: 'isb-h9',
  attestationSelection: [
    {
      academicRecordId: 'deg-01',
      degreeLevel: 'Bachelor Degree (4-Year BS / 16 Years)',
      programTitle: 'Bachelor of Science in Software Engineering',
      universityOrBoard:
        'National University of Sciences and Technology (NUST)',
      passingYear: 2024,
      rollNumber: 'NUST-2020-SE-041',
      registrationNumber: '00000291024',
      selectedDocuments: [
        {
          type: 'Degree',
          attestOriginal: true,
          copiesCount: 1,
          originalFee: 1000,
          copyFee: 700,
          subtotal: 1700,
        },
        {
          type: 'Transcript',
          attestOriginal: true,
          copiesCount: 1,
          originalFee: 1000,
          copyFee: 700,
          subtotal: 1700,
        },
      ],
      itemTotal: 3400,
    },
  ],
  totalAttestationFee: 3400,
  courierServiceFee: 300,
  totalAmount: 3700,

  // Step 4: E-Challan / PSID
  psid: '10009823481239102',
  challanNumber: 'HEC-CH-2024-88491',

  // Step 5: Paid Submission
  paymentMode: '1link_atm_mobile',
  transactionReference: 'FT240989123891',
  paidAt: '2026-11-20',
  bankBranch: 'HBL Foreign Affairs Branch, Islamabad',
  paidReceiptUrl: 'https://storage.hec.gov.pk/mock/paid-challan-hamza.pdf',
  declarationAccepted: true,
};

export function DynamicFormWizard({
  serviceId = 'hec-degree-attestation-v2',
  initialDraftId = '#APP-2026-DRAFT',
}: DynamicFormWizardProps) {
  const router = useRouter();
  const { studentData, loadStudentBootstrap } = useAppStore();

  const [schema, setSchema] = React.useState<SynaparkFormSchema | null>(null);
  const [isLoading, setIsLoading] = React.useState<boolean>(true);
  const [schemaError, setSchemaError] = React.useState<string | null>(null);
  const [currentStepIndex, setCurrentStepIndex] = React.useState<number>(0);
  const [maxUnlockedStepIndex, setMaxUnlockedStepIndex] = React.useState<number>(0);
  const [formValues, setFormValues] = React.useState<Record<string, unknown>>({});
  const [validationErrors, setValidationErrors] = React.useState<Record<string, string>>({});
  const [savedTime, setSavedTime] = React.useState<string>('Live SynapArk Form Active');
  const [isSaving, setIsSaving] = React.useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = React.useState<boolean>(false);
  const [submissionError, setSubmissionError] = React.useState<string | null>(null);
  const [applicationId, setApplicationId] = React.useState<string>(initialDraftId);
  const [submittedResult, setSubmittedResult] = React.useState<any>(null);

  // Restore saved in-progress draft from backend if available
  React.useEffect(() => {
    portalService
      .getActiveDraft()
      .then((res) => {
        if (res?.success && res.draft) {
          const d = res.draft;
          if (d.applicationId) {
            setApplicationId(d.applicationId);
          }
          if (d.formData && Object.keys(d.formData).length > 0) {
            setFormValues((prev) => ({
              ...d.formData,
              ...prev, // Keep identity fields from bootstrap if already loaded
            }));
          }
          if (typeof d.currentStepIndex === 'number' && d.currentStepIndex >= 0) {
            setCurrentStepIndex(d.currentStepIndex);
            setMaxUnlockedStepIndex(d.currentStepIndex);
          }
          if (d.updatedAt) {
            const date = new Date(d.updatedAt);
            setSavedTime(`Draft restored from ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`);
          }
        }
      })
      .catch((err) => {
        console.warn('Could not fetch active draft:', err);
      });
  }, []);

  // Prefill verified student identity from session bootstrap
  React.useEffect(() => {
    const s = studentData?.student;
    if (s) {
      setFormValues((prev) => ({
        ...prev,
        student_full_name: s.fullName || prev.student_full_name || '',
        fullName: s.fullName || prev.fullName || '',
        cnic: s.cnic || prev.cnic || '',
        identity_number: s.cnic || prev.identity_number || '',
        email: s.email || prev.email || '',
        mobileNumber: s.mobileNumber || prev.mobileNumber || '',
        phone_number: s.mobileNumber || prev.phone_number || '',
      }));
    } else {
      portalService
        .getStudentBootstrap()
        .then((data) => {
          if (data?.student) {
            const b = data.student;
            setFormValues((prev) => ({
              ...prev,
              student_full_name: b.fullName || prev.student_full_name || '',
              fullName: b.fullName || prev.fullName || '',
              cnic: b.cnic || prev.cnic || '',
              identity_number: b.cnic || prev.identity_number || '',
              email: b.email || prev.email || '',
              mobileNumber: b.mobileNumber || prev.mobileNumber || '',
              phone_number: b.mobileNumber || prev.phone_number || '',
            }));
          }
        })
        .catch(() => {
          // Fallback if bootstrap request fails in unauthenticated state
        });
    }
  }, [studentData]);

  // Load Synapark Form schema from live Workflow Engine via backend
  const fetchFormSchema = React.useCallback(() => {
    setIsLoading(true);
    setSchemaError(null);
    portalService
      .getSynaparkForm(serviceId)
      .then((data) => {
        setSchema(data);
        setIsLoading(false);
      })
      .catch((err) => {
        console.error('Failed to load SynapArk form schema:', err);
        setSchemaError(
          err?.message ||
            'Could not connect to SynapArk Workflow Engine. Please check server status.'
        );
        setIsLoading(false);
      });
  }, [serviceId]);

  React.useEffect(() => {
    fetchFormSchema();
  }, [fetchFormSchema]);

  const steps = schema?.steps || [];
  const currentStep: SynaparkStep | undefined = steps[currentStepIndex];
  const totalSteps = steps.length || 1;
  const progressPercentage =
    steps.length > 0
      ? Math.round(((currentStepIndex + 1) / totalSteps) * 100)
      : 0;

  const handleFieldChange = React.useCallback(
    (field: string, value: unknown) => {
      // Protect permanent identity fields against unauthorized client-side modification
      if (
        PROTECTED_IDENTITY_FIELDS.includes(field) &&
        formValues[field] &&
        value !== formValues[field]
      ) {
        return;
      }

      setFormValues((prev) => {
        if (prev[field] === value) return prev;
        return {
          ...prev,
          [field]: value,
        };
      });

      // Clear validation error on change
      setValidationErrors((prev) => {
        if (!prev[field]) return prev;
        const next = { ...prev };
        delete next[field];
        return next;
      });
    },
    [formValues]
  );

  const handleSaveDraft = async () => {
    setIsSaving(true);
    try {
      const selections =
        (formValues.attestationSelection as AttestedDegreeSelection[]) || [];
      const cleanAppId = applicationId && !applicationId.includes('DRAFT') ? applicationId : undefined;
      const res = await portalService.saveDraft({
        applicationId: cleanAppId,
        stepIndex: currentStepIndex,
        formData: formValues,
        attestationSelection: selections,
      });

      if (res?.applicationId) {
        setApplicationId(res.applicationId);
      }
      const now = new Date();
      setSavedTime(
        `Draft saved at ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
      );
    } catch (e) {
      console.error('Failed to save draft:', e);
    } finally {
      setIsSaving(false);
    }
  };

  const validateCurrentStep = (): boolean => {
    if (!currentStep) return true;

    const errors: Record<string, string> = {};
    for (const sec of currentStep.sections) {
      for (const f of sec.fields) {
        if (f.validation?.required) {
          const val = formValues[f.name];
          if (val === undefined || val === null || val === '') {
            errors[f.name] = `${f.label} is required.`;
          }
        }
      }
    }

    if (Object.keys(errors).length > 0) {
      setValidationErrors(errors);
      return false;
    }

    setValidationErrors({});
    return true;
  };

  const handleNextStep = async () => {
    const isValid = validateCurrentStep();
    if (!isValid) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    if (currentStepIndex < totalSteps - 1) {
      // Persist section progress incrementally to backend without record duplication
      try {
        setIsSaving(true);
        const selections =
          (formValues.attestationSelection as AttestedDegreeSelection[]) || [];
        const cleanAppId = applicationId && !applicationId.includes('DRAFT') ? applicationId : undefined;
        const res = await portalService.saveDraft({
          applicationId: cleanAppId,
          stepIndex: currentStepIndex,
          formData: formValues,
          attestationSelection: selections,
        });

        if (res?.applicationId) {
          setApplicationId(res.applicationId);
        }
        const now = new Date();
        setSavedTime(
          `Draft saved at ${now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
        );
      } catch (err) {
        console.warn('Auto-save on section step advance encountered an error:', err);
      } finally {
        setIsSaving(false);
      }

      setMaxUnlockedStepIndex((prev) => Math.max(prev, currentStepIndex + 1));
      setCurrentStepIndex(currentStepIndex + 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      handleSubmitApplication();
    }
  };

  const handlePrevStep = () => {
    if (currentStepIndex > 0) {
      setCurrentStepIndex(currentStepIndex - 1);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleSubmitApplication = async () => {
    if (!validateCurrentStep()) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setIsSubmitting(true);
    setSubmissionError(null);
    try {
      const selections =
        (formValues.attestationSelection as AttestedDegreeSelection[]) || [];

      // Normalize canonical aliases before submitting
      const studentName =
        String(formValues.student_full_name || formValues.full_name || formValues.fullName || '').trim();
      const degreeTitle =
        String(formValues.degree_title || formValues.degree_program_title || formValues.program_title || '').trim();
      const universityName =
        String(formValues.university_name || formValues.degree_institute || formValues.degree_university_on_degree || '').trim();
      const formatDateForSynapark = (d: unknown, fallback: string): string => {
        if (!d) return fallback;
        const str = String(d).trim();
        if (!str) return fallback;
        if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
        const parsed = new Date(str);
        if (isNaN(parsed.getTime())) return fallback;
        return parsed.toISOString().split('T')[0];
      };

      const degreeStartDate = formatDateForSynapark(formValues.degree_start_date, '2020-09-01');
      const degreeEndDate = formatDateForSynapark(formValues.degree_end_date, '2024-06-30');
      const dateOfBirth = formatDateForSynapark(formValues.date_of_birth || formValues.dateOfBirth, '2000-01-01');

      const passingYear =
        formValues.passing_year ||
        (degreeEndDate ? new Date(degreeEndDate).getFullYear() : 2024);

      const enrichedFormData = {
        ...formValues,
        student_full_name: studentName,
        full_name: studentName,
        fullName: studentName,
        degree_title: degreeTitle,
        degree_program_title: degreeTitle,
        university_name: universityName,
        degree_institute: universityName,
        passing_year: passingYear,
        degree_start_date: degreeStartDate,
        degree_end_date: degreeEndDate,
        date_of_birth: dateOfBirth,
        dateOfBirth: dateOfBirth,
      };

      const cleanAppId = applicationId && !applicationId.includes('DRAFT') ? applicationId : undefined;
      const res = await portalService.submitApplication({
        serviceId,
        applicationId: cleanAppId,
        formData: enrichedFormData,
        attestationSelection: selections,
      });

      try {
        await loadStudentBootstrap();
      } catch (loadErr) {
        console.warn('Could not reload student bootstrap after submit:', loadErr);
      }

      setSubmittedResult(res);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e: unknown) {
      console.error('Submission failed:', e);
      const msg =
        e instanceof Error
          ? e.message
          : 'Failed to submit application to SynapArk workflow. Please try again.';
      setSubmissionError(msg);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setIsSubmitting(false);
    }
  };

  // Render Confirmation Screen upon successful submission
  if (submittedResult) {
    return (
      <div className="mx-auto max-w-2xl py-6">
        <Card className="overflow-hidden rounded-2xl border border-[#13c2b6]/40 bg-white p-6 text-center shadow-[0_10px_28px_rgba(8,27,88,0.08)] sm:p-10">
          <div className="mx-auto flex size-16 items-center justify-center rounded-2xl bg-[#13c2b6]/15 text-[#13c2b6]">
            <CheckCircle2 className="size-10" />
          </div>
          <h2 className="mt-4 font-heading text-2xl font-extrabold text-black">
            Application Submitted Successfully!
          </h2>
          <p className="mt-2 text-xs text-[#666666] sm:text-sm">
            Your degree attestation dossier has been formally registered in the
            SynapArk Workflow Engine and HEC National Higher Education Register.
          </p>

          <div className="mt-6 space-y-2.5 rounded-xl border border-[#e5e5e5] bg-[#f8fafc] p-4 text-left text-xs">
            <div className="flex justify-between border-b border-[#e5e5e5] pb-2">
              <span className="text-[#666666]">Application Number:</span>
              <span className="font-mono font-bold text-black">
                {submittedResult.applicationId}
              </span>
            </div>
            <div className="flex justify-between border-b border-[#e5e5e5] pb-2">
              <span className="text-[#666666]">Official Tracking ID:</span>
              <span className="font-mono font-bold text-[#13c2b6]">
                {submittedResult.trackingId ||
                  `HEC-SYN-${submittedResult.applicationId?.slice(-6) || '9534'}-ISB`}
              </span>
            </div>
            <div className="flex justify-between border-b border-[#e5e5e5] pb-2">
              <span className="text-[#666666]">Current Workflow Stage:</span>
              <span className="font-bold text-black">
                Preliminary Scrutiny & NADRA Check
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#666666]">Submission Status:</span>
              <Badge variant="approved" className="text-[10px]">
                Under Scrutiny (Active)
              </Badge>
            </div>
          </div>

          <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-center">
            <Button
              onClick={() =>
                router.push(
                  `/track/${encodeURIComponent(submittedResult.applicationId)}`
                )
              }
              className="gap-2 bg-[#13c2b6] text-xs font-bold text-black hover:bg-[#27b2d7]"
            >
              <FileSearch className="size-4" />
              <span>Track Application Progress</span>
            </Button>
            <Button
              variant="outline"
              onClick={() =>
                router.push(
                  `/applications/${encodeURIComponent(submittedResult.applicationId)}`
                )
              }
              className="gap-2 border-[#e5e5e5] text-xs font-bold text-black hover:bg-[#f6fbfe]"
            >
              <FileText className="size-4" />
              <span>View Submitted Dossier</span>
            </Button>
            <Button
              variant="ghost"
              onClick={() => router.push('/dashboard')}
              className="text-xs text-[#666666] hover:text-black"
            >
              Return to Dashboard
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      {/* 1. Top Horizontal Step Indicator */}
      <div className="overflow-x-auto rounded-2xl border border-[#e5e5e5] bg-white p-4 shadow-[0_10px_28px_rgba(8,27,88,0.06)] sm:p-6">
        <div className="flex min-w-[620px] items-center justify-between">
          {steps.map((step, idx) => {
            const isCompleted = idx < currentStepIndex;
            const isCurrent = idx === currentStepIndex;
            const isLocked = idx > maxUnlockedStepIndex;

            return (
              <React.Fragment key={step.id}>
                {/* Step Node */}
                <div
                  onClick={() => {
                    if (isLocked) return;
                    setCurrentStepIndex(idx);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className={`group flex items-center gap-3 select-none ${
                    isLocked ? 'cursor-not-allowed opacity-40' : 'cursor-pointer'
                  }`}
                  title={isLocked ? 'Please complete the previous sections and click Next to unlock this step.' : undefined}
                >
                  <div
                    className={`flex size-10 items-center justify-center rounded-xl text-xs font-bold transition-all ${
                      isCompleted
                        ? 'bg-[#13c2b6] font-bold text-black shadow-sm'
                        : isCurrent
                          ? 'bg-[#13c2b6] font-bold text-black shadow-md ring-4 ring-[#13c2b6]/25'
                          : 'border border-[#e5e5e5] bg-[#f6fbfe] text-[#666666]'
                    }`}
                  >
                    {isCompleted ? (
                      <Check className="size-4" />
                    ) : (
                      step.stepNumber
                    )}
                  </div>

                  <div className="space-y-0.5">
                    <span className="block text-[10px] font-bold tracking-wider text-[#666666] uppercase">
                      Step 0{step.stepNumber}
                    </span>
                    <span
                      className={`block text-xs font-semibold transition-colors ${
                        isCurrent
                          ? 'font-bold text-[#27b2d7]'
                          : isCompleted
                            ? 'font-medium text-black'
                            : 'text-[#666666]'
                      }`}
                    >
                      {step.shortTitle || step.title.split('&')[0].trim()}
                    </span>
                  </div>
                </div>

                {/* Connecting Line between steps */}
                {idx < steps.length - 1 && (
                  <div className="mx-3 h-0.5 flex-1 overflow-hidden rounded-full bg-[#e5e5e5] sm:mx-4">
                    <div
                      className={`h-full transition-all duration-300 ${
                        idx < currentStepIndex ? 'w-full bg-[#13c2b6]' : 'w-0'
                      }`}
                    />
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </div>

      {/* Main Form Grid: Left Step/Application Sidebar + Right Step Content */}
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-4">
        {/* 2. Left Vertical Step / Application Sidebar */}
        <aside className="space-y-4 lg:sticky lg:top-20 lg:col-span-1">
          {/* Application Metadata Card */}
          <Card className="rounded-2xl border-[#e5e5e5] bg-white shadow-[0_10px_28px_rgba(8,27,88,0.06)]">
            <CardHeader className="space-y-1 p-6 pb-3">
              <span className="block font-mono text-[10px] tracking-wider text-[#666666] uppercase">
                Dossier Identifier
              </span>
              <CardTitle className="flex items-center justify-between font-mono text-sm font-bold text-black">
                <span>{applicationId}</span>
                <Badge variant="inProgress" className="text-[9px]">
                  Draft
                </Badge>
              </CardTitle>
            </CardHeader>

            <CardContent className="space-y-4 p-6 pt-0 text-xs">
              {/* Step Progress Percentage */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-[#666666]">
                    Wizard Progress
                  </span>
                  <span className="font-extrabold text-[#13c2b6]">
                    {progressPercentage}%
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full border border-[#e5e5e5] bg-[#f6fbfe]">
                  <div
                    className="h-2 rounded-full bg-[#13c2b6] transition-all duration-300"
                    style={{ width: `${progressPercentage}%` }}
                  />
                </div>
              </div>

              {/* Vertical Step Checklist */}
              <div className="space-y-2 border-t border-[#e5e5e5] pt-3">
                <span className="block text-[10px] font-bold tracking-wider text-[#666666] uppercase">
                  Workflow Checklist
                </span>

                <div className="space-y-1.5">
                  {steps.map((step, idx) => {
                    const isCompleted = idx < currentStepIndex;
                    const isCurrent = idx === currentStepIndex;
                    const isLocked = idx > maxUnlockedStepIndex;

                    return (
                      <div
                        key={step.id}
                        onClick={() => {
                          if (isLocked) return;
                          setCurrentStepIndex(idx);
                          window.scrollTo({ top: 0, behavior: 'smooth' });
                        }}
                        className={`flex items-center justify-between gap-2 rounded-xl p-2.5 text-xs transition-colors ${
                          isLocked
                            ? 'cursor-not-allowed opacity-40 text-[#888888]'
                            : isCurrent
                              ? 'cursor-pointer border border-[#13c2b6] bg-[#f6fbfe] font-bold text-black shadow-sm'
                              : isCompleted
                                ? 'cursor-pointer text-black hover:bg-[#f6fbfe]'
                                : 'cursor-pointer text-[#666666]'
                        }`}
                        title={isLocked ? 'Please complete the previous sections and click Next to unlock this step.' : undefined}
                      >
                        <div className="flex items-center gap-2 truncate">
                          {isCompleted ? (
                            <CheckCircle2 className="size-3.5 shrink-0 text-[#13c2b6]" />
                          ) : (
                            <span className="flex size-4 shrink-0 items-center justify-center rounded-full border border-[#e5e5e5] bg-[#f6fbfe] font-mono text-[9px] text-[#666666]">
                              {step.stepNumber}
                            </span>
                          )}
                          <span className="truncate">
                            {step.shortTitle || step.title}
                          </span>
                        </div>

                        {isCurrent && (
                          <Badge
                            variant="inProgress"
                            className="px-1.5 py-0 text-[8px]"
                          >
                            Active
                          </Badge>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Save Draft Action */}
              <div className="space-y-2 border-t border-[#e5e5e5] pt-3">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleSaveDraft}
                  disabled={isSaving}
                  className="w-full gap-1.5 border-[#e5e5e5] bg-white text-xs font-semibold text-black hover:border-[#27b2d7] hover:bg-[#f6fbfe]"
                >
                  {isSaving ? (
                    <RefreshCw className="size-3.5 animate-spin text-[#13c2b6]" />
                  ) : (
                    <Save className="size-3.5 text-[#13c2b6]" />
                  )}
                  <span>{isSaving ? 'Saving...' : 'Save Draft'}</span>
                </Button>

                <span className="block text-center font-mono text-[10px] text-[#666666]">
                  {savedTime}
                </span>
              </div>
            </CardContent>
          </Card>

          {/* Institutional Help Support Badge */}
          <div className="space-y-1 rounded-2xl border border-[#e5e5e5] bg-[#f6fbfe] p-4 text-xs">
            <span className="flex items-center gap-1.5 font-bold text-black">
              <HelpCircle className="size-3.5 text-[#13c2b6]" />
              <span>Need Help?</span>
            </span>
            <p className="text-[11px] leading-relaxed text-[#666666]">
              HEC Verification Desk Hotline:{' '}
              <strong className="text-black">051-111-119-432</strong>
            </p>
          </div>
        </aside>

        {/* Right Column: Active Step Rendered Dynamically from SynapArk */}
        <div className="space-y-6 lg:col-span-3">
          {/* Step Title Header */}
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Badge
                variant="outline"
                className="border-[#87cbde]/50 bg-[#f6fbfe] text-xs font-semibold text-[#27b2d7]"
              >
                Step {currentStep?.stepNumber || 1} of {totalSteps}
              </Badge>
              <Badge variant="approved" className="gap-1 text-[10px]">
                <ShieldCheck className="size-3 text-[#13c2b6]" />
                Official SynapArk Form
              </Badge>
              <span className="hidden font-mono text-xs text-[#666666] sm:inline">
                Synapark Engine Protocol v{schema?.version || '1.0.2'}
              </span>
            </div>
            <h2 className="text-xl font-bold tracking-tight text-black sm:text-2xl">
              {currentStep?.title || schema?.title || 'Application Submission'}
            </h2>
            <p className="text-xs text-[#666666]">
              {currentStep?.description ||
                schema?.description ||
                'Fill in the required information according to your degree and records.'}
            </p>
          </div>

          {/* Submission Error Alert */}
          {submissionError && (
            <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs text-red-800">
              <AlertCircle className="size-4 shrink-0 text-red-600 mt-0.5" />
              <div className="space-y-1 flex-1">
                <p className="font-bold">Submission Failed</p>
                <p>{submissionError}</p>
              </div>
            </div>
          )}

          {/* Loading State */}
          {isLoading && (
            <Card className="rounded-2xl border-[#e5e5e5] bg-white p-12 text-center shadow-[0_10px_28px_rgba(8,27,88,0.06)]">
              <div className="flex flex-col items-center justify-center gap-3">
                <Loader2 className="size-8 animate-spin text-[#13c2b6]" />
                <p className="text-sm font-semibold text-black">
                  Connecting to SynapArk Workflow Engine...
                </p>
                <p className="text-xs text-[#666666]">
                  Retrieving active deployed start form schema and field definitions.
                </p>
              </div>
            </Card>
          )}

          {/* Schema Fetch Error State */}
          {!isLoading && schemaError && (
            <Card className="rounded-2xl border-red-200 bg-red-50/50 p-8 text-center shadow-sm">
              <div className="flex flex-col items-center justify-center gap-3 max-w-md mx-auto">
                <AlertCircle className="size-8 text-destructive" />
                <h3 className="text-sm font-bold text-destructive">
                  Workflow Engine Connection Failed
                </h3>
                <p className="text-xs text-red-700 leading-relaxed">
                  {schemaError}
                </p>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={fetchFormSchema}
                  className="gap-1.5 border-red-200 bg-white text-xs hover:bg-red-50"
                >
                  <RefreshCw className="size-3.5" />
                  <span>Retry Connection</span>
                </Button>
              </div>
            </Card>
          )}

          {/* Render Dynamic Form Step and Sections */}
          {!isLoading && !schemaError && currentStep && (
            <div className="space-y-6">
              {currentStep.sections.map((section) => (
                <Card
                  key={section.id}
                  className="rounded-2xl border-[#e5e5e5] bg-white shadow-[0_10px_28px_rgba(8,27,88,0.06)]"
                >
                  <CardHeader className="p-6 pb-4">
                    <div className="flex items-center gap-2">
                      <div className="size-2 rounded-full bg-[#13c2b6]" />
                      <CardTitle className="text-base font-bold text-black">
                        {section.title}
                      </CardTitle>
                    </div>
                    {section.description && (
                      <p className="text-xs text-[#666666] pt-1">
                        {section.description}
                      </p>
                    )}
                  </CardHeader>

                  <CardContent className="p-6 pt-0">
                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      {section.fields.map((field) => {
                        const isProtected = PROTECTED_IDENTITY_FIELDS.includes(
                          field.name
                        );

                        return (
                          <div
                            key={field.id || field.name}
                            className={
                              field.type === 'textarea' ||
                              field.type === 'file' ||
                              field.type === 'repeatable_group'
                                ? 'col-span-full'
                                : ''
                            }
                          >
                            <DynamicFieldRenderer
                              field={field}
                              value={formValues[field.name] ?? ''}
                              onChange={(val) =>
                                handleFieldChange(field.name, val)
                              }
                              formValues={formValues}
                              error={validationErrors[field.name]}
                              readOnly={isProtected}
                            />
                          </div>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}

          {/* 3. Bottom Navigation Bar */}
          {!isLoading && !schemaError && (
            <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#e5e5e5] bg-white p-4 shadow-[0_10px_28px_rgba(8,27,88,0.06)]">
              <Button
                type="button"
                variant="outline"
                onClick={handlePrevStep}
                disabled={currentStepIndex === 0}
                className="gap-1.5 border-[#e5e5e5] text-xs font-semibold text-black hover:border-[#27b2d7] hover:bg-[#f6fbfe]"
              >
                <ArrowLeft className="size-3.5" />
                <span>Previous Step</span>
              </Button>

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  onClick={handleSaveDraft}
                  className="hidden gap-1.5 text-xs font-medium text-[#666666] hover:bg-[#f6fbfe] hover:text-black sm:inline-flex"
                >
                  <Save className="size-3.5" />
                  <span>Save Progress</span>
                </Button>

                <Button
                  type="button"
                  onClick={handleNextStep}
                  disabled={isSubmitting}
                  className="gap-1.5 bg-[#13c2b6] text-xs font-bold text-black shadow-[0_10px_28px_rgba(8,27,88,0.08)] hover:bg-[#27b2d7]"
                >
                  {isSubmitting ? (
                    <>
                      <RefreshCw className="size-3.5 animate-spin" />
                      <span>Submitting Dossier...</span>
                    </>
                  ) : currentStepIndex === totalSteps - 1 ? (
                    <>
                      <Send className="size-3.5" />
                      <span>Submit Application for Scrutiny</span>
                    </>
                  ) : (
                    <>
                      <span>Next: Continue</span>
                      <ArrowRight className="size-3.5" />
                    </>
                  )}
                </Button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
