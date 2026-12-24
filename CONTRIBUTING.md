# Contributing to Airhorn

Thank you for helping improve Airhorn. A small example that shows the problem helps us test a fix.

Anyone can open an issue. Only maintainers and trusted collaborators can open pull requests.
[Read why Jared changed how he accepts open source contributions](https://jaredwray.com/blog/open-source-contributions).

## How to Contribute

Report suspected vulnerabilities privately. Follow the [security policy](SECURITY.md).

For everything else, [search existing issues](https://github.com/jaredwray/airhorn/issues) first.
If someone already reported the problem, add your findings there.
Otherwise, [open an issue](https://github.com/jaredwray/airhorn/issues/new/choose).

- **Report a bug.** Give the package and runtime versions. Include the smallest example or steps that reproduce the problem. Tell us what you expected and what happened. Include the provider and a sample message. Remove tokens and recipient details.
- **Request a feature.** Describe your goal, what you tried, and where the current behavior falls short. Show the result you need.
- **Improve the documentation.** Link to the page or section. Suggest a correction.
- **Share a diagnosis.** Add a possible cause or a test that fails. You do not need to prepare a patch.
- **Verify a fix.** Run the example again. Tell us which version you tested and what happened.

Remove credentials and private data from all examples and logs.

We credit contributors in issues, pull requests, and release notes. We usually release fixes and features once a month.

## Pull Requests for Collaborators

1. Create a branch for the change.
2. Follow the [development setup instructions](#setting-up-the-development-environment).
3. Use the [README example](README.md#getting-started) to test the integrations that the change affects.
4. For a bug fix, check that the test fails before the fix and passes afterward.
5. Open a pull request. Link the relevant issue. Explain the change and how you verified it.
6. Address review feedback. Resolve conflicts. Make sure all required checks pass before merge.

# Setting up the Development Environment

To set up your development environment, you'll need the following dependencies:
* Node.js (latest)

```bash
pnpm i && pnpm test
```

If you are using `nvm` you can run the following:

```bash
nvm use && pnpm i && pnpm test
```
This will ensure that you are using the correct version of Node.js and install the dependencies.

# Publishing Airhorn

To publish `Airhorn` to npm you first want to set the overall version in the `package.json` file. You can do this by updating the `version` field. Once you have done that then call:

```bash
pnpm version:sync
```

# Code of Conduct

Please follow our [Code of Conduct](CODE_OF_CONDUCT.md) in all project discussions.
