# Partner outreach during the pilot

## What partners can do

Use a referral for the specific help the entrepreneur asked for. Ask before making an introduction. A useful question is “May I introduce you to [provider] about [request] and share your contact information so they can reply?” Record the answer. A directory listing, attendance at an event or acceptance of network terms gives no permission to market.

Send one relevant reply. If the person does not respond, allow at most one short follow-up after a week, then close the loop. Stop immediately on request. This is a partner operating rule. Nexus cannot enforce a waiting period in an outside mailbox or CRM.

Never export a prospect list, enroll a founder in a newsletter, sell a lead, forward contact details, or use introductions to promote unrelated services. Put general offers in a public resource listing reviewed by the network. Keep phone numbers and addresses out of free-text notes, which the two referral parties can read immediately.

## Approving organizations

Start service providers with **Referral partner** access regardless of tax status. Check who handles referrals, how the organization limits CRM access and how it records requests to stop. Reserve membership for organizations that coordinate ongoing support and have a documented need for the shared view. Review existing partner permissions separately. Changing the invitation default does not change existing accounts.

## What Nexus enforces

- Quick and formal introductions require an affirmative confirmation. The partner API requires `entrepreneur_agreed`. This is a staff attestation. It does not independently verify a founder's wishes.
- Directory listings, logging an interaction, entering attendance or sending an introduction do not grant access to a founder's email. Partners can see their own submitted contacts and the named person on accepted or completed introductions. A rejected referral grants no new contact access.
- Optional emails include account invitations, company access requests, referral introductions, reminders, follow-ups and decision updates. A rolling 24-hour window permits one attempt per organization per address, three per address across organizations and 25 per sending organization. Limits cover all accounts and keys together. An uncertain delivery still counts. A suppressed email is not a reason to try another channel.
- The email footer offers a confirmation page to mute all optional email or mute and report. No login is required. A link lasts 90 days. Following a link alone changes nothing. The mute persists after the link expires. Only restore delivery after the address owner explicitly requests it and an operator verifies the request.
- Privacy notices have a separate budget of one attempt per partner per address, three per address and 50 per partner per rolling day. Failed attempts may retry on a later partner sync after a day, up to three total attempts. No background job retries one-time manual entries. Inspect undelivered consent notices and delivery logs before importing more records. Account security, inbound routing receipts and operational intake mail are separate.
- Optional email controls do not stop in-app records, independent partner messages or external CRM campaigns. Addresses already disclosed cannot be recalled. The limits are ceilings, not permission to send.

## When someone reports a problem

1. The platform admin reviews **Partners** for reports over the last 30 days. Pause optional email immediately for suspected bulk activity. The pause applies across networks. Check the private `outreach_reports` records for message type and time. Review unassigned and network-level reports there too.
2. Preserve relevant audit events and contact the organization's accountable admin. For misuse of downloaded contacts, suspend the integration and staff access as needed. Require the partner to stop the campaign, remove unauthorized lists and confirm suppression in its own systems.
3. Document the resolution, including any correction requested by the entrepreneur. Resume only after verifying the fix. Escalate repeated misuse to the network operator for removal. Keep the recipient mute in place.
4. For issues outside Nexus email, give founders the operator's monitored contact address during onboarding. Test the report path with a safe staging inbox before accepting real data.

## Release checklist

Deploy Firestore rules and Functions with the UI. Set `FUNCTIONS_BASE_URL` to the public Functions origin including its region and project path as appropriate. Check the Postmark sender and safe redirect in staging. Verify a recipient can confirm a mute, a platform admin can see a report and pause sending, and a second partner cannot bypass the mute. Check that no consent notice is misclassified as an optional message. Review the pilot limits with partners before changing them in `functions/src/outreach.ts`.

## Founder approval and contact history

Quick referrals, full intake forms, BCC intake and API referrals to a for-profit or referral-only partner wait in a private collection for seven days. The staff attestation remains required on forms and in the API. Founder-initiated introductions already express a choice. A BCC cannot recall copies the original sender delivered outside Nexus.

Approval publishes one pending referral. The normal partner acceptance step still controls release of structured contact information. Decline consumes the request without publishing. Expired links cannot authorize delivery. Requests require a contact email and the portal accepts at most three new approval requests per mailbox per rolling day. Optional email limits also apply. If a notice is suppressed or fails, the request remains private and can expire. A founder with a linked, verified account can also decide in the Client Portal.

The Trust Center shows personal contact releases recorded through the staff network view and partner referral and person APIs. One row per network, partner, person and UTC day records the latest channel. It cannot establish who read a record or track outside use. Verification requires the Firebase sign-in address to match the profile. Blocking applies to this mailbox across networks. Review directory listing, sharing grants and network membership separately.

Partners shows platform admins all-time incoming referral counts, open requests awaiting founders, overdue pending referrals and weekly contact disclosures. A highlighted increase means at least ten disclosures and at least twice the previous week's count. Investigate before taking action. A full network sync may explain an increase. Reports and email attempts reflect activity across networks.

Before a pilot, check partner classifications, verify sender configuration and test the approval URL with a safe mailbox. Set a retention policy for expired requests and disclosure history. The 30-day display window does not delete underlying records.
