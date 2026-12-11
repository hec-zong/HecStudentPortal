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
import { portalService, isMockMode } from '@/services/portalService';
import {
  buildStudentPrefill,
  mergeStudentPrefill,
  needsSavedProfile,
} from '@/lib/student-prefill';
import {
  getAttestationDocuments,
  restoreUploadedDocuments,
  updateAttestationValue,
  type DocumentFeePolicy,
} from '@/lib/document-attestation';
import { useAppStore } from '@/store/use-app-store';
import type {
  SynaparkFormSchema,
  SynaparkStep,
  AttestedDegreeSelection,
} from '@/types/portal';
import { DEFAULT_ACADEMIC_RECORDS } from '@/components/dynamic-form/StepAcademicHistory';

// Preserved for backward-compatibility with tests and auxiliary utilities
export { StepPersonalDetails } from '@/components/dynamic-form/StepPersonalDetails';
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
  const [maxUnlockedStepIndex, setMaxUnlockedStepIndex] =
    React.useState<number>(0);
  const [formValues, setFormValues] = React.useState<Record<string, unknown>>(
    {}
  );
  const [validationErrors, setValidationErrors] = React.useState<
    Record<string, string>
  >({});
  const [savedTime, setSavedTime] = React.useState<string>(
    'Live WIRE Form Active'
  );
  const [isSaving, setIsSaving] = React.useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = React.useState<boolean>(false);
  const [submissionError, setSubmissionError] = React.useState<string | null>(
    null
  );
  const [applicationId, setApplicationId] =
    React.useState<string>(initialDraftId);
  const [submittedResult, setSubmittedResult] = React.useState<Awaited<
    ReturnType<typeof portalService.submitApplication>
  > | null>(null);
  const [challanState, setChallanState] = React.useState<{
    psid?: string;
    amountPkr?: number;
    status?: string;
    badge?: string;
    message?: string;
  } | null>(null);
  const [isProcessingPayment, setIsProcessingPayment] =
    React.useState<boolean>(false);
  const [paymentError, setPaymentError] = React.useState<string | null>(null);
  const [isRestoringDraft, setIsRestoringDraft] = React.useState(true);
  const [isRevision, setIsRevision] = React.useState(false);
  const [revisionNotes, setRevisionNotes] = React.useState('');

  // Restore saved in-progress draft from backend if available
  React.useEffect(() => {
    portalService
      .getActiveDraft(
        initialDraftId.includes('DRAFT') ? undefined : initialDraftId
      )
      .then((res) => {
        const rawDraft = res?.draft || res?.data;
        if (res?.success && rawDraft) {
          if (!['draft', 'resubmit_required'].includes(rawDraft.status))
            throw new Error('This application cannot be edited.');
          const resolvedId = rawDraft.applicationId || rawDraft.id;
          if (resolvedId) {
            setApplicationId(resolvedId);
          }
          const rawFormData = (rawDraft.formData ||
            rawDraft.degree_details ||
            {}) as Record<string, unknown>;
          const uploadedDocs = Array.isArray(rawDraft.documents)
            ? rawDraft.documents
            : [];
          if (Object.keys(rawFormData).length > 0 || uploadedDocs.length > 0) {
            const sanitized: Record<string, unknown> = {};
            for (const [k, v] of Object.entries(rawFormData)) {
              if (
                uploadedDocs.length === 0 &&
                typeof v === 'string' &&
                v.includes('storage.hec.gov.pk/mock/')
              ) {
                continue;
              }
              sanitized[k] = v;
            }
            const restored = restoreUploadedDocuments(
              sanitized,
              uploadedDocs,
              rawDraft.updatedAt || rawDraft.updated_at
            );
            setFormValues((prev) => ({
              ...prev,
              ...restored,
              ...Object.fromEntries(
                PROTECTED_IDENTITY_FIELDS.filter((key) => prev[key]).map(
                  (key) => [key, prev[key]]
                )
              ),
            }));
          }
          const stepIdx =
            typeof rawDraft.currentStepIndex === 'number'
              ? rawDraft.currentStepIndex
              : typeof rawDraft.current_step === 'number'
                ? Math.max(0, rawDraft.current_step - 1)
                : 0;
          if (rawDraft.status === 'resubmit_required') {
            setIsRevision(true);
            const notes = (rawDraft.histories ?? [])
              .filter((h) => h.to_status === 'resubmit_required')
              .sort((a, b) =>
                String(b.created_at ?? '').localeCompare(
                  String(a.created_at ?? '')
                )
              )[0]?.notes;
            setRevisionNotes(notes ?? '');
            setCurrentStepIndex(0);
            setMaxUnlockedStepIndex(stepIdx);
          } else if (stepIdx >= 0) {
            setCurrentStepIndex(stepIdx);
            setMaxUnlockedStepIndex(stepIdx);
          }
          const updated = rawDraft.updatedAt || rawDraft.updated_at;
          if (updated) {
            const date = new Date(updated);
            setSavedTime(
              `Draft restored from ${date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
            );
          }
          if (rawDraft.billing_payload?.psid) {
            setChallanState({
              psid: rawDraft.billing_payload.psid,
              amountPkr: rawDraft.billing_payload.amount_pkr,
              status: rawDraft.billing_payload.status,
              badge: rawDraft.billing_payload.badge,
            });
          }
        }
      })
      .catch((err) => {
        console.warn('Could not fetch active draft:', err);
        if (!initialDraftId.includes('DRAFT'))
          setSubmissionError(
            'Unable to load the selected application. Return to the dashboard and try again.'
          );
      })
      .finally(() => setIsRestoringDraft(false));
  }, [initialDraftId]);

  // Prefill verified student identity from session bootstrap
  React.useEffect(() => {
    const s = studentData?.student;
    if (s) {
      // Sync authenticated identity from the external session store without replacing draft data.
      // eslint-disable-next-line react-hooks/set-state-in-effect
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

  // Load WIRE Form schema from live Workflow Engine via backend
  const fetchFormSchema = React.useCallback(() => {
    setIsLoading(true);
    setSchemaError(null);
    portalService
      .getSynaparkForm(serviceId)
      .then(async (data) => {
        const serverPrefill = data?.prefill ?? data?.data?.prefill ?? {};
        // The form endpoint normally includes saved personal values. Recover missing
        // values from the authenticated profile endpoint, never from demo data.
        let profile: Record<string, unknown> | undefined;
        if (!isMockMode() && needsSavedProfile(data, serverPrefill)) {
          try {
            profile = await portalService.getStudentProfile();
          } catch (err) {
            console.warn('Saved student profile could not be retrieved:', err);
          }
        }
        const prefill = buildStudentPrefill(data, serverPrefill, profile);
        setFormValues((prev) => mergeStudentPrefill(data, prev, prefill));
        setSchema(data);
        setIsLoading(false);
      })
      .catch((err) => {
        console.error('Failed to load WIRE form schema:', err);
        setSchemaError(
          err?.message ||
            'Could not connect to WIRE Workflow Engine. Please check server status.'
        );
        setIsLoading(false);
      });
  }, [serviceId]);

  React.useEffect(() => {
    // Fetch only after draft restoration; the callback also controls the loading indicator.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (!isRestoringDraft) fetchFormSchema();
  }, [fetchFormSchema, isRestoringDraft]);

  const feePolicy = (
    schema as (SynaparkFormSchema & { feePolicy?: DocumentFeePolicy }) | null
  )?.feePolicy;
  const attestationDocuments = getAttestationDocuments(
    feePolicy,
    formValues,
    schema?.steps
  );
  const selectedFeeCount = attestationDocuments.filter(
    (doc) => doc.selected
  ).length;
  const selectedFeeTotal =
    Math.round(selectedFeeCount * (feePolicy?.unit_fee_pkr ?? 0) * 100) / 100;
  const selectionLocked =
    isRestoringDraft || Boolean(challanState?.psid) || isProcessingPayment;
  const hasUploadedDocument = (key: string) =>
    attestationDocuments.some((doc) => doc.key === key && doc.available);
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

      if (
        selectionLocked &&
        (feePolicy?.fields[field] ||
          (!isRevision &&
            Object.values(feePolicy?.upload_fields ?? {}).includes(field)))
      )
        return;
      setFormValues((prev) => {
        const next =
          isRevision &&
          Object.values(feePolicy?.upload_fields ?? {}).includes(field)
            ? { ...prev, [field]: value }
            : updateAttestationValue(prev, field, value, feePolicy);
        if (field === 'degree_institute' && prev[field] !== value) {
          next.degree_campus = '';
        }
        return next;
      });

      // Clear validation error on change
      setValidationErrors((prev) => {
        if (!prev[field]) return prev;
        const next = { ...prev };
        delete next[field];
        return next;
      });
    },
    [formValues, feePolicy, selectionLocked, isRevision]
  );

  const handleSaveDraft = async () => {
    setIsSaving(true);
    try {
      const selections =
        (formValues.attestationSelection as AttestedDegreeSelection[]) || [];
      const cleanAppId =
        applicationId && !applicationId.includes('DRAFT')
          ? applicationId
          : undefined;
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
        if (
          feePolicy?.enabled &&
          (feePolicy.fields[f.name] || f.name === 'fee_notice')
        )
          continue;
        const isReq = Boolean(
          f.name === 'degree_campus' ||
          f.validation?.required ||
          (f as { required?: boolean }).required
        );
        if (
          f.name === 'degree_campus' &&
          schema?.campusOptionsByUniversity &&
          !schema.campusOptionsByUniversity[
            String(formValues.degree_institute ?? '')
          ]?.some((o) => o.value === formValues[f.name])
        ) {
          errors[f.name] = 'Select a valid campus for your university.';
          continue;
        }
        if (isReq) {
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
        const cleanAppId =
          applicationId && !applicationId.includes('DRAFT')
            ? applicationId
            : undefined;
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
        console.warn(
          'Auto-save on section step advance encountered an error:',
          err
        );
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

  const ensureDraftApplicationId =
    React.useCallback(async (): Promise<string> => {
      if (applicationId && !applicationId.includes('DRAFT')) {
        return applicationId;
      }
      const draftRes = await portalService.saveDraft({
        serviceId,
        stepIndex: currentStepIndex,
        formData: formValues,
        degree_details: formValues,
        profile_snapshot: formValues,
      });
      const resolvedId = draftRes?.applicationId || draftRes?.data?.id || '';
      if (!resolvedId) {
        throw new Error(
          'Could not initialize application draft for document upload.'
        );
      }
      setApplicationId(resolvedId);
      return resolvedId;
    }, [applicationId, serviceId, currentStepIndex, formValues]);

  const handleFileUpload = React.useCallback(
    async (fieldName: string, file: File): Promise<string> => {
      const draftId = await ensureDraftApplicationId();
      const uploadRes = await portalService.uploadApplicationDocument(
        draftId,
        fieldName,
        file
      );
      const docId = uploadRes?.data?.id;
      const objKey = uploadRes?.data?.object_key;
      if (
        !uploadRes.success ||
        !docId ||
        !objKey ||
        uploadRes.data?.disk !== 'ceph'
      ) {
        throw new Error('Upload was not confirmed by the storage API.');
      }
      return `/api/v1/student/documents/${docId}`;
    },
    [ensureDraftApplicationId]
  );

  const handleGenerateChallan = async () => {
    if (feePolicy?.enabled && selectedFeeCount === 0) {
      setPaymentError('Select at least one uploaded document for attestation.');
      return;
    }
    setIsProcessingPayment(true);
    setPaymentError(null);
    try {
      const draftId = await ensureDraftApplicationId();
      const paymentValues = { ...formValues };
      for (const key of Object.keys(feePolicy?.fields || {})) {
        if (!hasUploadedDocument(key)) paymentValues[key] = false;
      }
      setFormValues(paymentValues);
      await portalService.saveDraft({
        applicationId: draftId,
        stepIndex: currentStepIndex,
        formData: paymentValues,
      });
      const res = await portalService.createOrGetChallan({
        application_id: draftId,
      });
      setChallanState({
        psid: res?.psid || res?.data?.psid,
        amountPkr: res?.amount_pkr ?? res?.data?.amount_pkr ?? res?.totalAmount,
        status: res?.status || 'pending',
        badge: res?.badge || res?.data?.badge,
        message: res?.message,
      });
    } catch (err) {
      setPaymentError(
        err instanceof Error ? err.message : 'Unable to generate fee challan.'
      );
    } finally {
      setIsProcessingPayment(false);
    }
  };

  const handleVerifySandboxPayment = async () => {
    if (!challanState?.psid) return;
    setIsProcessingPayment(true);
    setPaymentError(null);
    try {
      const res = await portalService.submitPaidChallan({
        psid: challanState.psid,
        scenario: 'success',
      });
      setChallanState((prev) => ({
        ...prev,
        psid: res?.psid || prev?.psid,
        amountPkr: res?.amount_pkr ?? prev?.amountPkr,
        status:
          res?.success === true && res?.status === 'paid'
            ? 'paid'
            : res?.status === 'paid'
              ? 'pending'
              : res?.status || 'pending',
        badge: res?.badge || prev?.badge,
        message:
          res?.message ||
          (res?.success === true && res?.status === 'paid'
            ? 'Payment verified.'
            : 'Payment is not verified yet.'),
      }));
      setSubmissionError(null);
    } catch (err) {
      setPaymentError(
        err instanceof Error ? err.message : 'Payment verification failed.'
      );
    } finally {
      setIsProcessingPayment(false);
    }
  };

  const handleSubmitApplication = async () => {
    if (
      challanState?.status !== 'paid' ||
      !challanState?.psid ||
      isProcessingPayment
    ) {
      setSubmissionError(
        'Payment is not verified. Please complete payment and verify your challan before submitting.'
      );
      return;
    }
    if (feePolicy?.enabled && selectedFeeCount === 0) {
      setSubmissionError(
        'Select at least one uploaded document for attestation.'
      );
      return;
    }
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
      const studentName = String(
        formValues.student_full_name ||
          formValues.full_name ||
          formValues.fullName ||
          ''
      ).trim();
      const degreeTitle = String(
        formValues.degree_title ||
          formValues.degree_program_title ||
          formValues.program_title ||
          ''
      ).trim();
      const universityName = String(
        formValues.degree_institute ||
          formValues.degree_university_on_degree ||
          ''
      ).trim();
      const formatDateForSynapark = (d: unknown, fallback: string): string => {
        if (!d) return fallback;
        const str = String(d).trim();
        if (!str) return fallback;
        if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
        const parsed = new Date(str);
        if (isNaN(parsed.getTime())) return fallback;
        return parsed.toISOString().split('T')[0];
      };

      const degreeStartDate = formatDateForSynapark(
        formValues.degree_start_date,
        '2020-09-01'
      );
      const degreeEndDate = formatDateForSynapark(
        formValues.degree_end_date,
        '2024-06-30'
      );
      const dateOfBirth = formatDateForSynapark(
        formValues.date_of_birth || formValues.dateOfBirth,
        '2000-01-01'
      );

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
        degree_institute: formValues.degree_institute,
        passing_year: passingYear,
        degree_start_date: degreeStartDate,
        degree_end_date: degreeEndDate,
        date_of_birth: dateOfBirth,
        dateOfBirth: dateOfBirth,
      };

      const cleanAppId =
        applicationId && !applicationId.includes('DRAFT')
          ? applicationId
          : undefined;
      const res = await portalService.submitApplication({
        serviceId,
        applicationId: cleanAppId,
        formData: enrichedFormData,
        attestationSelection: selections,
      });

      try {
        await loadStudentBootstrap();
      } catch (loadErr) {
        console.warn(
          'Could not reload student bootstrap after submit:',
          loadErr
        );
      }

      setSubmittedResult(res);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (e: unknown) {
      console.error('Submission failed:', e);
      const errObj = e as Error & { fieldErrors?: Record<string, string> };
      const msg =
        e instanceof Error
          ? e.message
          : 'Failed to submit application to WIRE workflow. Please try again.';
      setSubmissionError(msg);
      if (errObj?.fieldErrors && Object.keys(errObj.fieldErrors).length > 0) {
        const matchedErrors: Record<string, string> = {};
        const allFieldNames = new Set(
          steps.flatMap((s) =>
            s.sections.flatMap((sec) => sec.fields.map((f) => f.name))
          )
        );
        for (const [k, v] of Object.entries(errObj.fieldErrors)) {
          if (allFieldNames.has(k)) {
            matchedErrors[k] = v;
          }
        }
        setValidationErrors(
          Object.keys(matchedErrors).length > 0
            ? matchedErrors
            : errObj.fieldErrors
        );
      }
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
          <h2 className="font-heading mt-4 text-2xl font-extrabold text-black">
            Application Submitted Successfully!
          </h2>
          <p className="mt-2 text-xs text-[#666666] sm:text-sm">
            Your degree attestation dossier has been formally registered in the
            WIRE Workflow Engine and HEC National Higher Education Register.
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
                {submittedResult.trackingId || submittedResult.applicationId}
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
              <React.Fragment key={step.id || step.stepId || `step-${idx}`}>
                {/* Step Node */}
                <div
                  onClick={() => {
                    if (isLocked) return;
                    setCurrentStepIndex(idx);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                  className={`group flex items-center gap-3 select-none ${
                    isLocked
                      ? 'cursor-not-allowed opacity-40'
                      : 'cursor-pointer'
                  }`}
                  title={
                    isLocked
                      ? 'Please complete the previous sections and click Next to unlock this step.'
                      : undefined
                  }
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
                            ? 'cursor-not-allowed text-[#888888] opacity-40'
                            : isCurrent
                              ? 'cursor-pointer border border-[#13c2b6] bg-[#f6fbfe] font-bold text-black shadow-sm'
                              : isCompleted
                                ? 'cursor-pointer text-black hover:bg-[#f6fbfe]'
                                : 'cursor-pointer text-[#666666]'
                        }`}
                        title={
                          isLocked
                            ? 'Please complete the previous sections and click Next to unlock this step.'
                            : undefined
                        }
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

        {/* Right Column: Active Step Rendered Dynamically from WIRE */}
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
                Official WIRE Form
              </Badge>
              <span className="hidden font-mono text-xs text-[#666666] sm:inline">
                WIRE Engine Protocol v{schema?.version || '1.0.2'}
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
          {isRevision && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
              Revision required. Review the officer remarks, correct the
              application and resubmit. Your existing paid document categories
              remain fixed; corrected files may be uploaded for the same
              categories.
              {revisionNotes && (
                <p className="mt-2 font-semibold">
                  Officer instructions: {revisionNotes}
                </p>
              )}
            </div>
          )}
          {submissionError && (
            <div className="flex items-start gap-3 rounded-2xl border border-red-200 bg-red-50 p-4 text-xs text-red-800">
              <AlertCircle className="mt-0.5 size-4 shrink-0 text-red-600" />
              <div className="flex-1 space-y-2">
                <p className="font-bold">Submission Failed</p>
                <p>{submissionError}</p>
                {Object.keys(validationErrors).length > 0 && (
                  <div className="space-y-1 border-t border-red-200/80 pt-1">
                    <p className="font-semibold text-red-900">
                      Fields requiring your attention:
                    </p>
                    <ul className="space-y-1">
                      {Object.entries(validationErrors).map(
                        ([fieldKey, errMsg]) => {
                          const matchedField = steps
                            .flatMap((s) =>
                              s.sections.flatMap((sec) => sec.fields)
                            )
                            .find((f) => f.name === fieldKey);
                          const label = matchedField?.label || fieldKey;
                          return (
                            <li key={fieldKey}>
                              <button
                                type="button"
                                onClick={() => {
                                  const el = document.getElementById(
                                    `field-${fieldKey}`
                                  );
                                  if (el) {
                                    el.scrollIntoView({
                                      behavior: 'smooth',
                                      block: 'center',
                                    });
                                  }
                                }}
                                className="text-left font-medium underline decoration-red-400 underline-offset-2 hover:text-red-950"
                              >
                                {label}: {errMsg}
                              </button>
                            </li>
                          );
                        }
                      )}
                    </ul>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Loading State */}
          {isLoading && (
            <Card className="rounded-2xl border-[#e5e5e5] bg-white p-12 text-center shadow-[0_10px_28px_rgba(8,27,88,0.06)]">
              <div className="flex flex-col items-center justify-center gap-3">
                <Loader2 className="size-8 animate-spin text-[#13c2b6]" />
                <p className="text-sm font-semibold text-black">
                  Connecting to WIRE Workflow Engine...
                </p>
                <p className="text-xs text-[#666666]">
                  Retrieving active deployed start form schema and field
                  definitions.
                </p>
              </div>
            </Card>
          )}

          {/* Schema Fetch Error State */}
          {!isLoading && schemaError && (
            <Card className="rounded-2xl border-red-200 bg-red-50/50 p-8 text-center shadow-sm">
              <div className="mx-auto flex max-w-md flex-col items-center justify-center gap-3">
                <AlertCircle className="text-destructive size-8" />
                <h3 className="text-destructive text-sm font-bold">
                  Workflow Engine Connection Failed
                </h3>
                <p className="text-xs leading-relaxed text-red-700">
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
              {currentStep.sections
                .filter((section) =>
                  section.fields.some(
                    (field) =>
                      !feePolicy?.enabled ||
                      (!feePolicy.fields[field.name] &&
                        field.name !== 'fee_notice')
                  )
                )
                .map((section, secIdx) => (
                  <Card
                    key={section.id || section.sectionId || `sec-${secIdx}`}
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
                        <p className="pt-1 text-xs text-[#666666]">
                          {section.description}
                        </p>
                      )}
                    </CardHeader>

                    <CardContent className="p-6 pt-0">
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        {section.fields.map((field) => {
                          const isProtected =
                            PROTECTED_IDENTITY_FIELDS.includes(field.name) &&
                            Boolean(
                              String(formValues[field.name] ?? '').trim()
                            );
                          const hasError = Boolean(
                            validationErrors[field.name]
                          );
                          if (
                            feePolicy?.enabled &&
                            (feePolicy.fields[field.name] ||
                              field.name === 'fee_notice')
                          )
                            return null;
                          const lockedUpload =
                            selectionLocked &&
                            !isRevision &&
                            Object.values(
                              feePolicy?.upload_fields ?? {}
                            ).includes(field.name);
                          return (
                            <div
                              key={field.id || field.name}
                              id={`field-${field.name}`}
                              className={`${
                                field.type === 'textarea' ||
                                field.type === 'file' ||
                                field.type === 'repeatable_group'
                                  ? 'col-span-full'
                                  : ''
                              } ${
                                hasError
                                  ? 'rounded-xl bg-red-50/40 p-2.5 ring-2 ring-red-400 transition-all'
                                  : ''
                              }`}
                            >
                              <DynamicFieldRenderer
                                field={
                                  field.name === 'degree_campus' &&
                                  schema?.campusOptionsByUniversity
                                    ? {
                                        ...field,
                                        options:
                                          schema.campusOptionsByUniversity[
                                            String(
                                              formValues.degree_institute ?? ''
                                            )
                                          ] ?? [],
                                        validation: {
                                          ...field.validation,
                                          required: true,
                                        },
                                      }
                                    : field
                                }
                                value={formValues[field.name] ?? ''}
                                onChange={(val) =>
                                  handleFieldChange(field.name, val)
                                }
                                formValues={formValues}
                                error={validationErrors[field.name]}
                                readOnly={isProtected || lockedUpload}
                                onUploadFile={handleFileUpload}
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

          {!isLoading &&
            !schemaError &&
            currentStep &&
            feePolicy?.enabled &&
            currentStepIndex === totalSteps - 1 && (
              <Card className="rounded-2xl border-[#e5e5e5] bg-white shadow-sm">
                <CardHeader className="p-6 pb-3">
                  <CardTitle className="text-base font-bold text-black">
                    Select Uploaded Documents for Attestation
                  </CardTitle>
                  <p className="text-xs text-[#666666]">
                    Choose only the documents you want attested. Each selected
                    document costs PKR {feePolicy.unit_fee_pkr.toLocaleString()}
                    .
                  </p>
                </CardHeader>
                <CardContent className="space-y-3 p-6 pt-0">
                  {selectionLocked && (
                    <p className="text-xs text-slate-600">
                      {isRestoringDraft
                        ? 'Restoring your saved documents...'
                        : 'Document selection is locked while a challan is being generated or has already been issued.'}
                    </p>
                  )}
                  {!attestationDocuments.some((doc) => doc.available) && (
                    <p className="rounded-xl bg-[#f6fbfe] p-3 text-xs text-[#666666]">
                      Upload an eligible document in the form above to enable
                      selection.
                    </p>
                  )}
                  {attestationDocuments
                    .filter((doc) => doc.available)
                    .map((doc) => (
                      <div key={doc.key}>
                        <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-[#e5e5e5] p-3 text-xs">
                          <input
                            type="checkbox"
                            className="size-4 accent-[#13c2b6]"
                            checked={doc.selected}
                            disabled={selectionLocked}
                            onChange={(event) =>
                              handleFieldChange(doc.key, event.target.checked)
                            }
                          />
                          <span className="flex-1 font-semibold">
                            {doc.label}
                            <span className="ml-2 font-normal text-[#666666]">
                              Uploaded
                            </span>
                          </span>
                          <span>
                            PKR {feePolicy.unit_fee_pkr.toLocaleString()}
                          </span>
                        </label>
                        {validationErrors[doc.key] && (
                          <p className="mt-1 text-xs text-red-700">
                            {validationErrors[doc.key]}
                          </p>
                        )}
                      </div>
                    ))}
                </CardContent>
              </Card>
            )}

          {/* Fee Challan & Payment Verification */}
          {!isLoading &&
            !schemaError &&
            currentStep &&
            (!feePolicy?.enabled || currentStepIndex === totalSteps - 1) && (
              <Card className="rounded-2xl border-[#e5e5e5] bg-white shadow-[0_10px_28px_rgba(8,27,88,0.06)]">
                <CardHeader className="p-6 pb-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <div className="size-2 rounded-full bg-[#13c2b6]" />
                      <CardTitle className="text-base font-bold text-black">
                        Fee Challan &amp; Payment Verification
                      </CardTitle>
                    </div>
                    {challanState?.badge && (
                      <Badge
                        variant="outline"
                        className="border-[#13c2b6]/40 bg-[#f6fbfe] text-[10px] text-[#27b2d7]"
                      >
                        {challanState.badge}
                      </Badge>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="space-y-3 p-6 pt-0">
                  {paymentError && (
                    <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-700">
                      {paymentError}
                    </div>
                  )}

                  {feePolicy?.enabled && (
                    <div className="rounded-xl border border-[#e5e5e5] p-3 text-xs font-semibold">
                      {selectedFeeCount} selected document(s) × PKR{' '}
                      {feePolicy.unit_fee_pkr.toLocaleString()} = PKR{' '}
                      {selectedFeeTotal.toLocaleString()}
                    </div>
                  )}
                  {!challanState?.psid ? (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e5e5e5] bg-[#f6fbfe] p-4">
                      <div className="text-xs text-[#666666]">
                        Generate your 1LINK PSID challan and verify payment
                        before final submission.
                      </div>
                      <Button
                        type="button"
                        size="sm"
                        disabled={
                          selectionLocked ||
                          (feePolicy?.enabled && selectedFeeCount === 0)
                        }
                        onClick={handleGenerateChallan}
                        className="bg-[#13c2b6] text-xs font-semibold text-white hover:bg-[#0fa99e]"
                      >
                        {isProcessingPayment
                          ? 'Generating...'
                          : 'Generate Fee Challan (PSID)'}
                      </Button>
                    </div>
                  ) : (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#13c2b6]/40 bg-[#f6fbfe] p-4">
                      <div className="space-y-1 text-xs">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-black">
                            PSID:{' '}
                            <span className="font-mono">
                              {challanState.psid}
                            </span>
                          </span>
                          <Badge
                            variant={
                              challanState.status === 'paid'
                                ? 'approved'
                                : 'outline'
                            }
                            className="text-[10px]"
                          >
                            {challanState.status === 'paid'
                              ? 'Payment Verified'
                              : 'Pending Payment'}
                          </Badge>
                        </div>
                        {challanState.amountPkr !== undefined && (
                          <p className="text-[#666666]">
                            Amount:{' '}
                            <span className="font-semibold text-black">
                              PKR {challanState.amountPkr}
                            </span>
                          </p>
                        )}
                      </div>

                      {challanState.status !== 'paid' && (
                        <Button
                          type="button"
                          size="sm"
                          disabled={isProcessingPayment}
                          onClick={handleVerifySandboxPayment}
                          className="bg-[#13c2b6] text-xs font-semibold text-white hover:bg-[#0fa99e]"
                        >
                          {isProcessingPayment
                            ? 'Verifying...'
                            : 'Pay & Verify Challan (Sandbox)'}
                        </Button>
                      )}
                    </div>
                  )}
                </CardContent>
              </Card>
            )}

          {!isLoading &&
            !schemaError &&
            currentStepIndex === totalSteps - 1 &&
            (challanState?.status !== 'paid' || !challanState?.psid) && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-xl border border-amber-300 bg-amber-50 p-4 text-xs text-amber-900"
              >
                <AlertCircle className="size-4 shrink-0" />
                <div>
                  <p className="font-bold">Payment verification required</p>
                  <p className="mt-1">
                    Your application cannot be submitted until payment is
                    successfully verified. Generate your challan, complete
                    payment, and verify it. You can still save your progress.
                  </p>
                </div>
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
                  disabled={
                    isSubmitting ||
                    isProcessingPayment ||
                    (currentStepIndex === totalSteps - 1 &&
                      (challanState?.status !== 'paid' || !challanState?.psid))
                  }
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
