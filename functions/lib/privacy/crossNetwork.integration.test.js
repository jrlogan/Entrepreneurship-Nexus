"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
/**
 * The loader behind "work across networks", against the Firestore emulator:
 * what it fetches for the policy, from the documents the app really writes.
 * The rules themselves are covered in policy.test.ts.
 */
const admin = __importStar(require("firebase-admin"));
const strict_1 = __importDefault(require("node:assert/strict"));
const node_test_1 = require("node:test");
const content_1 = require("../agreements/content");
const networkStats_1 = require("../metrics/networkStats");
const networkView_1 = require("./networkView");
const policy_1 = require("./policy");
process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8080';
if (!admin.apps.length)
    admin.initializeApp({ projectId: process.env.GCLOUD_PROJECT || 'demo-entrepreneurship-nexus' });
const db = admin.firestore();
const stamp = Date.now();
const id = (name) => `${name}_${stamp}`;
const [MAKERS, CITY, HAVEN, PARTNER, VENTURE, FOUNDER] = ['makers', 'city', 'haven', 'partner', 'venture', 'founder'].map(id);
const profile = db.collection('network_profiles').doc(FOUNDER);
const viewAs = async (org, network) => {
    const viewer = await (0, networkView_1.resolveViewer)(db, `staff_${org}`, network, org);
    strict_1.default.ok(viewer);
    const data = await (0, networkView_1.loadViewData)(db, viewer);
    return { data, view: (0, policy_1.buildNetworkView)(viewer, data) };
};
(0, node_test_1.before)(async () => {
    const put = (path, data) => db.doc(path).set(data);
    for (const org of [HAVEN, PARTNER]) {
        await put(`organizations/${org}`, { id: org, name: org, roles: ['eso'], ecosystem_ids: [MAKERS, CITY], status: 'active' });
        await put(`people/staff_${org}`, { id: `staff_${org}`, system_role: 'eso_staff', organization_id: org, ecosystem_ids: [MAKERS, CITY] });
        for (const network of [MAKERS, CITY]) {
            await put(`person_memberships/staff_${org}_${network}_${org}`, { person_id: `staff_${org}`, ecosystem_id: network, organization_id: org, system_role: 'eso_staff', status: 'active' });
            for (const type of content_1.ORG_REQUIRED_AGREEMENTS) {
                await put(`org_agreement_acceptances/${org}_${network}_${type}`, {
                    org_id: org, ecosystem_id: network, agreement_type: type, version: content_1.AGREEMENT_VERSIONS[type], status: 'active',
                });
            }
        }
    }
    await put(`organizations/${VENTURE}`, { id: VENTURE, name: 'Startup', roles: [], ecosystem_ids: [MAKERS, CITY], status: 'active' });
    await put(`people/${FOUNDER}`, { id: FOUNDER, first_name: 'Fran', system_role: 'entrepreneur', organization_id: VENTURE, ecosystem_ids: [MAKERS, CITY] });
    await put(`interactions/${id('made')}`, { id: id('made'), organization_id: VENTURE, author_org_id: HAVEN, ecosystem_id: MAKERS, type: 'meeting', date: '2026-12-01', visibility: 'network_shared', note_confidential: false, notes: 'Prototype' });
    await put(`participations/${id('residency')}`, { id: id('residency'), provider_org_id: HAVEN, recipient_person_id: FOUNDER, ecosystem_id: MAKERS, name: 'Residency', participation_type: 'program', status: 'active', start_date: '2026-11-01' });
    await put(`interactions/${id('talk')}`, { id: id('talk'), organization_id: VENTURE, author_org_id: PARTNER, ecosystem_id: CITY, type: 'call', date: '2026-12-02', visibility: 'network_shared', note_confidential: false, notes: 'Partner note' });
});
const ids = (rows) => rows.map((r) => r.id).sort();
(0, node_test_1.describe)('one meeting, logged once', () => {
    (0, node_test_1.it)('shows its own organization everywhere it works, and no partner until the founder connects', async () => {
        const own = (await viewAs(HAVEN, CITY)).view;
        strict_1.default.deepEqual(ids(own.interactions), [id('made')]);
        strict_1.default.equal(own.interactions[0].notes, 'Prototype');
        strict_1.default.deepEqual(ids(own.participations), [id('residency')]);
        strict_1.default.deepEqual(ids((await viewAs(PARTNER, CITY)).view.interactions), [id('talk')]);
    });
    (0, node_test_1.it)('shows partners the fact once both networks are connected, and counts it once', async () => {
        await profile.set({ person_id: FOUNDER, cross_network_ecosystems: [CITY] });
        strict_1.default.deepEqual(ids((await viewAs(PARTNER, CITY)).view.interactions), [id('talk')], 'one end is not enough');
        await profile.set({ person_id: FOUNDER, cross_network_ecosystems: [CITY, MAKERS] });
        const { view, data } = await viewAs(PARTNER, CITY);
        const made = view.interactions.find((i) => i.id === id('made'));
        strict_1.default.equal(made?._access, 'fact');
        strict_1.default.equal(made?.notes, '');
        strict_1.default.equal(made?.ecosystem_id, MAKERS);
        strict_1.default.equal(view.participations[0]?.name, '');
        strict_1.default.equal((await viewAs(HAVEN, CITY)).view.interactions.find((i) => i.id === id('talk'))?._access, 'fact');
        strict_1.default.equal((0, networkStats_1.computeNetworkStats)(data).activity.shared_facts, 1);
    });
    (0, node_test_1.it)('stops when the founder leaves the other network', async () => {
        await profile.set({ person_id: FOUNDER, cross_network_ecosystems: [CITY, MAKERS], withdrawn_ecosystems: [MAKERS] });
        strict_1.default.deepEqual(ids((await viewAs(PARTNER, CITY)).view.interactions), [id('talk')]);
    });
});
