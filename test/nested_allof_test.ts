import assert from 'assert';
import dtsGenerator, { parseSchema } from '../src/core';
import { JsonSchemaDraft07 } from '../src/core/jsonSchemaDraft07';

describe("nested 'allOf' test", () => {
    const sharedObjects = [Object.prototype, Object, Object.prototype.toString];
    const descriptors = sharedObjects.map((object) =>
        Object.getOwnPropertyDescriptors(object),
    );
    afterEach(() => {
        try {
            sharedObjects.forEach((object, index) => {
                assert.deepStrictEqual(
                    Object.getOwnPropertyDescriptors(object),
                    descriptors[index],
                );
            });
        } finally {
            // Restore shared objects even when a regression assertion fails.
            sharedObjects.forEach((object, index) => {
                const original = descriptors[index]!;
                for (const key of Reflect.ownKeys(object)) {
                    if (!Object.prototype.hasOwnProperty.call(original, key)) {
                        Reflect.deleteProperty(object, key);
                    }
                }
                Object.defineProperties(object, original);
            });
        }
    });

    it('merges special-key payloads without polluting shared objects', async () => {
        const schema: JsonSchemaDraft07.SchemaObject = JSON.parse(`{
            "$id": "/test/payload",
            "$schema": "http://json-schema.org/draft-07/schema#",
            "allOf": [{
                "__proto__": {"type": "string", "dtsgeneratorPolluted": true},
                "constructor": {"prototype": {"dtsgeneratorPolluted": true}},
                "toString": {"dtsgeneratorPolluted": true},
                "type": "object",
                "properties": {"value": {"type": "number"}},
                "required": ["value"]
            }]
        }`);
        const prototype = Object.getPrototypeOf(schema);
        const parsed = parseSchema(schema);
        const result = await dtsGenerator({ contents: [parsed] });
        assert.strictEqual(
            result,
            `declare namespace Test {
    export interface Payload {
        value: number;
    }
}
`,
        );
        assert.strictEqual(parsed.content, schema);
        assert.strictEqual(Object.getPrototypeOf(schema), prototype);
        assert.strictEqual(
            Object.prototype.hasOwnProperty.call(schema, '__proto__'),
            true,
        );
    });

    it('preserves legitimate special property names composed via allOf', async () => {
        const schema: JsonSchemaDraft07.Schema = JSON.parse(`{
            "$id": "/test/specialProperties",
            "$schema": "http://json-schema.org/draft-07/schema#",
            "allOf": [
                {"properties": {"__proto__": {"type": "string"}}},
                {"properties": {"constructor": {"type": "number"}}},
                {"properties": {"prototype": {"type": "boolean"}}}
            ],
            "required": ["__proto__", "constructor", "prototype"]
        }`);
        const result = await dtsGenerator({ contents: [parseSchema(schema)] });
        assert.strictEqual(
            result,
            `declare namespace Test {
    export interface SpecialProperties {
        __proto__: string;
        constructor: number;
        prototype: boolean;
    }
}
`,
        );
    });

    it("single 'allOf' nesting schema", async () => {
        const schema: JsonSchemaDraft07.Schema = {
            $id: '/test/nested/allOf',
            $schema: 'http://json-schema.org/draft-07/schema#',
            type: 'object',
            allOf: [
                {
                    type: 'object',
                    properties: {
                        a: { type: 'string' },
                    },
                },
                {
                    type: 'object',
                    allOf: [
                        {
                            type: 'object',
                            properties: {
                                b: { type: 'string' },
                            },
                        },
                        {
                            type: 'object',
                            properties: {
                                c: { type: 'string' },
                            },
                        },
                    ],
                },
            ],
            required: ['a', 'b', 'c'],
        };
        const result = await dtsGenerator({ contents: [parseSchema(schema)] });

        const expected = `declare namespace Test {
    namespace Nested {
        export interface AllOf {
            a: string;
            b: string;
            c: string;
        }
    }
}
`;
        assert.strictEqual(
            result,
            expected,
            "Nested 'allOf' definitions should result in all properties being included in the output interface.",
        );
    });
    it("multiple 'allOf' nestings schema", async () => {
        const schema: JsonSchemaDraft07.Schema = {
            $id: '/test/nested/allOf',
            $schema: 'http://json-schema.org/draft-07/schema#',
            type: 'object',
            allOf: [
                {
                    type: 'object',
                    properties: {
                        a: { type: 'string' },
                    },
                },
                {
                    type: 'object',
                    allOf: [
                        {
                            type: 'object',
                            properties: {
                                b: { type: 'string' },
                            },
                        },
                        {
                            type: 'object',
                            allOf: [
                                {
                                    type: 'object',
                                    properties: {
                                        c: { type: 'string' },
                                    },
                                },
                                {
                                    type: 'object',
                                    properties: {
                                        d: { type: 'string' },
                                    },
                                },
                            ],
                        },
                        {
                            type: 'object',
                            allOf: [
                                {
                                    type: 'object',
                                    properties: {
                                        c: { type: 'string' },
                                    },
                                },
                                {
                                    type: 'object',
                                    properties: {
                                        e: { type: 'string' },
                                    },
                                },
                                {
                                    type: 'object',
                                    properties: {
                                        f: { type: 'string' },
                                    },
                                },
                            ],
                        },
                    ],
                },
            ],
            required: ['a', 'b', 'c', 'd', 'e', 'f'],
        };
        const result = await dtsGenerator({ contents: [parseSchema(schema)] });

        const expected = `declare namespace Test {
    namespace Nested {
        export interface AllOf {
            a: string;
            b: string;
            c: string;
            d: string;
            e: string;
            f: string;
        }
    }
}
`;
        assert.strictEqual(
            result,
            expected,
            "Nested 'allOf' definitions should result in all properties being included in the output interface.",
        );
    });

    it("refed 'allOf' nested schema", async () => {
        const schema: JsonSchemaDraft07.Schema = {
            $id: '/test/nested/allOf',
            $schema: 'http://json-schema.org/draft-07/schema#',
            type: 'object',
            definitions: {
                A: {
                    properties: {
                        s: {
                            allOf: [
                                {
                                    type: 'string',
                                },
                            ],
                        },
                    },
                },
                B: {
                    properties: {
                        ref: {
                            allOf: [
                                {
                                    $ref: '#/definitions/A',
                                },
                            ],
                        },
                    },
                },
            },
            properties: {
                bref: {
                    $ref: '#/definitions/B',
                },
            },
        };
        const result = await dtsGenerator({ contents: [parseSchema(schema)] });

        const expected = `declare namespace Test {
    namespace Nested {
        export interface AllOf {
            bref?: AllOf.Definitions.B;
        }
        namespace AllOf {
            namespace Definitions {
                export interface A {
                    s?: string;
                }
                export interface B {
                    ref?: {
                        s?: string;
                    };
                }
            }
        }
    }
}
`;
        assert.strictEqual(result, expected);
    });
});
