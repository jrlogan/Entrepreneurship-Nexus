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
exports.oidcExchangeToken = exports.oidcGetProvider = exports.oidcGetProviders = exports.partnerRegisterOidcProvider = exports.partnerCreateConsentLink = exports.getConsentSession = exports.getConsentTerms = exports.consentAccept = exports.onReferralWrittenDeliverWebhooks = exports.onInteractionCreatedDeliverWebhooks = exports.partnerRegisterWebhook = exports.partnerGetPerson = exports.partnerUpsertOrganization = exports.partnerUpsertPerson = exports.onPersonCreatedNotifyConsent = exports.networkChoice = exports.getNetworkStats = exports.getNetworkView = exports.previewQueuedNotices = exports.sendQueuedNotices = exports.postmarkInboundWebhook = exports.processInboundEmail = exports.provisionDemoAgency = exports.seedLocalReferenceData = exports.rejectAccountRequest = exports.pushInteraction = exports.sendReferralDecisionEmail = exports.sendReferralReminder = exports.listParticipations = exports.upsertParticipation = exports.approveAccountRequest = exports.updatePersonRole = exports.revokeInvite = exports.resendInvite = exports.applyPendingInvite = exports.acceptInvite = exports.getInviteSummary = exports.listSignupNetworks = exports.listInvites = exports.createInvite = exports.bootstrapPlatformAdmin = exports.completeSelfSignup = exports.createTestAccount = exports.resolveOrganization = exports.resolvePerson = exports.rejectInboundMessage = exports.approveInboundMessage = exports.syncPersonEcosystemIds = exports.stopOutreach = exports.secretsMatch = void 0;
exports.coachingWorkspace = exports.submitOwnRequest = exports.referralEmailCheck = exports.monitorPilot = exports.pilotAdmin = exports.trustCenter = exports.reviewIntroduction = exports.requestFounderApproval = exports.manageOutreach = exports.syncPersonEcosystems = exports.submitReferralForm = exports.getEmailLog = exports.recordOnboardingAcknowledgment = exports.managerConsentOverride = exports.consentEmailAction = exports.requestConsentAccess = exports.requestDataRemoval = exports.getMyNoticeHistory = exports.claimOrganization = exports.generatePartnerApiKey = exports.referralEmailAction = exports.unmergeRecords = exports.mergeRecords = exports.partnerLogActivity = exports.partnerListDestinations = exports.partnerListReferrals = exports.partnerUpdateReferral = exports.partnerCreateReferral = exports.partnerUpsertParticipation = exports.oidcLinkAccount = void 0;
const coaching_1 = require("./coaching");
const networks_1 = require("./networks");
const partnerSetup_1 = require("./partnerSetup");
const partnerRouting_1 = require("./partnerRouting");
const pilotAccess_1 = require("./pilotAccess");
const postmark_1 = require("./postmark");
const firestore_1 = require("firebase-admin/firestore");
const trust_1 = require("./trust");
const outreach_1 = require("./outreach");
const networkView_1 = require("./privacy/networkView");
const firestore_2 = require("firebase-functions/v2/firestore");
const crypto_1 = require("crypto");
// Constant-time secret comparison; hashing first equalizes lengths so
// timingSafeEqual never throws and length is not observable.
const secretsMatch = (provided, expected) => {
    if (!provided || !expected)
        return false;
    return (0, crypto_1.timingSafeEqual)((0, crypto_1.createHash)('sha256').update(provided).digest(), (0, crypto_1.createHash)('sha256').update(expected).digest());
};
exports.secretsMatch = secretsMatch;
const admin = __importStar(require("firebase-admin"));
const https_1 = require("firebase-functions/v2/https");
const firestore_3 = require("firebase-functions/v2/firestore");
const orgSignatures_1 = require("./agreements/orgSignatures");
const environment_1 = require("./apiKeys/environment");
const urlGuard_1 = require("./urlGuard");
const outreach_2 = require("./outreach");
var outreach_3 = require("./outreach");
Object.defineProperty(exports, "stopOutreach", { enumerable: true, get: function () { return outreach_3.stopOutreach; } });
const rateLimit_1 = require("./rateLimit");
const emailParsing_1 = require("./emailParsing");
admin.initializeApp();
const db = admin.firestore();
const setCors = (res) => {
    res.set('Access-Control-Allow-Origin', '*');
    res.set('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Nexus-API-Key, X-Bootstrap-Secret');
    res.set('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
};
const getRequiredEnv = (key) => {
    const value = process.env[key]?.trim();
    return value || null;
};
const getProjectId = () => {
    const directProjectId = getRequiredEnv('GCLOUD_PROJECT') || getRequiredEnv('GOOGLE_CLOUD_PROJECT');
    if (directProjectId) {
        return directProjectId;
    }
    const firebaseConfig = process.env.FIREBASE_CONFIG;
    if (!firebaseConfig) {
        return '';
    }
    try {
        const parsed = JSON.parse(firebaseConfig);
        return parsed.projectId || parsed.project_id || '';
    }
    catch {
        return '';
    }
};
// Projects that must never expose the local-only surface (seeding, test
// account creation, well-known demo API keys), regardless of environment
// configuration. Additional ids can be supplied via PROTECTED_PROJECT_IDS.
const PROTECTED_PROJECT_IDS = ['entrepreneurship-nexus'];
const isProtectedProject = (projectId) => {
    if (!projectId)
        return false;
    const extra = parseCsvEnv('PROTECTED_PROJECT_IDS');
    return [...PROTECTED_PROJECT_IDS, ...extra].includes(projectId);
};
const isLocalOnlyEnvironment = () => {
    if (process.env.FUNCTIONS_EMULATOR === 'true') {
        return true;
    }
    const projectId = getProjectId();
    // Hard stop: a stray ALLOW_LOCAL_ONLY_FUNCTIONS=true copied into a
    // production deployment would otherwise hand out accounts and seeded
    // API keys. Refuse it outright rather than trusting configuration.
    if (isProtectedProject(projectId)) {
        if (getRequiredEnv('ALLOW_LOCAL_ONLY_FUNCTIONS') === 'true') {
            console.error(`ALLOW_LOCAL_ONLY_FUNCTIONS=true was ignored: ${projectId} is a protected project.`);
        }
        return false;
    }
    const explicit = getRequiredEnv('ALLOW_LOCAL_ONLY_FUNCTIONS');
    if (explicit) {
        return explicit === 'true';
    }
    return projectId.includes('local');
};
const requireLocalOnlyEnvironment = (res) => {
    if (isLocalOnlyEnvironment()) {
        return true;
    }
    res.status(403).json({ error: 'This endpoint is only available in local or explicitly enabled environments' });
    return false;
};
const getAppBaseUrl = () => getRequiredEnv('APP_BASE_URL') || 'http://localhost:3000';
const getFunctionsBaseUrl = () => getRequiredEnv('FUNCTIONS_BASE_URL') || 'http://localhost:5001';
const parseCsvEnv = (key) => {
    const value = process.env[key];
    if (!value) {
        return [];
    }
    return value
        .split(',')
        .map((item) => item.trim().toLowerCase())
        .filter(Boolean);
};
const getEmailDomain = (email) => {
    const normalized = normalize(email);
    if (!normalized || !normalized.includes('@')) {
        return '';
    }
    return normalized.split('@')[1] || '';
};
const hasPlatformAdmin = async () => {
    const snapshot = await db.collection('people')
        .where('system_role', '==', 'platform_admin')
        .limit(1)
        .get();
    return !snapshot.empty;
};
const getBootstrapSecret = (req) => {
    const fromHeader = req.get('x-bootstrap-secret') || req.get('X-Bootstrap-Secret');
    const fromBody = req.body?.secret;
    return (fromHeader || fromBody || '').toString().trim();
};
const getBearerToken = (req) => {
    const header = req.get('authorization') || req.get('Authorization');
    if (!header || !header.startsWith('Bearer ')) {
        return null;
    }
    return header.slice('Bearer '.length).trim();
};
const validateApiKey = async (apiKey) => {
    if (!apiKey)
        return null;
    const incomingHash = (0, crypto_1.createHash)('sha256').update(apiKey).digest('hex');
    // Search for the key in the subcollections. 
    // collectionGroup('api_keys') allows searching across all organizations.
    const snapshot = await db.collectionGroup('api_keys')
        .where('hash', '==', incomingHash)
        .where('status', '==', 'active')
        .limit(1)
        .get();
    if (!snapshot.empty) {
        const keyDoc = snapshot.docs[0];
        const organizationId = keyDoc.ref.parent.parent?.id;
        if (organizationId) {
            return {
                organization_id: organizationId,
                key_id: keyDoc.id,
                label: keyDoc.get('label')
            };
        }
    }
    return null;
};
const requireAuthOrApiKey = async (req, res) => {
    const token = getBearerToken(req);
    const apiKey = req.get('X-Nexus-API-Key');
    if (token) {
        try {
            const decoded = await admin.auth().verifyIdToken(token);
            if (await (0, pilotAccess_1.staffPaused)(db, decoded.uid)) {
                res.status(403).json({ error: 'Organization suspended' });
                return null;
            }
            return { type: 'user', uid: decoded.uid };
        }
        catch {
            // Fall through to API key check
        }
    }
    if (apiKey) {
        const apiContext = await validateApiKey(apiKey);
        if (apiContext) {
            if (!await (0, pilotAccess_1.integrationAllowed)(db, apiContext.organization_id, res))
                return null;
            return { type: 'api_key', ...apiContext };
        }
    }
    res.status(401).json({ error: 'Authentication or valid API key required' });
    return null;
};
const requirePlatformAdmin = async (req, res) => {
    const token = getBearerToken(req);
    if (!token) {
        res.status(401).json({ error: 'Authentication required' });
        return null;
    }
    try {
        const decoded = await admin.auth().verifyIdToken(token);
        if (await (0, pilotAccess_1.staffPaused)(db, decoded.uid)) {
            res.status(403).json({ error: 'Organization suspended' });
            return null;
        }
        const person = await db.collection('people').doc(decoded.uid).get();
        if (!person.exists || person.get('system_role') !== 'platform_admin') {
            res.status(403).json({ error: 'Platform admin access required' });
            return null;
        }
        return {
            uid: decoded.uid,
            person,
        };
    }
    catch {
        res.status(401).json({ error: 'Invalid authentication token' });
        return null;
    }
};
const getActiveMembershipsForPerson = async (personId) => {
    const snapshot = await db.collection('person_memberships')
        .where('person_id', '==', personId)
        .where('status', '==', 'active')
        .get();
    return snapshot.docs.map((doc) => doc.data());
};
/**
 * Denormalizes the person's active ecosystem memberships onto their `people`
 * document as `ecosystem_ids`.
 *
 * Firestore security rules can `get()` a single document but cannot query a
 * collection, so tenancy rules on interactions/referrals/etc. have no way to
 * read `person_memberships`. This array is what those rules check. It is
 * derived state — `person_memberships` remains the source of truth — and is
 * kept in sync by the syncPersonEcosystems trigger below.
 */
const syncPersonEcosystemIds = async (personId) => {
    if (!personId)
        return [];
    const memberships = await getActiveMembershipsForPerson(personId);
    const ecosystemIds = [...new Set(memberships.map((m) => m.ecosystem_id).filter((id) => !!id))].sort();
    const personRef = db.collection('people').doc(personId);
    const personDoc = await personRef.get();
    if (!personDoc.exists)
        return ecosystemIds;
    // Always retain the person's primary ecosystem_id so a person who has a
    // person doc but no membership rows yet (self-signup mid-flight) is not
    // locked out of their own ecosystem.
    const primary = personDoc.get('ecosystem_id');
    const merged = [...new Set([...ecosystemIds, ...(primary ? [primary] : [])])].sort();
    const existing = personDoc.get('ecosystem_ids') || [];
    const unchanged = existing.length === merged.length && existing.every((id, i) => id === merged[i]);
    if (unchanged)
        return merged;
    await personRef.set({ ecosystem_ids: merged, updated_at: new Date().toISOString() }, { merge: true });
    return merged;
};
exports.syncPersonEcosystemIds = syncPersonEcosystemIds;
const hasInviteAuthority = (memberships, requestedRole, organizationId, ecosystemId) => {
    if (memberships.some((membership) => membership.system_role === 'platform_admin')) {
        return true;
    }
    if (memberships.some((membership) => membership.system_role === 'ecosystem_manager' &&
        membership.ecosystem_id === ecosystemId &&
        !['platform_admin'].includes(requestedRole))) {
        return true;
    }
    return memberships.some((membership) => membership.system_role === 'eso_admin' &&
        membership.organization_id === organizationId &&
        membership.ecosystem_id === ecosystemId &&
        ['eso_admin', 'eso_staff', 'eso_coach', 'entrepreneur'].includes(requestedRole));
};
const requireInviteManager = async (req, res, requestedRole, organizationId, ecosystemId) => {
    const token = getBearerToken(req);
    if (!token) {
        res.status(401).json({ error: 'Authentication required' });
        return null;
    }
    try {
        const decoded = await admin.auth().verifyIdToken(token);
        if (await (0, pilotAccess_1.staffPaused)(db, decoded.uid)) {
            res.status(403).json({ error: 'Organization suspended' });
            return null;
        }
        const person = await db.collection('people').doc(decoded.uid).get();
        if (!person.exists) {
            res.status(403).json({ error: 'No Nexus person record found' });
            return null;
        }
        const memberships = await getActiveMembershipsForPerson(decoded.uid);
        if (!hasInviteAuthority(memberships, requestedRole, organizationId, ecosystemId)) {
            res.status(403).json({ error: 'You do not have permission to manage this invite scope' });
            return null;
        }
        return {
            uid: decoded.uid,
            person,
            memberships,
        };
    }
    catch {
        res.status(401).json({ error: 'Invalid authentication token' });
        return null;
    }
};
const canManageParticipationForOrg = (memberships, ecosystemId, providerOrgId) => {
    if (memberships.some((membership) => membership.system_role === 'platform_admin')) {
        return true;
    }
    if (memberships.some((membership) => membership.system_role === 'ecosystem_manager' &&
        membership.ecosystem_id === ecosystemId)) {
        return true;
    }
    return memberships.some((membership) => membership.ecosystem_id === ecosystemId &&
        membership.organization_id === providerOrgId &&
        ['eso_admin', 'eso_staff', 'eso_coach'].includes(membership.system_role));
};
const requireParticipationManager = async (req, res, ecosystemId, providerOrgId) => {
    const authContext = await requireAuthOrApiKey(req, res);
    if (!authContext) {
        return null;
    }
    if (authContext.type === 'api_key') {
        if (authContext.organization_id !== providerOrgId) {
            res.status(403).json({ error: 'API key does not match provider organization' });
            return null;
        }
        return authContext;
    }
    const person = await db.collection('people').doc(authContext.uid).get();
    if (!person.exists) {
        res.status(403).json({ error: 'No Nexus person record found' });
        return null;
    }
    const memberships = await getActiveMembershipsForPerson(authContext.uid);
    if (!canManageParticipationForOrg(memberships, ecosystemId, providerOrgId)) {
        res.status(403).json({ error: 'Participation management access required for this provider organization' });
        return null;
    }
    return authContext;
};
const requireUserAuth = async (req, res) => {
    const token = getBearerToken(req);
    if (!token) {
        res.status(401).json({ error: 'Authentication required' });
        return null;
    }
    try {
        const decoded = await admin.auth().verifyIdToken(token);
        if (await (0, pilotAccess_1.staffPaused)(db, decoded.uid)) {
            res.status(403).json({ error: 'Organization suspended' });
            return null;
        }
        const person = await db.collection('people').doc(decoded.uid).get();
        if (!person.exists) {
            res.status(403).json({ error: 'No Nexus person record found' });
            return null;
        }
        const memberships = await getActiveMembershipsForPerson(decoded.uid);
        return { uid: decoded.uid, person, memberships };
    }
    catch {
        res.status(401).json({ error: 'Invalid authentication token' });
        return null;
    }
};
const sanitizeParticipation = (doc) => {
    const data = doc.data();
    return {
        id: data.id,
        ecosystem_id: data.ecosystem_id,
        name: data.name,
        provider_org_id: data.provider_org_id,
        participation_type: data.participation_type || 'service',
        recipient_org_id: data.recipient_org_id || null,
        recipient_person_id: data.recipient_person_id || null,
        start_date: data.start_date,
        end_date: data.end_date || null,
        status: data.status || 'active',
        description: data.description || '',
        source: data.source || null,
        created_at: data.created_at || null,
        updated_at: data.updated_at || null,
    };
};
const handlePreflight = (req, res) => {
    setCors(res);
    if (req.method === 'OPTIONS') {
        res.status(204).send('');
        return true;
    }
    return false;
};
const normalize = (value) => (value || '').trim().toLowerCase();
const parseAddressList = (value) => {
    if (!value) {
        return [];
    }
    const matches = value.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) || [];
    return Array.from(new Set(matches.map((item) => item.toLowerCase())));
};
const splitName = (fullName) => {
    const trimmed = (fullName || '').trim();
    if (!trimmed) {
        return { first_name: 'Unknown', last_name: 'Contact' };
    }
    const [first_name, ...rest] = trimmed.split(/\s+/);
    return {
        first_name,
        last_name: rest.join(' ') || 'Contact',
    };
};
const resolveReceivingOrganization = async (receivingOrgName, toEmails = []) => {
    if (receivingOrgName) {
        // Exact name match first
        const byName = await db.collection('organizations').where('name', '==', receivingOrgName).limit(1).get();
        if (!byName.empty)
            return byName.docs[0];
        // Case-insensitive fallback: search by lowercase name field if stored
        const byNameLower = await db.collection('organizations').where('name_lower', '==', receivingOrgName.toLowerCase()).limit(1).get();
        if (!byNameLower.empty)
            return byNameLower.docs[0];
        return null;
    }
    const domains = toEmails
        .map((email) => email.split('@')[1]?.toLowerCase())
        .filter((value) => Boolean(value));
    for (const domain of domains) {
        // Check organization_aliases first (explicit domain mappings)
        const byAlias = await db.collection('organization_aliases').where('domain', '==', domain).limit(1).get();
        if (!byAlias.empty) {
            const orgId = byAlias.docs[0].get('organization_id');
            if (orgId) {
                const organization = await db.collection('organizations').doc(orgId).get();
                if (organization.exists)
                    return organization;
            }
        }
        // Also check authorized_sender_domains — ESOs often receive on their own domain
        const bySenderDomain = await db.collection('authorized_sender_domains').where('domain', '==', domain).limit(1).get();
        if (!bySenderDomain.empty) {
            const orgId = bySenderDomain.docs[0].get('organization_id');
            if (orgId) {
                const organization = await db.collection('organizations').doc(orgId).get();
                if (organization.exists)
                    return organization;
            }
        }
    }
    return null;
};
/**
 * Minimal HTML → plain text conversion for footer parsing fallback.
 * Only used when text_body is absent (HTML-only emails).
 */
const stripHtmlForParsing = (html) => html
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>/gi, '\n')
    .replace(/<\/div>/gi, '\n')
    .replace(/<\/tr>/gi, '\n')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/<[^>]+>/g, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
const COMMON_EMAIL_DOMAINS = new Set([
    'gmail.com', 'yahoo.com', 'hotmail.com', 'outlook.com', 'aol.com',
    'icloud.com', 'me.com', 'mac.com', 'protonmail.com', 'proton.me',
    'comcast.net', 'verizon.net', 'att.net', 'cox.net', 'earthlink.net',
    'live.com', 'msn.com', 'ymail.com', 'mail.com', 'inbox.com',
    'zoho.com', 'fastmail.com', 'hey.com', 'pm.me',
]);
const isCommonEmailDomain = (domain) => COMMON_EMAIL_DOMAINS.has(domain.toLowerCase());
/**
 * Fetches a website's homepage and extracts basic metadata:
 * og:title > <title>, og:description > meta[description].
 * Returns null on any error (network, timeout, parse).
 */
