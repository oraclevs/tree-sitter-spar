/// <reference types="tree-sitter-cli/dsl" />
// @ts-check

module.exports = grammar({
  name: 'spar',

  extras: $ => [
    /\s+/,
    $.line_comment,
    $.block_comment,
  ],

  word: $ => $.identifier,

  conflicts: $ => [
    [$.fn_call, $.namespace_ref],
    [$._expr, $.namespace_ref],
  ],

  rules: {

    // ═══════════════════════════════════════════════════════
    // TOP LEVEL
    // ═══════════════════════════════════════════════════════

    source_file: $ => seq(optional($.shebang), repeat($.file_attribute), repeat($._top_level_item)),

    shebang: $ => token(seq('#!/', /[^\n]*/)),
    file_attribute: $ => seq('#![', choice('no_env', 'LoadEnv'),
      optional(seq('(', 'path', ':', $.string, ')')), ']'),

    _top_level_item: $ => choice(
      $.import_decl,
      $.var_decl,
      $.struct_decl,
      $.trait_decl,
      $.function_decl,
      $.impl_decl,
      $.task_decl,
    ),

    // Item attributes are parsed structurally; the compiler validates names.
    attribute: $ => seq('#[', field('name', $.identifier), ']'),

    // ═══════════════════════════════════════════════════════
    // COMMENTS
    // ═══════════════════════════════════════════════════════

    line_comment: $ => token(seq('//', /.*/)),

    block_comment: $ => token(seq(
      '/*',
      /[^*]*\*+([^/*][^*]*\*+)*/,
      '/'
    )),

    // ═══════════════════════════════════════════════════════
    // IMPORTS
    // ═══════════════════════════════════════════════════════

    import_decl: $ => seq('use', choice('pkg', 'mod'), field('path', $.import_name),
      optional(choice(
        seq('as', field('alias', $.identifier)),
        seq('::', '{', commaSep1($.import_item), '}'),
        seq('::', '*')
      )), ';'),
    import_name: $ => token(/[a-zA-Z_][a-zA-Z0-9_]*(::[a-zA-Z_][a-zA-Z0-9_]*)*/),
    import_item: $ => seq($.identifier, optional(seq('as', $.identifier))),

    // ═══════════════════════════════════════════════════════
    // VARIABLE DECLARATIONS
    // ═══════════════════════════════════════════════════════

    var_decl: $ => seq(
      repeat($.attribute),
      optional(field('export_kw', 'export')),
      choice('var', 'const'), optional('mut'),
      field('name', $.identifier),
      ':',
      field('type', $._type),
      optional(seq('=', field('value', $._expr))),
      ';'
    ),

    struct_decl: $ => seq(repeat($.attribute), optional(choice('export', 'private')),
      'struct', field('name', $.identifier), optional($.type_parameters),
      optional(seq('{', repeat($.field_decl), '}')), ';'),
    trait_decl: $ => seq(optional('export'), 'trait', field('name', $.identifier),
      '{', repeat($.trait_method_decl), '}', ';'),
    trait_method_decl: $ => seq(optional('async'), choice('fn', 'function'),
      field('name', $.identifier), '(', optional(commaSep1($.parameter)), ')',
      '->', $._type, ';'),
    type_parameters: $ => seq('<', commaSep1($.identifier), '>'),
    type_arguments: $ => seq('<', commaSep1($._type), '>'),
    field_decl: $ => seq(optional('private'), field('name', $.identifier), ':', field('type', $._type),
      optional(seq('=', field('value', $._expr))), ';'),
    function_decl: $ => seq(repeat($.attribute), optional(choice('export', 'private')), optional('const'), optional('async'), choice('fn', 'function'),
      field('name', $.identifier), optional($.type_parameters), '(', optional(commaSep1($.parameter)), ')',
      optional(seq('->', $._type)), $.block, ';'),
    parameter: $ => choice(seq(optional('mut'), 'self'),
      seq($.identifier, ':', $._type, optional(seq('=', $._expr)))),
    tuple_binding: $ => seq('var', '(', $.identifier, ',', $.identifier,
      repeat(seq(',', $.identifier)), optional(','), ')', optional(seq(':', $._type)), '=', $._expr, ';'),
    block: $ => seq('{', repeat(choice($.var_decl, $.tuple_binding, $.return_stmt, $.shell_stmt, $.expression_stmt)),
      optional(alias($._shell_stmt_last, $.shell_stmt)), '}'),
    return_stmt: $ => seq('return', optional($._expr), ';'),
    // `~ cmd args;` runs a shell command; the marker is `~` followed by whitespace.
    // The `;` may be omitted only for the last statement before `}`: the grammar
    // has no newline-sensitive scanner, so a `~` statement that is followed by
    // another statement needs its `;`. Quoted strings (with spaces or `;`) stay
    // inside one word. Bare commands (no `~`) in a function returning
    // `ShellResult<T, E>` are NOT supported here: tree-sitter cannot know the
    // return-type context, so write the `~` marker for tree-sitter highlighting.
    shell_stmt: $ => seq('~', repeat1($.shell_word), ';'),
    _shell_stmt_last: $ => seq('~', repeat1($.shell_word)),
    shell_word: $ => token(prec(-1, /("[^"]*"|'[^']*'|[^\s;"'}])+/)),
    expression_stmt: $ => seq($._expr, ';'),
    impl_decl: $ => seq('impl', optional($.type_parameters),
      optional(seq(field('trait', $._type), 'for')),
      field('target', $._type), '{', repeat($.function_decl), '}', ';'),

    task_decl: $ => seq('task', field('name', $.identifier),
      optional(seq('(', optional(commaSep1($.parameter)), ')')),
      '{', repeat(choice($.task_dependencies, $.task_run)), '}', ';'),
    task_dependencies: $ => seq('dependsOn', ':', '[',
      optional(commaSep1($.task_dependency)), ']', ';'),
    task_dependency: $ => seq(field('name', $.identifier),
      optional(seq('(', optional(commaSep1($.task_argument)), ')'))),
    task_argument: $ => seq(field('name', $.identifier), ':', field('value', $._expr)),
    task_run: $ => seq('run', '{', repeat($.task_command), '}', ';'),
    task_command: $ => seq(repeat1(choice($.shell_word, $.string)), ';'),

    // ═══════════════════════════════════════════════════════
    // TYPES
    // ═══════════════════════════════════════════════════════

    _type: $ => choice(
      $.scalar_type,
      $.named_type,
      $.tuple_type,
    ),

    scalar_type: $ => choice(
      'string',
      'int',
      'i64',
      'float',
      'f64',
      'bool', 'void', 'Any', 'Record',
    ),

    named_type: $ => seq($.identifier, repeat(seq('::', $.identifier)), optional($.type_arguments)),

    tuple_type: $ => seq('(', $._type, ',', $._type, repeat(seq(',', $._type)), optional(','), ')'),

    // ═══════════════════════════════════════════════════════
    // EXPRESSIONS
    // Precedence (lowest → highest):
    //   1. ??  fallback          (right-associative)
    //   2. + - addition          (left-associative)
    //   3. * / multiplication    (left-associative)
    //   4. primary (atoms)
    // ═══════════════════════════════════════════════════════

    _expr: $ => choice(
      $.binary_expr,
      $.fn_call,
      $.namespace_ref,
      $.integer_literal,
      $.float_literal,
      $.boolean_literal,
      $.string,
      $.list_literal,
      $.tuple_literal,
      $.grouped_expr,
      $.field_access,
    ),

    field_access: $ => prec.left(11, seq($._expr, '.', field('name', choice($.identifier, $.integer_literal)))),

    binary_expr: $ => choice(
      // ?? right-associative, lowest precedence
      prec.right(1, seq(
        field('left',  $._expr),
        field('op',    '??'),
        field('right', $._expr),
      )),
      // + - left-associative
      prec.left(2, seq(
        field('left',  $._expr),
        field('op',    choice('+', '-')),
        field('right', $._expr),
      )),
      // * / left-associative, highest precedence
      prec.left(3, seq(
        field('left',  $._expr),
        field('op',    choice('*', '/')),
        field('right', $._expr),
      )),
    ),

    grouped_expr: $ => seq('(', $._expr, ')'),

    tuple_literal: $ => seq('(', $._expr, ',', $._expr, repeat(seq(',', $._expr)), optional(','), ')'),

    // ═══════════════════════════════════════════════════════
    // LITERALS
    // ═══════════════════════════════════════════════════════

    // Float must come before integer — try longer match first
    float_literal: $ => /[0-9]+\.[0-9]+/,

    integer_literal: $ => /[0-9]+/,

    boolean_literal: $ => choice('true', 'false'),

    // ═══════════════════════════════════════════════════════
    // STRINGS WITH INTERPOLATION
    // ═══════════════════════════════════════════════════════

    string: $ => seq(
      '"',
      repeat(choice(
        $.string_content,
        $.string_dollar,
        $.escape_sequence,
        $.interpolation,
      )),
      '"'
    ),

    // Any chars that are not ", \, $, or newline
    string_content: $ => token.immediate(/[^"\\$\n]+/),

    // A lone $ not followed by { — tree-sitter longest-match ensures
    // that ${ is claimed by interpolation before this rule fires
    string_dollar: $ => token.immediate('$'),

    // Standard escape sequences
    escape_sequence: $ => token.immediate(/\\[nrt\\"$]/),

    // String interpolation: ${expr}
    interpolation: $ => seq(
      token.immediate('${'),
      $._expr,
      '}'
    ),

    // ═══════════════════════════════════════════════════════
    // LIST LITERAL
    // ═══════════════════════════════════════════════════════

    list_literal: $ => seq(
      '[',
      optional(seq(
        $._expr,
        repeat(seq(',', $._expr)),
        optional(','),
      )),
      ']'
    ),

    // ═══════════════════════════════════════════════════════
    // NAMESPACE REFERENCE
    // ═══════════════════════════════════════════════════════

    namespace_ref: $ => seq(
      $.identifier,
      repeat(seq('::', $.identifier))
    ),

    // ═══════════════════════════════════════════════════════
    // FUNCTION CALL (built-ins: env(), str())
    // ═══════════════════════════════════════════════════════

    fn_call: $ => prec(10, seq(
      field('function', choice(
        $.identifier,
        alias('str', $.identifier),
      )),
      optional($.type_arguments),
      '(', optional(commaSep1($.named_argument)), ')'
    )),

    // ═══════════════════════════════════════════════════════
    // IDENTIFIER
    // ═══════════════════════════════════════════════════════

    named_argument: $ => seq(field('name', $.identifier), ':', field('value', $._expr)),

    identifier: $ => /[a-zA-Z_][a-zA-Z0-9_]*/,
  }
});

function commaSep1(rule) { return seq(rule, repeat(seq(',', rule)), optional(',')); }
