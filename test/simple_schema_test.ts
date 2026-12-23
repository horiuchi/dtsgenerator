import assert from 'assert';
import dtsgenerator from '../src/core';
import { clearToDefault } from '../src/core/config';
import { JsonSchemaDraft04 } from '../src/core/jsonSchemaDraft04';
import { JsonSchemaDraft07 } from '../src/core/jsonSchemaDraft07';
import { OpenApisV2 } from '../src/core/openApiV2';
import { OpenApisV3 } from '../src/core/openApiV3';
import { parseSchema, JsonSchema } from '../src/core/type';

describe('simple schema test', () => {
    describe('compound const/enum literals (#573)', () => {
        const objectType = `{
    a: 1;
}`;
        const tupleType = `[
    1,
    2
]`;
        const emptyObjectType = `{
    [key: string]: never;
}`;
        const emptyTupleType = `[
]`;
        const nestedType = `{
    values: [
        {
            a: -1;
        },
        [
            true,
            null,
            "x"
        ]
    ];
}`;
        const keywordType = `{
    $ref: "#/missing";
    type: "number";
    const: {
        "a-b": 1;
        "": false;
    };
}`;
        const cases: [string, JsonSchemaDraft07.SchemaObject, string][] = [
            ['A: object const', { const: { a: 1 } }, objectType],
            [
                'B: object and array enum',
                { enum: [{ a: 1 }, [1, 2]] },
                `${objectType} | ${tupleType}`,
            ],
            [
                'C: typed object const',
                { type: 'object', const: { a: 1 } },
                objectType,
            ],
            ['empty object const', { const: {} }, emptyObjectType],
            ['empty object enum', { enum: [{}] }, emptyObjectType],
            ['empty array const', { const: [] }, emptyTupleType],
            ['empty array enum', { enum: [[]] }, emptyTupleType],
            [
                'nested const',
                { const: { values: [{ a: -1 }, [true, null, 'x']] } },
                nestedType,
            ],
            [
                'nested enum',
                { enum: [{ values: [{ a: -1 }, [true, null, 'x']] }] },
                nestedType,
            ],
            [
                'schema keywords in const are data',
                {
                    const: {
                        $ref: '#/missing',
                        type: 'number',
                        const: { 'a-b': 1, '': false },
                    },
                },
                keywordType,
            ],
            [
                'schema keywords in enum are data',
                {
                    enum: [
                        {
                            $ref: '#/missing',
                            type: 'number',
                            const: { 'a-b': 1, '': false },
                        },
                    ],
                },
                keywordType,
            ],
            [
                'mixed scalar and composite enum',
                { enum: ['x', -1, true, null, { a: 1 }, [1, 2], {}, []] },
                `"x" | -1 | true | null | ${objectType} | ${tupleType} | ${emptyObjectType} | ${emptyTupleType}`,
            ],
            [
                'object containing an array of objects',
                {
                    const: {
                        users: [
                            { id: 1, name: 'a' },
                            { id: 2, name: 'b' },
                        ],
                    },
                },
                `{
    users: [
        {
            id: 1;
            name: "a";
        },
        {
            id: 2;
            name: "b";
        }
    ];
}`,
            ],
            [
                'deeply nested objects with mixed properties',
                {
                    const: {
                        app: {
                            name: 'demo',
                            version: 1,
                            settings: {
                                enabled: true,
                                theme: {
                                    palette: ['navy', 'white'],
                                    contrast: 2,
                                },
                                routes: [
                                    { path: '/', meta: { public: false } },
                                ],
                            },
                        },
                    },
                },
                `{
    app: {
        name: "demo";
        version: 1;
        settings: {
            enabled: true;
            theme: {
                palette: [
                    "navy",
                    "white"
                ];
                contrast: 2;
            };
            routes: [
                {
                    path: "/";
                    meta: {
                        public: false;
                    };
                }
            ];
        };
    };
}`,
            ],
            [
                'enum with differently nested composite values',
                {
                    enum: [
                        {
                            groups: [
                                { members: [{ id: 1, roles: ['admin'] }] },
                            ],
                        },
                        [[{ id: 2 }], [{ id: 3, meta: { active: true } }]],
                        { settings: { fallback: { values: [null, false] } } },
                    ],
                },
                `{
    groups: [
        {
            members: [
                {
                    id: 1;
                    roles: [
                        "admin"
                    ];
                }
            ];
        }
    ];
} | [
    [
        {
            id: 2;
        }
    ],
    [
        {
            id: 3;
            meta: {
                active: true;
            };
        }
    ]
] | {
    settings: {
        fallback: {
            values: [
                null,
                false
            ];
        };
    };
}`,
            ],
            [
                'deeply nested empty composites and scalar leaves',
                {
                    const: {
                        payload: [
                            {
                                emptyObject: {},
                                emptyArray: [],
                                nested: { leaves: [null, true, false] },
                            },
                        ],
                    },
                },
                `{
    payload: [
        {
            emptyObject: {
                [key: string]: never;
            };
            emptyArray: [
            ];
            nested: {
                leaves: [
                    null,
                    true,
                    false
                ];
            };
        }
    ];
}`,
            ],
        ];
        for (const [name, schema, expectedType] of cases) {
            it(name, async () => {
                const result = await dtsgenerator({
                    contents: [
                        parseSchema({
                            $id: '/literal',
                            $schema: 'http://json-schema.org/draft-07/schema#',
                            ...schema,
                        }),
                    ],
                });
                assert.strictEqual(
                    result,
                    `declare type Literal = ${expectedType};\n`,
                );
            });
        }

        for (const type of [
            'string',
            'integer',
            'number',
            'boolean',
            'null',
        ] as const) {
            it(`handles composites before ${type} coercion`, async () => {
                const result = await dtsgenerator({
                    contents: [
                        parseSchema({
                            $id: '/literal',
                            $schema: 'http://json-schema.org/draft-07/schema#',
                            type,
                            enum: [{ a: 1 }, [1, 2]],
                        }),
                    ],
                });
                assert.strictEqual(
                    result,
                    `declare type Literal = ${objectType} | ${tupleType};\n`,
                );
            });
        }

        it('preserves scalar coercion for const and enum properties', async () => {
            const schema: JsonSchemaDraft07.Schema = {
                $id: '/literal',
                $schema: 'http://json-schema.org/draft-07/schema#',
                type: 'object',
                properties: {
                    stringConst: { type: 'string', const: 1 },
                    stringEnum: { type: 'string', enum: [1, false] },
                    integerConst: { type: 'integer', const: '2' },
                    numberEnum: { type: 'number', enum: ['-3', '4.5'] },
                    booleanConst: { type: 'boolean', const: 0 },
                    booleanEnum: { type: 'boolean', enum: ['', 1] },
                    nullConst: { type: 'null', const: 'x' },
                },
            };
            const result = await dtsgenerator({
                contents: [parseSchema(schema)],
            });
            assert.strictEqual(
                result,
                `declare interface Literal {
    stringConst?: "1";
    stringEnum?: "1" | "false";
    integerConst?: 2;
    numberEnum?: -3 | 4.5;
    booleanConst?: false;
    booleanEnum?: false | true;
    nullConst?: null;
}
`,
            );
        });

        it('generates compound const/enum properties', async () => {
            const schema: JsonSchemaDraft07.Schema = {
                $id: '/literal',
                $schema: 'http://json-schema.org/draft-07/schema#',
                type: 'object',
                properties: {
                    object: { type: 'object', const: { a: 1 } },
                    array: { type: 'array', const: [1, 2] },
                    choice: { enum: [{ a: 1 }, [1, 2]] },
                    emptyObject: { const: {} },
                    emptyArray: { type: 'array', enum: [[]] },
                },
            };
            const result = await dtsgenerator({
                contents: [parseSchema(schema)],
            });
            assert.strictEqual(
                result,
                `declare interface Literal {
    object?: {
        a: 1;
    };
    array?: [
        1,
        2
    ];
    choice?: {
        a: 1;
    } | [
        1,
        2
    ];
    emptyObject?: {
        [key: string]: never;
    };
    emptyArray?: [
    ];
}
`,
            );
        });
    });

    describe('deeply nested const/enum properties (#573)', () => {
        it('generates a deeply nested const property', async () => {
            const schema: JsonSchemaDraft07.Schema = {
                $id: '/literal',
                $schema: 'http://json-schema.org/draft-07/schema#',
                type: 'object',
                properties: {
                    payload: {
                        const: {
                            rows: [
                                {
                                    cells: [
                                        { value: 1, meta: { enabled: true } },
                                    ],
                                },
                            ],
                        },
                    },
                },
            };
            const result = await dtsgenerator({
                contents: [parseSchema(schema)],
            });
            assert.strictEqual(
                result,
                `declare interface Literal {
    payload?: {
        rows: [
            {
                cells: [
                    {
                        value: 1;
                        meta: {
                            enabled: true;
                        };
                    }
                ];
            }
        ];
    };
}
`,
            );
        });

        it('generates a deeply nested enum property', async () => {
            const schema: JsonSchemaDraft07.Schema = {
                $id: '/literal',
                $schema: 'http://json-schema.org/draft-07/schema#',
                type: 'object',
                required: ['choice'],
                properties: {
                    choice: {
                        enum: [
                            { batches: [[{ id: 1 }]] },
                            [{ meta: { flags: [false, null] } }],
                        ],
                    },
                },
            };
            const result = await dtsgenerator({
                contents: [parseSchema(schema)],
            });
            assert.strictEqual(
                result,
                `declare interface Literal {
    choice: {
        batches: [
            [
                {
                    id: 1;
                }
            ]
        ];
    } | [
        {
            meta: {
                flags: [
                    false,
                    null
                ];
            };
        }
    ];
}
`,
            );
        });
    });

    it('no property schema', async () => {
        const schema: JsonSchemaDraft04.Schema = {
            id: '/test/no_prop',
            type: 'object',
        };
        const result = await dtsgenerator({ contents: [parseSchema(schema)] });

        const expected = `declare namespace Test {
    export interface NoProp {
    }
}
`;
        assert.strictEqual(result, expected, result);
    });
    it('no namespace schema', async () => {
        const schema: JsonSchemaDraft04.Schema = {
            id: '/no_namespace',
            type: 'object',
        };
        const result = await dtsgenerator({ contents: [parseSchema(schema)] });

        const expected = `declare interface NoNamespace {
}
`;
        assert.strictEqual(result, expected, result);
    });
    it('one line schema', async () => {
        const schema: JsonSchemaDraft04.Schema = {
            id: '/test/one_line',
            type: 'object',
            properties: {
                name: {
                    type: 'string',
                },
            },
        };
        const result = await dtsgenerator({ contents: [parseSchema(schema)] });

        const expected = `declare namespace Test {
    export interface OneLine {
        name?: string;
    }
}
`;
        assert.strictEqual(result, expected, result);
    });
    it('no type schema', async () => {
        const schema: JsonSchema = {
            id: '/test/no_type',
        };
        const result = await dtsgenerator({ contents: [parseSchema(schema)] });

        const expected = `declare namespace Test {
    export type NoType = any;
}
`;
        assert.strictEqual(result, expected, result);
    });
    it('include array schema', async () => {
        const schema: JsonSchemaDraft04.Schema = {
            id: '/test/inc_array',
            type: 'object',
            properties: {
                id: {
                    type: 'integer',
                },
                array: {
                    type: 'array',
                    items: {
                        type: ['string', 'integer', 'boolean', 'null'],
                    },
                },
            },
        };
        const result = await dtsgenerator({ contents: [parseSchema(schema)] });

        const expected = `declare namespace Test {
    export interface IncArray {
        id?: number;
        array?: (string | number | boolean | null)[];
    }
}
`;
        assert.strictEqual(result, expected, result);
    });
    it('all simple type schema', async () => {
        const schema: JsonSchemaDraft04.Schema = {
            id: '/test/all_simple_type',
            type: 'object',
            properties: {
                array: {
                    type: 'array',
                    items: {
                        anyOf: [
                            { type: 'string' },
                            {
                                type: 'array',
                                items: {
                                    type: 'string',
                                },
                            },
                        ],
                    },
                },
                boolean: {
                    type: 'boolean',
                },
                integer: {
                    type: 'integer',
                },
                null: {
                    type: 'null',
                },
                number: {
                    type: 'number',
                },
                object: {
                    type: 'object',
                },
                string: {
                    type: 'string',
                },
                any: {
                    type: 'any',
                },
                undefined: {
                    type: 'undefined',
                },
            },
            required: ['array', 'boolean', 'integer'],
        };
        const result = await dtsgenerator({ contents: [parseSchema(schema)] });

        const expected = `declare namespace Test {
    export interface AllSimpleType {
        array: (string | string[])[];
        boolean: boolean;
        integer: number;
        null?: null;
        number?: number;
        object?: {
            [key: string]: any;
        };
        string?: string;
        any?: any;
        undefined?: undefined;
    }
}
`;
        assert.strictEqual(result, expected, result);
    });
    it('string, integer and number enum schema', async () => {
        const schema: JsonSchemaDraft04.Schema = {
            id: '/test/enum_string_vs_integer_number',
            type: 'object',
            properties: {
                port: {
                    type: 'integer',
                    enum: [1, 2, 3],
                },
                status: {
                    type: 'number',
                    enum: [1, 2, 3],
                },
                direction: {
                    type: 'string',
                    enum: ['NW', 'NE', 'SW', 'SE'],
                },
            },
        };
        const result = await dtsgenerator({ contents: [parseSchema(schema)] });

        const expected = `declare namespace Test {
    export interface EnumStringVsIntegerNumber {
        port?: 1 | 2 | 3;
        status?: 1 | 2 | 3;
        direction?: "NW" | "NE" | "SW" | "SE";
    }
}
`;
        assert.strictEqual(result, expected, result);
    });
    it('other type enum schema', async () => {
        const schema: JsonSchemaDraft04.Schema = {
            id: '/test/enum_other_type',
            type: 'object',
            properties: {
                nullEnum: {
                    type: ['null'],
                    enum: [null],
                },
                nonTypeNum: {
                    enum: [1, 2, 3],
                },
                mixed: {
                    enum: [true, 1, 'OK'],
                },
            },
        };
        const result = await dtsgenerator({ contents: [parseSchema(schema)] });

        const expected = `declare namespace Test {
    export interface EnumOtherType {
        nullEnum?: null;
        nonTypeNum?: 1 | 2 | 3;
        mixed?: true | 1 | "OK";
    }
}
`;
        assert.strictEqual(result, expected, result);
    });
    it('number type enum schema', async () => {
        const schema: JsonSchemaDraft04.Schema = {
            id: '/test/number_type',
            type: 'object',
            properties: {
                numbers: {
                    enum: [
                        '001',
                        '002',
                        '003',
                        '004',
                        '005',
                        '006',
                        '007',
                        '008',
                        '009',
                        '010',
                    ],
                    example: '001',
                },
            },
        };
        const result = await dtsgenerator({ contents: [parseSchema(schema)] });

        const expected = `declare namespace Test {
    export interface NumberType {
        /**
         * example:
         * 001
         */
        numbers?: "001" | "002" | "003" | "004" | "005" | "006" | "007" | "008" | "009" | "010";
    }
}
`;
        assert.strictEqual(result, expected, result);
    });
    it('positive and negative number type enum schema', async () => {
        const schema: JsonSchemaDraft04.Schema = {
            id: '/test/positive_negative_number_type',
            type: 'object',
            properties: {
                numbers: {
                    enum: [1, -1],
                    example: '1',
                },
            },
        };
        const result = await dtsgenerator({ contents: [parseSchema(schema)] });

        const expected = `declare namespace Test {
    export interface PositiveNegativeNumberType {
        /**
         * example:
         * 1
         */
        numbers?: 1 | -1;
    }
}
`;
        assert.strictEqual(result, expected, result);
    });
    it('include const schema', async () => {
        const schema: JsonSchemaDraft07.Schema = {
            $id: '/test/include_const',
            $schema: 'http://json-schema.org/draft-07/schema#',
            type: 'object',
            properties: {
                port: {
                    type: 'integer',
                    const: 1,
                },
                direction: {
                    type: 'string',
                    const: 'NE',
                },
                isActive: {
                    type: 'boolean',
                    const: true,
                },
                debug: {
                    const: null,
                },
            },
        };
        const result = await dtsgenerator({ contents: [parseSchema(schema)] });

        const expected = `declare namespace Test {
    export interface IncludeConst {
        port?: 1;
        direction?: "NE";
        isActive?: true;
        debug?: null;
    }
}
`;
        assert.strictEqual(result, expected, result);
    });
    it('inner object schema', async () => {
        const schema: JsonSchemaDraft04.Schema = {
            id: '/test/inner_object',
            type: 'object',
            properties: {
                title: {
                    type: 'string',
                },
                options: {
                    type: 'object',
                    properties: {
                        A: { type: 'integer' },
                        B: { type: 'number' },
                        C: { type: 'string' },
                    },
                },
            },
        };
        const result = await dtsgenerator({ contents: [parseSchema(schema)] });

        const expected = `declare namespace Test {
    export interface InnerObject {
        title?: string;
        options?: {
            A?: number;
            B?: number;
            C?: string;
        };
    }
}
`;
        assert.strictEqual(result, expected, result);
    });
    it('object array schema', async () => {
        const schema: JsonSchemaDraft04.Schema = {
            id: '/test/object_array',
            type: 'object',
            properties: {
                array: {
                    type: 'array',
                    items: {
                        type: 'object',
                        properties: {
                            name: { type: 'string' },
                            items: {
                                type: 'array',
                                items: {
                                    type: 'string',
                                },
                            },
                        },
                    },
                },
            },
        };
        const result = await dtsgenerator({ contents: [parseSchema(schema)] });

        const expected = `declare namespace Test {
    export interface ObjectArray {
        array?: {
            name?: string;
            items?: string[];
        }[];
    }
}
`;
        assert.strictEqual(result, expected, result);
    });
    it('root array schema', async () => {
        const schema: JsonSchemaDraft04.Schema = {
            id: 'test/root/root_array',
            type: 'array',
            items: {
                type: 'string',
            },
        };
        const result = await dtsgenerator({ contents: [parseSchema(schema)] });

        const expected = `declare namespace Test {
    namespace Root {
        export type RootArray = string[];
    }
}
`;
        assert.strictEqual(result, expected, result);
    });
    it('root no type schema', async () => {
        const schema: JsonSchemaDraft04.Schema = {
            id: 'test/root/no_type',
            description: 'This is any type schema',
            additionalProperties: true,
        };
        const result = await dtsgenerator({ contents: [parseSchema(schema)] });

        const expected = `declare namespace Test {
    namespace Root {
        /**
         * This is any type schema
         */
        export interface NoType {
            [name: string]: any;
        }
    }
}
`;
        assert.strictEqual(result, expected, result);
    });
    it('root any schema', async () => {
        const schema: JsonSchemaDraft04.Schema = {
            id: 'test/root/root_any',
            description: 'This is any type schema',
            type: 'any',
        };
        const result = await dtsgenerator({ contents: [parseSchema(schema)] });

        const expected = `declare namespace Test {
    namespace Root {
        /**
         * This is any type schema
         */
        export interface RootAny {
            [name: string]: any;
        }
    }
}
`;
        assert.strictEqual(result, expected, result);
    });
    it('include example schema', async () => {
        const schema: JsonSchemaDraft04.Schema = {
            id: 'test/example/root',
            example:
                '  How get this schema.\n  Also, How get this data from hoge.\n   /* hoge from fuga. */',
            properties: {
                name: {
                    type: ['string', 'null'],
                    example: 'how get name property',
                },
            },
        };

        const result = await dtsgenerator({ contents: [parseSchema(schema)] });
        const expected = `declare namespace Test {
    namespace Example {
        /**
         * example:
         *   How get this schema.
         *   Also, How get this data from hoge.
         *    /* hoge from fuga. *\u200B/
         */
        export interface Root {
            /**
             * example:
             * how get name property
             */
            name?: string | null;
        }
    }
}
`;
        assert.strictEqual(result, expected, result);
    });
    it('include objected example schema', async () => {
        const schema: JsonSchemaDraft07.Schema = {
            $id: 'test/example2/root',
            $schema: 'http://json-schema.org/draft-07/schema#',
            examples: [
                {
                    ex1: { name: 'test case 1' },
                    ex2: { name: 'test case 2' },
                    ex3: { name: null },
                },
            ],
            properties: {
                name: {
                    type: ['string', 'null'],
                },
            },
        };

        const result = await dtsgenerator({ contents: [parseSchema(schema)] });
        const expected = `declare namespace Test {
    namespace Example2 {
        /**
         * example:
         * {
         *   "ex1": {
         *     "name": "test case 1"
         *   },
         *   "ex2": {
         *     "name": "test case 2"
         *   },
         *   "ex3": {
         *     "name": null
         *   }
         * }
         */
        export interface Root {
            name?: string | null;
        }
    }
}
`;
        assert.strictEqual(result, expected, result);
    });
    it('include nullable schema', async () => {
        const schema: JsonSchemaDraft04.Schema = {
            id: 'test/nullable/root',
            properties: {
                id: {
                    type: 'integer',
                    nullable: true,
                },
                n: {
                    nullable: true,
                },
                sb: {
                    type: ['string', 'boolean'],
                    nullable: true,
                },
            },
        };

        const result = await dtsgenerator({ contents: [parseSchema(schema)] });
        const expected = `declare namespace Test {
    namespace Nullable {
        export interface Root {
            id?: number | null;
            n?: null;
            sb?: string | boolean | null;
        }
    }
}
`;
        assert.strictEqual(result, expected, result);
    });
    it('include format schema', async () => {
        const schema: JsonSchemaDraft04.Schema = {
            id: 'test/format/root',
            properties: {
                id: {
                    type: 'integer',
                    format: 'int64',
                },
            },
        };

        const result = await dtsgenerator({ contents: [parseSchema(schema)] });
        const expected = `declare namespace Test {
    namespace Format {
        export interface Root {
            id?: number; // int64
        }
    }
}
`;
        assert.strictEqual(result, expected, result);
    });
    it('include $ref schema', async () => {
        const schema: JsonSchemaDraft04.Schema = {
            id: 'test/ref/include-ref',
            type: 'object',
            definitions: {
                id: {
                    type: 'string',
                    format: 'uri',
                },
            },
            properties: {
                'sub-id': {
                    $ref: '#/definitions/id',
                },
            },
        };
        const result = await dtsgenerator({ contents: [parseSchema(schema)] });

        const expected = `declare namespace Test {
    namespace Ref {
        export interface IncludeRef {
            "sub-id"?: IncludeRef.Definitions.Id /* uri */;
        }
        namespace IncludeRef {
            namespace Definitions {
                export type Id = string; // uri
            }
        }
    }
}
`;
        assert.strictEqual(result, expected, result);
    });
    it('include $ref schema 2', async () => {
        const schema: JsonSchemaDraft04.Schema = {
            id: 'test/ref/include_ref2',
            type: 'object',
            definitions: {
                'test $ref': {
                    type: 'string',
                },
            },
            properties: {
                'sub-name': {
                    $ref: '#/definitions/test $ref',
                },
            },
        };
        const result = await dtsgenerator({ contents: [parseSchema(schema)] });

        const expected = `declare namespace Test {
    namespace Ref {
        export interface IncludeRef2 {
            "sub-name"?: IncludeRef2.Definitions.Test$Ref;
        }
        namespace IncludeRef2 {
            namespace Definitions {
                export type Test$Ref = string;
            }
        }
    }
}
`;
        assert.strictEqual(result, expected, result);
    });
    it('include `/` properties schema', async () => {
        const schema: JsonSchemaDraft04.Schema = {
            id: '/test/include/slash',
            type: 'object',
            properties: {
                'a/b': {
                    type: 'string',
                },
            },
        };
        const result = await dtsgenerator({ contents: [parseSchema(schema)] });

        const expected = `declare namespace Test {
    namespace Include {
        export interface Slash {
            "a/b"?: string;
        }
    }
}
`;
        assert.strictEqual(result, expected, result);
    });
    it('include numeric properties schema', async () => {
        const schema: JsonSchemaDraft04.Schema = {
            id: '/test/include/123',
            type: 'object',
            properties: {
                1: { type: 'number' },
                2: { type: 'string' },
                3: { type: 'boolean' },
            },
            required: ['1', '3'],
        };
        const result = await dtsgenerator({ contents: [parseSchema(schema)] });

        const expected = `declare namespace Test {
    namespace Include {
        export interface $123 {
            "1": number;
            "2"?: string;
            "3": boolean;
        }
    }
}
`;
        assert.strictEqual(result, expected, result);
    });
    it(' model in multiple allOf', async () => {
        const schema: OpenApisV2.SchemaJson = {
            swagger: '2.0',
            info: {
                title: 'swagger 2.0 sample',
                version: '0.1.0',
            },
            paths: {},
            definitions: {
                Parent: {
                    type: 'object',
                    properties: {
                        parent: {
                            type: 'string',
                        },
                    },
                },
                FirstChild: {
                    allOf: [
                        { $ref: '#/definitions/Parent' },
                        {
                            type: 'object',
                            properties: {
                                first: {
                                    type: 'string',
                                },
                            },
                        },
                    ],
                },
                SecondChild: {
                    allOf: [
                        { $ref: '#/definitions/Parent' },
                        {
                            type: 'object',
                            properties: {
                                second: {
                                    type: 'string',
                                },
                            },
                        },
                    ],
                },
            },
        };
        const result = await dtsgenerator({ contents: [parseSchema(schema)] });

        const expected = `declare namespace Definitions {
    export interface FirstChild {
        parent?: string;
        first?: string;
    }
    export interface Parent {
        parent?: string;
    }
    export interface SecondChild {
        parent?: string;
        second?: string;
    }
}
`;
        assert.strictEqual(result, expected, result);
    });
    it(' model in multiple allOf nested ordered $refs', async () => {
        const schema: OpenApisV2.SchemaJson = {
            swagger: '2.0',
            info: {
                title: 'swagger 2.0 sample',
                version: '0.1.0',
            },
            paths: {},
            definitions: {
                Parent: {
                    type: 'object',
                    properties: {
                        parent: {
                            type: 'string',
                        },
                    },
                },
                FirstChild: {
                    allOf: [{ $ref: '#/definitions/Parent' }],
                    type: 'object',
                    properties: {
                        first: {
                            type: 'string',
                        },
                    },
                },
                SecondChild: {
                    allOf: [{ $ref: '#/definitions/FirstChild' }],
                    type: 'object',
                    properties: {
                        second: {
                            type: 'string',
                        },
                    },
                },
            },
        };
        const result = await dtsgenerator({ contents: [parseSchema(schema)] });

        const expected = `declare namespace Definitions {
    export interface FirstChild {
        parent?: string;
        first?: string;
    }
    export interface Parent {
        parent?: string;
    }
    export interface SecondChild {
        parent?: string;
        first?: string;
        second?: string;
    }
}
`;
        assert.strictEqual(result, expected, result);
    });
    it(' model in multiple allOf nested unordered $refs', async () => {
        const schema: OpenApisV2.SchemaJson = {
            swagger: '2.0',
            info: {
                title: 'swagger 2.0 sample',
                version: '0.1.0',
            },
            paths: {},
            definitions: {
                Parent: {
                    type: 'object',
                    properties: {
                        parent: {
                            type: 'string',
                        },
                    },
                },
                FirstChild: {
                    allOf: [{ $ref: '#/definitions/SecondChild' }],
                    type: 'object',
                    properties: {
                        first: {
                            type: 'string',
                        },
                    },
                },
                SecondChild: {
                    allOf: [{ $ref: '#/definitions/Parent' }],
                    type: 'object',
                    properties: {
                        second: {
                            type: 'string',
                        },
                    },
                },
            },
        };
        const result = await dtsgenerator({ contents: [parseSchema(schema)] });

        const expected = `declare namespace Definitions {
    export interface FirstChild {
        parent?: string;
        second?: string;
        first?: string;
    }
    export interface Parent {
        parent?: string;
    }
    export interface SecondChild {
        parent?: string;
        second?: string;
    }
}
`;
        assert.strictEqual(result, expected, result);
    });
    it('should include allOf schemas', async () => {
        const baseSchema: JsonSchemaDraft04.Schema = {
            id: 'http://test/zzz/allOf/base',
            type: 'object',
            properties: {
                id: {
                    type: 'string',
                },
            },
            required: ['id'],
        };
        const extendedSchema: JsonSchemaDraft04.Schema = {
            id: 'http://test/zzz/allOf/extended',
            type: 'object',
            allOf: [{ $ref: '/zzz/allOf/base' }],
            properties: {
                value: {
                    type: 'number',
                },
            },
            required: ['value'],
        };
        const separateSchema: JsonSchemaDraft04.Schema = {
            id: 'http://test/separate',
            type: 'object',
            properties: {
                message: {
                    type: 'string',
                },
            },
            required: ['message'],
        };
        const combinedSchema: JsonSchemaDraft04.Schema = {
            id: 'http://test/combined',
            type: 'object',
            allOf: [{ $ref: '/zzz/allOf/extended' }, { $ref: '/separate' }],
        };

        const result = await dtsgenerator({
            contents: [
                baseSchema,
                extendedSchema,
                separateSchema,
                combinedSchema,
            ].map((s) => parseSchema(s)),
        });

        const expected = `declare namespace Test {
    export interface Combined {
        id: string;
        value: number;
        message: string;
    }
    export interface Separate {
        message: string;
    }
    namespace Zzz {
        namespace AllOf {
            export interface Base {
                id: string;
            }
            export interface Extended {
                id: string;
                value: number;
            }
        }
    }
}
`;
        assert.strictEqual(result, expected, result);
    });
    it('should inherited allOf schemas', async () => {
        const baseSchema: JsonSchemaDraft04.Schema = {
            id: 'http://inherited/allOf/base',
            type: 'object',
            properties: {
                id: { type: 'string' },
                value: { type: 'any' },
            },
            required: ['id', 'value'],
        };
        const numberSchema: JsonSchemaDraft04.Schema = {
            id: 'http://inherited/allOf/extended/number',
            type: 'object',
            allOf: [{ $ref: '/allOf/base' }],
            properties: {
                value: { type: 'number' },
            },
        };
        const stringSchema: JsonSchemaDraft04.Schema = {
            id: 'http://inherited/allOf/extended/string',
            type: 'object',
            allOf: [{ $ref: '/allOf/base' }],
            properties: {
                value: { type: 'string' },
            },
        };

        const result = await dtsgenerator({
            contents: [baseSchema, numberSchema, stringSchema].map((s) =>
                parseSchema(s),
            ),
        });

        const expected = `declare namespace Inherited {
    namespace AllOf {
        export interface Base {
            id: string;
            value: any;
        }
        namespace Extended {
            export interface Number {
                id: string;
                value: number;
            }
            export interface String {
                id: string;
                value: string;
            }
        }
    }
}
`;
        assert.strictEqual(result, expected, result);
    });
    it('should work with oneOf', async () => {
        const schema: JsonSchemaDraft07.Schema = {
            $id: '/test/oneOf',
            $schema: 'http://json-schema.org/draft-07/schema#',
            type: 'object',
            oneOf: [{ required: ['s1'] }, { required: ['s2'] }],
            properties: {
                s1: {
                    type: 'string',
                },
                s2: {
                    type: 'string',
                },
            },
        };
        const result = await dtsgenerator({ contents: [parseSchema(schema)] });

        const expected = `declare namespace Test {
    export type OneOf = {
        s1: string;
        s2?: string;
    } | {
        s1?: string;
        s2: string;
    };
}
`;
        assert.strictEqual(result, expected, result);
    });
    it('should work with patternProperties', async () => {
        const schema: JsonSchemaDraft07.Schema = {
            $id: '/test/pattern_properties',
            $schema: 'http://json-schema.org/draft-07/schema#',
            type: 'object',
            properties: {
                name: {
                    type: 'string',
                },
            },
            patternProperties: {
                '^[0-9]+$': {
                    type: 'number',
                },
                '^[a-z]+$': {
                    type: 'string',
                },
            },
            required: ['name'],
        };
        const result = await dtsgenerator({ contents: [parseSchema(schema)] });

        const expected = `declare namespace Test {
    export interface PatternProperties {
        name: string;
        [pattern: string]: number | string; /* Patterns: ^[0-9]+$ | ^[a-z]+$ */
    }
}
`;
        assert.strictEqual(result, expected, result);
    });
    it('support file type in OpenAPI v2', async () => {
        const schema: OpenApisV2.SchemaJson = {
            swagger: '2.0',
            info: {
                title: 'test for file type.',
                version: '1.0.0',
            },
            paths: {
                '/file': {
                    post: {
                        consumes: ['multipart/form-data'],
                        parameters: [
                            { $ref: '#/parameters/File' },
                            { $ref: '#/parameters/Note' },
                        ],
                        responses: {
                            '200': {
                                description: 'success',
                                schema: {
                                    type: 'string',
                                },
                            },
                        },
                    },
                },
            },
            parameters: {
                File: {
                    in: 'formData',
                    name: 'file',
                    type: 'file',
                    required: true,
                },
                Note: {
                    in: 'formData',
                    name: 'note',
                    type: 'string',
                },
            },
        };

        const result = await dtsgenerator({ contents: [parseSchema(schema)] });
        const expected = `declare interface FormDataParameters {
    File?: Parameters.File;
    Note?: Parameters.Note;
}
declare namespace Parameters {
    export type File = unknown;
    export type Note = string;
}
declare namespace Paths {
    namespace File {
        namespace Post {
            export interface FormDataParameters {
                file: Parameters.File;
                note?: Parameters.Note;
            }
            namespace Parameters {
                export type File = globalThis.Parameters.File;
                export type Note = globalThis.Parameters.Note;
            }
            namespace Responses {
                export type $200 = string;
            }
        }
    }
}
`;
        assert.strictEqual(result, expected, result);
    });
    it('lets replace-namespace rename references to shadowed namespaces', async () => {
        const schema: JsonSchema = {
            swagger: '2.0',
            info: { version: '1.0.0', title: 'test' },
            paths: {
                '/file': {
                    post: {
                        parameters: [{ $ref: '#/parameters/File' }],
                        responses: { '200': { description: 'OK' } },
                    },
                },
            },
            parameters: {
                File: { in: 'formData', name: 'file', type: 'file' },
            },
        } as unknown as JsonSchema;

        const result = await dtsgenerator({
            contents: [parseSchema(schema)],
            config: {
                plugins: {
                    '@dtsgenerator/replace-namespace': {
                        map: [{ from: ['Parameters'], to: ['Renamed'] }],
                    },
                },
            },
        });
        clearToDefault();
        assert.ok(
            result.includes('export type File = globalThis.Renamed.File;'),
            result,
        );
        assert.ok(!result.includes('globalThis.Parameters'), result);
    });
    it('support components property in OpenAPI v3', async () => {
        const schema: OpenApisV3.SchemaJson = {
            openapi: '3.0.3',
            info: {
                title: 'Test',
                version: '0.4.0',
            },
            paths: {
                '/geographies/{geographyId}': {
                    get: {
                        operationId: 'getGeography',
                        description: 'Get a single geography',
                        parameters: [
                            { $ref: '#/components/parameters/GeographyId' },
                        ],
                        tags: ['Geography'],
                        responses: {
                            '200': {
                                description: 'OK',
                                content: {
                                    'application/json': {
                                        schema: {
                                            $ref: '#/components/schemas/Geography',
                                        },
                                    },
                                },
                            },
                        },
                    },
                },
            },
            components: {
                schemas: {
                    Geography: {
                        description: 'Information about a geography',
                        type: 'object',
                        properties: {
                            name: {
                                type: 'string',
                            },
                        },
                    },
                },
                parameters: {
                    GeographyId: {
                        name: 'geographyId',
                        in: 'path',
                        description: 'unique id of geography',
                        required: true,
                        schema: {
                            type: 'string',
                            format: 'uuid',
                        },
                    },
                },
            },
        };

        const result = await dtsgenerator({
            contents: [parseSchema(schema as JsonSchema)],
        });
        const expected = `declare namespace Components {
    namespace Parameters {
        export type GeographyId = string; // uuid
    }
    export interface PathParameters {
        GeographyId?: Parameters.GeographyId /* uuid */;
    }
    namespace Schemas {
        /**
         * Information about a geography
         */
        export interface Geography {
            name?: string;
        }
    }
}
declare namespace Paths {
    namespace GetGeography {
        namespace Parameters {
            export type GeographyId = Components.Parameters.GeographyId /* uuid */;
        }
        export interface PathParameters {
            geographyId: Parameters.GeographyId;
        }
        namespace Responses {
            export type $200 = /* Information about a geography */ Components.Schemas.Geography;
        }
    }
}
`;
        assert.strictEqual(result, expected, result);
    });
    it('ignores parameter refs that do not resolve to a parameter object', async () => {
        const schema = {
            openapi: '3.0.3',
            info: { title: 'test', version: '1.0.0' },
            paths: {
                '/a': {
                    get: {
                        parameters: [
                            { $ref: '#/components/parameters/NotAParameter' },
                            { $ref: '#/components/parameters/CycleA' },
                        ],
                        responses: { '200': { description: 'OK' } },
                    },
                },
            },
            components: {
                parameters: {
                    NotAParameter: { type: 'number', in: 'query' },
                    CycleA: { $ref: '#/components/parameters/CycleB' },
                    CycleB: { $ref: '#/components/parameters/CycleA' },
                },
            },
        } as unknown as JsonSchema;

        const result = await dtsgenerator({ contents: [parseSchema(schema)] });
        const paths = result.slice(result.indexOf('declare namespace Paths'));
        assert.ok(!paths.includes('QueryParameters'), result);
        assert.ok(!paths.includes('"0"'), result);
    });
});
