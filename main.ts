// Token Radar entry point.
//
// Reads the frozen snapshot, builds the pre-token board and the dashboard
// data, copies the static dashboard and its screenshots into the output
// directory, and finishes with the dossier the scorer rebuilds and compares.
// Node standard library only; nothing here touches the network.

import { copyFileSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const HERE = dirname(fileURLToPath(import.meta.url));
const SHOT_NAME = /^[A-Za-z0-9._-]{1,128}$/;

interface Options {
  input: string;
  output: string;
}

function parseArgs(argv: string[]): Options {
  let input = '/input/snapshot.json';
  let output = process.env.MAKEFUN_OUTPUT_DIR || '/output';

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    const eq = arg.indexOf('=');
    const flag = eq === -1 ? arg : arg.slice(0, eq);
    const inline = eq === -1 ? null : arg.slice(eq + 1);

    if (flag !== '--input' && flag !== '--output') {
      throw new Error(`unknown argument: ${arg}`);
    }
    const value = inline ?? argv[++i];
    if (!value) throw new Error(`${flag} needs a value`);
    if (flag === '--input') input = value;
    else output = value;
  }
  return { input, output };
}

/** The snapshot file itself, or snapshot.json inside the directory given. */
function snapshotPath(input: string): string {
  const path = resolve(input);
  if (existsSync(path) && lstatSync(path).isDirectory()) return join(path, 'snapshot.json');
  return path;
}

/**
 * Every ordinary file under a directory, as paths relative to it, in name
 * order. Dot files and dot directories are skipped; links and anything that
 * is not a plain file or directory are left out rather than followed.
 */
function plainFiles(root: string, recursive = true, prefix = ''): string[] {
  const found: string[] = [];
  const entries = readdirSync(root, { withFileTypes: true })
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  for (const entry of entries) {
    if (entry.name.startsWith('.')) continue;
    const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory() && recursive) found.push(...plainFiles(join(root, entry.name), true, rel));
    else if (entry.isFile()) found.push(rel);
  }
  return found;
}

function copyTree(from: string, to: string, files: string[]): void {
  for (const rel of files) {
    const target = join(to, rel);
    mkdirSync(dirname(target), { recursive: true });
    copyFileSync(join(from, rel), target);
  }
}

function main(): void {
  const options = parseArgs(process.argv.slice(2));
  const output = resolve(options.output);

  const snapshot = parseSnapshot(readFileSync(snapshotPath(options.input), 'utf8'));
  const { board, radar } = buildRadar(snapshot);

  const issue = boardIssue(board, snapshot);
  if (issue) throw new Error(`board check failed: ${issue}`);

  const dashboardFrom = join(HERE, 'dashboard');
  const screenshotsFrom = join(HERE, 'screenshots');
  const dashboardFiles = plainFiles(dashboardFrom);
  const screenshotFiles = plainFiles(screenshotsFrom, false);

  if (screenshotFiles.length < 3) {
    throw new Error(`screenshots/ holds ${screenshotFiles.length} files; at least 3 are required`);
  }
  for (const name of screenshotFiles) {
    const base = name.slice(name.lastIndexOf('/') + 1);
    if (!SHOT_NAME.test(base)) {
      throw new Error(`screenshot name ${base} must be 1-128 letters, digits, dots, underscores or hyphens`);
    }
  }

  mkdirSync(output, { recursive: true });
  writeFileSync(join(output, 'board.json'), `${JSON.stringify({ rows: board }, null, 2)}\n`);
  writeFileSync(join(output, 'data.js'), dataScript(radar));
  copyTree(dashboardFrom, join(output, 'dashboard'), dashboardFiles);
  copyTree(screenshotsFrom, join(output, 'screenshots'), screenshotFiles);

  const dossier = buildDossier(output, {
    text_max_bytes: 65536,
    screenshots: { max: 4, max_bytes: 524288 },
    dashboard: { max_files: 400, max_bytes: 4194304 },
  });
  writeFileSync(join(output, 'dossier.json'), dossier);

  const watchlistOnBoard = board.filter((row) => row.watchlist).length;
  console.log(`Token Radar ${radar.model_version}, snapshot ${snapshot.as_of}`);
  console.log(`protocols ${snapshot.protocols.length}, watchlist ${snapshot.watchlist.length} (${watchlistOnBoard} on board)`);
  console.log(`board rows ${board.length}, early ${radar.early_size}, live ${radar.live_size}`);
  console.log(`dashboard files ${dashboardFiles.length}, screenshots ${screenshotFiles.length}`);
  console.log(`wrote board.json, data.js and dossier.json to ${output}`);
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
