import assert from 'assert';
import fs from 'fs';
import path from 'path';
import * as ts from 'typescript';
import dtsgenerator from '../src/core';
import { JsonSchema, parseSchema } from '../src/core/type';

describe('reference property JSDoc (#545)', () => {
    it('attaches reference documentation to the property and retains its type and format', async () => {
        const fixture = path.join(
            __dirname,
            'snapshots/openapi-v3/ref-property-jsdoc/schema.json',
        );
        const output = await dtsgenerator({
            contents: [
                parseSchema(
                    JSON.parse(fs.readFileSync(fixture, 'utf8')) as JsonSchema,
                ),
            ],
        });
        const source = ts.createSourceFile(
            'resource.d.ts',
            output,
            ts.ScriptTarget.Latest,
            true,
        );
        const properties: ts.PropertySignature[] = [];
        function visit(node: ts.Node): void {
            if (ts.isPropertySignature(node)) {
                properties.push(node);
            }
            ts.forEachChild(node, visit);
        }
        visit(source);
        assert.strictEqual(properties.length, 1);
        const property = properties[0]!;
        assert.strictEqual(property.name.getText(source), 'resourceId');
        assert.strictEqual(property.type?.getText(source), 'ResourceId');
        const docs = ts.getJSDocCommentsAndTags(property);
        assert.strictEqual(docs.length, 1);
        assert.ok(docs[0]!.getText(source).includes('Resource ID\n'));
        assert.ok(
            docs[0]!
                .getText(source)
                .includes('21c6492a-77ab-4ae0-a709-d6bc54ce2693'),
        );
        assert.ok(output.includes('resourceId: ResourceId /* uuid */;'));
    });
});
