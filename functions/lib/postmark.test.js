"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const node_test_1 = require("node:test");
const strict_1 = __importDefault(require("node:assert/strict"));
const postmark_1 = require("./postmark");
const staging = 'entrepreneurship-nexus-staging';
const message = { Subject: 'Test', TextBody: 'Test', HtmlBody: '<p>Test</p>' };
(0, node_test_1.test)('every staging project signal overrides a live key and redirect', () => {
    for (const source of [{ GCLOUD_PROJECT: staging }, { GOOGLE_CLOUD_PROJECT: staging },
        { FIREBASE_CONFIG: JSON.stringify({ projectId: staging }) }]) {
        const config = (0, postmark_1.postmarkConfig)({ POSTMARK_SERVER_TOKEN: 'live', POSTMARK_SAFE_MODE_REDIRECT: 'ops@example.com', ...source });
        strict_1.default.equal(config.serverToken, 'POSTMARK_API_TEST');
        strict_1.default.equal(config.redirect, undefined);
    }
    strict_1.default.equal((0, postmark_1.postmarkConfig)({ GCLOUD_PROJECT: 'entrepreneurship-nexus', POSTMARK_SERVER_TOKEN: 'live' }).test, false);
    strict_1.default.equal((0, postmark_1.postmarkConfig)({}).serverToken, undefined);
});
(0, node_test_1.test)('staging validates against a synthetic envelope and rejects malformed acknowledgements', async (t) => {
    const original = process.env.GCLOUD_PROJECT;
    process.env.GCLOUD_PROJECT = staging;
    t.after(() => {
        if (original === undefined)
            delete process.env.GCLOUD_PROJECT;
        else
            process.env.GCLOUD_PROJECT = original;
    });
    let reply = { ErrorCode: 0, MessageID: 'job' };
    const mock = t.mock.method(globalThis, 'fetch', async (_url, init) => {
        strict_1.default.equal(new Headers(init.headers).get('X-Postmark-Server-Token'), 'POSTMARK_API_TEST');
        strict_1.default.equal(JSON.parse(String(init.body)).To, 'nexus-validation@example.com');
        strict_1.default.equal(JSON.parse(String(init.body)).TrackOpens, false);
        strict_1.default.equal(JSON.parse(String(init.body)).TrackLinks, 'None');
        return Response.json(reply);
    });
    strict_1.default.equal((await (0, postmark_1.submitPostmark)('person@example.com', message)).status, 'validated');
    await strict_1.default.rejects((0, postmark_1.submitPostmark)('a@example.com,b@example.com', message));
    strict_1.default.equal(mock.mock.callCount(), 1);
    for (reply of [{}, { ErrorCode: 1, MessageID: 'job' }])
        await strict_1.default.rejects((0, postmark_1.submitPostmark)('person@example.com', message));
});
