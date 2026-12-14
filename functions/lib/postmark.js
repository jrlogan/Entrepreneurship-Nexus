"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.postmarkConfig = postmarkConfig;
exports.submitPostmark = submitPostmark;
const outreach_1 = require("./outreach");
const testToken = 'POSTMARK_API_TEST';
const sandbox = 'entrepreneurship-nexus-staging';
function postmarkConfig(env = process.env) {
    let firebaseProject = '';
    try {
        firebaseProject = JSON.parse(env.FIREBASE_CONFIG || '{}').projectId;
    }
    catch { /* optional */ }
    const staging = [env.GCLOUD_PROJECT, env.GOOGLE_CLOUD_PROJECT, firebaseProject].includes(sandbox);
    const serverToken = staging ? testToken : env.POSTMARK_SERVER_TOKEN?.trim();
    const test = serverToken === testToken;
    return {
        test, serverToken,
        fromEmail: staging ? 'notify@entrepreneurship.nexus' : env.POSTMARK_FROM_EMAIL?.trim(),
        redirect: test ? undefined : env.POSTMARK_SAFE_MODE_REDIRECT?.trim(),
        stream: env.POSTMARK_MESSAGE_STREAM?.trim() || 'outbound',
    };
}
// Only this transport selects the envelope and credentials. Even a live token
// accidentally supplied to the shared sandbox cannot enable delivery.
async function submitPostmark(email, message) {
    const { test, serverToken, fromEmail, redirect, stream } = postmarkConfig();
    if (!serverToken || !fromEmail)
        throw new Error('Postmark outbound configuration is incomplete');
    if (!(0, outreach_1.singleAddress)(email) || (redirect && !(0, outreach_1.singleAddress)(redirect)))
        throw new Error('A single recipient is required');
    const response = await fetch('https://api.postmarkapp.com/email', {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(15000),
        headers: { Accept: 'application/json', 'Content-Type': 'application/json', 'X-Postmark-Server-Token': serverToken },
        body: JSON.stringify({
            ...message, From: fromEmail, MessageStream: stream,
            TrackOpens: false, TrackLinks: 'None',
            To: test ? 'nexus-validation@example.com' : redirect || email,
            Subject: redirect ? `[REDIRECTED to ${email}] ${message.Subject}` : message.Subject,
        }),
    });
    const result = await response.json().catch(() => null);
    if (!response.ok || result?.ErrorCode !== 0 || !result.MessageID) {
        throw new Error(`Postmark rejected message (HTTP ${response.status}, code ${result?.ErrorCode ?? 'unknown'})`);
    }
    return { MessageID: result.MessageID, status: test ? 'validated' : 'sent' };
}
