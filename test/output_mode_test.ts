import assert from 'assert';
import path from 'path';
import * as ts from 'typescript';
import dtsgenerator, { parseSchema } from '../src/core';
import config, {
    clearToDefault,
    OutputMode,
    setConfig,
} from '../src/core/config';

function diagnostics(files: Record<string, string>): string[] {
    const sources = new Map(
        Object.entries(files).map(([name, text]) => [path.resolve(name), text]),
    );
    const options: ts.CompilerOptions = {
        strict: true,
        noEmit: true,
        types: [],
        skipLibCheck: false,
    };
    const host = ts.createCompilerHost(options);
    const getSourceFile = host.getSourceFile.bind(host);
    host.getSourceFile = (name, version, onError, fresh) => {
        const text = sources.get(name);
        return text === undefined
            ? getSourceFile(name, version, onError, fresh)
            : ts.createSourceFile(name, text, version, true);
    };
    const exists = host.fileExists.bind(host);
    host.fileExists = (name) => sources.has(name) || exists(name);
    return ts
        .getPreEmitDiagnostics(
            ts.createProgram([...sources.keys()], options, host),
        )
        .map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n'));
}

function contents() {
    return [
        parseSchema({
            id: '/foo/inner/item',
            type: 'object',
            properties: { kind: { enum: ['one', 'two'] } },
        }),
        parseSchema({
            id: '/baz/item',
            type: 'object',
            properties: { ref: { $ref: '/foo/inner/item' } },
        }),
        parseSchema({ id: '/foo', type: 'object' }),
        parseSchema({ id: '/id', type: 'string' }),
    ];
}

describe('output mode integration', function () {
    this.timeout(20000);
    beforeEach(clearToDefault);
    afterEach(clearToDefault);

    it('defaults to global, validates API values and resets configuration', async () => {
        assert.strictEqual(config.outputMode, 'global');
        for (const value of [null, true, false, 0, '', 'MODULE', 'unknown']) {
            await assert.rejects(
                dtsgenerator({
                    contents: [],
                    config: { outputMode: value as OutputMode },
                }),
                /Invalid outputMode/,
            );
        }
        setConfig({ outputMode: 'module' });
        setConfig({ outputMode: undefined });
        assert.strictEqual(config.outputMode, 'module');
        assert.strictEqual(
            await dtsgenerator({ contents: [] }),
            'export {};\n',
        );
        clearToDefault();
        assert.strictEqual(config.outputMode, 'global');
        await assert.rejects(
            dtsgenerator({ contents: [] }),
            /There is no schema/,
        );
    });
    for (const mode of ['global', 'module'] as const) {
        it(`checks mixed declarations, nested references and declaration merging in ${mode}`, async () => {
            const output = await dtsgenerator({
                contents: contents(),
                config: { outputMode: mode },
            });
            const use =
                'const a: Foo.Inner.Item = {}; const b: Baz.Item = {ref: a}; const c: Foo = {}; const id: Id = "a";';
            const files = {
                'types.d.ts': output,
                'consumer.ts':
                    (mode === 'module'
                        ? 'import type { Foo, Baz, Id } from "./types";\n'
                        : '') + use,
            };
            assert.deepStrictEqual(diagnostics(files), []);
            if (mode === 'module') {
                assert.match(output, /export declare namespace Foo/);
                assert.match(output, /export interface Foo/);
                assert.match(output, /export type Id/);
                assert.ok(
                    diagnostics({
                        'types.d.ts': output,
                        'consumer.ts': 'const a: Foo.Inner.Item = {};',
                    }).some((d) => d.includes('Foo')),
                );
            } else {
                assert.deepStrictEqual(
                    diagnostics({
                        ...files,
                        'merge.d.ts':
                            'declare namespace Foo { interface Extra {} }',
                    }),
                    [],
                );
                assert.doesNotMatch(output, /export declare namespace/);
            }
        });
    }
    for (const to of [[], ['Renamed'], ['Renamed', 'Deep']]) {
        for (const reverse of [false, true]) {
            it(`applies final exports after namespace mapping ${JSON.stringify(to)}, reverse=${reverse}`, async () => {
                const entries: [string, boolean | Record<string, unknown>][] = [
                    [
                        '@dtsgenerator/replace-namespace',
                        {
                            map: [
                                { from: ['Foo', 'Inner'], to },
                                { from: ['Baz'], to },
                            ],
                        },
                    ],
                    ['@dtsgenerator/single-quote', true],
                    ['@dtsgenerator/do-nothing', true],
                ];
                const output = await dtsgenerator({
                    contents: contents().slice(0, 2),
                    config: {
                        outputMode: 'module',
                        plugins: Object.fromEntries(
                            reverse ? entries.reverse() : entries,
                        ),
                    },
                });
                const name = to.length ? to.join('.') + '.' : '';
                const imports = to.length ? to[0] : 'Item';
                assert.deepStrictEqual(
                    diagnostics({
                        'types.d.ts': output,
                        'consumer.ts': `import type { ${imports} } from './types'; const a: ${name}Item = {};`,
                    }),
                    [],
                );
                assert.match(output, /'one'/);
                assert.match(
                    output,
                    to.length
                        ? /export declare namespace Renamed/
                        : /export interface Item/,
                );
            });
        }
    }
    for (const mode of ['global', 'module'] as const) {
        for (const remove of [false, true]) {
            it(`serializes final AST in ${mode}, remove=${remove}`, async () => {
                const output = await dtsgenerator({
                    contents: [
                        parseSchema({ id: '/foo/item', type: 'object' }),
                        parseSchema({ id: '/foo/id', type: 'string' }),
                    ],
                    config: {
                        outputMode: mode,
                        outputAST: true,
                        plugins: remove
                            ? {
                                  '@dtsgenerator/replace-namespace': {
                                      map: [{ from: ['Foo'], to: [] }],
                                  },
                              }
                            : {},
                    },
                });
                const ast = JSON.parse(output) as {
                    statements: { modifiers: { kind: ts.SyntaxKind }[] }[];
                };
                for (const node of ast.statements) {
                    assert.deepStrictEqual(
                        node.modifiers.map((m) => m.kind),
                        mode === 'global'
                            ? [ts.SyntaxKind.DeclareKeyword]
                            : remove
                              ? [ts.SyntaxKind.ExportKeyword]
                              : [
                                    ts.SyntaxKind.ExportKeyword,
                                    ts.SyntaxKind.DeclareKeyword,
                                ],
                    );
                }
            });
        }
    }
});
