import assert from 'assert';
import { checkValidMIMEType, mergeSchema } from '../../src/core/utils';

describe('mergeSchema test', () => {
    const sharedObjects = [
        Object.prototype,
        Array.prototype,
        Object,
        Object.prototype.toString,
        Array.prototype.toString,
    ];
    const originalDescriptors = sharedObjects.map((object) =>
        Object.getOwnPropertyDescriptors(object),
    );

    afterEach(() => {
        try {
            sharedObjects.forEach((object, index) => {
                assert.deepStrictEqual(
                    Object.getOwnPropertyDescriptors(object),
                    originalDescriptors[index],
                );
            });
        } finally {
            // Keep a failed regression test from polluting subsequent tests.
            sharedObjects.forEach((object, index) => {
                const descriptors = originalDescriptors[index]!;
                for (const key of Reflect.ownKeys(object)) {
                    if (
                        !Object.prototype.hasOwnProperty.call(descriptors, key)
                    ) {
                        Reflect.deleteProperty(object, key);
                    }
                }
                Object.defineProperties(object, descriptors);
            });
        }
    });

    const payloads = [
        ['__proto__', '{"__proto__":{"dtsgeneratorPolluted":true}}'],
        [
            'constructor.prototype',
            '{"constructor":{"prototype":{"dtsgeneratorPolluted":true}}}',
        ],
        ['toString', '{"toString":{"dtsgeneratorPolluted":true}}'],
    ] as const;

    for (const [name, json] of payloads) {
        it(`merges ${name} as own data without changing shared objects`, () => {
            const destination = {};
            const source = JSON.parse(json);
            const prototype = Object.getPrototypeOf(destination);

            assert.strictEqual(mergeSchema(destination, source), true);
            assert.strictEqual(Object.getPrototypeOf(destination), prototype);
            assert.deepStrictEqual(destination, source);
        });

        it(`merges nested ${name} without changing shared objects`, () => {
            const destination = { properties: {} };
            const source = { properties: JSON.parse(json) };
            const prototype = Object.getPrototypeOf(destination.properties);

            assert.strictEqual(mergeSchema(destination, source), true);
            assert.strictEqual(
                Object.getPrototypeOf(destination),
                Object.prototype,
            );
            assert.strictEqual(
                Object.getPrototypeOf(destination.properties),
                prototype,
            );
            assert.deepStrictEqual(destination, source);
        });

        it(`merges ${name} objects over an own array without changing Array.prototype`, () => {
            const array = [1];
            const destination = { const: array };
            const source: { const: Record<string, unknown> } = {
                const: JSON.parse(json),
            };

            assert.strictEqual(mergeSchema(destination, source), true);
            assert.strictEqual(destination.const, array);
            assert.strictEqual(Object.getPrototypeOf(array), Array.prototype);
            assert.strictEqual(array[0], 1);
            for (const key of Object.keys(source.const)) {
                assert.deepStrictEqual(
                    Object.getOwnPropertyDescriptor(array, key),
                    Object.getOwnPropertyDescriptor(source.const, key),
                );
            }
        });

        it(`keeps the existing TypeError for arrays merged over ${name} objects without pollution`, () => {
            const object = JSON.parse(json);
            const destination = { const: object };

            assert.throws(
                () => mergeSchema(destination, { const: [1] }),
                TypeError,
            );
            assert.strictEqual(destination.const, object);
            assert.strictEqual(Object.getPrototypeOf(object), Object.prototype);
            assert.deepStrictEqual(destination.const, JSON.parse(json));
        });
    }

    for (const value of ['{"type":"string"}', '["string"]', '"string"']) {
        it(`preserves special names as own data properties with value ${value}`, () => {
            const source = JSON.parse(
                `{"__proto__":${value},"constructor":${value},"prototype":${value},"toString":${value}}`,
            );
            const destination = {};

            assert.strictEqual(mergeSchema(destination, source), true);
            assert.strictEqual(
                Object.getPrototypeOf(destination),
                Object.prototype,
            );
            assert.deepStrictEqual(
                Object.getOwnPropertyDescriptors(destination),
                Object.getOwnPropertyDescriptors(source),
            );
        });
    }

    it('ignores inherited getters and setters for merge destinations', () => {
        const prototype = Object.defineProperty({}, 'value', {
            get() {
                assert.fail('An inherited destination must not be read');
            },
            set() {
                assert.fail('An inherited setter must not be called');
            },
        });
        for (const source of [{ value: {} }, { value: [1] }, { value: 1 }]) {
            const destination = Object.create(prototype);
            assert.strictEqual(mergeSchema(destination, source), true);
            assert.strictEqual(Object.getPrototypeOf(destination), prototype);
            assert.deepStrictEqual(
                Object.getOwnPropertyDescriptors(destination),
                Object.getOwnPropertyDescriptors(source),
            );
        }
    });

    it('concatenates arrays, overwrites scalars, and recursively merges objects', () => {
        const destination = {
            required: ['a'],
            title: 'before',
            properties: { a: { type: 'string' } },
        };
        const properties = destination.properties;
        assert.strictEqual(
            mergeSchema(destination, {
                required: ['b'],
                title: 'after',
                properties: { b: { type: 'number' } },
            }),
            true,
        );
        assert.strictEqual(destination.properties, properties);
        assert.deepStrictEqual(destination, {
            required: ['a', 'b'],
            title: 'after',
            properties: { a: { type: 'string' }, b: { type: 'number' } },
        });
    });

    for (const [destination, source, expected] of [
        [{}, { $ref: '#/source', title: 'ignored' }, { $ref: '#/source' }],
        [
            { $ref: '#/destination' },
            { title: 'ignored' },
            { $ref: '#/destination' },
        ],
        [{ $ref: '#/destination' }, { $ref: '#/source' }, { $ref: '#/source' }],
        [{ $ref: '#/destination' }, { $ref: '' }, { $ref: '#/destination' }],
    ]) {
        it(`returns false for own references: ${JSON.stringify([destination, source])}`, () => {
            assert.strictEqual(mergeSchema(destination, source), false);
            assert.deepStrictEqual(destination, expected);
            assert.deepStrictEqual(
                Object.getOwnPropertyDescriptor(destination, '$ref'),
                {
                    value: expected!.$ref,
                    writable: true,
                    enumerable: true,
                    configurable: true,
                },
            );
        });
    }

    it('ignores inherited references on both operands', () => {
        const prototype = Object.defineProperty({}, '$ref', {
            get() {
                assert.fail('An inherited reference must not be read');
            },
            set() {
                assert.fail('An inherited reference setter must not be called');
            },
        });
        const destination = Object.create(prototype);
        const source = Object.create(prototype);
        Object.defineProperty(source, 'title', {
            value: 'merged',
            enumerable: true,
        });

        assert.strictEqual(mergeSchema(destination, source), true);
        assert.strictEqual(destination.title, 'merged');
        assert.strictEqual(
            Object.prototype.hasOwnProperty.call(destination, '$ref'),
            false,
        );

        assert.strictEqual(
            mergeSchema(destination, { $ref: '#/source' }),
            false,
        );
        assert.deepStrictEqual(
            Object.getOwnPropertyDescriptor(destination, '$ref'),
            {
                value: '#/source',
                writable: true,
                enumerable: true,
                configurable: true,
            },
        );

        const ownReference = { $ref: '#/destination' };
        assert.strictEqual(mergeSchema(ownReference, source), false);
        assert.deepStrictEqual(ownReference, { $ref: '#/destination' });
    });
});

