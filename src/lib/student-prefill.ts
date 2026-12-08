import type { SynaparkFormSchema, SynaparkField } from '@/types/portal';

const aliases: Record<string, string[]> = {
  personal_title: ['personal_title', 'title'],
  full_name: ['full_name', 'fullName', 'student_full_name'],
  father_name: ['father_name', 'fatherName', 'fatherOrHusbandName'],
  date_of_birth: ['date_of_birth', 'dateOfBirth'],
  gender: ['gender'],
  marital_status: ['marital_status', 'maritalStatus'],
  identity_number: ['identity_number', 'cnic'],
  identity_type: ['identity_type', 'identityType'],
  nationality_country: ['nationality_country', 'nationality'],
  contact_country: ['contact_country', 'country'],
  contact_district: ['contact_district', 'district'],
  contact_city: ['contact_city', 'city'],
  contact_postal_code: ['contact_postal_code', 'postalCode', 'postal_code'],
  contact_address: [
    'contact_address',
    'address',
    'mailing_address',
    'addressLine1',
  ],
};

function filled(value: unknown): boolean {
  return (
    (typeof value === 'string' && value.trim() !== '') ||
    typeof value === 'number'
  );
}

function normalize(field: SynaparkField, value: unknown): unknown {
  if (!filled(value)) return undefined;
  const text = String(value).trim();
  if (field.type === 'date') {
    return /^\d{4}-\d{2}-\d{2}/.test(text) ? text.slice(0, 10) : undefined;
  }
  if (field.type === 'select' || field.type === 'radio') {
    const options = field.options ?? [];
    if (!options.length) return text;
    const direct = options.find((o) => String(o.value) === text);
    if (direct) return String(direct.value);
    const token = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
    const matches = options.filter(
      (o) =>
        token(String(o.value)) === token(text) ||
        token(String(o.label)) === token(text)
    );
    return matches.length === 1 ? String(matches[0].value) : undefined;
  }
  return text;
}

function fields(schema: SynaparkFormSchema): SynaparkField[] {
  return (schema.steps ?? []).flatMap((step) =>
    step.sections.flatMap((section) => section.fields)
  );
}

function personalKey(field: SynaparkField): string | undefined {
  return Object.keys(aliases).find((key) => aliases[key].includes(field.name));
}

function fieldValue(
  field: SynaparkField,
  source: Record<string, unknown>
): unknown {
  const key = personalKey(field);
  if (!key) return undefined;
  for (const alias of [field.name, ...aliases[key]]) {
    const value = normalize(field, source[alias]);
    if (value !== undefined) return value;
  }
  return undefined;
}

export function needsSavedProfile(
  schema: SynaparkFormSchema,
  prefill: Record<string, unknown>
): boolean {
  return fields(schema).some(
    (field) => personalKey(field) && fieldValue(field, prefill) === undefined
  );
}

export function buildStudentPrefill(
  schema: SynaparkFormSchema,
  prefill: Record<string, unknown>,
  profile?: Record<string, unknown>
): Record<string, unknown> {
  const asRecord = (value: unknown): Record<string, unknown> =>
    value !== null && typeof value === 'object' && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  const saved = asRecord(profile?.profile_data ?? profile?.profileData);
  const address = asRecord(profile?.postalAddress);
  const profileValues = {
    ...profile,
    ...saved,
    full_name: profile?.full_name || profile?.fullName || saved.full_name,
    identity_number: profile?.cnic || saved.identity_number,
    contact_address: profile?.address || saved.contact_address || address.line1,
    contact_city: saved.contact_city || address.city,
    contact_district: saved.contact_district || address.district,
    contact_country: saved.contact_country || address.country,
    contact_postal_code: saved.contact_postal_code || address.postalCode,
  };
  const result = { ...prefill };
  for (const field of fields(schema)) {
    if (!personalKey(field)) continue;
    const value =
      fieldValue(field, prefill) ?? fieldValue(field, profileValues);
    if (value !== undefined) result[field.name] = value;
  }
  return result;
}

export function mergeStudentPrefill(
  schema: SynaparkFormSchema,
  current: Record<string, unknown>,
  prefill: Record<string, unknown>
): Record<string, unknown> {
  const next = { ...current };
  const byName = new Map(fields(schema).map((field) => [field.name, field]));
  for (const [key, value] of Object.entries(prefill)) {
    const field = byName.get(key);
    if (
      field?.type === 'file' &&
      Object.prototype.hasOwnProperty.call(next, key)
    )
      continue;
    if (field && personalKey(field)) {
      const normalized = normalize(field, next[key]) ?? normalize(field, value);
      if (normalized !== undefined) next[key] = normalized;
    } else if (
      value !== null &&
      value !== undefined &&
      value !== '' &&
      (next[key] === undefined || next[key] === null || next[key] === '')
    ) {
      next[key] = value;
    }
  }
  return next;
}
