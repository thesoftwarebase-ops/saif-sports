import next from 'eslint-config-next'

const eslintConfig = [
  ...next,

  // The DB driver must never be imported by client code (STACK §6 Hydration laws).
  {
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@/lib/db',
              message: 'Server-only module imported from client code. Fetch in a server component and pass props.',
            },
          ],
        },
      ],
    },
  },

  // By convention, components/ holds client islands. They fetch nothing
  // directly — data arrives as props from server components. The `server-only`
  // package enforces the doorway at build time; this is the lint backstop.
  {
    files: ['components/**/*.{ts,tsx,js,jsx}'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@/lib/db',
              message: 'Server-only module imported from client code. Fetch in a server component and pass props.',
            },
            {
              name: '@/data/site',
              message: 'Data doorway imported from a client island. Fetch in a server component and pass props.',
            },
          ],
        },
      ],
    },
  },

  // Tests exercise the doorway directly.
  {
    files: ['tests/**/*.{ts,tsx,js,jsx}'],
    rules: { 'no-restricted-imports': 'off' },
  },

  // Migration script is CommonJS.
  {
    files: ['scripts/**/*.cjs'],
    languageOptions: { sourceType: 'commonjs' },
  },
]

export default eslintConfig
