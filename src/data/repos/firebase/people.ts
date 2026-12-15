import { withoutRedundantPersonalMemberships } from '../../../domain/people/memberships';
import type { Person, SystemRole } from '../../../domain/people/types';
import type { EcosystemMembership } from '../../../domain/people/types';
import { getDocument, setDocument, queryCollection, updateDocument, deleteDocument, whereEquals, whereIn } from '../../../services/firestoreClient';
import type { ViewerContext } from '../../../domain/access/policy';
import type { NetworkViewSource } from '../../networkView';

interface FirestorePersonRecord {
  id: string;
  auth_uid?: string;
  first_name: string;
  last_name: string;
  email: string;
  avatar_url?: string;
  role?: string;
  system_role: SystemRole;
  organization_id?: string;
  primary_organization_id: string;
  ecosystem_id?: string;
  tags?: string[];
  external_refs?: Person['external_refs'];
  links?: Person['links'];
  organization_affiliations?: Person['organization_affiliations'];
  secondary_profile?: Person['secondary_profile'];
  secondary_emails?: string[];
  status?: 'active' | 'revoked';
}

interface FirestorePersonMembershipRecord {
  id: string;
  person_id: string;
  ecosystem_id: string;
  organization_id: string;
  system_role: SystemRole;
  status: 'active' | 'inactive' | 'invited';
  joined_at: string;
}

const toPerson = (
  record: FirestorePersonRecord,
  memberships: FirestorePersonMembershipRecord[]
): Person => {
  const activeMemberships = withoutRedundantPersonalMemberships(
    memberships.filter((membership) => membership.status === 'active')
  );
  const primaryMembership = activeMemberships[0];
  const normalizedMemberships: EcosystemMembership[] = activeMemberships.map((membership) => ({
    ecosystem_id: membership.ecosystem_id,
    system_role: membership.system_role,
    joined_at: membership.joined_at,
  }));

  return {
    id: record.id,
    first_name: record.first_name,
    last_name: record.last_name,
    email: record.email,
    avatar_url: record.avatar_url,
    role: record.role || '',
    system_role: primaryMembership?.system_role || record.system_role,
    // Platform admins may hold a network-level membership separate from
    // their own partner organization. Staff remain scoped to their membership.
    organization_id: (record.system_role === 'platform_admin' && record.organization_id)
      || primaryMembership?.organization_id || record.organization_id || record.primary_organization_id,
    ecosystem_id: primaryMembership?.ecosystem_id || record.ecosystem_id || '',
    memberships: normalizedMemberships,
    organization_affiliations: record.organization_affiliations,
    secondary_profile: record.secondary_profile,
    tags: record.tags,
    external_refs: record.external_refs,
    links: record.links,
    secondary_emails: record.secondary_emails,
    status: record.status,
  };
};

export class FirebasePeopleRepo {
  constructor(private networkView: NetworkViewSource) {}

  async getById(id: string): Promise<Person | null> {
    const record = await getDocument<FirestorePersonRecord>('people', id);
    if (!record) {
      return null;
    }

    const memberships = await this.getMembershipsForPerson(record.id);
    return toPerson(record, memberships);
  }

  async getByAuthUid(authUid: string): Promise<Person | null> {
    const matches = await queryCollection<FirestorePersonRecord>('people', [whereEquals('auth_uid', authUid)]);
    const record = matches[0];
    if (!record) {
      return null;
    }

    const memberships = await this.getMembershipsForPerson(record.id);
    return toPerson(record, memberships);
  }

  async getByEmail(email: string): Promise<Person | null> {
    const normalizedEmail = email.trim().toLowerCase();
    const matches = await queryCollection<FirestorePersonRecord>('people', [whereEquals('email', normalizedEmail)]);
    const record = matches[0];
    if (!record) {
      return null;
    }

    const memberships = await this.getMembershipsForPerson(record.id);
    return toPerson(record, memberships);
  }

  async getMembershipsForPerson(personId: string): Promise<FirestorePersonMembershipRecord[]> {
    return queryCollection<FirestorePersonMembershipRecord>('person_memberships', [whereEquals('person_id', personId)]);
  }

  /**
   * People visible to the viewer, via the network view. Firestore rules only
   * allow reading your own person record directly; everyone else comes back
   * from getNetworkView with the compact's privacy rules applied.
   */
  async getAll(viewer: ViewerContext, ecosystemId?: string): Promise<Person[]> {
    return (await this.networkView.get(viewer, ecosystemId)).people;
  }

  async getAllDemoPersonas(): Promise<Person[]> {
    return [];
  }

  async add(person: Person): Promise<void> {
    const record: FirestorePersonRecord = {
        id: person.id,
        first_name: person.first_name,
        last_name: person.last_name,
        email: person.email,
        avatar_url: person.avatar_url,
        role: person.role,
        system_role: person.system_role,
        primary_organization_id: person.organization_id,
        ecosystem_id: person.ecosystem_id,
        tags: person.tags,
        external_refs: person.external_refs,
        links: person.links,
        organization_affiliations: person.organization_affiliations,
        secondary_profile: person.secondary_profile,
    };
    await setDocument('people', person.id, record);
    this.networkView.invalidate();
  }

  async archive(id: string): Promise<void> {
    await updateDocument('people', id, { status: 'revoked' });
  }

  async delete(id: string): Promise<void> {
    await deleteDocument('people', id);
  }

  async update(id: string, updates: Partial<Person>): Promise<void> {
    // Validate secondary email exclusivity before writing
    if (updates.secondary_emails && updates.secondary_emails.length > 0) {
      const emails = updates.secondary_emails.map(e => e.toLowerCase().trim()).filter(Boolean);

      // Each secondary email must not be used as primary or secondary by anyone else
      const [primaryConflicts, secondaryConflicts] = await Promise.all([
        Promise.all(emails.map(e => queryCollection<FirestorePersonRecord>('people', [whereEquals('email', e)]))),
        queryCollection<FirestorePersonRecord>('people', [whereIn('secondary_emails', emails)]),
      ]);

      for (let i = 0; i < emails.length; i++) {
        const conflict = primaryConflicts[i].find(p => p.id !== id);
        if (conflict) throw new Error(`${emails[i]} is already the primary email of another person.`);
      }
      const secondaryConflict = secondaryConflicts.find(p => p.id !== id);
      if (secondaryConflict) throw new Error(`One of these emails is already a secondary email on another account.`);
    }

    // Map domain field names to Firestore field names
    const mapped: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(updates)) {
      if (value === undefined) continue;
      // organization_id in the domain model maps to primary_organization_id in Firestore
      if (key === 'organization_id') {
        mapped['primary_organization_id'] = value;
      } else {
        mapped[key] = value;
      }
    }
    await updateDocument('people', id, mapped as any);
    this.networkView.invalidate();
  }
}
