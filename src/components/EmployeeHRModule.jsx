import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api, ApiError } from '../lib/apiClient';
import './styles/employee-hr.css';
import './styles/employee-hr-overrides.css';

const EMPTY_FORM = {
  firstName: '', lastName: '', fatherName: '', motherName: '', dateOfBirth: '', phone: '', email: '',
  address: { line1: '', line2: '', city: '', state: '', postalCode: '', country: '' }, qualificationsText: '', expertiseText: '',
  department: '', designation: '', joiningDate: '', employmentType: 'Permanent',
  invitationRole: 'Employee', reportingManagerId: '',
};
const textList = (value) => value.split(',').map((item) => item.trim()).filter(Boolean);
const dateValue = (value) => value ? String(value).slice(0, 10) : '';
const fullName = (record) => [record?.firstName, record?.lastName].filter(Boolean).join(' ') || 'Employee';

export default function EmployeeHRModule({ user, onSignOut, onChangePassword, onSwitchProjects }) {
  const isEmployee = user?.role === 'Employee';
  const canManage = user?.role === 'HR' || user?.role === 'Admin';
  const [tab, setTab] = useState(isEmployee ? 'my-profile' : 'overview');
  const [summary, setSummary] = useState(null);
  const [report, setReport] = useState(null);
  const [pageData, setPageData] = useState({ items: [], total: 0, page: 1, pages: 0 });
  const [managerOptions, setManagerOptions] = useState([]);
  const [profile, setProfile] = useState(null);
  const [myAssignments, setMyAssignments] = useState([]);
  const [selected, setSelected] = useState(null);
  const [query, setQuery] = useState({ search: '', department: '', designation: '', employmentStatus: '', joiningFrom: '', joiningTo: '', page: 1, limit: 20, sortBy: 'createdAt', sortOrder: 'desc' });
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState('');
  const [selfEditing, setSelfEditing] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [invitationLink, setInvitationLink] = useState("");
  const [invitationTarget, setInvitationTarget] = useState("");
  const [rejectReason, setRejectReason] = useState('');
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const invitationGen = useRef(0);

  // Stale-link hygiene: invalidate the invitation generation on navigation
  // (tab change), target change, or email change so late responses from a
  // superseded send are dropped even after the state setter runs.
  useEffect(() => {
    setInvitationLink("");
    setInvitationTarget("");
    invitationGen.current += 1;
  }, [tab]);

  useEffect(() => {
    setInvitationLink("");
    setInvitationTarget("");
    invitationGen.current += 1;
  }, [selected]);

  useEffect(() => {
    invitationGen.current += 1;
    setInvitationLink("");
    setInvitationTarget("");
  }, [inviteEmail]);

  const loadDirectory = useCallback(async (overrides = {}) => {
    const params = new URLSearchParams(Object.entries({ ...query, ...overrides }).filter(([, value]) => value !== '' && value !== null && value !== undefined));
    const result = await api.get(`/api/v1/employees?${params}`);
    setPageData(result.data);
  }, [query]);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      if (isEmployee) {
        const result = await api.get('/api/v1/employees/me');
        setProfile({ ...result.data, account: result.account });
      } else {
        const [dashboard, _directory, managers] = await Promise.all([
          api.get('/api/v1/hr/dashboard'),
          loadDirectory(),
          api.get('/api/v1/employees?employmentStatus=Active&page=1&limit=100&sortBy=firstName&sortOrder=asc'),
        ]);
        setSummary(dashboard.data);
        setManagerOptions(managers.data.items || []);
      }
    } catch (requestError) {
      setError(requestError instanceof ApiError ? requestError.message : 'Employee information could not be loaded.');
    } finally { setLoading(false); }
  }, [isEmployee, loadDirectory]);

  const loadMyProjects = async () => {
    setLoading(true); setError('');
    try { const result = await api.get('/api/v1/employees/me/assignments?limit=100'); setMyAssignments(result.data.items || []); }
    catch (requestError) { setError(requestError?.message || 'Your project assignments could not be loaded.'); }
    finally { setLoading(false); }
  };

  useEffect(() => { load(); }, [load]);

  const editRecord = async (record) => {
    setError(''); setNotice('');
    try {
      const detail = await api.get(`/api/v1/employees/${record._id}`);
      const selectedRecord = { ...detail.data, account: detail.account };
      setSelected(selectedRecord); setEditingId(String(record._id)); setTab('profile');
      setForm({ ...EMPTY_FORM, ...selectedRecord, dateOfBirth: dateValue(selectedRecord.dateOfBirth), joiningDate: dateValue(selectedRecord.joiningDate), address: { ...EMPTY_FORM.address, ...(selectedRecord.address || {}) }, qualificationsText: (selectedRecord.qualifications || []).join(', '), expertiseText: (selectedRecord.subjectExpertise || []).join(', ') });
    } catch (requestError) { setError(requestError?.message || 'Employee profile could not be loaded.'); }
  };

  const submitEmployee = async (event) => {
    event.preventDefault(); setSaving(true); setError(''); setNotice('');
    const payload = {
      firstName: form.firstName, lastName: form.lastName, fatherName: form.fatherName, motherName: form.motherName,
      dateOfBirth: form.dateOfBirth, phone: form.phone, email: form.email, address: form.address,
      qualifications: textList(form.qualificationsText), subjectExpertise: textList(form.expertiseText),
      department: form.department, designation: form.designation, employmentType: form.employmentType,
      invitationRole: form.invitationRole,
      reportingManagerId: form.reportingManagerId || null,
      ...(editingId ? {} : { joiningDate: form.joiningDate }),
    };
    try {
      const result = editingId
        ? await api.patch(`/api/v1/employees/${editingId}`, payload)
        : await api.post('/api/v1/employees', payload);
      setSelected(result.data); setEditingId(String(result.data._id)); setNotice(editingId ? 'Employee profile saved.' : `Employee created with ID ${result.data.employeeId}.`);
      await load(); setTab('profile');
    } catch (requestError) { setError(requestError?.message || 'Employee could not be saved.'); }
    finally { setSaving(false); }
  };

  const saveSelfContact = async (event) => {
    event.preventDefault(); setSaving(true); setError(''); setNotice('');
    try {
      const result = await api.patch('/api/v1/employees/me', { phone: form.phone, address: form.address });
      setProfile({ ...result.data, account: profile?.account }); setSelfEditing(false); setNotice('Your contact details were updated.');
    } catch (requestError) { setError(requestError?.message || 'Contact details could not be updated.'); }
    finally { setSaving(false); }
  };

  const decide = async (status) => {
    if (status === 'Rejected' && !rejectReason.trim()) { setError('Add a reason before rejecting onboarding.'); return; }
    setSaving(true); setError(''); setNotice('');
    try {
      const result = await api.post(`/api/v1/employees/${selected._id}/onboarding-decision`, { status, reason: rejectReason.trim() });
      setSelected(result.data); setNotice(`Onboarding ${status.toLowerCase()}.`); setRejectReason(''); await load();
    } catch (requestError) { setError(requestError?.message || 'Onboarding status could not be updated.'); }
    finally { setSaving(false); }
  };

  const sendInvitation = async () => {
    const target = inviteEmail.trim() || selected?.email;
    if (!target) { setError("Enter the account email for the invitation."); return; }
    const gen = ++invitationGen.current;
    setSaving(true); setError(""); setNotice("");
    setInvitationLink(""); setInvitationTarget(target);
    try {
      const result = await api.post("/api/v1/auth/invitations", { email: target, role: selected.invitationRole || "Employee", employeeRecordId: selected._id });
      // Drop late responses whose generation was invalidated by navigation,
      // target change, or email change before the response arrived.
      if (invitationGen.current !== gen) { return; }
      if (user?.role === "Admin" && typeof result?.invitationLink === "string") {
        setInvitationLink(result.invitationLink);
      }
      setNotice(result?.message || "Invitation sent. The account becomes active when the employee accepts it.");
    } catch (requestError) { setError(requestError?.message || "Invitation could not be sent."); }
    finally { setSaving(false); }
  };

  const copyInvitation = async () => {
    try { await navigator.clipboard.writeText(invitationLink); setInvitationLink(""); setInvitationTarget(""); setNotice("Invitation link copied securely."); }
    catch { setError("Clipboard access was denied. Send a new invitation if needed."); }
  };

  const suspendAccount = async () => {
    if (!selected?.account || selected.account.status !== 'Active') return;
    if (!window.confirm('Suspend this linked login and revoke all its active sessions? This is separate from employment status.')) return;
    setSaving(true); setError(''); setNotice('');
    try {
      await api.post(`/api/v1/employees/${selected._id}/account-suspension`, { confirm: true });
      setSelected({ ...selected, account: { ...selected.account, status: 'Suspended' } });
      setNotice('The linked account was suspended and active sessions were revoked.');
    } catch (requestError) { setError(requestError?.message || 'The linked account could not be suspended.'); }
    finally { setSaving(false); }
  };

  const reviewDocument = async (document, status) => {
    const reason = status === 'Rejected' ? window.prompt('Reason for rejecting this document:') : '';
    if (status === 'Rejected' && !reason?.trim()) return;
    try {
      const result = await api.patch(`/api/v1/employees/${selected._id}/documents/${document._id}/verification`, { status, reason });
      setSelected(result.data); setNotice(`Document marked ${status.toLowerCase()}.`); await load();
    } catch (requestError) { setError(requestError?.message || 'Document review could not be saved.'); }
  };

  const uploadFile = async (event) => {
    const file = event.target.files?.[0]; if (!file || !selected) return;
    const category = window.prompt('Document category (for example, Resume or Identity proof):');
    if (!category?.trim()) { event.target.value = ''; return; }
    setError(''); setNotice('');
    try {
      await api.upload(`/api/v1/employees/${selected._id}/documents`, file, {
        'Content-Type': file.type, 'X-Document-Category': category.trim(), 'X-Document-Filename': file.name,
      });
      setNotice('Document uploaded for verification.'); await load();
    } catch (requestError) { setError(requestError?.message || 'Document storage is currently unavailable.'); }
    finally { event.target.value = ''; }
  };

  const downloadDocument = async (document) => {
    try {
      const employeeRecord = selected || profile;
      const blob = await api.download(`/api/v1/employees/${employeeRecord._id}/documents/${document._id}/download`);
      const url = URL.createObjectURL(blob); const anchor = window.document.createElement('a');
      anchor.href = url; anchor.download = document.originalName; anchor.click(); URL.revokeObjectURL(url);
    } catch (requestError) { setError(requestError?.message || 'Document could not be downloaded.'); }
  };

  const rows = pageData.items || [];
  const departments = useMemo(() => [...new Set(rows.map((item) => item.department).filter(Boolean))], [rows]);
  const countTiles = summary ? [
    ['Total employees', summary.total], ['Pending verification', summary.counts?.['Pending verification'] || 0],
    ['Active', summary.counts?.Active || 0], ['Onboarding', summary.counts?.Onboarding || 0],
  ] : [];

  return (
    <div className="ems-shell">
      <aside className="ems-sidebar">
        <div className="ems-brand"><span>VT</span><div><b>Vidyaa Tech</b><small>EMPLOYEE MANAGEMENT</small></div></div>
        <div className="ems-user"><span>{(user?.name || user?.email || 'U').slice(0, 1).toUpperCase()}</span><div><b>{user?.name || user?.email}</b><small>{user?.role}</small></div></div>
        <nav aria-label="Employee management">
          {isEmployee ? <><button className={tab === 'my-profile' ? 'active' : ''} onClick={() => setTab('my-profile')}>My profile</button><button className={tab === 'my-projects' ? 'active' : ''} onClick={() => { setTab('my-projects'); loadMyProjects(); }}>My projects</button></> : <>
            <button className={tab === 'overview' ? 'active' : ''} onClick={() => setTab('overview')}>HR overview</button>
            <button className={tab === 'directory' ? 'active' : ''} onClick={() => { setTab('directory'); loadDirectory().catch((e) => setError(e.message)); }}>Employee directory</button>
            <button className={tab === 'register' ? 'active' : ''} onClick={() => { setForm(EMPTY_FORM); setEditingId(''); setSelected(null); setTab('register'); }}>Register employee</button>
            <button className={tab === 'reports' ? 'active' : ''} onClick={async () => { setTab('reports'); setError(''); try { const result = await api.get('/api/v1/hr/reports/employee-summary'); setReport(result.data); } catch (e) { setError(e?.message || 'Employee report could not be loaded.'); } }}>Employee reports</button>
            {user?.role === 'Admin' && onSwitchProjects && <button onClick={onSwitchProjects}>Projects</button>}
          </>}
        </nav>
        <div className="ems-sidebar-actions"><button onClick={onChangePassword}>Change password</button><button onClick={onSignOut}>Sign out</button></div>
      </aside>
      <main className="ems-main">
        <header className="ems-topbar"><div><small>EMPLOYEE MANAGEMENT</small><h1>{isEmployee ? 'My employee profile' : tab === 'overview' ? 'HR workspace' : tab === 'directory' ? 'Employee directory' : tab === 'register' ? 'Employee registration' : 'Employee profile'}</h1></div><button className="ems-refresh" onClick={() => load()} disabled={loading}>Refresh</button></header>
        <section className="ems-content">
          {notice && <div className="ems-alert success" role="status">{notice}</div>}
          {user?.role === 'Admin' && invitationLink && <button className="ems-secondary" onClick={copyInvitation}>Copy staging invitation link</button>}
          {error && <div className="ems-alert error" role="alert">{error}</div>}
          {loading ? <div className="ems-loading" role="status">Loading employee information…</div> : null}

          {!loading && isEmployee && profile && (selfEditing
            ? <SelfContactForm profile={profile} saving={saving} onCancel={() => setSelfEditing(false)} onSubmit={saveSelfContact} form={form} setForm={setForm} />
            : <ProfileView profile={profile} self accountStatus={profile.account?.status} onEdit={() => { setForm({ ...EMPTY_FORM, ...profile, address: { ...EMPTY_FORM.address, ...(profile.address || {}) } }); setSelfEditing(true); }} onDownloadDocument={downloadDocument} />)}
          {!loading && isEmployee && !profile && !error && <EmptyState title="No employee profile is linked" text="Contact HR to link your account to your employee record." />}
          {!loading && isEmployee && tab === 'my-projects' && <section className="ems-card"><div className="ems-card-head"><div><h2>My project assignments</h2><p>Only your own assignments and individual targets are shown.</p></div></div>{myAssignments.length ? <div className="ems-table-wrap"><table className="ems-table"><thead><tr><th>Project</th><th>Sub-project</th><th>Start date</th><th>End date</th><th>Daily target</th><th>Status</th></tr></thead><tbody>{myAssignments.map((item) => <tr key={item._id}><td><b>{item.projectId?.projectName || 'Project'}</b><small>{item.projectId?.projectCode}</small></td><td><b>{item.subProjectId?.subProjectName || 'Sub-project'}</b><small>{item.subProjectId?.subProjectCode}</small></td><td>{dateValue(item.effectiveStartDate)}</td><td>{dateValue(item.effectiveEndDate)}</td><td><b>{item.target} {item.unitCode}</b></td><td><span className="ems-status">{item.status}</span></td></tr>)}</tbody></table></div> : <EmptyState title="No assignments yet" text="HR or your Project Manager will add your work assignments here." />}</section>}

          {!loading && canManage && tab === 'overview' && <>
            <div className="ems-welcome"><div><span>PEOPLE OPERATIONS</span><h2>Good to see you, {user?.name || 'HR'}.</h2><p>Review employee records and onboarding using current server data.</p></div><button className="ems-primary" onClick={() => { setForm(EMPTY_FORM); setEditingId(''); setTab('register'); }}>Register employee</button></div>
            <div className="ems-metrics">{countTiles.map(([label, value]) => <article key={label}><small>{label}</small><strong>{value ?? '—'}</strong></article>)}</div>
            <section className="ems-card"><div className="ems-card-head"><div><h2>Pending onboarding review</h2><p>Records awaiting HR verification</p></div><button onClick={() => { setQuery({ ...query, employmentStatus: 'Pending verification', page: 1 }); setTab('directory'); loadDirectory({ employmentStatus: 'Pending verification', page: 1 }).catch((e) => setError(e.message)); }}>View directory</button></div>
              {(summary?.pendingReview || []).length ? <EmployeeTable items={summary.pendingReview} onSelect={editRecord} /> : <EmptyState title="Nothing awaiting review" text="New registrations will appear here when submitted." />}
            </section>
          </>}

          {!loading && canManage && tab === 'directory' && <section className="ems-card">
            <form className="ems-filters" onSubmit={(event) => { event.preventDefault(); loadDirectory({ ...query, page: 1 }).catch((e) => setError(e.message)); }}>
              <input aria-label="Search name or employee ID" placeholder="Search name or employee ID" value={query.search} onChange={(e) => setQuery({ ...query, search: e.target.value })} />
              <input aria-label="Department filter" placeholder="Department" list="ems-departments" value={query.department} onChange={(e) => setQuery({ ...query, department: e.target.value })} /><datalist id="ems-departments">{departments.map((item) => <option key={item}>{item}</option>)}</datalist>
              <select aria-label="Lifecycle status" value={query.employmentStatus} onChange={(e) => setQuery({ ...query, employmentStatus: e.target.value })}><option value="">All lifecycle states</option>{['Draft', 'Pending verification', 'Approved', 'Onboarding', 'Active', 'Suspended', 'Terminated', 'Rejected'].map((item) => <option key={item}>{item}</option>)}</select>
              <input aria-label="Joining date from" type="date" value={query.joiningFrom} onChange={(e) => setQuery({ ...query, joiningFrom: e.target.value })} />
              <input aria-label="Joining date to" type="date" value={query.joiningTo} onChange={(e) => setQuery({ ...query, joiningTo: e.target.value })} />
              <select aria-label="Sort employees" value={`${query.sortBy}:${query.sortOrder}`} onChange={(e) => { const [sortBy, sortOrder] = e.target.value.split(':'); setQuery({ ...query, sortBy, sortOrder }); }}><option value="createdAt:desc">Newest first</option><option value="employeeId:asc">Employee ID</option><option value="firstName:asc">Name A–Z</option><option value="joiningDate:desc">Joining date</option></select>
              <button className="ems-primary" type="submit">Search</button>
            </form>
            <EmployeeTable items={rows} onSelect={editRecord} />
            <div className="ems-pagination"><span>{pageData.total || 0} employees</span><button disabled={query.page <= 1} onClick={() => { const page = query.page - 1; setQuery({ ...query, page }); loadDirectory({ page }).catch((e) => setError(e.message)); }}>Previous</button><span>Page {pageData.page || query.page} of {pageData.pages || 1}</span><button disabled={query.page >= (pageData.pages || 1)} onClick={() => { const page = query.page + 1; setQuery({ ...query, page }); loadDirectory({ page }).catch((e) => setError(e.message)); }}>Next</button></div>
          </section>}

          {!loading && canManage && tab === 'reports' && <section className="ems-card"><div className="ems-card-head"><div><h2>Employee summary</h2><p>Aggregated counts only. No salary or private account data.</p></div></div>{report ? <div className="ems-report-grid"><ReportGroup title="By department" rows={report.departments} /><ReportGroup title="By lifecycle" rows={report.lifecycle} /></div> : <EmptyState title="Report not loaded" text="Use the report tab to request current database counts." />}</section>}
          {!loading && canManage && tab === 'register' && <EmployeeForm form={form} setForm={setForm} onSubmit={submitEmployee} saving={saving} actorRole={user?.role} managerOptions={managerOptions} onCancel={() => setTab('directory')} submitLabel="Create employee" />}
          {!loading && canManage && tab === 'profile' && selected && <>
            {editingId ? <EmployeeForm form={form} setForm={setForm} onSubmit={submitEmployee} saving={saving} actorRole={user?.role} managerOptions={managerOptions} submitLabel="Save profile" onCancel={() => { setEditingId(''); setTab('directory'); }} /> : <ProfileView profile={selected} accountStatus={selected.account?.status} />}
            <section className="ems-card ems-documents"><div className="ems-card-head"><div><h2>Supporting documents</h2><p>Private files; downloads require an authenticated session.</p></div><label className="ems-secondary">Upload document<input type="file" accept="application/pdf,image/jpeg,image/png" onChange={uploadFile} /></label></div>
              {(selected.documents || []).length ? selected.documents.map((doc) => <article className="ems-document" key={doc._id}><div><b>{doc.category}</b><small>{doc.originalName} · {doc.verificationStatus}</small>{doc.rejectionReason && <small className="ems-rejection">{doc.rejectionReason}</small>}</div><div><button onClick={() => downloadDocument(doc)}>Download</button>{doc.verificationStatus === 'Pending' && <><button onClick={() => reviewDocument(doc, 'Verified')}>Verify</button><button className="danger" onClick={() => reviewDocument(doc, 'Rejected')}>Reject</button></>}</div></article>) : <EmptyState title="No documents uploaded" text="Uploaded documents appear here for review." />}
            </section>
            {selected.onboardingStatus === 'Pending verification' && <section className="ems-card"><div className="ems-card-head"><div><h2>Onboarding decision</h2><p>Approval permits an invitation to be sent.</p></div></div><textarea className="ems-reason" aria-label="Rejection reason" placeholder="Reason required for rejection" value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} /><div className="ems-actions"><button className="ems-primary" disabled={saving} onClick={() => decide('Approved')}>Approve onboarding</button><button className="ems-danger" disabled={saving} onClick={() => decide('Rejected')}>Reject onboarding</button></div></section>}
            {selected.onboardingStatus === 'Approved' && <section className="ems-card"><div className="ems-card-head"><div><h2>Account invitation</h2><p>Login email may differ from the work email.</p></div></div><label className="ems-field">Invitation / login email<input type="email" value={inviteEmail} onChange={(e) => setInviteEmail(e.target.value)} placeholder={selected.email} /></label><button className="ems-primary" disabled={saving} onClick={sendInvitation}>Send secure invitation</button></section>}
            {['Active', 'Onboarding'].includes(selected.onboardingStatus) && <section className="ems-card"><div className="ems-card-head"><div><h2>Employment lifecycle</h2><p>Changing employee status does not silently alter the linked account status.</p></div></div><div className="ems-actions"><button className="ems-danger" disabled={saving} onClick={() => { if (window.confirm('Suspend this employment record? The user account status remains a separate control.')) decide('Suspended'); }}>Suspend employment</button><button className="ems-danger" disabled={saving} onClick={() => { if (window.confirm('Terminate this employment record?')) decide('Terminated'); }}>Terminate employment</button></div></section>}
            {selected.account?.status === 'Active' && <section className="ems-card"><div className="ems-card-head"><div><h2>Account access</h2><p>Separate security action; this revokes the employee's active sessions.</p></div></div><button className="ems-danger" disabled={saving} onClick={suspendAccount}>Suspend linked login</button></section>}
          </>}
        </section>
      </main>
    </div>
  );
}