const fetchWebsiteMetadata = async (domain) => {
    try {
        const response = await (0, urlGuard_1.fetchPublicUrl)(`https://${domain}`, {
            headers: { 'User-Agent': 'Entrepreneurship-Nexus-Bot/1.0' },
        }, { timeoutMs: 5000, httpsOnly: true });
        if (!response.ok)
            return null;
        const html = await (0, urlGuard_1.readTextCapped)(response, 2_000_000);
        const ogTitle = html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i)?.[1]
            || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:title["']/i)?.[1];
        const titleTag = html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1];
        const ogDesc = html.match(/<meta[^>]+property=["']og:description["'][^>]+content=["']([^"']+)["']/i)?.[1]
            || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:description["']/i)?.[1];
        const metaDesc = html.match(/<meta[^>]+name=["']description["'][^>]+content=["']([^"']+)["']/i)?.[1]
            || html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+name=["']description["']/i)?.[1];
        // Strip common page title separators: "Company | Tagline" → "Company"
        const rawTitle = (ogTitle || titleTag)?.trim();
        const name = rawTitle ? rawTitle.replace(/\s+[|–—]\s+.*$/, '').trim().slice(0, 100) : undefined;
        const description = (ogDesc || metaDesc)?.trim().slice(0, 500);
        return (name || description) ? { name, description } : null;
    }
    catch {
        return null;
    }
};
/**
 * Creates a draft organization from an email domain.
 * Skips common consumer domains (gmail, yahoo, etc.).
 * Attempts to pull name/description from the domain's website.
 */
// Ordered from least to most advanced — used to pick the "highest" when multiple stages are checked.
const VENTURE_STAGE_ORDER = ['idea', 'prototype', 'early_revenue', 'sustaining', 'multi_person', 'established'];
const highestVentureStage = (stages) => {
    let best = -1;
    for (const s of stages) {
        const idx = VENTURE_STAGE_ORDER.indexOf(s);
        if (idx > best)
            best = idx;
    }
    return best >= 0 ? VENTURE_STAGE_ORDER[best] : undefined;
};
const upsertDraftOrganizationFromDomain = async (domain, ecosystemId) => {
    if (isCommonEmailDomain(domain))
        return null;
    // Check if any org already claims this domain
    const [byAlias, bySenderDomain] = await Promise.all([
        db.collection('organization_aliases').where('domain', '==', domain).limit(1).get(),
        db.collection('authorized_sender_domains').where('domain', '==', domain).limit(1).get(),
    ]);
    if (!byAlias.empty) {
        const orgId = byAlias.docs[0].get('organization_id');
        if (orgId) {
            const org = await db.collection('organizations').doc(orgId).get();
            if (org.exists)
                return { doc: org, created: false };
        }
    }
    if (!bySenderDomain.empty) {
        const orgId = bySenderDomain.docs[0].get('organization_id');
        if (orgId) {
            const org = await db.collection('organizations').doc(orgId).get();
            if (org.exists)
                return { doc: org, created: false };
        }
    }
    const meta = await fetchWebsiteMetadata(domain);
    const orgName = meta?.name || domain;
    // Check if an org with this name already exists
    const byName = await db.collection('organizations').where('name', '==', orgName).limit(1).get();
    if (!byName.empty)
        return { doc: byName.docs[0], created: false };
    const docRef = db.collection('organizations').doc();
    const now = new Date().toISOString();
    await docRef.set({
        id: docRef.id,
        name: orgName,
        description: meta?.description || `Draft organization created from inbound email (domain: ${domain}).`,
        website: `https://${domain}`,
        tax_status: 'other',
        roles: ['startup'],
        managed_by_ids: [],
        operational_visibility: 'restricted',
        authorized_eso_ids: [],
        ecosystem_ids: ecosystemId ? [ecosystemId] : [],
        version: 1,
        status: 'draft',
        created_at: now,
        updated_at: now,
    });
    return { doc: await docRef.get(), created: true };
};
const upsertDraftOrganization = async (ventureName, ecosystemId) => {
    if (!ventureName) {
        return null;
    }
    const exact = await db.collection('organizations').where('name', '==', ventureName).limit(1).get();
    if (!exact.empty) {
        return {
            doc: exact.docs[0],
            created: false,
        };
    }
    const docRef = db.collection('organizations').doc();
    const now = new Date().toISOString();
    await docRef.set({
        id: docRef.id,
        name: ventureName,
        description: 'Draft organization created from inbound introduction.',
        tax_status: 'other',
        roles: ['startup'],
        managed_by_ids: [],
        operational_visibility: 'restricted',
        authorized_eso_ids: [],
        ecosystem_ids: ecosystemId ? [ecosystemId] : [],
        version: 1,
        status: 'draft',
        created_at: now,
        updated_at: now,
    });
    return {
        doc: await docRef.get(),
        created: true,
    };
};
const upsertDraftPerson = async (candidateEmail, candidateName, organizationId, ecosystemId, options) => {
    const normalizedEmail = candidateEmail.toLowerCase();
    // Check primary email first, then secondary_emails array
    const [primaryMatch, secondaryMatch] = await Promise.all([
        db.collection('people').where('email', '==', normalizedEmail).limit(1).get(),
        db.collection('people').where('secondary_emails', 'array-contains', normalizedEmail).limit(1).get(),
    ]);
    const existing = !primaryMatch.empty ? primaryMatch : (!secondaryMatch.empty ? secondaryMatch : null);
    if (existing && !existing.empty) {
        return existing.docs[0];
    }
    const docRef = db.collection('people').doc();
    const names = splitName(candidateName);
    const now = new Date().toISOString();
    await docRef.set({
        id: docRef.id,
        auth_uid: null,
        first_name: names.first_name,
        last_name: names.last_name,
        email: normalizedEmail,
        role: '',
        system_role: 'entrepreneur',
        primary_organization_id: options?.autoLinkOrganization ? (organizationId || '') : '',
        ecosystem_id: ecosystemId || '',
        status: 'draft',
        created_at: now,
        updated_at: now,
    });
    await db.collection('network_profiles').doc(docRef.id).set({
        person_id: docRef.id,
        display_name: `${names.first_name} ${names.last_name}`.trim(),
        venture_name: null,
        ecosystem_ids: ecosystemId ? [ecosystemId] : [],
        directory_listed_ecosystems: [],
        detail_sharing_ecosystems: [],
        terms_accepted_ecosystems: [],
        consent_updated_at: now,
    });
    return docRef.get();
};
const sendNotice = async (type, toEmail, payload, options) => {
    const normalizedEmail = normalize(toEmail);
    if (!normalizedEmail)
        return null;
    const dedupeKey = options?.dedupeKey || null;
    if (dedupeKey) {
        const existing = await db.collection('notice_queue')
            .where('type', '==', type)
            .where('to_email', '==', normalizedEmail)
            .where('dedupe_key', '==', dedupeKey)
            .limit(1)
            .get();
        if (!existing.empty)
            return existing.docs[0];
    }
    const now = new Date().toISOString();
    const docRef = db.collection('notice_queue').doc();
    const notice = {
        id: docRef.id,
        type,
        person_id: options?.personId || null,
        to_email: normalizedEmail,
        payload,
        dedupe_key: dedupeKey,
        created_at: now,
    };
    try {
        const sendResult = await sendPostmarkEmail(notice);
        await docRef.set({
            ...notice,
            status: sendResult.status,
            sent_at: sendResult.status === 'sent' ? now : null,
            provider: 'postmark',
            provider_message_id: sendResult.MessageID || null,
        });
    }
    catch (err) {
        await docRef.set({
            ...notice,
            status: 'failed',
            failed_at: now,
            last_error: err?.message || 'Postmark send failed',
        });
    }
    return docRef.get();
};
// Legacy alias used by referral follow-up path
const enqueueNotice = async (personId, email, payload) => {
    await sendNotice('referral_follow_up', email, payload, { personId });
};
const enqueueTypedNotice = sendNotice;
const getEcosystemName = async (ecosystemId) => {
    if (!ecosystemId)
        return null;
    const doc = await db.collection('ecosystems').doc(ecosystemId).get();
    return doc.exists ? (doc.get('name') || null) : null;
};
const getReferralManageUrl = (ecosystemId) => {
    const baseUrl = getAppBaseUrl();
    if (!ecosystemId) {
        return `${baseUrl}?view=referrals`;
    }
    return `${baseUrl}?view=referrals&eco=${encodeURIComponent(ecosystemId)}`;
};
const generateReferralActionToken = async (referralId, action, ecosystemId) => {
    const token = (0, crypto_1.randomBytes)(32).toString('hex');
    const now = new Date();
    const expires = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000); // 7 days
    await db.collection('referral_action_tokens').doc(token).set({
        referral_id: referralId,
        action,
        ecosystem_id: ecosystemId,
        created_at: now.toISOString(),
        expires_at: expires.toISOString(),
        used_at: null,
    });
    return token;
};
const getReferralActionUrl = (token) => `${getFunctionsBaseUrl()}/referralEmailAction?token=${token}`;
const getInboundIntakeUrl = (ecosystemId) => {
    const baseUrl = getAppBaseUrl();
    if (!ecosystemId) {
        return `${baseUrl}?view=inbound_intake`;
    }
    return `${baseUrl}?view=inbound_intake&eco=${encodeURIComponent(ecosystemId)}`;
};
// When no route is configured, look up sender domain across ALL ecosystems to auto-route the message.
const findAuthorizedSenderDomainAnyEcosystem = async (fromEmail) => {
    const domain = getEmailDomain(fromEmail);
    if (!domain) {
        return { match: null, domain };
    }
    const snapshot = await db.collection('authorized_sender_domains')
        .where('domain', '==', domain)
        .where('is_active', '==', true)
        .limit(1)
        .get();
    if (!snapshot.empty) {
        return { match: snapshot.docs[0].data(), domain };
    }
    return { match: null, domain };
};
const findAuthorizedSenderDomain = async (ecosystemId, fromEmail, fallbackDomains = []) => {
    const domain = getEmailDomain(fromEmail);
    if (!ecosystemId || !domain) {
        return { match: null, domain };
    }
    const snapshot = await db.collection('authorized_sender_domains')
        .where('ecosystem_id', '==', ecosystemId)
        .where('domain', '==', domain)
        .where('is_active', '==', true)
        .limit(1)
        .get();
    if (!snapshot.empty) {
        return {
            domain,
            match: snapshot.docs[0].data(),
        };
    }
    if (fallbackDomains.includes(domain)) {
        return {
            domain,
            match: {
                id: `route_fallback_${domain}`,
                ecosystem_id: ecosystemId,
                organization_id: '',
                domain,
                is_active: true,
                access_policy: 'approved',
                allow_sender_affiliation: true,
                allow_auto_acknowledgement: true,
                allow_invite_prompt: true,
            },
        };
    }
    return { match: null, domain };
};
const queueSenderReferralNotice = async (args) => {
    const senderEmail = normalize(args.senderEmail);
    if (!senderEmail) {
        return;
    }
    const domainPolicy = args.senderDomainMatch?.access_policy
        || (args.senderDomainMatch ? 'approved' : 'request_access');
    if (domainPolicy === 'blocked') {
        return;
    }
    const existingPerson = await findExistingPersonByEmail(senderEmail);
    const referringOrgName = args.referringOrgId
        ? (await db.collection('organizations').doc(args.referringOrgId).get()).get('name') || null
        : null;
    const commonPayload = {
        referral_id: args.referralId,
        inbound_message_id: args.inboundMessageId,
        ecosystem_id: args.ecosystemId || null,
        ecosystem_name: args.ecosystemName || null,
        receiving_org_name: args.receivingOrgName || null,
        referring_org_name: referringOrgName,
        subject_name: args.subjectName || null,
        sender_domain: args.senderDomainMatch?.domain || getEmailDomain(senderEmail),
        manage_url: getReferralManageUrl(args.ecosystemId),
        intake_url: getInboundIntakeUrl(args.ecosystemId),
        request_access_url: `${getAppBaseUrl()}${args.ecosystemId ? `?eco=${encodeURIComponent(args.ecosystemId)}` : ''}`,
        subject: args.subject || '',
    };
    if (domainPolicy === 'approved' && existingPerson && args.senderDomainMatch?.allow_auto_acknowledgement !== false) {
        await enqueueTypedNotice('sender_referral_receipt', senderEmail, commonPayload, {
            personId: existingPerson.id,
            dedupeKey: `${args.referralId}:sender-receipt:${senderEmail}`,
        });
        return;
    }
    if (domainPolicy === 'approved' && args.senderDomainMatch?.allow_invite_prompt !== false) {
        await enqueueTypedNotice('sender_domain_claim', senderEmail, commonPayload, {
            dedupeKey: `${args.referralId}:sender-claim:${senderEmail}`,
        });
        return;
    }
    if (domainPolicy === 'invite_only') {
        await enqueueTypedNotice('sender_invite_required', senderEmail, commonPayload, {
            dedupeKey: `${args.referralId}:sender-invite:${senderEmail}`,
        });
        return;
    }
    await enqueueTypedNotice('sender_access_request', senderEmail, commonPayload, {
        personId: existingPerson?.id || null,
        dedupeKey: `${args.referralId}:sender-access:${senderEmail}`,
    });
};
const logAudit = async (action, actorId, details) => {
    const docRef = db.collection('audit_logs').doc();
    await docRef.set({
        id: docRef.id,
        action,
        actor_person_id: actorId,
        details,
        created_at: new Date().toISOString(),
    });
};
const generateInviteToken = () => (0, crypto_1.randomBytes)(24).toString('hex');
const hashInviteToken = (token) => (0, crypto_1.createHash)('sha256').update(token).digest('hex');
const humanizeRole = (role) => {
    const labels = {
        platform_admin: 'Platform Admin',
        ecosystem_manager: 'Ecosystem Manager',
        eso_admin: 'ESO Admin',
        eso_staff: 'ESO Staff',
        eso_coach: 'Coach',
        entrepreneur: 'Entrepreneur',
    };
    return labels[role] || role.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
};
const isExpired = (isoDate) => {
    if (!isoDate) {
        return false;
    }
    return new Date(isoDate).getTime() <= Date.now();
};
const findExistingPersonByEmail = async (email) => {
    const [primarySnap, secondarySnap] = await Promise.all([
        db.collection('people').where('email', '==', email).limit(1).get(),
        db.collection('people').where('secondary_emails', 'array-contains', email).limit(1).get(),
    ]);
    if (!primarySnap.empty)
        return primarySnap.docs[0];
    if (!secondarySnap.empty)
        return secondarySnap.docs[0];
    return null;
};
const resolveInviteScope = async (organizationId, requestedEcosystemId) => {
    const organizationDoc = await db.collection('organizations').doc(organizationId).get();
    if (!organizationDoc.exists) {
        throw new Error('Organization not found');
    }
    const ecosystemIds = (organizationDoc.get('ecosystem_ids') || []);
    if (!ecosystemIds.length) {
        throw new Error('Organization is not assigned to any ecosystem');
    }
    if (requestedEcosystemId) {
        if (!ecosystemIds.includes(requestedEcosystemId)) {
            throw new Error('Organization is not part of the requested ecosystem');
        }
        return {
            organization: organizationDoc,
            ecosystemId: requestedEcosystemId,
        };
    }
    return {
        organization: organizationDoc,
        ecosystemId: ecosystemIds[0],
    };
};
const findInviteByToken = async (token) => {
    const hashedToken = hashInviteToken(token);
    let snapshot = await db.collection('invites').where('token_hash', '==', hashedToken).limit(1).get();
    if (!snapshot.empty) {
        return snapshot.docs[0];
    }
    // Backward-compatible lookup for older local invites created before token hashing.
    snapshot = await db.collection('invites').where('token', '==', token).limit(1).get();
    return snapshot.empty ? null : snapshot.docs[0];
};
// ---------------------------------------------------------------------------
// Email layout helpers
// ---------------------------------------------------------------------------
const emailWrap = (content, ecosystemName) => {
    const brand = ecosystemName || 'Entrepreneurship Nexus';
    const nexusUrl = getAppBaseUrl();
    return `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>
<body style="margin:0;padding:0;background:#f4f4f5;font-family:Arial,sans-serif;color:#1a1a2e;">
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f4f4f5;padding:32px 0;">
    <tr><td align="center">
      <table width="560" cellpadding="0" cellspacing="0" style="background:#ffffff;border-radius:8px;overflow:hidden;box-shadow:0 1px 4px rgba(0,0,0,0.08);">
        <tr>
          <td style="background:#1a1a2e;padding:20px 32px;">
            <span style="color:#ffffff;font-size:18px;font-weight:bold;letter-spacing:0.5px;">${brand}</span>
          </td>
        </tr>
        <tr>
          <td style="padding:32px;">
            ${content}
          </td>
        </tr>
        <tr>
          <td style="background:#f4f4f5;padding:16px 32px;text-align:center;font-size:12px;color:#6b7280;">
            Powered by <a href="${nexusUrl}" style="color:#6b7280;">Entrepreneurship Nexus</a>
          </td>
        </tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
};
const ctaButton = (label, url) => `<p style="margin:24px 0 0;">
    <a href="${url}" style="display:inline-block;background:#1a1a2e;color:#ffffff;text-decoration:none;padding:12px 24px;border-radius:6px;font-size:15px;font-weight:bold;">${label}</a>
  </p>`;
const secondaryButton = (label, url) => `<a href="${url}" style="display:inline-block;background:#ffffff;color:#1a1a2e;text-decoration:none;padding:10px 20px;border-radius:6px;font-size:14px;font-weight:bold;border:2px solid #1a1a2e;margin-right:8px;">${label}</a>`;
const emailP = (text) => `<p style="margin:0 0 16px;font-size:15px;line-height:1.6;color:#1a1a2e;">${text}</p>`;
const emailH2 = (text) => `<h2 style="margin:0 0 20px;font-size:20px;font-weight:bold;color:#1a1a2e;">${text}</h2>`;
const detailBox = (rows) => `
  <table width="100%" cellpadding="0" cellspacing="0" style="background:#f9fafb;border-radius:6px;padding:0;margin:20px 0;">
    ${rows.map(([label, value]) => `
      <tr>
        <td style="padding:8px 16px;font-size:13px;color:#6b7280;white-space:nowrap;vertical-align:top;">${label}</td>
        <td style="padding:8px 16px;font-size:14px;color:#1a1a2e;vertical-align:top;">${value}</td>
      </tr>`).join('')}
  </table>`;
// ---------------------------------------------------------------------------
// Notice renderer
// ---------------------------------------------------------------------------
const renderNoticeContent = (notice) => {
    const ecosystemName = notice.payload?.ecosystem_name || null;
    const wrap = (content) => emailWrap(content, ecosystemName);
    if (notice.type === 'agreement_reminder') {
        const url = notice.payload.invite_url;
        const text = 'Sign in with your existing organization account to review the current network agreements. Only an authorized representative should sign. Contact is limited to requested help. Marketing is prohibited.';
        return { subject: 'Review your organization’s Nexus agreements', textBody: text + '\n' + url,
            htmlBody: wrap(emailP(text) + ctaButton('Review agreements', url)) };
    }
    if (notice.type === 'access_invite') {
        const inviteUrl = notice.payload?.invite_url || getAppBaseUrl();
        const invitedRole = humanizeRole(notice.payload?.invited_role || 'member');
        const guidance = notice.payload?.invited_role === 'eso_admin'
            ? 'After accepting, review your organization’s agreements in Join Network. Only an authorized representative should sign. Outreach is limited to requested help. Marketing is prohibited.' : '';
        return {
            subject: 'You have been invited to Entrepreneurship Nexus',
            textBody: [
                'Hello,',
                '',
                `You have been invited to Entrepreneurship Nexus as ${invitedRole}.`,
                `Use this link to accept your invite: ${inviteUrl}`,
                '',
                guidance,
                'If you already have an account, sign in with the invited email address before accepting.',
                '',
                'Thank you,',
                'Entrepreneurship Nexus',
            ].join('\n'),
            htmlBody: wrap([
                emailH2('You\'ve been invited'),
                emailP(`You have been invited to join <strong>Entrepreneurship Nexus</strong> as a <strong>${invitedRole}</strong>.`),
                emailP('Entrepreneurship Nexus connects entrepreneurs with the right resources, coaches, and organizations in your ecosystem.'),
                guidance ? emailP(guidance) : '',
                emailP('If you already have an account, sign in with this email address before accepting.'),
                ctaButton('Accept Invitation', inviteUrl),
            ].join('')),
        };
    }
    if (notice.type === 'introduction_request') {
        const url = notice.payload.url;
        const message = 'A partner has requested an introduction. Review the details within seven days. You can decline or ignore this request.';
        return { subject: 'Review a Nexus introduction', textBody: message + '\n' + url,
            htmlBody: wrap(emailP(message) + ctaButton('Review introduction', url)) };
    }
    if (notice.type === 'referral_follow_up') {
        const receivingOrgName = notice.payload?.receiving_org_name || 'a partner organization';
        const referringOrgName = notice.payload?.referring_org_name || null;
        const networkName = ecosystemName || 'the network';
        const appUrl = getAppBaseUrl();
        const introLine = referringOrgName
            ? `<strong>${referringOrgName}</strong> has introduced you to <strong>${receivingOrgName}</strong>.`
            : `You have been referred to <strong>${receivingOrgName}</strong> through ${networkName}.`;
        const introLineText = referringOrgName
            ? `${referringOrgName} has introduced you to ${receivingOrgName}.`
            : `You have been referred to ${receivingOrgName} through ${networkName}.`;
        return {
            subject: `${referringOrgName ? `${referringOrgName} introduced you to` : 'You\'ve been referred to'} ${receivingOrgName}`,
            textBody: [
                'Hello,',
                '',
                introLineText,
                '',
                'You can create a free account to track the status of your referral and stay informed as things move forward.',
                '',
                `Get started: ${appUrl}`,
                '',
            ].join('\n'),
            htmlBody: wrap([
                emailH2(`You've been referred to ${receivingOrgName}`),
                emailP(introLine),
                emailP('Create a free account to track the status of your referral and stay informed as things move forward.'),
                ctaButton('Track Your Referral', appUrl),
                emailP('<span style="font-size:13px;color:#6b7280;">If you already have an account, sign in with this email address.</span>'),
            ].join('')),
        };
    }
    if (notice.type === 'referral_new_intake') {
        const subjectName = notice.payload?.subject_name || 'a new contact';
        const referringOrgName = notice.payload?.referring_org_name || 'a partner organization';
        const ventureName = notice.payload?.venture_name || null;
        const supportNeeds = notice.payload?.support_needs || [];
        const ventureStage = notice.payload?.venture_stage || null;
        const referralNotes = notice.payload?.referral_notes || '';
        const manageUrl = notice.payload?.manage_url || getReferralManageUrl(notice.payload?.ecosystem_id);
        const acceptToken = notice.payload?.accept_token || null;
        const completeToken = notice.payload?.complete_token || null;
        const acceptUrl = acceptToken ? getReferralActionUrl(acceptToken) : null;
        const completeUrl = completeToken ? getReferralActionUrl(completeToken) : null;
        const detailRows = [
            ['Referred by', referringOrgName],
        ];
        if (ventureName)
            detailRows.push(['Venture', ventureName]);
        if (ventureStage)
            detailRows.push(['Stage', ventureStage.replace(/_/g, ' ')]);
        if (supportNeeds.length)
            detailRows.push(['Support needed', supportNeeds.map((n) => n.replace(/_/g, ' ')).join(', ')]);
        const textLines = [
            `Hello,`,
            '',
            `${referringOrgName} has referred ${subjectName}${ventureName ? ` (${ventureName})` : ''} to your organization.`,
            '',
            referralNotes ? `Introduction notes:\n${referralNotes}` : '',
            supportNeeds.length ? `Support needs: ${supportNeeds.join(', ')}` : '',
            ventureStage ? `Venture stage: ${ventureStage}` : '',
            '',
            'This referral has been logged in Entrepreneurship Nexus. You can sign in to review it, assign it to a team member, and update its status.',
            acceptUrl ? `Accept this referral directly: ${acceptUrl}` : '',
            completeUrl ? `Mark as complete directly: ${completeUrl}` : '',
            '',
            `Open referral: ${manageUrl}`,
            '',
            'Thank you,',
            'Entrepreneurship Nexus',
        ].filter(Boolean);
        return {
            subject: `New referral: ${subjectName}${ventureName ? ` — ${ventureName}` : ''} via ${referringOrgName}`,
            textBody: textLines.join('\n'),
            htmlBody: wrap([
                emailH2('New referral received'),
                emailP(`<strong>${referringOrgName}</strong> has referred <strong>${subjectName}</strong>${ventureName ? ` of <strong>${ventureName}</strong>` : ''} to your organization.`),
                detailBox(detailRows),
                referralNotes ? [
                    `<p style="margin:0 0 8px;font-size:13px;font-weight:bold;color:#6b7280;text-transform:uppercase;letter-spacing:0.5px;">Introduction notes</p>`,
                    `<p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#1a1a2e;background:#f9fafb;border-left:3px solid #1a1a2e;padding:12px 16px;border-radius:0 4px 4px 0;">${referralNotes.replace(/\n/g, '<br>')}</p>`,
                ].join('') : '',
                emailP('This referral is tracked in Entrepreneurship Nexus. Sign in to assign it to a team member, review the full profile, and update the status as your work progresses.'),
                ctaButton('Review Referral', manageUrl),
                (acceptUrl || completeUrl) ? `
          <p style="margin:16px 0 0;">
            ${acceptUrl ? secondaryButton('Accept Referral', acceptUrl) : ''}
            ${completeUrl ? secondaryButton('Mark as Complete', completeUrl) : ''}
          </p>
          <p style="margin:8px 0 0;font-size:12px;color:#9ca3af;">These one-click buttons work for 7 days and can only be used once.</p>
        ` : '',
                emailP('<span style="font-size:13px;color:#6b7280;">Don\'t have an account? Your organization administrator can invite you, or contact us to get set up.</span>'),
            ].join('')),
        };
    }
    if (notice.type === 'sender_referral_receipt') {
        const receivingOrgName = notice.payload?.receiving_org_name || 'a partner organization';
        const subjectName = notice.payload?.subject_name || null;
        const manageUrl = notice.payload?.manage_url || getReferralManageUrl(notice.payload?.ecosystem_id);
        const introLine = subjectName
            ? `Your referral for <strong>${subjectName}</strong> to <strong>${receivingOrgName}</strong> has been logged.`
            : `Your referral to <strong>${receivingOrgName}</strong> has been logged in Entrepreneurship Nexus.`;
        return {
            subject: subjectName
                ? `Referral logged: ${subjectName} → ${receivingOrgName}`
                : `Your referral to ${receivingOrgName} is now in Entrepreneurship Nexus`,
            textBody: [
                'Hello,',
                '',
                subjectName
                    ? `Your referral for ${subjectName} to ${receivingOrgName} has been logged in Entrepreneurship Nexus.`
                    : `Your referral to ${receivingOrgName} has been logged in Entrepreneurship Nexus.`,
                'You can sign in to track its status, add notes, and mark the work complete when it wraps up.',
                '',
                `Open referral workspace: ${manageUrl}`,
                '',
                'Thank you,',
                'Entrepreneurship Nexus',
            ].join('\n'),
            htmlBody: wrap([
                emailH2('Referral logged'),
                emailP(introLine),
                emailP('Sign in to track its status, add notes, and mark the work complete when it wraps up.'),
                ctaButton('Open Referral Workspace', manageUrl),
            ].join('')),
        };
    }
    if (notice.type === 'referral_sender_reminder' || notice.type === 'referral_sender_follow_up') {
        const isFollowUp = notice.type === 'referral_sender_follow_up';
        const receivingOrgName = notice.payload?.receiving_org_name || 'your organization';
        const referringOrgName = notice.payload?.referring_org_name || 'a partner organization';
        const subjectLabel = notice.payload?.subject_label || 'this referral';
        const manageUrl = notice.payload?.manage_url || getReferralManageUrl(notice.payload?.ecosystem_id);
        const senderName = notice.payload?.sender_name || 'A colleague';
        const customMessage = notice.payload?.custom_message || '';
        const defaultBody = isFollowUp
            ? 'Additional details have been added for your team.'
            : 'When you have a moment, please review it in Entrepreneurship Nexus and accept it if it is a fit.';
        return {
            subject: isFollowUp
                ? `Follow-up on referral: ${subjectLabel}`
                : `Reminder: referral for ${subjectLabel} is pending`,
            textBody: [
                `Hello ${receivingOrgName},`,
                '',
                isFollowUp
                    ? `${senderName} from ${referringOrgName} shared a follow-up on the referral for ${subjectLabel}.`
                    : `${senderName} from ${referringOrgName} is checking in on the referral for ${subjectLabel}.`,
                customMessage || defaultBody,
                '',
                `Open referral workspace: ${manageUrl}`,
                '',
                'Thank you,',
                'Entrepreneurship Nexus',
            ].join('\n'),
            htmlBody: wrap([
                emailH2(isFollowUp ? 'Referral follow-up' : 'Referral reminder'),
                emailP(isFollowUp
                    ? `<strong>${senderName}</strong> from <strong>${referringOrgName}</strong> shared a follow-up on the referral for <strong>${subjectLabel}</strong>.`
                    : `<strong>${senderName}</strong> from <strong>${referringOrgName}</strong> is checking in on the referral for <strong>${subjectLabel}</strong>.`),
                emailP(customMessage || defaultBody),
                ctaButton('Open Referral Workspace', manageUrl),
            ].join('')),
        };
    }
    if (notice.type === 'referral_decision_update') {
        const decision = notice.payload?.decision === 'declined' ? 'declined' : 'accepted';
        const recipientKind = notice.payload?.recipient_kind === 'introducer' ? 'introducer' : 'entrepreneur';
        const receivingOrgName = notice.payload?.receiving_org_name || 'the receiving organization';
        const referringOrgName = notice.payload?.referring_org_name || 'the introducing organization';
        const subjectLabel = notice.payload?.subject_label || 'this referral';
        const sharedNote = notice.payload?.shared_note || '';
        const actionMessage = notice.payload?.action_message || '';
        const customSubject = notice.payload?.custom_subject || '';
        const manageUrl = notice.payload?.manage_url || getReferralManageUrl(notice.payload?.ecosystem_id);
        if (decision === 'accepted') {
            const defaultHeadline = recipientKind === 'entrepreneur'
                ? `${receivingOrgName} accepted your referral`
                : `${receivingOrgName} accepted the referral for ${subjectLabel}`;
            const headline = customSubject || defaultHeadline;
            const bodyLine = recipientKind === 'entrepreneur'
                ? `<strong>${receivingOrgName}</strong> has accepted the referral connected to you and will be following up.`
                : `<strong>${receivingOrgName}</strong> accepted the referral that <strong>${referringOrgName}</strong> sent for <strong>${subjectLabel}</strong>.`;
            return {
                subject: headline,
                textBody: [
                    'Hello,',
                    '',
                    recipientKind === 'entrepreneur'
                        ? `${receivingOrgName} accepted the referral connected to you and will be following up.`
                        : `${receivingOrgName} accepted the referral that ${referringOrgName} sent for ${subjectLabel}.`,
                    sharedNote ? `Shared note: ${sharedNote}` : '',
                    actionMessage || '',
                    '',
                    `Referral workspace: ${manageUrl}`,
                    '',
                    'Thank you,',
                    'Entrepreneurship Nexus',
                ].filter(Boolean).join('\n'),
                htmlBody: wrap([
                    emailH2(headline),
                    emailP(bodyLine),
                    sharedNote ? emailP(`<strong>Note from ${receivingOrgName}:</strong> ${sharedNote}`) : '',
                    actionMessage ? emailP(actionMessage) : '',
                    ctaButton('View Referral', manageUrl),
                ].join('')),
            };
        }
        const headline = recipientKind === 'entrepreneur'
            ? `${receivingOrgName} is unable to take this referral`
            : `${receivingOrgName} declined the referral for ${subjectLabel}`;
        const bodyLine = recipientKind === 'entrepreneur'
            ? `<strong>${receivingOrgName}</strong> is not able to take on this referral at this time.`
            : `<strong>${receivingOrgName}</strong> declined the referral that <strong>${referringOrgName}</strong> sent for <strong>${subjectLabel}</strong>.`;
        return {
            subject: headline,
            textBody: [
                'Hello,',
                '',
                recipientKind === 'entrepreneur'
                    ? `${receivingOrgName} is not able to take on this referral at this time.`
                    : `${receivingOrgName} declined the referral that ${referringOrgName} sent for ${subjectLabel}.`,
                sharedNote ? `Reason shared: ${sharedNote}` : '',
                '',
                `Referral workspace: ${manageUrl}`,
                '',
                'Thank you,',
                'Entrepreneurship Nexus',
            ].filter(Boolean).join('\n'),
            htmlBody: wrap([
                emailH2(headline),
                emailP(bodyLine),
                sharedNote ? emailP(`<strong>Reason shared:</strong> ${sharedNote}`) : '',
                ctaButton('View Referral', manageUrl),
            ].join('')),
        };
    }
    if (notice.type === 'sender_domain_claim') {
        const receivingOrgName = notice.payload?.receiving_org_name || 'a partner organization';
        const manageUrl = notice.payload?.manage_url || getReferralManageUrl(notice.payload?.ecosystem_id);
        const senderDomain = notice.payload?.sender_domain || 'your organization email domain';
        return {
            subject: 'Your referral is in Entrepreneurship Nexus — sign in to manage it',
            textBody: [
                'Hello,',
                '',
                `We logged a referral for ${receivingOrgName} from ${senderDomain}.`,
                'Your organization\'s email domain is approved for this ecosystem.',
                'Sign in to Entrepreneurship Nexus with this email address to manage the referral, track its status, and add notes.',
                '',
                `Sign in here: ${manageUrl}`,
                '',
                'Thank you,',
                'Entrepreneurship Nexus',
            ].join('\n'),
            htmlBody: wrap([
                emailH2('Referral logged — claim it in Nexus'),
                emailP(`We logged a referral for <strong>${receivingOrgName}</strong> that came from <strong>${senderDomain}</strong>.`),
                emailP('Your organization\'s email domain is approved for this ecosystem. Sign in to Entrepreneurship Nexus with this email address to manage the referral, track its status, and add notes.'),
                ctaButton('Sign In & Review Referral', manageUrl),
                emailP('<span style="font-size:13px;color:#6b7280;">New to Nexus? Use the sign-in page to create an account — your domain is already approved.</span>'),
            ].join('')),
        };
    }
    if (notice.type === 'sender_access_request') {
        const receivingOrgName = notice.payload?.receiving_org_name || 'a partner organization';
        const requestAccessUrl = notice.payload?.request_access_url || getAppBaseUrl();
        return {
            subject: 'We received your referral — request access to track it',
            textBody: [
                'Hello,',
                '',
                `We received your referral for ${receivingOrgName} and it has been logged in Entrepreneurship Nexus.`,
                'To manage referrals and track outcomes, sign in to Nexus and request access for your organization.',
                'If your organization already uses Nexus, an existing administrator can invite you directly.',
                '',
                `Open Entrepreneurship Nexus: ${requestAccessUrl}`,
                '',
                'Thank you,',
                'Entrepreneurship Nexus',
            ].join('\n'),
            htmlBody: wrap([
                emailH2('Referral received'),
                emailP(`Your referral for <strong>${receivingOrgName}</strong> has been logged in Entrepreneurship Nexus.`),
                emailP('To manage referrals and track outcomes directly in Nexus, sign in and request access for your organization. If your organization is already on Nexus, an administrator can invite you directly.'),
                ctaButton('Request Access', requestAccessUrl),
            ].join('')),
        };
    }
    if (notice.type === 'sender_invite_required') {
        const receivingOrgName = notice.payload?.receiving_org_name || 'a partner organization';
        const requestAccessUrl = notice.payload?.request_access_url || getAppBaseUrl();
        return {
            subject: 'Referral received — an invite is required to manage it',
            textBody: [
                'Hello,',
                '',
                `We received your referral for ${receivingOrgName}.`,
                'Your organization is configured for invite-based access in this ecosystem.',
                'Ask an existing Nexus administrator at your organization to invite you, or sign in to request access.',
                '',
                `Open Entrepreneurship Nexus: ${requestAccessUrl}`,
                '',
                'Thank you,',
                'Entrepreneurship Nexus',
            ].join('\n'),
            htmlBody: wrap([
                emailH2('Referral received'),
                emailP(`Your referral for <strong>${receivingOrgName}</strong> has been received.`),
                emailP('Your organization is configured for invite-based access in this ecosystem. Ask an existing Nexus administrator at your organization to invite you, or sign in to request access.'),
                ctaButton('Sign In to Request Access', requestAccessUrl),
            ].join('')),
        };
    }
    if (notice.type === 'consent_access_request') {
        const companyName = notice.payload?.company_name || 'your company';
        const requestingEsoName = notice.payload?.requesting_eso_name || 'a partner organization';
        const requestMessage = notice.payload?.request_message || null;
        const approveUrl = notice.payload?.approve_url || getAppBaseUrl();
        const declineUrl = notice.payload?.decline_url || getAppBaseUrl();
        const manageUrl = notice.payload?.manage_url || getAppBaseUrl();
        return {
            subject: `${requestingEsoName} is requesting access to ${companyName}'s records`,
            textBody: [
                'Hello,',
                '',
                `${requestingEsoName} has requested permission to view activity notes and interactions that other organizations have recorded about ${companyName} in Entrepreneurship Nexus.`,
                '',
                requestMessage ? `Message from ${requestingEsoName}:\n"${requestMessage}"\n` : '',
                'You can approve or decline this request using the links below. You can also revoke access at any time from your company privacy settings.',
                '',
                `Approve: ${approveUrl}`,
                `Decline: ${declineUrl}`,
                '',
                `Manage your privacy settings: ${manageUrl}`,
                '',
                'Thank you,',
                'Entrepreneurship Nexus',
            ].filter(l => l !== null).join('\n'),
            htmlBody: wrap([
                emailH2('Data sharing request'),
                emailP(`<strong>${requestingEsoName}</strong> has requested permission to view activity notes and interactions recorded about <strong>${companyName}</strong> in Entrepreneurship Nexus.`),
                requestMessage ? `<p style="margin:0 0 24px;font-size:15px;line-height:1.6;color:#1a1a2e;background:#f9fafb;border-left:3px solid #1a1a2e;padding:12px 16px;border-radius:0 4px 4px 0;"><strong>Their message:</strong> ${requestMessage.replace(/\n/g, '<br>')}</p>` : '',
                emailP('You can approve or decline. If approved, you can revoke access at any time from your company\'s privacy settings.'),
                ctaButton('Approve Access', approveUrl),
                `<p style="margin:8px 0 24px;text-align:center;">${secondaryButton('Decline', declineUrl)}</p>`,
                emailP(`<span style="font-size:13px;color:#6b7280;">You can also <a href="${manageUrl}" style="color:#4f46e5;">manage all privacy settings</a> in Entrepreneurship Nexus at any time.</span>`),
            ].join('')),
        };
    }
    if (notice.type === 'consent_access_approved') {
        const companyName = notice.payload?.company_name || 'the company';
        const manageUrl = notice.payload?.manage_url || getAppBaseUrl();
        return {
            subject: `Access approved — ${companyName} has shared their records with you`,
            textBody: [
                'Hello,',
                '',
                `${companyName} has approved your request to view their shared activity records in Entrepreneurship Nexus.`,
                '',
                'You can now view non-private interactions and notes recorded by other partner organizations. This access can be revoked by the company at any time.',
                '',
                `Sign in to view: ${manageUrl}`,
                '',
                'Thank you,',
                'Entrepreneurship Nexus',
            ].join('\n'),
            htmlBody: wrap([
                emailH2('Data access approved'),
                emailP(`<strong>${companyName}</strong> has approved your request to view their shared activity records in Entrepreneurship Nexus.`),
                emailP('You can now view non-private interactions and notes recorded by other partner organizations. This access can be revoked by the company at any time.'),
                ctaButton('Open in Nexus', manageUrl),
            ].join('')),
        };
    }
    if (notice.type === 'consent_manager_override') {
        const companyName = notice.payload?.company_name || 'your company';
        const esoName = notice.payload?.eso_name || 'a partner organization';
        const managerName = notice.payload?.manager_name || 'An ecosystem manager';
        const overrideReason = notice.payload?.override_reason || 'No reason given';
        const manageUrl = notice.payload?.manage_url || getAppBaseUrl();
        return {
            subject: `Notice: Ecosystem manager granted ${esoName} access to ${companyName}'s records`,
            textBody: [
                'Hello,',
                '',
                `This is a transparency notice. ${managerName}, an ecosystem manager, has granted ${esoName} access to activity records for ${companyName}.`,
                '',
                `Reason given: ${overrideReason}`,
                '',
                'You can review this in your privacy settings and revoke access if needed.',
                '',
                `Manage your privacy settings: ${manageUrl}`,
                '',
                'Thank you,',
                'Entrepreneurship Nexus',
            ].join('\n'),
            htmlBody: wrap([
                emailH2('Transparency notice: access granted by ecosystem manager'),
                emailP(`<strong>${managerName}</strong>, an ecosystem manager, has granted <strong>${esoName}</strong> access to activity records for <strong>${companyName}</strong>.`),
                detailBox([['Reason', overrideReason]]),
                emailP('This access was granted to resolve a technical or support issue. You can review it in your privacy settings and revoke access at any time.'),
                ctaButton('Review Privacy Settings', manageUrl),
            ].join('')),
        };
    }
    return {
        subject: 'Notification from Entrepreneurship Nexus',
        textBody: 'A new notification is available in Entrepreneurship Nexus.',
        htmlBody: wrap(emailP('A new notification is available in Entrepreneurship Nexus.')),
    };
};
const sendPostmarkEmail = async (notice) => {
    const config = (0, postmark_1.postmarkConfig)();
    if (!config.serverToken || !config.fromEmail) {
        throw new Error('Postmark outbound configuration is incomplete');
    }
    if ((await db.doc('pilot_settings/global').get()).get('mail_paused') ||
        await (0, pilotAccess_1.paused)(db, notice.payload?.sending_org_id || notice.payload?.organization_id)) {
        return { status: 'suppressed', MessageID: null };
    }
    if (!(0, outreach_2.singleAddress)(notice.to_email))
        throw new Error('A single recipient is required');
    const content = renderNoticeContent(notice);
    if (outreach_2.optionalTypes.has(notice.type)) {
        const base = getRequiredEnv('FUNCTIONS_BASE_URL');
        if (!base)
            throw new Error('FUNCTIONS_BASE_URL is required for email preferences');
        const org = notice.payload?.sending_org_id || notice.payload?.organization_id || 'network';
        const token = await (0, outreach_2.reserveMail)(db, notice.to_email, org, notice.type);
        if (!token)
            return { status: 'suppressed', MessageID: null };
        const url = base.replace(/\/$/, '') + '/stopOutreach?token=' + token;
        // Render partner-supplied names and messages as text. A sender must
        // not be able to hide or replace the network's report link with HTML.
        const payload = Object.fromEntries(Object.entries(notice.payload || {}).map(([key, value]) => [
            key, typeof value === 'string' ? value.replace(/&/g, '&amp;').replace(/</g, '&lt;')
                .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;') : value,
        ]));
        content.htmlBody = renderNoticeContent({ ...notice, payload }).htmlBody;
        const label = 'Stop optional Nexus emails or report unwanted outreach';
        content.textBody += '\n\n' + label + ' — ' + url;
        const footer = '<p><a href="' + url + '">' + label + '</a></p>';
        content.htmlBody = content.htmlBody.includes('</body>') ? content.htmlBody.replace('</body>', footer + '</body>') : content.htmlBody + footer;
    }
    return (0, postmark_1.submitPostmark)(notice.to_email, {
        Subject: content.subject, TextBody: content.textBody, HtmlBody: content.htmlBody,
        Metadata: { ...(notice.id ? { notice_id: notice.id } : {}), notice_type: notice.type || 'unknown' },
    });
};
// Shared logic: create a referral from a fully-parsed inbound message.
// Called by both auto-approve (trusted sender, no review needed) and the manual approveInboundMessage endpoint.
const createReferralFromInboundMessage = async (args) => {
    const now = new Date().toISOString();
    const { message, messageRef, parseResult, personEmail, personName, ventureName, subjectOrgId, receivingOrgId, referringOrgId, ecosystemId: ecosystemIdArg, approvedBy } = args;
    // Ecosystem fallback: inherit from the receiving org so intake referrals
    // are never orphaned from ecosystem-scoped queries (a null ecosystem_id
    // never matches an equality filter).
    let ecosystemId = ecosystemIdArg || '';
    if (!ecosystemId && receivingOrgId) {
        const receivingSnap = await db.collection('organizations').doc(receivingOrgId).get();
        ecosystemId = receivingSnap.get('ecosystem_ids')?.[0] || '';
    }
    let organization = null;
    let autoLinkOrganization = false;
    if (subjectOrgId) {
        const snap = await db.collection('organizations').doc(subjectOrgId).get();
        if (snap.exists)
            organization = snap;
    }
    else if (ventureName) {
        const organizationResult = await upsertDraftOrganization(ventureName, ecosystemId ?? undefined);
        organization = organizationResult?.doc || null;
        autoLinkOrganization = !!organizationResult?.created;
    }
    else {
        // No venture name — try to create a draft org from the person's email domain
        const personDomain = personEmail.split('@')[1]?.toLowerCase();
        if (personDomain) {
            const domainOrgResult = await upsertDraftOrganizationFromDomain(personDomain, ecosystemId ?? undefined);
            organization = domainOrgResult?.doc || null;
            autoLinkOrganization = !!domainOrgResult?.created;
        }
    }
    // Update venture_stage on the org — "last known" semantics.
    // Pick the most advanced stage when the referrer selected multiple.
    const incomingStages = parseResult.venture_stages || (parseResult.venture_stage ? [parseResult.venture_stage] : []);
    const incomingStage = highestVentureStage(incomingStages);
    if (organization && incomingStage) {
        await db.collection('organizations').doc(organization.id).update({
            venture_stage: incomingStage,
            venture_stage_updated_at: now,
        });
    }
    const person = await upsertDraftPerson(personEmail, personName ?? undefined, organization?.id, ecosystemId ?? undefined, {
        autoLinkOrganization,
    });
    // Resolve referring person from sender email, then fall back to footer referrer_email.
    // The footer field is useful when an email is forwarded and the actual referrer differs from the sender.
    const senderEmail = normalize(message.from_email);
    const referrerEmailToTry = parseResult.candidate_referrer_email || null;
    let referringPersonId = null;
    for (const emailToCheck of [senderEmail, referrerEmailToTry].filter(Boolean)) {
        const [primary, secondary] = await Promise.all([
            db.collection('people').where('email', '==', emailToCheck).limit(1).get(),
            db.collection('people').where('secondary_emails', 'array-contains', emailToCheck).limit(1).get(),
        ]);
        const snap = !primary.empty ? primary : (!secondary.empty ? secondary : null);
        if (snap && !snap.empty) {
            referringPersonId = snap.docs[0].id;
            break;
        }
    }
    const referralNote = (0, emailParsing_1.extractReferralNote)(message.text_body);
    const referralRef = db.collection('referrals').doc();
    const routing = await (0, trust_1.routeReferral)(db, {
        id: referralRef.id,
        ecosystem_id: ecosystemId || null,
        referring_org_id: referringOrgId || null,
        referring_person_id: referringPersonId,
        receiving_org_id: receivingOrgId,
        subject_person_id: person.id || null,
        subject_org_id: organization?.id || null,
        date: message.received_at || now,
        status: 'pending',
        notes: referralNote,
        intro_email_sent: !(0, postmark_1.postmarkConfig)().test,
        source: 'bcc_intake',
        // Entrepreneur profile fields from the footer — surfaced in referral views
        support_needs: parseResult.support_needs || [],
        venture_stages: parseResult.venture_stages || (parseResult.venture_stage ? [parseResult.venture_stage] : []),
        incorporation_status: parseResult.incorporation_status || null,
        created_at: now,
    });
    if (routing === 'awaiting_founder')
        await messageRef.update({ review_status: 'approved', approved_at: now, approved_by: approvedBy || 'system' });
    if (routing !== 'pending')
        return { referralId: routing === 'unavailable' ? null : referralRef.id,
            personId: person.id, organizationId: organization?.id || null };
    const receivingOrganization = await db.collection('organizations').doc(receivingOrgId).get();
    const receivingOrgIntakePrefs = receivingOrganization?.get('referral_intake_prefs') || {};
    const suppressEntrepreneurIntro = !!receivingOrgIntakePrefs.suppress_entrepreneur_intro;
    const receivingOrgIntakeEmail = receivingOrgIntakePrefs.intake_contact_email || receivingOrganization?.get('email') || null;
    const referringOrgName = referringOrgId
        ? ((await db.collection('organizations').doc(referringOrgId).get()).get('name') || null)
        : null;
    const ecosystemName = await getEcosystemName(ecosystemId);
    const introContactPermission = parseResult.intro_contact_permission || 'unknown';
    if (!suppressEntrepreneurIntro && introContactPermission !== 'not_confirmed') {
        await sendNotice('referral_follow_up', personEmail, {
            sending_org_id: referringOrgId || 'network',
            inbound_message_id: message.id,
            referral_id: referralRef.id,
            receiving_org_name: receivingOrganization?.get('name') || null,
            referring_org_name: referringOrgName,
            ecosystem_name: ecosystemName,
            subject: message.subject || '',
        }, {
            personId: person.id,
            dedupeKey: `${referralRef.id}:entrepreneur-intro:${personEmail}`,
        });
    }
    if (receivingOrgIntakeEmail) {
        const [acceptToken, completeToken] = await Promise.all([
            generateReferralActionToken(referralRef.id, 'accept', ecosystemId || null),
            generateReferralActionToken(referralRef.id, 'complete', ecosystemId || null),
        ]);
        await enqueueTypedNotice('referral_new_intake', receivingOrgIntakeEmail, {
            inbound_message_id: message.id,
            referral_id: referralRef.id,
            subject_name: personName || null,
            venture_name: ventureName || null,
            venture_stage: parseResult.venture_stage || null,
            support_needs: parseResult.support_needs || [],
            referral_notes: referralNote || null,
            referring_org_name: referringOrgName,
            receiving_org_name: receivingOrganization?.get('name') || null,
            ecosystem_id: ecosystemId || null,
            ecosystem_name: ecosystemName,
            manage_url: getReferralManageUrl(ecosystemId || null),
            accept_token: acceptToken,
            complete_token: completeToken,
        }, {
            dedupeKey: `${referralRef.id}:new-intake:${receivingOrgIntakeEmail}`,
        });
    }
    const senderDomainInfo = await findAuthorizedSenderDomain(ecosystemId, message.from_email);
    await queueSenderReferralNotice({
        senderEmail: message.from_email,
        ecosystemId: ecosystemId || null,
        ecosystemName,
        referralId: referralRef.id,
        inboundMessageId: message.id,
        receivingOrgName: receivingOrganization?.get('name') || null,
        referringOrgId: referringOrgId || null,
        senderDomainMatch: senderDomainInfo.match,
        subject: message.subject || '',
        subjectName: personName || null,
    });
    await messageRef.update({
        review_status: 'approved',
        approved_at: now,
        approved_by: approvedBy || 'system',
    });
    return { referralId: referralRef.id, personId: person.id, organizationId: organization?.id || null };
};
const processInboundEmailPayload = async (payload) => {
    const routeAddress = normalize(payload.route_address || payload.to_emails?.[0] || '');
    const routeMatch = await db.collection('inbound_routes').where('route_address', '==', routeAddress).limit(1).get();
    const route = routeMatch.empty ? null : routeMatch.docs[0].data();
    const senderEmail = normalize(payload.from_email);
    const testSubject = String(payload.subject || '').trim();
    if (/^Nexus BCC test/i.test(testSubject)) {
        const code = testSubject.match(/^Nexus BCC test ([a-f0-9]{32})$/i)?.[1];
        if (code && route?.is_active && route.activity_type === 'referral') {
            await db.runTransaction(async (tx) => {
                const found = await tx.get(db.collection('bcc_checks').where('id', '==', code).limit(1));
                if (found.empty)
                    return;
                const { ref } = found.docs[0];
                const check = found.docs[0].data();
                if (check?.id === code && check.expires > Date.now() && check.sender === (0, outreach_1.mailbox)(senderEmail)
                    && check.route === routeMatch.docs[0].id) {
                    tx.set(ref, { received: true }, { merge: true });
                }
            });
        }
        return { ok: true, diagnostic: true };
    }
    const providerMessageId = payload.provider_message_id || null;
    const messageIdHeader = payload.message_id_header || null;
    // 1. Deduplication check — by Postmark MessageID first, then RFC 2822 Message-ID header.
    // The Message-ID header is the same across all deliveries of the same email (e.g. sent to
    // two inbound routes), while Postmark's MessageID is unique per delivery, so we need both.
    const dupChecks = [];
    if (providerMessageId) {
        dupChecks.push(db.collection('inbound_messages').where('provider_message_id', '==', providerMessageId).limit(1).get());
    }
    if (messageIdHeader) {
        dupChecks.push(db.collection('inbound_messages').where('message_id_header', '==', messageIdHeader).limit(1).get());
    }
    for (const result of await Promise.all(dupChecks)) {
        if (!result.empty) {
            const existing = result.docs[0];
            return {
                ok: true,
                inbound_message_id: existing.id,
                is_duplicate: true,
                status: existing.get('parse_status'),
            };
        }
    }
    // 2. Resolve ecosystem: prefer route match; fall back to sender domain lookup across all ecosystems.
    //    This allows emails from trusted partners to be auto-routed even without a configured inbound route.
    let resolvedEcosystemId = route?.ecosystem_id || null;
    let senderDomainInfo = await findAuthorizedSenderDomain(resolvedEcosystemId, senderEmail, route?.allowed_sender_domains || []);
    if (!resolvedEcosystemId && !senderDomainInfo.match) {
        const crossEcosystemMatch = await findAuthorizedSenderDomainAnyEcosystem(senderEmail);
        if (crossEcosystemMatch.match) {
            resolvedEcosystemId = crossEcosystemMatch.match.ecosystem_id;
            senderDomainInfo = crossEcosystemMatch;
        }
    }
    // Parse footer from text body; fall back to stripping HTML if text is absent.
    const textForParsing = payload.text_body || stripHtmlForParsing(payload.html_body || '');
    const footer = (0, emailParsing_1.parseFooter)(textForParsing);
    const footerEmail = typeof footer?.client_email === 'string' ? normalize(footer.client_email) : undefined;
    // Collect known ESO domains for this ecosystem so non-ESO emails in the To field
    // can be identified as the entrepreneur/client (flexible To+To convention).
    const esoDomains = [];
    if (resolvedEcosystemId) {
        try {
            const esoDomainsSnap = await db.collection('authorized_sender_domains')
                .where('ecosystem_id', '==', resolvedEcosystemId)
                .get();
            esoDomainsSnap.forEach((doc) => {
                const domain = doc.data().domain;
                if (domain)
                    esoDomains.push(domain.toLowerCase().trim());
            });
        }
        catch { /* non-fatal; fall back to CC-only convention */ }
    }
    const { clientEmail, additionalCcEmails: ccEmails } = (0, emailParsing_1.extractClientEmail)({
        footerEmail,
        ccEmails: payload.cc_emails || [],
        toEmails: payload.to_emails || [],
        textBody: textForParsing,
        senderEmail,
        routeAddress,
        esoDomains,
    });
    // Name priority: footer > subject extraction > formatted local part of email
    // e.g. "horst@..." → "Horst", "john.smith@..." → "John Smith"
    const clientName = typeof footer?.client_name === 'string'
        ? footer.client_name
        : ((0, emailParsing_1.extractNameFromSubject)(payload.subject) || (clientEmail ? (0, emailParsing_1.nameFromEmailLocal)(clientEmail.split('@')[0]) : undefined));
    const ventureName = typeof footer?.client_venture === 'string' ? footer.client_venture : undefined;
    const receivingOrgName = typeof footer?.receiving_org === 'string' ? footer.receiving_org : undefined;
    const introContactPermission = (Array.isArray(footer?.intro_contact_permission) && footer?.intro_contact_permission[0]
        ? footer?.intro_contact_permission[0]
        : 'unknown');
    const supportNeeds = Array.isArray(footer?.support_needs) ? footer.support_needs : [];
    // Store all selected stages (referrers often check multiple)
    const ventureStages = Array.isArray(footer?.venture_stage) ? footer.venture_stage : [];
    const ventureStage = ventureStages[0] || undefined;
    const incorporationStatus = Array.isArray(footer?.incorporation_status) ? footer.incorporation_status[0] : undefined;
    // referrer_email: use as fallback to find referring person if sender isn't recognized
    const footerReferrerEmail = typeof footer?.referrer_email === 'string' ? normalize(footer.referrer_email) : undefined;
    const referringOrgId = senderDomainInfo.match?.allow_sender_affiliation === false
        ? null
        : (senderDomainInfo.match?.organization_id || null);
    // Resolve receiving org from footer name or TO email domains.
    // Fallback: if the sender belongs to a known org (via authorized_sender_domains) and no other
    // receiving org is found, assume they are introducing to their own org (self-intake pattern).
    let receivingOrganization = await resolveReceivingOrganization(receivingOrgName, payload.to_emails || []);
    if (!receivingOrgName && !receivingOrganization && senderDomainInfo.match?.organization_id) {
        const senderOrg = await db.collection('organizations').doc(senderDomainInfo.match.organization_id).get();
        if (senderOrg.exists) {
            receivingOrganization = senderOrg;
        }
    }
    const routeEligible = !!resolvedEcosystemId && !!referringOrgId && !!receivingOrganization &&
        await (0, partnerRouting_1.validRoute)(db, referringOrgId, receivingOrganization.id, resolvedEcosystemId);
    const needsReviewReasons = [
        ...(!routeEligible ? ['check_partner_agreements'] : []),
        ...(route && !route.is_active ? ['inactive_route'] : []),
        ...(!['on_file', 'newly_confirmed'].includes(introContactPermission) ? ['confirm_founder_permission'] : []),
        ...(clientEmail ? [] : ['missing_client_email']),
        ...(senderDomainInfo.match ? [] : ['unknown_sender_domain']),
        ...(receivingOrganization ? [] : ['unknown_receiving_org']),
        ...(ccEmails.length > 0 ? ['multiple_cc_entrepreneurs'] : []),
    ];
    const inboundMessageRef = db.collection('inbound_messages').doc();
    const now = new Date().toISOString();
    await inboundMessageRef.set({
        id: inboundMessageRef.id,
        provider: payload.provider || 'manual',
        provider_message_id: providerMessageId,
        message_id_header: payload.message_id_header || null,
        route_address: routeAddress,
        ecosystem_id: resolvedEcosystemId,
        activity_type: route?.activity_type || 'referral',
        from_email: senderEmail,
        to_emails: payload.to_emails || [],
        cc_emails: payload.cc_emails || [],
        subject: payload.subject || '',
        text_body: payload.text_body || '',
        html_body: payload.html_body || '',
        raw_payload: payload.raw_payload || payload,
        parse_status: 'parsed',
        review_status: 'needs_review',
        received_at: now,
    });
    const parseResultRef = db.collection('inbound_parse_results').doc();
    const parseResultData = {
        id: parseResultRef.id,
        inbound_message_id: inboundMessageRef.id,
        candidate_person_email: clientEmail || null,
        candidate_person_name: clientName || null,
        additional_cc_emails: ccEmails,
        candidate_venture_name: ventureName || null,
        candidate_receiving_org_id: receivingOrganization?.id || null,
        candidate_referring_org_id: referringOrgId,
        candidate_referrer_email: footerReferrerEmail || null,
        intro_contact_permission: introContactPermission,
        venture_stage: ventureStage || null,
        venture_stages: ventureStages,
        support_needs: supportNeeds,
        incorporation_status: incorporationStatus || null,
        confidence: (clientEmail && receivingOrganization) ? 0.85 : 0.45,
        needs_review_reasons: needsReviewReasons,
        parsed_at: now,
    };
    await parseResultRef.set(parseResultData);
    // 3. Activity-specific routing
    const activityType = route?.activity_type || 'referral';
    // 4. Auto-approve if sender is trusted, all required fields resolved, and no ambiguity.
    //    TODO: Add more sophisticated routing logic when ESOs operate in multiple ecosystems.
    const canAutoApprove = needsReviewReasons.length === 0 &&
        !!clientEmail &&
        !!receivingOrganization &&
        senderDomainInfo.match?.access_policy === 'approved';
    if (canAutoApprove && clientEmail && receivingOrganization) {
        const autoApproveResult = await createReferralFromInboundMessage({
            message: { ...inboundMessageRef, id: inboundMessageRef.id, ...payload, ecosystem_id: resolvedEcosystemId, received_at: now },
            messageRef: inboundMessageRef,
            parseResult: parseResultData,
            personEmail: clientEmail,
            personName: clientName || null,
            ventureName: ventureName || null,
            receivingOrgId: receivingOrganization.id,
            referringOrgId: referringOrgId || null,
            ecosystemId: resolvedEcosystemId,
            approvedBy: 'system',
        });
        return {
            ok: true,
            inbound_message_id: inboundMessageRef.id,
            parse_result_id: parseResultRef.id,
            review_required: !autoApproveResult.referralId,
            auto_approved: !!autoApproveResult.referralId,
            referral_id: autoApproveResult.referralId,
            person_id: autoApproveResult.personId,
        };
    }
    return {
        ok: true,
        inbound_message_id: inboundMessageRef.id,
        parse_result_id: parseResultRef.id,
        review_required: true,
    };
};
exports.approveInboundMessage = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    if (handlePreflight(req, res)) {
        return;
    }
    setCors(res);
    if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
    }
    // Require platform admin or ecosystem manager
    const auth = await requireUserAuth(req, res);
    if (!auth)
        return;
    const isAuthorized = auth.memberships.some((m) => ['platform_admin', 'ecosystem_manager'].includes(m.system_role));
    if (!isAuthorized) {
        res.status(403).json({ error: 'You do not have permission to approve inbound messages' });
        return;
    }
    const inboundMessageId = req.body?.inbound_message_id;
    if (!inboundMessageId) {
        res.status(400).json({ error: 'inbound_message_id is required' });
        return;
    }
    const messageDoc = await db.collection('inbound_messages').doc(inboundMessageId).get();
    if (!messageDoc.exists) {
        res.status(404).json({ error: 'Inbound message not found' });
        return;
    }
    const message = messageDoc.data();
    if (message.review_status === 'approved') {
        res.status(400).json({ error: 'Message is already approved' });
        return;
    }
    const parseResults = await db.collection('inbound_parse_results')
        .where('inbound_message_id', '==', inboundMessageId)
        .limit(1)
        .get();
    if (parseResults.empty) {
        res.status(400).json({ error: 'No parse results found for this message' });
        return;
    }
    const parseResult = parseResults.docs[0].data();
    // Overrides from review UI
    const finalPersonEmail = normalize(req.body?.person_email || parseResult.candidate_person_email);
    const finalPersonName = req.body?.person_name || parseResult.candidate_person_name;
    const finalVentureName = req.body?.venture_name || parseResult.candidate_venture_name;
    const finalSubjectOrgId = req.body?.subject_org_id || null;
    const finalReceivingOrgId = req.body?.receiving_org_id || parseResult.candidate_receiving_org_id;
    const finalReferringOrgId = req.body?.referring_org_id || parseResult.candidate_referring_org_id;
    const ecosystemId = message.ecosystem_id;
    if (!finalPersonEmail || !finalReceivingOrgId) {
        res.status(400).json({ error: 'Person email and receiving organization ID are required for approval' });
        return;
    }
    if (req.body?.permission_confirmed !== true || !await (0, partnerRouting_1.validRoute)(db, finalReferringOrgId, finalReceivingOrgId, ecosystemId) ||
        !auth.memberships.some(m => m.system_role === 'platform_admin' || (m.system_role === 'ecosystem_manager' && m.ecosystem_id === ecosystemId))) {
        res.status(403).json({ error: 'Confirm founder permission and select a signed member sender and signed recipient in this network.' });
        return;
    }
    const result = await createReferralFromInboundMessage({
        message,
        messageRef: messageDoc.ref,
        parseResult,
        personEmail: finalPersonEmail,
        personName: finalPersonName || null,
        ventureName: finalSubjectOrgId ? null : (finalVentureName || null),
        subjectOrgId: finalSubjectOrgId,
        receivingOrgId: finalReceivingOrgId,
        referringOrgId: finalReferringOrgId || null,
        ecosystemId,
        approvedBy: auth.uid,
    });
    if (!result.referralId) {
        res.status(409).json({ error: 'Introduction unavailable.' });
        return;
    }
    await logAudit('inbound_message_approved', auth.uid, {
        inbound_message_id: message.id,
        referral_id: result.referralId,
    });
    res.json({
        ok: true,
        referral_id: result.referralId,
        person_id: result.personId,
        organization_id: result.organizationId,
    });
});
exports.rejectInboundMessage = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    if (handlePreflight(req, res)) {
        return;
    }
    setCors(res);
    if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
    }
    const auth = await requireUserAuth(req, res);
    if (!auth)
        return;
    const isAuthorized = auth.memberships.some((m) => ['platform_admin', 'ecosystem_manager'].includes(m.system_role));
    if (!isAuthorized) {
        res.status(403).json({ error: 'You do not have permission to reject inbound messages' });
        return;
    }
    const inboundMessageId = req.body?.inbound_message_id;
    const reason = req.body?.reason || '';
    if (!inboundMessageId) {
        res.status(400).json({ error: 'inbound_message_id is required' });
        return;
    }
    const messageDoc = await db.collection('inbound_messages').doc(inboundMessageId).get();
    if (!messageDoc.exists) {
        res.status(404).json({ error: 'Inbound message not found' });
        return;
    }
    await messageDoc.ref.update({
        review_status: 'rejected',
        rejection_reason: reason,
        rejected_at: new Date().toISOString(),
        rejected_by: auth.uid,
    });
    await logAudit('inbound_message_rejected', auth.uid, {
        inbound_message_id: inboundMessageId,
        reason,
    });
    res.json({ ok: true });
});
const mapPostmarkInboundToInternal = (payload) => {
    const toEmails = payload.ToFull?.map((entry) => normalize(entry.Email)).filter(Boolean)
        || parseAddressList(payload.To);
    const ccEmails = payload.CcFull?.map((entry) => normalize(entry.Email)).filter(Boolean)
        || parseAddressList(payload.Cc);
    const messageIdHeader = payload.Headers?.find((h) => h.Name?.toLowerCase() === 'message-id')?.Value?.trim() || undefined;
    return {
        provider: 'postmark',
        provider_message_id: payload.MessageID || undefined,
        message_id_header: messageIdHeader,
        route_address: normalize(payload.OriginalRecipient) || toEmails[0] || '',
        from_email: normalize(payload.FromFull?.Email) || parseAddressList(payload.From)[0] || '',
        to_emails: toEmails,
        cc_emails: ccEmails,
        subject: payload.Subject || '',
        text_body: payload.TextBody || '',
        html_body: payload.HtmlBody || '',
        raw_payload: payload,
    };
};
exports.resolvePerson = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    if (handlePreflight(req, res)) {
        return;
    }
    setCors(res);
    if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
    }
    const context = await requireAuthOrApiKey(req, res);
    if (!context)
        return;
    const email = normalize(req.body?.email);
    const fullName = normalize(req.body?.full_name);
    const organizationName = normalize(req.body?.organization_name);
    if (!email && !fullName) {
        res.status(400).json({ error: 'email or full_name is required' });
        return;
    }
    if (email) {
        const byEmail = await db.collection('people').where('email', '==', email).limit(1).get();
        if (!byEmail.empty) {
            const person = byEmail.docs[0].data();
            res.json({
                match_found: true,
                confidence: 0.98,
                person_id: person.id,
                organization_id: person.primary_organization_id || undefined,
                network_profile_url: `/people/${person.id}`,
            });
            return;
        }
    }
    if (fullName) {
        const byName = await db
            .collection('people')
            .where('first_name', '==', fullName.split(' ')[0])
            .limit(5)
            .get();
        const matched = byName.docs.find((doc) => {
            const data = doc.data();
            const combined = `${normalize(data.first_name)} ${normalize(data.last_name)}`.trim();
            if (combined !== fullName) {
                return false;
            }
            if (!organizationName) {
                return true;
            }
            return normalize(data.primary_organization_name) === organizationName;
        });
        if (matched) {
            const person = matched.data();
            res.json({
                match_found: true,
                confidence: 0.86,
                person_id: person.id,
                organization_id: person.primary_organization_id || undefined,
                network_profile_url: `/people/${person.id}`,
            });
            return;
        }
    }
    res.json({ match_found: false, confidence: 0 });
});
exports.resolveOrganization = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    if (handlePreflight(req, res)) {
        return;
    }
    setCors(res);
    if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
    }
    const context = await requireAuthOrApiKey(req, res);
    if (!context)
        return;
    const name = (req.body?.name || '').trim();
    const domain = normalize(req.body?.domain);
    if (!name && !domain) {
        res.status(400).json({ error: 'name or domain is required' });
        return;
    }
    if (name) {
        const byName = await db.collection('organizations').where('name', '==', name).limit(1).get();
        if (!byName.empty) {
            res.json({
                match_found: true,
                confidence: 0.97,
                organization_id: byName.docs[0].id,
            });
            return;
        }
    }
    if (domain) {
        const alias = await db.collection('organization_aliases').where('domain', '==', domain).limit(1).get();
        if (!alias.empty) {
            res.json({
                match_found: true,
                confidence: 0.83,
                organization_id: alias.docs[0].get('organization_id'),
            });
            return;
        }
    }
    res.json({ match_found: false, confidence: 0 });
});
exports.createTestAccount = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    if (handlePreflight(req, res)) {
        return;
    }
    setCors(res);
    if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
    }
    if (!requireLocalOnlyEnvironment(res)) {
        return;
    }
    const email = normalize(req.body?.email);
    const password = req.body?.password || 'Password123!';
    const firstName = (req.body?.first_name || 'Local').trim();
    const lastName = (req.body?.last_name || 'User').trim();
    const systemRole = req.body?.system_role || 'entrepreneur';
    const organizationId = req.body?.organization_id || '';
    const ecosystemId = req.body?.ecosystem_id || '';
    if (!email) {
        res.status(400).json({ error: 'email is required' });
        return;
    }
    const existing = await admin.auth().getUserByEmail(email).catch(() => null);
    const authUser = existing || await admin.auth().createUser({
        email,
        password,
        displayName: `${firstName} ${lastName}`.trim(),
    });
    const personRef = db.collection('people').doc(authUser.uid);
    const now = new Date().toISOString();
    await personRef.set({
        id: authUser.uid,
        auth_uid: authUser.uid,
        first_name: firstName,
        last_name: lastName,
        email,
        role: '',
        system_role: systemRole,
        organization_id: organizationId,
        primary_organization_id: organizationId, // legacy alias kept for backwards compat
        ecosystem_id: ecosystemId,
        status: 'active',
        created_at: now,
        updated_at: now,
    }, { merge: true });
    if (ecosystemId) {
        const membershipRef = db.collection('person_memberships').doc(`${authUser.uid}_${ecosystemId}_${organizationId || 'none'}`);
        await membershipRef.set({
            id: membershipRef.id,
            person_id: authUser.uid,
            ecosystem_id: ecosystemId,
            organization_id: organizationId,
            system_role: systemRole,
            status: 'active',
            joined_at: now,
        }, { merge: true });
        await (0, exports.syncPersonEcosystemIds)(authUser.uid);
    }
    res.json({
        ok: true,
        uid: authUser.uid,
        email,
        password,
    });
});
exports.completeSelfSignup = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    if (handlePreflight(req, res)) {
        return;
    }
    setCors(res);
    if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
    }
    const token = getBearerToken(req);
    if (!token) {
        res.status(401).json({ error: 'Authentication required' });
        return;
    }
    const ecosystemId = req.body?.ecosystem_id || '';
    if (!ecosystemId) {
        res.status(400).json({ error: 'ecosystem_id is required' });
        return;
    }
    try {
        const decoded = await admin.auth().verifyIdToken(token);
        if (await (0, pilotAccess_1.staffPaused)(db, decoded.uid)) {
            res.status(403).json({ error: 'Organization suspended' });
            return;
        }
        const authUser = await admin.auth().getUser(decoded.uid);
        const firstName = (req.body?.first_name || authUser.displayName?.split(' ')[0] || 'New').trim();
        const lastName = (req.body?.last_name || authUser.displayName?.split(' ').slice(1).join(' ') || 'User').trim();
        const email = normalize(authUser.email);
        const now = new Date().toISOString();
        if (!email) {
            res.status(400).json({ error: 'Authenticated account must have an email address' });
            return;
        }
        const existingPerson = await findExistingPersonByEmail(email);
        const personRef = existingPerson?.ref || db.collection('people').doc(decoded.uid);
        // Never downgrade an existing non-entrepreneur role. Read first, then decide.
        const existingPersonDoc = await personRef.get();
        const existingRole = existingPersonDoc.data()?.system_role;
        const isExistingElevatedRole = existingRole && existingRole !== 'entrepreneur';
        const resolvedRole = isExistingElevatedRole ? existingRole : 'entrepreneur';
        // If entrepreneur provided a venture name, create/find a draft org and link them.
        const ventureName = req.body?.venture_name?.trim() || '';
        const ventureDescription = req.body?.venture_description?.trim() || '';
        let linkedOrgId = '';
        if (ventureName) {
            const orgResult = await upsertDraftOrganization(ventureName, ecosystemId);
            if (orgResult?.doc?.id) {
                linkedOrgId = orgResult.doc.id;
                // Update description if provided and org was just created
                if (ventureDescription && orgResult.created) {
                    await orgResult.doc.ref.update({ description: ventureDescription });
                }
            }
        }
        await personRef.set({
            id: personRef.id,
            auth_uid: decoded.uid,
            first_name: firstName,
            last_name: lastName,
            email,
            role: '',
            system_role: resolvedRole,
            primary_organization_id: linkedOrgId || '',
            organization_id: linkedOrgId || '',
            ecosystem_id: ecosystemId,
            status: 'active',
            updated_at: now,
            created_at: now,
            signup_note: req.body?.note || null,
        }, { merge: true });
        // Never overwrite an existing active membership with a different role.
        const membershipRef = db.collection('person_memberships').doc(`${personRef.id}_${ecosystemId}_none`);
        const existingMembership = await membershipRef.get();
        const existingMembershipRole = existingMembership.data()?.system_role;
        const isExistingElevatedMembership = existingMembershipRole && existingMembershipRole !== 'entrepreneur';
        const resolvedMembershipRole = isExistingElevatedMembership ? existingMembershipRole : 'entrepreneur';
        await membershipRef.set({
            id: membershipRef.id,
            person_id: personRef.id,
            ecosystem_id: ecosystemId,
            organization_id: '',
            system_role: resolvedMembershipRole,
            status: 'active',
            joined_at: now,
        }, { merge: true });
        // Sync inline as well as via the trigger — the user starts reading
        // ecosystem-scoped data the moment this call returns.
        await (0, exports.syncPersonEcosystemIds)(personRef.id);
        await logAudit('self_signup_completed', decoded.uid, {
            ecosystem_id: ecosystemId,
            role: resolvedMembershipRole,
            role_preserved: isExistingElevatedMembership ?? false,
        });
        res.json({ ok: true, person_id: personRef.id, ecosystem_id: ecosystemId });
    }
    catch {
        res.status(401).json({ error: 'Invalid authentication token' });
    }
});
exports.bootstrapPlatformAdmin = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    if (handlePreflight(req, res)) {
        return;
    }
    setCors(res);
    if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
    }
    const configuredSecret = getRequiredEnv('BOOTSTRAP_PLATFORM_ADMIN_SECRET');
    if (!configuredSecret) {
        res.status(500).json({ error: 'Bootstrap secret is not configured' });
        return;
    }
    const providedSecret = getBootstrapSecret(req);
    if (!(0, exports.secretsMatch)(providedSecret, configuredSecret)) {
        res.status(401).json({ error: 'Invalid bootstrap secret' });
        return;
    }
    const email = normalize(req.body?.email);
    const password = req.body?.password || '';
    const firstName = (req.body?.first_name || 'Platform').trim();
    const lastName = (req.body?.last_name || 'Admin').trim();
    const ecosystemId = (req.body?.ecosystem_id || '').trim();
    const organizationId = (req.body?.organization_id || '').trim();
    if (!email || !password || !ecosystemId) {
        res.status(400).json({ error: 'email, password, and ecosystem_id are required' });
        return;
    }
    try {
        if (await hasPlatformAdmin()) {
            res.status(409).json({ error: 'A platform admin already exists. Bootstrap is disabled.' });
            return;
        }
        const existing = await admin.auth().getUserByEmail(email).catch(() => null);
        const authUser = existing || await admin.auth().createUser({
            email,
            password,
            displayName: `${firstName} ${lastName}`.trim(),
        });
        const now = new Date().toISOString();
        const personRef = db.collection('people').doc(authUser.uid);
        await personRef.set({
            id: authUser.uid,
            auth_uid: authUser.uid,
            first_name: firstName,
            last_name: lastName,
            email,
            role: '',
            system_role: 'platform_admin',
            primary_organization_id: organizationId,
            ecosystem_id: ecosystemId,
            status: 'active',
            created_at: now,
            updated_at: now,
        }, { merge: true });
        const membershipRef = db.collection('person_memberships').doc(`${authUser.uid}_${ecosystemId}_${organizationId || 'none'}`);
        await membershipRef.set({
            id: membershipRef.id,
            person_id: authUser.uid,
            ecosystem_id: ecosystemId,
            organization_id: organizationId,
            system_role: 'platform_admin',
            status: 'active',
            joined_at: now,
        }, { merge: true });
        await (0, exports.syncPersonEcosystemIds)(authUser.uid);
        await logAudit('platform_admin_bootstrapped', authUser.uid, {
            ecosystem_id: ecosystemId,
            organization_id: organizationId || null,
            email,
        });
        res.json({
            ok: true,
            uid: authUser.uid,
            email,
            ecosystem_id: ecosystemId,
            organization_id: organizationId || null,
            message: 'Initial platform admin created. Disable or rotate the bootstrap secret now.',
        });
    }
    catch (error) {
        console.error('bootstrapPlatformAdmin failed', error);
        res.status(500).json({ error: error?.message || 'Unable to bootstrap platform admin' });
    }
});
exports.createInvite = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    if (handlePreflight(req, res)) {
        return;
    }
    setCors(res);
    if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
    }
    const email = normalize(req.body?.email);
    const invitedRole = req.body?.invited_role || 'entrepreneur';
    const organizationId = req.body?.organization_id || '';
    const requestedEcosystemId = req.body?.ecosystem_id || '';
    const note = req.body?.note || '';
    if (!email) {
        res.status(400).json({ error: 'email is required' });
        return;
    }
    let ecosystemId = '';
    if (organizationId) {
        try {
            const scope = await resolveInviteScope(organizationId, requestedEcosystemId || null);
            ecosystemId = scope.ecosystemId;
        }
        catch (error) {
            res.status(400).json({ error: error?.message || 'Unable to resolve invite scope' });
            return;
        }
    }
    else {
        if (invitedRole !== 'entrepreneur') {
            res.status(400).json({ error: 'organization_id is required for ESO staff, coach, and admin invites' });
            return;
        }
        ecosystemId = requestedEcosystemId || '';
        if (!ecosystemId) {
            res.status(400).json({ error: 'ecosystem_id is required when inviting an entrepreneur without an organization' });
            return;
        }
    }
    const manager = await requireInviteManager(req, res, invitedRole, organizationId, ecosystemId);
    if (!manager) {
        return;
    }
    if (req.body?.onboarding === true) {
        if (manager.person.get('system_role') !== 'platform_admin' || invitedRole !== 'eso_admin' || !(0, outreach_2.singleAddress)(email)) {
            res.status(403).json({ error: 'Choose one partner administrator.' });
            return;
        }
        const org = await db.collection('organizations').doc(organizationId).get();
        if (!org.get('roles')?.includes('eso') || org.get('status') === 'archived' || !org.get('ecosystem_ids')?.includes(ecosystemId) ||
            await (0, pilotAccess_1.paused)(db, organizationId)) {
            res.status(409).json({ error: 'Partner unavailable.' });
            return;
        }
        const { admins } = await (0, partnerSetup_1.onboardingContacts)(db, organizationId, ecosystemId);
        const reminder = admins.includes(email);
        if (reminder !== req.body.reminder) {
            res.status(409).json({ error: 'Administrator status changed. Refresh and verify the recipient.' });
            return;
        }
        if (reminder) {
            const url = getAppBaseUrl() + '?view=join_network&eco=' + encodeURIComponent(ecosystemId) + '&org=' + encodeURIComponent(organizationId);
            const delivery = await sendNotice('agreement_reminder', email, { sending_org_id: organizationId, invite_url: url });
            await logAudit('agreement_reminder', manager.uid, { organization_id: organizationId, ecosystem_id: ecosystemId });
            res.json({ ok: true, email_status: delivery?.get('status'), invite_url: url });
            return;
        }
    }
    // Prevent duplicate invites: if a pending invite already exists for the same
    // email + organization + ecosystem, return it rather than creating another.
    const existingQuery = await db.collection('invites')
        .where('email', '==', email)
        .where('organization_id', '==', organizationId)
        .where('ecosystem_id', '==', ecosystemId)
        .where('status', '==', 'pending')
        .limit(1)
        .get();
    if (!existingQuery.empty) {
        const existing = existingQuery.docs[0].data();
        if (req.body?.onboarding === true && existing.invited_role === 'eso_admin' && !isExpired(existing.expires_at)) {
            const doc = existingQuery.docs[0];
            if (Date.parse(existing.last_sent_at || existing.created_at) > Date.now() - trust_1.day) {
                res.status(409).json({ error: 'Already invited in the past day. The previous link is still valid.' });
                return;
            }
            await renewInvitation(doc, manager, res);
            return;
        }
        if (!isExpired(existing.expires_at)) {
            res.status(409).json({
                error: `A pending invite for ${email} already exists. Use "Resend" to send another email, or revoke the existing invite first.`,
                invite_id: existing.id,
            });
            return;
        }
        // Expired invite — mark it so and fall through to create a fresh one.
        await existingQuery.docs[0].ref.set({ status: 'expired', updated_at: new Date().toISOString() }, { merge: true });
    }
    const token = generateInviteToken();
    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 14).toISOString();
    const inviteRef = db.collection('invites').doc();
    const inviterRole = manager.person.get('system_role') || 'entrepreneur';
    const tokenHash = hashInviteToken(token);
    await inviteRef.set({
        id: inviteRef.id,
        email,
        invited_role: invitedRole,
        organization_id: organizationId,
        ecosystem_id: ecosystemId,
        invited_by_person_id: manager.uid,
        invited_by_role: inviterRole,
        status: 'pending',
        note,
        created_at: now,
        updated_at: now,
        expires_at: expiresAt,
        last_sent_at: now,
        token_hash: tokenHash,
        token_last4: token.slice(-4),
    });
    await logAudit('invite_created', manager.uid, {
        invite_id: inviteRef.id,
        email,
        invited_role: invitedRole,
        organization_id: organizationId,
        ecosystem_id: ecosystemId,
    });
    const inviteUrl = `${getAppBaseUrl()}?invite=${token}`;
    const delivery = await sendNotice('access_invite', email, {
        sending_org_id: manager.person.get('organization_id') || organizationId || 'network',
        invite_id: inviteRef.id,
        invite_url: inviteUrl,
        invited_role: invitedRole,
        organization_id: organizationId,
        ecosystem_id: ecosystemId,
        note,
    });
    res.json({ ok: true, invite_id: inviteRef.id, invite_url: inviteUrl, email_status: delivery?.get('status') });
});
exports.listInvites = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    if (handlePreflight(req, res)) {
        return;
    }
    setCors(res);
    if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
    }
    const token = getBearerToken(req);
    if (!token) {
        res.status(401).json({ error: 'Authentication required' });
        return;
    }
    try {
        const decoded = await admin.auth().verifyIdToken(token);
        if (await (0, pilotAccess_1.staffPaused)(db, decoded.uid)) {
            res.status(403).json({ error: 'Organization suspended' });
            return;
        }
        const memberships = await getActiveMembershipsForPerson(decoded.uid);
        const person = await db.collection('people').doc(decoded.uid).get();
        if (!person.exists) {
            res.status(403).json({ error: 'No Nexus person record found' });
            return;
        }
        let inviteDocs;
        if (person.get('system_role') === 'platform_admin') {
            const snap = await db.collection('invites').limit(50).get();
            inviteDocs = snap.docs;
        }
        else {
            const scoped = memberships
                .filter((membership) => ['ecosystem_manager', 'eso_admin'].includes(membership.system_role))
                .map((membership) => ({ ecosystem_id: membership.ecosystem_id, organization_id: membership.organization_id }));
            const allInvites = await db.collection('invites').limit(100).get();
            inviteDocs = allInvites.docs.filter((doc) => {
                const data = doc.data();
                return scoped.some((scope) => data.ecosystem_id === scope.ecosystem_id &&
                    (person.get('system_role') === 'ecosystem_manager' || data.organization_id === scope.organization_id));
            });
        }
        // Cross-reference pending invite emails against the people collection so the
        // UI can flag invites where the person already joined outside the invite flow.
        const pendingEmails = inviteDocs
            .filter((doc) => doc.data().status === 'pending')
            .map((doc) => normalize(doc.data().email))
            .filter(Boolean);
        const emailsInSystem = new Set();
        const personIdByEmail = new Map();
        if (pendingEmails.length > 0) {
            // Firestore 'in' queries max 30 items; chunk if needed.
            const chunks = [];
            for (let i = 0; i < pendingEmails.length; i += 30) {
                chunks.push(pendingEmails.slice(i, i + 30));
            }
            await Promise.all(chunks.map(async (chunk) => {
                const snap = await db.collection('people').where('email', 'in', chunk).get();
                snap.forEach((doc) => {
                    const email = normalize(doc.data().email);
                    emailsInSystem.add(email);
                    personIdByEmail.set(email, doc.id);
                });
            }));
        }
        const sanitizeInvite = (doc) => {
            const data = doc.data();
            const inviteEmail = normalize(data.email);
            return {
                id: data.id,
                email: data.email,
                invited_role: data.invited_role,
                organization_id: data.organization_id,
                ecosystem_id: data.ecosystem_id,
                invited_by_person_id: data.invited_by_person_id,
                invited_by_role: data.invited_by_role,
                status: data.status,
                note: data.note || '',
                created_at: data.created_at,
                updated_at: data.updated_at,
                expires_at: data.expires_at,
                last_sent_at: data.last_sent_at || null,
                accepted_at: data.accepted_at || null,
                accepted_by_auth_uid: data.accepted_by_auth_uid || null,
                revoked_at: data.revoked_at || null,
                revoked_by_person_id: data.revoked_by_person_id || null,
                token_last4: data.token_last4 || null,
                // Flag when the invitee already has a person record (joined outside invite flow)
                person_in_system: data.status === 'pending' ? emailsInSystem.has(inviteEmail) : false,
                existing_person_id: data.status === 'pending' ? (personIdByEmail.get(inviteEmail) || null) : null,
            };
        };
        res.json({ invites: inviteDocs.map((doc) => sanitizeInvite(doc)) });
    }
    catch {
        res.status(401).json({ error: 'Invalid authentication token' });
    }
});
// Public: the sign-up screen calls this before anyone is signed in.
exports.listSignupNetworks = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    if (handlePreflight(req, res)) {
        return;
    }
    setCors(res);
    const snapshot = await db.collection('ecosystems').get();
    res.json({ networks: (0, networks_1.signupNetworks)(snapshot.docs.map((doc) => ({ id: doc.id, data: doc.data() }))) });
});
exports.getInviteSummary = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    if (handlePreflight(req, res)) {
        return;
    }
    setCors(res);
    const token = (req.method === 'POST' ? req.body?.token : req.query?.token) || '';
    if (!token) {
        res.status(400).json({ error: 'token is required' });
        return;
    }
    const inviteDoc = await findInviteByToken(token);
    if (!inviteDoc) {
        res.status(404).json({ error: 'Invite not found' });
        return;
    }
    const invite = inviteDoc.data();
    if (invite.status !== 'pending' || isExpired(invite.expires_at)) {
        const reason = invite.status === 'accepted' ? 'already_accepted'
            : invite.status === 'revoked' ? 'revoked'
                : 'expired';
        res.status(410).json({ error: 'Invite is no longer valid', reason });
        return;
    }
    res.json({
        id: invite.id,
        email: invite.email,
        invited_role: invite.invited_role,
        organization_id: invite.organization_id,
        ecosystem_id: invite.ecosystem_id,
        // The invitee is not signed in yet and cannot read the network's config,
        // so the name travels with the invite — otherwise the sign-up screen can
        // only name networks that happen to be compiled into the web app.
        ecosystem_name: await getEcosystemName(invite.ecosystem_id),
        status: invite.status,
        expires_at: invite.expires_at,
        note: invite.note || '',
    });
});
exports.acceptInvite = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    if (handlePreflight(req, res)) {
        return;
    }
    setCors(res);
    if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
    }
    const token = getBearerToken(req);
    if (!token) {
        res.status(401).json({ error: 'Authentication required' });
        return;
    }
    const inviteToken = req.body?.token || '';
    if (!inviteToken) {
        res.status(400).json({ error: 'token is required' });
        return;
    }
    try {
        const decoded = await admin.auth().verifyIdToken(token);
        if (await (0, pilotAccess_1.staffPaused)(db, decoded.uid)) {
            res.status(403).json({ error: 'Organization suspended' });
            return;
        }
        const authUser = await admin.auth().getUser(decoded.uid);
        const inviteDoc = await findInviteByToken(inviteToken);
        if (!inviteDoc) {
            res.status(404).json({ error: 'Invite not found' });
            return;
        }
        const invite = inviteDoc.data();
        const authEmail = normalize(authUser.email);
        if (!authEmail || authEmail !== invite.email) {
            res.status(403).json({ error: 'Authenticated email does not match invite email' });
            return;
        }
        if (invite.status !== 'pending' || isExpired(invite.expires_at)) {
            const reason = invite.status === 'accepted' ? 'already_accepted'
                : invite.status === 'revoked' ? 'revoked'
                    : 'expired';
            if (reason === 'expired') {
                await inviteDoc.ref.set({ status: 'expired', updated_at: new Date().toISOString() }, { merge: true });
            }
            res.status(410).json({ error: 'Invite is no longer valid', reason });
            return;
        }
        const now = new Date().toISOString();
        const existingPerson = await findExistingPersonByEmail(authEmail);
        const personRef = existingPerson?.ref || db.collection('people').doc(decoded.uid);
        // Only fall back to Auth display name if the person record doesn't already have a name.
        const existingPersonDoc = await personRef.get();
        const existingFirstName = existingPersonDoc.data()?.first_name;
        const existingLastName = existingPersonDoc.data()?.last_name;
        const hasExistingName = existingFirstName && existingFirstName !== 'New';
        const firstName = hasExistingName ? existingFirstName : (authUser.displayName?.split(' ')[0] || 'New');
        const lastName = hasExistingName ? existingLastName : (authUser.displayName?.split(' ').slice(1).join(' ') || 'User');
        await personRef.set({
            id: personRef.id,
            auth_uid: decoded.uid,
            first_name: firstName,
            last_name: lastName,
            email: authEmail,
            role: '',
            system_role: invite.invited_role,
            primary_organization_id: invite.organization_id,
            ecosystem_id: invite.ecosystem_id,
            status: 'active',
            updated_at: now,
            created_at: now,
        }, { merge: true });
        const membershipRef = db.collection('person_memberships').doc(`${personRef.id}_${invite.ecosystem_id}_${invite.organization_id || 'none'}`);
        await membershipRef.set({
            id: membershipRef.id,
            person_id: personRef.id,
            ecosystem_id: invite.ecosystem_id,
            organization_id: invite.organization_id,
            system_role: invite.invited_role,
            status: 'active',
            joined_at: now,
            invited_by_person_id: invite.invited_by_person_id,
        }, { merge: true });
        await (0, exports.syncPersonEcosystemIds)(personRef.id);
        // If a bare entrepreneur membership exists from completeSelfSignup (organization_id = '')
        // and this invite is for an elevated role with an org, revoke the bare one to avoid
        // non-deterministic primary membership selection in the frontend.
        if (invite.organization_id && invite.invited_role !== 'entrepreneur') {
            const bareMembershipId = `${personRef.id}_${invite.ecosystem_id}_none`;
            if (bareMembershipId !== membershipRef.id) {
                const bareMembership = await db.collection('person_memberships').doc(bareMembershipId).get();
                if (bareMembership.exists && bareMembership.data()?.system_role === 'entrepreneur') {
                    await bareMembership.ref.set({ status: 'revoked', updated_at: now }, { merge: true });
                }
            }
        }
        // Update Firebase custom claims so Firestore security rules reflect the new role immediately
        // rather than waiting for the JWT to expire (up to 1 hour).
        const authUid = existingPersonDoc.data()?.auth_uid || decoded.uid;
        try {
            await admin.auth().setCustomUserClaims(authUid, {
                nexus_role: invite.invited_role,
                nexus_org_id: invite.organization_id || '',
                nexus_ecosystem_id: invite.ecosystem_id || '',
            });
        }
        catch (claimsErr) {
            console.error('setCustomUserClaims failed during acceptInvite:', claimsErr?.message);
            res.status(500).json({
                error: 'Your account was set up but the role could not be applied immediately. Please sign out and sign back in, or contact your administrator.',
                detail: 'claims_update_failed',
            });
            return;
        }
        await inviteDoc.ref.set({
            status: 'accepted',
            accepted_at: now,
            accepted_by_auth_uid: decoded.uid,
            updated_at: now,
        }, { merge: true });
        await logAudit('invite_accepted', decoded.uid, {
            invite_id: invite.id,
            invited_role: invite.invited_role,
            organization_id: invite.organization_id,
            ecosystem_id: invite.ecosystem_id,
        });
        res.json({ ok: true, invite_id: invite.id });
    }
    catch {
        res.status(401).json({ error: 'Invalid authentication token' });
    }
});
/**
 * Admin-only: apply a pending invite's role to a person who already joined the system
 * outside the invite flow. Looks up the person by the invite's email, grants them the
 * invited role + org membership, updates Firebase claims, and marks the invite accepted.
 */
