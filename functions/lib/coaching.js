"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.CoachingError = void 0;
exports.coachingAction = coachingAction;
exports.coachingFeed = coachingFeed;
const node_crypto_1 = require("node:crypto");
const partnerRouting_1 = require("./partnerRouting");
const trust_1 = require("./trust");
const networkView_1 = require("./privacy/networkView");
const policy_1 = require("./privacy/policy");
const pilotAccess_1 = require("./pilotAccess");
const roles = ['eso_admin', 'eso_coach', 'eso_staff'];
class CoachingError extends Error {
    status;
    constructor(message, status = 400) {
        super(message);
        this.status = status;
    }
}
exports.CoachingError = CoachingError;
function check(ok, message = 'Check the required fields.', status = 400) {
    if (!ok)
        throw new CoachingError(message, status);
}
function permitted(ok) {
    check(ok, 'This workspace or case is unavailable for your account.', 403);
}
function field(value, max = 2000, required = false) {
    const s = typeof value === 'string' ? value.trim() : '';
    check(s.length <= max && (!required || s));
    return s;
}
function date(value, required = false) {
    const s = field(value, 10, required);
    if (!s)
        return '';
    check(/^\d{4}-\d{2}-\d{2}$/.test(s) && Number.isFinite(Date.parse(s)) && new Date(s).toISOString().startsWith(s), 'Enter a valid date.');
    return s;
}
const workspace = (db, org, eco) => db.doc('coaching_workspaces/' + (0, trust_1.hash)(JSON.stringify([org, eco])));
const name = (p) => field([p.first_name, p.last_name].filter(Boolean).join(' '), 200);
const active = (p) => !!p && !p.merged_into && (!p.status || p.status === 'active');
const staffQuery = (db, org) => db.collection('person_memberships').where('organization_id', '==', org);
const coaches = (s, eco) => s.docs.filter((m) => m.get('ecosystem_id') === eco && m.get('status') === 'active' && roles.includes(m.get('system_role')));
async function coachingAction(db, uid, b) {
    const { organization_id: org, ecosystem_id: eco, action } = b;
    check((0, partnerRouting_1.validId)(org) && (0, partnerRouting_1.validId)(eco));
    const root = workspace(db, org, eco);
    const cases = root.collection('cases');
    const events = root.collection('events');
    const actor = db.doc('people/' + uid);
    const scope = { organization_id: org, ecosystem_id: eco };
    const now = new Date().toISOString();
    const audit = { action, actor_id: uid, at: now };
    const authorize = async (tx) => {
        const [user, company, control, staff] = await Promise.all([
            tx.get(actor),
            tx.get(db.doc('organizations/' + org)),
            tx.get(db.doc('partner_controls/' + org)),
            tx.get(staffQuery(db, org)),
        ]);
        const team = coaches(staff, eco);
        const own = team.filter((m) => m.get('person_id') === uid);
        const manager = own.some((m) => m.get('system_role') === 'eso_admin') ||
            (user.get('system_role') === 'platform_admin' &&
                (user.get('organization_id') || user.get('primary_organization_id')) === org);
        permitted(active(user.data()) &&
            (manager || own.length) &&
            company.get('ecosystem_ids')?.includes(eco) &&
            company.get('roles')?.includes('eso') &&
            !control.get('suspended'));
        // A former member can still take its own archive and revoke access.
        if (!manager || !['export', 'disconnect'].includes(action))
            permitted((await (0, partnerRouting_1.eligiblePartner)(db, org, eco, tx))?.tier === 'member');
        return { manager, team };
    };
    // Validate an optional network link using the same projection as People.
    // A local-only case never creates a directory record.
    let personName = '';
    if (action === 'create' && b.person_id) {
        check((0, partnerRouting_1.validId)(b.person_id));
        await db.runTransaction(authorize);
        const viewer = await (0, networkView_1.resolveViewer)(db, uid, eco, org);
        permitted(viewer?.orgId === org);
        // A platform operator's broader directory access isn't permission to
        // put another agency's clients into their home coaching system.
        const asCoach = { ...viewer, role: 'eso_coach', orgHasSigned: true, orgTier: 'member' };
        const people = (0, policy_1.buildNetworkView)(asCoach, await (0, networkView_1.loadViewData)(db, asCoach)).people;
        const person = people.find((p) => p.id === b.person_id);
        permitted(person);
        personName = name(person);
        check(personName, 'Choose a named person.');
    }
    return db.runTransaction(async (tx) => {
        const { manager, team } = await authorize(tx);
        const state = await tx.get(root);
        const checkCoach = async (id) => {
            check((0, partnerRouting_1.validId)(id));
            permitted(id === uid ||
                (manager &&
                    team.some((m) => m.get('person_id') === id) &&
                    active((await tx.get(db.doc('people/' + id))).data())));
        };
        if (action === 'list' || action === 'export') {
            const exporting = action === 'export';
            if (exporting)
                permitted(manager);
            const visible = await tx.get(manager ? cases : cases.where('coach_id', '==', uid));
            const records = visible.docs.map((d) => d.data());
            if (exporting) {
                const [sessions, goals] = await Promise.all([
                    tx.get(root.collection('sessions')),
                    tx.get(root.collection('goals')),
                ]);
                tx.create(root.collection('audit').doc(), audit);
                return {
                    schema: 'nexus.coaching.archive.v1',
                    ...scope,
                    exported_at: now,
                    cases: records,
                    sessions: sessions.docs.map((d) => d.data()),
                    goals: goals.docs.map((d) => d.data()),
                };
            }
            const ids = [...new Set([uid, ...(manager ? team.map((m) => m.get('person_id')).filter(partnerRouting_1.validId) : [])])];
            const users = await tx.getAll(...ids.map((id) => db.doc('people/' + id)));
            return {
                manager,
                cases: records,
                connected: !!state.get('digest'),
                coaches: users
                    .filter((d) => active(d.data()))
                    .map((d) => ({ id: d.id, name: name(d.data()) || d.id })),
            };
        }
        if (action === 'connect' || action === 'disconnect') {
            permitted(manager);
            if (action === 'connect')
                permitted(!(await tx.get(db.doc('partner_controls/' + org))).get('integration_paused'));
            const token = action === 'connect' ? (0, node_crypto_1.randomBytes)(32).toString('hex') : null;
            tx.set(root, { ...scope, digest: token ? (0, trust_1.hash)(token) : null }, { merge: true });
            tx.create(root.collection('audit').doc(), audit);
            return { token };
        }
        if (action === 'create') {
            const id = personName ? (0, trust_1.hash)(b.person_id) : cases.doc().id;
            const ref = cases.doc(id);
            const coach = b.coach_id || uid;
            await checkCoach(coach);
            check(!(await tx.get(ref)).exists, 'This person already has a case. Ask a supervisor about assignment.', 409);
            tx.create(ref, {
                id,
                coach_id: coach,
                person_id: personName ? b.person_id : null,
                name: personName || field(b.name, 150, true),
                created_at: now,
                updated_at: now,
                created_by: uid,
                revision: 1,
                next_date: date(b.next_date),
                closed: false,
            });
            return { id };
        }
        check((0, partnerRouting_1.validId)(b.case_id));
        const ref = cases.doc(b.case_id);
        const record = (await tx.get(ref)).data();
        permitted(record && (manager || record.coach_id === uid));
        const sub = (collection) => root.collection(collection).where('case_id', '==', ref.id);
        if (action === 'detail') {
            const [sessions, goals] = await Promise.all([tx.get(sub('sessions')), tx.get(sub('goals'))]);
            return { record, sessions: sessions.docs.map((d) => d.data()), goals: goals.docs.map((d) => d.data()) };
        }
        check(b.revision === record.revision, 'The case changed. Refresh before saving.', 409);
        const patch = { revision: record.revision + 1, updated_at: now };
        if (action === 'assign') {
            permitted(manager);
            await checkCoach(b.coach_id);
            patch.coach_id = b.coach_id;
        }
        else if (action === 'close') {
            check(typeof b.closed === 'boolean');
            patch.closed = b.closed;
        }
        else {
            check(!record.closed, 'Reopen this case first.');
            const meta = { case_id: ref.id, created_by: uid, created_at: now };
            if (action === 'goal') {
                const goal = root.collection('goals').doc();
                tx.create(goal, {
                    ...meta,
                    id: goal.id,
                    title: field(b.title, 300, true),
                    due: date(b.due),
                    completed_at: null,
                });
            }
            else if (action === 'progress') {
                check((0, partnerRouting_1.validId)(b.goal_id) && typeof b.done === 'boolean');
                const goal = root.collection('goals').doc(b.goal_id);
                permitted((await tx.get(goal)).get('case_id') === ref.id);
                tx.update(goal, { completed_at: b.done ? now : null, updated_by: uid });
            }
            else if (action === 'schedule') {
                patch.next_date = date(b.next_date);
            }
            else if (action === 'session') {
                const session = root.collection('sessions').doc();
                const minutes = b.minutes;
                check(Number.isInteger(minutes) && minutes > 0 && minutes <= 1440, 'Enter 1 to 1440 minutes.');
                const held = date(b.date, true);
                if (b.release === true)
                    check(b.permission === true, 'Confirm permission to release this summary.');
                const summary = b.release === true ? field(b.summary, 1500, true) : '';
                patch.next_date = date(b.next_date);
                const row = {
                    ...meta,
                    id: session.id,
                    date: held,
                    minutes,
                    progress: field(b.progress),
                    challenges: field(b.challenges),
                    advice: field(b.advice),
                    founder_actions: field(b.founder_actions),
                    coach_actions: field(b.coach_actions),
                    private_notes: field(b.private_notes, 8000),
                    next_date: patch.next_date,
                    crm_summary: summary,
                };
                if (summary) {
                    check(state.get('digest'), 'A supervisor must configure the CRM connection first.');
                    const sequence = (state.get('sequence') || 0) + 1;
                    // Explicit allowlist. Never copy case names, notes, goals or contact data.
                    tx.create(events.doc(session.id), {
                        sequence,
                        session_id: session.id,
                        case_id: ref.id,
                        person_id: record.person_id,
                        date: held,
                        minutes,
                        summary,
                        released_at: now,
                    });
                    tx.set(root, { sequence }, { merge: true });
                }
                tx.create(session, row);
            }
            else
                throw new CoachingError('Unknown coaching action.');
        }
        tx.update(ref, patch);
        tx.create(root.collection('audit').doc(), { ...audit, case_id: ref.id });
        return { id: ref.id };
    });
}
async function coachingFeed(db, org, eco, token, after, allow = async () => true) {
    check((0, partnerRouting_1.validId)(org) && (0, partnerRouting_1.validId)(eco) && Number.isSafeInteger(after) && after >= 0);
    const root = workspace(db, org, eco);
    permitted(/^[a-f0-9]{64}$/.test(token) && (await root.get()).get('digest') === (0, trust_1.hash)(token));
    if (!(await allow()))
        throw new CoachingError('Slow down and retry later.', 429);
    permitted(!(await (0, pilotAccess_1.integrationBlock)(db, org)));
    return db.runTransaction(async (tx) => {
        permitted((await tx.get(root)).get('digest') === (0, trust_1.hash)(token) &&
            !(await tx.get(db.doc('partner_controls/' + org))).get('integration_paused') &&
            (await (0, partnerRouting_1.eligiblePartner)(db, org, eco, tx))?.tier === 'member');
        const page = await tx.get(root.collection('events').orderBy('sequence').startAfter(after).limit(101));
        const rows = page.docs.slice(0, 100).map((d) => d.data());
        return {
            schema: 'nexus.coaching.v1',
            organization_id: org,
            ecosystem_id: eco,
            sessions: rows,
            next: rows.at(-1)?.sequence ?? after,
            has_more: page.size > 100,
        };
    });
}
