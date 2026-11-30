import { NextRequest, NextResponse } from 'next/server';
import { portalService } from '@/services/portalService';
import type { SaveDraftPayload } from '@/types/portal';

/**
 * GET /api/synapark/applications/draft
 * Retrieves active draft application for the authenticated student.
 */
export async function GET() {
  try {
    const result = await portalService.getActiveDraft();
    return NextResponse.json(result);
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Failed to retrieve active draft';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

/**
 * POST /api/synapark/applications/draft
 * Saves incremental form section progress without creating duplicate application records.
 */
export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as SaveDraftPayload;
    const result = await portalService.saveDraft(body);
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : 'Draft save failed';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
