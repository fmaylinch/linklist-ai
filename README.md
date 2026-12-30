# Linklist

A personal collection of albums, movies, books, websites, and other favorites.
Each item can have several links, such as a streaming page and a review for the same album.

This repository currently contains the Neon Postgres configuration and a test for its branch policy. The application UI and database schema are still to come.

## Development

Use Node.js 24 and npm. From the repository root, run

```sh
npm ci
npm test
```

The test runs offline after installation and needs no database credentials.

## Codex Cloud

Use the repository's `main` branch and run the development commands above in the checkout. The same commands work in a fresh clone.

Keep `.neon` and `.env.local` out of Git. For database work, use a separate Neon development branch and provide its connection string through private environment settings. The branch policy in `neon.ts` gives new non-default branches a seven-day lifetime.
