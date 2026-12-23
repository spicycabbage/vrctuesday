import { NextRequest, NextResponse } from 'next/server';
import { getTournamentIdByCode } from '@/lib/tournamentRepo';

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  try {
    const { code } = await params;
    const tournamentId = await getTournamentIdByCode(code);

    if (!tournamentId) {
      return NextResponse.json(
        { error: 'Tournament not found with this access code' },
        { status: 404 }
      );
    }

    return NextResponse.json({ tournamentId });
  } catch (error: any) {
    console.error('Error fetching tournament by code:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to fetch tournament' },
      { status: 500 }
    );
  }
}
