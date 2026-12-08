import { afterEach, describe, expect, it, vi } from 'vitest';
import { portalService } from '@/services/portalService';
import { restoreUploadedDocuments } from '@/lib/document-attestation';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('Returning student and live WIRE tracking', () => {
  const photo =
    '/api/v1/student/documents/01234567-89ab-4cde-8f01-234567890abc';
  it('preserves a reused profile photo from a previous application, but not unrelated documents', () => {
    expect(
      restoreUploadedDocuments(
        { personal_avatar: photo, upload_original_degree: photo },
        []
      )
    ).toEqual({
      personal_avatar: photo,
      upload_original_degree: '',
    });
    expect(
      restoreUploadedDocuments(
        { personal_avatar: '/api/v1/student/profile/avatar' },
        []
      ).personal_avatar
    ).toBe('/api/v1/student/profile/avatar');
    expect(
      restoreUploadedDocuments({ personal_avatar: '' }, []).personal_avatar
    ).toBe('');
  });
  it.each([
    [
      'university_l1',
      'submitted',
      ['approved', 'in_progress', 'pending', 'pending'],
    ],
    [
      'university_l2',
      'submitted',
      ['approved', 'approved', 'in_progress', 'pending'],
    ],
    [
      'hec_attestation',
      'submitted',
      ['approved', 'approved', 'approved', 'in_progress'],
    ],
    [
      'university_l1',
      'resubmit_required',
      ['approved', 'resubmit_required', 'pending', 'pending'],
    ],
    [
      'hec_attestation',
      'approved',
      ['approved', 'approved', 'approved', 'approved'],
    ],
  ])(
    'maps %s / %s to correct stage statuses',
    async (step, status, expected) => {
      vi.stubEnv('NEXT_PUBLIC_USE_MOCK', 'false');
      vi.stubGlobal(
        'fetch',
        vi.fn(
          async () =>
            new Response(
              JSON.stringify({
                data: {
                  applicationId: 'test',
                  currentStep: step,
                  status,
                },
              }),
              { status: 200 }
            )
        )
      );
      const track = await portalService.getApplicationTrack('test');
      expect(track.stages.map((s) => s.status)).toEqual(expected);
      expect(track.stages[0].title).toBe('HEC Initial Scrutiny');
    }
  );
});
