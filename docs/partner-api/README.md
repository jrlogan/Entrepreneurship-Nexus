# Partner handbook

## Getting started

Open your private invitation using your work account. Check the organization and network before signing anything. After an authorized administrator signs, open **Setup & guides** and choose how your team works.

| Choose | Staff work in | What you need |
|---|---|---|
| Use Nexus | Nexus in a browser | A staff account. No developer or API key required. |
| Connect your CRM | Your own system | A developer to build and test the supported referral actions in your CRM. |
| Use both | Nexus and your CRM | Decide where staff respond. Members can also copy approved session summaries to their own CRM. |

Start with Nexus if you are unsure. You can switch checklists anytime. The selection and checkmarks are personal to this browser. Changing them leaves connections, membership and permissions alone.

**Check your tier.** Network members can send and receive introductions, see consenting founders in the directory and use coaching with appropriate staff roles. Referral partners can receive and answer approved introductions and record outcomes. They cannot browse founders, enroll people, send referrals or use coaching. Check the recipient's tier and approval requirement each time. A business name or sector does not establish access.

## Admin guide

1. Check **Setup & guides** for the correct network and tier. Members sign membership terms, the founder compact and data usage agreement. Referral partners sign referral terms and the data usage agreement. Ask the network administrator about incorrect assignments.
2. Check the services and intake contact in **Organizations**. Request corrections before accepting referrals. Assign someone to monitor responses.
3. Use **User Management** to invite individual staff by work address. Give coaches their own accounts. Keep admin access limited. Never forward private invitation links.
4. Follow the selected checklist. Review access after staff changes. If terms change, sign again in each affected network. Existing keys can resume once all required agreements are current and operator pauses are cleared.

## Coaching

Members can open **Coaching** and practice with a fictional local case. Assign a coach, record a session, set the next date and verify the handoff. A local case does not enroll a founder. See the [two-coach practice exercise](../COACHING-PILOT.md).

The assigned coach and authorized agency administrators can read the whole case. Reassignment includes earlier notes. Keep notes out of introductions. To copy a summary to your own CRM, confirm permission, write only the approved summary and explicitly release it when saving the session. This requires a configured connection. A release does not authorize outreach or network enrollment.

## Referrals

- **Send as a member.** Ask the founder about this specific introduction. Open **Referrals** and use Quick Referral for an existing venture or use the form to match services. Verify unconfirmed offerings. Write the request for help for both the founder and partner. Omit contact details and private history.
- **Track.** When required, the founder has seven days to approve before the recipient is notified. Respect declines and expiry. Check delivered introductions in Outgoing.
- **Receive on either tier.** Review incoming requests and accept only if you can help. Pending requests grant no new email access. Acceptance releases the founder's email for that service. Decline if unsuitable. Record the outcome after helping. Response notes go back to the sender.
- **Optional email tracking.** Members can use **Test email tracking with BCC** first. For a permitted new introduction put the receiving member in To, one consenting founder in CC and the tracking address in BCC. Email is immediate. Use the app for any approval requirement. Never BCC follow-ups or use BCC for bulk outreach.

## Privacy and trust

Partners serving the same founder may see their name and the fact of activity. Directory visibility and sharing additional details are separate founder choices. Keep contact limited to the requested help. No campaigns, unrelated pitches, onward sharing or repeated requests after a refusal. Stop on request. Report misuse to the network administrator without forwarding private notes. See the [privacy model](../PRIVACY_MODEL.md).

## Connecting your CRM

Open **Connect Your System** and download the brief for your organization. Give the brief to your developer. Only admins should issue keys. Keep secrets server-side. Pick one system to own each referral response and reconcile by referral ID.

| Connection | What moves | Credential |
|---|---|---|
| Partner API | Incoming referrals and responses. Members can also look up destinations, send and track referrals and link eligible records. | Partner key in X-Nexus-API-Key |
| Optional coaching feed for members | One-way released summaries, dates, minutes, identifiers and release metadata. No raw notes, goals or case write-back. | Separate bearer key from Coaching → CRM & export |

Your agency runs the connector. Follow the [adapter guide](../../connectors/coaching/README.md) for CiviCRM or file output and the [MakeHaven example](EXAMPLE_MAKEHAVEN.md). Other CRMs need their own mapping and writer. Preview with fictional data, verify a unique stable match, then retry the same page to check for duplicates before enabling writes.

## Developer reference

Use the [OpenAPI contract](openapi.yaml). The [sandbox walkthrough](TRY_IT.md), [Postman collection](nexus-partner-api.postman_collection.json), [member brief](INTEGRATION_BRIEF.md) and [playbook](PLAYBOOK.md) cover member workflows. Referral partners should use their in-app inbox brief and only the incoming and response examples. Keep sandbox credentials and fictional records separate from production.

1. For member enrollment map stable IDs, present current terms and preserve actual consent choices. Never preselect consent or import an entire contact list.
2. Members query partnerListDestinations, check requires_founder_approval and send partnerCreateReferral with specific permission. Save referral_id and reuse referral_external_ref on retries. Poll partnerListReferrals with direction=outgoing and referral_id even while awaiting_founder.
3. Both tiers poll direction=incoming or consume signed webhooks. Test acceptance, rejection and completion via partnerUpdateReferral. Reconcile duplicates before creating CRM activities.
4. For coaching, follow coachingWorkspace pages until has_more is false. Save next only after successful writes. Protect historical releases as carefully as current ones. Activity logging is separate from coaching.

## Exporting and leaving

Your agency keeps its records. Before leaving, an authorized agency admin should download JSON or CSV from **Coaching → CRM & export** for each network. This sensitive archive includes private notes and closed cases. Restrict access and verify counts. It excludes network profiles and referrals. Save permitted referral records separately while authorized. Ask the operator for help with missing history.

Stop workers, disconnect the coaching feed, revoke partner keys and remove unnecessary staff access. Contact the operator to end participation. A former member's authorized admin can still request its coaching archive while the account remains eligible and unsuspended. Revoking access stops future reads. Copies already in another system remain there and need separate retention and removal decisions.
