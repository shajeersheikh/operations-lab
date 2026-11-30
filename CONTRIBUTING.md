# Contributing to Operations Lab

Thanks for your interest in improving Operations Lab.

Operations Lab contains small demonstrations of ERP workflows, retail operations, and customer-support planning. Contributions should make a tool more accurate, easier to understand, or more useful in a realistic business scenario.

## Before you contribute

- Check the existing project catalogue and open issues to avoid duplicate work.
- Keep examples self-contained and easy to run locally.
- Use synthetic data only. Never commit customer, employee, company, or other confidential information.
- Describe business assumptions clearly; do not present simplified demonstrations as live SAP functionality.
- Prefer focused changes over unrelated refactoring.

## Suggested workflow

1. Fork the repository.
2. Create a feature branch from `main`.
3. Make one focused change.
4. Test the affected tool in a local browser or with the documented CLI command.
5. Update the README or relevant documentation when behaviour or setup changes.
6. Open a pull request describing the problem, the change, and how you tested it.

## Bug reports

Include:

- The tool or file affected
- Steps to reproduce
- A small synthetic example input
- Expected behaviour
- Actual behaviour
- Browser or Python version, when relevant

## Feature proposals

Explain the business problem first, then describe the proposed behaviour and any assumptions. For changes involving financial, credit, inventory, or operational calculations, include a worked synthetic example.

## Code and documentation expectations

- Keep naming clear and consistent with the surrounding project.
- Avoid adding dependencies unless they provide clear value.
- Do not include secrets, API keys, personal data, or production exports.
- Keep accessibility and mobile usability in mind.
- State limitations and assumptions honestly.

By contributing, you agree that your contribution will be distributed under the repository's Apache-2.0 license.