exports.applyPendingInvite = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    if (handlePreflight(req, res)) {
        return;
    }
    setCors(res);
    if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
    }
    const token = getBearerToken(req);
    if (!token) {
        res.status(401).json({ error: 'Authentication required' });
        return;
    }
    const inviteId = req.body?.invite_id;
    if (!inviteId) {
        res.status(400).json({ error: 'invite_id is required' });
        return;
    }
    try {
        const decoded = await admin.auth().verifyIdToken(token);
        if (await (0, pilotAccess_1.staffPaused)(db, decoded.uid)) {
            res.status(403).json({ error: 'Organization suspended' });
            return;
        }
        const adminPerson = await db.collection('people').doc(decoded.uid).get();
        if (!adminPerson.exists) {
            res.status(403).json({ error: 'No person record found' });
            return;
        }
        const adminRole = adminPerson.get('system_role');
        if (!['platform_admin', 'ecosystem_manager', 'eso_admin'].includes(adminRole)) {
            res.status(403).json({ error: 'Insufficient permissions' });
            return;
        }
        const inviteDoc = await db.collection('invites').doc(inviteId).get();
        if (!inviteDoc.exists) {
            res.status(404).json({ error: 'Invite not found' });
            return;
        }
        const invite = inviteDoc.data();
        if (invite.status !== 'pending') {
            res.status(409).json({ error: `Invite is already ${invite.status}` });
            return;
        }
        // The caller must hold invite authority over this specific invite's
        // role/org/ecosystem — the role check above alone would let any eso_admin
        // apply invites belonging to other organizations and ecosystems.
        const callerMemberships = await getActiveMembershipsForPerson(decoded.uid);
        if (!hasInviteAuthority(callerMemberships, invite.invited_role, invite.organization_id || '', invite.ecosystem_id || '')) {
            res.status(403).json({ error: 'You do not have authority over this invite' });
            return;
        }
        const existingPerson = await findExistingPersonByEmail(normalize(invite.email));
        if (!existingPerson) {
            res.status(404).json({ error: 'No person found with this invite email — they have not joined yet' });
            return;
        }
        const personDoc = await existingPerson.ref.get();
        const personData = personDoc.data() || {};
        const now = new Date().toISOString();
        // Update person record with invited role + org
        await existingPerson.ref.set({
            system_role: invite.invited_role,
            primary_organization_id: invite.organization_id || personData.primary_organization_id || '',
            organization_id: invite.organization_id || personData.organization_id || '',
            ecosystem_id: invite.ecosystem_id || personData.ecosystem_id || '',
            updated_at: now,
        }, { merge: true });
        // Create/update the scoped membership
        const membershipRef = db.collection('person_memberships').doc(`${existingPerson.ref.id}_${invite.ecosystem_id}_${invite.organization_id || 'none'}`);
        await membershipRef.set({
            id: membershipRef.id,
            person_id: existingPerson.ref.id,
            ecosystem_id: invite.ecosystem_id,
            organization_id: invite.organization_id,
            system_role: invite.invited_role,
            status: 'active',
            joined_at: now,
            invited_by_person_id: invite.invited_by_person_id,
        }, { merge: true });
        await (0, exports.syncPersonEcosystemIds)(existingPerson.ref.id);
        // Revoke bare entrepreneur membership if upgrading to org role
        if (invite.organization_id && invite.invited_role !== 'entrepreneur') {
            const bareMembershipId = `${existingPerson.ref.id}_${invite.ecosystem_id}_none`;
            if (bareMembershipId !== membershipRef.id) {
                const bareMembership = await db.collection('person_memberships').doc(bareMembershipId).get();
                if (bareMembership.exists && bareMembership.data()?.system_role === 'entrepreneur') {
                    await bareMembership.ref.set({ status: 'revoked', updated_at: now }, { merge: true });
                }
            }
        }
        // Update Firebase custom claims
        const authUid = personData.auth_uid;
        if (authUid) {
            await admin.auth().setCustomUserClaims(authUid, {
                nexus_role: invite.invited_role,
                nexus_org_id: invite.organization_id || '',
                nexus_ecosystem_id: invite.ecosystem_id || '',
            });
        }
        // Mark invite accepted
        await inviteDoc.ref.set({
            status: 'accepted',
            accepted_at: now,
            accepted_by_auth_uid: authUid || null,
            updated_at: now,
        }, { merge: true });
        await logAudit('invite_applied_to_existing_person', decoded.uid, {
            invite_id: invite.id,
            invited_role: invite.invited_role,
            organization_id: invite.organization_id,
            ecosystem_id: invite.ecosystem_id,
            person_id: existingPerson.ref.id,
        });
        res.json({ ok: true, person_id: existingPerson.ref.id });
    }
    catch {
        res.status(401).json({ error: 'Invalid authentication token' });
    }
});
exports.resendInvite = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    if (handlePreflight(req, res)) {
        return;
    }
    setCors(res);
    if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
    }
    const inviteId = req.body?.invite_id || '';
    if (!inviteId) {
        res.status(400).json({ error: 'invite_id is required' });
        return;
    }
    const inviteDoc = await db.collection('invites').doc(inviteId).get();
    if (!inviteDoc.exists) {
        res.status(404).json({ error: 'Invite not found' });
        return;
    }
    const invite = inviteDoc.data();
    const manager = await requireInviteManager(req, res, invite.invited_role, invite.organization_id, invite.ecosystem_id);
    if (!manager) {
        return;
    }
    await renewInvitation(inviteDoc, manager, res);
});
async function renewInvitation(inviteDoc, manager, res) {
    const invite = inviteDoc.data();
    if (!['pending', 'expired'].includes(invite.status)) {
        res.status(409).json({ error: 'This invitation is no longer pending.' });
        return;
    }
    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 14).toISOString();
    const nextToken = generateInviteToken();
    await inviteDoc.ref.update({
        status: 'pending',
        expires_at: expiresAt,
        last_sent_at: now,
        updated_at: now,
        token_hash: hashInviteToken(nextToken),
        token_last4: nextToken.slice(-4),
    }, { lastUpdateTime: inviteDoc.updateTime });
    const inviteUrl = `${getAppBaseUrl()}?invite=${nextToken}`;
    const delivery = await sendNotice('access_invite', invite.email, {
        sending_org_id: manager.person.get('organization_id') || invite.organization_id || 'network',
        invite_id: invite.id,
        invite_url: inviteUrl,
        invited_role: invite.invited_role,
        organization_id: invite.organization_id,
        ecosystem_id: invite.ecosystem_id,
        note: invite.note || '',
    });
    await logAudit('invite_resent', manager.uid, { invite_id: invite.id });
    res.json({ ok: true, invite_url: inviteUrl, email_status: delivery?.get('status') });
}
exports.revokeInvite = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    if (handlePreflight(req, res)) {
        return;
    }
    setCors(res);
    if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
    }
    const inviteId = req.body?.invite_id || '';
    if (!inviteId) {
        res.status(400).json({ error: 'invite_id is required' });
        return;
    }
    const inviteDoc = await db.collection('invites').doc(inviteId).get();
    if (!inviteDoc.exists) {
        res.status(404).json({ error: 'Invite not found' });
        return;
    }
    const invite = inviteDoc.data();
    const manager = await requireInviteManager(req, res, invite.invited_role, invite.organization_id, invite.ecosystem_id);
    if (!manager) {
        return;
    }
    const now = new Date().toISOString();
    await inviteDoc.ref.set({
        status: 'revoked',
        revoked_at: now,
        revoked_by_person_id: manager.uid,
        updated_at: now,
    }, { merge: true });
    await logAudit('invite_revoked', manager.uid, { invite_id: invite.id });
    res.json({ ok: true });
});
// ---------------------------------------------------------------------------
// updatePersonRole — update a person's role, memberships, and Firebase claims
// ---------------------------------------------------------------------------
exports.updatePersonRole = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    if (handlePreflight(req, res))
        return;
    setCors(res);
    if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
    }
    const token = getBearerToken(req);
    if (!token) {
        res.status(401).json({ error: 'Authentication required' });
        return;
    }
    let decoded;
    try {
        decoded = await admin.auth().verifyIdToken(token);
    }
    catch {
        res.status(401).json({ error: 'Invalid authentication token' });
        return;
    }
    const callerMemberships = await getActiveMembershipsForPerson(decoded.uid);
    const isPlatformAdmin = callerMemberships.some((m) => m.system_role === 'platform_admin');
    const isEcosystemManager = callerMemberships.some((m) => m.system_role === 'ecosystem_manager');
    if (!isPlatformAdmin && !isEcosystemManager) {
        res.status(403).json({ error: 'Insufficient permissions to update user roles' });
        return;
    }
    const personId = req.body?.person_id || '';
    const newRole = req.body?.system_role || '';
    const organizationId = req.body?.organization_id || '';
    if (!personId || !newRole) {
        res.status(400).json({ error: 'person_id and system_role are required' });
        return;
    }
    const validRoles = ['platform_admin', 'ecosystem_manager', 'eso_admin', 'eso_staff', 'eso_coach', 'entrepreneur'];
    if (!validRoles.includes(newRole)) {
        res.status(400).json({ error: 'Invalid system_role value' });
        return;
    }
    if (newRole === 'platform_admin' && !isPlatformAdmin) {
        res.status(403).json({ error: 'Only platform admins can grant the platform_admin role' });
        return;
    }
    const personRef = db.collection('people').doc(personId);
    const personDoc = await personRef.get();
    if (!personDoc.exists) {
        res.status(404).json({ error: 'Person not found' });
        return;
    }
    const now = new Date().toISOString();
    const membershipsSnap = await db.collection('person_memberships')
        .where('person_id', '==', personId)
        .where('status', '==', 'active')
        .get();
    // Ecosystem managers may only change roles for people inside an ecosystem
    // they manage; without this check any manager could act platform-wide.
    if (!isPlatformAdmin) {
        const managedEcosystems = new Set(callerMemberships
            .filter((m) => m.system_role === 'ecosystem_manager')
            .map((m) => m.ecosystem_id)
            .filter(Boolean));
        const targetEcosystems = new Set(membershipsSnap.docs.map((doc) => doc.get('ecosystem_id')).filter(Boolean));
        const personEcosystem = personDoc.get('ecosystem_id');
        if (personEcosystem)
            targetEcosystems.add(personEcosystem);
        const inScope = [...targetEcosystems].some((e) => managedEcosystems.has(e));
        if (!inScope) {
            res.status(403).json({ error: 'Target person is outside your managed ecosystems' });
            return;
        }
    }
    // 1. Update the people record
    const peopleUpdate = { system_role: newRole, updated_at: now };
    if (organizationId) {
        peopleUpdate.primary_organization_id = organizationId;
    }
    await personRef.set(peopleUpdate, { merge: true });
    // 2. Update all active person_memberships for this person
    await Promise.all(membershipsSnap.docs.map((doc) => {
        const memberUpdate = { system_role: newRole, updated_at: now };
        if (organizationId)
            memberUpdate.organization_id = organizationId;
        return doc.ref.set(memberUpdate, { merge: true });
    }));
    // 3. Update Firebase Auth custom claims so the token reflects the new role immediately
    const authUid = personDoc.get('auth_uid') || personId;
    const ecosystemId = membershipsSnap.docs[0]?.get('ecosystem_id') || personDoc.get('ecosystem_id') || '';
    const resolvedOrgId = organizationId || membershipsSnap.docs[0]?.get('organization_id') || personDoc.get('primary_organization_id') || '';
    await admin.auth().setCustomUserClaims(authUid, {
        nexus_role: newRole,
        nexus_org_id: resolvedOrgId,
        nexus_ecosystem_id: ecosystemId,
    }).catch(() => undefined);
    await logAudit('person_role_updated', decoded.uid, {
        person_id: personId,
        new_role: newRole,
        organization_id: resolvedOrgId,
        ecosystem_id: ecosystemId,
    });
    res.json({ ok: true });
});
exports.approveAccountRequest = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    if (handlePreflight(req, res)) {
        return;
    }
    setCors(res);
    if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
    }
    const adminContext = await requirePlatformAdmin(req, res);
    if (!adminContext) {
        return;
    }
    const requestId = req.body?.request_id;
    const approvedRole = req.body?.approved_role || 'entrepreneur';
    const organizationId = req.body?.organization_id || '';
    const ecosystemId = req.body?.ecosystem_id || '';
    if (!requestId) {
        res.status(400).json({ error: 'request_id is required' });
        return;
    }
    // approved_role echoes the requester's self-declared role from the UI, so
    // validate it server-side. platform_admin must never be granted through the
    // one-click approval flow — use updatePersonRole deliberately instead.
    const approvableRoles = ['ecosystem_manager', 'eso_admin', 'eso_staff', 'eso_coach', 'entrepreneur'];
    if (!approvableRoles.includes(approvedRole)) {
        res.status(400).json({ error: `approved_role must be one of: ${approvableRoles.join(', ')}` });
        return;
    }
    const requestRef = db.collection('account_requests').doc(requestId);
    const requestDoc = await requestRef.get();
    if (!requestDoc.exists) {
        res.status(404).json({ error: 'Account request not found' });
        return;
    }
    const request = requestDoc.data() || {};
    const now = new Date().toISOString();
    const personRef = db.collection('people').doc(requestId);
    await personRef.set({
        id: requestId,
        auth_uid: requestId,
        first_name: request.first_name || 'New',
        last_name: request.last_name || 'User',
        email: request.email,
        role: '',
        system_role: approvedRole,
        primary_organization_id: organizationId,
        ecosystem_id: ecosystemId,
        status: 'active',
        updated_at: now,
        created_at: request.created_at || now,
    }, { merge: true });
    if (ecosystemId) {
        const membershipRef = db.collection('person_memberships').doc(`${requestId}_${ecosystemId}_${organizationId || 'none'}`);
        await membershipRef.set({
            id: membershipRef.id,
            person_id: requestId,
            ecosystem_id: ecosystemId,
            organization_id: organizationId,
            system_role: approvedRole,
            status: 'active',
            joined_at: now,
        }, { merge: true });
        await (0, exports.syncPersonEcosystemIds)(requestId);
    }
    await admin.auth().setCustomUserClaims(requestId, {
        nexus_role: approvedRole,
        nexus_org_id: organizationId,
        nexus_ecosystem_id: ecosystemId,
    }).catch(() => undefined);
    await requestRef.set({
        status: 'approved',
        reviewed_at: now,
        reviewed_by: adminContext.uid,
        approved_role: approvedRole,
        approved_organization_id: organizationId,
        approved_ecosystem_id: ecosystemId,
        updated_at: now,
    }, { merge: true });
    await logAudit('access_request_approved', adminContext.uid, {
        request_id: requestId,
        approved_role: approvedRole,
        organization_id: organizationId,
        ecosystem_id: ecosystemId,
    });
    res.json({ ok: true, request_id: requestId });
});
exports.upsertParticipation = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    if (handlePreflight(req, res)) {
        return;
    }
    setCors(res);
    if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
    }
    const ecosystemId = normalize(req.body?.ecosystem_id);
    const providerOrgId = normalize(req.body?.provider_org_id);
    const name = (req.body?.name || '').toString().trim();
    const participationType = normalize(req.body?.participation_type) || 'service';
    const recipientOrgId = normalize(req.body?.recipient_org_id);
    const recipientPersonId = normalize(req.body?.recipient_person_id);
    const startDate = (req.body?.start_date || '').toString().trim();
    const endDate = (req.body?.end_date || '').toString().trim();
    const status = normalize(req.body?.status) || 'active';
    const description = (req.body?.description || '').toString().trim();
    const requestedId = normalize(req.body?.id);
    if (!ecosystemId || !providerOrgId || !name || !startDate) {
        res.status(400).json({ error: 'ecosystem_id, provider_org_id, name, and start_date are required' });
        return;
    }
    if (!recipientOrgId && !recipientPersonId) {
        res.status(400).json({ error: 'recipient_org_id or recipient_person_id is required' });
        return;
    }
    if (!['program', 'application', 'membership', 'residency', 'rental', 'event', 'service'].includes(participationType)) {
        res.status(400).json({ error: 'Invalid participation_type' });
        return;
    }
    if (!['active', 'past', 'applied', 'waitlisted'].includes(status)) {
        res.status(400).json({ error: 'Invalid status' });
        return;
    }
    const providerOrg = await db.collection('organizations').doc(providerOrgId).get();
    if (!providerOrg.exists) {
        res.status(404).json({ error: 'Provider organization not found' });
        return;
    }
    const providerOrgEcosystemIds = (providerOrg.get('ecosystem_ids') || []);
    if (!providerOrgEcosystemIds.includes(ecosystemId)) {
        res.status(400).json({ error: 'Provider organization is not part of the requested ecosystem' });
        return;
    }
    const authContext = await requireParticipationManager(req, res, ecosystemId, providerOrgId);
    if (!authContext) {
        return;
    }
    const now = new Date().toISOString();
    const participationRef = requestedId
        ? db.collection('participations').doc(requestedId)
        : db.collection('participations').doc();
    const existing = requestedId ? await participationRef.get() : null;
    if (existing && existing.exists) {
        const existingProviderOrgId = normalize(existing.get('provider_org_id'));
        if (existingProviderOrgId !== providerOrgId) {
            res.status(403).json({ error: 'Existing participation belongs to a different provider organization' });
            return;
        }
    }
    const payload = {
        id: participationRef.id,
        ecosystem_id: ecosystemId,
        name,
        provider_org_id: providerOrgId,
        participation_type: participationType,
        recipient_org_id: recipientOrgId || undefined,
        recipient_person_id: recipientPersonId || undefined,
        start_date: startDate,
        end_date: endDate || undefined,
        status: status,
        description: description || undefined,
        source: authContext.type === 'api_key' ? 'external_sync' : 'api',
        created_at: existing?.exists ? (existing.get('created_at') || now) : now,
        updated_at: now,
        updated_by_uid: authContext.type === 'user' ? authContext.uid : undefined,
        updated_via_api_key_id: authContext.type === 'api_key' ? authContext.key_id : undefined,
    };
    await participationRef.set(payload, { merge: true });
    if (authContext.type === 'user') {
        await logAudit(existing?.exists ? 'participation_updated' : 'participation_created', authContext.uid, {
            participation_id: participationRef.id,
            ecosystem_id: ecosystemId,
            provider_org_id: providerOrgId,
            recipient_org_id: recipientOrgId || null,
            recipient_person_id: recipientPersonId || null,
            status,
            participation_type: participationType,
        });
    }
    res.json({
        ok: true,
        participation: sanitizeParticipation(await participationRef.get()),
    });
});
exports.listParticipations = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    if (handlePreflight(req, res)) {
        return;
    }
    setCors(res);
    if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
    }
    const ecosystemId = normalize(req.body?.ecosystem_id);
    const providerOrgId = normalize(req.body?.provider_org_id);
    const recipientOrgId = normalize(req.body?.recipient_org_id);
    const recipientPersonId = normalize(req.body?.recipient_person_id);
    if (!ecosystemId || !providerOrgId) {
        res.status(400).json({ error: 'ecosystem_id and provider_org_id are required' });
        return;
    }
    const authContext = await requireParticipationManager(req, res, ecosystemId, providerOrgId);
    if (!authContext) {
        return;
    }
    const snapshot = await db.collection('participations')
        .where('ecosystem_id', '==', ecosystemId)
        .where('provider_org_id', '==', providerOrgId)
        .get();
    let docs = snapshot.docs;
    if (recipientOrgId) {
        docs = docs.filter((doc) => normalize(doc.get('recipient_org_id')) === recipientOrgId);
    }
    if (recipientPersonId) {
        docs = docs.filter((doc) => normalize(doc.get('recipient_person_id')) === recipientPersonId);
    }
    docs.sort((left, right) => {
        const leftTime = new Date((left.get('start_date') || '')).getTime();
        const rightTime = new Date((right.get('start_date') || '')).getTime();
        return rightTime - leftTime;
    });
    res.json({
        participations: docs.map((doc) => sanitizeParticipation(doc)),
    });
});
exports.sendReferralReminder = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    if (handlePreflight(req, res)) {
        return;
    }
    setCors(res);
    if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
    }
    const auth = await requireUserAuth(req, res);
    if (!auth) {
        return;
    }
    const referralId = normalize(req.body?.referral_id);
    const message = (req.body?.message || '').toString().trim();
    const mode = normalize(req.body?.mode) || 'reminder';
    if (!referralId) {
        res.status(400).json({ error: 'referral_id is required' });
        return;
    }
    const referralDoc = await db.collection('referrals').doc(referralId).get();
    if (!referralDoc.exists) {
        res.status(404).json({ error: 'Referral not found' });
        return;
    }
    const referral = referralDoc.data() || {};
    const referralEcosystemId = normalize(referral.ecosystem_id);
    const referringOrgId = normalize(referral.referring_org_id);
    const receivingOrgId = normalize(referral.receiving_org_id);
    const isPlatformAdmin = auth.memberships.some((membership) => membership.system_role === 'platform_admin');
    const isSenderScoped = auth.memberships.some((membership) => membership.organization_id === referringOrgId &&
        membership.ecosystem_id === referralEcosystemId);
    if (!isPlatformAdmin && !isSenderScoped) {
        res.status(403).json({ error: 'Only the referring organization can send reminders for this referral' });
        return;
    }
    const receivingOrgDoc = receivingOrgId ? await db.collection('organizations').doc(receivingOrgId).get() : null;
    const recipientEmail = normalize(receivingOrgDoc?.get('email'));
    if (!recipientEmail) {
        res.status(400).json({ error: 'Receiving organization does not have an email configured' });
        return;
    }
    const referringOrgDoc = referringOrgId ? await db.collection('organizations').doc(referringOrgId).get() : null;
    const subjectPersonDoc = referral.subject_person_id ? await db.collection('people').doc(referral.subject_person_id).get() : null;
    const subjectPersonName = subjectPersonDoc?.exists
        ? `${subjectPersonDoc.get('first_name') || ''} ${subjectPersonDoc.get('last_name') || ''}`.trim()
        : 'this referral';
    const referralLabel = subjectPersonName || 'this referral';
    const senderName = `${auth.person.get('first_name') || ''} ${auth.person.get('last_name') || ''}`.trim() || 'A colleague';
    const senderOrgName = referringOrgDoc?.get('name') || 'a partner organization';
    const receivingOrgName = receivingOrgDoc?.get('name') || 'your organization';
    const manageUrl = getReferralManageUrl(referralEcosystemId);
    const noticeType = mode === 'follow_up' ? 'referral_sender_follow_up' : 'referral_sender_reminder';
    const payload = {
        referral_id: referralId,
        receiving_org_name: receivingOrgName,
        referring_org_name: senderOrgName,
        subject_label: referralLabel,
        manage_url: manageUrl,
        sender_name: senderName,
        sending_org_id: referringOrgId,
        custom_message: message,
    };
    const sendResult = await sendPostmarkEmail({
        id: `adhoc_${noticeType}_${Date.now()}`,
        type: noticeType,
        to_email: recipientEmail,
        payload,
    });
    if (sendResult.status === 'suppressed') {
        res.status(429).json({ error: 'Email withheld by communication preferences or sending limits. Do not resend.' });
        return;
    }
    await logAudit(sendResult.status === 'validated' ? 'referral_email_validated' : mode === 'follow_up' ? 'referral_follow_up_sent' : 'referral_reminder_sent', auth.uid, {
        referral_id: referralId,
        to_email: recipientEmail,
        receiving_org_id: receivingOrgId,
        provider_message_id: sendResult?.MessageID || null,
    });
    res.json({
        ok: true,
        to_email: recipientEmail,
        status: sendResult.status,
        provider_message_id: sendResult?.MessageID || null,
    });
});
exports.sendReferralDecisionEmail = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    if (handlePreflight(req, res)) {
        return;
    }
    setCors(res);
    if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
    }
    const auth = await requireUserAuth(req, res);
    if (!auth) {
        return;
    }
    const referralId = normalize(req.body?.referral_id);
    const decision = normalize(req.body?.decision) === 'declined' ? 'declined' : 'accepted';
    const note = (req.body?.note || '').toString().trim();
    const template = normalize(req.body?.template) || 'schedule_link';
    const actionLink = (req.body?.action_link || '').toString().trim();
    const message = (req.body?.message || '').toString().trim();
    const customSubject = (req.body?.custom_subject || '').toString().trim();
    if (!referralId) {
        res.status(400).json({ error: 'referral_id is required' });
        return;
    }
    const referralDoc = await db.collection('referrals').doc(referralId).get();
    if (!referralDoc.exists) {
        res.status(404).json({ error: 'Referral not found' });
        return;
    }
    const referral = referralDoc.data() || {};
    const referralEcosystemId = normalize(referral.ecosystem_id);
    const receivingOrgId = normalize(referral.receiving_org_id);
    const referringOrgId = normalize(referral.referring_org_id);
    const isPlatformAdmin = auth.memberships.some((membership) => membership.system_role === 'platform_admin');
    const isReceiverScoped = auth.memberships.some((membership) => membership.organization_id === receivingOrgId &&
        membership.ecosystem_id === referralEcosystemId);
    if (!isPlatformAdmin && !isReceiverScoped) {
        res.status(403).json({ error: 'Only the receiving organization can send referral decision emails' });
        return;
    }
    if (referral.status !== (decision === 'accepted' ? 'accepted' : 'rejected')) {
        res.status(409).json({ error: 'Save the matching referral decision before emailing.' });
        return;
    }
    const [receivingOrgDoc, referringOrgDoc, subjectPersonDoc, ecosystemDoc] = await Promise.all([
        receivingOrgId ? db.collection('organizations').doc(receivingOrgId).get() : Promise.resolve(null),
        referringOrgId ? db.collection('organizations').doc(referringOrgId).get() : Promise.resolve(null),
        referral.subject_person_id ? db.collection('people').doc(referral.subject_person_id).get() : Promise.resolve(null),
        referralEcosystemId ? db.collection('ecosystems').doc(referralEcosystemId).get() : Promise.resolve(null),
    ]);
    const notifyEntrepreneurs = !!(ecosystemDoc?.get('settings.feature_flags.notify_entrepreneurs'));
    const entrepreneurEmail = normalize(subjectPersonDoc?.get('email'));
    const introducerEmail = normalize(referringOrgDoc?.get('email'));
    const receivingOrgName = receivingOrgDoc?.get('name') || 'The receiving organization';
    const referringOrgName = referringOrgDoc?.get('name') || 'The introducing organization';
    const subjectLabel = subjectPersonDoc?.exists
        ? `${subjectPersonDoc.get('first_name') || ''} ${subjectPersonDoc.get('last_name') || ''}`.trim() || 'this referral'
        : 'this referral';
    const manageUrl = getReferralManageUrl(referralEcosystemId);
    const subjectFirstName = subjectPersonDoc?.exists
        ? (subjectPersonDoc.get('first_name') || '').toString().trim() || subjectLabel
        : subjectLabel;
    const applyTokens = (text) => text
        .replace(/\{\{first_name\}\}/g, subjectFirstName)
        .replace(/\{\{subject_name\}\}/g, subjectLabel)
        .replace(/\{\{receiving_org\}\}/g, receivingOrgName)
        .replace(/\{\{referring_org\}\}/g, referringOrgName);
    let actionMessage = '';
    if (decision === 'accepted') {
        if (template === 'custom') {
            actionMessage = applyTokens(message);
        }
        else if (template === 'book_tour' && actionLink) {
            actionMessage = `Please use this link to schedule a tour: ${actionLink}`;
        }
        else if (actionLink) {
            actionMessage = `Please use this link to schedule time with us: ${actionLink}`;
        }
        else if (message) {
            actionMessage = applyTokens(message);
        }
    }
    const recipients = [
        (notifyEntrepreneurs && entrepreneurEmail) ? { to_email: entrepreneurEmail, recipient_kind: 'entrepreneur' } : null,
        introducerEmail ? { to_email: introducerEmail, recipient_kind: 'introducer' } : null,
    ].filter(Boolean);
    if (!recipients.length) {
        res.status(400).json({ error: 'No introducer email is available for this referral' });
        return;
    }
    const results = await Promise.all(recipients.map(async (recipient) => {
        const sendResult = await sendPostmarkEmail({
            id: `adhoc_referral_decision_${Date.now()}_${recipient.recipient_kind}`,
            type: 'referral_decision_update',
            to_email: recipient.to_email,
            payload: {
                decision,
                sending_org_id: receivingOrgId,
                recipient_kind: recipient.recipient_kind,
                receiving_org_name: receivingOrgName,
                referring_org_name: referringOrgName,
                subject_label: subjectLabel,
                shared_note: note,
                action_message: actionMessage,
                custom_subject: customSubject || null,
                manage_url: manageUrl,
                ecosystem_id: referralEcosystemId,
            },
        });
        return {
            sent: sendResult.status === 'sent',
            status: sendResult.status,
            recipient_kind: recipient.recipient_kind,
            provider_message_id: sendResult?.MessageID || null,
        };
    }));
    const validated = results.length > 0 && results.every(row => row.status === 'validated');
    await logAudit(validated ? 'referral_decision_validated' : decision === 'accepted' ? 'referral_acceptance_email_sent' : 'referral_decline_email_sent', auth.uid, {
        referral_id: referralId,
        results,
    });
    res.json({ ok: true, validated, sent: results.every(row => row.sent) });
});
exports.pushInteraction = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    if (handlePreflight(req, res)) {
        return;
    }
    setCors(res);
    if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
    }
    const context = await requireAuthOrApiKey(req, res);
    if (!context)
        return;
    const { ecosystem_id, organization_id, person_id, date, type, notes, recorded_by, attendees } = req.body;
    if (!ecosystem_id || !organization_id || !notes) {
        res.status(400).json({ error: 'ecosystem_id, organization_id, and notes are required' });
        return;
    }
    const apiKeyContext = context.type === 'api_key'
        ? context
        : null;
    // Scope the write to the caller: an API key may only log interactions into
    // its own org's ecosystems, and a user must be an ESO operator in the
    // target ecosystem. author_org_id always comes from the caller's identity,
    // never from the request body.
    let authorOrgId;
    if (apiKeyContext) {
        const orgSnap = await db.collection('organizations').doc(apiKeyContext.organization_id).get();
        const orgEcosystems = orgSnap.get('ecosystem_ids') || [];
        if (!orgEcosystems.includes(ecosystem_id)) {
            res.status(403).json({ error: 'ecosystem_id is outside your organization\'s ecosystems' });
            return;
        }
        authorOrgId = apiKeyContext.organization_id;
    }
    else {
        const callerSnaps = await db.collection('people').where('auth_uid', '==', context.uid).limit(1).get();
        if (callerSnaps.empty) {
            res.status(403).json({ error: 'No person record for this account' });
            return;
        }
        const caller = callerSnaps.docs[0].data();
        const operatorRoles = ['platform_admin', 'ecosystem_manager', 'eso_admin', 'eso_staff', 'eso_coach'];
        if (!operatorRoles.includes(caller.system_role)) {
            res.status(403).json({ error: 'Insufficient permissions to log interactions' });
            return;
        }
        if (caller.system_role !== 'platform_admin' && caller.ecosystem_id !== ecosystem_id) {
            res.status(403).json({ error: 'ecosystem_id is outside your ecosystem' });
            return;
        }
        authorOrgId = caller.primary_organization_id || caller.organization_id || null;
    }
    const interactionRef = db.collection('interactions').doc();
    const now = new Date().toISOString();
    const interaction = {
        id: interactionRef.id,
        ecosystem_id,
        organization_id,
        person_id: person_id || null,
        date: date || now.split('T')[0],
        type: type || 'other',
        notes,
        recorded_by: recorded_by || (apiKeyContext?.label || 'System'),
        attendees: attendees || [],
        author_org_id: authorOrgId,
        visibility: 'network_shared',
        note_confidential: false,
        created_at: now,
        source: context.type === 'api_key' ? 'api' : 'manual'
    };
    await interactionRef.set(interaction);
    const actorId = context.type === 'user'
        ? (context.uid || 'unknown_user')
        : (apiKeyContext?.organization_id || 'unknown_api_key_org');
    await logAudit('interaction_pushed', actorId, {
        interaction_id: interactionRef.id,
        ecosystem_id,
        organization_id,
        source: context.type
    });
    res.json({ ok: true, interaction_id: interactionRef.id });
});
exports.rejectAccountRequest = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    if (handlePreflight(req, res)) {
        return;
    }
    setCors(res);
    if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
    }
    const adminContext = await requirePlatformAdmin(req, res);
    if (!adminContext) {
        return;
    }
    const requestId = req.body?.request_id;
    const reason = req.body?.reason || '';
    if (!requestId) {
        res.status(400).json({ error: 'request_id is required' });
        return;
    }
    const requestRef = db.collection('account_requests').doc(requestId);
    const requestDoc = await requestRef.get();
    if (!requestDoc.exists) {
        res.status(404).json({ error: 'Account request not found' });
        return;
    }
    const now = new Date().toISOString();
    await requestRef.set({
        status: 'rejected',
        rejection_reason: reason,
        reviewed_at: now,
        reviewed_by: adminContext.uid,
        updated_at: now,
    }, { merge: true });
    await logAudit('access_request_rejected', adminContext.uid, {
        request_id: requestId,
        reason,
    });
    res.json({ ok: true, request_id: requestId });
});
exports.seedLocalReferenceData = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    if (handlePreflight(req, res)) {
        return;
    }
    setCors(res);
    if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
    }
    if (!requireLocalOnlyEnvironment(res)) {
        return;
    }
    const now = new Date().toISOString();
    await db.collection('ecosystems').doc('eco_new_haven').set({
        id: 'eco_new_haven',
        name: 'New Haven Entrepreneurship Network',
        region: 'New Haven, CT',
        settings: {
            interaction_privacy_default: 'restricted',
        },
        pipelines: [],
    }, { merge: true });
    // Seed a deterministic test API key for the Partner API integration tests.
    // The full key stays known ("test-api-key-abc123") so tests can authenticate,
    // but what's persisted is only the SHA-256 hash — matching the production
    // storage format. Production keys are minted via generatePartnerApiKey.
    //
    // Keys live in the organizations/{orgId}/api_keys subcollection —
    // validateApiKey resolves them via a collectionGroup('api_keys') query,
    // so an api_keys array field on the org doc would never authenticate.
    const seedApiKey = async (orgId, keyId, fullKey, label) => {
        await db.collection('organizations').doc(orgId).collection('api_keys').doc(keyId).set({
            id: keyId,
            label,
            prefix: `${fullKey.slice(0, 12)}...${fullKey.slice(-4)}`,
            hash: (0, crypto_1.createHash)('sha256').update(fullKey).digest('hex'),
            created_at: now,
            status: 'active',
        }, { merge: true });
    };
    await db.collection('organizations').doc('org_makehaven').set({
        id: 'org_makehaven',
        name: 'MakeHaven',
        description: 'Local seed ESO organization.',
        tax_status: 'non_profit',
        roles: ['eso'],
        managed_by_ids: [],
        operational_visibility: 'open',
        authorized_eso_ids: [],
        ecosystem_ids: ['eco_new_haven'],
        version: 1,
        status: 'active',
        created_at: now,
        updated_at: now,
    }, { merge: true });
    await seedApiKey('org_makehaven', 'key_test_local_001', 'test-api-key-abc123', 'Local integration test key');
    await db.collection('organizations').doc('org_sbdc').set({
        id: 'org_sbdc',
        name: 'SBDC',
        description: 'Local seed receiving organization.',
        email: 'advisor@sbdc.org',
        tax_status: 'government',
        roles: ['eso'],
        managed_by_ids: [],
        operational_visibility: 'open',
        authorized_eso_ids: [],
        ecosystem_ids: ['eco_new_haven'],
        version: 1,
        status: 'active',
        // suppress_entrepreneur_intro: false means Nexus WILL send the intro to the entrepreneur.
        // Set to true if SBDC manages their own communications with referred clients.
        referral_intake_prefs: {
            suppress_entrepreneur_intro: false,
            intake_contact_email: 'advisor@sbdc.org',
        },
        created_at: now,
        updated_at: now,
    }, { merge: true });
    await db.collection('organizations').doc('org_ct_innovations').set({
        id: 'org_ct_innovations',
        name: 'CT Innovations',
        description: 'Local seed partner ESO organization.',
        tax_status: 'non_profit',
        roles: ['eso'],
        managed_by_ids: [],
        operational_visibility: 'open',
        authorized_eso_ids: [],
        ecosystem_ids: ['eco_new_haven'],
        version: 1,
        status: 'active',
        created_at: now,
        updated_at: now,
    }, { merge: true });
    await db.collection('organizations').doc('org_darkstar').set({
        id: 'org_darkstar',
        name: 'DarkStar Marine',
        description: 'Local seed founder venture.',
        email: 'founder@darkstarmarine.com',
        url: 'https://darkstarmarine.com',
        tax_status: 'for_profit',
        roles: ['startup'],
        demographics: {
            minority_owned: false,
            woman_owned: false,
            veteran_owned: false,
        },
        classification: {
            industry_tags: ['marine', 'manufacturing'],
        },
        external_refs: [],
        managed_by_ids: ['org_ct_innovations'],
        operational_visibility: 'restricted',
        authorized_eso_ids: [],
        ecosystem_ids: ['eco_new_haven'],
        version: 1,
        status: 'active',
        created_at: now,
        updated_at: now,
    }, { merge: true });
    await db.collection('organizations').doc('org_progressable').set({
        id: 'org_progressable',
        name: 'Progressable',
        description: 'Test entrepreneur venture for invite flow testing.',
        email: 'jane.smith@progressable.io',
        url: 'https://progressable.io',
        tax_status: 'for_profit',
        roles: ['startup'],
        demographics: {
            minority_owned: false,
            woman_owned: false,
            veteran_owned: false,
        },
        classification: {
            naics_code: '541511',
            industry_tags: ['Information & Technology'],
        },
        external_refs: [],
        managed_by_ids: [],
        operational_visibility: 'restricted',
        authorized_eso_ids: [],
        ecosystem_ids: ['eco_new_haven'],
        version: 1,
        status: 'active',
        created_at: now,
        updated_at: now,
    }, { merge: true });
    await db.collection('organization_aliases').doc('alias_sbdc').set({
        id: 'alias_sbdc',
        organization_id: 'org_sbdc',
        canonical_name: 'SBDC',
        alias: 'SBDC',
        domain: 'sbdc.org',
        ecosystem_id: 'eco_new_haven',
    }, { merge: true });
    await db.collection('authorized_sender_domains').doc('auth_domain_makehaven').set({
        id: 'auth_domain_makehaven',
        ecosystem_id: 'eco_new_haven',
        organization_id: 'org_makehaven',
        domain: 'makehaven.org',
        is_active: true,
        access_policy: 'approved',
        allow_sender_affiliation: true,
        allow_auto_acknowledgement: true,
        allow_invite_prompt: true,
    }, { merge: true });
    await db.collection('authorized_sender_domains').doc('auth_domain_ctinnovations').set({
        id: 'auth_domain_ctinnovations',
        ecosystem_id: 'eco_new_haven',
        organization_id: 'org_ct_innovations',
        domain: 'ctinnovations.org',
        is_active: true,
        access_policy: 'approved',
        allow_sender_affiliation: true,
        allow_auto_acknowledgement: true,
        allow_invite_prompt: true,
    }, { merge: true });
    await db.collection('inbound_routes').doc('route_newhaven_intro').set({
        id: 'route_newhaven_referral',
        route_address: 'referrals+new-haven@inbound.example.org',
        ecosystem_id: 'eco_new_haven',
        activity_type: 'referral',
        allowed_sender_domains: ['makehaven.org', 'ctinnovations.org'],
        is_active: true,
    }, { merge: true });
    // ── CT consortium federated demo ────────────────────────────────────────────
    // Mirrors the "Connecticut Regional Entrepreneur Community" scenario from the
    // statewide consortium discussion (see docs/federated-demo-plan.md): two
    // independent ESOs with their own systems and API keys, sharing one
    // entrepreneur record through the partner API without a central owner.
    // scripts/demo-federated-walkthrough.mjs runs the agreed prototype spec
    // against these organizations.
    await db.collection('ecosystems').doc('eco_connecticut').set({
        id: 'eco_connecticut',
        name: 'Connecticut Regional Entrepreneur Community',
        region: 'Connecticut',
        settings: {
            interaction_privacy_default: 'restricted',
        },
        pipelines: [],
    }, { merge: true });
    await db.collection('organizations').doc('org_ef').set({
        id: 'org_ef',
        name: 'Entrepreneurship Foundation',
        description: 'Demo consortium ESO — mentoring, business plan competitions, and long-term outcome tracking.',
        tax_status: 'non_profit',
        roles: ['eso'],
        managed_by_ids: [],
        operational_visibility: 'open',
        authorized_eso_ids: [],
        ecosystem_ids: ['eco_connecticut'],
        version: 1,
        status: 'active',
        created_at: now,
        updated_at: now,
    }, { merge: true });
    await db.collection('organizations').doc('org_ipfactory').set({
        id: 'org_ipfactory',
        name: 'IP Factory',
        description: 'Demo consortium ESO — IP matching connecting owners, entrepreneurs, investors, and talent.',
        tax_status: 'non_profit',
        roles: ['eso'],
        managed_by_ids: [],
        operational_visibility: 'open',
        authorized_eso_ids: [],
        ecosystem_ids: ['eco_connecticut'],
        version: 1,
        status: 'active',
        created_at: now,
        updated_at: now,
    }, { merge: true });
    // A third, deliberately unnamed agency so a live demo can improvise a
    // "new organization joins the network" moment without pre-registration.
    await db.collection('organizations').doc('org_new_agency').set({
        id: 'org_new_agency',
        name: 'New Agency (live demo)',
        description: 'Demo consortium slot — plays whichever organization volunteers during a live walkthrough.',
        tax_status: 'non_profit',
        roles: ['eso'],
        managed_by_ids: [],
        operational_visibility: 'open',
        authorized_eso_ids: [],
        ecosystem_ids: ['eco_connecticut'],
        version: 1,
        status: 'active',
        created_at: now,
        updated_at: now,
    }, { merge: true });
    await seedApiKey('org_ef', 'key_demo_ef_001', 'test-api-key-ef-demo001', 'Consortium demo key — Entrepreneurship Foundation');
    await seedApiKey('org_ipfactory', 'key_demo_ipf_001', 'test-api-key-ipf-demo001', 'Consortium demo key — IP Factory');
    await seedApiKey('org_new_agency', 'key_demo_new_001', 'test-api-key-new-demo001', 'Consortium demo key — live-demo agency slot');
    res.json({ ok: true });
});
/**
 * Self-service demo-agency provisioning for the consortium sandbox.
 *
 * POST { name: "Danbury Hackerspace" } → creates a demo ESO org in the
 * eco_connecticut demo ecosystem, mints a random org-scoped API key (returned
 * once, stored only as a SHA-256 hash — same format as generatePartnerApiKey),
 * and returns everything the caller needs to hit the partner API.
 *
 * Gated by requireLocalOnlyEnvironment: available only on emulators or
 * sandboxes that explicitly set ALLOW_LOCAL_ONLY_FUNCTIONS=true. Never
 * enabled in production, where keys are minted by admins via
 * generatePartnerApiKey.
 */
