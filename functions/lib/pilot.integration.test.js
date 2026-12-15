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
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const assert = __importStar(require("node:assert/strict"));
const app_1 = require("firebase-admin/app");
const firestore_1 = require("firebase-admin/firestore");
const pilot_1 = require("./pilot");
const pilotAccess_1 = require("./pilotAccess");
const content_1 = require("./agreements/content");
const outreach_1 = require("./outreach");
(0, node_test_1.test)('pilot controls, agreement renewal and aggregate reporting', async () => {
    process.env.FIRESTORE_EMULATOR_HOST = '127.0.0.1:58080';
    const db = (0, firestore_1.getFirestore)((0, app_1.initializeApp)({ projectId: 'demo-pilot-' + Date.now() }));
    const org = 'test_partner';
    const ref = db.doc('organizations/' + org);
    await ref.set({ roles: ['eso'], status: 'active', ecosystem_ids: ['network'] });
    const signature = (type) => db.doc('org_agreement_acceptances/' + org + '_network_' + type);
    for (const type of content_1.ORG_REQUIRED_AGREEMENTS) {
        await signature(type).set({ org_id: org, ecosystem_id: 'network', agreement_type: type, version: content_1.AGREEMENT_VERSIONS[type] });
    }
    const renew = signature('network_membership');
    await renew.update({ version: 'old' });
    assert.equal(await (0, pilotAccess_1.integrationBlock)(db, org), 'agreements_required');
    await renew.update({ version: content_1.AGREEMENT_VERSIONS.network_membership });
    assert.equal(await (0, pilotAccess_1.integrationBlock)(db, org), null);
    await renew.update({ revoked_at: 'today' });
    assert.equal(await (0, pilotAccess_1.integrationBlock)(db, org), 'agreements_required');
    await renew.update({ revoked_at: null });
    for (const action of ['integration_paused', 'suspended', 'mail_paused']) {
        await (0, pilot_1.changePilot)(db, 'admin', { action, id: org, value: true });
        if (action !== 'mail_paused')
            assert.equal(await (0, pilotAccess_1.integrationBlock)(db, org), 'integration_suspended');
        if (action !== 'integration_paused')
            assert.equal(await (0, outreach_1.reserveMail)(db, 'test@example.com', org, 'privacy_notice'), null);
        await (0, pilot_1.changePilot)(db, 'admin', { action, id: org, value: false });
        assert.equal(await (0, pilotAccess_1.integrationBlock)(db, org), null);
    }
    assert.equal(await (0, pilot_1.changePilot)(db, 'admin', { action: 'suspended', id: 'a/b/c', value: true }), false);
    await db.doc('outreach_reports/report').set({ org_id: org, reported_at: new Date(), status: 'open' });
    await (0, pilot_1.changePilot)(db, 'admin', { action: 'assign', id: 'report' });
    const data = await (0, pilot_1.pilotSnapshot)(db, 'admin');
    assert.equal(data.cases[0].owner, 'You');
    assert.equal(data.metrics.Reports, 1);
    assert.equal(data.urgent, true);
    const now = Date.now();
    const records = Array(10).fill({ org_id: org, at: now });
    assert.equal((0, pilot_1.spikes)(records, now), 1);
    assert.equal((0, pilot_1.spikes)(records.slice(1), now), 0);
    await db.terminate();
});
