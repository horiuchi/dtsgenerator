import assert from 'assert';
import fs from 'fs';
import path from 'path';
import * as ts from 'typescript';
import dtsgenerator from '../src/core';
import { JsonSchemaDraft07 } from '../src/core/jsonSchemaDraft07';
import { JsonSchema, parseSchema } from '../src/core/type';

function checkTypes(source: string): void {
    const filename = path.resolve('index-signature-regression.ts');
    const options: ts.CompilerOptions = {
        strict: true,
        noEmit: true,
        types: [],
    };
    const host = ts.createCompilerHost(options);
    const getSourceFile = host.getSourceFile.bind(host);
    host.getSourceFile = (
        name,
        languageVersion,
        onError,
        shouldCreateNewSourceFile,
    ) =>
        name === filename
            ? ts.createSourceFile(name, source, ts.ScriptTarget.Latest, true)
            : getSourceFile(
                  name,
                  languageVersion,
                  onError,
                  shouldCreateNewSourceFile,
              );
    const program = ts.createProgram([filename], options, host);
    assert.deepStrictEqual(
        ts
            .getPreEmitDiagnostics(program)
            .map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n')),
        [],
    );
}

describe('additional properties (#525)', () => {
    it('compiles problem details and preserves named property types', async () => {
        const fixture = path.join(
            __dirname,
            'snapshots/openapi-v3/additional-properties-conflict/schema.json',
        );
        const output = await dtsgenerator({
            contents: [
                parseSchema(
                    JSON.parse(fs.readFileSync(fixture, 'utf8')) as JsonSchema,
                ),
            ],
        });
        checkTypes(`${output}
            type Details = Components.Schemas.MicrosoftAspNetCoreMvcProblemDetails;
            type Equal<A, B> = (<T>() => T extends A ? 1 : 2) extends
                (<T>() => T extends B ? 1 : 2) ? true : false;
            type Assert<T extends true> = T;
            type CheckTitle = Assert<Equal<Details['title'], string>>;
            type CheckStatus = Assert<Equal<Details['status'], number | null>>;
            type CheckIndex = Assert<Equal<Details[string], unknown>>;
        `);
    });

    it('widens conflicting types while retaining compatible index signatures', async () => {
        const cases: [JsonSchemaDraft07.SchemaObject, boolean][] = [
            [{ type: 'string' }, false],
            [{ type: 'number' }, true],
            [{ enum: ['a', 'b'] }, false],
            [{ type: ['string', 'null'] }, true],
            [{ type: 'array', items: { type: 'string' } }, true],
        ];
        let combined = '';
        for (const [index, [property, widens]] of cases.entries()) {
            const output = await dtsgenerator({
                contents: [
                    parseSchema({
                        $schema: 'http://json-schema.org/draft-07/schema#',
                        $id: `/Case${index}`,
                        type: 'object',
                        properties: { value: property },
                        required: ['value'],
                        additionalProperties: { type: 'string' },
                    }),
                ],
            });
            assert.strictEqual(output.includes('| unknown'), widens, output);
            combined += output;
        }
        for (const [index, additionalProperties] of [
            true,
            {},
            { type: 'string' as const },
        ].entries()) {
            const output = await dtsgenerator({
                contents: [
                    parseSchema({
                        $schema: 'http://json-schema.org/draft-07/schema#',
                        $id: `/Optional${index}`,
                        type: 'object',
                        properties: { value: { type: 'string' } },
                        additionalProperties,
                    }),
                ],
            });
            assert.strictEqual(
                output.includes('| unknown'),
                index === 2,
                output,
            );
            combined += output;
        }
        const dictionary = await dtsgenerator({
            contents: [
                parseSchema({
                    $schema: 'http://json-schema.org/draft-07/schema#',
                    $id: '/Dictionary',
                    type: 'object',
                    additionalProperties: { type: 'number' },
                }),
            ],
        });
        assert.ok(!dictionary.includes('unknown'));
        checkTypes(combined + dictionary);
    });
});
