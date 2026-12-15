"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.changePilot = changePilot;
exports.spikes = spikes;
exports.pilotSnapshot = pilotSnapshot;
exports.sendPilotReport = sendPilotReport;
const postmark_1 = require("./postmark");
const pilotAccess_1 = require("./pilotAccess");
const day = 86400000;
const settings = (db) => db.doc('pilot_settings/global');
async function changePilot(db, uid, input) {
    const { action, id, value } = input;
    if (!action)
        return true;
    const mail = action === 'mail_paused';
    const report = ['assign', 'resolve', 'reopen'].includes(action);
    if (!mail && (typeof id !== 'string' || !/^[\w-]{1,160}$/.test(id)))
        return false;
    if (!report && (typeof value !== 'boolean' ||
        !['suspended', 'integration_paused', 'mail_paused'].includes(action)))
        return false;
    const ref = mail ? settings(db) : report ? db.collection('outreach_reports').doc(id) : (0, pilotAccess_1.control)(db, id);
    return db.runTransaction(async (tx) => {
        if (report && !(await tx.get(ref)).exists)
            return false;
        if (!report && !mail) {
            const org = await tx.get(db.collection('organizations').doc(id));
            if (id === 'org_nexus_admin' || !org.get('roles')?.includes('eso'))
                return false;
        }
        const update = { changed_at: new Date(), changed_by: uid, ...(report ?
                action === 'assign' ? { assigned_to: uid, status: 'reviewing' } :
                    { status: action === 'resolve' ? 'resolved' : 'open' } : { [action]: value }) };
        tx.set(ref, update, { merge: true });
        tx.create(db.collection('pilot_audit').doc(), { target: ref.path, action, ...update });
        return true;
    });
}
function spikes(access, now) {
    const counts = new Map();
    for (const row of access) {
        if (row.at < now - 14 * day || row.at > now)
            continue;
        const pair = counts.get(row.org_id) || [0, 0];
        pair[row.at >= now - 7 * day ? 0 : 1]++;
        counts.set(row.org_id, pair);
    }
    return [...counts.values()].filter(([current, previous]) => current >= 10 && current >= previous * 2).length;
}
// Pilot-scale projections exclude addresses, approval tokens and message contents.
async function pilotSnapshot(db, uid = '', now = Date.now()) {
    const week = now - 7 * day;
    const rows = async (name, fields, query = db.collection(name)) => (await query.select(...fields.split(' ')).get()).docs;
    const recent = (name, field = 'created_at') => db.collection(name).where(field, '>=', new Date(week).toISOString());
    const [global, controls, orgs, people, refs, requests, notices, reports, prefs, feedback, access, failures] = await Promise.all([
        settings(db).get(), rows('partner_controls', 'suspended integration_paused'),
        rows('organizations', 'roles status'), rows('people', 'system_role', recent('people')),
        rows('referrals', 'date delivered_at status'), rows('introduction_requests', 'status expires notification decided_at'),
        rows('notice_queue', 'status', recent('notice_queue')),
        rows('outreach_reports', 'org_id reported_at status assigned_to'), rows('outreach_preferences', 'blocked muted'),
        rows('feedback', 'category created_at', recent('feedback')),
        rows('profile_access', 'org_id at', db.collection('profile_access').where('at', '>=', now - 14 * day)),
        recent('pilot_webhook_failures').count().get(),
    ]);
    const suspended = controls.filter(d => d.get('suspended')).map(d => d.id);
    const sent = (d) => Date.parse(d.get('delivered_at') || d.get('date'));
    const recentRefs = refs.filter(d => sent(d) >= week);
    const decisions = requests.filter(d => Date.parse(d.get('decided_at')) >= week);
    const issues = reports.filter(d => d.get('reported_at')?.toMillis() >= week);
    const unwanted = feedback.filter(d => d.get('category') === 'Unwanted contact');
    const messages = [...notices.map(d => d.get('status')), ...requests.filter(d => d.get('expires') >= now).map(d => d.get('notification'))];
    const metrics = {
        'Active partners now': orgs.filter(d => d.id !== 'org_nexus_admin' && d.get('roles')?.includes('eso') && d.get('status') === 'active' && !suspended.includes(d.id)).length,
        'New founders': people.filter(d => d.get('system_role') === 'entrepreneur').length,
        'Referrals sent': recentRefs.length,
        'Of those, accepted or completed': recentRefs.filter(d => ['accepted', 'completed'].includes(d.get('status'))).length,
        'Pending over 7 days now': refs.filter(d => d.get('status') === 'pending' && sent(d) < week).length,
        'Founder approvals': decisions.filter(d => d.get('status') === 'approved').length,
        'Founder declines': decisions.filter(d => d.get('status') === 'declined').length,
        'Suppressed emails': messages.filter(s => s === 'suppressed').length,
        'Failed or unconfigured emails': messages.filter(s => ['failed', 'unconfigured'].includes(s)).length,
        'Failed webhooks': failures.data().count,
        'Blocks now': prefs.reduce((n, d) => n + (d.get('blocked')?.length || 0), 0),
        'Muted now': prefs.filter(d => d.get('muted')).length,
        'Reports': issues.length, 'Feedback items': feedback.length, 'Unwanted contact feedback': unwanted.length,
        'Partners with access spikes': spikes(access.map(d => ({ org_id: d.get('org_id'), at: d.get('at') })), now)
    };
    const urgent = issues.some(d => d.get('reported_at').toMillis() > now - day) ||
        unwanted.some(d => Date.parse(d.get('created_at')) > now - day) || metrics['Partners with access spikes'] > 0 ||
        metrics['Failed or unconfigured emails'] + metrics['Failed webhooks'] >= 3;
    return { metrics, urgent, mail_paused: !!global.get('mail_paused'), suspended,
        integration_paused: controls.filter(d => d.get('integration_paused')).map(d => d.id),
        cases: reports.map(d => ({ id: d.id, org: d.get('org_id'), status: d.get('status') || 'open',
            date: d.get('reported_at')?.toDate().toISOString(), owner: d.get('assigned_to') === uid ? 'You' : d.get('assigned_to') ? 'Another admin' : 'Unassigned' }))
            .sort((a, b) => b.date.localeCompare(a.date)) };
}
async function sendPilotReport(db, now = new Date()) {
    if (process.env.GCLOUD_PROJECT !== 'entrepreneurship-nexus' || process.env.FUNCTIONS_EMULATOR ||
        (0, postmark_1.postmarkConfig)().redirect || (0, postmark_1.postmarkConfig)().test)
        return;
    const recipient = (await settings(db).get()).get('report_email');
    if (!recipient)
        return;
    const zone = 'America/New_York';
    const local = new Intl.DateTimeFormat('en-US', { timeZone: zone, weekday: 'short', hour: '2-digit', hourCycle: 'h23' }).formatToParts(now);
    const weekly = local.some(p => p.value === 'Mon') && local.some(p => p.value === '08');
    const date = now.toLocaleDateString('sv-SE', { timeZone: zone });
    const { metrics, urgent, mail_paused } = await pilotSnapshot(db, '', now.getTime());
    if (mail_paused || (!weekly && !urgent))
        return;
    const ref = db.doc('pilot_dispatches/' + date + (weekly ? '-weekly' : '-alert'));
    const reserved = await db.runTransaction(async (tx) => {
        if ((await tx.get(ref)).exists || (await tx.get(settings(db))).get('mail_paused'))
            return false;
        tx.create(ref, { state: 'reserved', at: now });
        return true;
    });
    if (!reserved)
        return;
    const body = ['Nexus pilot · Last seven days across all networks', ...Object.entries(metrics).map(([key, n]) => key + ' — ' + n),
        'Review Partners and the feedback inbox at https://entrepreneurship.nexus'].join('\n');
    try {
        await (0, postmark_1.submitPostmark)(recipient, { Subject: weekly ? 'Nexus weekly pilot summary' : 'Nexus pilot needs review',
            TextBody: body, HtmlBody: '<p>' + body.replace(/\n/g, '<br>') + '</p>' });
        await ref.update({ state: 'submitted' });
    }
    catch {
        await ref.update({ state: 'check_delivery' });
        throw new Error('Review pilot report delivery before retrying');
    }
}