function EmptyState({ title, text }) { return <div className="ems-empty"><b>{title}</b><span>{text}</span></div>; }
function ReportGroup({ title, rows = [] }) { return <div className="ems-report-group"><h3>{title}</h3>{rows.length ? rows.map((row) => <div key={row._id}><span>{row._id}</span><b>{row.count}</b></div>) : <small>No records</small>}</div>; }
function EmployeeTable({ items, onSelect }) {
  if (!items?.length) return <EmptyState title="No employee records" text="Records will appear after HR creates them." />;
  return <div className="ems-table-wrap"><table className="ems-table"><thead><tr><th>Employee</th><th>Department</th><th>Designation</th><th>Joining date</th><th>Lifecycle</th><th /></tr></thead><tbody>{items.map((item) => <tr key={item._id}><td><b>{fullName(item)}</b><small>{item.employeeId}</small></td><td>{item.department || '—'}</td><td>{item.designation || '—'}</td><td>{dateValue(item.joiningDate) || '—'}</td><td><span className={`ems-status ${String(item.onboardingStatus || 'Draft').toLowerCase().replaceAll(' ', '-')}`}>{item.onboardingStatus || 'Draft'}</span></td><td><button className="ems-link" onClick={() => onSelect(item)}>View profile</button></td></tr>)}</tbody></table></div>;
}
function ProfileView({ profile, self = false, accountStatus, onEdit, onDownloadDocument }) {
  const completenessKeys = ['firstName', 'lastName', 'email', 'phone', 'department', 'designation', 'joiningDate', 'address'];
  const complete = completenessKeys.filter((key) => key === 'address' ? Object.values(profile.address || {}).some(Boolean) : Boolean(profile[key])).length;
  return <section className="ems-card ems-profile"><div className="ems-profile-heading"><div className="ems-avatar">{fullName(profile).split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase()}</div><div><span className="ems-kicker">{self ? 'YOUR EMPLOYEE RECORD' : 'EMPLOYEE PROFILE'}</span><h2>{fullName(profile)}</h2><p>{profile.employeeId} · {profile.department || 'Department not set'}</p></div><span className="ems-status">{profile.onboardingStatus || profile.employmentStatus || 'Pending'}</span>{self && <button className="ems-secondary" onClick={onEdit}>Edit contact details</button>}</div><div className="ems-completeness"><div><span>Profile completeness</span><b>{Math.round(complete / completenessKeys.length * 100)}%</b></div><progress value={complete} max={completenessKeys.length} /></div>
    <div className="ems-profile-grid"><ProfileField label="Work email" value={profile.email} /><ProfileField label="Contact number" value={profile.phone} /><ProfileField label="Designation" value={profile.designation} /><ProfileField label="Date of joining" value={dateValue(profile.joiningDate)} /><ProfileField label="Employment type" value={profile.employmentType} /><ProfileField label="Date of birth" value={profile.dateOfBirth} /><ProfileField label="Father's name" value={profile.fatherName} /><ProfileField label="Mother's name" value={profile.motherName} /><ProfileField label="Qualifications" value={(profile.qualifications || []).join(', ')} /><ProfileField label="Subject expertise" value={(profile.subjectExpertise || []).join(', ')} /><ProfileField label="Address" value={Object.values(profile.address || {}).filter(Boolean).join(', ')} /><ProfileField label="Document verification" value={(profile.documents || []).length ? `${profile.documents.filter((doc) => doc.verificationStatus === 'Verified').length} of ${profile.documents.length} verified` : 'No documents'} /><ProfileField label="Account status" value={accountStatus || 'Not linked'} /></div>
    {self && (profile.documents || []).length > 0 && <div className="ems-history"><h3>Your documents</h3>{profile.documents.map((document) => <div key={document._id}><span>{document.category} · {document.verificationStatus}</span><button className="ems-link" onClick={() => onDownloadDocument(document)}>Download</button></div>)}</div>}
    {profile.onboardingHistory?.length > 0 && <div className="ems-history"><h3>Onboarding history</h3>{[...profile.onboardingHistory].reverse().map((event, index) => <div key={`${event.status}-${index}`}><span>{event.status}</span><small>{new Date(event.occurredAt).toLocaleDateString()}</small>{event.reason && <p>{event.reason}</p>}</div>)}</div>}
  </section>;
}
function SelfContactForm({ profile, form, setForm, saving, onCancel, onSubmit }) {
  return <form className="ems-card ems-form" onSubmit={onSubmit}><div className="ems-card-head"><div><h2>Update contact details</h2><p>Only your phone number and address can be changed here.</p></div></div><label className="ems-field">Contact number<input type="tel" value={form.phone || ''} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></label><div className="ems-form-grid">{['line1', 'line2', 'city', 'state', 'postalCode', 'country'].map((key) => <label className="ems-field" key={key}>Address {key}<input value={form.address?.[key] || ''} onChange={(e) => setForm({ ...form, address: { ...form.address, [key]: e.target.value } })} /></label>)}</div><div className="ems-actions"><button className="ems-primary" disabled={saving}>{saving ? 'Saving…' : 'Save contact details'}</button><button type="button" onClick={onCancel}>Cancel</button></div></form>;
}
function ProfileField({ label, value }) { return <div><small>{label}</small><b>{value || 'Not provided'}</b></div>; }
function EmployeeForm({ form, setForm, onSubmit, saving, submitLabel, onCancel, actorRole, managerOptions = [] }) {
  const field = (key, label, type = 'text', required = false) => <label className="ems-field" key={key}>{label}<input type={type} required={required} value={form[key] || ''} onChange={(e) => setForm({ ...form, [key]: e.target.value })} /></label>;
  return <form className="ems-card ems-form" onSubmit={onSubmit}><div className="ems-card-head"><div><h2>Employee information</h2><p>New records begin in pending verification. Work email must be unique.</p></div></div><div className="ems-form-grid">
    {field('firstName', 'First name', 'text', true)}{field('lastName', 'Last name', 'text', true)}{field('fatherName', "Father's name")}{field('motherName', "Mother's name")}{field('dateOfBirth', 'Date of birth', 'date')}{field('phone', 'Contact number', 'tel')}{field('email', 'Work email', 'email', true)}{field('department', 'Department', 'text', true)}{field('designation', 'Designation', 'text', true)}{!form._id && field('joiningDate', 'Date of joining', 'date', true)}
    <label className="ems-field">Employment type<select required value={form.employmentType} onChange={(e) => setForm({ ...form, employmentType: e.target.value })}>{['Permanent', 'Contract', 'Intern', 'Freelancer'].map((item) => <option key={item}>{item}</option>)}</select></label>
    <label className="ems-field">Account access role<select value={form.invitationRole || 'Employee'} onChange={(e) => setForm({ ...form, invitationRole: e.target.value })}>{(actorRole === 'Admin' ? ['Employee', 'HR', 'Project Manager', 'QC', 'Admin'] : ['Employee', 'HR', 'Project Manager', 'QC']).map((item) => <option key={item}>{item}</option>)}</select></label>
    <label className="ems-field">Reporting manager<select value={form.reportingManagerId || ''} onChange={(e) => setForm({ ...form, reportingManagerId: e.target.value })}><option value="">No reporting manager</option>{managerOptions.map((manager) => <option key={manager._id} value={manager._id}>{manager.employeeId} · {fullName(manager)}</option>)}</select></label>
    <label className="ems-field">Qualifications<input value={form.qualificationsText || ''} onChange={(e) => setForm({ ...form, qualificationsText: e.target.value })} placeholder="Comma separated" /></label><label className="ems-field">Subject expertise<input value={form.expertiseText || ''} onChange={(e) => setForm({ ...form, expertiseText: e.target.value })} placeholder="Comma separated" /></label>
    {['line1', 'line2', 'city', 'state', 'postalCode', 'country'].map((key) => <label className="ems-field" key={key}>Address {key}<input value={form.address?.[key] || ''} onChange={(e) => setForm({ ...form, address: { ...form.address, [key]: e.target.value } })} /></label>)}
  </div><div className="ems-actions"><button className="ems-primary" disabled={saving}>{saving ? 'Saving…' : submitLabel}</button>{onCancel && <button type="button" onClick={onCancel}>Cancel</button>}</div></form>;
}
