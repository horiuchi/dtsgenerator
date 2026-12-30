import { Config, setConfig } from './config';
import DtsGenerator from './dtsGenerator';
import { Schema } from './type';

export { default as SchemaId } from './schemaId';
export * from './type';
export type { OutputMode } from './config';

export interface Options {
    contents: Schema[];
    /**
     * Use `{ outputMode: 'module' }` to export declarations for named type imports.
     * Omitted settings retain the current process configuration.
     */
    config?: Partial<Config>;
}

export default async function dtsGenerator(options: Options): Promise<string> {
    if (options.config) {
        setConfig(options.config);
    }
    const generator = new DtsGenerator(options.contents);
    return await generator.generate();
}
