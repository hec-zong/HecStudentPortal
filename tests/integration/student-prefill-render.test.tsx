import React from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { DynamicFormWizard } from '@/components/dynamic-form/DynamicFormWizard';

const fixture = vi.hoisted(() => {
  const values: Record<string, string> = {
    personal_title: 'mr',
    full_name: 'Returning Test Student',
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
    contact_address: 'Test address',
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
  const fields = Object.entries(values).map(([name, value]) => ({
    id: name,
    name,
    label: name,
    type: selects.includes(name)
      ? 'select'
      : name === 'date_of_birth'
        ? 'date'
        : 'text',
    options: selects.includes(name) ? [{ label: value, value }] : [],
  }));
  const schema = {
    serviceId: 'hec-degree-attestation-v2',
    serviceName: 'Degree Attestation',
    version: '1',
    steps: [
      {
        id: 'intake',
        stepId: 'intake',
        stepNumber: 1,
        title: 'Personal Details',
        shortTitle: 'Personal Details',
        description: '',
        sections: [{ id: 'personal', title: 'Personal Details', fields }],
      },
    ],
  };
  return {
    values,
    schema,
    getStudentProfile: vi.fn(async () => ({
      full_name: values.full_name,
      cnic: values.identity_number,
      profile_data: values,
    })),
    getSynaparkForm: vi.fn(async () => ({ ...schema, prefill: {} })),
  };
});

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/store/use-app-store', () => ({
  useAppStore: () => ({
    studentData: undefined,
    loadStudentBootstrap: vi.fn(),
  }),
}));
vi.mock('@/services/portalService', () => ({
  isMockMode: () => false,
  portalService: {
    getActiveDraft: vi.fn(async () => ({ success: true, draft: null })),
    getStudentBootstrap: vi.fn(async () => ({ student: null })),
    getSynaparkForm: fixture.getSynaparkForm,
    getStudentProfile: fixture.getStudentProfile,
  },
}));

describe('Returning student form rendering', () => {
  it('displays all 14 values when the initial form has no prefill but the database profile contains them', async () => {
    const { container } = render(<DynamicFormWizard />);
    await waitFor(() => expect(fixture.getStudentProfile).toHaveBeenCalled());
    await screen.findByDisplayValue(fixture.values.full_name);
    const controls = Array.from(
      container.querySelectorAll('input, select, textarea')
    ) as Array<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>;
    const actual = controls.map((input) => input.value);
    for (const value of Object.values(fixture.values))
      expect(actual).toContain(value);
    expect(controls.filter((input) => input.value === 'pakistan')).toHaveLength(
      2
    );
    expect(
      controls.filter((input) => input.value === 'islamabad')
    ).toHaveLength(2);
  });
});
