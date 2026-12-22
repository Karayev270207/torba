module.exports = {
  root: true,
  extends: '@react-native',
  ignorePatterns: ['android/', 'node_modules/'],
  rules: {
    // `void promise` marks intentionally un-awaited calls in event handlers.
    'no-void': 'off',
    // Small one-off layout tweaks are kept inline for readability.
    'react-native/no-inline-styles': 'off',
    semi: 'off',
  },
}
