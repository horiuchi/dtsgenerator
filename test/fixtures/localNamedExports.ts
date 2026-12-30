import { Plugin, ts } from '../../src/core/type';

interface Options {
    prepend?: boolean;
    exports: {
        typeOnly?: boolean;
        module?: string;
        namespace?: string;
        specifiers?: { local: string; exported?: string; typeOnly?: boolean }[];
    }[];
}

const plugin: Plugin = {
    meta: { name: 'local-named-exports', version: '1.0.0' },
    postProcess: ({ option }) => {
        const options = option as unknown as Options;
        return Promise.resolve<ts.TransformerFactory<ts.SourceFile>>(
            () => (file) => {
                const exports = options.exports.map((entry) =>
                    ts.factory.createExportDeclaration(
                        undefined,
                        entry.typeOnly ?? false,
                        entry.namespace
                            ? ts.factory.createNamespaceExport(
                                  ts.factory.createIdentifier(entry.namespace),
                              )
                            : entry.specifiers
                              ? ts.factory.createNamedExports(
                                    entry.specifiers.map((specifier) =>
                                        ts.factory.createExportSpecifier(
                                            specifier.typeOnly ?? false,
                                            specifier.exported
                                                ? specifier.local
                                                : undefined,
                                            specifier.exported ??
                                                specifier.local,
                                        ),
                                    ),
                                )
                              : undefined,
                        entry.module
                            ? ts.factory.createStringLiteral(entry.module)
                            : undefined,
                    ),
                );
                return ts.factory.updateSourceFile(
                    file,
                    options.prepend
                        ? [...exports, ...file.statements]
                        : [...file.statements, ...exports],
                );
            },
        );
    },
};

export default plugin;
