import { requiredEnv } from '@/lib/required-env';
import { sessionFetch } from '@/lib/portal-session';
import type {
  StudentBootstrapData,
  StudentProfile,
  UploadedApplicationDocument,
  OverallApplicationStatus,
  SynaparkFormSchema,
  ApplicationSummary,
  ApplicationDetail,
  PqrUniversity,
  PqrMasterData,
  EChallan,
  CreateChallanPayload,
  SubmitPaidChallanPayload,
  ResubmitDocumentPayload,
  ApplicationSubmitPayload,
  PaymentMode,
  ActiveDraftResponse,
  SaveDraftPayload,
  SaveDraftResponse,
} from '@/types/portal';

import synaparkFormFixture from '@/mocks/synapark-attestation-form.json';
import pqrDataFixture from '@/mocks/pqr-data.json';
import studentPortalFixture from '@/mocks/student-portal-data.json';

// Helper to determine whether the service is running in mock mode
export function isMockMode(): boolean {
  if (typeof process !== 'undefined') {
    const mockEnv = process.env.NEXT_PUBLIC_USE_MOCK;
    if (mockEnv !== undefined) {
      return mockEnv === 'true' || mockEnv === '1';
    }
    if (process.env.NODE_ENV === 'test') {
      return true;
    }
    return false; // Default to live backend for actual student usage
  }
  return false;
}

// Configurable API base URL for live backend handoff
export function getApiBaseUrl(): string {
  return requiredEnv(
    process.env.NEXT_PUBLIC_API_BASE_URL,
    'NEXT_PUBLIC_API_BASE_URL'
  );
}

// Standard authenticated headers for student requests
export function getAuthHeaders(): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };
  if (typeof window !== 'undefined') {
    const token = localStorage.getItem('hec_student_token');
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }
    const studentId = localStorage.getItem('hec_student_id');
    if (studentId) {
      headers['X-Student-Id'] = studentId;
    }
    const studentEmail = localStorage.getItem('hec_student_email');
    if (studentEmail) {
      headers['X-Student-Email'] = studentEmail;
    }
    const studentCnic = localStorage.getItem('hec_student_cnic');
    if (studentCnic) {
      headers['X-Student-Cnic'] = studentCnic;
    }
  }
  return headers;
}

// Simulates realistic network round-trip latency
async function simulateLatency(ms = 180): Promise<void> {
  if (typeof window !== 'undefined' || process.env.NODE_ENV !== 'test') {
    await new Promise((resolve) => setTimeout(resolve, ms));
  }
}

// In-memory clone of mock application details to simulate stateful mutations during session
const inMemoryApplications: Record<string, ApplicationDetail> = JSON.parse(
  JSON.stringify(studentPortalFixture.applicationsDetail)
);

/**
 * =============================================================================
 * HEC PORTAL SERVICE - SWAPPABLE SERVICE LAYER
 * =============================================================================
 *
 * In Mock Mode (NEXT_PUBLIC_USE_MOCK=true):
 *   Returns enriched fixtures with realistic latency.
 *
 * In Live Mode (NEXT_PUBLIC_USE_MOCK=false):
 *   Transparently proxies requests to the backend endpoints (WIRE engine,
 *   PQR registry, and 1-Link PSID billing API).
 */
type RawStudentProfile = Partial<StudentProfile> &
  Record<string, unknown> & {
    full_name?: string;
    phone?: string;
    address?: string;
    email_verified?: boolean;
    emailVerified?: boolean;
    profile_data?: Record<string, string>;
    profileData?: Record<string, string>;
    avatarUrl?: string;
    qualifications?: {
      id: string;
      institution: string;
      degreeTitle: string;
      level?: string;
      passingYear?: number | string;
      rollNumber?: string;
      status?: string;
      isAttested?: boolean;
    }[];
  };

export interface ApplicationDossier {
  applicationNumber: string;
  status: string;
  statusLabel?: string;
  trackingId: string;
  submittedAt: string;
  degreeTitle?: string;
  degreeLevel?: string;
  universityName?: string;
  passingYear?: string | number;
  rollNumber?: string;
  totalMarksCgpa?: string | number;
  obtainedMarksCgpa?: string | number;
  matricInstitute?: string;
  matricBoard?: string;
  interInstitute?: string;
  interBoard?: string;
  applicant?: Partial<
    Record<
      | 'fullName'
      | 'fatherName'
      | 'cnic'
      | 'email'
      | 'phone'
      | 'dob'
      | 'address'
      | 'city',
      string
    >
  >;
  challan?: Partial<{
    challanNumber: string;
    psid: string;
    totalAmount: number;
    amount: number;
  }>;
  documents?: { key?: string; label: string; fileName: string; url: string }[];
}

