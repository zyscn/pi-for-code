import { spawn } from 'node:child_process';
import { build } from 'esbuild';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
const root = process.cwd();
await build({ entryPoints: ['tests/host.ts'], outfile: 'dist/host-tests.cjs', bundle: true, platform: 'node', format: 'cjs', external: ['vscode'] });
const testDir = path.join(root, '.test-host'); const workspace = path.join(testDir, 'workspace with spaces');
await mkdir(workspace, { recursive: true });
const executable = process.env.VSCODE_EXECUTABLE ?? (process.platform === 'win32' ? 'C:\\Program Files\\Microsoft VS Code\\Code.exe' : 'code');
const env = { ...process.env, PI_TEST_NODE_PATH: process.execPath, PI_TEST_FIXTURE_PATH: path.join(root, 'tests', 'fixtures', 'fake-pi.mjs') };
delete env.ELECTRON_RUN_AS_NODE;
const args = [workspace, '--new-window', '--user-data-dir', path.join(testDir, 'user-data'), '--extensions-dir', path.join(testDir, 'extensions'), '--disable-extensions', '--disable-workspace-trust', '--skip-welcome', '--skip-release-notes', '--disable-updates', '--no-sandbox', '--disable-gpu-sandbox', `--extensionDevelopmentPath=${root}`, `--extensionTestsPath=${path.join(root, 'dist', 'host-tests.cjs')}`];
// Spawn the executable directly: cmd.exe mangles spaces and percent-encoded URIs.
const child = spawn(executable, args, { env, shell: false, stdio: 'inherit', windowsHide: true });
const result = await new Promise((resolve, reject) => { child.once('error', reject); child.once('close', code => resolve(code)); });
if (result !== 0) throw new Error(`VS Code extension-host test exited with ${result}.`);
