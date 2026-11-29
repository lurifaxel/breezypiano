import assert from 'node:assert/strict';
import { test } from 'node:test';

void test('HARNESS-SUPABASE-026: retirement removes residual resources only for the recorded project', async () => {
  const { removeProjectResources } = await import('../../scripts/retire-worktree.mjs');
  const state = { container: ['stopped-container'], network: ['stale-network'], volume: ['old-volume'] };
  const project = 'breezypiano-worktree-12345678';
  function docker([kind, action, ...args]) {
    if (action === 'ls') {
      assert.ok(args.includes('label=com.supabase.cli.project=' + project));
      if (kind === 'container') assert.ok(args.includes('--all'));
      return state[kind].join('\n');
    }
    assert.equal(action, 'rm');
    assert.deepEqual(args, state[kind]);
    state[kind] = [];
    return '';
  }
  removeProjectResources(project, docker);
  removeProjectResources(project, docker);
  assert.deepEqual(state, { container: [], network: [], volume: [] });
});
