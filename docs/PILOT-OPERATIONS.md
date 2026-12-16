# Production pilot

Use Partners as a platform administrator. The overview covers all networks. The partner controls below it apply to the selected network's organizations across all their networks. Refresh to see changes. Review new outreach reports, assign an owner and pause the sender if needed. Resolving a report never removes a founder's block. Review unwanted-contact feedback separately in Platform Admin.

* Pause integrations to stop partner API access, new partner sign-in exchanges and webhook dispatch. No key rotation is needed for a temporary pause. Revoke compromised credentials separately.
* Pause organization access to also block partner staff access to shared records and routing of new referrals. This does not recall data already downloaded, end existing Firebase sessions or remove platform admins.
* Pause Postmark for all networks to suppress outgoing mail including privacy and approval notices and operator reports. Firebase authentication mail and in-flight submissions are separate. Check suppressed notices before resuming. Do not replay private links in bulk.
* Review control changes in pilot_audit. Keep pilot_settings, partner_controls, pilot_dispatches and pilot_audit restricted to the backend.

## Joining

The organization's authorized administrator opens **Setup & guides** and signs the current agreements for its tier. An existing active key resumes after all networks are current and pauses are cleared. A referral partner receives individual approved referrals. A member can participate more broadly subject to founder permissions. Keep requires_founder_approval true when correcting an organization's classification if the existing approval step must remain. New Haven starts with **Use Nexus**. Saved choices and checklist progress are local to each browser.

## Monitoring

The hourly production job uses the server-only report_email field in pilot_settings/global. Only configure an authorized operator. Staging, emulators, test credentials and redirects skip the job. Monday at 8 a.m. Eastern it submits an aggregate seven-day summary. On other runs it can send one urgent summary per Eastern calendar day for a report or unwanted-contact feedback in 24 hours, at least three recorded mail or webhook failures over seven days, or a partner with at least ten profile access records and at least twice its previous week's count. Repeated reads of the same founder by one partner count once per UTC day. Investigate signals before suspending. Counts cover the notice queue and approval notifications, not inbox delivery or all consent mail.

Review pilot_dispatches for missing or uncertain submissions. Check Postmark activity before manually retrying a reserved or check_delivery record. The dashboard uses collection scans suited to the pilot. Review read volume before expanding.

## Recovery

Keep daily backups and seven-day point-in-time recovery. The recovery window builds from activation. Check earliestVersionTime before choosing a recovery point. Restore to a separate database, validate access and compare records before any cutover. Never send notifications from restored data.