type RawApplicationSummary = Partial<ApplicationSummary> & {
  trackingId?: string;
  application_number?: string;
  degree_details?: { degree_program_title?: string };
  current_step_name?: string;
  submitted_at?: string;
  updated_at?: string;
  billing_payload?: { amount_pkr?: number };
  degreeCount?: number;
};

type BillingResponseFields = {
  amount_pkr?: number;
  badge?: string;
  message?: string;
  data?: { psid?: string; amount_pkr?: number; badge?: string };
};

function normalizeStudentProfile(raw: RawStudentProfile) {
  const p = raw.profile_data ?? raw.profileData ?? {};
  return {
    ...raw,
    id: raw.id == null ? '' : String(raw.id),
    fullName: raw.full_name ?? raw.fullName ?? '',
    fatherOrHusbandName: p.father_name ?? raw.fatherOrHusbandName ?? '',
    dateOfBirth: String(p.date_of_birth ?? raw.dateOfBirth ?? '').slice(0, 10),
    gender: p.gender ?? raw.gender ?? '',
    maritalStatus: p.marital_status ?? raw.maritalStatus ?? '',
    nationality: p.nationality_country ?? raw.nationality ?? '',
    domicileProvince: p.domicile_province ?? raw.domicileProvince ?? '',
    domicileDistrict: p.domicile_district ?? raw.domicileDistrict ?? '',
    mobileNumber:
      raw.phone || p.contact_phone || p.phone_number || raw.mobileNumber || '',
    postalAddress: {
      ...raw.postalAddress,
      line1: raw.address || p.contact_address || raw.postalAddress?.line1 || '',
      city: p.contact_city ?? raw.postalAddress?.city ?? '',
      postalCode: p.contact_postal_code ?? raw.postalAddress?.postalCode ?? '',
      district: p.contact_district ?? '',
      country: p.contact_country ?? '',
    },
    isEmailVerified:
      raw.email_verified ?? raw.emailVerified ?? raw.isEmailVerified ?? false,
  };
}

