import type { Url } from 'url';
import { domainToASCII } from 'url';

interface Authority {
    userinfo: string | null;
    hostname: string;
    port: string | null;
}

// null means the delimiter was absent; '' means it was present but empty.
export interface UriReference {
    scheme: string | null;
    authority: Authority | null;
    path: string;
    query: string | null;
    fragment: string | null;
}

function escapeComponent(value: string): string {
    // Preserve existing escapes and the legacy URL parser's auto-escaping.
    return value.replace(
        /[\t\n\r "'<>`{}|\\^]/g,
        (character) =>
            `%${character.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`,
    );
}

function parseAuthority(value: string): Authority {
    const at = value.lastIndexOf('@');
    const userinfo = at < 0 ? null : decodeURIComponent(value.slice(0, at));
    const host = value.slice(at + 1);
    const match = /^(\[[^\]]*\]|[^:]*)(?::([0-9]*))?$/.exec(host);
    if (!match) {
        throw new TypeError('Invalid URI authority: ' + value);
    }
    const hostname = (match[1] ?? '').toLowerCase();
    return {
        userinfo,
        hostname: hostname.startsWith('[') ? hostname : domainToASCII(hostname),
        port: match[2] === '' ? null : (match[2] ?? null),
    };
}

function normalizeLegacySchemePath(path: string): string {
    // Without //, the legacy parser still treats the first segment as a host.
    // A nonnumeric port becomes a path: urn:example:foo -> urn:example/:foo.
    const end = path.indexOf('/');
    let host = path.slice(0, end < 0 ? path.length : end);
    let pathname = path.slice(host.length);
    const colon = host.indexOf(':', host.lastIndexOf('@') + 1);
    if (colon >= 0 && !/^:[0-9]*$/.test(host.slice(colon))) {
        pathname = '/' + host.slice(colon) + pathname;
        host = host.slice(0, colon);
    }
    return serializeAuthority(parseAuthority(host)) + pathname;
}

