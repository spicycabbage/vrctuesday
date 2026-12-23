import { sql, ensureSchema, DbTeamTournamentRow, DbTeamPlayerRow, DbTeamMatchRow } from './db';
import {
  Tournament,
  TeamPlayer,
  Match,
  MatchType,
  TournamentFormat,
  inferFormat,
  syncTournamentMatches,
} from './gameLogic';

function resolveFormat(
  rowFormat: string | null | undefined,
  team1Players: TeamPlayer[]
): TournamentFormat {
  if (rowFormat === '6v6' || rowFormat === '8v8') return rowFormat;
  return inferFormat(team1Players.length);
}

function toPlayers(rows: DbTeamPlayerRow[], teamNumber: 1 | 2): TeamPlayer[] {
  return rows
    .filter((row) => row.team_number === teamNumber)
    .map((row) => ({
      id: row.id,
      name: row.name,
      gender: row.gender as 'M' | 'W',
      teamNumber,
    }));
}

function toMatch(row: DbTeamMatchRow): Match {
  return {
    id: row.id,
    matchType: row.match_type as MatchType,
    team1Player1Id: row.team1_player1_id,
    team1Player2Id: row.team1_player2_id,
    team2Player1Id: row.team2_player1_id,
    team2Player2Id: row.team2_player2_id,
    set1: row.set1_team1_score !== null ? {
      team1Score: row.set1_team1_score,
      team2Score: row.set1_team2_score!,
      winner: row.set1_winner as 1 | 2 | null
    } : null,
    set2: row.set2_team1_score !== null ? {
      team1Score: row.set2_team1_score,
      team2Score: row.set2_team2_score!,
      winner: row.set2_winner as 1 | 2 | null
    } : null,
    completed: row.completed,
    matchWinner: row.match_winner as 1 | 2 | null
  };
}

function toTournament(
  row: DbTeamTournamentRow,
  playerRows: DbTeamPlayerRow[],
  matchRows: DbTeamMatchRow[]
): Tournament {
  const team1Players = toPlayers(playerRows, 1);
  return {
    id: row.id,
    accessCode: row.access_code,
    date: row.date,
    format: resolveFormat(row.format, team1Players),
    team1Name: row.team1_name,
    team2Name: row.team2_name,
    team1Players,
    team2Players: toPlayers(playerRows, 2),
    matches: matchRows.map(toMatch),
    team1SetsWon: row.team1_sets_won,
    team2SetsWon: row.team2_sets_won,
    team1TotalPoints: row.team1_total_points,
    team2TotalPoints: row.team2_total_points,
    tournamentWinner: row.tournament_winner as 1 | 2 | null,
    isFinalized: row.is_finalized,
    createdAt: new Date(row.created_at)
  };
}

function groupByTournament<T extends { tournament_id: string }>(rows: T[]): Map<string, T[]> {
  const groups = new Map<string, T[]>();
  for (const row of rows) {
    const group = groups.get(row.tournament_id);
    if (group) group.push(row);
    else groups.set(row.tournament_id, [row]);
  }
  return groups;
}

/**
 * Repository for team tournament database operations
 */

export async function updateMatchScore(
  tournamentId: string,
  match: Match,
  tournament: Tournament
): Promise<void> {
  await ensureSchema();

  // Only the specific match and the tournament totals, in one all-or-nothing request
  await sql.transaction([
    // Update match scores
    sql`
      update team_matches set
        set1_team1_score = ${match.set1?.team1Score ?? null},
        set1_team2_score = ${match.set1?.team2Score ?? null},
        set1_winner = ${match.set1?.winner ?? null},
        set2_team1_score = ${match.set2?.team1Score ?? null},
        set2_team2_score = ${match.set2?.team2Score ?? null},
        set2_winner = ${match.set2?.winner ?? null},
        completed = ${match.completed},
        match_winner = ${match.matchWinner}
      where tournament_id = ${tournamentId} and id = ${match.id}
    `,

    // Update tournament stats
    sql`
      update team_tournaments set
        team1_sets_won = ${tournament.team1SetsWon},
        team2_sets_won = ${tournament.team2SetsWon},
        team1_total_points = ${tournament.team1TotalPoints},
        team2_total_points = ${tournament.team2TotalPoints},
        tournament_winner = ${tournament.tournamentWinner}
      where id = ${tournamentId}
    `
  ]);
}

