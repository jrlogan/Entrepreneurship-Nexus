import assert from 'node:assert/strict';
import test from 'node:test';
import { signupNetworks } from './networks';

test('lists networks by their current name, with nothing but public fields', () => {
  const list = signupNetworks([
    { id: 'eco_b', data: { name: ' Statewide ', region: 'Connecticut', settings: { feature_flags: {} }, portal_links: [] } },
    { id: 'eco_a', data: { name: 'City', region: undefined } },
  ]);
  assert.deepEqual(list, [
    { id: 'eco_a', name: 'City', region: '' },
    { id: 'eco_b', name: 'Statewide', region: 'Connecticut' },
  ]);
});

test('leaves out hidden networks and records without a name', () => {
  assert.deepEqual(signupNetworks([
    { id: 'eco_hidden', data: { name: 'Hidden', hidden_from_signup: true } },
    { id: 'eco_blank', data: { name: '  ' } },
    { id: 'eco_missing', data: undefined },
  ]), []);
});
