import React from 'react';
import { expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { JoinNetworkView } from './JoinNetworkView';
import { FirebasePeopleRepo } from '../../data/repos/firebase/people';
import type { Organization, Person, Ecosystem } from '../../domain/types';
import { AGREEMENT_VERSIONS } from '../../domain/agreements/types';

vi.mock('../../app/AuthProvider', () => ({ useAuthContext: () => ({ session: {} }) }));
vi.mock('../../services/firebaseApp', () => ({ isFirebaseEnabled: () => true }));
vi.mock('../../app/config', () => ({CONFIG: {IS_DEMO_MODE:false}}));
vi.mock('../../services/firestoreClient', () => ({
  whereEquals: vi.fn(),
  getDocument: async () => ({id:'admin', organization_id:'partner',primary_organization_id:'operator',system_role:'platform_admin'}),
  queryCollection: async (name:string) => name === 'person_memberships'
    ? [{status:'active',organization_id:'operator',system_role:'platform_admin',ecosystem_id:'local'}]
    : [{agreement_type:'network_membership', version:'old'}, {agreement_type:'federation_compact', version:'old'},
        {agreement_type:'data_usage_agreement',version:AGREEMENT_VERSIONS.data_usage_agreement}],
}));

const partner = {id:'partner', name:'Example Partner', roles:['eso'], ecosystem_ids:['local']} as Organization;
const props: React.ComponentProps<typeof JoinNetworkView> = {
  organizations:[partner,{...partner,id:'other',name:'Other Partner'}], actingId:'operator', requestedId:null,
  person:{id:'admin',organization_id:'partner'} as Person, role:'platform_admin', loading:false,
  ecosystem:{id:'local',name:'Local'} as Ecosystem,
  onChoose:vi.fn(),onRetry:vi.fn(),onSigned:vi.fn(),onOpenIntegrationGuide:vi.fn(),
};

it('opens the linked partner from a cross-network session and resets consent on partner change',async()=>{
  const repo = new FirebasePeopleRepo({get:vi.fn(),invalidate:vi.fn()});
  const person = await repo.getById('admin');
  expect(person?.organization_id).toBe('partner');
  const view = render(<JoinNetworkView {...props} person={person!}/>);
  expect(screen.getByRole('heading',{name:'Example Partner'})).toBeTruthy();
  fireEvent.click(await screen.findByText('Read the agreements'));
  const sign = screen.getByText('Sign for my organization') as HTMLButtonElement;
  expect(sign.disabled).toBe(true);
  fireEvent.click(sign.parentElement!.querySelector('input')!);
  expect(sign.disabled).toBe(false);
  view.rerender(<JoinNetworkView {...props} requestedId="other"/>);
  fireEvent.click(await screen.findByText('Read the agreements'));
  expect((screen.getByText('Sign for my organization') as HTMLButtonElement).disabled).toBe(true);
});

it('offers a selector for a missing partner and excludes archived and out-of-network options',()=>{
  render(<JoinNetworkView {...props} requestedId="gone" organizations={[partner,
    {...partner,id:'gone',status:'archived'}, {...partner,id:'foreign',ecosystem_ids:['elsewhere']}]}/>);
  expect(screen.getAllByRole('option')).toHaveLength(2);
  fireEvent.change(screen.getByRole('combobox'),{target:{value:'partner'}});
  expect(props.onChoose).toHaveBeenCalledWith('partner');
});

it('ignores partner URL overrides for staff and shows a retry when their organization is unavailable',async()=>{
  const view = render(<JoinNetworkView {...props} role="eso_admin" actingId="partner" requestedId="other"/>);
  expect(await screen.findByText('Read the agreements')).toBeTruthy();
  expect(screen.getByRole('heading',{name:'Example Partner'})).toBeTruthy();
  expect(screen.queryByRole('combobox')).toBeNull();
  view.rerender(<JoinNetworkView {...props} role="eso_admin" organizations={[]}/>);
  expect(screen.getByText('Retry')).toBeTruthy();
});

it('opens the selected partner guide with one click even when an earlier status arrives late', async () => {
  const { FirebaseOrgAgreementsRepo } = await import('../../data/repos/firebase/orgAgreements');
  const { useJoiningNavigation } = await import('../../app/useJoiningNavigation');
  const { ORG_REQUIRED_AGREEMENTS } = await import('../../domain/agreements/types');
  const read = vi.spyOn(FirebaseOrgAgreementsRepo.prototype,'getForOrg').mockResolvedValue(
    ORG_REQUIRED_AGREEMENTS.map(type => ({
      id:type, org_id:'other', ecosystem_id:'local', agreement_type:type, version:AGREEMENT_VERSIONS[type],
      signed_at:'2026-01-01', signed_by_uid:'admin', signed_by_person_id:'admin', signed_by_name:'Admin', signed_by_role:'platform_admin' as const,
    })));
  function Entry() {
    const [guide,setGuide] = React.useState('');
    useJoiningNavigation(guide ? 'integration' : 'join_network', !!guide, () => setGuide(''), props.onRetry);
    return guide ? <h1>Guide for {guide}</h1> :
      <JoinNetworkView {...props} requestedId="other" onOpenIntegrationGuide={setGuide}/>;
  }
  try {
    render(<Entry/>);
    fireEvent.click(await screen.findByText('Open the integration guide'));
    expect(screen.getByRole('heading',{name:'Guide for other'})).toBeTruthy();
  } finally { read.mockRestore(); }
});