export async function saveTournament(tournament: Tournament): Promise<void> {
  await ensureSchema();

  const players = [...tournament.team1Players, ...tournament.team2Players];

  // One all-or-nothing request. The tournament goes first so foreign keys resolve.
  await sql.transaction([
    sql`
      insert into team_tournaments (
        id, access_code, date, team1_name, team2_name,
        team1_sets_won, team2_sets_won, team1_total_points, team2_total_points,
        tournament_winner, is_finalized, created_at, format
      ) values (
        ${tournament.id}, ${tournament.accessCode}, ${tournament.date},
        ${tournament.team1Name}, ${tournament.team2Name},
        ${tournament.team1SetsWon}, ${tournament.team2SetsWon},
        ${tournament.team1TotalPoints}, ${tournament.team2TotalPoints},
        ${tournament.tournamentWinner}, ${tournament.isFinalized},
        ${tournament.createdAt.toISOString()}, ${tournament.format}
      )
      on conflict (id) do update set
        team1_name = excluded.team1_name,
        team2_name = excluded.team2_name,
        team1_sets_won = excluded.team1_sets_won,
        team2_sets_won = excluded.team2_sets_won,
        team1_total_points = excluded.team1_total_points,
        team2_total_points = excluded.team2_total_points,
        tournament_winner = excluded.tournament_winner,
        is_finalized = excluded.is_finalized,
        format = excluded.format
    `,

    ...players.map(player =>
      sql`
        insert into team_players (tournament_id, id, name, gender, team_number)
        values (${tournament.id}, ${player.id}, ${player.name}, ${player.gender}, ${player.teamNumber})
        on conflict (tournament_id, team_number, id) do update set
          name = excluded.name
      `
    ),

    ...tournament.matches.map(match =>
      sql`
        insert into team_matches (
          tournament_id, id, match_type,
          team1_player1_id, team1_player2_id, team2_player1_id, team2_player2_id,
          set1_team1_score, set1_team2_score, set1_winner,
          set2_team1_score, set2_team2_score, set2_winner,
          completed, match_winner
        ) values (
          ${tournament.id}, ${match.id}, ${match.matchType},
          ${match.team1Player1Id}, ${match.team1Player2Id},
          ${match.team2Player1Id}, ${match.team2Player2Id},
          ${match.set1?.team1Score ?? null}, ${match.set1?.team2Score ?? null}, ${match.set1?.winner ?? null},
          ${match.set2?.team1Score ?? null}, ${match.set2?.team2Score ?? null}, ${match.set2?.winner ?? null},
          ${match.completed}, ${match.matchWinner}
        )
        on conflict (tournament_id, id) do update set
          set1_team1_score = excluded.set1_team1_score,
          set1_team2_score = excluded.set1_team2_score,
          set1_winner = excluded.set1_winner,
          set2_team1_score = excluded.set2_team1_score,
          set2_team2_score = excluded.set2_team2_score,
          set2_winner = excluded.set2_winner,
          completed = excluded.completed,
          match_winner = excluded.match_winner
      `
    )
  ]);
}

async function fetchPlayers(id: string): Promise<DbTeamPlayerRow[]> {
  return sql`
    select * from team_players
    where tournament_id = ${id}
    order by team_number, id
  `;
}

async function fetchMatches(id: string): Promise<DbTeamMatchRow[]> {
  return sql`
    select * from team_matches
    where tournament_id = ${id}
    order by id
  `;
}

export async function getTournamentById(id: string): Promise<Tournament | null> {
  await ensureSchema();

  const [tournamentRows, playerRows, matchRows] = await Promise.all([
    sql`select * from team_tournaments where id = ${id}` as Promise<DbTeamTournamentRow[]>,
    fetchPlayers(id),
    fetchMatches(id)
  ]);

  if (tournamentRows.length === 0) return null;

  return syncTournamentMatches(toTournament(tournamentRows[0], playerRows, matchRows));
}

export async function getTournamentIdByCode(accessCode: string): Promise<string | null> {
  await ensureSchema();

  // Codes get reused, so an active tournament wins over finalized ones
  const rows: { id: string }[] = await sql`
    select id from team_tournaments
    where access_code = ${accessCode}
    order by is_finalized, created_at desc
    limit 1
  `;

  return rows[0]?.id ?? null;
}

export async function getActiveTournament(): Promise<Tournament | null> {
  await ensureSchema();

  const tournamentRows: DbTeamTournamentRow[] = await sql`
    select * from team_tournaments where is_finalized = false order by created_at desc limit 1
  `;

  if (tournamentRows.length === 0) return null;

  const row = tournamentRows[0];
  const [playerRows, matchRows] = await Promise.all([fetchPlayers(row.id), fetchMatches(row.id)]);

  return syncTournamentMatches(toTournament(row, playerRows, matchRows));
}

export async function getTournamentHistory(
  year: string | null = null,
  format: TournamentFormat | 'all' = 'all'
): Promise<Tournament[]> {
  await ensureSchema();

  const datePattern = year && year !== 'all' ? `${year}%` : '%';
  const tournamentRows: DbTeamTournamentRow[] = await sql`
    select * from team_tournaments
    where is_finalized = true
      and date like ${datePattern}
      and (${format}::text = 'all' or format = ${format}::text)
    order by date desc, created_at desc
    limit 50
  `;

  if (tournamentRows.length === 0) return [];

  const tournamentIds = tournamentRows.map((t) => t.id);

  // Fetch all players and matches for all tournaments in parallel (bulk query)
  const [allPlayers, allMatches] = await Promise.all([
    sql`
      select * from team_players
      where tournament_id = ANY(${tournamentIds})
      order by tournament_id, team_number, id
    ` as Promise<DbTeamPlayerRow[]>,
    sql`
      select * from team_matches
      where tournament_id = ANY(${tournamentIds})
      order by tournament_id, id
    ` as Promise<DbTeamMatchRow[]>
  ]);

  const players = groupByTournament(allPlayers);
  const matches = groupByTournament(allMatches);

  return tournamentRows.map((row) =>
    toTournament(row, players.get(row.id) ?? [], matches.get(row.id) ?? [])
  );
}

export async function deleteTournament(id: string): Promise<void> {
  await ensureSchema();
  await sql`delete from team_tournaments where id = ${id}`;
}
