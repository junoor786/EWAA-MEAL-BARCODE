import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', '.vercel/**/*', 'node_modules/**/*', 'server.js'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
