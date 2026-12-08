import type { SynaparkStep } from '@/types/portal';

export interface DocumentFeePolicy {
  enabled: boolean;
  unit_fee_pkr: number;
  fields: Record<string, string>;
  upload_fields: Record<string, string>;
}

const documentReference =
  /^\/api\/v1\/student\/documents\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i;
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isDocumentReference(value: unknown): value is string {
  return typeof value === 'string' && documentReference.test(value);
}

export function restoreUploadedDocuments(
  values: Record<string, unknown>,
  documents: unknown[],
  draftUpdatedAt?: string
): Record<string, unknown> {
  const next = { ...values };
  const grouped = new Map<string, { id: string; createdAt: string }[]>();
  for (const raw of documents) {
    if (!raw || typeof raw !== 'object') continue;
    const doc = raw as Record<string, unknown>;
    if (
      doc.disk !== 'ceph' ||
      typeof doc.id !== 'string' ||
      !uuid.test(doc.id) ||
      typeof doc.document_type !== 'string' ||
      !doc.object_key
    )
      continue;
    const list = grouped.get(doc.document_type) ?? [];
    list.push({ id: doc.id, createdAt: String(doc.created_at ?? '') });
    grouped.set(doc.document_type, list);
  }
  // Do not count saved document references that are absent from the authenticated draft records.
  for (const [field, value] of Object.entries(values)) {
    if (
      field !== 'personal_avatar' &&
      isDocumentReference(value) &&
      !grouped.has(field)
    )
      next[field] = '';
  }
  for (const [field, candidates] of grouped) {
    const saved = values[field];
    // An explicitly cleared field must not resurrect an old upload.
    if (
      saved === '' &&
      !candidates.some(
        (doc) =>
          draftUpdatedAt &&
          Date.parse(doc.createdAt) > Date.parse(draftUpdatedAt)
      )
    )
      continue;
    const savedId = isDocumentReference(saved)
      ? saved.match(documentReference)?.[1]
      : Array.isArray(saved)
        ? saved[0]?.uploadId
        : undefined;
    const chosen =
      candidates.find(
        (doc) => doc.id.toLowerCase() === String(savedId ?? '').toLowerCase()
      ) ??
      (savedId
        ? undefined
        : [...candidates].sort((a, b) =>
            b.createdAt.localeCompare(a.createdAt)
          )[0]);
    if (chosen) next[field] = '/api/v1/student/documents/' + chosen.id;
    else if (savedId && field !== 'personal_avatar') next[field] = '';
  }
  return next;
}

export function getAttestationDocuments(
  policy: DocumentFeePolicy | undefined,
  values: Record<string, unknown>,
  steps: SynaparkStep[] = []
) {
  if (!policy?.enabled) return [];
  const uploadLabels = new Map(
    steps
      .flatMap((step) => step.sections.flatMap((section) => section.fields))
      .filter((field) => field.type === 'file')
      .map((field) => [field.name, field.label] as const)
  );
  return Object.entries(policy.fields).map(([key, fallbackLabel]) => {
    const uploadField = policy.upload_fields[key];
    const available = !!uploadField && isDocumentReference(values[uploadField]);
    return {
      key,
      label: uploadLabels.get(uploadField) || fallbackLabel,
      uploadField,
      available,
      selected:
        available &&
        (values[key] === true || values[key] === 1 || values[key] === '1'),
    };
  });
}

export function updateAttestationValue(
  values: Record<string, unknown>,
  field: string,
  value: unknown,
  policy?: DocumentFeePolicy
) {
  if (values[field] === value) return values;
  const next = { ...values, [field]: value };
  for (const [key, uploadField] of Object.entries(
    policy?.upload_fields ?? {}
  )) {
    if (uploadField === field) next[key] = false;
  }
  return next;
}
