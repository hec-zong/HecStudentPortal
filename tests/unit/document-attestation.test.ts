import { describe, expect, it } from 'vitest';
import {
  getAttestationDocuments,
  restoreUploadedDocuments,
  updateAttestationValue,
} from '@/lib/document-attestation';

const policy = {
  enabled: true,
  unit_fee_pkr: 1000,
  fields: {
    attest_degree: 'Degree',
    attest_transcript: 'Transcript',
    attest_provisional: 'Provisional',
  },
  upload_fields: {
    attest_degree: 'degree',
    attest_transcript: 'transcript',
    attest_provisional: 'provisional',
  },
};
const ids = [
  '01234567-89ab-4cde-8f01-234567890abc',
  '11234567-89ab-4cde-8f01-234567890abc',
  '21234567-89ab-4cde-8f01-234567890abc',
];
const ref = (id: string) => '/api/v1/student/documents/' + id;
const doc = (id: string, field: string, disk = 'ceph') => ({
  id,
  document_type: field,
  disk,
  object_key: 'test/object',
  created_at: '2026-12-07',
});

describe('uploaded document attestation', () => {
  it('uses the exact dynamic upload field label rather than the fee-policy label', () => {
    const values = {
      degree: ref(ids[0]),
      transcript: ref(ids[1]),
      attest_degree: true,
    };
    const steps = [
      {
        id: 'documents',
        stepNumber: 1,
        title: 'Uploads',
        description: '',
        sections: [
          {
            id: 'uploads',
            title: 'Upload documents',
            fields: [
              {
                id: '1',
                name: 'degree',
                label: 'Scanned Original Degree',
                type: 'file' as const,
              },
              {
                id: '2',
                name: 'transcript',
                label: 'Scanned Official Transcript',
                type: 'file' as const,
              },
              {
                id: '3',
                name: 'attest_degree',
                label: 'Attest Degree Certificate',
                type: 'checkbox' as const,
              },
            ],
          },
        ],
      },
    ];
    const uploaded = getAttestationDocuments(policy, values, steps).filter(
      (d) => d.available
    );
    expect(uploaded.map((d) => d.label)).toEqual([
      'Scanned Original Degree',
      'Scanned Official Transcript',
    ]);
    expect(uploaded.map((d) => d.key)).toEqual([
      'attest_degree',
      'attest_transcript',
    ]);
    expect(uploaded.filter((d) => d.selected)).toHaveLength(1);
    steps[0].sections[0].fields[0].label = 'Original Degree Scan - Updated';
    expect(getAttestationDocuments(policy, values, steps)[0].label).toBe(
      'Original Degree Scan - Updated'
    );
  });
  it('restores confirmed Ceph uploads that were not saved to the form yet', () => {
    const values = restoreUploadedDocuments({}, [
      doc(ids[0], 'degree'),
      doc(ids[1], 'transcript'),
      doc(ids[2], 'provisional', 'minio'),
    ]);
    expect(
      getAttestationDocuments(policy, values).map((d) => d.available)
    ).toEqual([true, true, false]);
  });
  it('restores an upload made after the last draft save even if the saved field was empty', () => {
    const values = restoreUploadedDocuments(
      { degree: '' },
      [doc(ids[0], 'degree')],
      '2026-12-06'
    );
    expect(values.degree).toBe(ref(ids[0]));
  });
  it('normalizes a previously saved workflow upload array and preserves the chosen document', () => {
    const values = restoreUploadedDocuments(
      { degree: [{ uploadId: ids[0] }], attest_degree: true },
      [doc(ids[1], 'degree'), doc(ids[0], 'degree')]
    );
    expect(values.degree).toBe(ref(ids[0]));
    expect(getAttestationDocuments(policy, values)[0].selected).toBe(true);
  });
  it('does not resurrect removed files or accept missing or non-Ceph references', () => {
    const values = restoreUploadedDocuments(
      { degree: '', transcript: ref(ids[1]), provisional: ref(ids[2]) },
      [doc(ids[0], 'degree'), doc(ids[2], 'provisional', 'minio')]
    );
    expect(
      getAttestationDocuments(policy, values).every((d) => !d.available)
    ).toBe(true);
  });
  it('counts only uploaded and explicitly selected documents', () => {
    const values = {
      degree: ref(ids[0]),
      transcript: ref(ids[1]),
      provisional: ref(ids[2]),
    };
    const next = {
      ...values,
      attest_degree: true,
      attest_transcript: true,
      attest_provisional: true,
    };
    expect(
      getAttestationDocuments(policy, next).filter((d) => d.selected).length *
        policy.unit_fee_pkr
    ).toBe(3000);
    const deselected = updateAttestationValue(
      next,
      'attest_transcript',
      false,
      policy
    );
    expect(
      getAttestationDocuments(policy, deselected).filter((d) => d.selected)
        .length * policy.unit_fee_pkr
    ).toBe(2000);
    const removed = updateAttestationValue(deselected, 'degree', '', policy);
    expect(removed.attest_degree).toBe(false);
    expect(
      getAttestationDocuments(policy, removed).filter((d) => d.selected)
        .length * policy.unit_fee_pkr
    ).toBe(1000);
  });
  it('requires re-selection when a file is replaced and ignores mock uploads', () => {
    const values = updateAttestationValue(
      {
        degree: ref(ids[0]),
        attest_degree: true,
        transcript: 'https://storage.hec.gov.pk/mock/file.pdf',
        attest_transcript: true,
      },
      'degree',
      ref(ids[1]),
      policy
    );
    expect(
      getAttestationDocuments(policy, values).filter((d) => d.selected)
    ).toHaveLength(0);
  });
});
