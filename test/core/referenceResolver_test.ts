import assert from 'assert';
import dtsgenerator, { parseSchema } from '../../src/core';
import ReferenceResolver from '../../src/core/referenceResolver';
import SchemaId from '../../src/core/schemaId';

describe('reference resolver URI normalization', () => {
    it('uses the same keys for registration and references', async () => {
        const resolver = new ReferenceResolver();
        const target = parseSchema({
            $schema: 'http://json-schema.org/draft-07/schema#',
            $id: 'HTTPS://EXAMPLE.COM:443/dir/./a b.json',
            type: 'string',
        });
        resolver.registerSchema(target);
        resolver.registerSchema(
            parseSchema({
                $schema: 'http://json-schema.org/draft-07/schema#',
                $id: 'https://example.com:443/dir/root.json',
                type: 'object',
                properties: {
                    raw: {
                        $ref: 'HTTPS://EXAMPLE.COM:443/dir/sub/../a b.json',
                    },
                    encoded: { $ref: './a%20b.json' },
                },
            }),
        );
        await resolver.resolve();
        const key = 'https://example.com:443/dir/a%20b.json#';
        assert.strictEqual(resolver.dereference(key).content, target.content);
        assert.ok(
            Array.from(resolver.getAllRegisteredIdAndSchema()).some(
                ([id]) => id === key,
            ),
        );
    });

    it('reuses the resolved SchemaId instead of resolving its cache key again', async () => {
        const resolver = new ReferenceResolver();
        const target = parseSchema({ id: '../a.json', type: 'string' });
        resolver.registerSchema(target);
        // A top-level relative id keeps leading '..' until its legacy slash is
        // added; parsing that serialized key again would collapse it to /a.json.
        const key = target.id.getAbsoluteId();
        assert.strictEqual(key, '/../a.json#');
        assert.notStrictEqual(new SchemaId(key).getAbsoluteId(), key);
        // Register a schemeless reference with the same unresolved relative path.
        resolver.registerSchema(
            parseSchema({ id: '#source', $ref: '../a.json' }),
        );
        await resolver.resolve();
        assert.strictEqual(resolver.dereference(key).content, target.content);
        resolver.clear();
        assert.throws(
            () => resolver.dereference(key),
            /Target reference is not found/,
        );
    });

    it('matches registered paths, file URLs, custom schemes and query references', async () => {
        const cases: [string, string, string][] = [
            ['/dir/other.json', '/dir/root.json', './other.json'],
            ['dir/other.json', 'dir/root.json', 'other.json'],
            ['C:\\dir\\other.json', 'C:\\dir\\root.json', '.\\other.json'],
            [
                '\\\\SERVER\\share\\other.json',
                '\\\\SERVER\\share\\root.json',
                'other.json',
            ],
            ['file:///dir/other.json', 'file:///dir/root.json', 'other.json'],
            [
                'file://SERVER/share/other.json',
                'file://SERVER/share/root.json',
                'other.json',
            ],
            [
                'custom://HOST/dir/a b.json',
                'custom://host/dir/root.json',
                'a%20b.json',
            ],
            ['urn:example:foo', 'urn:example:root', 'urn:example:foo'],
            ['urn:example:foo', 'urn:example:foo', '#'],
            ['urn:example:foo', '/root.json', '/urn:example/:foo'],
            ['custom:/dir/a', 'custom:/dir/root', 'a'],
            ['custom:/dir/a', 'custom:/dir/a', '#'],
            ['custom:/dir/a', '/root.json', 'custom:/dir/a'],
            ['custom:/dir/a', '/root.json', '/custom:/dir/a'],
            ['/dir/root.json?new', '/dir/root.json?old', '?new'],
        ];
        for (const [targetId, base, reference] of cases) {
            const resolver = new ReferenceResolver();
            const target = parseSchema({ id: targetId, type: 'string' });
            resolver.registerSchema(target);
            resolver.registerSchema(
                parseSchema({
                    id: base,
                    properties: { value: { $ref: reference } },
                }),
            );
            await resolver.resolve();
            const key = new SchemaId(reference, [base]).getAbsoluteId();
            assert.strictEqual(
                resolver.dereference(key).content,
                target.content,
                targetId,
            );
        }
    });

    it('generates types for a relative $id and a local $ref', async () => {
        const output = await dtsgenerator({
            contents: [
                parseSchema({
                    $schema: 'http://json-schema.org/draft-07/schema#',
                    $id: 'dir/root.json',
                    type: 'object',
                    properties: { foo: { $ref: '#/definitions/Foo' } },
                    definitions: { Foo: { type: 'string' } },
                }),
            ],
        });
        assert.strictEqual(
            output,
            `declare namespace Dir {
    export interface RootJson {
        foo?: RootJson.Definitions.Foo;
    }
    namespace RootJson {
        namespace Definitions {
            export type Foo = string;
        }
    }
}
`,
        );
    });
});
