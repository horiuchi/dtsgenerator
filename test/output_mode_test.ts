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
        for (const entry of [
            {
                name: 'local named export',
                exports: [{ specifiers: [{ local: 'Foo' }] }],
                aliases: '',
            },
            {
                name: 'aliased export',
                exports: [{ specifiers: [{ local: 'Foo', exported: 'Bar' }] }],
                aliases:
                    'const bar: Bar.Inner.Item = {}; const alias: Bar = {};',
            },
            {
                name: 'multiple declarations and mixed aliases',
                exports: [
                    {
                        specifiers: [
                            { local: 'Foo' },
                            { local: 'Id' },
                            { local: 'Foo', exported: 'Bar' },
                            { local: 'Baz', exported: 'Qux' },
                        ],
                    },
                ],
                aliases:
                    'const bar: Bar.Inner.Item = {}; const qux: Qux.Item = { ref: bar };',
            },
            {
                name: 'type-only export statements',
                exports: [
                    { typeOnly: true, specifiers: [{ local: 'Foo' }] },
                    {
                        typeOnly: true,
                        specifiers: [
                            { local: 'Id' },
                            { local: 'Foo', exported: 'Bar' },
                        ],
                    },
                ],
                aliases: 'const bar: Bar.Inner.Item = {};',
            },
            {
                name: 'type-only specifiers and explicit same-name aliases',
                exports: [
                    {
                        specifiers: [
                            { local: 'Foo', exported: 'Foo' },
                            { local: 'Id', typeOnly: true },
                            { local: 'Foo', exported: 'Bar', typeOnly: true },
                        ],
                    },
                ],
                aliases: 'const bar: Bar.Inner.Item = {};',
            },
        ]) {
            it(`type-checks plugin ${entry.name} in ${mode}`, async () => {
                const output = await dtsgenerator({
                    contents: contents(),
                    config: {
                        outputMode: mode,
                        plugins: {
                            [path.join(
                                __dirname,
                                'fixtures/localNamedExports',
                            )]: {
                                prepend: entry.exports.length > 1,
                                exports: entry.exports,
                            },
                        },
                    },
                });
                const exported = entry.exports.flatMap((statement) =>
                    statement.specifiers.map((specifier) =>
                        'exported' in specifier
                            ? specifier.exported
                            : specifier.local,
                    ),
                );
                const imports = [
                    ...new Set([
                        ...(mode === 'module' ? ['Foo', 'Baz', 'Id'] : []),
                        ...exported,
                    ]),
                ].join(', ');
                const foo =
                    mode === 'module' || exported.includes('Foo')
                        ? 'Foo'
                        : 'Bar';
                assert.deepStrictEqual(
                    diagnostics({
                        'types.d.ts': output,
                        'consumer.ts': `import type { ${imports} } from './types';
                            const foo: ${foo} = {}; const item: ${foo}.Inner.Item = {};
                            ${mode === 'module' ? 'const baz: Baz.Item = { ref: item }; const id: Id = "id";' : ''}
                            ${entry.aliases}`,
                    }),
                    [],
                );
                if (mode === 'module') {
                    assert.match(output, /export interface Foo/);
                    assert.match(output, /export declare namespace Foo/);
                    assert.match(output, /export type Id/);
                    assert.doesNotMatch(output, /export \{ Foo \};/);
                } else {
                    assert.match(output, /declare interface Foo/);
                    assert.doesNotMatch(output, /export interface Foo/);
                }
            });
        }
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
    for (const mode of ['global', 'module'] as const) {
        for (const entry of [
            { local: 'Foo' },
            { local: 'Foo', exported: 'Foo' },
            { local: 'External', exported: 'Foo' },
            { local: 'External', exported: 'Foo', statementTypeOnly: true },
            { local: 'External', exported: 'Foo', typeOnly: true },
        ]) {
            it(`checks named re-export conflicts in ${mode}: ${JSON.stringify(entry)}`, async () => {
                const generate = (outputAST: boolean) =>
                    dtsgenerator({
                        contents: [parseSchema({ id: '/foo', type: 'object' })],
                        config: {
                            outputMode: mode,
                            outputAST,
                            plugins: {
                                [path.join(
                                    __dirname,
                                    'fixtures/localNamedExports',
                                )]: {
                                    prepend: true,
                                    exports: [
                                        {
                                            module: './external',
                                            typeOnly: entry.statementTypeOnly,
                                            specifiers: [entry],
                                        },
                                    ],
                                },
                            },
                        },
                    });
                if (mode === 'module') {
                    for (const outputAST of [false, true]) {
                        await assert.rejects(
                            generate(outputAST),
                            /outputMode "module".*re-export.*"Foo".*conflicts with generated named export "Foo"/,
                        );
                    }
                } else {
                    const output = await generate(false);
                    assert.match(output, /from "\.\/external"/);
                    assert.deepStrictEqual(
                        diagnostics({
                            'types.d.ts': output,
                            'external.d.ts':
                                'export interface Foo { external: true } export interface External { external: true }',
                            'consumer.ts': `import type { Foo } from './types'; const foo: Foo = { external: true };`,
                        }),
                        [],
                    );
                }
            });
        }
        it(`preserves and type-checks non-conflicting re-exports and star exports in ${mode}`, async () => {
            const output = await dtsgenerator({
                contents: [parseSchema({ id: '/foo', type: 'object' })],
                config: {
                    outputMode: mode,
                    plugins: {
                        [path.join(__dirname, 'fixtures/localNamedExports')]: {
                            exports: [
                                {
                                    module: './external',
                                    specifiers: [
                                        { local: 'External' },
                                        { local: 'Foo', exported: 'OtherFoo' },
                                    ],
                                },
                                {
                                    module: './external',
                                    typeOnly: true,
                                    specifiers: [
                                        {
                                            local: 'External',
                                            exported: 'TypeAlias',
                                        },
                                    ],
                                },
                                {
                                    module: './external',
                                    specifiers: [
                                        {
                                            local: 'External',
                                            exported: 'SpecifierAlias',
                                            typeOnly: true,
                                        },
                                    ],
                                },
                                { module: './external' },
                                { module: './external', namespace: 'All' },
                            ],
                        },
                    },
                },
            });
            assert.match(output, /export \* from "\.\/external"/);
            assert.match(output, /export \* as All from "\.\/external"/);
            assert.deepStrictEqual(
                diagnostics({
                    'types.d.ts': output,
                    'external.d.ts':
                        'export interface Foo { external: true } export interface External { external: true } export interface Star { star: true }',
                    'consumer.ts': `import type { Foo, External, OtherFoo, TypeAlias, SpecifierAlias, Star, All } from './types';
                    const foo: Foo = ${mode === 'module' ? '{}' : '{ external: true }'};
                    const external: External = { external: true };
                    const other: OtherFoo = external; const alias: TypeAlias = external;
                    const specifier: SpecifierAlias = external; const all: All.External = external;
                    const star: Star = { star: true };`,
                }),
                [],
            );
        });
    }
    for (const typeOnly of ['none', 'statement', 'specifier'] as const) {
        for (const prepend of [false, true]) {
            for (const outputAST of [false, true]) {
                it(`rejects plugin alias conflicts, typeOnly=${typeOnly}, prepend=${prepend}, outputAST=${outputAST}`, async () => {
                    await assert.rejects(
                        dtsgenerator({
                            contents: [
                                ...contents(),
                                parseSchema({ id: '/bar', type: 'object' }),
                            ],
                            config: {
                                outputMode: 'module',
                                outputAST,
                                plugins: {
                                    [path.join(
                                        __dirname,
                                        'fixtures/localNamedExports',
                                    )]: {
                                        prepend,
                                        exports: [
                                            {
                                                typeOnly:
                                                    typeOnly === 'statement',
                                                specifiers: [
                                                    {
                                                        local: 'Foo',
                                                        exported: 'Bar',
                                                        typeOnly:
                                                            typeOnly ===
                                                            'specifier',
                                                    },
                                                ],
                                            },
                                        ],
                                    },
                                },
                            },
                        }),
                        /outputMode "module".*"Foo" as "Bar".*conflicts with generated named export "Bar"/,
                    );
                });
            }
        }
    }
    it('preserves plugin aliases in global mode when a declaration shares the public name', async () => {
        const output = await dtsgenerator({
            contents: [
                ...contents(),
                parseSchema({ id: '/bar', type: 'object' }),
            ],
            config: {
                outputMode: 'global',
                plugins: {
                    [path.join(__dirname, 'fixtures/localNamedExports')]: {
                        exports: [
                            { specifiers: [{ local: 'Foo', exported: 'Bar' }] },
                        ],
                    },
                },
            },
        });
        assert.match(output, /declare interface Bar/);
        assert.match(output, /export \{ Foo as Bar \};/);
        assert.deepStrictEqual(diagnostics({ 'types.d.ts': output }), []);
    });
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
