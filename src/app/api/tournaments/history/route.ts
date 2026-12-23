import { NextRequest, NextResponse } from 'next/server';
import { getTournamentHistory } from '@/lib/tournamentRepo';
import { TournamentFormat } from '@/lib/gameLogic';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const year = searchParams.get('year');
    const formatParam = searchParams.get('format');
    const format: TournamentFormat | 'all' =
      formatParam === '8v8' ? '8v8' : formatParam === '6v6' ? '6v6' : 'all';

    return NextResponse.json(await getTournamentHistory(year, format));
  } catch (error: any) {
    console.error('Error fetching tournament history:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to fetch history' },
      { status: 500 }
    );
  }
}