export const portalService = {
  /**
   * Fetch initial student session state (Profile, HEC Wallet, Pending Tasks).
   */
  async getStudentBootstrap(
    userType?: 'returning' | 'first_time'
  ): Promise<StudentBootstrapData> {
    if (isMockMode()) {
      await simulateLatency(150);
      if (userType === 'first_time') {
        return studentPortalFixture.firstTimeUserBootstrap as unknown as StudentBootstrapData;
      }
      return studentPortalFixture.returningUserBootstrap as unknown as StudentBootstrapData;
    }

    const res = await sessionFetch(`${getApiBaseUrl()}/student/bootstrap`, {
      headers: getAuthHeaders(),
      cache: 'no-store',
    });
    if (!res.ok) throw new Error(`Bootstrap failed: HTTP ${res.status}`);
    const json = await res.json();
    const data = json.data ?? json;
    return { ...data, student: normalizeStudentProfile(data.student ?? {}) };
  },

  /**
   * Fetch student profile and verified academic qualifications from database.
   */
  async getStudentProfile() {
    const res = await sessionFetch(`${getApiBaseUrl()}/student/profile`, {
      headers: getAuthHeaders(),
      cache: 'no-store',
    });
    if (!res.ok) throw new Error(`Profile fetch failed: HTTP ${res.status}`);
    const json = await res.json();
    return normalizeStudentProfile(json.data || json);
  },

  /**
   * Save updated student profile details to database.
   */
  async updateStudentProfile(
    payload: Record<string, unknown>
  ): Promise<unknown> {
    const res = await sessionFetch(`${getApiBaseUrl()}/student/profile`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify({
        full_name: payload.fullName,
        phone: payload.mobileNumber,
        address: payload.postalAddress,
        profile_data: {
          father_name: payload.fatherName,
          contact_city: payload.city,
          contact_postal_code: payload.postalCode,
          date_of_birth: payload.dateOfBirth,
          nationality_country: payload.nationality,
          domicile_province: payload.domicileProvince,
          domicile_district: payload.domicileDistrict,
        },
      }),
    });
    if (!res.ok) throw new Error(`Profile update failed: HTTP ${res.status}`);
    return res.json();
  },

  /**
   * Fetch the dynamic WIRE JSON Form Schema for a given service.
   */
  async getSynaparkForm(
    serviceId = 'hec-degree-attestation-v2'
  ): Promise<SynaparkFormSchema> {
    if (isMockMode()) {
      await simulateLatency(120);
      return synaparkFormFixture as unknown as SynaparkFormSchema;
    }

    const res = await sessionFetch(
      `${getApiBaseUrl()}/synapark/form/${serviceId}`,
      {
        headers: getAuthHeaders(),
        cache: 'no-store',
      }
    );
    if (!res.ok) throw new Error(`WIRE Form failed: HTTP ${res.status}`);
    return res.json();
  },

  /**
   * Fetch all applications submitted by the current authenticated student.
   */
  async getApplications(): Promise<ApplicationSummary[]> {
    if (isMockMode()) {
      await simulateLatency(150);
      return studentPortalFixture.returningUserBootstrap
        .recentApplications as ApplicationSummary[];
    }

    const res = await sessionFetch(`${getApiBaseUrl()}/synapark/applications`, {
      headers: getAuthHeaders(),
    });
    if (!res.ok)
      throw new Error(`Applications fetch failed: HTTP ${res.status}`);
    const json = await res.json();
    const list = Array.isArray(json)
      ? json
      : Array.isArray(json?.data)
        ? json.data
        : [];
    return list.map((a: RawApplicationSummary) => ({
      ...a,
      id: String(a.id ?? ''),
      trackingId: a.trackingId || a.application_number || String(a.id ?? ''),
      serviceName:
        a.serviceName ||
        a.degree_details?.degree_program_title ||
        'Degree Attestation',
      currentStage:
        a.currentStage || a.current_step_name || a.status || 'Draft',
      status: a.status || 'draft',
      submittedAt:
        a.submittedAt ||
        a.submitted_at ||
        a.updated_at ||
        new Date().toISOString(),
      amountPaid: Number(a.amountPaid ?? a.billing_payload?.amount_pkr ?? 0),
      degreeCount: Number(a.degreeCount ?? 1),
    }));
  },

  /**
   * Fetch granular tracking pipeline & reviewer comment/rejection trail for an application.
   */
  async getApplicationTrack(applicationId: string): Promise<ApplicationDetail> {
    if (!applicationId) {
      throw new Error('Application ID is required');
    }

    if (isMockMode()) {
      await simulateLatency(160);
      const app =
        inMemoryApplications[applicationId] ||
        inMemoryApplications['#APP-2024-9981'];
      if (!app) {
        throw new Error(`Application ${applicationId} not found`);
      }
      return app;
    }

    const res = await sessionFetch(
      `${getApiBaseUrl()}/synapark/applications/${encodeURIComponent(applicationId)}/track`,
      {
        headers: getAuthHeaders(),
      }
    );
    if (!res.ok) {
      throw new Error(`Tracking failed: HTTP ${res.status}`);
    }
    const json = await res.json();
    const d = json?.data || json;
    const deg = d.degree_details || {};
    const stepKey = String(d.currentStep || 'hec_scrutiny').toLowerCase();
    const rawStatus = String(d.status || 'submitted').toLowerCase();

    const stepOrder = [
      'hec_scrutiny',
      'university_l1',
      'university_l2',
      'hec_attestation',
    ];
    const currentIdx =
      rawStatus === 'approved' ? 3 : Math.max(0, stepOrder.indexOf(stepKey));

    const stageLabels = [
      { stage: 'scrutiny', name: 'HEC Initial Scrutiny' },
      { stage: 'l1_controller', name: 'University Controller L1' },
      { stage: 'l2_controller', name: 'University Controller L2' },
      { stage: 'attestation', name: 'HEC Final Attestation' },
    ];

    const stages = stageLabels.map((s, idx) => {
      let stageStatus:
        | 'approved'
        | 'in_progress'
        | 'pending'
        | 'rejected'
        | 'resubmit_required' = 'pending';
      if (rawStatus === 'approved') {
        stageStatus = 'approved';
      } else if (idx < currentIdx) {
        stageStatus = 'approved';
      } else if (idx === currentIdx) {
        stageStatus =
          rawStatus === 'rejected'
            ? 'rejected'
            : rawStatus === 'resubmit_required'
              ? 'resubmit_required'
              : 'in_progress';
      }
      return {
        stage: s.stage,
        stageName: s.name,
        title: s.name,
        status: stageStatus,
        reviewerName: idx < currentIdx ? 'Verified Officer' : 'Assigned Queue',
        timestamp: idx === 0 ? d.submittedAt : undefined,
      };
    });

    const commentsTrail = [
      ...(Array.isArray(d.remarks)
        ? d.remarks.map(
            (r: {
              id: string;
              field_key?: string;
              comment?: string;
              created_at?: string;
            }) => ({
              id: String(r.id),
              stage: stageLabels[currentIdx].stage,
              stageName: d.currentStepName || stageLabels[currentIdx].name,
              reviewerName: 'Reviewing Officer',
              reviewerRole: 'HEC / University Officer',
              status:
                rawStatus === 'resubmit_required'
                  ? 'resubmit_required'
                  : 'info',
              comment: `${r.field_key ? `${r.field_key}: ` : ''}${r.comment || ''}`,
              timestamp:
                r.created_at || d.submittedAt || new Date().toISOString(),
            })
          )
        : []),
    ];

    const docs = Array.isArray(d.documents) ? d.documents : [];
    const totalAmount = Number(d.billing_payload?.amount_pkr ?? 0);

    return {
      id: String(d.applicationId || applicationId),
      trackingId:
        d.applicationNumber || String(d.applicationId || applicationId),
      serviceType: deg.degree_program_title || 'Degree Attestation Application',
      overallStatus:
        rawStatus === 'submitted'
          ? 'in_progress'
          : (rawStatus as OverallApplicationStatus),
      submittedAt: d.submittedAt || new Date().toISOString(),
      currentStage: stageLabels[currentIdx].stage,
      currentStageIndex: currentIdx,
      totalStages: 4,
      stages,
      commentsTrail,
      rejectionTrails: [],
      selectedDegrees: [
        {
          academicRecordId: String(d.applicationId || applicationId),
          programTitle:
            deg.degree_program_title || 'Degree Attestation Application',
          universityOrBoard:
            d.university?.name || deg.degree_institute || 'University',
          passingYear: deg.passing_year || '',
          rollNumber: deg.degree_roll_number || 'N/A',
          itemTotal: totalAmount,
          selectedDocuments: docs.map((doc: UploadedApplicationDocument) => ({
            id: String(doc.id),
            type: doc.document_type || 'Document',
            originalName: doc.original_name || doc.document_type || 'Document',
            mimeType: doc.mime_type || '',
            attestOriginal: true,
            copiesCount: 1,
          })),
        },
      ],
      challan: {
        psid: d.billing_payload?.psid || 'N/A',
        totalAmount,
      },
      uploadedDocuments: docs,
    } as unknown as ApplicationDetail;
  },

  /**
   * Download a student's uploaded document from Ceph with Bearer auth.
   */
  async downloadStudentDocument(
    docId: string,
    fileName: string
  ): Promise<void> {
    const res = await sessionFetch(
      `${getApiBaseUrl()}/documents/${encodeURIComponent(docId)}/download`,
      { headers: getAuthHeaders() }
    );
    if (!res.ok) {
      throw new Error(`Document download failed: HTTP ${res.status}`);
    }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName || `document-${docId}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  },

  /**
   * Fetch full submitted application details (degree data, applicant profile, uploaded documents, challan).
   */
  async getApplicationDetail(
    applicationId: string
  ): Promise<ApplicationDossier> {
    if (!applicationId) {
      throw new Error('Application ID is required');
    }

    const res = await sessionFetch(
      `${getApiBaseUrl()}/synapark/applications/${encodeURIComponent(applicationId)}`,
      {
        headers: getAuthHeaders(),
      }
    );
    if (!res.ok) {
      throw new Error(`Application fetch failed: HTTP ${res.status}`);
    }
    const json = await res.json();
    return json.data || json;
  },

  /**
   * Fetch accredited universities from Pakistan Qualification Register (PQR).
   */
  async getPqrUniversities(
    query?: string,
    province?: string
  ): Promise<PqrUniversity[]> {
    if (isMockMode()) {
      await simulateLatency(100);
      let list = pqrDataFixture.universities as PqrUniversity[];
      if (province) {
        list = list.filter(
          (u) => u.province.toLowerCase() === province.toLowerCase()
        );
      }
      if (query && query.trim()) {
        const q = query.toLowerCase().trim();
        list = list.filter(
          (u) =>
            u.name.toLowerCase().includes(q) ||
            u.shortName.toLowerCase().includes(q) ||
            u.city.toLowerCase().includes(q)
        );
      }
      return list;
    }

    const searchParams = new URLSearchParams();
    if (query) searchParams.set('search', query);
    if (province) searchParams.set('province', province);

    const res = await sessionFetch(
      `${getApiBaseUrl()}/pqr/universities?${searchParams.toString()}`,
      { headers: getAuthHeaders() }
    );
    if (!res.ok)
      throw new Error(`PQR Universities fetch failed: HTTP ${res.status}`);
    return res.json();
  },

  /**
   * Fetch entire PQR Master Data including universities, degree levels, programs, and boards.
   */
  async getPqrMasterData(): Promise<PqrMasterData> {
    if (isMockMode()) {
      await simulateLatency(120);
      return pqrDataFixture as unknown as PqrMasterData;
    }

    const res = await sessionFetch(`${getApiBaseUrl()}/pqr/master-data`, {
      headers: getAuthHeaders(),
    });
    if (!res.ok)
      throw new Error(`PQR Master Data fetch failed: HTTP ${res.status}`);
    return res.json();
  },

  /**
   * Generate or retrieve 1-Link PSID E-Challan based on selected documents.
   */
  async createOrGetChallan(
    payload: CreateChallanPayload | { application_id: string }
  ): Promise<EChallan & BillingResponseFields> {
    if (isMockMode()) {
      await simulateLatency(200);

      // Compute total amount based on documents
      let totalAmount = 0;
      const itemsBreakdown = [];

      for (const deg of 'degrees' in payload ? payload.degrees : []) {
        for (const doc of deg.selectedDocuments) {
          if (doc.attestOriginal) {
            totalAmount += doc.originalFee;
            itemsBreakdown.push({
              description: `Original ${doc.type} (${deg.degreeLevel})`,
              quantity: 1,
              unitPrice: doc.originalFee,
              total: doc.originalFee,
            });
          }
          if (doc.copiesCount > 0) {
            const copiesCost = doc.copiesCount * doc.copyFee;
            totalAmount += copiesCost;
            itemsBreakdown.push({
              description: `${doc.type} Photocopy (${deg.degreeLevel})`,
              quantity: doc.copiesCount,
              unitPrice: doc.copyFee,
              total: copiesCost,
            });
          }
        }
      }

      if (totalAmount === 0) totalAmount = 1000;

      const random10 = Math.floor(1000000000 + Math.random() * 9000000000);
      const challanNumber = `HEC-CH-2024-${Math.floor(10000 + Math.random() * 90000)}`;
      const psid = `10009${random10}01`; // 17 digits: 1-Link PSID standard

      const now = new Date();
      const dueDate = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

      const challan: EChallan = {
        challanNumber,
        psid,
        applicationId:
          'applicationId' in payload
            ? payload.applicationId
            : payload.application_id,
        studentCnic: '35202-1928374-1',
        studentName: 'Hamza Tariq Malik',
        issueDate: now.toISOString().split('T')[0],
        dueDate: dueDate.toISOString().split('T')[0],
        itemsBreakdown,
        totalAmount,
        currency: 'PKR',
        status: 'unpaid',
        paymentMode: '1link_atm_mobile',
      };

      return challan;
    }

    const res = await sessionFetch(`${getApiBaseUrl()}/billing/challan`, {
      method: 'POST',
      headers: getAuthHeaders(),
      body: JSON.stringify(payload),
    });
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(
        json?.message || `Challan generation failed: HTTP ${res.status}`
      );
    }
    return json;
  },

  /**
   * Submit payment proof (receipt upload and transaction reference).
   */
  async submitPaidChallan(
    payload: SubmitPaidChallanPayload | { psid: string; scenario: string }
  ): Promise<
    {
      success: boolean;
      challan: EChallan;
      psid?: string;
      status?: string;
    } & BillingResponseFields
  > {
    if (isMockMode()) {
      await simulateLatency(250);
      const mockChallan: EChallan = {
        challanNumber:
          'challanNumber' in payload ? payload.challanNumber : payload.psid,
        psid: '10009823481239102',
        applicationId: '#APP-2024-9981',
        studentCnic: '35202-1928374-1',
        studentName: 'Hamza Tariq Malik',
        issueDate: '2026-11-20',
        dueDate: '2026-11-27',
        itemsBreakdown: [
          {
            description: 'Attestation Fee (Verified)',
            quantity: 1,
            unitPrice: 2700,
            total: 2700,
          },
        ],
        totalAmount: 2700,
        currency: 'PKR',
        status: 'paid',
        paymentMode: 'paymentMode' in payload ? payload.paymentMode : undefined,
        paidReceiptUrl:
          'paidReceiptUrl' in payload ? payload.paidReceiptUrl : undefined,
        paidAt: 'paidAt' in payload ? payload.paidAt : undefined,
        transactionReference:
          'transactionReference' in payload
            ? payload.transactionReference
            : undefined,
        bankBranch: 'bankBranch' in payload ? payload.bankBranch : undefined,
      };

      return { success: true, challan: mockChallan };
    }

    const res = await sessionFetch(
      `${getApiBaseUrl()}/billing/challan/verify-payment`,
      {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(payload),
      }
    );
    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(
        json?.message || `Payment submission failed: HTTP ${res.status}`
      );
    }
    return json;
  },

  /**
   * Student re-upload of a flagged document in response to reviewer comments.
   */
  async resubmitDocument(
    payload: ResubmitDocumentPayload
  ): Promise<{ success: boolean; application: ApplicationDetail }> {
    if (isMockMode()) {
      await simulateLatency(200);
      const app =
        inMemoryApplications[payload.applicationId] ||
        inMemoryApplications['#APP-2024-9981'];

      // Mark the corresponding rejection trail as resolved
      const trail = app.commentsTrail.find(
        (t) => t.id === payload.rejectionTrailId
      );
      if (trail) {
        trail.resolvedAt = new Date().toISOString();
        trail.reuploadedDocUrl = payload.newDocumentUrl;
        trail.studentResponseNote = payload.studentNote;
      }

      // Transition the stage back to in_progress
      const currentStageObj = app.stages.find(
        (s) => s.stage === app.currentStage
      );
      if (currentStageObj) {
        currentStageObj.status = 'in_progress';
      }
      app.overallStatus = 'in_progress';

      return { success: true, application: app };
    }

    const res = await sessionFetch(
      `${getApiBaseUrl()}/synapark/applications/${encodeURIComponent(payload.applicationId)}/resubmit`,
      {
        method: 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify(payload),
      }
    );
    if (!res.ok)
      throw new Error(`Document resubmission failed: HTTP ${res.status}`);
    return res.json();
  },

  /**
   * Fetch active in-progress draft application for the student.
   */
  async getActiveDraft(applicationId?: string): Promise<ActiveDraftResponse> {
    if (isMockMode()) {
      return { success: true, draft: null };
    }

    try {
      const res = await sessionFetch(
        `${getApiBaseUrl()}/synapark/applications/${applicationId ? encodeURIComponent(applicationId) : 'draft'}`,
        {
          headers: getAuthHeaders(),
          cache: 'no-store',
        }
      );
      if (!res.ok) throw new Error('Application could not be loaded');
      return res.json();
    } catch (error) {
      if (applicationId) throw error;
      return { success: true, draft: null };
    }
  },

  /**
   * Save incremental form section progress as a draft without creating duplicate records.
   */
  async saveDraft(payload: SaveDraftPayload): Promise<SaveDraftResponse> {
    if (isMockMode()) {
      await simulateLatency(150);
      return {
        success: true,
        applicationId: payload.applicationId || '#APP-2026-DRAFT',
        currentStepIndex: payload.stepIndex,
        message: 'Draft saved (mock)',
      };
    }

    const res = await sessionFetch(
      `${getApiBaseUrl()}/synapark/applications/${payload.applicationId && !payload.applicationId.includes('DRAFT') ? encodeURIComponent(payload.applicationId) + '/draft' : 'draft'}`,
      {
        method:
          payload.applicationId && !payload.applicationId.includes('DRAFT')
            ? 'PATCH'
            : 'POST',
        headers: getAuthHeaders(),
        body: JSON.stringify({
          ...payload,
          current_step: (payload.stepIndex ?? 0) + 1,
          degree_details: payload.formData,
          profile_snapshot: payload.formData,
        }),
      }
    );

    if (!res.ok) {
      let errorMessage = `Draft save failed: HTTP ${res.status}`;
      try {
        const errData = await res.json();
        if (errData?.message) errorMessage = errData.message;
      } catch {
        // Fallback
      }
      throw new Error(errorMessage);
    }

    const json = await res.json();
    return {
      ...json,
      applicationId:
        json.applicationId || json.data?.id || payload.applicationId || '',
    };
  },

  /**
   * Upload a real supporting document to Ceph via Laravel backend.
   */
  async uploadApplicationDocument(
    applicationId: string,
    documentType: string,
    file: File
  ): Promise<{
    success: boolean;
    data?: {
      id: string;
      object_key: string;
      original_name: string;
      document_type: string;
      disk: string;
    };
    message?: string;
  }> {
    const headers = { ...getAuthHeaders() };
    delete headers['Content-Type'];

    const formData = new FormData();
    formData.append('document_type', documentType);
    formData.append('file', file);

    const res = await sessionFetch(
      `${getApiBaseUrl()}/synapark/applications/${encodeURIComponent(applicationId)}/documents`,
      {
        method: 'POST',
        headers,
        body: formData,
      }
    );

    const json = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(
        json?.message || `Document upload failed: HTTP ${res.status}`
      );
    }
    return json;
  },

  /**
   * Submit complete WIRE Attestation application to worker portal.
   */
  async submitApplication(payload: ApplicationSubmitPayload): Promise<{
    success: boolean;
    applicationId: string;
    trackingId: string;
    challan: EChallan;
  }> {
    if (isMockMode()) {
      await simulateLatency(300);
      const appNum = Math.floor(1000 + Math.random() * 9000);
      const newAppId = `#APP-2026-${appNum}`;
      const trackingId = `HEC-SYN-${appNum}-ISB`;

      const challan = await this.createOrGetChallan({
        applicationId: newAppId,
        degrees: payload.attestationSelection || [],
      });

      if (payload.formData?.transactionReference) {
        challan.status = 'paid';
        challan.transactionReference = String(
          payload.formData.transactionReference
        );
        challan.paidReceiptUrl = String(
          payload.formData.paidReceiptUrl ||
            'https://storage.hec.gov.pk/mock/paid-challan.pdf'
        );
        challan.paidAt = String(
          payload.formData.paidAt || new Date().toISOString()
        );
        challan.paymentMode =
          (payload.formData.paymentMode as PaymentMode) || '1link_atm_mobile';
        challan.bankBranch = payload.formData.bankBranch as string | undefined;
      }

      const now = new Date().toISOString();
      const newApplication: ApplicationDetail = {
        id: newAppId,
        trackingId,
        serviceType: 'Degree & Transcript Attestation',
        submittedAt: now,
        overallStatus: 'in_progress',
        currentStage: 'scrutiny',
        currentStageIndex: 1,
        totalStages: 6,
        stages: [
          {
            stage: 'submitted',
            title: 'Application Received & Logged',
            description:
              'Application submitted via WIRE workflow engine with verified e-challan.',
            status: 'approved',
            startedAt: now,
            completedAt: now,
            assignedWorker: {
              name: 'WIRE Ingestion Bot',
              role: 'Automated Gateway',
              department: 'HEC Digital Services',
            },
          },
          {
            stage: 'scrutiny',
            title: 'Preliminary Scrutiny & NADRA Check',
            description:
              'Document validation, CNIC biometrics check, and PQR qualification verification.',
            status: 'in_progress',
            startedAt: now,
            assignedWorker: {
              name: 'Muhammad Asim',
              role: 'Scrutiny Officer',
              department: 'Scrutiny Wing',
            },
          },
          {
            stage: 'l1_controller',
            title: 'L1 Controller Review',
            description:
              'Academic qualification integrity check against university PQR gazettes.',
            status: 'pending',
            assignedWorker: {
              name: 'Dr. Farhan Qureshi',
              role: 'Assistant Director (Accreditation)',
              department: 'Degree Verification Division',
            },
          },
          {
            stage: 'l2_controller',
            title: 'L2 Controller Endorsement',
            description:
              'Final supervisory validation and forensic hologram authorization.',
            status: 'pending',
            assignedWorker: {
              name: 'Saima Nazir',
              role: 'Deputy Director (Attestation)',
              department: 'Attestation Directorate',
            },
          },
          {
            stage: 'attestation',
            title: 'Physical Embossing & QR Affixing',
            description:
              'Embossing physical parchment with HEC high-security hologram and dynamic QR code.',
            status: 'pending',
            assignedWorker: {
              name: 'Attestation Vault Officer',
              role: 'Security Officer',
              department: 'Security Vault',
            },
          },
          {
            stage: 'completed_dispatched',
            title: 'Courier Dispatch / Ready for Collection',
            description:
              'Physical documents handed to designated courier or made ready for collection.',
            status: 'pending',
          },
        ],
        commentsTrail: [],
        selectedDegrees: payload.attestationSelection || [],
        challan,
      };

      // Store in memory so tracking page can immediately locate this application
      inMemoryApplications[newAppId] = newApplication;

      // Also prepend to recent applications in returningUserBootstrap
      const recentList = studentPortalFixture.returningUserBootstrap
        .recentApplications as ApplicationSummary[];
      if (Array.isArray(recentList)) {
        recentList.unshift({
          id: newAppId,
          serviceName: 'Degree & Transcript Attestation',
          submittedAt: now,
          status: 'in_progress',
          statusLabel: 'Under Scrutiny',
          currentStage: 'Preliminary Scrutiny & NADRA Check',
          amountPaid: challan.totalAmount,
          actionRequired: false,
        });
      }

      return {
        success: true,
        applicationId: newAppId,
        trackingId,
        challan,
      };
    }

    const res = await sessionFetch(`${getApiBaseUrl()}/synapark/applications`, {
      method: 'POST',
      headers: {
        ...getAuthHeaders(),
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      let errorMessage = `Application submission failed: HTTP ${res.status}`;
      const fieldErrors: Record<string, string> = {};
      try {
        const errData = await res.json();
        if (errData?.message) {
          errorMessage = errData.message;
        }
        if (errData?.errors && typeof errData.errors === 'object') {
          for (const [key, value] of Object.entries(errData.errors)) {
            if (Array.isArray(value) && value[0]) {
              fieldErrors[key] = String(value[0]);
            } else if (typeof value === 'string' && value) {
              fieldErrors[key] = value;
            }
          }
        }
      } catch {
        // Fallback to generic message
      }
      const err = new Error(errorMessage) as Error & {
        fieldErrors?: Record<string, string>;
      };
      if (Object.keys(fieldErrors).length > 0) {
        err.fieldErrors = fieldErrors;
      }
      throw err;
    }
    const result = await res.json();
    return {
      ...result,
      applicationId: result.data?.id ?? result.applicationId,
      trackingId: result.data?.application_number ?? result.trackingId,
    };
  },

  /**
   * Fetch active browser sessions from Redis / Keycloak.
   */
  async getActiveSessions(): Promise<
    {
      id: string;
      deviceType: 'desktop' | 'mobile';
      os: string;
      browser: string;
      title: string;
      ipAddress: string;
      isCurrent: boolean;
      lastActive: string;
    }[]
  > {
    if (isMockMode()) {
      return [
        {
          id: 'curr-sess-01',
          deviceType: 'desktop',
          os: 'Windows',
          browser: 'Chrome',
          title: 'Windows Chrome Browser • Islamabad, Pakistan',
          ipAddress: '127.0.0.1',
          isCurrent: true,
          lastActive: 'Active Now',
        },
      ];
    }

    try {
      const res = await sessionFetch(`${getApiBaseUrl()}/student/sessions`, {
        headers: getAuthHeaders(),
      });
      if (!res.ok) return [];
      const json = await res.json();
      return json.sessions || [];
    } catch {
      return [];
    }
  },

  /**
   * Terminate a specific session.
   */
  async terminateSession(sessionId: string): Promise<boolean> {
    if (isMockMode()) return true;
    try {
      const res = await sessionFetch(
        `${getApiBaseUrl()}/student/sessions/${encodeURIComponent(sessionId)}`,
        {
          method: 'DELETE',
          headers: getAuthHeaders(),
        }
      );
      return res.ok;
    } catch {
      return false;
    }
  },
};
