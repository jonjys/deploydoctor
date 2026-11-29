/**
 * Copy-paste SQL that closes the tables "Is my app safe?" found readable with a site's public Supabase key.
 * Written from each table's own column names (read from the project's public schema, never from rows), so the
 * policy points at the column that really ties a row to its user. Nothing here talks to a database.
 */

export type TableShape = { table: string; columns: Array<{ name: string; format?: string }> | null };

const IDENT = /^[A-Za-z_][A-Za-z0-9_]{0,62}$/;
/** Columns that usually hold the signed-in user's id, most specific first. */
const OWNER_COLUMNS = ["user_id", "owner_id", "author_id", "created_by", "creator_id", "auth_user_id", "auth_id", "uid", "profile_id"];
/** Tables whose own id is the user's id in the usual Supabase setup (a row per auth user). */
const USER_TABLES = /^(?:profiles?|users?|accounts?|members?)$/i;

/** The column that ties a row to auth.uid(), or null when none can be named with confidence. */
export function ownerColumn(shape: TableShape): string | null {
  if (!shape.columns) return null;
  const usable = shape.columns.filter(column => IDENT.test(column.name) && (!column.format || column.format === "uuid"));
  const names = new Map(usable.map(column => [column.name.toLowerCase(), column.name]));
  for (const candidate of OWNER_COLUMNS) {
    const found = names.get(candidate);
    if (found) return found;
  }
  if (USER_TABLES.test(shape.table) && names.has("id")) return names.get("id")!;
  return null;
}

const quote = (identifier: string) => `"${identifier}"`;

export function lockdownSql(tables: TableShape[]): string {
  const safe = tables.filter(shape => IDENT.test(shape.table));
  const lines = [
    `-- Locks down ${safe.length} table${safe.length === 1 ? "" : "s"} that anyone could read with your public Supabase key.`,
    "-- Supabase: SQL Editor > New query > paste > Run. It runs as one transaction: all of it applies, or none of it.",
    "-- Read each table's note first: tables everyone should see (products, published posts) have a public line to switch on.",
    "-- Afterwards, use your app signed in and signed out. A public page that goes empty needs its \"Anyone can read\" line.",
    "",
    "begin;",
  ];
  for (const shape of safe) {
    const table = `public.${quote(shape.table)}`;
    const owner = ownerColumn(shape);
    lines.push("", `-- ${shape.table}`, `alter table ${table} enable row level security;`);
    if (owner) {
      const policy = quote(`Owners use their own ${shape.table}`.slice(0, 63));
      const match = `(select auth.uid()) = ${quote(owner)}`;
      lines.push(
        `-- Each signed-in user reads and changes only the rows where ${owner} is their own id.`,
        `drop policy if exists ${policy} on ${table};`,
        `create policy ${policy} on ${table} for all to authenticated using (${match}) with check (${match});`,
        "-- If everyone should still see these rows (published posts, public profiles), remove the two dashes on the next lines;",
        "-- only owners can still change them.",
        `-- drop policy if exists ${quote(`Anyone can read ${shape.table}`.slice(0, 63))} on ${table};`,
        `-- create policy ${quote(`Anyone can read ${shape.table}`.slice(0, 63))} on ${table} for select using (true);`,
      );
    } else {
      const policy = quote(`Anyone can read ${shape.table}`.slice(0, 63));
      lines.push(
        shape.columns
          ? "-- No column ties these rows to a user, so nobody but your server (service role) can read it now."
          : "-- Its columns could not be read, so no owner rule is guessed: nobody but your server (service role) can read it now.",
        "-- If it is meant to be public (a product list, published posts), remove the two dashes on the next lines:",
        `-- drop policy if exists ${policy} on ${table};`,
        `-- create policy ${policy} on ${table} for select using (true);`,
      );
    }
  }
  lines.push("", "commit;", "");
  return lines.join("\n");
}
