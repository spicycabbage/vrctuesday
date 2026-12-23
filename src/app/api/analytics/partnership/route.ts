import { NextRequest, NextResponse } from 'next/server';
import { sql } from '@/lib/db';

export async function GET(request: NextRequest) {
  try {
    const searchParams = request.nextUrl.searchParams;
    const player1 = searchParams.get('player1');
    const player2 = searchParams.get('player2');
    const year = searchParams.get('year');

    if (!player1 || !player2) {
      return NextResponse.json(
        { error: 'Both players are required' },
        { status: 400 }
      );
    }

    const datePattern = year && year !== 'all' ? `${year}%` : '%';

    // Only tournaments where both players were on the same team
    const [allPlayers, allMatches] = await Promise.all([
      sql`
        SELECT tournament_id, id, name, team_number
        FROM team_players
        WHERE tournament_id IN (
          SELECT a.tournament_id
          FROM team_players a
          JOIN team_players b ON b.tournament_id = a.tournament_id AND b.team_number = a.team_number
          WHERE a.name = ${player1} AND b.name = ${player2}
        )
      `,
      sql`
        SELECT m.*, t.date
        FROM team_matches m
        JOIN team_tournaments t ON t.id = m.tournament_id
        WHERE t.is_finalized = true
          AND t.date LIKE ${datePattern}
          AND m.completed = true
          AND m.tournament_id IN (
            SELECT a.tournament_id
            FROM team_players a
            JOIN team_players b ON b.tournament_id = a.tournament_id AND b.team_number = a.team_number
            WHERE a.name = ${player1} AND b.name = ${player2}
          )
        ORDER BY t.date DESC, m.tournament_id, m.id
      `
    ]);

    const playersByTournament: { [tid: string]: any[] } = {};
    allPlayers.forEach((p: any) => {
      if (!playersByTournament[p.tournament_id]) playersByTournament[p.tournament_id] = [];
      playersByTournament[p.tournament_id].push(p);
    });

    let wins = 0;
    let losses = 0;
    const matchDetails: any[] = [];

    allMatches.forEach((match: any) => {
      const players = playersByTournament[match.tournament_id] || [];
      
      const p1 = players.find((p: any) => p.name === player1);
      const p2 = players.find((p: any) => p.name === player2);

      if (!p1 || !p2 || p1.team_number !== p2.team_number) return;

      const teamNumber = p1.team_number;
      const isTeam1 = teamNumber === 1;
      
      const teamPlayer1Id = isTeam1 ? match.team1_player1_id : match.team2_player1_id;
      const teamPlayer2Id = isTeam1 ? match.team1_player2_id : match.team2_player2_id;

      const playedTogether = 
        (teamPlayer1Id === p1.id && teamPlayer2Id === p2.id) ||
        (teamPlayer1Id === p2.id && teamPlayer2Id === p1.id);

      if (!playedTogether) return;

      // Get opponents
      const oppTeam = isTeam1 ? 2 : 1;
      const opp1Id = isTeam1 ? match.team2_player1_id : match.team1_player1_id;
      const opp2Id = isTeam1 ? match.team2_player2_id : match.team1_player2_id;
      
      const opp1 = players.find((p: any) => p.id === opp1Id && p.team_number === oppTeam);
      const opp2 = players.find((p: any) => p.id === opp2Id && p.team_number === oppTeam);
      const oppNames = [opp1?.name || '?', opp2?.name || '?'].sort().join(' / ');

      // Count Set 1 separately
      if (match.set1_winner) {
        const wonSet1 = match.set1_winner === teamNumber;
        if (wonSet1) wins++;
        else losses++;

        matchDetails.push({
          won: wonSet1,
          matchType: match.match_type,
          opponents: oppNames,
          score: `${match.set1_team1_score}-${match.set1_team2_score}`,
          date: match.date,
          setNumber: 1
        });
      }

      // Count Set 2 separately
      if (match.set2_winner) {
        const wonSet2 = match.set2_winner === teamNumber;
        if (wonSet2) wins++;
        else losses++;

        matchDetails.push({
          won: wonSet2,
          matchType: match.match_type,
          opponents: oppNames,
          score: `${match.set2_team1_score}-${match.set2_team2_score}`,
          date: match.date,
          setNumber: 2
        });
      }
    });

    const total = wins + losses;
    const winRate = total > 0 ? ((wins / total) * 100).toFixed(1) : '0.0';

    return NextResponse.json({
      player1,
      player2,
      wins,
      losses,
      winRate,
      matches: matchDetails
    });
  } catch (error: any) {
    console.error('Error fetching partnership stats:', error);
    return NextResponse.json(
      { error: error.message || 'Failed to fetch partnership stats' },
      { status: 500 }
    );
  }
}
