"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const networkChoice_1 = require("./networkChoice");
const recordConsent_1 = require("./consent/recordConsent");
const net = (id, status) => ({ id, name: id, region: '', status });
(0, node_test_1.describe)('which organizations a person came through', () => {
    (0, node_test_1.it)('reads the owner of each ID, or the provider it came from', () => {
        strict_1.default.deepEqual((0, networkChoice_1.homeOrgIds)([
            { source: 'crm', id: '1', owner_org_id: 'org_a' },
            { source: 'crm2', id: '2', owner_org_id: 'org_a' },
            { source: 'oidc_org_b:drupal_uid', id: '3' },
            { source: 'legacy', id: '4' },
        ]), ['org_a', 'org_b']);
        strict_1.default.deepEqual((0, networkChoice_1.homeOrgIds)(undefined), []);
    });
});
(0, node_test_1.describe)('asking which networks', () => {
    (0, node_test_1.it)('asks once there is a choice to make', () => {
        strict_1.default.equal((0, networkChoice_1.shouldAsk)([net('a', 'new'), net('b', 'new')]), true);
        strict_1.default.equal((0, networkChoice_1.shouldAsk)([net('a', 'joined'), net('b', 'new')]), true);
    });
    (0, node_test_1.it)('does not ask about a single network, or again once answered', () => {
        strict_1.default.equal((0, networkChoice_1.shouldAsk)([net('a', 'new')]), false);
        strict_1.default.equal((0, networkChoice_1.shouldAsk)([net('a', 'joined'), net('b', 'left')]), false);
    });
});
(0, node_test_1.describe)('planning a choice', () => {
    const both = [net('a', 'new'), net('b', 'new')];
    (0, node_test_1.it)('joins what is ticked and leaves what is not', () => {
        strict_1.default.deepEqual((0, networkChoice_1.planNetworkChoice)(both, ['a', 'b']), { ok: true, join: ['a', 'b'], keep: [], leave: [] });
        strict_1.default.deepEqual((0, networkChoice_1.planNetworkChoice)(both, ['b']), { ok: true, join: ['b'], keep: [], leave: ['a'] });
    });
    (0, node_test_1.it)('lets someone leave one they are in, and rejoin one they left', () => {
        strict_1.default.deepEqual((0, networkChoice_1.planNetworkChoice)([net('a', 'joined'), net('b', 'left')], ['b']), { ok: true, join: ['b'], keep: [], leave: ['a'] });
        strict_1.default.deepEqual((0, networkChoice_1.planNetworkChoice)([net('a', 'joined'), net('b', 'left')], ['a']), { ok: true, join: [], keep: ['a'], leave: [] });
    });
    (0, node_test_1.it)('refuses none, and networks that were not offered', () => {
        strict_1.default.equal((0, networkChoice_1.planNetworkChoice)(both, []).ok, false);
        strict_1.default.equal((0, networkChoice_1.planNetworkChoice)(both, undefined).ok, false);
        strict_1.default.equal((0, networkChoice_1.planNetworkChoice)(both, ['a', 'elsewhere']).ok, false);
    });
});
(0, node_test_1.describe)('a partner re-sending stored answers', () => {
    const before = '2026-12-01T00:00:00.000Z';
    const change = '2026-12-10T00:00:00.000Z';
    const after = '2026-12-12T00:00:00.000Z';
    const own = { choices_updated_at: { a: change }, withdrawn_ecosystems: ['a'] };
    (0, node_test_1.it)('does not undo what the founder has since chosen', () => {
        strict_1.default.equal((0, recordConsent_1.supersededByFounder)(own, 'a', { accepted_at: before, accepted_at_given: true }), true);
        strict_1.default.equal((0, recordConsent_1.supersededByFounder)(own, 'a', { accepted_at: after, accepted_at_given: true }), false);
    });
    (0, node_test_1.it)('cannot claim to be newer without saying when the founder agreed', () => {
        strict_1.default.equal((0, recordConsent_1.supersededByFounder)(own, 'a', { accepted_at: after }), true);
    });
    (0, node_test_1.it)('applies per network, and not to someone who has made no choice', () => {
        strict_1.default.equal((0, recordConsent_1.supersededByFounder)(own, 'b', { accepted_at: before, accepted_at_given: true }), false);
        strict_1.default.equal((0, recordConsent_1.supersededByFounder)({}, 'a', { accepted_at: before }), false);
        strict_1.default.equal((0, recordConsent_1.supersededByFounder)(undefined, 'a', { accepted_at: before }), false);
    });
    (0, node_test_1.it)('respects a departure recorded before change times were kept', () => {
        const old = { withdrawn_ecosystems: ['a'], consent_updated_at: change };
        strict_1.default.equal((0, recordConsent_1.supersededByFounder)(old, 'a', { accepted_at: before, accepted_at_given: true }), true);
        strict_1.default.equal((0, recordConsent_1.supersededByFounder)(old, 'a', { accepted_at: after, accepted_at_given: true }), false);
    });
});
