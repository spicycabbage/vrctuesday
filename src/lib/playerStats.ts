import { MatchType, SetScore, TeamPlayer, Tournament } from './gameLogic';

export interface WinLoss {
  wins: number;
  losses: number;
}

export interface PlayerSetResult {
  pointsFor: number;
  pointsAgainst: number;
  won: boolean;
}

export interface PlayerMatchResult {
  matchId: number;
  matchNumber: number; // position in the tournament's match list, same as the Results view
  matchType: MatchType;
  partner: string;
  opponents: [string, string];
  sets: PlayerSetResult[]; // empty until scored
}

export interface PlayerTournamentStats extends WinLoss {
  winRate: number; // 0-100, rounded
  pointsFor: number;
  pointsAgainst: number;
  byType: { matchType: MatchType; record: WinLoss }[];
  matches: PlayerMatchResult[];
}

/**
 * One player's record within a single tournament.
 * Wins/losses count sets, same as Advanced Analytics (8v8 plays one set per match).
 */
export function getPlayerTournamentStats(
  tournament: Tournament,
  player: TeamPlayer
): PlayerTournamentStats {
  const isTeam1 = player.teamNumber === 1;
  const teammates = isTeam1 ? tournament.team1Players : tournament.team2Players;
  const rivals = isTeam1 ? tournament.team2Players : tournament.team1Players;
  const nameOf = (players: TeamPlayer[], id: number) =>
    players.find((p) => p.id === id)?.name ?? '?';

  const toResult = (set: SetScore): PlayerSetResult => ({
    pointsFor: isTeam1 ? set.team1Score : set.team2Score,
    pointsAgainst: isTeam1 ? set.team2Score : set.team1Score,
    won: set.winner === player.teamNumber,
  });

  const matches: PlayerMatchResult[] = [];

  tournament.matches.forEach((match, index) => {
    const team1Ids = [match.team1Player1Id, match.team1Player2Id] as const;
    const team2Ids = [match.team2Player1Id, match.team2Player2Id] as const;
    const ownIds = isTeam1 ? team1Ids : team2Ids;
    const rivalIds = isTeam1 ? team2Ids : team1Ids;

    if (ownIds[0] !== player.id && ownIds[1] !== player.id) return;

    matches.push({
      matchId: match.id,
      matchNumber: index + 1,
      matchType: match.matchType,
      partner: nameOf(teammates, ownIds[0] === player.id ? ownIds[1] : ownIds[0]),
      opponents: [nameOf(rivals, rivalIds[0]), nameOf(rivals, rivalIds[1])],
      sets: [match.set1, match.set2].filter((s): s is SetScore => s !== null).map(toResult),
    });
  });

  const recordOf = (list: PlayerMatchResult[]): WinLoss => {
    const sets = list.flatMap((m) => m.sets);
    const wins = sets.filter((s) => s.won).length;
    return { wins, losses: sets.length - wins };
  };

  const total = recordOf(matches);
  const played = total.wins + total.losses;
  const allSets = matches.flatMap((m) => m.sets);
  const matchTypes = Array.from(new Set(matches.map((m) => m.matchType)));

  return {
    ...total,
    winRate: played > 0 ? Math.round((total.wins / played) * 100) : 0,
    pointsFor: allSets.reduce((sum, s) => sum + s.pointsFor, 0),
    pointsAgainst: allSets.reduce((sum, s) => sum + s.pointsAgainst, 0),
    byType: matchTypes.map((matchType) => ({
      matchType,
      record: recordOf(matches.filter((m) => m.matchType === matchType)),
    })),
    matches,
  };
}
