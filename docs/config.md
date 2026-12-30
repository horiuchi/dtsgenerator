# Configuration

Pass a configuration file with `dtsgen --config file.json`, or use `dtsgen.json`
in the current directory. See [the full sample](../config_sample/dtsgen.json).
The Node API accepts configuration through its `config` option.

## outputMode

`outputMode?: 'global' | 'module'` selects how declarations are exposed.
The default is `global`. The public `OutputMode` type is exported by `dtsgenerator`.

```json
{ "outputMode": "module" }
```

```sh
dtsgen --config config_sample/module.json --out types.d.ts schema.json
dtsgen --output-mode module --out types.d.ts schema.json
```

Explicit `--output-mode <mode>` takes precedence over the config file, which takes
precedence over the default. Omitting the flag preserves the configured value.
Only the lowercase values `global` and `module` are accepted. Unknown strings,
`null`, booleans and other values cause an error; CLI failures exit nonzero.
In the Node API, `undefined` means unspecified.

| Declaration | global (existing behavior) | module |
| --- | --- | --- |
| Top-level namespace | `declare namespace Foo` | `export declare namespace Foo` |
| Top-level interface | `declare interface Bar` | `export interface Bar` |
| Top-level type alias | `declare type Id = string` | `export type Id = string` |
| Nested declarations | Existing modifiers | Existing modifiers |
| Empty output | Existing behavior | `export {};` |

`module` makes the declaration file an external module. Consumers use named type
imports such as `import type { Foo } from './types'` and `Foo.Inner.Bar`.
Ordinary generated declarations no longer provide import-free global types or
participate in global declaration merging across files. No JavaScript or runtime
namespace objects are generated. This setting does not select CommonJS or ESM
JavaScript output, or change the TypeScript target.

## Plugins and AST output

All `preProcess` and `postProcess` plugins receive the same inputs and execute in
the same configured order as before. After all `postProcess` plugins, module mode
finalizes the public modifiers of top-level namespaces, interfaces and type aliases.
`outputAST` serializes this final AST, including the resulting modifiers.
Global mode skips this transformer and preserves plugin-supplied exports.

Namespace renaming, removal, hierarchy changes and merging remain the role of
`@dtsgenerator/replace-namespace`. Module mode exports the resulting declarations,
including interfaces and aliases moved to the root. Other plugin transformations,
including single quotes and comments, are preserved.

Plugin imports, export statements and default exports are retained, except for
redundant local named export specifiers in module mode. Once a declaration is
directly exported, its same-name specifier is removed to avoid TypeScript export
conflicts (TS2484): `export { Foo };` becomes `export {};`, while
`export { Foo, Foo as Bar, Id };` retains `Foo as Bar` when `Foo` and `Id` are
directly exported. This also applies to type-only exports and explicit same-name
aliases such as `Foo as Foo`. Non-conflicting aliases, exports of imported or
other plugin declarations, and non-conflicting re-exports with a module specifier
are preserved. `export *` and `export * as` statements are also preserved.
Global mode leaves these export lists unchanged.

In module mode, a local export alias whose public name conflicts with a generated
named export is an explicit error. For example, if both `Foo` and `Bar` are
generated declarations, a plugin's `export { Foo as Bar };` fails rather than
omitting either export. The error identifies the local name and the conflicting
public name. Named re-exports also fail if their public name conflicts with a
generated named export, including `export { Foo } from "./external"` and
`export { External as Foo } from "./external"` when `Foo` is generated. The error
identifies the re-exported name and conflicting public name. These checks apply
to type-only export statements and specifiers as well.

Combining a plugin's `export =` assignment with the generated named exports is an
error because TypeScript does not allow that combination. Classes, enums and
variables are not automatically exported by this feature.

`declare global` and string-named `declare module "x"` nodes are left untouched.
Making their containing file an external module can change their meaning (for
example, an ambient module becomes an augmentation). Custom plugins producing
such nodes should account for that change.

## Node API state

```js
const { default: dtsgenerator, parseSchema } = require('dtsgenerator');
const output = await dtsgenerator({
    contents: [parseSchema({ id: '/foo/bar', type: 'object' })],
    config: { outputMode: 'module' },
});
```

Configuration is retained within the process, as with existing options. A later
call that omits `outputMode` retains the previous setting. Pass
`config: { outputMode: 'global' }` explicitly to switch back. Configuration isolation
and concurrent calls are separate concerns.
