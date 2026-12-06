const globals = require("globals");
module.exports = [
  { ignores: ["**/node_modules/**", "web-app/libs/**", "**/build/**"] },
  {
    files: ["**/*.js", "**/*.cjs"],
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "commonjs",
      globals: globals.node,
    },
    rules: {
      "no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
        },
      ],
      "no-undef": "error",
      eqeqeq: "error",
    },
  },
  {
    files: ["web-app/scripts/*.js"],
    languageOptions: {
      sourceType: "module",
      globals: { ...globals.browser, marked: "readonly" },
    },
  },
];