export function parseUriReference(input: string): UriReference {
    // Backslashes in filesystem paths are separators, not URI escapes. Do not
    // change backslashes in a query or fragment, or consult the working directory.
    const value = input
        .trim()
        .replace(/^[^?#]*/, (path) => path.replace(/\\/g, '/'));
    const match =
        /^(?:([a-z][a-z0-9+.-]*):)?(?:\/\/([^/?#]*))?([^?#]*)(?:\?([^#]*))?(?:#(.*))?$/is.exec(
            value,
        );
    if (!match) {
        throw new TypeError('Invalid URI reference: ' + input);
    }
    let scheme = match[1]?.toLowerCase() ?? null;
    let authority = match[2] === undefined ? null : parseAuthority(match[2]);
    let path = match[3] ?? '';
    // A drive-absolute Windows path is a bare path, not a one-letter scheme.
    if (scheme?.length === 1 && path.startsWith('/')) {
        path = '/' + scheme + ':' + path;
        scheme = null;
    }
    // Keep Node's historical file: spelling without turning bare paths into
    // file URLs. In particular file:/dir/a is file:///dir/a, independent of cwd.
    if (scheme === 'file' && authority === null) {
        const end = path.indexOf('/');
        const host = path.startsWith('/')
            ? ''
            : path.slice(0, end < 0 ? path.length : end);
        authority = parseAuthority(host);
        path = path.slice(host.length);
    }
    if (scheme !== null && authority === null) {
        path = normalizeLegacySchemePath(path);
    }
    return {
        scheme,
        authority,
        path: escapeComponent(path),
        query: match[4] === undefined ? null : escapeComponent(match[4]),
        fragment: match[5] === undefined ? null : escapeComponent(match[5]),
    };
}

function removeRelativeDotSegments(path: string): string {
    // RFC 3986 assumes an absolute base. For a still-relative base retain
    // unmatched '..' segments until an outer parent can resolve them.
    const output: string[] = [];
    const segments = path.split('/');
    segments.forEach((segment, index) => {
        if (segment === '.') {
            if (index === segments.length - 1) {
                output.push('');
            }
        } else if (segment === '..') {
            if (output.length > 0 && output[output.length - 1] !== '..') {
                output.pop();
                if (index === segments.length - 1) {
                    output.push('');
                }
            } else {
                output.push('..');
            }
        } else {
            output.push(segment);
        }
    });
    return output.join('/');
}

function removeDotSegments(path: string, relative: boolean): string {
    if (relative && !path.startsWith('/')) {
        return removeRelativeDotSegments(path);
    }
    // RFC 3986 section 5.2.4. Work only on literal path segments, never on
    // percent-encoded dots, the query or the fragment.
    let input = path;
    let output = '';
    while (input) {
        if (input.startsWith('../') || input.startsWith('./')) {
            input = input.slice(input.indexOf('/') + 1);
        } else if (input.startsWith('/./') || input === '/.') {
            input = '/' + input.slice(3);
        } else if (input.startsWith('/../') || input === '/..') {
            input = '/' + input.slice(4);
            output = output.slice(0, Math.max(0, output.lastIndexOf('/')));
        } else if (input === '.' || input === '..') {
            input = '';
        } else {
            const end = input.indexOf('/', input.startsWith('/') ? 1 : 0);
            if (end < 0) {
                output += input;
                input = '';
            } else {
                output += input.slice(0, end);
                input = input.slice(end);
            }
        }
    }
    return output;
}

export function resolveUriReference(
    base: UriReference,
    reference: UriReference,
): UriReference {
    // RFC 3986 section 5.2.2, with relative bases supported until serialization.
    if (reference.scheme !== null) {
        return {
            ...reference,
            path:
                reference.authority === null
                    ? reference.path
                    : removeDotSegments(reference.path, false),
        };
    }
    const target = { ...reference, scheme: base.scheme };
    if (reference.authority === null) {
        target.authority = base.authority;
        if (reference.path === '') {
            target.path = base.path;
            target.query = reference.query ?? base.query;
            return target;
        }
        if (!reference.path.startsWith('/')) {
            const directory =
                base.authority !== null && base.path === ''
                    ? '/'
                    : base.path.slice(0, base.path.lastIndexOf('/') + 1);
            target.path = directory + reference.path;
        }
    }
    target.path = removeDotSegments(target.path, target.authority === null);
    return target;
}

function serializeAuthority(authority: Authority): string {
    const auth =
        authority.userinfo === null
            ? ''
            : encodeURIComponent(authority.userinfo).replace(/%3A/gi, ':') +
              '@';
    return (
        auth +
        authority.hostname +
        (authority.port === null ? '' : ':' + authority.port)
    );
}

export function toLegacyUrl(reference: UriReference): Url {
    const { scheme, authority, query } = reference;
    let pathname = reference.path;
    let prefix =
        (scheme === null ? '' : scheme + ':') +
        (authority === null ? '' : '//' + serializeAuthority(authority));
    // In 4.x, schemes without // become leading-slash paths before url.parse.
    const schemeAsPath = scheme !== null && authority === null;
    if (schemeAsPath) {
        pathname = '/' + prefix + pathname;
        prefix = '';
    }
    // Keep the 4.x leading-slash convention for bare paths and query-only ids.
    if (scheme === null && authority === null) {
        if (!pathname.startsWith('/') && (pathname !== '' || query !== null)) {
            pathname = '/' + pathname;
        }
    } else if (
        authority !== null &&
        pathname === '' &&
        (/^(https?|ftp|gopher|wss?)$/.test(scheme ?? '') ||
            (scheme === 'file' && authority.hostname !== ''))
    ) {
        pathname = '/';
    }
    const search = query === null ? null : '?' + query;
    const hash = '#' + (reference.fragment ?? '');
    const href = prefix + pathname + (search ?? '') + hash;
    // Legacy url.parse treats a schemeless //host/path as a pathname. Explicit
    // file: URLs keep their authority, including an explicitly empty host.
    const hasAuthority =
        authority !== null && (scheme !== null || authority.userinfo !== null);
    const legacyPathname =
        (scheme === null && !hasAuthority ? prefix : '') + pathname || null;
    return {
        href,
        protocol: scheme === null || schemeAsPath ? null : scheme + ':',
        slashes: hasAuthority ? true : null,
        host: hasAuthority
            ? authority.hostname +
              (authority.port === null ? '' : ':' + authority.port)
            : null,
        auth: hasAuthority ? authority.userinfo : null,
        hostname: hasAuthority
            ? authority.hostname.replace(/^\[|\]$/g, '')
            : null,
        port: hasAuthority ? authority.port : null,
        pathname: legacyPathname,
        search,
        path:
            legacyPathname !== null || search !== null
                ? (legacyPathname ?? '') + (search ?? '')
                : null,
        query,
        hash,
    };
}