exports.provisionDemoAgency = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    if (handlePreflight(req, res)) {
        return;
    }
    setCors(res);
    if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
    }
    if (!requireLocalOnlyEnvironment(res)) {
        return;
    }
    // This endpoint is public and the repository is public, so without a gate it
    // is an open invitation for bots to mint organizations and API keys against
    // the shared sandbox. Three cheap defences, in order of cost to an attacker:
    //
    //   1. An invite code, shared with the consortium out of band. Absent on a
    //      local emulator (no code configured → open), required anywhere else.
    //   2. Per-IP rate limiting, so a leaked code cannot be used at volume.
    //   3. A hard ceiling on demo organizations, so even a slow trickle cannot
    //      fill the sandbox indefinitely.
    const configuredCode = getRequiredEnv('DEMO_PROVISION_INVITE_CODE');
    if (configuredCode) {
        const provided = (req.body?.invite_code || req.get('X-Demo-Invite-Code') || '').toString();
        if (!(0, exports.secretsMatch)(provided, configuredCode)) {
            res.status(401).json({
                error: 'Invite code is missing or invalid. Ask the network admin for the code shared with the consortium.',
            });
            return;
        }
    }
    const callerIp = (req.get('x-forwarded-for') || req.ip || 'unknown').split(',')[0].trim();
    if (!(await (0, rateLimit_1.enforceRateLimit)(db, `provision:${callerIp}`, 'register', res))) {
        return;
    }
    const MAX_DEMO_ORGS = 250;
    const demoCount = await db.collection('organizations')
        .where('ecosystem_ids', 'array-contains', 'eco_connecticut')
        .count()
        .get()
        .then((s) => s.data().count)
        .catch(() => 0);
    if (demoCount >= MAX_DEMO_ORGS) {
        res.status(503).json({
            error: 'The demo sandbox has reached its organization limit and is due for a purge. Contact the network admin.',
        });
        return;
    }
    const name = (req.body?.name || '').toString().trim().slice(0, 80);
    if (!name) {
        res.status(400).json({ error: 'name is required — e.g. { "name": "Danbury Hackerspace" }' });
        return;
    }
    const now = new Date().toISOString();
    const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 24) || 'agency';
    const orgId = `org_demo_${slug}_${(0, crypto_1.randomBytes)(3).toString('hex')}`;
    const keyMaterial = (0, crypto_1.randomBytes)(24).toString('hex');
    const fullKey = `nxk_demo_${keyMaterial}`;
    await db.collection('organizations').doc(orgId).set({
        id: orgId,
        name,
        description: 'Self-provisioned demo agency (consortium sandbox).',
        tax_status: 'non_profit',
        roles: ['eso'],
        managed_by_ids: [],
        operational_visibility: 'open',
        authorized_eso_ids: [],
        ecosystem_ids: ['eco_connecticut'],
        version: 1,
        status: 'active',
        created_at: now,
        updated_at: now,
    });
    // The partner API refuses any organization that has not signed. A demo
    // organization has no admin to sign for it, so record stand-in signatures;
    // without them the key returned below would be refused on every call.
    const signatures = db.batch();
    for (const { id, ...signature } of await (0, orgSignatures_1.sandboxSignatures)(orgId, 'eco_connecticut', now)) {
        signatures.set(db.collection('org_agreement_acceptances').doc(id), signature);
    }
    await signatures.commit();
    const keyId = `key_${Date.now()}_${(0, crypto_1.randomBytes)(4).toString('hex')}`;
    await db.collection('organizations').doc(orgId).collection('api_keys').doc(keyId).set({
        id: keyId,
        label: `Demo key — ${name}`,
        prefix: `nxk_demo_…${keyMaterial.slice(-4)}`,
        hash: (0, crypto_1.createHash)('sha256').update(fullKey).digest('hex'),
        created_at: now,
        status: 'active',
    });
    res.status(201).json({
        ok: true,
        organization: { id: orgId, name },
        ecosystem_id: 'eco_connecticut',
        api_key: fullKey,
        note: 'Store this key — it is shown once. Use it as the X-Nexus-API-Key header with eso_org_id set to your organization id. Sandbox data is purged periodically.',
    });
});
exports.processInboundEmail = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    if (handlePreflight(req, res)) {
        return;
    }
    setCors(res);
    if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
    }
    if (!requireLocalOnlyEnvironment(res)) {
        return;
    }
    const payload = req.body;
    const result = await processInboundEmailPayload(payload);
    res.json(result);
});
exports.postmarkInboundWebhook = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    if (handlePreflight(req, res)) {
        return;
    }
    setCors(res);
    if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
    }
    const configuredSecret = getRequiredEnv('POSTMARK_INBOUND_WEBHOOK_SECRET');
    if (!configuredSecret) {
        res.status(500).json({ error: 'Postmark inbound secret is not configured' });
        return;
    }
    // Prefer the header — query-string secrets land in request logs. The query
    // fallback remains for existing Postmark configurations.
    const providedSecret = (req.get('x-postmark-webhook-secret') || req.query.secret || '').toString().trim();
    if (!(0, exports.secretsMatch)(providedSecret, configuredSecret)) {
        res.status(401).json({ error: 'Invalid Postmark webhook secret' });
        return;
    }
    const payload = req.body;
    const internalPayload = mapPostmarkInboundToInternal(payload);
    const allowedRecipients = parseCsvEnv('POSTMARK_INBOUND_ALLOWED_RECIPIENTS');
    if (allowedRecipients.length > 0) {
        const routeAddress = normalize(internalPayload.route_address);
        if (!routeAddress || !allowedRecipients.includes(routeAddress)) {
            res.status(403).json({ error: 'Recipient address is not allowlisted' });
            return;
        }
    }
    const result = await processInboundEmailPayload(internalPayload);
    res.json(result);
});
exports.sendQueuedNotices = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    if (handlePreflight(req, res)) {
        return;
    }
    setCors(res);
    if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
    }
    const adminContext = await requirePlatformAdmin(req, res);
    if (!adminContext) {
        return;
    }
    const noticeId = req.body?.notice_id || null;
    const limit = Math.max(1, Math.min(parseInt(req.body?.limit || '10', 10), 25));
    let docs = [];
    if (noticeId) {
        const doc = await db.collection('notice_queue').doc(noticeId).get();
        if (doc.exists) {
            docs = [doc];
        }
    }
    else {
        // sendNotice writes only 'sent' or 'failed' (nothing ever writes
        // 'queued'), so draining must target failed notices or it is a no-op.
        const snapshot = await db.collection('notice_queue')
            .where('status', 'in', ['queued', 'failed'])
            .limit(limit)
            .get();
        // Cap retries so a permanently-bouncing notice doesn't recycle forever.
        docs = snapshot.docs.filter((doc) => (doc.get('retry_count') || 0) < 5);
    }
    const results = [];
    for (const doc of docs) {
        const notice = doc.data();
        try {
            if (['sent', 'suppressed', 'validated'].includes(notice.status))
                continue;
            const sendResult = await sendPostmarkEmail(notice);
            if (sendResult.status === 'suppressed') {
                await doc.ref.update({ status: 'suppressed', last_error: null });
                results.push({ notice_id: doc.id, status: 'suppressed' });
                continue;
            }
            await doc.ref.set({
                status: sendResult.status,
                sent_at: sendResult.status === 'sent' ? new Date().toISOString() : null,
                provider: 'postmark',
                provider_message_id: sendResult.MessageID || null,
                last_error: null,
            }, { merge: true });
            results.push({ notice_id: doc.id, status: sendResult.status });
        }
        catch (error) {
            await doc.ref.set({
                status: 'failed',
                failed_at: new Date().toISOString(),
                retry_count: (doc.get('retry_count') || 0) + 1,
                last_error: error?.message || 'Postmark send failed',
            }, { merge: true });
            results.push({ notice_id: doc.id, status: 'failed', error: error?.message || 'Postmark send failed' });
        }
    }
    res.json({
        ok: true,
        processed: results.length,
        results,
        requested_by: adminContext.uid,
    });
});
exports.previewQueuedNotices = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    if (handlePreflight(req, res)) {
        return;
    }
    setCors(res);
    if (req.method !== 'GET') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
    }
    if (!requireLocalOnlyEnvironment(res)) {
        return;
    }
    const limitParam = typeof req.query.limit === 'string' ? Number(req.query.limit) : 20;
    const limit = Number.isFinite(limitParam) && limitParam > 0 ? Math.min(limitParam, 100) : 20;
    const snapshot = await db.collection('notice_queue')
        .orderBy('created_at', 'desc')
        .limit(limit)
        .get();
    res.json({
        ok: true,
        count: snapshot.size,
        notices: snapshot.docs.map((doc) => {
            const notice = doc.data();
            return {
                id: doc.id,
                type: notice.type || 'unknown',
                status: notice.status || 'unknown',
                to_email: notice.to_email || null,
                created_at: notice.created_at || null,
                payload: notice.payload || {},
                rendered: renderNoticeContent(notice),
            };
        }),
    });
});
// ─── Network view — the redacting read path (see privacy/policy.ts) ──────────
var networkView_2 = require("./privacy/networkView");
Object.defineProperty(exports, "getNetworkView", { enumerable: true, get: function () { return networkView_2.getNetworkView; } });
Object.defineProperty(exports, "getNetworkStats", { enumerable: true, get: function () { return networkView_2.getNetworkStats; } });
var networkChoice_1 = require("./networkChoice");
Object.defineProperty(exports, "networkChoice", { enumerable: true, get: function () { return networkChoice_1.networkChoice; } });
// ─── Consent notice for people staff add by hand (no partner system needed) ──
var notifyOnCreate_1 = require("./consent/notifyOnCreate");
Object.defineProperty(exports, "onPersonCreatedNotifyConsent", { enumerable: true, get: function () { return notifyOnCreate_1.onPersonCreatedNotifyConsent; } });
// ─── Partner API — ESO integration (CiviCRM ↔ Nexus) ─────────────────────────
var partnerApi_1 = require("./partnerApi");
Object.defineProperty(exports, "partnerUpsertPerson", { enumerable: true, get: function () { return partnerApi_1.partnerUpsertPerson; } });
Object.defineProperty(exports, "partnerUpsertOrganization", { enumerable: true, get: function () { return partnerApi_1.partnerUpsertOrganization; } });
Object.defineProperty(exports, "partnerGetPerson", { enumerable: true, get: function () { return partnerApi_1.partnerGetPerson; } });
Object.defineProperty(exports, "partnerRegisterWebhook", { enumerable: true, get: function () { return partnerApi_1.partnerRegisterWebhook; } });
Object.defineProperty(exports, "onInteractionCreatedDeliverWebhooks", { enumerable: true, get: function () { return partnerApi_1.onInteractionCreatedDeliverWebhooks; } });
Object.defineProperty(exports, "onReferralWrittenDeliverWebhooks", { enumerable: true, get: function () { return partnerApi_1.onReferralWrittenDeliverWebhooks; } });
// Founder consent: the terms, the hosted consent page, partner-created links
Object.defineProperty(exports, "consentAccept", { enumerable: true, get: function () { return partnerApi_1.consentAccept; } });
Object.defineProperty(exports, "getConsentTerms", { enumerable: true, get: function () { return partnerApi_1.getConsentTerms; } });
Object.defineProperty(exports, "getConsentSession", { enumerable: true, get: function () { return partnerApi_1.getConsentSession; } });
Object.defineProperty(exports, "partnerCreateConsentLink", { enumerable: true, get: function () { return partnerApi_1.partnerCreateConsentLink; } });
// OIDC/SSO: any ESO can register their OAuth server; MakeHaven is just one instance
Object.defineProperty(exports, "partnerRegisterOidcProvider", { enumerable: true, get: function () { return partnerApi_1.partnerRegisterOidcProvider; } });
Object.defineProperty(exports, "oidcGetProviders", { enumerable: true, get: function () { return partnerApi_1.oidcGetProviders; } });
Object.defineProperty(exports, "oidcGetProvider", { enumerable: true, get: function () { return partnerApi_1.oidcGetProvider; } });
Object.defineProperty(exports, "oidcExchangeToken", { enumerable: true, get: function () { return partnerApi_1.oidcExchangeToken; } });
Object.defineProperty(exports, "oidcLinkAccount", { enumerable: true, get: function () { return partnerApi_1.oidcLinkAccount; } });
// Participation: track ESO program/membership participation generically
Object.defineProperty(exports, "partnerUpsertParticipation", { enumerable: true, get: function () { return partnerApi_1.partnerUpsertParticipation; } });
// Referrals and activity from partner systems
Object.defineProperty(exports, "partnerCreateReferral", { enumerable: true, get: function () { return partnerApi_1.partnerCreateReferral; } });
Object.defineProperty(exports, "partnerUpdateReferral", { enumerable: true, get: function () { return partnerApi_1.partnerUpdateReferral; } });
Object.defineProperty(exports, "partnerListReferrals", { enumerable: true, get: function () { return partnerApi_1.partnerListReferrals; } });
Object.defineProperty(exports, "partnerListDestinations", { enumerable: true, get: function () { return partnerApi_1.partnerListDestinations; } });
Object.defineProperty(exports, "partnerLogActivity", { enumerable: true, get: function () { return partnerApi_1.partnerLogActivity; } });
// ─── Identity resolution: admin-reviewed merge / unmerge ────────────────────
var recordMerge_1 = require("./recordMerge");
Object.defineProperty(exports, "mergeRecords", { enumerable: true, get: function () { return recordMerge_1.mergeRecords; } });
Object.defineProperty(exports, "unmergeRecords", { enumerable: true, get: function () { return recordMerge_1.unmergeRecords; } });
// ─── Referral one-click email actions ───────────────────────────────────────
const actionConfirmHtml = (title, body, manageUrl) => `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title} — Entrepreneurship Nexus</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #f9fafb; margin: 0; display: flex; align-items: center; justify-content: center; min-height: 100vh; }
    .card { background: #fff; border-radius: 10px; padding: 40px 48px; max-width: 480px; width: 100%; text-align: center; box-shadow: 0 2px 12px rgba(0,0,0,0.08); }
    h1 { font-size: 22px; color: #1a1a2e; margin: 0 0 12px; }
    p { font-size: 15px; color: #374151; line-height: 1.6; margin: 0 0 24px; }
    a { display: inline-block; background: #1a1a2e; color: #fff; text-decoration: none; padding: 10px 24px; border-radius: 6px; font-size: 14px; font-weight: bold; }
  </style>
</head>
<body>
  <div class="card">
    <h1>${title}</h1>
    <p>${body}</p>
    <a href="${manageUrl}">Open Referral Workspace</a>
  </div>
</body>
</html>`;
// Confirmation page shown on GET before any state changes. Email scanners and
// link prefetchers issue GETs, so the mutation only happens on the POST the
// human triggers with the button below.
const actionPromptHtml = (title, body, token, buttonLabel) => `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title} — Entrepreneurship Nexus</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; background: #f9fafb; margin: 0; display: flex; align-items: center; justify-content: center; min-height: 100vh; }
    .card { background: #fff; border-radius: 10px; padding: 40px 48px; max-width: 480px; width: 100%; text-align: center; box-shadow: 0 2px 12px rgba(0,0,0,0.08); }
    h1 { font-size: 22px; color: #1a1a2e; margin: 0 0 12px; }
    p { font-size: 15px; color: #374151; line-height: 1.6; margin: 0 0 24px; }
    button { background: #1a1a2e; color: #fff; border: none; padding: 12px 28px; border-radius: 6px; font-size: 15px; font-weight: bold; cursor: pointer; }
  </style>
</head>
<body>
  <div class="card">
    <h1>${title}</h1>
    <p>${body}</p>
    <form method="POST">
      <input type="hidden" name="token" value="${token}">
      <button type="submit">${buttonLabel}</button>
    </form>
  </div>
</body>
</html>`;
exports.referralEmailAction = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    setCors(res);
    if (req.method !== 'GET' && req.method !== 'POST') {
        res.status(405).send('Method not allowed');
        return;
    }
    const token = (req.method === 'POST' ? req.body?.token : req.query?.token);
    if (!token || typeof token !== 'string' || !/^[0-9a-f]{64}$/.test(token)) {
        res.status(400).send(actionConfirmHtml('Invalid link', 'This action link is not valid. Please open the referral workspace to take action.', getReferralManageUrl(null)));
        return;
    }
    const tokenDoc = await db.collection('referral_action_tokens').doc(token).get();
    if (!tokenDoc.exists) {
        res.status(404).send(actionConfirmHtml('Link not found', 'This action link was not found or has already expired.', getReferralManageUrl(null)));
        return;
    }
    const tokenData = tokenDoc.data();
    const manageUrl = getReferralManageUrl(tokenData.ecosystem_id || null);
    if (tokenData.used_at) {
        res.status(200).send(actionConfirmHtml('Already actioned', 'This link has already been used. The referral status has been updated.', manageUrl));
        return;
    }
    if (isExpired(tokenData.expires_at)) {
        res.status(410).send(actionConfirmHtml('Link expired', 'This action link has expired (links are valid for 7 days). Please sign in to update the referral status.', manageUrl));
        return;
    }
    const referralId = tokenData.referral_id;
    const action = tokenData.action;
    const referralDoc = await db.collection('referrals').doc(referralId).get();
    if (!referralDoc.exists) {
        res.status(404).send(actionConfirmHtml('Referral not found', 'The referral associated with this link could not be found.', manageUrl));
        return;
    }
    const now = new Date().toISOString();
    const currentStatus = referralDoc.get('status') || 'pending';
    // GET never mutates — it renders a confirm page whose button POSTs back.
    if (req.method === 'GET') {
        if (action === 'accept') {
            res.status(200).send(actionPromptHtml('Accept this referral?', 'Confirm to accept this referral. The referring organization will be notified.', token, 'Accept Referral'));
            return;
        }
        if (action === 'complete') {
            res.status(200).send(actionPromptHtml('Mark this referral complete?', 'Confirm to mark this referral as complete. You can add outcome details in the workspace afterwards.', token, 'Mark Complete'));
            return;
        }
        res.status(400).send(actionConfirmHtml('Unknown action', 'This action link is not recognized.', manageUrl));
        return;
    }
    if (action === 'accept') {
        if (currentStatus === 'accepted' || currentStatus === 'completed') {
            await tokenDoc.ref.update({ used_at: now });
            res.status(200).send(actionConfirmHtml('Already accepted', 'This referral has already been accepted. You can open the workspace to add notes or mark it complete.', manageUrl));
            return;
        }
        if (currentStatus === 'rejected') {
            res.status(409).send(actionConfirmHtml('Referral was declined', 'This referral was declined and can no longer be accepted from an email link. Open the workspace if this needs to change.', manageUrl));
            return;
        }
        await referralDoc.ref.update({ status: 'accepted', accepted_at: now });
        await tokenDoc.ref.update({ used_at: now });
        await logAudit('referral_email_accepted', 'email_action', { referral_id: referralId, token_prefix: token.slice(0, 8) });
        res.status(200).send(actionConfirmHtml('Referral accepted', 'You\'ve accepted this referral. The referring organization will be notified. Open the workspace to add notes or assign it to a team member.', manageUrl));
        return;
    }
    if (action === 'complete') {
        if (currentStatus === 'completed') {
            await tokenDoc.ref.update({ used_at: now });
            res.status(200).send(actionConfirmHtml('Already completed', 'This referral has already been marked as complete.', manageUrl));
            return;
        }
        if (currentStatus === 'rejected') {
            res.status(409).send(actionConfirmHtml('Referral was declined', 'This referral was declined and cannot be marked complete from an email link.', manageUrl));
            return;
        }
        // One-click complete from pending is intentional — record the implied
        // acceptance so the SLA clock has a value.
        const updates = { status: 'completed', closed_at: now, outcome: 'completed_via_email' };
        if (currentStatus === 'pending')
            updates.accepted_at = now;
        await referralDoc.ref.update(updates);
        await tokenDoc.ref.update({ used_at: now });
        await logAudit('referral_email_completed', 'email_action', { referral_id: referralId, token_prefix: token.slice(0, 8) });
        res.status(200).send(actionConfirmHtml('Referral marked complete', 'This referral has been marked as complete. You can open the workspace to add outcome details or notes.', manageUrl));
        return;
    }
    res.status(400).send(actionConfirmHtml('Unknown action', 'This action link is not recognized.', manageUrl));
});
// ─── Partner API Keys — server-side generation ──────────────────────────────
/**
 * Mints a new Partner API key for the given organization and returns the
 * full key value to the caller exactly once. Only the SHA-256 hash and a
 * display prefix are persisted — the full key is never stored in Firestore.
 *
 * Authorization: platform admin, OR an ESO operator (eso_admin / eso_staff /
 * eso_coach) whose own organization_id matches the target orgId.
 *
 * This replaces the prior client-side generator that used Math.random() and
 * stored the truncated display prefix as the validation target (which was
 * forgeable from any readable org doc).
 */
