/** Node 22 avisa sobre SQLite em stderr; não confundir esse aviso com saída da aplicação. */
export function withoutSqliteWarning(stderr: string): string {
  return stderr.replace(
    /^\(node:\d+\) ExperimentalWarning: SQLite is an experimental feature and might change at any time\r?\n(?:\(Use `node --trace-warnings \.\.\.` to show where the warning was created\)\r?\n)?/gm,
    "",
  );
}
