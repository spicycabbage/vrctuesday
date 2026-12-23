'use client';

import { useEffect, useRef } from 'react';
import { TeamPlayer, Tournament, setsPerMatch } from '@/lib/gameLogic';
import { PlayerMatchResult, getPlayerTournamentStats } from '@/lib/playerStats';
import { formatTournamentDate } from '@/lib/dates';

interface PlayerStatsDialogProps {
  tournament: Tournament;
  player: TeamPlayer;
  onClose: () => void;
}

function matchTone({ sets }: PlayerMatchResult): string {
  if (sets.length === 0) return 'bg-gray-50 border-gray-300';
  const wins = sets.filter((s) => s.won).length;
  if (wins === sets.length) return 'bg-green-50 border-green-500';
  if (wins === 0) return 'bg-red-50 border-red-400';
  return 'bg-amber-50 border-amber-400'; // split sets (6v6)
}

export default function PlayerStatsDialog({
  tournament,
  player,
  onClose,
}: PlayerStatsDialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const stats = getPlayerTournamentStats(tournament, player);
  const teamName = player.teamNumber === 1 ? tournament.team1Name : tournament.team2Name;
  const unit = setsPerMatch(tournament.format) === 1 ? 'matches' : 'sets';
  const pointDiff = stats.pointsFor - stats.pointsAgainst;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="player-stats-title"
      onClose={onClose}
      onClick={(e) => {
        // The dialog itself is only the click target when the backdrop is hit
        if (e.target === dialogRef.current) dialogRef.current?.close();
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-[396px] overflow-hidden rounded-2xl bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-900/60"
    >
      <div className="flex max-h-[85vh] flex-col">
        <div className="flex items-start justify-between gap-3 bg-blue-800 px-4 py-3 text-white">
          <div className="min-w-0">
            <h2 id="player-stats-title" className="truncate text-lg font-bold">
              {player.name}
            </h2>
            <p className="text-xs text-blue-200">
              {teamName} · {formatTournamentDate(tournament.date)} · {tournament.format}
            </p>
          </div>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close"
            className="-mr-2 flex h-10 w-10 flex-shrink-0 items-center justify-center text-2xl leading-none text-blue-100 hover:text-white"
          >
            ×
          </button>
        </div>

        <div className="overflow-y-auto overscroll-contain p-4">
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-lg bg-slate-100 px-2 py-2.5">
              <p className="text-lg font-bold tabular-nums">
                <span className="text-green-700">{stats.wins}</span>
                <span className="text-slate-400">–</span>
                <span className="text-red-600">{stats.losses}</span>
              </p>
              <p className="text-xs text-slate-600">W–L ({unit})</p>
            </div>
            <div className="rounded-lg bg-slate-100 px-2 py-2.5">
              <p className="text-lg font-bold tabular-nums">{stats.winRate}%</p>
              <p className="text-xs text-slate-600">Win rate</p>
            </div>
            <div className="rounded-lg bg-slate-100 px-2 py-2.5">
              <p className="text-lg font-bold tabular-nums">
                {pointDiff > 0 ? `+${pointDiff}` : pointDiff}
              </p>
              <p className="text-xs tabular-nums text-slate-600">
                Pts {stats.pointsFor}–{stats.pointsAgainst}
              </p>
            </div>
          </div>

          <div className="mt-2 flex gap-2">
            {stats.byType.map(({ matchType, record }) => (
              <p
                key={matchType}
                className="flex-1 rounded-lg border border-slate-200 py-1.5 text-center text-xs text-slate-700"
              >
                <span className="font-bold">{matchType}</span>{' '}
                <span className="tabular-nums">
                  {record.wins}–{record.losses}
                </span>
              </p>
            ))}
          </div>

          <ul className="mt-4 space-y-2">
            {stats.matches.map((match) => (
              <li
                key={match.matchId}
                className={`flex items-center justify-between gap-3 rounded-lg border-l-4 px-3 py-2.5 ${matchTone(match)}`}
              >
                <div className="min-w-0 text-sm">
                  <p className="text-xs font-semibold text-slate-500">
                    Match {match.matchNumber} · {match.matchType}
                  </p>
                  <p className="mt-0.5 break-words">
                    with <span className="font-semibold">{match.partner}</span>
                  </p>
                  <p className="break-words text-slate-700">vs {match.opponents.join(' / ')}</p>
                </div>
                <div className="flex-shrink-0 text-right">
                  {match.sets.length === 0 ? (
                    <p className="text-xs text-slate-500">Not played</p>
                  ) : (
                    match.sets.map((set, i) => (
                      <p
                        key={i}
                        className={`text-sm font-bold tabular-nums ${
                          set.won ? 'text-green-700' : 'text-red-600'
                        }`}
                      >
                        {set.won ? 'W' : 'L'} {set.pointsFor}–{set.pointsAgainst}
                      </p>
                    ))
                  )}
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </dialog>
  );
}
