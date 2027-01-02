import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'node_modules/**/*', 'contracts/**/*', 'scripts/**/*', 'test/**/*', 'server/**/*', 'mobile/**/*'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
