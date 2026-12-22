# tree-sitter-spar

Tree-sitter grammar and editor queries for [Spar](https://github.com/oraclevs/spar) source files. This repository supplies parsing, highlighting, indentation, and local-scope queries. Semantic checks and language intelligence come from [spar-ls](https://github.com/oraclevs/spar-ls).

The beta grammar is checked against Spar 0.6.4-beta.1 source. Its corpus covers imports, structs, traits, tasks, attributes, expressions, and native shell statements. Grammar coverage is not a promise that every compiler feature or error recovery case is complete. The compiler defines language semantics.

## Build and test

Install Node.js and the Tree-sitter CLI, then run:

```sh
npm install
tree-sitter generate
tree-sitter test
```

The local beta corpus currently has 54 passing parse cases. Generated `src/parser.c`, `src/grammar.json`, and `src/node-types.json` are ignored; run `tree-sitter generate` before packaging the grammar. The CLI may report a slow parse warning on one attribute case.

## Editor use

Register file type `spar` for `.spar` files. Use `queries/highlights.scm`, `queries/indents.scm`, and `queries/locals.scm` with a Tree-sitter client. For diagnostics, completion, navigation, and formatting, launch `spar-ls --stdio` through the editor's LSP client.

License: [MIT](LICENSE).
