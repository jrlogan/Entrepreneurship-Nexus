import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { homeOrgIds, planNetworkChoice, shouldAsk } from './networkChoice';
import type { NetworkStatus, OfferedNetwork } from './networks';
import { supersededByFounder } from './consent/recordConsent';

const net = (id: string, status: NetworkStatus): OfferedNetwork => ({ id, name: id, region: '', status });

describe('which organizations a person came through', () => {
  it('reads the owner of each ID, or the provider it came from', () => {
    assert.deepEqual(homeOrgIds([
      { source: 'crm', id: '1', owner_org_id: 'org_a' },
      { source: 'crm2', id: '2', owner_org_id: 'org_a' },
      { source: 'oidc_org_b:drupal_uid', id: '3' },
      { source: 'legacy', id: '4' },
    ]), ['org_a', 'org_b']);
    assert.deepEqual(homeOrgIds(undefined), []);
  });
});

describe('asking which networks', () => {
  it('asks once there is a choice to make', () => {
    assert.equal(shouldAsk([net('a', 'new'), net('b', 'new')]), true);
    assert.equal(shouldAsk([net('a', 'joined'), net('b', 'new')]), true);
  });
  it('does not ask about a single network, or again once answered', () => {
    assert.equal(shouldAsk([net('a', 'new')]), false);
    assert.equal(shouldAsk([net('a', 'joined'), net('b', 'left')]), false);
  });
});

describe('planning a choice', () => {
  const both = [net('a', 'new'), net('b', 'new')];
  it('joins what is ticked and leaves what is not', () => {
    assert.deepEqual(planNetworkChoice(both, ['a', 'b']), { ok: true, join: ['a', 'b'], keep: [], leave: [] });
    assert.deepEqual(planNetworkChoice(both, ['b']), { ok: true, join: ['b'], keep: [], leave: ['a'] });
  });
  it('lets someone leave one they are in, and rejoin one they left', () => {
    assert.deepEqual(planNetworkChoice([net('a', 'joined'), net('b', 'left')], ['b']), { ok: true, join: ['b'], keep: [], leave: ['a'] });
    assert.deepEqual(planNetworkChoice([net('a', 'joined'), net('b', 'left')], ['a']), { ok: true, join: [], keep: ['a'], leave: [] });
  });
  it('refuses none, and networks that were not offered', () => {
    assert.equal(planNetworkChoice(both, []).ok, false);
    assert.equal(planNetworkChoice(both, undefined).ok, false);
    assert.equal(planNetworkChoice(both, ['a', 'elsewhere']).ok, false);
  });
});

describe('a partner re-sending stored answers', () => {
  const before = '2026-12-01T00:00:00.000Z';
  const change = '2026-12-10T00:00:00.000Z';
  const after = '2026-12-12T00:00:00.000Z';
  const own = { choices_updated_at: { a: change }, withdrawn_ecosystems: ['a'] };

  it('does not undo what the founder has since chosen', () => {
    assert.equal(supersededByFounder(own, 'a', { accepted_at: before, accepted_at_given: true }), true);
    assert.equal(supersededByFounder(own, 'a', { accepted_at: after, accepted_at_given: true }), false);
  });
  it('cannot claim to be newer without saying when the founder agreed', () => {
    assert.equal(supersededByFounder(own, 'a', { accepted_at: after }), true);
  });
  it('applies per network, and not to someone who has made no choice', () => {
    assert.equal(supersededByFounder(own, 'b', { accepted_at: before, accepted_at_given: true }), false);
    assert.equal(supersededByFounder({}, 'a', { accepted_at: before }), false);
    assert.equal(supersededByFounder(undefined, 'a', { accepted_at: before }), false);
  });
  it('respects a departure recorded before change times were kept', () => {
    const old = { withdrawn_ecosystems: ['a'], consent_updated_at: change };
    assert.equal(supersededByFounder(old, 'a', { accepted_at: before, accepted_at_given: true }), true);
    assert.equal(supersededByFounder(old, 'a', { accepted_at: after, accepted_at_given: true }), false);
  });
});
