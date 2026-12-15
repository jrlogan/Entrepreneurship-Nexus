
import React, { useState, useEffect, useMemo } from 'react';
import { Organization, Person, Referral } from '../../domain/types';
import { Modal, FORM_LABEL_CLASS, FORM_SELECT_CLASS, FORM_TEXTAREA_CLASS, FORM_INPUT_CLASS } from '../../shared/ui/Components';
import { useRepos, useViewer } from '../../data/AppDataContext';

interface CreateReferralModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSave: (referral: Partial<Referral>) => void;
    subjectOrg?: Organization;
    subjectPersonId?: string; // Pre-select a specific person as the referral subject
    organizations: Organization[];
    currentOrgId: string;
}

export const CreateReferralModal = ({ isOpen, onClose, onSave, subjectOrg, subjectPersonId, organizations, currentOrgId }: CreateReferralModalProps) => {
    const repos = useRepos();
    const viewer = useViewer();
    const [receivingOrgId, setReceivingOrgId] = useState('');
    const [selectedSubjectId, setSelectedSubjectId] = useState('');
    const [selectedPersonId, setSelectedPersonId] = useState('');
    const [contactName, setContactName] = useState('');
    const [notes, setNotes] = useState('');
    const [agreed, setAgreed] = useState(false);
    const [availablePeople, setAvailablePeople] = useState<Person[]>([]);
    const [formError, setFormError] = useState('');

    useEffect(() => {
        if (isOpen) {
            setReceivingOrgId('');
            setSelectedSubjectId(subjectOrg?.id || '');
            setSelectedPersonId(subjectPersonId || '');
            setContactName('');
            setNotes('');
            setAgreed(false);
        }
    }, [isOpen, subjectOrg, subjectPersonId]);

    // Determine the active subject (either passed in or selected)
    const activeSubjectId = subjectOrg?.id || selectedSubjectId;
    const activeSubject = organizations.find(o => o.id === activeSubjectId);

    // Fetch people for the selected org
    useEffect(() => {
        let cancelled = false;

        const loadAvailablePeople = async () => {
            if (!activeSubjectId) {
                setAvailablePeople([]);
                return;
            }

            const people = await repos.people.getAll(viewer);
            if (!cancelled) {
                setAvailablePeople(people.filter((person) => person.organization_id === activeSubjectId));
            }
        };

        void loadAvailablePeople();
        return () => {
            cancelled = true;
        };
    }, [activeSubjectId, repos]);

    // Filter potential subjects (exclude current org)
    const subjectCandidates = organizations.filter(o => o.id !== currentOrgId);

    // Filter targets (ESOs, not current org, not subject)
    const targetOrgs = organizations.filter(o => 
        o.id !== currentOrgId && 
        o.id !== activeSubjectId && 
        o.roles.includes('eso')
    );

    const recipient = targetOrgs.find(o => o.id === receivingOrgId);
    const needsApproval = (recipient as { requires_founder_approval?: boolean })?.requires_founder_approval || recipient?.tax_status === 'for_profit' || recipient?.membership_tier === 'referral_partner'
        || (recipient as { _membership_tier?: string } | undefined)?._membership_tier === 'referral_partner';
    const [saving, setSaving] = useState(false);
    const handleSave = async () => {
        setFormError('');
        if (!receivingOrgId) {
            setFormError('Please select a recipient organization.');
            return;
        }
        if (!activeSubjectId) {
            setFormError('Please select an organization to refer.');
            return;
        }

        const finalNotes = !selectedPersonId && contactName
            ? `Primary Contact: ${contactName}\n\n${notes}` : notes;

        if (needsApproval && !selectedPersonId) {
            setFormError('Select a founder with an email address or use the full referral form.');
            return;
        }
        setSaving(true);
        try {
            await onSave({
                referring_org_id: currentOrgId,
                receiving_org_id: receivingOrgId,
                subject_org_id: activeSubjectId,
                subject_person_id: selectedPersonId || null,
                date: new Date().toISOString(),
                status: 'pending',
                notes: finalNotes,
                ecosystem_id: viewer.ecosystemId,
                entrepreneur_agreed: agreed,
                intro_email_sent: false
            });

            setReceivingOrgId('');
            setSelectedSubjectId('');
            setSelectedPersonId('');
            setContactName('');
            setNotes('');
            setAgreed(false);
            onClose();
        } catch (error) {
            setFormError(error instanceof Error ? error.message : 'Unable to submit this introduction.');
        } finally { setSaving(false); }
    };

    const modalTitle = activeSubject ? `Refer ${activeSubject.name}` : "New Referral";

    return (
        <Modal isOpen={isOpen} onClose={onClose} title={modalTitle}>
            <div className="space-y-4">
                {subjectOrg ? (
                    <p className="text-sm text-gray-600">Send a warm introduction for <strong>{subjectOrg.name}</strong> to another support organization in the network.</p>
                ) : (
                    <div>
                        <label htmlFor="referral-subject-org" className={FORM_LABEL_CLASS}>Organization to Refer</label>
                        <select 
                            id="referral-subject-org"
                            className={FORM_SELECT_CLASS} 
                            value={selectedSubjectId} 
                            onChange={e => {
                                setSelectedSubjectId(e.target.value);
                                setAgreed(false); setSelectedPersonId(''); // Reset person when org changes
                            }}
                        >
                            <option value="">-- Select Organization --</option>
                            {subjectCandidates.map(o => (
                                <option key={o.id} value={o.id}>{o.name}</option>
                            ))}
                        </select>
                        <p className="text-xs text-gray-500 mt-1">Select the client/entity you want to refer.</p>
                    </div>
                )}

                {activeSubjectId && (
                    <div>
                        <label htmlFor={availablePeople.length > 0 ? 'referral-subject-person' : 'referral-contact-name'} className={FORM_LABEL_CLASS}>Person / Contact</label>
                        {availablePeople.length > 0 ? (
                            <select 
                                id="referral-subject-person"
                                className={FORM_SELECT_CLASS}
                                value={selectedPersonId}
                                onChange={e => { setAgreed(false); setSelectedPersonId(e.target.value); }}
                            >
                                <option value="">-- Select Person (Optional) --</option>
                                {availablePeople.map(p => (
                                    <option key={p.id} value={p.id}>{p.first_name} {p.last_name} ({p.role})</option>
                                ))}
                            </select>
                        ) : (
                            <div>
                                <input 
                                    id="referral-contact-name"
                                    className={FORM_INPUT_CLASS}
                                    placeholder="Contact Name (e.g. John Doe)"
                                    value={contactName}
                                    onChange={e => setContactName(e.target.value)}
                                />
                                <p className="text-xs text-gray-500 mt-1">No people profiles found for this org. Enter name manually.</p>
                            </div>
                        )}
                    </div>
                )}
                
                <div>
                    <label htmlFor="referral-recipient-org" className={FORM_LABEL_CLASS}>Recipient Organization (ESO)</label>
                    <select id="referral-recipient-org" className={FORM_SELECT_CLASS} value={receivingOrgId} onChange={e => { setAgreed(false); setReceivingOrgId(e.target.value); }}>
                        <option value="">-- Select Partner --</option>
                        {targetOrgs.map(o => (
                            <option key={o.id} value={o.id}>{o.name}</option>
                        ))}
                    </select>
                </div>

                <div>
                    <label htmlFor="referral-notes" className={FORM_LABEL_CLASS}>Introduction / Notes</label>
                    <textarea 
                        id="referral-notes"
                        className={FORM_TEXTAREA_CLASS} 
                        rows={4} 
                        value={notes} 
                        onChange={e => setNotes(e.target.value)} 
                        placeholder="Why are you referring them? What help do they need?"
                    />
                </div>

                {needsApproval && <p className="rounded bg-indigo-50 p-3 text-sm text-indigo-900">The founder has seven days to review your note. Nexus will only deliver this introduction if they approve.</p>}
                <label className="flex items-start gap-2 rounded bg-slate-50 p-3 text-sm">
                    <input type="checkbox" className="mt-1" checked={agreed} onChange={e => setAgreed(e.target.checked)} />
                    I confirm the entrepreneur agreed to this introduction and follow-up about the requested help. This does not authorize marketing.
                </label>

                {formError && <p className="text-sm text-red-600 mt-2">{formError}</p>}
                <div className="flex justify-end pt-2 gap-2">
                    <button onClick={onClose} className="px-4 py-2 border rounded hover:bg-gray-50 text-sm">Cancel</button>
                    <button onClick={handleSave} disabled={!agreed || saving} className="disabled:opacity-50 px-4 py-2 bg-indigo-600 text-white rounded hover:bg-indigo-700 text-sm">{needsApproval ? 'Request founder approval' : 'Send Referral'}</button>
                </div>
            </div>
        </Modal>
    );
};