exports.generatePartnerApiKey = (0, https_1.onCall)(async (request) => {
    const { auth } = request;
    if (!auth) {
        throw new https_1.HttpsError('unauthenticated', 'The function must be called while authenticated.');
    }
    const { orgId, label } = (request.data || {});
    if (!orgId || typeof orgId !== 'string') {
        throw new https_1.HttpsError('invalid-argument', 'orgId is required');
    }
    const cleanLabel = (label || '').trim() || 'Partner API key';
    // Authorize caller.
    const personSnap = await db.collection('people').doc(auth.uid).get();
    if (!personSnap.exists) {
        throw new https_1.HttpsError('permission-denied', 'No Nexus person record.');
    }
    const person = personSnap.data();
    const role = person.system_role;
    const callerOrgId = person.organization_id || person.primary_organization_id;
    const isPlatform = role === 'platform_admin';
    // Keys identify every action an organization takes in the network, so
    // they are issued by its admin — the person who signed the membership terms.
    const isEsoAdminAtOrg = role === 'eso_admin' && callerOrgId === orgId;
    if (!isPlatform && !isEsoAdminAtOrg) {
        throw new https_1.HttpsError('permission-denied', 'Only an admin of this organization can create its API keys.');
    }
    const orgRef = db.collection('organizations').doc(orgId);
    const orgSnap = await orgRef.get();
    if (!orgSnap.exists) {
        throw new https_1.HttpsError('not-found', 'Organization not found.');
    }
    // An organization connects only after signing the network's agreements in
    // every network it belongs to (membership, compact, data usage).
    const controls = await (0, pilotAccess_1.control)(db, orgId).get();
    if (controls.get('suspended') || controls.get('integration_paused') || orgSnap.get('status') === 'archived') {
        throw new https_1.HttpsError('failed-precondition', 'Integration is paused.');
    }
    const orgEcosystems = (orgSnap.get('ecosystem_ids') || []).filter(Boolean);
    if (orgEcosystems.length === 0) {
        throw new https_1.HttpsError('failed-precondition', 'This organization is not a member of any network yet.');
    }
    for (const ecosystemId of orgEcosystems) {
        const status = await (0, orgSignatures_1.getOrgSignatureStatus)(db, orgId, ecosystemId);
        if (!status.signed) {
            throw new https_1.HttpsError('failed-precondition', `Sign the network agreements before creating an API key (missing for ${ecosystemId}: ${status.missing.join(', ')}).`);
        }
    }
    // 32 bytes → 64 hex chars of entropy. Never touches disk.
    const keyMaterial = (0, crypto_1.randomBytes)(32).toString('hex');
    // The prefix says which environment issued the key (sk_live_ production,
    // sk_test_ sandbox), so a key sent to the wrong one can be named as such.
    const keyPrefix = (0, environment_1.apiKeyPrefixFor)((0, environment_1.environmentForProject)(getProjectId()));
    const fullKey = `${keyPrefix}${keyMaterial}`;
    const hash = (0, crypto_1.createHash)('sha256').update(fullKey).digest('hex');
    const prefix = `${keyPrefix}${keyMaterial.substring(0, 4)}...${keyMaterial.substring(keyMaterial.length - 4)}`;
    const newKey = {
        id: `key_${Date.now()}_${(0, crypto_1.randomBytes)(4).toString('hex')}`,
        label: cleanLabel,
        prefix,
        hash,
        created_at: new Date().toISOString(),
        status: 'active',
    };
    await orgRef.collection('api_keys').doc(newKey.id).set(newKey);
    await orgRef.update({ updated_at: new Date().toISOString() });
    await logAudit('partner_api_key_generated', auth.uid, {
        org_id: orgId,
        key_id: newKey.id,
        label: cleanLabel,
    });
    return {
        id: newKey.id,
        label: newKey.label,
        prefix: newKey.prefix,
        created_at: newKey.created_at,
        status: newKey.status,
        full_key: fullKey,
    };
});
// ─── Organization Claim / Affiliation Request ────────────────────────────────
//
// Called by an authenticated entrepreneur who sees a domain-matched org on their
// portal and wants to affiliate with it.
//
// Unclaimed (no other active members):  link immediately, no approval needed.
// Claimed   (others already in org):    create a pending account_request that
//                                        ESO admins / platform admins see in
//                                        User Management and can approve.
exports.claimOrganization = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    if (handlePreflight(req, res))
        return;
    setCors(res);
    if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
    }
    const token = getBearerToken(req);
    if (!token) {
        res.status(401).json({ error: 'Authentication required' });
        return;
    }
    const orgId = req.body?.org_id || '';
    const ecosystemId = req.body?.ecosystem_id || '';
    if (!orgId || !ecosystemId) {
        res.status(400).json({ error: 'org_id and ecosystem_id are required' });
        return;
    }
    try {
        const decoded = await admin.auth().verifyIdToken(token);
        if (await (0, pilotAccess_1.staffPaused)(db, decoded.uid)) {
            res.status(403).json({ error: 'Organization suspended' });
            return;
        }
        const authUser = await admin.auth().getUser(decoded.uid);
        const authEmail = normalize(authUser.email);
        if (!authEmail) {
            res.status(400).json({ error: 'Authenticated account must have an email address' });
            return;
        }
        // Resolve person record
        const existingPerson = await findExistingPersonByEmail(authEmail);
        const personRef = existingPerson?.ref || db.collection('people').doc(decoded.uid);
        const personDoc = await personRef.get();
        if (!personDoc.exists) {
            res.status(404).json({ error: 'Person record not found. Complete your profile first.' });
            return;
        }
        const person = personDoc.data();
        // Ensure org exists
        const orgDoc = await db.collection('organizations').doc(orgId).get();
        if (!orgDoc.exists) {
            res.status(404).json({ error: 'Organization not found' });
            return;
        }
        const org = orgDoc.data();
        // Prevent duplicate requests
        const pendingRequest = await db.collection('account_requests')
            .where('auth_uid', '==', decoded.uid)
            .where('requested_organization_id', '==', orgId)
            .where('status', '==', 'pending')
            .limit(1)
            .get();
        if (!pendingRequest.empty) {
            res.status(409).json({
                error: 'You already have a pending request to join this organization.',
                status: 'already_pending',
            });
            return;
        }
        // Check if org already has other active members (excluding this user)
        const existingMembers = await db.collection('people')
            .where('organization_id', '==', orgId)
            .get();
        const otherMembers = existingMembers.docs.filter((doc) => doc.id !== personRef.id && doc.data().email !== authEmail);
        const now = new Date().toISOString();
        if (otherMembers.length === 0) {
            // ── Unclaimed: link directly ────────────────────────────────────────────
            await personRef.set({
                organization_id: orgId,
                primary_organization_id: orgId,
                updated_at: now,
            }, { merge: true });
            // Update or create membership with the org
            const membershipId = `${personRef.id}_${ecosystemId}_${orgId}`;
            await db.collection('person_memberships').doc(membershipId).set({
                id: membershipId,
                person_id: personRef.id,
                ecosystem_id: ecosystemId,
                organization_id: orgId,
                system_role: person.system_role || 'entrepreneur',
                status: 'active',
                joined_at: now,
            }, { merge: true });
            // Revoke the bare _none membership so it doesn't shadow the org-scoped one
            const bareMembershipId = `${personRef.id}_${ecosystemId}_none`;
            const bareMembership = await db.collection('person_memberships').doc(bareMembershipId).get();
            if (bareMembership.exists && bareMembership.data()?.system_role === 'entrepreneur') {
                await bareMembership.ref.set({ status: 'revoked', updated_at: now }, { merge: true });
            }
            // Refresh Firebase claims with the new org context
            const authUid = person.auth_uid || decoded.uid;
            await admin.auth().setCustomUserClaims(authUid, {
                nexus_role: person.system_role || 'entrepreneur',
                nexus_org_id: orgId,
                nexus_ecosystem_id: ecosystemId,
            });
            await logAudit('org_claimed', decoded.uid, { org_id: orgId, ecosystem_id: ecosystemId });
            res.json({ ok: true, status: 'claimed', org_id: orgId, org_name: org.name });
        }
        else {
            // ── Claimed: create a pending affiliation request ───────────────────────
            const requestRef = db.collection('account_requests').doc(decoded.uid);
            await requestRef.set({
                id: decoded.uid,
                auth_uid: decoded.uid,
                email: authEmail,
                first_name: person.first_name || 'New',
                last_name: person.last_name || 'User',
                requested_role: person.system_role || 'entrepreneur',
                requested_organization_id: orgId,
                requested_ecosystem_id: ecosystemId,
                status: 'pending',
                note: `Requesting to join "${org.name}" — their email domain matches this account (${authEmail}). ${otherMembers.length} existing member(s) on record.`,
                created_at: now,
                updated_at: now,
            }, { merge: true });
            await logAudit('org_affiliation_requested', decoded.uid, {
                org_id: orgId,
                ecosystem_id: ecosystemId,
                existing_member_count: otherMembers.length,
            });
            res.json({ ok: true, status: 'pending', org_id: orgId, org_name: org.name });
        }
    }
    catch (err) {
        console.error('claimOrganization error', err);
        res.status(500).json({ error: err?.message || 'Unable to process organization claim' });
    }
});
// ─── My Notice History ───────────────────────────────────────────────────────
// Returns outbound emails the platform has sent to the authenticated user.
exports.getMyNoticeHistory = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    if (handlePreflight(req, res))
        return;
    setCors(res);
    if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
    }
    const token = getBearerToken(req);
    if (!token) {
        res.status(401).json({ error: 'Authentication required' });
        return;
    }
    try {
        const decoded = await admin.auth().verifyIdToken(token);
        if (await (0, pilotAccess_1.staffPaused)(db, decoded.uid)) {
            res.status(403).json({ error: 'Organization suspended' });
            return;
        }
        const authUser = await admin.auth().getUser(decoded.uid);
        const email = normalize(authUser.email);
        if (!email) {
            res.status(400).json({ error: 'No email on account' });
            return;
        }
        const snap = await db.collection('notice_queue')
            .where('to_email', '==', email)
            .orderBy('created_at', 'desc')
            .limit(50)
            .get();
        const notices = snap.docs.map((doc) => {
            const d = doc.data();
            return {
                id: d.id,
                type: d.type,
                status: d.status,
                created_at: d.created_at,
                sent_at: d.sent_at || null,
            };
        });
        res.json({ ok: true, notices });
    }
    catch {
        res.status(401).json({ error: 'Invalid authentication token' });
    }
});
// ─── Request Data Removal ────────────────────────────────────────────────────
// Logs a removal request to audit_logs and notifies platform admins.
// Does not delete data automatically — a human reviews and acts.
exports.requestDataRemoval = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    if (handlePreflight(req, res))
        return;
    setCors(res);
    if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
    }
    const token = getBearerToken(req);
    if (!token) {
        res.status(401).json({ error: 'Authentication required' });
        return;
    }
    try {
        const decoded = await admin.auth().verifyIdToken(token);
        if (await (0, pilotAccess_1.staffPaused)(db, decoded.uid)) {
            res.status(403).json({ error: 'Organization suspended' });
            return;
        }
        const authUser = await admin.auth().getUser(decoded.uid);
        const email = normalize(authUser.email);
        if (!email) {
            res.status(400).json({ error: 'No email on account' });
            return;
        }
        // Prevent duplicate pending requests
        const existing = await db.collection('audit_logs')
            .where('action', '==', 'data_removal_requested')
            .where('actor_person_id', '==', decoded.uid)
            .orderBy('created_at', 'desc')
            .limit(1)
            .get();
        if (!existing.empty) {
            const lastRequest = existing.docs[0].data();
            res.json({ ok: true, already_pending: true, requested_at: lastRequest.created_at });
            return;
        }
        const now = new Date().toISOString();
        await logAudit('data_removal_requested', decoded.uid, { email, requested_at: now });
        // Notify platform admins
        const adminsSnap = await db.collection('people')
            .where('system_role', '==', 'platform_admin')
            .limit(5)
            .get();
        for (const adminDoc of adminsSnap.docs) {
            const adminEmail = normalize(adminDoc.data().email);
            if (adminEmail) {
                await sendNotice('data_removal_request', adminEmail, {
                    requester_email: email,
                    requester_uid: decoded.uid,
                    requested_at: now,
                }, { dedupeKey: `data-removal:${decoded.uid}` });
            }
        }
        res.json({ ok: true, already_pending: false, requested_at: now });
    }
    catch {
        res.status(401).json({ error: 'Invalid authentication token' });
    }
});
// ─── Consent Access Request ─────────────────────────────────────────────────
// ESO staff calls this to request access to a company's cross-ESO records.
// Sends an email to company admins with approve/decline links.
exports.requestConsentAccess = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    if (handlePreflight(req, res))
        return;
    setCors(res);
    if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
    }
    const token = getBearerToken(req);
    if (!token) {
        res.status(401).json({ error: 'Authentication required' });
        return;
    }
    try {
        const decoded = await admin.auth().verifyIdToken(token);
        if (await (0, pilotAccess_1.staffPaused)(db, decoded.uid)) {
            res.status(403).json({ error: 'Organization suspended' });
            return;
        }
        const { organization_id, // The company being requested access to
        ecosystem_id, request_message, } = req.body || {};
        if (!organization_id || !ecosystem_id) {
            res.status(400).json({ error: 'organization_id and ecosystem_id are required' });
            return;
        }
        // Resolve requester's person record and org (ESO)
        const personSnap = await db.collection('people').where('auth_uid', '==', decoded.uid).limit(1).get();
        if (personSnap.empty) {
            res.status(404).json({ error: 'Requester person record not found' });
            return;
        }
        const requesterPerson = personSnap.docs[0].data();
        const requesterPersonId = personSnap.docs[0].id;
        const requestingEsoId = requesterPerson.primary_organization_id;
        if (!requestingEsoId) {
            res.status(400).json({ error: 'Requester has no organization' });
            return;
        }
        // Prevent duplicate pending requests
        const existing = await db.collection('consent_requests')
            .where('resource_id', '==', organization_id)
            .where('requesting_eso_id', '==', requestingEsoId)
            .where('status', '==', 'pending')
            .limit(1)
            .get();
        if (!existing.empty) {
            res.status(409).json({ error: 'A pending access request already exists', request_id: existing.docs[0].id });
            return;
        }
        // Create request record
        const now = new Date().toISOString();
        const requestId = `creq_${Date.now()}_${(0, crypto_1.randomBytes)(4).toString('hex')}`;
        await db.collection('consent_requests').doc(requestId).set({
            ecosystem_id,
            resource_id: organization_id,
            requesting_eso_id: requestingEsoId,
            requested_by_person_id: requesterPersonId,
            requested_access_level: 'read',
            status: 'pending',
            requested_at: now,
            request_message: request_message || null,
        });
        // Build approve / decline action tokens
        const approveToken = (0, crypto_1.randomBytes)(32).toString('hex');
        const declineToken = (0, crypto_1.randomBytes)(32).toString('hex');
        const expires = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(); // 30 days
        await db.collection('consent_action_tokens').doc(approveToken).set({
            request_id: requestId,
            action: 'approve',
            created_at: now,
            expires_at: expires,
            used_at: null,
        });
        await db.collection('consent_action_tokens').doc(declineToken).set({
            request_id: requestId,
            action: 'decline',
            created_at: now,
            expires_at: expires,
            used_at: null,
        });
        // Resolve names
        const orgSnap = await db.collection('organizations').doc(organization_id).get();
        const esoSnap = await db.collection('organizations').doc(requestingEsoId).get();
        const companyName = orgSnap.exists ? (orgSnap.data()?.name || 'your company') : 'your company';
        const esoName = esoSnap.exists ? (esoSnap.data()?.name || 'a partner organization') : 'a partner organization';
        const ecosystemName = await getEcosystemName(ecosystem_id);
        const manageUrl = `${getAppBaseUrl()}?view=my_org&tab=privacy`;
        const approveUrl = `${getFunctionsBaseUrl()}/consentEmailAction?token=${approveToken}`;
        const declineUrl = `${getFunctionsBaseUrl()}/consentEmailAction?token=${declineToken}`;
        // Find company admins / founders to notify
        const membersSnap = await db.collection('person_memberships')
            .where('organization_id', '==', organization_id)
            .where('ecosystem_id', '==', ecosystem_id)
            .get();
        const adminPersonIds = membersSnap.docs
            .filter(d => ['admin', 'owner', 'founder'].includes(d.data().role || ''))
            .map(d => d.data().person_id);
        // Fallback: notify anyone linked to the org
        const notifyIds = adminPersonIds.length ? adminPersonIds : membersSnap.docs.map(d => d.data().person_id);
        const notifiedEmails = new Set();
        for (const personId of notifyIds) {
            const pSnap = await db.collection('people').doc(personId).get();
            if (!pSnap.exists)
                continue;
            const email = normalize(pSnap.data()?.email);
            if (!email || notifiedEmails.has(email))
                continue;
            notifiedEmails.add(email);
            await sendNotice('consent_access_request', email, {
                sending_org_id: requestingEsoId,
                company_name: companyName,
                requesting_eso_name: esoName,
                request_message: request_message || null,
                ecosystem_name: ecosystemName,
                approve_url: approveUrl,
                decline_url: declineUrl,
                manage_url: manageUrl,
            }, { dedupeKey: `consent-request:${requestId}:${email}` });
        }
        await logAudit('consent_access_requested', requesterPersonId, {
            request_id: requestId,
            organization_id,
            requesting_eso_id: requestingEsoId,
            ecosystem_id,
        });
        res.json({ ok: true, request_id: requestId, notified: notifiedEmails.size });
    }
    catch (err) {
        console.error('requestConsentAccess error', err);
        res.status(500).json({ error: err?.message || 'Internal error' });
    }
});
// ─── Consent Email Action (approve / decline from email link) ───────────────
exports.consentEmailAction = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    setCors(res);
    if (req.method !== 'GET' && req.method !== 'POST') {
        res.status(405).send('Method not allowed');
        return;
    }
    const token = (req.method === 'POST' ? req.body?.token : req.query['token']);
    if (!token || typeof token !== 'string' || !/^[0-9a-zA-Z_-]{16,128}$/.test(token)) {
        res.status(400).send('Missing or invalid token');
        return;
    }
    const tokenSnap = await db.collection('consent_action_tokens').doc(token).get();
    if (!tokenSnap.exists) {
        res.status(404).send('Token not found or expired');
        return;
    }
    const tokenData = tokenSnap.data();
    if (tokenData.used_at) {
        res.status(410).send('This link has already been used');
        return;
    }
    if (new Date(tokenData.expires_at) < new Date()) {
        res.status(410).send('This link has expired');
        return;
    }
    const requestId = tokenData.request_id;
    const action = tokenData.action;
    const requestSnap = await db.collection('consent_requests').doc(requestId).get();
    if (!requestSnap.exists) {
        res.status(404).send('Request not found');
        return;
    }
    const requestData = requestSnap.data();
    if (requestData.status !== 'pending') {
        res.status(410).send(`This request has already been ${requestData.status}`);
        return;
    }
    // GET never mutates: consent grants must not fire from mail-scanner
    // prefetches. Render a confirm page whose button POSTs back.
    if (req.method === 'GET') {
        res.status(200).send(actionPromptHtml(action === 'approve' ? 'Approve data sharing?' : 'Decline this request?', action === 'approve'
            ? 'Confirm to grant the requesting organization access to your operational data. You can revoke this at any time from the Privacy Dashboard.'
            : 'Confirm to decline this data-sharing request.', token, action === 'approve' ? 'Approve Access' : 'Decline Request'));
        return;
    }
    const now = new Date().toISOString();
    await db.collection('consent_action_tokens').doc(token).update({ used_at: now });
    await db.collection('consent_requests').doc(requestId).update({
        status: action === 'approve' ? 'approved' : 'declined',
        responded_at: now,
        responded_by_person_id: 'email_action', // No auth available via email link
    });
    if (action === 'approve') {
        // Create consent policy
        const policyId = `pol_${requestId}`;
        await db.collection('consent_policies').doc(policyId).set({
            resource_id: requestData.resource_id,
            viewer_id: requestData.requesting_eso_id,
            resource_type: 'organization',
            access_level: requestData.requested_access_level || 'read',
            is_active: true,
            updated_at: now,
            granted_via: 'eso_request',
            request_id: requestId,
        });
        await db.collection('consent_events').doc(`evt_${policyId}`).set({
            resource_id: requestData.resource_id,
            viewer_id: requestData.requesting_eso_id,
            actor_id: 'email_action',
            action: 'granted',
            timestamp: now,
            new_access_level: requestData.requested_access_level || 'read',
            reason: 'Approved via email consent link',
            granted_via: 'eso_request',
            override_reason: null,
        });
        // Notify the requesting ESO
        const esoMembersSnap = await db.collection('person_memberships')
            .where('organization_id', '==', requestData.requesting_eso_id)
            .where('ecosystem_id', '==', requestData.ecosystem_id)
            .get();
        const requesterPersonId = requestData.requested_by_person_id;
        const pSnap = await db.collection('people').doc(requesterPersonId).get();
        const requesterEmail = normalize(pSnap.exists ? pSnap.data()?.email : null);
        const orgSnap = await db.collection('organizations').doc(requestData.resource_id).get();
        const companyName = orgSnap.exists ? (orgSnap.data()?.name || 'the company') : 'the company';
        const ecosystemName = await getEcosystemName(requestData.ecosystem_id);
        if (requesterEmail) {
            await sendNotice('consent_access_approved', requesterEmail, {
                company_name: companyName,
                ecosystem_name: ecosystemName,
                manage_url: getAppBaseUrl(),
            }, { dedupeKey: `consent-approved:${requestId}` });
        }
        res.send(`
      <html><body style="font-family:sans-serif;text-align:center;padding:40px;">
        <h2 style="color:#16a34a;">Access Approved</h2>
        <p>You have approved data sharing for ${companyName}. The requesting organization will be notified.</p>
        <p><a href="${getAppBaseUrl()}?view=my_org&tab=privacy" style="color:#4f46e5;">Manage privacy settings →</a></p>
      </body></html>
    `);
    }
    else {
        res.send(`
      <html><body style="font-family:sans-serif;text-align:center;padding:40px;">
        <h2 style="color:#dc2626;">Access Declined</h2>
        <p>The access request has been declined. No data has been shared.</p>
        <p><a href="${getAppBaseUrl()}?view=my_org&tab=privacy" style="color:#4f46e5;">Manage privacy settings →</a></p>
      </body></html>
    `);
    }
});
// ─── Ecosystem Manager Consent Override ─────────────────────────────────────
// Ecosystem managers can grant access to any company's records with a mandatory
// reason — logged transparently in the consent audit history visible to the company.
exports.managerConsentOverride = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    if (handlePreflight(req, res))
        return;
    setCors(res);
    if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
    }
    const token = getBearerToken(req);
    if (!token) {
        res.status(401).json({ error: 'Authentication required' });
        return;
    }
    try {
        const decoded = await admin.auth().verifyIdToken(token);
        if (await (0, pilotAccess_1.staffPaused)(db, decoded.uid)) {
            res.status(403).json({ error: 'Organization suspended' });
            return;
        }
        const { organization_id, // Company being granted to
        eso_id, // ESO being granted access
        access_level = 'read', override_reason, ecosystem_id, } = req.body || {};
        if (!organization_id || !eso_id || !override_reason || !ecosystem_id) {
            res.status(400).json({ error: 'organization_id, eso_id, override_reason, and ecosystem_id are required' });
            return;
        }
        // Verify requester is ecosystem_manager or platform_admin
        const personSnap = await db.collection('people').where('auth_uid', '==', decoded.uid).limit(1).get();
        if (personSnap.empty) {
            res.status(404).json({ error: 'Person record not found' });
            return;
        }
        const managerPerson = personSnap.docs[0].data();
        const managerPersonId = personSnap.docs[0].id;
        const managerRole = managerPerson.system_role || '';
        if (!['ecosystem_manager', 'platform_admin'].includes(managerRole)) {
            res.status(403).json({ error: 'Only ecosystem managers can override consent' });
            return;
        }
        const now = new Date().toISOString();
        const policyId = `pol_override_${organization_id}_${eso_id}`;
        await db.collection('consent_policies').doc(policyId).set({
            resource_id: organization_id,
            viewer_id: eso_id,
            resource_type: 'organization',
            access_level,
            is_active: true,
            updated_at: now,
            granted_via: 'manager_override',
            request_id: null,
        });
        const managerName = `${managerPerson.first_name || ''} ${managerPerson.last_name || ''}`.trim() || 'An ecosystem manager';
        const eventId = `evt_override_${Date.now()}`;
        await db.collection('consent_events').doc(eventId).set({
            resource_id: organization_id,
            viewer_id: eso_id,
            actor_id: managerPersonId,
            action: 'granted',
            timestamp: now,
            new_access_level: access_level,
            reason: `Ecosystem manager override: ${override_reason}`,
            granted_via: 'manager_override',
            override_reason,
        });
        // Resolve names and send transparency email to company admins
        const orgSnap = await db.collection('organizations').doc(organization_id).get();
        const esoSnap = await db.collection('organizations').doc(eso_id).get();
        const companyName = orgSnap.exists ? (orgSnap.data()?.name || 'your company') : 'your company';
        const esoName = esoSnap.exists ? (esoSnap.data()?.name || 'a partner organization') : 'a partner organization';
        const ecosystemName = await getEcosystemName(ecosystem_id);
        const manageUrl = `${getAppBaseUrl()}?view=my_org&tab=privacy`;
        const membersSnap = await db.collection('person_memberships')
            .where('organization_id', '==', organization_id)
            .where('ecosystem_id', '==', ecosystem_id)
            .get();
        const notifiedEmails = new Set();
        for (const memberDoc of membersSnap.docs) {
            const pSnap = await db.collection('people').doc(memberDoc.data().person_id).get();
            if (!pSnap.exists)
                continue;
            const email = normalize(pSnap.data()?.email);
            if (!email || notifiedEmails.has(email))
                continue;
            notifiedEmails.add(email);
            await sendNotice('consent_manager_override', email, {
                company_name: companyName,
                eso_name: esoName,
                manager_name: managerName,
                override_reason,
                ecosystem_name: ecosystemName,
                manage_url: manageUrl,
            }, { dedupeKey: `consent-override:${policyId}:${email}` });
        }
        await logAudit('consent_manager_override', managerPersonId, {
            organization_id,
            eso_id,
            access_level,
            override_reason,
            ecosystem_id,
        });
        res.json({ ok: true, policy_id: policyId, notified: notifiedEmails.size });
    }
    catch (err) {
        console.error('managerConsentOverride error', err);
        res.status(500).json({ error: err?.message || 'Internal error' });
    }
});
// ─── Record Onboarding Acknowledgment ───────────────────────────────────────
// Called when an entrepreneur completes the onboarding acknowledgment modal.
// Idempotent: safe to call multiple times.
exports.recordOnboardingAcknowledgment = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    if (handlePreflight(req, res))
        return;
    setCors(res);
    if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
    }
    const token = getBearerToken(req);
    if (!token) {
        res.status(401).json({ error: 'Authentication required' });
        return;
    }
    try {
        const decoded = await admin.auth().verifyIdToken(token);
        if (await (0, pilotAccess_1.staffPaused)(db, decoded.uid)) {
            res.status(403).json({ error: 'Organization suspended' });
            return;
        }
        const { ecosystem_id, organization_id } = req.body || {};
        if (!ecosystem_id) {
            res.status(400).json({ error: 'ecosystem_id required' });
            return;
        }
        const personSnap = await db.collection('people').where('auth_uid', '==', decoded.uid).limit(1).get();
        if (personSnap.empty) {
            res.status(404).json({ error: 'Person record not found' });
            return;
        }
        const personId = personSnap.docs[0].id;
        const membershipSnap = await db.collection('person_memberships')
            .where('person_id', '==', personId)
            .where('ecosystem_id', '==', ecosystem_id)
            .where('status', '==', 'active')
            .limit(10)
            .get();
        const membershipOrgIds = membershipSnap.docs
            .map((doc) => String(doc.get('organization_id') || '').trim())
            .filter(Boolean);
        const orgId = membershipOrgIds.includes(String(organization_id || '').trim())
            ? String(organization_id || '').trim()
            : (membershipOrgIds[0] || String(personSnap.docs[0].get('primary_organization_id') || '').trim());
        // Idempotent — deterministic doc ID
        const ackId = `ack_${personId}_${ecosystem_id}`;
        const existing = await db.collection('consent_events').doc(ackId).get();
        const orgAckId = orgId ? `ack_org_${orgId}_${personId}_${ecosystem_id}` : '';
        const ensureOrgAuditEvent = async (timestamp) => {
            if (!orgId || !orgAckId) {
                return;
            }
            await db.collection('consent_events').doc(orgAckId).set({
                resource_id: orgId,
                viewer_id: ecosystem_id,
                actor_id: personId,
                action: 'acknowledged',
                timestamp,
                reason: 'Onboarding data-sharing acknowledgment',
                granted_via: null,
                override_reason: null,
            }, { merge: true });
        };
        if (existing.exists) {
            await ensureOrgAuditEvent(String(existing.data()?.timestamp || new Date().toISOString()));
            res.json({ ok: true, already_acknowledged: true, acknowledged_at: existing.data()?.timestamp });
            return;
        }
        const now = new Date().toISOString();
        await db.collection('consent_events').doc(ackId).set({
            resource_id: personId,
            viewer_id: ecosystem_id,
            actor_id: personId,
            action: 'acknowledged',
            timestamp: now,
            reason: 'Onboarding data-sharing acknowledgment',
            granted_via: null,
            override_reason: null,
        });
        await ensureOrgAuditEvent(now);
        res.json({ ok: true, already_acknowledged: false, acknowledged_at: now });
    }
    catch (err) {
        console.error('recordOnboardingAcknowledgment error', err);
        res.status(500).json({ error: err?.message || 'Internal error' });
    }
});
// ─── Email Activity Log ──────────────────────────────────────────────────────
// Returns recent notice_queue records for debugging by ESO admins.
// Does NOT return payload (email body/tokens) — only diagnostic metadata.
exports.getEmailLog = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    if (handlePreflight(req, res))
        return;
    setCors(res);
    if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
    }
    const token = getBearerToken(req);
    if (!token) {
        res.status(401).json({ error: 'Authentication required' });
        return;
    }
    let uid;
    try {
        const decoded = await admin.auth().verifyIdToken(token);
        if (await (0, pilotAccess_1.staffPaused)(db, decoded.uid)) {
            res.status(403).json({ error: 'Organization suspended' });
            return;
        }
        uid = decoded.uid;
    }
    catch {
        res.status(401).json({ error: 'Invalid authentication token' });
        return;
    }
    const personSnaps = await db.collection('people').where('auth_uid', '==', uid).limit(1).get();
    if (personSnaps.empty) {
        res.status(404).json({ error: 'Person record not found' });
        return;
    }
    const person = personSnaps.docs[0].data();
    const role = person.system_role || 'entrepreneur';
    const allowedRoles = ['platform_admin', 'ecosystem_manager', 'eso_admin', 'eso_staff'];
    if (!allowedRoles.includes(role)) {
        res.status(403).json({ error: 'Insufficient permissions' });
        return;
    }
    const limitParam = Number(req.body?.limit) || 75;
    const limit = Math.min(limitParam, 200);
    const snapshot = await db.collection('notice_queue')
        .orderBy('created_at', 'desc')
        .limit(limit)
        .get();
    const entries = snapshot.docs.map((doc) => {
        const d = doc.data();
        return {
            id: doc.id,
            type: d.type || 'unknown',
            to_email: d.to_email || null,
            status: d.status || 'queued',
            created_at: d.created_at || null,
            sent_at: d.sent_at || null,
            failed_at: d.failed_at || null,
            last_error: d.last_error || null,
            provider_message_id: d.provider_message_id || null,
        };
    });
    res.json({ ok: true, count: entries.length, entries });
});
// ─── Referral Intake Form ────────────────────────────────────────────────────
// Called by logged-in ESO staff submitting the dedicated referral intake form.
// Handles org lookup/upsert so the caller doesn't need to pre-create an org.
exports.submitReferralForm = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    if (handlePreflight(req, res))
        return;
    setCors(res);
    if (req.method !== 'POST') {
        res.status(405).json({ error: 'Method not allowed' });
        return;
    }
    const token = getBearerToken(req);
    if (!token) {
        res.status(401).json({ error: 'Authentication required' });
        return;
    }
    let uid;
    try {
        const decoded = await admin.auth().verifyIdToken(token);
        if (await (0, pilotAccess_1.staffPaused)(db, decoded.uid)) {
            res.status(403).json({ error: 'Organization suspended' });
            return;
        }
        uid = decoded.uid;
    }
    catch {
        res.status(401).json({ error: 'Invalid authentication token' });
        return;
    }
    // Look up person by auth UID
    const staffDoc = await db.collection('people').doc(uid).get();
    if (!staffDoc.exists) {
        res.status(404).json({ error: 'Person record not found' });
        return;
    }
    const person = staffDoc.data();
    const referringPersonId = uid;
    const referringOrgId = req.body.referring_org_id || person.organization_id || person.primary_organization_id || null;
    // Person docs store ecosystem_id (primary_ecosystem_id was never written
    // anywhere — referrals created here used to get ecosystem_id: '' and were
    // invisible to every ecosystem-scoped query).
    let ecosystemId = req.body.ecosystem_id || person.ecosystem_id || person.primary_ecosystem_id || '';
    const { venture_name, subject_org_id, receiving_org_id, venture_stage, support_needs, contact_name, contact_email, contact_phone, website, notes, allow_intro_contact, } = req.body;
    if (!receiving_org_id) {
        res.status(400).json({ error: 'receiving_org_id is required' });
        return;
    }
    if (allow_intro_contact !== true || receiving_org_id === referringOrgId) {
        res.status(400).json({ error: 'Confirm permission for an introduction to another organization.' });
        return;
    }
    if (!referringOrgId || !await (0, partnerRouting_1.canSendFor)(db, uid, referringOrgId, ecosystemId) ||
        !await (0, partnerRouting_1.validRoute)(db, referringOrgId, receiving_org_id, ecosystemId)) {
        res.status(403).json({ error: 'Use your own signed member organization and choose a signed partner in this network.' });
        return;
    }
    // Resolve or upsert the subject org
    let finalSubjectOrgId = subject_org_id || null;
    let finalSubjectOrgName = '';
    if (!finalSubjectOrgId && venture_name?.trim()) {
        const orgResult = await upsertDraftOrganization(venture_name.trim(), ecosystemId);
        if (orgResult?.doc?.id) {
            finalSubjectOrgId = orgResult.doc.id;
            finalSubjectOrgName = orgResult.doc.data()?.name || venture_name.trim();
            if (website?.trim() && orgResult.created) {
                await orgResult.doc.ref.update({ website: website.trim(), updated_at: new Date().toISOString() });
            }
        }
    }
    else if (finalSubjectOrgId) {
        const snap = await db.collection('organizations').doc(finalSubjectOrgId).get();
        finalSubjectOrgName = snap.data()?.name || '';
    }
    // Build structured notes from form fields
    const noteLines = [];
    if (venture_stage)
        noteLines.push(`Stage: ${venture_stage}`);
    if (Array.isArray(support_needs) && support_needs.length > 0) {
        noteLines.push(`Support Needs: ${support_needs.join(', ')}`);
    }
    if (website?.trim())
        noteLines.push(`Website: ${website.trim()}`);
    const contactParts = [contact_name].filter(Boolean);
    if (contactParts.length)
        noteLines.push(`Contact: ${contactParts.join(' · ')}`);
    if (notes?.trim()) {
        if (noteLines.length > 0)
            noteLines.push('');
        noteLines.push(notes.trim());
    }
    // Link the subject person when we can find them by email; otherwise leave
    // null. (The old logic was inverted — it discarded a supplied contact email
    // and stored the literal string 'unknown_person' when none was given.)
    let subjectPersonId = null;
    if (contact_email) {
        const subjectSnap = await db.collection('people')
            .where('email', '==', normalize(contact_email))
            .limit(1)
            .get();
        if (!subjectSnap.empty)
            subjectPersonId = subjectSnap.docs[0].id;
    }
    if (req.body.subject_person_id) {
        const subject = await db.collection('people').doc(req.body.subject_person_id).get();
        if (!subject.exists || contact_email || !(subject.get('ecosystem_ids')?.includes(ecosystemId) ||
            subject.get('ecosystem_id') === ecosystemId)) {
            res.status(400).json({ error: 'Choose a founder in this network.' });
            return;
        }
        subjectPersonId = subject.id;
    }
    const referralRef = db.collection('referrals').doc();
    const now = new Date().toISOString();
    const status = await (0, trust_1.routeReferral)(db, {
        id: referralRef.id,
        ecosystem_id: ecosystemId,
        referring_org_id: referringOrgId,
        referring_person_id: referringPersonId,
        receiving_org_id,
        subject_org_id: finalSubjectOrgId,
        subject_person_id: subjectPersonId,
        date: now,
        status: 'pending',
        entrepreneur_agreed: true,
        notes: noteLines.join('\n') || '',
        source: 'manual_ui',
        created_at: now,
        updated_at: now,
    }, contact_email || contact_phone ? {
        email: contact_email || null, phone: contact_phone || null, receiving_org_id, ecosystem_id: ecosystemId,
    } : undefined);
    if (status === 'unavailable') {
        res.status(409).json({ error: 'Introduction unavailable. Check that the founder has an email address.' });
        return;
    }
    await logAudit('referral_form_submitted', referringPersonId, {
        referral_id: referralRef.id,
        subject_org_id: finalSubjectOrgId,
        receiving_org_id,
    });
    res.json({
        ok: true,
        referral_id: referralRef.id,
        subject_org_id: finalSubjectOrgId,
        subject_org_name: finalSubjectOrgName, status,
    });
});
// ─── Person ecosystem denormalization trigger ───────────────────────────────
/**
 * Keeps `people/{id}.ecosystem_ids` in sync with the `person_memberships`
 * collection. Firestore rules cannot query a collection, so tenancy rules on
 * interactions / referrals / initiatives / grants read this denormalized
 * array instead. Running as a trigger means every write path — invites,
 * self-signup, role changes, seeds, and manual console edits — stays correct
 * without each call site having to remember.
 */
