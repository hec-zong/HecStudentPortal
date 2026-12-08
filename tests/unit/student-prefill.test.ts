import { describe, expect, it } from 'vitest';
import type { SynaparkField, SynaparkFormSchema } from '@/types/portal';
import {
  buildStudentPrefill,
  mergeStudentPrefill,
  needsSavedProfile,
} from '@/lib/student-prefill';

const requested = {
  personal_title: 'mr',
  full_name: 'Test Student',
  father_name: 'Test Parent',
  date_of_birth: '2000-01-01',
  gender: 'male',
  marital_status: 'single',
  identity_number: '0000000000001',
  identity_type: 'cnic',
  nationality_country: 'pakistan',
  contact_country: 'pakistan',
  contact_district: 'islamabad',
  contact_city: 'islamabad',
  contact_postal_code: '44000',
  contact_address: 'Example address',
};

const selects = [
  'personal_title',
  'gender',
  'marital_status',
  'identity_type',
  'nationality_country',
  'contact_country',
  'contact_district',
  'contact_city',
];
const fields: SynaparkField[] = Object.entries(requested).map(
  ([name, value]) => ({
    id: name,
    name,
    label: name,
    type: selects.includes(name)
      ? 'select'
      : name === 'date_of_birth'
        ? 'date'
        : 'text',
    options: selects.includes(name)
      ? [{ label: name === 'personal_title' ? 'Mr.' : value, value }]
      : undefined,
  })
);
fields.push({
  id: 'degree_city',
  name: 'degree_city',
  label: 'City',
  type: 'select',
  options: [{ label: 'Islamabad', value: 'islamabad' }],
});
fields.push({
  id: 'personal_avatar',
  name: 'personal_avatar',
  label: 'Photo',
  type: 'file',
});
const schema = {
  steps: [
    {
      id: 'intake',
      stepNumber: 1,
      title: 'Personal Details',
      sections: [{ id: 'personal', title: 'Personal Details', fields }],
    },
  ],
} as SynaparkFormSchema;

describe('database-backed profile form prefill', () => {
  it('fills every requested field from the form endpoint', () => {
    expect(needsSavedProfile(schema, requested)).toBe(false);
    const result = mergeStudentPrefill(
      schema,
      {},
      buildStudentPrefill(schema, requested)
    );
    expect(result).toMatchObject(requested);
    expect(result.degree_city).toBeUndefined();
  });
  it('recovers missing form values from the authenticated profile and converts stored dropdown labels and dates', () => {
    const profile = {
      full_name: requested.full_name,
      cnic: requested.identity_number,
      profile_data: {
        ...requested,
        personal_title: 'Mr.',
        gender: 'Male',
        contact_city: 'Islamabad',
        date_of_birth: '2000-01-01T00:00:00.000Z',
      },
    };
    expect(needsSavedProfile(schema, {})).toBe(true);
    const result = mergeStudentPrefill(
      schema,
      {},
      buildStudentPrefill(schema, {}, profile)
    );
    expect(result).toMatchObject(requested);
    expect(result.degree_city).toBeUndefined();
  });
  it('preserves populated draft fields and an intentionally removed profile photo', () => {
    const current = {
      father_name: 'Edited Parent',
      contact_city: 'Islamabad',
      personal_avatar: '',
    };
    const result = mergeStudentPrefill(
      schema,
      current,
      buildStudentPrefill(schema, {
        ...requested,
        personal_avatar: '/api/v1/student/profile/avatar',
      })
    );
    expect(result.father_name).toBe('Edited Parent');
    expect(result.contact_city).toBe('islamabad');
    expect(result.personal_avatar).toBe('');
  });
  it('does not invent an option when the saved value is not in the live schema', () => {
    const result = mergeStudentPrefill(
      schema,
      {},
      buildStudentPrefill(schema, { gender: 'Unknown' })
    );
    expect(result.gender).toBeUndefined();
  });
});
