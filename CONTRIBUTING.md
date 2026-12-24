# Contributing to SOMA

Thanks for helping improve SOMA. Issues and pull requests are welcome.

## Before you start

- Search existing issues so we can keep discussion in one place.
- For a bug, include your browser/OS, the steps to reproduce, and a screenshot or console error if possible.
- For a security problem, follow [SECURITY.md](SECURITY.md) instead of opening a public issue.
- Please follow our [Code of Conduct](CODE_OF_CONDUCT.md).

## Local setup

```bash
git clone https://github.com/manjunath-27-idea/SOMA.git
cd SOMA
npm ci
npm run dev
```

Run the same checks as CI before opening a pull request:

```bash
npm test
npm run lint
npm run build
```

## Pull requests

1. Keep each pull request focused on one change.
2. Describe what changed, why it changed, and how you verified it.
3. Add or update tests for pure logic changes in `src/lib/` and `src/director/`.
4. Update the relevant doc in `docs/` when behaviour, commands, or data formats change.
5. Do not hand-edit generated data (`public/atlas/*.json`, `public/mesh_manifest.json`, `public/blood_flow.json`); update the matching tool in `tools/` and regenerate it.
6. Do not commit API keys, local environment files, `_local/`, or `.agent/` checkpoints.

## Data and assets

The anatomical models and text corpus come from Z-Anatomy and BodyParts3D under CC BY-SA 2.1 JP. Any change to those files must keep attribution and share-alike terms intact. See [LICENSE-DATA.md](LICENSE-DATA.md).

## License

By contributing, you agree that your source-code contributions are licensed under the [MIT License](LICENSE).
