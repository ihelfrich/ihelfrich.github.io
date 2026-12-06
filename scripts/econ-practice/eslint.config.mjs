export default [{
 files:['**/*.mjs'],
 languageOptions:{ecmaVersion:'latest',sourceType:'module'},
 rules:{
  'constructor-super':'error','for-direction':'error','no-async-promise-executor':'error',
  'no-constant-binary-expression':'error','no-dupe-args':'error','no-dupe-class-members':'error',
  'no-dupe-else-if':'error','no-dupe-keys':'error','no-duplicate-case':'error','no-func-assign':'error',
  'no-import-assign':'error','no-loss-of-precision':'error','no-self-assign':'error','no-unreachable':'error',
  'no-unsafe-finally':'error','use-isnan':'error','valid-typeof':'error'
 }
}];
