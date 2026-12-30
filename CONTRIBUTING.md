# Contributing to bretrics

Thank you for your interest in contributing! This document provides guidelines for contributing to this project.

## Code of Conduct

By participating in this project, you agree to abide by our [Code of Conduct](./CODE_OF_CONDUCT.md).

## How to Contribute

### Reporting Bugs

Before creating bug reports, please check the existing issues. When creating a bug report, include:

- **Clear title and description**
- **Steps to reproduce** the problem
- **Expected behavior** vs **actual behavior**
- **API request samples** that demonstrate the issue
- **Environment details** (Node.js version, Docker version, OS)

### Suggesting Enhancements

Enhancement suggestions are welcome! Please provide:

- **Clear description** of the enhancement
- **Use cases** and why it would be useful
- **Possible implementation** approach (if you have ideas)

### Pull Requests

1. **Fork the repository** and create your branch from `main`
2. **Make your changes** following our coding standards
3. **Test your changes** by running `npm test`
4. **Commit your changes** using [Conventional Commits](https://www.conventionalcommits.org/):
   - `feat:` for new features
   - `fix:` for bug fixes
   - `docs:` for documentation changes
   - `chore:` for maintenance tasks
   - `refactor:` for code refactoring
5. **Push to your fork** and submit a pull request

## Development Setup

### Prerequisites

- Node.js 26 and npm (use the committed lockfile)

### Setup Steps

```bash
# Clone your fork
git clone https://github.com/YOUR_USERNAME/bretrics.git
cd bretrics

# Install dependencies
npm ci

# Optional local pre-commit and commit-msg checks (Husky)
npm run hooks:install

# Run tests
npm test
```

## Coding Standards

Use `npm run format` for Prettier and `npm run lint` for formatting and type-aware Oxlint checks.

### Code Style

- **Line length**: Prettier's default print width (80)
- **Indentation**: 4 spaces
- **Quotes**: Use double quotes `"` or template literals `` ` ``
- **Semicolons**: Always use semicolons
- **Braces**: Always use braces for control structures

### Example

```typescript
// Good
if (condition) {
    doSomething();
}

const message = `Hello ${name}`;

// Bad
if (condition) doSomething();

const message = 'Hello ' + name;
```

### Commit Messages

Follow [Conventional Commits](https://www.conventionalcommits.org/):

```bash
feat: expose service health endpoints
fix: correct TypeScript configuration issue
docs: update README with new examples
chore: upgrade dependencies
```

## Testing

Before submitting your PR:

```bash
# Run linter
npm run lint

# Check types and run unit tests with coverage
npm run typecheck
npm run test:cov

# Run e2e tests
npm run test:e2e

# Check for security vulnerabilities
npm audit
```

All tests must pass before your PR can be merged.

Coverage thresholds are 85% for statements, lines and functions, and 80% for branches.
Run `npm run test:load` separately for a short local benchmark. It builds the app and uses an ephemeral loopback
port, eight writers, 64 route values and a three-second TTL. No deployed service is contacted.
It prints JSON for single JSON, labeled batch, text beacon, concurrent scraping and sustained load phases.
The final phase checks that user series expire. Memory, GC and event-loop measurements include the in-process
client. This is a regression check, not a capacity guarantee or a long-running leak test.

## Review Process

1. **Automated checks** run on every PR (tests, linting, security)
2. **Manual review** by maintainers
3. **Feedback** may be provided - please address comments
4. **Approval** - once approved, your PR will be merged

## Release Process

GitHub Actions validates `main`, prepares the release commit, changelog and tag locally and builds the image.
Only after a successful build does it push the commit and tag together, then publish the Docker image.
Scheduled rebuilds refresh `latest` from a release tag without bumping the version.
Dependabot auto-merge is limited to patch updates and requires repository auto-merge and required checks.
Minor and major upgrades require review.

## Questions?

- Open an issue with the `question` label
- Check existing issues and discussions

## License

By contributing, you agree that your contributions will be licensed under the MIT License.

---

Thank you for contributing to bretrics! 🎉
