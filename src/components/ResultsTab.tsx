'use client';

import { useState } from 'react';
import { PlayerGender, TeamPlayer, Tournament, setsPerMatch } from '@/lib/gameLogic';
import PlayerStatsDialog from '@/components/PlayerStatsDialog';

interface ResultsTabProps {
  tournament: Tournament;
}

export default function ResultsTab({ tournament }: ResultsTabProps) {
  const singleSet = setsPerMatch(tournament.format) === 1;
  const scoreLabel = singleSet ? 'Score' : 'Set 1';
  const [selectedPlayer, setSelectedPlayer] = useState<TeamPlayer | null>(null);

  const renderPlayer = (teamNumber: 1 | 2, playerId: number) => {
    const players = teamNumber === 1 ? tournament.team1Players : tournament.team2Players;
    const player = players.find((p) => p.id === playerId);
    if (!player) return '?';

    return (
      <button
        type="button"
        onClick={() => setSelectedPlayer(player)}
        aria-haspopup="dialog"
        className="py-1 text-blue-800 underline decoration-blue-300 underline-offset-2 hover:decoration-blue-800"
      >
        {player.name}
      </button>
    );
  };

  const renderRoster = (players: TeamPlayer[], gender: PlayerGender) =>
    players
      .filter((p) => p.gender === gender)
      .map((p) => (
        <p key={p.id} className="text-gray-700">
          • {renderPlayer(p.teamNumber, p.id)}
        </p>
      ));

  return (
    <div className="space-y-6 max-w-full">
      <p className="text-xs text-gray-500">Tap a player to see their matches and record.</p>

      <div className="space-y-4">
        {tournament.matches.map((match, index) => (
          <div key={match.id} className="bg-gray-50 rounded-lg p-4">
            <h3 className="text-sm font-bold text-gray-700 mb-3">
              Match {index + 1} - {match.matchType}
            </h3>

            <div className="space-y-3">
              <div className="flex items-center gap-1 text-xs font-bold text-gray-700">
                <div className="flex-1 min-w-0">Players</div>
                <div className="w-12 text-center flex-shrink-0">{scoreLabel}</div>
                {!singleSet && <div className="w-12 text-center flex-shrink-0">Set 2</div>}
              </div>

              <div className="flex items-center gap-1 p-2 bg-blue-50 rounded">
                <span className="text-sm flex-1 min-w-0 truncate">
                  {renderPlayer(1, match.team1Player1Id)} / {renderPlayer(1, match.team1Player2Id)}
                </span>
                <div
                  className={`w-12 text-center font-bold text-base rounded flex-shrink-0 ${
                    match.set1?.winner === 1 ? 'bg-green-200' : ''
                  }`}
                >
                  {match.set1?.team1Score ?? '-'}
                </div>
                {!singleSet && (
                  <div
                    className={`w-12 text-center font-bold text-base rounded flex-shrink-0 ${
                      match.set2?.winner === 1 ? 'bg-green-200' : ''
                    }`}
                  >
                    {match.set2?.team1Score ?? '-'}
                  </div>
                )}
              </div>

              <div className="flex items-center gap-1 p-2 bg-red-50 rounded">
                <span className="text-sm flex-1 min-w-0 truncate">
                  {renderPlayer(2, match.team2Player1Id)} / {renderPlayer(2, match.team2Player2Id)}
                </span>
                <div
                  className={`w-12 text-center font-bold text-base rounded flex-shrink-0 ${
                    match.set1?.winner === 2 ? 'bg-green-200' : ''
                  }`}
                >
                  {match.set1?.team2Score ?? '-'}
                </div>
                {!singleSet && (
                  <div
                    className={`w-12 text-center font-bold text-base rounded flex-shrink-0 ${
                      match.set2?.winner === 2 ? 'bg-green-200' : ''
                    }`}
                  >
                    {match.set2?.team2Score ?? '-'}
                  </div>
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="bg-gray-50 rounded-lg p-4">
        <h3 className="text-sm font-bold text-gray-700 mb-3">Team Rosters</h3>
        <div className="grid grid-cols-2 gap-4">
          <div className="bg-blue-50 p-3 rounded-lg min-w-0">
            <p className="font-bold text-gray-800 mb-2">{tournament.team1Name}</p>
            <div className="text-sm space-y-1">
              <p className="text-xs font-semibold text-gray-600">Women:</p>
              {renderRoster(tournament.team1Players, 'W')}
              <p className="text-xs font-semibold text-gray-600 mt-2">Men:</p>
              {renderRoster(tournament.team1Players, 'M')}
            </div>
          </div>

          <div className="bg-red-50 p-3 rounded-lg min-w-0">
            <p className="font-bold text-gray-800 mb-2">{tournament.team2Name}</p>
            <div className="text-sm space-y-1">
              <p className="text-xs font-semibold text-gray-600">Women:</p>
              {renderRoster(tournament.team2Players, 'W')}
              <p className="text-xs font-semibold text-gray-600 mt-2">Men:</p>
              {renderRoster(tournament.team2Players, 'M')}
            </div>
          </div>
        </div>
      </div>

      {selectedPlayer && (
        <PlayerStatsDialog
          tournament={tournament}
          player={selectedPlayer}
          onClose={() => setSelectedPlayer(null)}
        />
      )}
    </div>
  );
}
