import * as ts from 'typescript';

/** Finalize public declarations after all user post-process transformers. */
export function createModuleOutputTransformer(): ts.TransformerFactory<ts.SourceFile> {
    return () => (file) => {
        const exportedNames = new Set<string>();
        const declarations = file.statements.map((statement) => {
            const namespace =
                ts.isModuleDeclaration(statement) &&
                ts.isIdentifier(statement.name) &&
                !(statement.flags & ts.NodeFlags.GlobalAugmentation);
            if (
                !namespace &&
                !ts.isInterfaceDeclaration(statement) &&
                !ts.isTypeAliasDeclaration(statement)
            ) {
                return statement;
            }
            const modifiers = ts.canHaveModifiers(statement)
                ? ts.getModifiers(statement)
                : undefined;
            // A plugin's default export is already public; preserve its contract.
            if (
                modifiers?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword)
            ) {
                return statement;
            }
            exportedNames.add(statement.name.text);
            const updated = ts.factory.replaceModifiers(statement, [
                ts.factory.createModifier(ts.SyntaxKind.ExportKeyword),
                ...(namespace
                    ? [ts.factory.createModifier(ts.SyntaxKind.DeclareKeyword)]
                    : []),
                ...(modifiers?.filter(
                    (m) =>
                        m.kind !== ts.SyntaxKind.ExportKeyword &&
                        m.kind !== ts.SyntaxKind.DeclareKeyword,
                ) ?? []),
            ]);
            ts.setSyntheticLeadingComments(
                updated,
                ts.getSyntheticLeadingComments(statement),
            );
            ts.setSyntheticTrailingComments(
                updated,
                ts.getSyntheticTrailingComments(statement),
            );
            return updated;
        });
        const statements = declarations.map((statement) => {
            if (
                !ts.isExportDeclaration(statement) ||
                !statement.exportClause ||
                !ts.isNamedExports(statement.exportClause)
            ) {
                return statement;
            }
            // Direct exports replace redundant local specifiers. Preserve other
            // exports unless a named re-export or alias conflicts with a
            // generated public name.
            const elements = statement.exportClause.elements.filter(
                (element) => {
                    if (!exportedNames.has(element.name.text)) {
                        return true;
                    }
                    if (statement.moduleSpecifier) {
                        throw new Error(
                            `outputMode "module" cannot re-export "${element.propertyName?.text ?? element.name.text}" as "${element.name.text}": conflicts with generated named export "${element.name.text}".`,
                        );
                    }
                    if (
                        element.propertyName !== undefined &&
                        element.propertyName.text !== element.name.text
                    ) {
                        throw new Error(
                            `outputMode "module" cannot export "${element.propertyName.text}" as "${element.name.text}": conflicts with generated named export "${element.name.text}".`,
                        );
                    }
                    return false;
                },
            );
            if (elements.length === statement.exportClause.elements.length) {
                return statement;
            }
            const updated = ts.factory.updateExportDeclaration(
                statement,
                statement.modifiers,
                statement.isTypeOnly,
                ts.factory.updateNamedExports(statement.exportClause, elements),
                statement.moduleSpecifier,
                statement.attributes,
            );
            ts.setSyntheticLeadingComments(
                updated,
                ts.getSyntheticLeadingComments(statement),
            );
            ts.setSyntheticTrailingComments(
                updated,
                ts.getSyntheticTrailingComments(statement),
            );
            return updated;
        });
        if (
            statements.some(
                (s) =>
                    (ts.isModuleDeclaration(s) ||
                        ts.isInterfaceDeclaration(s) ||
                        ts.isTypeAliasDeclaration(s)) &&
                    ts
                        .getModifiers(s)
                        ?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword) &&
                    !ts
                        .getModifiers(s)
                        ?.some((m) => m.kind === ts.SyntaxKind.DefaultKeyword),
            ) &&
            statements.some((s) => ts.isExportAssignment(s) && s.isExportEquals)
        ) {
            throw new Error(
                'outputMode "module" cannot combine generated named exports with a plugin export = assignment.',
            );
        }
        const isModule = statements.some(
            (s) =>
                ts.isImportDeclaration(s) ||
                (ts.isImportEqualsDeclaration(s) &&
                    ts.isExternalModuleReference(s.moduleReference)) ||
                ts.isExportDeclaration(s) ||
                ts.isExportAssignment(s) ||
                (ts.canHaveModifiers(s) &&
                    ts
                        .getModifiers(s)
                        ?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)),
        );
        if (!isModule) {
            statements.push(
                ts.factory.createExportDeclaration(
                    undefined,
                    false,
                    ts.factory.createNamedExports([]),
                ),
            );
        }
        return ts.factory.updateSourceFile(file, statements);
    };
}
