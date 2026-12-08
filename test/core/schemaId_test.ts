import assert from 'assert';
import type { Url } from 'url';
import SchemaId from '../../src/core/schemaId';

describe('schema id parser test', () => {
    function test(
        schemaId: SchemaId,
        expectedId: string,
        isFetchable: boolean,
        fileId: string,
        isJsonPath: boolean,
        jsonPath: string,
    ): void {
        assert.strictEqual(schemaId.getAbsoluteId(), expectedId);
        assert.strictEqual(schemaId.isFetchable(), isFetchable);
        assert.strictEqual(schemaId.getFileId(), fileId);
        assert.strictEqual(schemaId.existsJsonPointerHash(), isJsonPath);
        assert.deepStrictEqual(schemaId.getJsonPointerHash(), jsonPath);
    }

    it('root schema id', () => {
        test(
            new SchemaId('/sampleId', []),
            '/sampleId#',
            false,
            '/sampleId#',
            false,
            '#',
        );
        test(
            new SchemaId('/sample2/path/file', []),
            '/sample2/path/file#',
            false,
            '/sample2/path/file#',
            false,
            '#',
        );
        test(
            new SchemaId('https://example.com:3000/path/to/schema/file', []),
            'https://example.com:3000/path/to/schema/file#',
            true,
            'https://example.com:3000/path/to/schema/file#',
            false,
            '#',
        );
        test(
            new SchemaId('#/definitions/positiveInteger', []),
            '#/definitions/positiveInteger',
            false,
            '#',
            true,
            '#/definitions/positiveInteger',
        );
    });
    it('JSON Schema usage pattern', () => {
        test(
            new SchemaId('http://x.y.z/rootschema.json#', []),
            'http://x.y.z/rootschema.json#',
            true,
            'http://x.y.z/rootschema.json#',
            false,
            '#',
        );
        test(
            new SchemaId('#foo', ['http://x.y.z/rootschema.json#']),
            'http://x.y.z/rootschema.json#foo',
            true,
            'http://x.y.z/rootschema.json#',
            false,
            '#',
        );
        test(
            new SchemaId('otherschema.json', ['http://x.y.z/rootschema.json#']),
            'http://x.y.z/otherschema.json#',
            true,
            'http://x.y.z/otherschema.json#',
            false,
            '#',
        );
        test(
            new SchemaId('#bar', [
                'otherschema.json',
                'http://x.y.z/rootschema.json#',
            ]),
            'http://x.y.z/otherschema.json#bar',
            true,
            'http://x.y.z/otherschema.json#',
            false,
            '#',
        );
        test(
            new SchemaId('t/inner.json#/json/path', [
                'otherschema.json',
                'http://x.y.z/rootschema.json#',
            ]),
            'http://x.y.z/t/inner.json#/json/path',
            true,
            'http://x.y.z/t/inner.json#',
            true,
            '#/json/path',
        );
        test(
            new SchemaId('some://where.else/completely#', [
                'http://x.y.z/rootschema.json#',
            ]),
            'some://where.else/completely#',
            false,
            'some://where.else/completely#',
            false,
            '#',
        );
    });
    it('JSON Schema Draft-07 example pattern', () => {
        test(
            new SchemaId('#foo', ['http://example.com/root.json']),
            'http://example.com/root.json#foo',
            true,
            'http://example.com/root.json#',
            false,
            '#',
        );
        test(
            new SchemaId('other.json', ['http://example.com/root.json']),
            'http://example.com/other.json#',
            true,
            'http://example.com/other.json#',
            false,
            '#',
        );
        test(
            new SchemaId('#bar', [
                'other.json',
                'http://example.com/root.json',
            ]),
            'http://example.com/other.json#bar',
            true,
            'http://example.com/other.json#',
            false,
            '#',
        );
        test(
            new SchemaId('t/inner.json', [
                'other.json',
                'http://example.com/root.json',
            ]),
            'http://example.com/t/inner.json#',
            true,
            'http://example.com/t/inner.json#',
            false,
            '#',
        );
    });

    it('resolves against relative parents without discarding them', () => {
        const cases: [string, string[], string][] = [
            ['other.json', ['/dir/root.json'], '/dir/other.json#'],
            ['#foo', ['otherschema.json'], '/otherschema.json#foo'],
            ['child.json', ['dir/root.json'], '/dir/child.json#'],
            ['../a.json', ['dir/root.json'], '/a.json#'],
            ['../a.json', ['../root.json'], '/../../a.json#'],
            ['#foo', ['dir/../root.json'], '/root.json#foo'],
            [
                '#bar',
                ['otherschema.json', '/dir/root.json'],
                '/dir/otherschema.json#bar',
            ],
            [
                't/inner.json',
                ['otherschema.json', '/dir/root.json'],
                '/dir/t/inner.json#',
            ],
            [
                '../a.json',
                ['sub/root.json', 'https://example.com/dir/root.json'],
                'https://example.com/dir/a.json#',
            ],
            ['', ['/dir/root.json?old#fragment'], '/dir/root.json?old#'],
            ['#', ['/dir/root.json?old#fragment'], '/dir/root.json?old#'],
        ];
        for (const [input, parents, expected] of cases) {
            assert.strictEqual(
                new SchemaId(input, parents).getAbsoluteId(),
                expected,
            );
        }
    });

    it('does not add a synthetic base to fragment-only or empty names', () => {
        assert.deepStrictEqual(new SchemaId('#/definitions/Foo').toNames(), [
            'Definitions',
            'Foo',
        ]);
        assert.deepStrictEqual(new SchemaId('').toNames(), []);
        assert.deepStrictEqual(new SchemaId('#').toNames(), []);
        assert.strictEqual(new SchemaId('').getAbsoluteId(), '#');
        assert.strictEqual(
            new SchemaId('root.json').getAbsoluteId(),
            '/root.json#',
        );
    });

    it('normalizes host case and spaces while retaining explicit default ports', () => {
        const id = new SchemaId(
            'HTTPS://EXAMPLE.COM:443/a b/./c/../root.json?q=a b#/definitions/Foo Bar',
        );
        assert.strictEqual(
            id.getAbsoluteId(),
            'https://example.com:443/a%20b/root.json?q=a%20b#/definitions/Foo%20Bar',
        );
        assert.strictEqual(id.getAbsoluteId(), id.id.href);
        assert.strictEqual(id.id.port, '443');
        assert.deepStrictEqual(id.toNames(), [
            'ExampleCom443',
            'AB',
            'RootJson',
            'Definitions',
            'FooBar',
        ]);
        assert.strictEqual(
            new SchemaId('http://EXAMPLE.COM:80').getAbsoluteId(),
            'http://example.com:80/#',
        );
        assert.strictEqual(
            new SchemaId(
                'https://example.com/%2e%2e/root.json',
            ).getAbsoluteId(),
            'https://example.com/%2e%2e/root.json#',
        );
    });

    it('resolves query-only references without changing the base path', () => {
        for (const base of [
            '/dir/root.json',
            'dir/root.json',
            'https://example.com/dir/root.json',
        ]) {
            const expected = base.startsWith('dir/') ? '/' + base : base;
            assert.strictEqual(
                new SchemaId('?new=hello world', [
                    base + '?old#fragment',
                ]).getAbsoluteId(),
                expected + '?new=hello%20world#',
            );
            assert.strictEqual(
                new SchemaId('?', [base + '?old']).getAbsoluteId(),
                expected + '?#',
            );
            assert.strictEqual(
                new SchemaId('#next', [base + '?old']).getAbsoluteId(),
                expected + '?old#next',
            );
        }
        assert.strictEqual(new SchemaId('?q').getAbsoluteId(), '/?q#');
    });

    it('handles bare filesystem paths separately from explicit file URLs', () => {
        const cases: [string, string[], string][] = [
            ['/dir/./root.json', [], '/dir/root.json#'],
            ['dir/root.json', [], '/dir/root.json#'],
            ['C:\\dir\\root.json', [], '/c:/dir/root.json#'],
            ['C:/dir/root.json', [], '/c:/dir/root.json#'],
            [
                '..\\other.json',
                ['C:\\dir\\sub\\root.json'],
                '/c:/dir/other.json#',
            ],
            ['\\\\SERVER\\share\\root.json', [], '//server/share/root.json#'],
            [
                'other.json',
                ['\\\\SERVER\\share\\root.json'],
                '//server/share/other.json#',
            ],
            ['//SERVER/share/root.json', [], '//server/share/root.json#'],
            ['file:///dir/root.json', [], 'file:///dir/root.json#'],
            ['file:/dir/root.json', [], 'file:///dir/root.json#'],
            ['file:relative.json', [], 'file://relative.json/#'],
            ['file://SERVER', [], 'file://server/#'],
            ['file:', [], 'file://#'],
            [
                '../other.json',
                ['file:///dir/sub/root.json'],
                'file:///dir/other.json#',
            ],
            ['file:///C:/dir/root.json', [], 'file:///C:/dir/root.json#'],
            [
                'file://SERVER/share/root.json',
                [],
                'file://server/share/root.json#',
            ],
        ];
        for (const [input, parents, expected] of cases) {
            const id = new SchemaId(input, parents);
            assert.strictEqual(id.getAbsoluteId(), expected);
            assert.strictEqual(id.isFetchable(), false);
        }
        assert.notStrictEqual(
            new SchemaId('/dir/root.json').getAbsoluteId(),
            new SchemaId('file:///dir/root.json').getAbsoluteId(),
        );
    });

    it('resolves hierarchical custom schemes', () => {
        const id = new SchemaId('../other.json?q#part', [
            'custom://HOST/dir/root.json',
        ]);
        assert.strictEqual(
            id.getAbsoluteId(),
            'custom://host/other.json?q#part',
        );
        assert.strictEqual(id.id.protocol, 'custom:');
        assert.strictEqual(id.isFetchable(), false);
    });

    it('keeps schemes without // as legacy leading-slash paths', () => {
        const cases: [string, string[], string, string[]][] = [
            [
                'urn:example:foo',
                [],
                '/urn:example/:foo#',
                ['UrnExample', 'Foo'],
            ],
            [
                'URN:EXAMPLE:foo',
                [],
                '/urn:example/:foo#',
                ['UrnExample', 'Foo'],
            ],
            ['custom:/dir/a', [], '/custom:/dir/a#', ['Custom', 'Dir', 'A']],
            [
                'custom:dir/../a',
                [],
                '/custom:dir/../a#',
                ['CustomDir', '_', 'A'],
            ],
            ['custom:', [], '/custom:#', ['Custom']],
            [
                'urn:example:foo',
                ['https://example.com/root.json'],
                '/urn:example/:foo#',
                ['UrnExample', 'Foo'],
            ],
            [
                '#part',
                ['urn:example:foo'],
                '/urn:example/:foo#part',
                ['UrnExample', 'Foo', 'Part'],
            ],
            ['../other', ['urn:example:foo'], '/urn:other#', ['UrnOther']],
            [
                'b?q#part',
                ['custom:/dir/a'],
                '/custom:/dir/b?q#part',
                ['Custom', 'Dir', 'B', 'Part'],
            ],
        ];
        for (const [input, parents, expected, names] of cases) {
            const id = new SchemaId(input, parents);
            const pathname = expected.split(/[?#]/)[0] ?? '';
            assert.strictEqual(id.getAbsoluteId(), expected, input);
            assert.strictEqual(id.id.href, expected, input);
            assert.strictEqual(id.id.protocol, null, input);
            assert.strictEqual(id.id.slashes, null, input);
            assert.strictEqual(id.id.host, null, input);
            assert.strictEqual(id.id.pathname, pathname, input);
            assert.strictEqual(id.id.path, expected.split('#')[0], input);
            assert.deepStrictEqual(id.toNames(), names, input);
            assert.strictEqual(id.isFetchable(), false, input);
        }
    });

    it('preserves all twelve legacy Url fields, including null and empty strings', () => {
        const emptyFields: Url = {
            href: '#',
            protocol: null,
            slashes: null,
            host: null,
            auth: null,
            hostname: null,
            port: null,
            pathname: null,
            search: null,
            path: null,
            query: null,
            hash: '#',
        };
        const cases: [string, Url][] = [
            ['', emptyFields],
            [
                '#/definitions/Foo',
                {
                    ...emptyFields,
                    href: '#/definitions/Foo',
                    hash: '#/definitions/Foo',
                },
            ],
            [
                '?',
                {
                    ...emptyFields,
                    href: '/?#',
                    pathname: '/',
                    search: '?',
                    path: '/?',
                    query: '',
                },
            ],
            [
                'root.json',
                {
                    ...emptyFields,
                    href: '/root.json#',
                    pathname: '/root.json',
                    path: '/root.json',
                },
            ],
            [
                'urn:example:foo',
                {
                    ...emptyFields,
                    href: '/urn:example/:foo#',
                    pathname: '/urn:example/:foo',
                    path: '/urn:example/:foo',
                },
            ],
            [
                'custom:/dir/a?q#part',
                {
                    ...emptyFields,
                    href: '/custom:/dir/a?q#part',
                    pathname: '/custom:/dir/a',
                    search: '?q',
                    path: '/custom:/dir/a?q',
                    query: 'q',
                    hash: '#part',
                },
            ],
            [
                'https://user:p%40ss@EXAMPLE.COM:443/a b?x=hello world#h h',
                {
                    href: 'https://user:p%40ss@example.com:443/a%20b?x=hello%20world#h%20h',
                    protocol: 'https:',
                    slashes: true,
                    host: 'example.com:443',
                    auth: 'user:p@ss',
                    hostname: 'example.com',
                    port: '443',
                    pathname: '/a%20b',
                    search: '?x=hello%20world',
                    path: '/a%20b?x=hello%20world',
                    query: 'x=hello%20world',
                    hash: '#h%20h',
                },
            ],
            [
                'https://EXAMPLE.COM:443',
                {
                    ...emptyFields,
                    href: 'https://example.com:443/#',
                    protocol: 'https:',
                    slashes: true,
                    host: 'example.com:443',
                    hostname: 'example.com',
                    port: '443',
                    pathname: '/',
                    path: '/',
                },
            ],
            [
                'file:///dir/root.json',
                {
                    ...emptyFields,
                    href: 'file:///dir/root.json#',
                    protocol: 'file:',
                    slashes: true,
                    host: '',
                    hostname: '',
                    pathname: '/dir/root.json',
                    path: '/dir/root.json',
                },
            ],
            [
                '//SERVER/share/root.json',
                {
                    ...emptyFields,
                    href: '//server/share/root.json#',
                    pathname: '//server/share/root.json',
                    path: '//server/share/root.json',
                },
            ],
            [
                'http://[::1]:80/root.json?#',
                {
                    ...emptyFields,
                    href: 'http://[::1]:80/root.json?#',
                    protocol: 'http:',
                    slashes: true,
                    host: '[::1]:80',
                    hostname: '::1',
                    port: '80',
                    pathname: '/root.json',
                    search: '?',
                    query: '',
                    path: '/root.json?',
                },
            ],
        ];
        for (const [input, expected] of cases) {
            const actual: Url = new SchemaId(input).id;
            assert.deepStrictEqual(actual, expected, input);
            assert.strictEqual(Object.keys(actual).length, 12);
        }
    });

    it('follows RFC 3986 section 5.4 resolution examples', () => {
        const cases: [string, string][] = [
            ['g', 'http://a/b/c/g'],
            ['g/', 'http://a/b/c/g/'],
            ['./g', 'http://a/b/c/g'],
            ['/g', 'http://a/g'],
            ['//g', 'http://g/'],
            ['?y', 'http://a/b/c/d;p?y'],
            ['g?y', 'http://a/b/c/g?y'],
            ['#s', 'http://a/b/c/d;p?q#s'],
            ['g#s', 'http://a/b/c/g#s'],
            ['g?y#s', 'http://a/b/c/g?y#s'],
            [';x', 'http://a/b/c/;x'],
            ['g;x', 'http://a/b/c/g;x'],
            ['g;x?y#s', 'http://a/b/c/g;x?y#s'],
            ['', 'http://a/b/c/d;p?q'],
            ['.', 'http://a/b/c/'],
            ['./', 'http://a/b/c/'],
            ['..', 'http://a/b/'],
            ['../', 'http://a/b/'],
            ['../g', 'http://a/b/g'],
            ['../..', 'http://a/'],
            ['../../', 'http://a/'],
            ['../../g', 'http://a/g'],
            ['../../../g', 'http://a/g'],
            ['../../../../g', 'http://a/g'],
            ['/./g', 'http://a/g'],
            ['/../g', 'http://a/g'],
            ['g.', 'http://a/b/c/g.'],
            ['.g', 'http://a/b/c/.g'],
            ['g..', 'http://a/b/c/g..'],
            ['..g', 'http://a/b/c/..g'],
            ['./../g', 'http://a/b/g'],
            ['./g/.', 'http://a/b/c/g/'],
            ['g/./h', 'http://a/b/c/g/h'],
            ['g/../h', 'http://a/b/c/h'],
            ['g;x=1/./y', 'http://a/b/c/g;x=1/y'],
            ['g;x=1/../y', 'http://a/b/c/y'],
            ['g?y/./x', 'http://a/b/c/g?y/./x'],
            ['g?y/../x', 'http://a/b/c/g?y/../x'],
            ['g#s/./x', 'http://a/b/c/g#s/./x'],
            ['g#s/../x', 'http://a/b/c/g#s/../x'],
        ];
        for (const [reference, expected] of cases) {
            assert.strictEqual(
                new SchemaId(reference, ['http://a/b/c/d;p?q']).getAbsoluteId(),
                expected.includes('#') ? expected : expected + '#',
                reference,
            );
        }
    });
});
