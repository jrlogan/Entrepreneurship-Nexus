import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { Organization } from '../../domain/types';
import { PartnerTrust, approval, destination, eligible } from './PartnerTrust';
import { FirstReferral } from './FirstReferral';
import { PartnerActions } from '../admin/PartnerActions';
import { callHttpFunction } from '../../services/httpFunctionClient';

vi.mock('../../app/config',()=>({CONFIG:{IS_DEMO_MODE:false}}));
vi.mock('../../services/httpFunctionClient',()=>({callHttpFunction:vi.fn()}));
vi.mock('../../data/AppDataContext',()=>({useRepos:()=>({})}));

const org = {id:'a',name:'A',roles:['eso'],_compact_signed:true,ecosystem_ids:['eco'],support_offerings:['funding']} as Organization;
const restricted = {...org,id:'b',name:'B',_membership_tier:'referral_partner' as const};

describe('Partner tools',()=>{
  it('separates tier, signature, network and founder approval',()=>{
    expect(eligible(org,'other')).toBe(false);
    expect(eligible({...org,_compact_signed:undefined},'eco')).toBe(false);
    expect(eligible(restricted,'eco')).toBe(true);
    expect(approval({...org,requires_founder_approval:true})).toBe(true);
    expect(approval({...org,tax_status:'for_profit'})).toBe(true);
    expect(destination(restricted)).toContain('Referral partner · Founder approval required · Capital');
    render(<PartnerTrust org={{...restricted,_compact_signed:false}}/>);
    expect(screen.getByText(/Listed only/)).toBeTruthy();
  });
  it('opens a self-addressed draft and excludes approval routes from BCC',async()=>{
    const http=vi.mocked(callHttpFunction);
    http.mockReset().mockResolvedValueOnce({to:'coach@example.org',bcc:'route@example.org',subject:'Nexus BCC test 123',check_id:'123'})
      .mockResolvedValueOnce({status:'received'});
    render(<FirstReferral org="sender" eco="eco" organizations={[org,restricted]} track={()=>{}}/>);
    expect(http).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText('Prepare BCC test'));
    expect((await screen.findByText('Open email draft')).getAttribute('href')).toContain('bcc=route%40example.org');
    expect(screen.queryByText(/B · Referral partner/)).toBeNull();
    fireEvent.change(screen.getByLabelText(/Member for a new/),{target:{value:'a'}});
    expect(screen.queryByText(/on_file/)).toBeNull();
    fireEvent.click(screen.getByText(/I have the founder/));
    expect(screen.getByText(/on_file/)).toBeTruthy();
    fireEvent.click(screen.getByText('Check receipt'));
    expect(await screen.findByText(/Test received/)).toBeTruthy();
    expect(http.mock.calls.map(c=>c[0])).toEqual(['referralEmailCheck','referralEmailCheck']);
  });
  it('loads contacts without sending and reminds an existing admin only on click',async()=>{
    const http=vi.mocked(callHttpFunction);
    http.mockReset().mockResolvedValueOnce({admins:['admin@example.org'],pending:[]}).mockResolvedValueOnce({email_status:'sent'});
    render(<PartnerActions org={org} eco="eco" refresh={()=>{}}/>);
    fireEvent.click(screen.getByText('Onboarding & access'));
    const button=await screen.findByText('Send agreement reminder');
    expect(http.mock.calls.map(c=>c[0])).toEqual(['pilotAdmin']);
    fireEvent.click(button);
    expect(await screen.findByText(/Email status — sent/)).toBeTruthy();
    expect(http).toHaveBeenCalledWith('createInvite',expect.objectContaining({organization_id:'a',reminder:true,email:'admin@example.org'}));
  });
});
