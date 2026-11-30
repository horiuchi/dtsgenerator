/* eslint-disable @typescript-eslint/no-unsafe-member-access */
/* eslint-disable @typescript-eslint/no-unsafe-assignment */
import Debug from 'debug';
import * as ts from 'typescript';
import { JsonSchemaDraft04 } from './jsonSchemaDraft04';
import { JsonSchemaObject } from './type';

import SimpleTypes = JsonSchemaDraft04.Schema.Definitions.SimpleTypes;

const debug = Debug('dtsgen');

export function toTSType(
    type: string,
    debugSource?: JsonSchemaObject,
): ts.KeywordTypeSyntaxKind | ts.SyntaxKind.NullKeyword | undefined {
    switch (type) {
        case 'any':
            return ts.SyntaxKind.AnyKeyword;
        case 'boolean':
            return ts.SyntaxKind.BooleanKeyword;
        case 'integer':
            return ts.SyntaxKind.NumberKeyword;
        case 'null':
            return ts.SyntaxKind.NullKeyword;
        case 'number':
            return ts.SyntaxKind.NumberKeyword;
        case 'string':
            return ts.SyntaxKind.StringKeyword;
        case 'undefined':
            return ts.SyntaxKind.UndefinedKeyword;
        case 'object':
        case 'array':
            return undefined;
        case 'file': // 'file' is a valid type only in OpenAPI v2.
            return ts.SyntaxKind.UnknownKeyword;
        default:
            if (debugSource) {
                debug(
                    `toTSType: unknown type: ${JSON.stringify(
                        debugSource,
                        null,
                        2,
                    )}`,
                );
            }
            throw new Error('unknown type: ' + type);
    }
}

export function reduceTypes(types: SimpleTypes[]): SimpleTypes[] {
    if (types.length < 2) {
        return types;
    }
    const set = new Set<SimpleTypes>(types);
    return Array.from(set.values());
}

export function checkValidMIMEType(mime: string): boolean {
    const type = mime.toLowerCase().split(';')[0]?.trim();
    if (type == null) {
        return false;
    }
    if (
        [
            'application/octet-stream',
            'application/x-www-form-urlencoded',
            'multipart/form-data',

            'application/jwt',
            'application/vnd.apple.pkpass',
        ].includes(type)
    ) {
        return true;
    }
    if (type.startsWith('text/') || type.startsWith('image/')) {
        return true;
    }
    return /^application\/(?:[a-z0-9-_.]+\+)?json5?$/.test(type);
}

export function mergeSchema(a: any, b: any): boolean {
    const aHasRef = Object.prototype.hasOwnProperty.call(a, '$ref');
    const bHasRef = Object.prototype.hasOwnProperty.call(b, '$ref');
    if (aHasRef || bHasRef) {
        const aRef = aHasRef ? a.$ref : undefined;
        const bRef = bHasRef ? b.$ref : undefined;
        Object.defineProperty(a, '$ref', {
            // eslint-disable-next-line @typescript-eslint/prefer-nullish-coalescing
            value: bRef || aRef,
            writable: true,
            enumerable: true,
            configurable: true,
        });
        return false;
    }
    Object.keys(b as object).forEach((key: string) => {
        const value = b[key];
        const destination = Object.prototype.hasOwnProperty.call(a, key)
            ? a[key]
            : undefined;
        if (destination != null && typeof value !== typeof destination) {
            debug(`mergeSchema warning: type is mismatched, key=${key}`);
        }
        let merged = value;
        if (Array.isArray(value)) {
            // eslint-disable-next-line @typescript-eslint/no-unsafe-call
            merged = (destination ?? []).concat(value);
        } else if (value != null && typeof value === 'object') {
            merged = destination ?? {};
            mergeSchema(merged, value);
        }
        Object.defineProperty(a, key, {
            value: merged,
            writable: true,
            enumerable: true,
            configurable: true,
        });
    });
    return true;
}
