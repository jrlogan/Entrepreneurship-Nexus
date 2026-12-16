"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.validateReturnUrl = exports.createConsentLink = exports.appBaseUrl = exports.hashToken = exports.readConsentState = exports.recordFounderConsent = exports.supersededByFounder = void 0;
const crypto_1 = require("crypto");
const terms_1 = require("./terms");
const VIA_LABEL = {
    partner_form: 'partner signup form',
    consent_page: 'consent page',
    network_choice: 'network choice at sign-in',
};
/**
 * A partner stores a founder's answers and sends them again on every sync.
 * Once the founder has chosen for themself in Nexus — left a network, or
 * changed their listing — older answers must not undo that. Answers with no
 * `accepted_at` cannot show they are newer, so the founder's choice stands.
 */
const supersededByFounder = (profile, ecosystemId, choices) => {
    const left = Array.isArray(profile?.withdrawn_ecosystems) && profile.withdrawn_ecosystems.includes(ecosystemId);
    // Departures recorded before per-network times were kept have only this one.
    const chosenAt = profile?.choices_updated_at?.[ecosystemId] || (left ? profile?.consent_updated_at : undefined);
    if (!chosenAt)
        return left;
    return !choices.accepted_at_given || choices.accepted_at <= chosenAt;
};
exports.supersededByFounder = supersededByFounder;
const arrayUnion = (current, value, include) => {
    const list = Array.isArray(current) ? current.filter((v) => typeof v === 'string') : [];
    const without = list.filter((v) => v !== value);
    return include ? [...without, value] : without;
};
const recordFounderConsent = async (db, args) => {
    const { personId, ecosystemId, choices, terms, via, attestedByOrgId } = args;
    const now = new Date().toISOString();
    const personSnap = await db.collection('people').doc(personId).get();
    const authUid = personSnap.get('auth_uid') || null;
    const batch = db.batch();
    for (const type of terms_1.FOUNDER_AGREEMENTS) {
        const doc = terms.documents.find((d) => d.type === type);
        batch.set(db.collection('agreement_acceptances').doc(`${authUid || personId}_${ecosystemId}_${type}`), {
            auth_uid: authUid,
            person_id: personId,
            ecosystem_id: ecosystemId,
            agreement_type: type,
            version: doc.version,
            text_hash: doc.text_hash,
            terms_hash: terms.terms_hash,
            accepted_at: choices.accepted_at,
            accepted_via: via,
            attested_by_org_id: attestedByOrgId || null,
            recorded_at: now,
        });
    }
    const profileRef = db.collection('network_profiles').doc(personId);
    const profile = (await profileRef.get()).data() || {};
    batch.set(profileRef, {
        person_id: personId,
        ecosystem_ids: arrayUnion(profile.ecosystem_ids, ecosystemId, true),
        terms_accepted_ecosystems: arrayUnion(profile.terms_accepted_ecosystems, ecosystemId, true),
        directory_listed_ecosystems: arrayUnion(profile.directory_listed_ecosystems, ecosystemId, choices.directory_listing),
        detail_sharing_ecosystems: arrayUnion(profile.detail_sharing_ecosystems, ecosystemId, choices.share_details),
        // Agreeing again is rejoining.
        withdrawn_ecosystems: arrayUnion(profile.withdrawn_ecosystems, ecosystemId, false),
        // When they agreed, per network — what the re-consent lever compares against.
        terms_accepted_at: { ...(profile.terms_accepted_at || {}), [ecosystemId]: choices.accepted_at },
        // The founder answered us directly (see supersededByFounder).
        ...(via === 'partner_form' ? {} : { choices_updated_at: { [ecosystemId]: now } }),
        consent_updated_at: now,
        consent_via: via,
    }, { merge: true });
    batch.set(db.collection('consent_events').doc(), {
        timestamp: now,
        actor_id: personId,
        action: 'acknowledged',
        resource_id: personId,
        viewer_id: ecosystemId,
        reason: `Accepted the network compact and privacy notice (${VIA_LABEL[via]}); directory listing ${choices.directory_listing ? 'on' : 'off'}, detail sharing ${choices.share_details ? 'on' : 'off'}.`,
        attested_by_org_id: attestedByOrgId || null,
    });
    batch.set(db.collection('audit_logs').doc(), {
        event: 'founder_consent_recorded',
        actor: attestedByOrgId || personId,
        details: {
            person_id: personId,
            ecosystem_id: ecosystemId,
            via,
            terms_hash: terms.terms_hash,
            directory_listing: choices.directory_listing,
            share_details: choices.share_details,
        },
        created_at: now,
    });
    await batch.commit();
    return { directory_listed: choices.directory_listing, shares_details: choices.share_details };
};
exports.recordFounderConsent = recordFounderConsent;
/** A founder's current consent state in one network, as partners may see it. */
const readConsentState = async (db, personId, ecosystemId) => {
    const profile = (await db.collection('network_profiles').doc(personId).get()).data() || {};
    const has = (field) => Array.isArray(profile[field]) && profile[field].includes(ecosystemId);
    // An acceptance older than the re-consent lever (see terms.ts) no longer
    // counts, so the founder is asked again.
    const acceptedAt = (profile.terms_accepted_at || {})[ecosystemId] || profile.consent_updated_at;
    return {
        terms_accepted: has('terms_accepted_ecosystems') && (0, terms_1.acceptanceIsCurrent)(acceptedAt),
        directory_listed: has('directory_listed_ecosystems'),
        shares_details: has('detail_sharing_ecosystems'),
        ...(has('withdrawn_ecosystems') ? { withdrawn: true } : {}),
    };
};
exports.readConsentState = readConsentState;
// ---------------------------------------------------------------------------
// One-time consent links
// ---------------------------------------------------------------------------
const hashToken = (raw) => (0, crypto_1.createHash)('sha256').update(raw).digest('hex');
exports.hashToken = hashToken;
const appBaseUrl = () => process.env.NEXUS_APP_URL?.trim() || process.env.APP_BASE_URL?.trim() || 'https://entrepreneurship-nexus.web.app';
exports.appBaseUrl = appBaseUrl;
/**
 * Create a one-time consent link. Only the SHA-256 of the token is stored;
 * the raw token exists only in the URL handed to the founder.
 */
