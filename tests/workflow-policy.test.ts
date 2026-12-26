import { access, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { describe, expect, test } from 'vitest';

const workflowPath = (name: string) => resolve(process.cwd(), '.github', 'workflows', name);
const readWorkflow = (name: string) => readFile(workflowPath(name), 'utf8');

describe('workflow policy', () => {
  test('keeps pull-request CI read-only and scoped to main', async () => {
    const workflow = await readWorkflow('ci.yml');

    expect(workflow).toContain('pull_request:');
    expect(workflow).toContain('branches: [main]');
    expect(workflow).not.toContain('branches: [dev, main]');
    expect(workflow).toContain('permissions:\n  contents: read');
    expect(workflow).toContain('name: Lint, type-check, test, and build');
    expect(workflow).toContain('name: Browser tests');
    expect(workflow).toContain('runs-on: ubuntu-26.04');
    expect(workflow).not.toContain('contents: write');
    expect(workflow).not.toContain('pull-requests: write');
    expect(workflow).not.toContain('github.rest.pulls.merge');
  });

  test('uses GitHub native merging instead of a privileged merge workflow', async () => {
    await expect(access(workflowPath('merge.yml'))).rejects.toThrow();
  });

  test('runs the macOS transition rehearsal only on manual dispatch', async () => {
    const workflow = await readWorkflow('macos-transition.yml');

    expect(workflow).toContain('workflow_dispatch:');
    expect(workflow).not.toMatch(/^\s*pull_request(?:_target)?:/m);
  });

  test('builds macOS with ad-hoc signing and keeps updater signing enabled', async () => {
    const [workflow, builder] = await Promise.all([
      readWorkflow('release.yml'),
      readFile(resolve(process.cwd(), 'scripts', 'build-native-release.mjs'), 'utf8'),
    ]);

    expect(builder).toContain("macOS: { signingIdentity: '-' }");
    expect(builder).toContain('createUpdaterArtifacts: true');
    expect(workflow).toContain('TAURI_SIGNING_PRIVATE_KEY:');
    expect(workflow).not.toMatch(/(?:secrets|vars)\.APPLE_/);
  });

  test('verifies the universal Python installer before installing it on macOS', async () => {
    const workflow = await readWorkflow('release.yml');
    const setup = workflow.slice(
      workflow.indexOf('Set up universal Python for the macOS migration reader'),
      workflow.indexOf('Build and sign native packages'),
    );

    expect(setup).toMatch(/shasum -a 256 -c[\s\S]*pkgutil --check-signature[\s\S]*BMM5U3QVKW[\s\S]*spctl --assess[\s\S]*sudo installer/);
  });

  test.each([
    ['build-native-release.mjs', "join(app, 'Contents/MacOS/notation-labs-tauri')"],
    ['build-macos-transition.mjs', 'executable'],
  ])('passes the binary before both architectures to lipo in %s', async (script, binary) => {
    const builder = await readFile(resolve(process.cwd(), 'scripts', script), 'utf8');

    const command = builder.match(/run\('\/usr\/bin\/lipo', \[([^\]]+)\]\)/)?.[1];
    expect(command?.replace(/\s+/g, ' ').trim().replace(/,$/, '')).toBe(
      `${binary}, '-verify_arch', 'x86_64', 'arm64'`,
    );
  });

  test('creates a complete draft only from a protected current-main dispatch', async () => {
    const workflow = await readWorkflow('release.yml');

    expect(workflow).toContain('repository_dispatch:');
    expect(workflow).toContain('types: [release-requested]');
    expect(workflow).not.toContain('workflow_dispatch:');
    expect(workflow).not.toContain('push:\n    branches: [main]');
    expect(workflow).toContain('Require the current main revision');
    expect(workflow).toContain('A full main source SHA is required.');
    expect(workflow).toContain('branch.commit.sha !== sourceSha');
    expect(workflow).toContain('--published-tags-file release-metadata/published-tags.txt');
    expect(workflow).toContain('draft(s) already exist for $RELEASE_TAG');
    expect(workflow).toContain(
      'Tag $RELEASE_TAG points to $existing_sha instead of $SOURCE_SHA',
    );
    expect(workflow).not.toContain('rebuild-release');
    expect(workflow).not.toContain('merged dev to main');

    const validateJob = workflow.slice(
      workflow.indexOf('\n  validate-source:'),
      workflow.indexOf('\n  release-state:'),
    );
    expect(validateJob).toContain('permissions:\n      contents: read');
    expect(validateJob).toContain('node scripts/check-release.mjs');
    expect(validateJob).not.toContain('contents: write');
    const fetchTagsIndex = validateJob.indexOf('Fetch published release tags');
    const validateReleaseIndex = validateJob.indexOf('Validate release version and changelog');
    const preserveNotesIndex = validateJob.indexOf('Preserve validated release notes');
    expect(fetchTagsIndex).toBeGreaterThan(-1);
    expect(fetchTagsIndex).toBeLessThan(validateReleaseIndex);
    expect(validateReleaseIndex).toBeLessThan(preserveNotesIndex);
    const fetchTagsStep = validateJob.slice(fetchTagsIndex, validateReleaseIndex);
    const validateReleaseStep = validateJob.slice(validateReleaseIndex, preserveNotesIndex);
    expect(fetchTagsStep).toContain('GH_TOKEN');
    expect(fetchTagsStep).not.toContain('scripts/check-release.mjs');
    expect(validateReleaseStep).toContain('scripts/check-release.mjs');
    expect(validateReleaseStep).not.toContain('GH_TOKEN');

    const releaseStateJob = workflow.slice(
      workflow.indexOf('\n  release-state:'),
      workflow.indexOf('\n  native-build:'),
    );
    expect(releaseStateJob).toContain('permissions:\n      contents: write');
    expect(releaseStateJob).not.toContain('actions/checkout');
    expect(releaseStateJob).not.toContain('scripts/check-release.mjs');

    const nativeBuild = workflow.slice(
      workflow.indexOf('\n  native-build:'),
      workflow.indexOf('\n  native-release-assets:'),
    );
    expect(nativeBuild).toContain(
      'environment:\n      name: tauri-release-signing\n      deployment: false',
    );
    expect(nativeBuild).toContain('npm run build:native-release');
    expect(nativeBuild).not.toContain('GH_TOKEN');
    expect(nativeBuild).not.toContain('contents: write');

    const nativeAssembly = workflow.slice(
      workflow.indexOf('\n  native-release-assets:'),
      workflow.indexOf('\n  publish-release:'),
    );
    expect(nativeAssembly).toContain('node scripts/assemble-native-release.mjs');
    expect(nativeAssembly).toContain('args+=(--transition)');
    expect(nativeAssembly).not.toContain('gh release download');
    expect(nativeAssembly).not.toContain('TAURI_SIGNING_PRIVATE_KEY');
    expect(nativeAssembly).not.toContain('contents: write');

    const publishJob = workflow.slice(
      workflow.indexOf('\n  publish-release:'),
      workflow.indexOf('\n  verify-release:'),
    );
    const attestIndex = publishJob.indexOf('Attest newly built native packages');
    const mutateIndex = publishJob.indexOf('Create draft from completed artifacts');
    expect(attestIndex).toBeGreaterThan(-1);
    expect(attestIndex).toBeLessThan(mutateIndex);
    const nativeValidateIndex = publishJob.indexOf('sha256sum --strict --check');
    expect(nativeValidateIndex).toBeGreaterThan(-1);
    expect(nativeValidateIndex).toBeLessThan(mutateIndex);
    expect(publishJob).toContain('needs: [validate-source, release-state, native-release-assets]');
    expect(publishJob).toContain('assert_current_main');
    expect(publishJob).toContain('assert_no_releases');
    expect(publishJob).toContain('gh release create "$RELEASE_TAG" release-artifacts/*');
    expect(publishJob).not.toContain('gh release edit');
    expect(publishJob).not.toContain('gh release upload');
    expect(publishJob).not.toContain('--method DELETE');
    expect(publishJob).not.toContain('--method PATCH');

    expect(workflow).toContain('Expected exactly one draft for $RELEASE_TAG');
    expect(workflow).toContain("select(.size <= 0)");
    expect(workflow).toContain('Release notes do not match the validated changelog.');
    expect(validateReleaseStep).toContain('transition_tag=v1.10.1');
    expect(validateReleaseStep).toContain('grep -Fxq "$transition_tag" release-metadata/published-tags.txt');
    expect(validateReleaseStep).toContain('[[ "$transition_tag" == "$tag" ]]');
    expect(validateReleaseStep).toContain('cat .github/release-updater-key.sha256');
    expect(nativeBuild).toContain('needs.validate-source.outputs.updater_public_key');
    expect(nativeAssembly).toContain('needs.validate-source.outputs.updater_public_key');
    expect(workflow).not.toContain('tauri-updater-public-key.txt');
    expect(workflow).not.toContain('npm run build:app');
  });

  test('rechecks normalized published stable tags before creating a tag or draft', async () => {
    const workflow = await readWorkflow('release.yml');
    const initialSnapshot = workflow.slice(
      workflow.indexOf('Fetch published release tags'),
      workflow.indexOf('Validate release version and changelog'),
    );
    const savedMetadata = workflow.slice(
      workflow.indexOf('Preserve validated release notes and tags'),
      workflow.indexOf('\n  release-state:'),
    );
    const draftStep = workflow.slice(
      workflow.indexOf('Create draft from completed artifacts'),
      workflow.indexOf('\n  verify-release:'),
    );
    for (const step of [initialSnapshot, draftStep]) {
      expect(step).toContain('set -o pipefail');
      expect(step).toContain('select(.draft == false and .prerelease == false)');
      expect(step).toContain('LC_ALL=C sort -u');
    }
    expect(savedMetadata).toContain('release-metadata/published-tags.txt');
    expect(draftStep).toContain('if ! diff -u release-metadata/published-tags.txt "$current_tags"');
    expect(draftStep).toMatch(/assert_published_versions_unchanged\s+assert_current_main\s+gh api --method POST/);
    expect(draftStep).toMatch(/assert_published_versions_unchanged\s+assert_current_main\s+assert_no_releases\s+if ! current_tag_sha=/);
    expect(draftStep.indexOf('if ! current_tag_sha=')).toBeLessThan(draftStep.indexOf('gh release create'));
  });

  test('pins every official action to an immutable commit', async () => {
    const workflows = await Promise.all(['ci.yml', 'release.yml'].map(readWorkflow));
    const actionUses = workflows.flatMap((workflow) =>
      [...workflow.matchAll(/uses:\s+(actions\/[^@\s]+)@([^\s#]+)/g)].map((match) => ({
        action: match[1],
        revision: match[2],
      })),
    );

    expect(actionUses.length).toBeGreaterThan(0);
    expect(actionUses.every(({ revision }) => /^[0-9a-f]{40}$/.test(revision))).toBe(true);
  });

  test('uses the Node 24 version file for repository-run Node jobs', async () => {
    const workflows = await Promise.all(['ci.yml', 'release.yml'].map(readWorkflow));
    const versionFiles = workflows.flatMap((workflow) =>
      [
        ...workflow.matchAll(
          /uses: actions\/setup-node@[^\n]+\n\s+with:\n\s+node-version-file: ([^\n]+)/g,
        ),
      ].map((match) => match[1].trim()),
    );

    expect(versionFiles).toEqual(Array(5).fill('.nvmrc'));
    const nodeVersion = (await readFile(resolve(process.cwd(), '.nvmrc'), 'utf8')).trim();
    const packageJson = JSON.parse(await readFile(resolve(process.cwd(), 'package.json'), 'utf8'));
    expect(nodeVersion.startsWith('24.')).toBe(true);
    expect(packageJson.engines.node).toBe('>=24.0.0');
  });
});