describe('checkValidMIMEType test', () => {
    it('MIME type is plain text', () => {
        const mime = 'text/plain';
        const actual = checkValidMIMEType(mime);
        assert.equal(actual, true, mime);
    });
    it('MIME type is html', () => {
        const mime = 'text/html';
        const actual = checkValidMIMEType(mime);
        assert.equal(actual, true, mime);
    });
    it('MIME type is html with charset', () => {
        const mime = 'Text/HTML; charset=utf-8';
        const actual = checkValidMIMEType(mime);
        assert.equal(actual, true, mime);
    });

    it('MIME type is svg', () => {
        const mime = 'image/svg+xml';
        const actual = checkValidMIMEType(mime);
        assert.equal(actual, true, mime);
    });
    it('MIME type is png', () => {
        const mime = 'image/png';
        const actual = checkValidMIMEType(mime);
        assert.equal(actual, true, mime);
    });
    it('MIME type is tiff', () => {
        const mime = 'image/tiff';
        const actual = checkValidMIMEType(mime);
        assert.equal(actual, true, mime);
    });

    it('MIME type is form urlencoded', () => {
        const mime = 'application/x-www-form-urlencoded';
        const actual = checkValidMIMEType(mime);
        assert.equal(actual, true, mime);
    });
    it('MIME type is octet stream', () => {
        const mime = 'application/octet-stream';
        const actual = checkValidMIMEType(mime);
        assert.equal(actual, true, mime);
    });
    it('MIME type is multipart form data', () => {
        const mime = 'multipart/form-data';
        const actual = checkValidMIMEType(mime);
        assert.equal(actual, true, mime);
    });

    it('MIME type is json', () => {
        const mime = 'application/json';
        const actual = checkValidMIMEType(mime);
        assert.equal(actual, true, mime);
    });
    it('MIME type is geojson', () => {
        const mime = 'application/geo+json';
        const actual = checkValidMIMEType(mime);
        assert.equal(actual, true, mime);
    });
    it('MIME type is json5', () => {
        const mime = 'application/json5';
        const actual = checkValidMIMEType(mime);
        assert.equal(actual, true, mime);
    });
    it('MIME type is webmanifest', () => {
        const mime = 'application/manifest+json';
        const actual = checkValidMIMEType(mime);
        assert.equal(actual, true, mime);
    });
    it('MIME type is json with parameters', () => {
        const mime = 'application/json; charset=utf-8; version=1';
        const actual = checkValidMIMEType(mime);
        assert.equal(actual, true, mime);
    });

    it('MIME type is jwt', () => {
        const mime = 'application/jwt';
        const actual = checkValidMIMEType(mime);
        assert.equal(actual, true, mime);
    });
    it('MIME type is Passbook', () => {
        const mime = 'application/vnd.apple.pkpass';
        const actual = checkValidMIMEType(mime);
        assert.equal(actual, true, mime);
    });
});
