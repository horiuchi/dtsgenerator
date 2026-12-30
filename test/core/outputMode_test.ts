import assert from 'assert';
import * as ts from 'typescript';
import { createModuleOutputTransformer } from '../../src/core/outputMode';

function transform(source: string): { file: ts.SourceFile; text: string } {
    const original = ts.createSourceFile(
        'types.d.ts',
        source,
        ts.ScriptTarget.Latest,
        true,
    );
    const result = ts.transform(original, [createModuleOutputTransformer()]);
    const file = result.transformed[0]!;
    const text = ts.createPrinter().printFile(file);
    result.dispose();
    return { file, text };
}

describe('module output transformer', () => {
    it('normalizes only root declarations and is idempotent', () => {
        const { text } = transform(`/** Keep comment */
            declare namespace Foo { namespace Inner { export interface Bar {} } }
            export declare interface Item {}
            declare type Id = string;`);
        assert.match(text, /\/\*\* Keep comment \*\//);
        assert.match(text, /export declare namespace Foo/);
        assert.match(text, /namespace Inner/);
        assert.doesNotMatch(text, /declare namespace Inner/);
        assert.match(text, /export interface Item/);
        assert.match(text, /export type Id/);
        assert.strictEqual(transform(text).text, text);
    });
    it('preserves augmentations, imports, exports, defaults and other declarations', () => {
        const source = `import type { X } from "x";
            import Y = require("y");
            export { X };
            export default interface DefaultType {}
            declare global { interface GlobalType {} }
            declare module "x" { interface X {} }
            declare class C {}
            declare enum E { A }
            declare const value: string;`;
        const original = ts.createSourceFile(
            'types.d.ts',
            source,
            ts.ScriptTarget.Latest,
            true,
        );
        const result = ts.transform(original, [
            createModuleOutputTransformer(),
        ]);
        assert.deepStrictEqual(
            [...result.transformed[0]!.statements],
            [...original.statements],
        );
        result.dispose();
    });
    for (const source of [
        '',
        'declare global { interface G {} }',
        'declare module "x" {}',
    ]) {
        it(`adds a module marker for ${JSON.stringify(source)}`, () => {
            assert.match(transform(source).text, /export \{\};/);
        });
    }
    it('retains a standalone export = but rejects generated named export conflicts', () => {
        assert.strictEqual(transform('export = Foo;').text, 'export = Foo;\n');
        assert.throws(
            () => transform('interface Foo {} export = Foo;'),
            /outputMode "module".*named exports.*export =/,
        );
    });
    it('preserves synthetic comments, string nodes and nested node identities', () => {
        const original = ts.createSourceFile(
            'types.d.ts',
            "type Kind = 'one';",
            ts.ScriptTarget.Latest,
            true,
        );
        const result = ts.transform(original, [
            () => (file) => {
                ts.addSyntheticLeadingComment(
                    file.statements[0]!,
                    ts.SyntaxKind.MultiLineCommentTrivia,
                    '* synthetic ',
                    true,
                );
                return file;
            },
            createModuleOutputTransformer(),
        ]);
        const node = result.transformed[0]!
            .statements[0] as ts.TypeAliasDeclaration;
        assert.strictEqual(
            node.type,
            (original.statements[0] as ts.TypeAliasDeclaration).type,
        );
        assert.match(
            ts.createPrinter().printFile(result.transformed[0]!),
            /synthetic/,
        );
        result.dispose();
    });
});
