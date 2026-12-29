import postgres from 'postgres';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl) {
  // We intentionally don't throw at import-time to avoid build breaks without envs
  // API routes will error if this is missing when called.
}

const useTransactionPooler = Boolean(databaseUrl && /:6543(?:\/|$|\?)/.test(databaseUrl));

// One connection per serverless instance. Transaction pooler cannot use prepared statements.
const client = databaseUrl
  ? postgres(databaseUrl, { max: 1, prepare: !useTransactionPooler, ssl: 'require' })
  : null;

type PendingQuery = Promise<any> & {
  strings: TemplateStringsArray;
  values: unknown[];
};

function missingUrl(): Promise<never> {
  return Promise.reject(new Error('DATABASE_URL not set'));
}

// Queries stay idle until awaited, so a transaction can run them on its own connection.
function pending(strings: TemplateStringsArray, values: unknown[]): PendingQuery {
  let started: Promise<any> | null = null;
  const run = () => {
    if (!client) return missingUrl();
    if (!started) started = client(strings, ...(values as any[]));
    return started;
  };

  return {
    strings,
    values,
    then: (resolve, reject) => run().then(resolve, reject),
    catch: (reject) => run().catch(reject),
    finally: (onFinally) => run().finally(onFinally),
  } as PendingQuery;
}

type Sql = {
  (strings: TemplateStringsArray, ...values: unknown[]): PendingQuery;
  transaction: (queries: PendingQuery[]) => Promise<any[]>;
};

export const sql: Sql = Object.assign(
  (strings: TemplateStringsArray, ...values: unknown[]) => pending(strings, values),
  {
    async transaction(queries: PendingQuery[]) {
      if (!client) return missingUrl();
      return client.begin(async (tx) => {
        const results = [];
        for (const query of queries) {
          results.push(await tx(query.strings, ...(query.values as any[])));
        }
        return results;
      });
    },
  }
);

let schemaReady: Promise<void> | null = null;

async function initSchema(): Promise<void> {
  // One cheap lookup when the schema is already in place. The last index created
  // below doubles as the "everything exists" marker, so keep it last.
  const [state] = await sql`
    select to_regclass('idx_team_matches_completed') is not null
      and exists (
        select 1 from information_schema.columns
        where table_name = 'team_tournaments' and column_name = 'format'
      ) as ready
  `;
  if (state.ready) return;

  await sql.transaction([
    sql`create table if not exists team_tournaments (
      id text primary key,
      access_code text not null,
      date text not null,
      team1_name text not null,
      team2_name text not null,
      team1_sets_won int not null default 0,
      team2_sets_won int not null default 0,
      team1_total_points int not null default 0,
      team2_total_points int not null default 0,
      tournament_winner int,
      is_finalized boolean not null default false,
      created_at timestamptz not null default now(),
      format text not null default '6v6'
    )`,

    // Backfill format for DBs created before this column existed
    sql`alter table team_tournaments add column if not exists format text not null default '6v6'`,

    sql`create table if not exists team_players (
      tournament_id text not null,
      id int not null,
      name text not null,
      gender text not null,
      team_number int not null,
      primary key (tournament_id, team_number, id),
      foreign key (tournament_id) references team_tournaments(id) on delete cascade
    )`,

    sql`create table if not exists team_matches (
      tournament_id text not null,
      id int not null,
      match_type text not null,
      team1_player1_id int not null,
      team1_player2_id int not null,
      team2_player1_id int not null,
      team2_player2_id int not null,
      set1_team1_score int,
      set1_team2_score int,
      set1_winner int,
      set2_team1_score int,
      set2_team2_score int,
      set2_winner int,
      completed boolean not null default false,
      match_winner int,
      primary key (tournament_id, id),
      foreign key (tournament_id) references team_tournaments(id) on delete cascade
    )`,

    // Performance indexes
    sql`create index if not exists idx_team_tournaments_code on team_tournaments(access_code)`,
    sql`create index if not exists idx_team_tournaments_finalized_date on team_tournaments(is_finalized, date)`,
    sql`create index if not exists idx_team_players_tournament on team_players(tournament_id)`,
    sql`create index if not exists idx_team_players_name on team_players(name)`,
    sql`create index if not exists idx_team_matches_tournament on team_matches(tournament_id)`,
    sql`create index if not exists idx_team_matches_type on team_matches(tournament_id, match_type)`,
    sql`create index if not exists idx_team_matches_completed on team_matches(tournament_id, completed)`,
  ]);
}

export function ensureSchema(): Promise<void> {
  if (!schemaReady) {
    schemaReady = initSchema().catch((error) => {
      // Let the next request retry instead of failing until the instance restarts
      schemaReady = null;
      throw error;
    });
  }
  return schemaReady;
}

export type DbTeamTournamentRow = {
  id: string;
  access_code: string;
  date: string;
  team1_name: string;
  team2_name: string;
  team1_sets_won: number;
  team2_sets_won: number;
  team1_total_points: number;
  team2_total_points: number;
  tournament_winner: number | null;
  is_finalized: boolean;
  created_at: string;
  format: string;
};

export type DbTeamPlayerRow = {
  tournament_id: string;
  id: number;
  name: string;
  gender: string;
  team_number: number;
};

export type DbTeamMatchRow = {
  tournament_id: string;
  id: number;
  match_type: string;
  team1_player1_id: number;
  team1_player2_id: number;
  team2_player1_id: number;
  team2_player2_id: number;
  set1_team1_score: number | null;
  set1_team2_score: number | null;
  set1_winner: number | null;
  set2_team1_score: number | null;
  set2_team2_score: number | null;
  set2_winner: number | null;
  completed: boolean;
  match_winner: number | null;
};
