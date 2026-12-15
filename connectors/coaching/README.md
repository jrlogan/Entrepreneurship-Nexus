# Take coaching records with you

Each agency controls its own archive and CRM connection in **Coaching → CRM & export**. The connection starts off. A coach can keep a case local to the agency or link an entrepreneur already visible to the agency. A local case creates no network profile. Only the assigned coach and organization administrators can read a case. Reassignment gives the new coach the entire history. A platform administrator acting for their own primary organization has administrator access there.

## Download the agency archive

An administrator can download JSON or CSV without setting up any CRM. The export contains confidential notes from **all** coaches at this organization in the selected network. Use restricted, encrypted storage. Never put an archive in a source repository. A former member with active administrator access can still request this export unless suspended.

- JSON schema `nexus.coaching.archive.v1` preserves the original values. The top level includes organization_id, ecosystem_id, exported_at, cases, goals and sessions.
- CSV is UTF-8 with a type column for case, goal or session. It prefixes spreadsheet formula characters with an apostrophe. Use JSON to preserve exact text, IDs, nulls and types.
- Join each session or goal's case_id to cases.id. A case includes the display name or local reference, optional person_id, assigned coach_id, next_date, closed flag and revision. Session records include the author, date, minutes, progress, challenges, advice, both sets of commitments, private notes, next date and any released summary. Goal records include title, due date and completion timestamp. Calendar dates are YYYY-MM-DD and timestamps are ISO UTC.
- These files cover coaching records. Network contact profiles and referrals have separate access rules. Use partnerListReferrals for agency referrals. No key, audit log or other agency's coaching records are included. This pilot exports the whole archive in one response. For large migrations, reconcile case and session counts against the source before retiring it.

## Configure a CiviCRM destination

The adapter runs on the agency's server with Node.js 22 and no package dependencies. No Drupal changes are required. Run the synthetic tests with `node --test connectors/coaching/sync.test.mjs`.

1. Use a test CRM first. Configure an API user that can read the relevant contacts and coaching activities and create coaching activities. Use a dedicated activity type whose permissions have been tested with a normal staff account. Exclude it from contact sync triggers, campaigns, notifications and billing workflows. MakeHaven should check the Drupal bridge's activity-trigger list before enabling writes.
2. Confirm the [CiviCRM APIv4 REST configuration](https://docs.civicrm.org/dev/en/latest/api/v4/rest/) accepts the X-Civi-Auth bearer header. Use an approved HTTPS API base ending in /civicrm/ajax/api4/. Confirm the source contact ID and the numeric activity type ID in this installation. The source identifies the integration account.
3. Match an existing individual using the API4 custom field containing the Nexus person ID. Use the fully qualified API4 field, not the API3 custom_N identifier. For private cases or missing links supply a restricted JSON file mapping case IDs to numeric CiviCRM contacts, for example `{"exampleCaseId":123}`. This mapping overrides field lookup. Validate each mapping independently. Do not match by name or email. Unresolved or duplicate matches stop the run.
4. In Nexus, create a coaching key and copy the displayed feed URL. Use a secret manager to set NEXUS_FEED_KEY and CIVI_KEY for the process. A coaching key is separate from the partner API key. Never paste keys into chat, a URL or the web client. The read-only key can replay **all previously released summaries** in its scope. Rotating invalidates the previous key. Revoking stops future reads but cannot recall data already copied.
5. Set the following on the worker. These examples are placeholders.

```sh
export NEXUS_FEED_URL='https://example.invalid/coachingWorkspace?organization_id=org_example&ecosystem_id=eco_example'
export NEXUS_STATE_DIR='/var/lib/nexus-coaching'
export CIVI_API_URL='https://crm.example.invalid/civicrm/ajax/api4/'
export CIVI_SOURCE_ID=45
export CIVI_ACTIVITY_TYPE_ID=72
export CIVI_PERSON_FIELD='Network.Nexus_Person_ID'
# Optional for approved manual mappings
export CIVI_CASE_MAP='/etc/nexus-coaching/contact-map.json'
node connectors/coaching/sync.mjs
```

Preview reads eligible summaries and CRM matches. It writes no activities and advances no cursor. Start with a single synthetic session released to a test system. Verify the target contact and activity permissions before using the write command.

```sh
node connectors/coaching/sync.mjs --apply
```

The adapter creates a completed **coaching session** activity with its date, minutes, session ID and escaped summary. Noon in CRM time stands in for the date-only session. The connector never completes a referral or copies private coaching fields. Run it again and confirm there is only one activity. Verify an unreleased session is absent. For regular sync, schedule the write command under one service account on one worker. Keep the private state directory across runs.

The checkpoint advances only after a confirmed write or matching existing activity. A retry looks up the exact generated activity subject and checks its type and target. Keep that subject unchanged. If a process crashes, verify no worker is running before removing the stale .lock directory. Do not use concurrent workers with separate state directories. Investigate the first failed sequence before resuming. A CRM must allow this account to read its prior writes.

## Deliver files to another CRM

Set NEXUS_FEED_URL, NEXUS_FEED_KEY and NEXUS_STATE_DIR as above. Point NEXUS_EXPORT_DIR to an absolute, private folder dedicated to this agency. No CiviCRM settings are needed. The folder must support hard links. Schedule one worker per destination.

```sh
node connectors/coaching/sync.mjs --files
node connectors/coaching/sync.mjs --files --apply
```

Preview counts records without writing session files. Apply publishes one UTF-8 JSON file per released session. The filename is the session ID. Each file contains schema `nexus.coaching.session.v1`, organization_id, ecosystem_id and a session object matching the feed below. Configure the importer to read only .json files, match a verified client identifier and use session_id as the unique key. The cursor records file delivery, not a successful import by the destination. Protect files as client information and reconcile imports before deleting them.

## Connect another CRM

Call GET on the feed URL with the coaching token in the Authorization bearer header. Start at after=0. Each page returns up to 100 released sessions in sequence order. Persist the last acknowledged sequence per destination and scope. Continue with after=next when has_more is true. The schema is additive. Reject unknown versions.

```json
{
  "schema": "nexus.coaching.v1",
  "organization_id": "org_example",
  "ecosystem_id": "eco_example",
  "sessions": [{
    "sequence": 1, "session_id": "session1", "case_id": "case1", "person_id": null,
    "date": "2026-12-10", "minutes": 45, "summary": "Reviewed prototype milestones.",
    "released_at": "2026-12-10T18:00:00.000Z"
  }],
  "next": 1, "has_more": false
}
```

Import pull from sync.mjs. Pass endpoint, key, after, apply, an async save(sequence) function and an adapter with async write(session, apply). Return preview for a dry run, created after a confirmed write or existing when the same record already exists. Throw on an unresolved mapping. Use the session ID as the destination's unique external key. The feed is outbound only. It excludes case names, email addresses, personal notes, goals and detailed commitments. The full archive is a separate administrator action.