exports.syncPersonEcosystems = (0, firestore_3.onDocumentWritten)('person_memberships/{membershipId}', async (event) => {
    const before = event.data?.before?.data();
    const after = event.data?.after?.data();
    const personId = (after?.person_id || before?.person_id);
    if (!personId)
        return;
    await (0, exports.syncPersonEcosystemIds)(personId);
});
// A pause applies across every staff account and key for this organization.
// Only platform admins can make a change that spans networks.
exports.manageOutreach = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    if (handlePreflight(req, res))
        return;
    setCors(res);
    if (req.method !== 'POST') {
        res.status(405).send('POST required');
        return;
    }
    const operator = await requirePlatformAdmin(req, res);
    if (!operator)
        return;
    const orgId = req.body?.org_id;
    const paused = req.body?.paused;
    if (typeof paused === 'boolean') {
        if (typeof orgId !== 'string' || !orgId || orgId.includes('/') ||
            !(await db.collection('organizations').doc(orgId).get()).exists) {
            res.status(400).json({ error: 'Choose an existing partner.' });
            return;
        }
        const sender = (0, crypto_1.createHash)('sha256').update(orgId).digest('hex');
        await db.collection('outreach_budgets').doc('optional_from_' + sender)
            .set({ org_id: orgId, paused, changed_by: operator.uid, changed_at: new Date() }, { merge: true });
        await logAudit('outreach_permission_changed', operator.uid, { org_id: orgId, paused });
    }
    const [blocks, reports] = await Promise.all([
        db.collection('outreach_budgets').where('paused', '==', true).get(),
        db.collection('outreach_reports').where('reported_at', '>=', new Date(Date.now() - 30 * 86400000)).get(),
    ]);
    const counts = Object.create(null);
    for (const report of reports.docs) {
        const id = report.get('org_id');
        counts[id] = (counts[id] || 0) + 1;
    }
    const metrics = Object.create(null);
    const now = Date.now();
    const metric = (org) => metrics[org] ??= {
        received: 0, accepted: 0, pending: 0, overdue: 0, contacts: 0, previous: 0, attempts: 0, waiting: 0,
    };
    const eco = req.body?.ecosystem_id;
    if (typeof eco === 'string' && eco) {
        const network = (name) => db.collection(name).where('ecosystem_id', '==', eco).get();
        const [refs, access, requests, budgets] = await Promise.all([
            network('referrals'), network('profile_access'), network('introduction_requests'),
            db.collection('outreach_budgets').orderBy(firestore_1.FieldPath.documentId())
                .startAt('optional_from_').endAt('optional_from_~').get(),
        ]);
        for (const doc of refs.docs) {
            const m = metric(doc.get('receiving_org_id'));
            m.received++;
            if (['accepted', 'completed'].includes(doc.get('status')))
                m.accepted++;
            if (doc.get('status') === 'pending') {
                m.pending++;
                if (Date.parse(doc.get('delivered_at') || doc.get('date')) < now - 7 * trust_1.day)
                    m.overdue++;
            }
        }
        for (const doc of requests.docs)
            if (doc.get('expires') > now && doc.get('status') === 'awaiting_founder')
                metric(doc.get('row.referring_org_id')).waiting++;
        for (const doc of access.docs) {
            const age = now - doc.get('at');
            const m = metric(doc.get('org_id'));
            if (age < 7 * trust_1.day)
                m.contacts++;
            else if (age < 14 * trust_1.day)
                m.previous++;
        }
        for (const doc of budgets.docs)
            metric(doc.get('org_id')).attempts =
                (doc.get('attempts') || []).filter((a) => a.at > now - trust_1.day).length;
    }
    res.json({ paused: blocks.docs.map(d => d.get('org_id')), reports: counts, metrics });
});
// Keep the bearer secret out of the admin-readable notice queue.
exports.requestFounderApproval = (0, firestore_2.onDocumentCreated)('introduction_requests/{id}', async (event) => {
    const snap = event.data;
    if (!snap || snap.get('status') !== 'awaiting_founder')
        return;
    const token = (0, crypto_1.randomBytes)(32).toString('hex');
    const base = getRequiredEnv('FUNCTIONS_BASE_URL');
    if (!base || !(0, postmark_1.postmarkConfig)().serverToken) {
        await snap.ref.update({ notification: 'unconfigured' });
        return;
    }
    const claimed = await db.runTransaction(async (tx) => {
        const current = await tx.get(snap.ref);
        if (current.get('digest') || current.get('status') !== 'awaiting_founder')
            return false;
        tx.update(snap.ref, { digest: (0, trust_1.hash)(token) });
        return true;
    });
    if (!claimed)
        return;
    const url = base.replace(/\/$/, '') + '/reviewIntroduction?id=' + snap.id + '&token=' + token;
    try {
        const result = await sendPostmarkEmail({ type: 'introduction_request', to_email: snap.get('email'),
            payload: { url, sending_org_id: snap.get('row.referring_org_id') || 'network' } });
        await snap.ref.update({ notification: result.status });
    }
    catch (error) {
        await snap.ref.update({ notification: 'failed' });
        throw error;
    }
});
exports.reviewIntroduction = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    res.set('Cache-Control', 'no-store');
    res.set('Referrer-Policy', 'no-referrer');
    res.set('Content-Security-Policy', "default-src 'none'; form-action 'self'; frame-ancestors 'none'");
    const id = String(req.query.id || '');
    const token = String(req.query.token || '');
    if (!/^[a-zA-Z0-9]{20}$/.test(id) || !/^[a-f0-9]{64}$/.test(token)) {
        res.status(400).send('Invalid link.');
        return;
    }
    if (req.method === 'GET') {
        const d = (await db.collection('introduction_requests').doc(id).get()).data();
        if (d && d.digest === (0, trust_1.hash)(token) && d.status === 'awaiting_founder' && d.expires > Date.now()) {
            const escape = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
            res.type('html').send(`<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
        <title>Nexus introduction</title><main><h1>Allow an introduction to ${escape(d.recipient)}?</h1>
        <p>This shares your name, venture and the following note. The partner can receive your contact details after accepting. Marketing is prohibited.</p>
        <blockquote>${escape(d.row.notes || 'No note supplied')}</blockquote>
        <form method="post"><button name="choice" value="approve">Allow once</button>
        <button name="choice" value="decline">Decline</button></form></main>`);
            return;
        }
    }
    else if (req.method === 'POST' && ['approve', 'decline'].includes(req.body?.choice) &&
        await (0, trust_1.decide)(db, id, req.body.choice === 'approve', { token })) {
        res.send(req.body.choice === 'approve' ? 'Introduction approved.' : 'Introduction declined.');
        return;
    }
    res.status(410).send('This request has expired or is no longer available.');
});
exports.trustCenter = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    if (handlePreflight(req, res))
        return;
    setCors(res);
    if (req.method !== 'POST') {
        res.status(405).end();
        return;
    }
    const auth = await requireUserAuth(req, res);
    if (!auth)
        return;
    const { ecosystem_id: eco, action, id } = req.body;
    if (typeof eco !== 'string' || !eco || !await (0, networkView_1.resolveViewer)(db, auth.uid, eco)) {
        res.status(403).json({ error: 'Network membership required' });
        return;
    }
    const email = auth.person.get('email');
    const identity = await admin.auth().getUser(auth.uid);
    const verified = email && identity.emailVerified && (0, outreach_1.mailbox)(identity.email || '') === (0, outreach_1.mailbox)(email);
    if (!verified) {
        if (action) {
            res.status(403).json({ error: 'Verify your account email first.' });
            return;
        }
        res.json({ verified: false, blocked: [], requests: [], history: [] });
        return;
    }
    const prefs = db.collection('outreach_preferences').doc((0, outreach_1.mailbox)(email));
    if (action) {
        if (typeof id !== 'string' || !id || id.includes('/')) {
            res.status(400).end();
            return;
        }
        if (action === 'approve' || action === 'decline') {
            if (!await (0, trust_1.decide)(db, id, action === 'approve', { uid: auth.uid, ecosystem: eco })) {
                res.status(409).json({ error: 'Request unavailable. Check your blocks or refresh.' });
                return;
            }
        }
        else {
            const org = await db.collection('organizations').doc(id).get();
            if (!org.get('ecosystem_ids')?.includes(eco) || !org.get('roles')?.includes('eso') ||
                !['block', 'restore', 'report'].includes(action)) {
                res.status(403).end();
                return;
            }
            const batch = db.batch();
            batch.set(prefs, { blocked: action === 'restore' ? firestore_1.FieldValue.arrayRemove(id) : firestore_1.FieldValue.arrayUnion(id) }, { merge: true });
            if (action === 'report')
                batch.set(db.collection('outreach_reports').doc((0, trust_1.hash)(prefs.id + ':' + id)), {
                    org_id: id, reported_at: new Date(), status: 'open', type: 'trust_center',
                });
            await batch.commit();
        }
    }
    const mine = (collection) => db.collection(collection).where('person_id', '==', auth.uid).get();
    const [requests, history, settings] = await Promise.all([mine('introduction_requests'), mine('profile_access'), prefs.get()]);
    res.json({ verified: !!verified, blocked: settings?.get('blocked') || [],
        requests: requests.docs.filter(d => d.get('ecosystem_id') === eco).map(d => ({
            id: d.id, recipient: d.get('recipient'), notes: d.get('row.notes'), expires: d.get('expires'),
            status: d.get('expires') <= Date.now() ? 'expired' : d.get('status'),
        })),
        history: history.docs.filter(d => d.get('ecosystem_id') === eco && d.get('at') > Date.now() - 30 * trust_1.day)
            .map(d => ({ org: d.get('org_id'), at: d.get('at'), via: d.get('via') })).sort((a, b) => b.at - a.at),
    });
});
const scheduler_1 = require("firebase-functions/v2/scheduler");
const pilot_1 = require("./pilot");
exports.pilotAdmin = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    if (handlePreflight(req, res))
        return;
    setCors(res);
    if (req.method !== 'POST') {
        res.sendStatus(405);
        return;
    }
    const operator = await requirePlatformAdmin(req, res);
    if (!operator)
        return;
    if (['contacts', 'tier'].includes(req.body?.action)) {
        const { id, ecosystem_id: eco, previous, value } = req.body;
        if (!(0, partnerRouting_1.validId)(id) || !(0, partnerRouting_1.validId)(eco)) {
            res.sendStatus(400);
            return;
        }
        if (req.body.action === 'contacts') {
            res.json(await (0, partnerSetup_1.onboardingContacts)(db, id, eco));
            return;
        }
        if (!await (0, partnerSetup_1.setPartnerTier)(db, operator.uid, id, eco, previous, value)) {
            res.status(409).json({ error: 'Partner tier changed or unavailable. Refresh and try again.' });
            return;
        }
        res.json({ ok: true });
        return;
    }
    if (!await (0, pilot_1.changePilot)(db, operator.uid, req.body || {})) {
        res.sendStatus(400);
        return;
    }
    res.json(await (0, pilot_1.pilotSnapshot)(db, operator.uid));
});
exports.monitorPilot = (0, scheduler_1.onSchedule)({ schedule: '0 * * * *', timeZone: 'America/New_York' }, async () => {
    await (0, pilot_1.sendPilotReport)(db);
});
// A BCC diagnostic never creates a person, referral, approval request or outbound notice.
exports.referralEmailCheck = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    if (handlePreflight(req, res))
        return;
    setCors(res);
    if (req.method !== 'POST') {
        res.sendStatus(405);
        return;
    }
    const auth = await requireUserAuth(req, res);
    if (!auth)
        return;
    const { organization_id: org, ecosystem_id: eco, check_id: id } = req.body || {};
    if (!await (0, partnerRouting_1.canSendFor)(db, auth.uid, org, eco) || (await (0, partnerRouting_1.eligiblePartner)(db, org, eco))?.tier !== 'member') {
        res.status(403).json({ error: 'Use a signed member organization linked to your account.' });
        return;
    }
    const email = normalize((await db.doc('people/' + auth.uid).get()).get('email'));
    const domain = (await findAuthorizedSenderDomain(eco, email)).match;
    const routes = await db.collection('inbound_routes').where('ecosystem_id', '==', eco).get();
    const route = routes.docs.find(r => r.get('is_active') && r.get('activity_type') === 'referral');
    if (!route || !(0, outreach_2.singleAddress)(email) || domain?.organization_id !== org || domain?.access_policy !== 'approved') {
        res.status(409).json({ error: 'An approved work email domain and active referral route are required. Ask the network administrator.' });
        return;
    }
    const ref = db.doc('bcc_checks/' + (0, trust_1.hash)(JSON.stringify([auth.uid, org, eco])));
    if (id) {
        const data = (await ref.get()).data();
        res.json({ status: data?.id !== id ? 'expired' : data?.received ? 'received' : data?.expires > Date.now() ? 'waiting' : 'expired' });
        return;
    }
    const code = (0, crypto_1.randomBytes)(16).toString('hex');
    await ref.set({ id: code, sender: (0, outreach_1.mailbox)(email), route: route.id, expires: Date.now() + 1800000 });
    res.json({ check_id: code, to: email, bcc: route.get('route_address'), subject: 'Nexus BCC test ' + code });
});
// Self-introductions carry a founder's own explicit request. A request for
// access to a venture is restricted to the caller's signed member organization.
exports.submitOwnRequest = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    if (handlePreflight(req, res))
        return;
    setCors(res);
    if (req.method !== 'POST') {
        res.sendStatus(405);
        return;
    }
    const auth = await requireUserAuth(req, res);
    if (!auth)
        return;
    const { intake_type: kind, ecosystem_id: eco, referring_org_id: from, receiving_org_id: to, notes } = req.body || {};
    const self = kind === 'self_introduction';
    if ((!self && kind !== 'access_request') || !(0, partnerRouting_1.validId)(eco) || !(0, partnerRouting_1.validId)(from) || !(0, partnerRouting_1.validId)(to) || from === to ||
        typeof notes !== 'string' || !notes.trim() || notes.length > 4000) {
        res.sendStatus(400);
        return;
    }
    if (!self && !await (0, partnerRouting_1.canSendFor)(db, auth.uid, from, eco)) {
        res.sendStatus(403);
        return;
    }
    const ref = db.collection('referrals').doc();
    const ok = await db.runTransaction(async (tx) => {
        const [person, source, target] = await tx.getAll(auth.person.ref, db.doc('organizations/' + from), db.doc('organizations/' + to));
        if (!source.get('ecosystem_ids')?.includes(eco) || !target.get('ecosystem_ids')?.includes(eco) ||
            target.get('status') === 'archived' || source.get('status') === 'archived' || person.get('status') === 'revoked')
            return false;
        if (self) {
            if (person.get('system_role') !== 'entrepreneur' || (person.get('organization_id') || person.get('primary_organization_id')) !== from ||
                !await (0, partnerRouting_1.eligiblePartner)(db, to, eco, tx))
                return false;
            const email = person.get('email');
            if (email && (await tx.get(db.doc('outreach_preferences/' + (0, outreach_1.mailbox)(email)))).get('blocked')?.includes(to))
                return false;
        }
        else if ((await (0, partnerRouting_1.eligiblePartner)(db, from, eco, tx))?.tier !== 'member' ||
            target.get('roles')?.some((r) => ['eso', 'resource', 'funder'].includes(r)))
            return false;
        const now = new Date().toISOString();
        tx.create(ref, { id: ref.id, ecosystem_id: eco, referring_org_id: from, receiving_org_id: to, subject_org_id: from,
            subject_person_id: auth.uid, referring_person_id: auth.uid, date: now, delivered_at: now, created_at: now,
            status: 'pending', notes, intake_type: kind, entrepreneur_agreed: self, source: 'manual_ui' });
        return true;
    });
    if (!ok) {
        res.status(403).json({ error: 'Check your organization and partner eligibility.' });
        return;
    }
    res.json({ ok: true, referral_id: ref.id });
});
exports.coachingWorkspace = (0, https_1.onRequest)({ invoker: 'public' }, async (req, res) => {
    if (handlePreflight(req, res))
        return;
    setCors(res);
    res.set('Cache-Control', 'private, no-store');
    try {
        if (req.method === 'GET') {
            const key = getBearerToken(req);
            if (!key) {
                res.sendStatus(401);
                return;
            }
            const { organization_id, ecosystem_id, after } = req.query;
            if (typeof organization_id !== 'string' || typeof ecosystem_id !== 'string') {
                res.sendStatus(400);
                return;
            }
            const feed = await (0, coaching_1.coachingFeed)(db, organization_id, ecosystem_id, key, Number(after ?? 0), () => (0, rateLimit_1.enforceRateLimit)(db, 'coaching_' + (0, trust_1.hash)(key), 'read', res));
            if (!res.headersSent)
                res.json(feed);
            return;
        }
        if (req.method !== 'POST') {
            res.sendStatus(405);
            return;
        }
        const auth = await requireUserAuth(req, res);
        if (!auth)
            return;
        res.json(await (0, coaching_1.coachingAction)(db, auth.uid, req.body || {}));
    }
    catch (e) {
        if (res.headersSent)
            return;
        if (e instanceof coaching_1.CoachingError)
            res.status(e.status).json({ error: e.message });
        else
            res.status(500).json({ error: 'Unable to load or save coaching data. Refresh and check before retrying.' });
    }
});
