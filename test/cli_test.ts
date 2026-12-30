import assert from 'assert';
import { spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';
import dtsgenerator, { parseSchema } from '../src/core';
import { clearToDefault } from '../src/core/config';

describe('CLI compatibility', function () {
    this.timeout(10000); // spawning the CLI via ts-node is slow on CI runners
    it('accepts positional schema files', () => {
        const fixtureDir = path.join(
            __dirname,
            'snapshots/json-schema-draft-04/advanced-example',
        );
        const input = path.join(fixtureDir, 'advanced_example.json');
        const expected = fs.readFileSync(
            path.join(fixtureDir, '_expected.d.ts'),
            'utf8',
        );

        const result = spawnSync(
            process.execPath,
            ['--require', 'ts-node/register', 'src/cli.ts', input],
            {
                cwd: path.join(__dirname, '..'),
                encoding: 'utf8',
                env: { ...process.env, TS_NODE_FILES: 'true' },
            },
        );

        assert.strictEqual(result.status, 0, result.stderr);
        assert.strictEqual(result.stdout, `${expected}\n`);
    });
});

describe('CLI output mode', function () {
    this.timeout(15000);
    let directory: string;
    const schema = { id: '/foo/item', type: 'object' as const };
    beforeEach(() => {
        clearToDefault();
        directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dtsgen-cli-538-'));
        fs.writeFileSync(
            path.join(directory, 'schema.json'),
            JSON.stringify(schema),
        );
    });
    afterEach(() => {
        clearToDefault();
        fs.rmSync(directory, { recursive: true, force: true });
    });
    function run(args: string[]) {
        return spawnSync(
            process.execPath,
            ['--require', 'ts-node/register', 'src/cli.ts', ...args],
            {
                cwd: path.join(__dirname, '..'),
                encoding: 'utf8',
                env: { ...process.env, TS_NODE_FILES: 'true' },
            },
        );
    }
    for (const fileMode of [undefined, 'global', 'module'] as const) {
        for (const cliMode of [undefined, 'global', 'module'] as const) {
            it(`matches API output: config=${fileMode}, CLI=${cliMode}`, async () => {
                const configFile = path.join(directory, 'config.json');
                fs.writeFileSync(
                    configFile,
                    JSON.stringify({ outputMode: fileMode }),
                );
                const args = [
                    '-c',
                    configFile,
                    path.join(directory, 'schema.json'),
                ];
                if (cliMode) {
                    args.push('--output-mode', cliMode);
                }
                const result = run(args);
                assert.strictEqual(result.status, 0, result.stderr);
                const expected = await dtsgenerator({
                    contents: [parseSchema(schema)],
                    config: { outputMode: cliMode ?? fileMode ?? 'global' },
                });
                assert.strictEqual(result.stdout, expected + '\n');
            });
        }
    }
    for (const args of [['--output-mode', 'unknown'], ['--output-mode']]) {
        it(`rejects ${args.join(' ')}`, () => {
            const result = run(args);
            assert.notStrictEqual(result.status, 0);
            assert.match(result.stderr, /output-mode/);
        });
    }
    it('rejects invalid config values', () => {
        const configFile = path.join(directory, 'invalid.json');
        fs.writeFileSync(configFile, '{"outputMode":null}');
        const result = run(['-c', configFile]);
        assert.notStrictEqual(result.status, 0);
        assert.match(result.stderr, /Invalid outputMode/);
    });
    it('reports the effective mode in --info', () => {
        const result = run(['--output-mode', 'module', '--info']);
        assert.strictEqual(result.status, 0, result.stderr);
        assert.match(result.stdout, /outputMode: module/);
    });
});