const createConsentLink = async (db, args) => {
    const raw = (0, crypto_1.randomBytes)(32).toString('hex');
    const now = new Date();
    const expiresAt = new Date(now.getTime() + args.ttlDays * 24 * 60 * 60 * 1000).toISOString();
    await db.collection('consent_tokens').doc((0, exports.hashToken)(raw)).set({
        token_hash: (0, exports.hashToken)(raw),
        person_id: args.personId,
        ecosystem_id: args.ecosystemId,
        referring_eso_id: args.requestedByOrgId,
        email: args.email || null,
        return_url: args.returnUrl || null,
        created_via: args.createdVia,
        status: 'pending',
        created_at: now.toISOString(),
        expires_at: expiresAt,
    });
    return { url: `${(0, exports.appBaseUrl)()}/consent?token=${raw}`, expires_at: expiresAt };
};
exports.createConsentLink = createConsentLink;
/**
 * Where a partner may send the founder back to after the consent page:
 * https only, and on the partner's own site — either an origin it registered
 * (`consent_return_origins` on its organization) or its website's host.
 * Anything else is refused so the consent page cannot be used as an open
 * redirect.
 */
const validateReturnUrl = (raw, org) => {
    if (raw === undefined || raw === null || raw === '')
        return { ok: true, url: null };
    let parsed;
    try {
        parsed = new URL(String(raw));
    }
    catch {
        return { ok: false, error: 'return_url must be an absolute URL' };
    }
    if (parsed.protocol !== 'https:')
        return { ok: false, error: 'return_url must use https' };
    const registered = (org.consent_return_origins || []).map((o) => o.replace(/\/$/, '').toLowerCase());
    if (registered.includes(parsed.origin.toLowerCase()))
        return { ok: true, url: parsed.toString() };
    let siteHost = '';
    try {
        siteHost = org.url ? new URL(org.url.startsWith('http') ? org.url : `https://${org.url}`).hostname.toLowerCase() : '';
    }
    catch {
        siteHost = '';
    }
    const bare = siteHost.replace(/^www\./, '');
    const host = parsed.hostname.toLowerCase();
    if (bare && (host === bare || host.endsWith(`.${bare}`)))
        return { ok: true, url: parsed.toString() };
    return {
        ok: false,
        error: 'return_url must be on your organization\'s website (or an origin registered as consent_return_origins with the network administrator)',
    };
};
exports.validateReturnUrl = validateReturnUrl;
