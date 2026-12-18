import { useCallback, useEffect, useMemo, useState } from 'react';
import { api, ApiError } from '../lib/apiClient';
import './styles/employee-hr.css';
import './styles/project-management.css';

const PROJECT_STATES = ['Draft', 'Active', 'On Hold', 'Completed', 'Cancelled', 'Archived'];
const UNITS = ['Pages', 'Questions', 'Words', 'Videos', 'Lessons', 'Screens', 'Hours', 'Units'];
const emptyProject = { projectCode: '', projectName: '', clientName: '', projectDescription: '', startDate: '', expectedCompletionDate: '', projectManagerUserId: '' };
const emptySubproject = { subProjectCode: '', subProjectName: '', description: '', subjectCategory: '', unitCode: 'Pages', effectiveStartDate: '', effectiveEndDate: '', status: 'Draft' };
const emptyAssignment = { employeeRecordId: '', subProjectId: '', workingCalendarId: '', target: '', effectiveStartDate: '', effectiveEndDate: '' };
const displayDate = (value) => value ? String(value).slice(0, 10) : '—';
const displayPerson = (item) => [item?.firstName, item?.lastName].filter(Boolean).join(' ') || 'Employee';

export default function ProjectManagementModule({ user, onSignOut, onChangePassword, onSwitchPeople }) {
  const isAdmin = user?.role === 'Admin';
  const [view, setView] = useState('dashboard');
  const [summary, setSummary] = useState(null);
  const [projects, setProjects] = useState({ items: [], total: 0, page: 1, pages: 1 });
  const [selected, setSelected] = useState(null);
  const [subprojects, setSubprojects] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [history, setHistory] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [calendars, setCalendars] = useState([]);
  const [managers, setManagers] = useState([]);
  const [projectForm, setProjectForm] = useState(emptyProject);
  const [editingProject, setEditingProject] = useState(false);
  const [subForm, setSubForm] = useState(emptySubproject);
  const [editingSubprojectId, setEditingSubprojectId] = useState(null);
  const [assignmentForm, setAssignmentForm] = useState(emptyAssignment);
  const [targetRevision, setTargetRevision] = useState(null);
  const [filters, setFilters] = useState({ search: '', status: '', page: 1, limit: 20, sortBy: 'updatedAt', sortOrder: 'desc' });
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const loadProjects = useCallback(async (override = {}) => {
    const params = new URLSearchParams(Object.entries({ ...filters, ...override }).filter(([, value]) => value !== '' && value !== undefined));
    const result = await api.get(`/api/v1/projects?${params}`); setProjects(result.data);
  }, [filters]);
  const loadOverview = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [summaryResult, projectResult] = await Promise.all([api.get('/api/v1/projects/summary'), loadProjects()]);
      setSummary(summaryResult.data); return projectResult;
    } catch (requestError) { setError(requestError instanceof ApiError ? requestError.message : 'Project information could not be loaded.'); }
    finally { setLoading(false); }
  }, [loadProjects]);
  useEffect(() => { loadOverview(); }, [loadOverview]);

  const loadSupportingOptions = useCallback(async () => {
    try {
      const [employeeResult, calendarResult, managerResult] = await Promise.all([
        api.get('/api/v1/projects/eligible-employees'), api.get('/api/v1/projects/working-calendars'),
        isAdmin ? api.get('/api/v1/projects/managers') : Promise.resolve({ data: [] }),
      ]);
      setEmployees(employeeResult.data || []); setCalendars(calendarResult.data || []); setManagers(managerResult.data || []);
    } catch (requestError) { setError(requestError?.message || 'Assignment options could not be loaded.'); }
  }, [isAdmin]);

  const openProject = async (project) => {
    setLoading(true); setError(''); setNotice('');
    try {
      const [details, subResult, assignmentResult, historyResult] = await Promise.all([
        api.get(`/api/v1/projects/${project._id}`),
        api.get(`/api/v1/projects/${project._id}/subprojects?limit=100`),
        api.get(`/api/v1/projects/${project._id}/assignments?limit=100`),
        api.get(`/api/v1/projects/${project._id}/history?limit=50`),
      ]);
      setSelected(details.data); setSubprojects(subResult.data.items || []); setAssignments(assignmentResult.data.items || []); setHistory(historyResult.data.items || []); setView('detail');
    } catch (requestError) { setError(requestError?.message || 'Project details could not be loaded.'); }
    finally { setLoading(false); }
  };

  const saveProject = async (event) => {
    event.preventDefault(); setSaving(true); setError(''); setNotice('');
    const payload = {
      projectName: projectForm.projectName, clientName: projectForm.clientName,
      projectDescription: projectForm.projectDescription, startDate: projectForm.startDate,
      expectedCompletionDate: projectForm.expectedCompletionDate,
      ...(isAdmin ? { projectManagerUserId: projectForm.projectManagerUserId || (editingProject ? null : undefined) } : {}),
      ...(!editingProject ? { projectCode: projectForm.projectCode } : {}),
    };
    try {
      const result = editingProject
        ? await api.patch(`/api/v1/projects/${selected._id}`, payload)
        : await api.post('/api/v1/projects', payload);
      setNotice(editingProject ? 'Project details updated.' : `Project created: ${result.data.projectId}.`); setProjectForm(emptyProject); setEditingProject(false); await loadOverview(); await openProject(result.data);
    } catch (requestError) { setError(requestError?.message || 'Project could not be created.'); }
    finally { setSaving(false); }
  };

  const saveSubproject = async (event) => {
    event.preventDefault(); if (!selected) return;
    setSaving(true); setError(''); setNotice('');
    try {
      const payload = Object.fromEntries(['subProjectCode', 'subProjectName', 'description', 'subjectCategory', 'unitCode', 'effectiveStartDate', 'effectiveEndDate', 'status'].filter((key) => subForm[key] !== undefined).map((key) => [key, subForm[key]]));
      if (editingSubprojectId) {
        delete payload.subProjectCode; delete payload.status;
        await api.patch(`/api/v1/subprojects/${editingSubprojectId}`, payload);
      } else await api.post(`/api/v1/projects/${selected._id}/subprojects`, payload);
      setNotice(editingSubprojectId ? 'Sub-project details updated.' : 'Sub-project created.'); setSubForm(emptySubproject); setEditingSubprojectId(null); setView('detail'); await openProject(selected);
    } catch (requestError) { setError(requestError?.message || 'Sub-project could not be saved.'); }
    finally { setSaving(false); }
  };

  const saveAssignment = async (event) => {
    event.preventDefault(); if (!selected) return;
    setSaving(true); setError(''); setNotice('');
    try {
      await api.post(`/api/v1/projects/${selected._id}/assignments`, assignmentForm);
      setNotice('Employee assignment saved with its individual daily target.'); setAssignmentForm(emptyAssignment); setView('detail'); await openProject(selected);
    } catch (requestError) { setError(requestError?.message || 'Assignment could not be saved.'); }
    finally { setSaving(false); }
  };

  const updateProjectStatus = async (status) => {
    if (!selected || !window.confirm(`Change project status to ${status}?`)) return;
    setSaving(true); setError(''); setNotice('');
    try { await api.patch(`/api/v1/projects/${selected._id}/status`, { status }); setNotice(`Project marked ${status.toLowerCase()}.`); await openProject(selected); await loadOverview(); }
    catch (requestError) { setError(requestError?.message || 'Project status could not be changed.'); }
    finally { setSaving(false); }
  };

  const updateSubprojectStatus = async (item, status) => {
    if (!window.confirm(`Change sub-project status to ${status}?`)) return;
    try { await api.patch(`/api/v1/subprojects/${item._id}/status`, { status }); setNotice(`Sub-project marked ${status.toLowerCase()}.`); await openProject(selected); }
    catch (requestError) { setError(requestError?.message || 'Sub-project status could not be changed.'); }
  };

  const changeAssignmentStatus = async (item, status) => {
    const reason = status === 'Cancelled' ? window.prompt('Reason for cancelling this assignment:') : '';
    if (status === 'Cancelled' && !reason?.trim()) return;
    if (!window.confirm(`Change assignment status to ${status}?`)) return;
    try { await api.patch(`/api/v1/assignments/${item._id}/status`, { status, reason }); setNotice(`Assignment marked ${status.toLowerCase()}.`); await openProject(selected); }
    catch (requestError) { setError(requestError?.message || 'Assignment status could not be changed.'); }
  };

  const submitTargetRevision = async (event) => {
    event.preventDefault(); if (!targetRevision) return;
    try {
      await api.patch(`/api/v1/assignments/${targetRevision._id}`, { target: targetRevision.nextTarget, effectiveStartDate: targetRevision.effectiveStartDate });
      setNotice('Target revised. The earlier target and effective period were retained.'); setTargetRevision(null); await openProject(selected);
    } catch (requestError) { setError(requestError?.message || 'Target could not be revised.'); }
  };

  const projectTransitions = useMemo(() => ({ Draft: ['Active', 'Cancelled'], Active: ['On Hold', 'Completed', 'Cancelled'], 'On Hold': ['Active', 'Completed', 'Cancelled'], Completed: ['Archived'], Cancelled: ['Archived'], Archived: [] }), []);
  const metrics = summary ? [
    ['All projects', summary.totalProjects], ['Active', summary.counts?.Active || 0], ['Completed', summary.counts?.Completed || 0],
    ['On hold', summary.counts?.['On Hold'] || 0], ['Sub-projects', summary.totalSubProjects], ['Assigned employees', summary.assignedEmployees],
  ] : [];

  return <div className="ems-shell">
    <aside className="ems-sidebar"><div className="ems-brand"><span>VT</span><div><b>Vidyaa Tech</b><small>PROJECT WORKSPACE</small></div></div><div className="ems-user"><span>{(user?.name || 'U').slice(0, 1).toUpperCase()}</span><div><b>{user?.name || user?.email}</b><small>{user?.role}</small></div></div>
      <nav aria-label="Project navigation"><button className={view === 'dashboard' ? 'active' : ''} onClick={() => setView('dashboard')}>Overview</button><button className={view === 'projects' ? 'active' : ''} onClick={() => { setView('projects'); loadProjects().catch((e) => setError(e.message)); }}>Projects</button>{selected && <button className={view === 'detail' ? 'active' : ''} onClick={() => setView('detail')}>Current project</button>}{isAdmin && onSwitchPeople && <button onClick={onSwitchPeople}>People &amp; HR</button>}</nav>
      <div className="ems-sidebar-actions"><button onClick={onChangePassword}>Change password</button><button onClick={onSignOut}>Sign out</button></div>
    </aside>
    <main className="ems-main"><header className="ems-topbar"><div><small>PROJECT OPERATIONS</small><h1>{view === 'dashboard' ? 'Project overview' : view === 'projects' ? 'Projects' : view === 'create-project' ? (editingProject ? 'Edit project' : 'Create project') : view === 'create-subproject' ? (editingSubprojectId ? 'Edit sub-project' : 'Create sub-project') : view === 'assign' ? 'Assign employees' : 'Project details'}</h1></div><button className="ems-refresh" disabled={loading} onClick={() => loadOverview()}>Refresh</button></header>
      <section className="ems-content">
        {notice && <div className="ems-alert success" role="status">{notice}</div>}{error && <div className="ems-alert error" role="alert">{error}</div>}{loading && <div className="ems-loading" role="status">Loading project information…</div>}
        {!loading && view === 'dashboard' && <><div className="ems-welcome"><div><span>PROJECT DELIVERY</span><h2>Welcome, {user?.name || 'Project Manager'}.</h2><p>View project assignments, sub-projects and individual targets.</p></div><button className="ems-primary" onClick={() => { setProjectForm(emptyProject); setView('create-project'); if (isAdmin) loadSupportingOptions(); }}>Create project</button></div><div className="ems-metrics">{metrics.map(([label, value]) => <article key={label}><small>{label}</small><strong>{value ?? '—'}</strong></article>)}</div><section className="ems-card"><div className="ems-card-head"><div><h2>Upcoming deadlines</h2><p>Expected completion dates from project records</p></div><button onClick={() => setView('projects')}>All projects</button></div>{summary?.upcomingDeadlines?.length ? <ProjectTable items={summary.upcomingDeadlines} onSelect={openProject} /> : <Empty text="There are no upcoming project deadlines." />}</section><section className="ems-card"><div className="ems-card-head"><div><h2>Recent projects</h2><p>Projects you are authorised to access</p></div></div><ProjectTable items={projects.items.slice(0, 5)} onSelect={openProject} /></section></>}

        {!loading && view === 'projects' && <section className="ems-card"><form className="ems-filters" onSubmit={(e) => { e.preventDefault(); loadProjects({ page: 1 }).catch((err) => setError(err.message)); }}><input placeholder="Search project name, code or client" value={filters.search} onChange={(e) => setFilters({ ...filters, search: e.target.value })} /><select value={filters.status} onChange={(e) => setFilters({ ...filters, status: e.target.value })}><option value="">All statuses</option>{PROJECT_STATES.map((state) => <option key={state}>{state}</option>)}</select><select value={`${filters.sortBy}:${filters.sortOrder}`} onChange={(e) => { const [sortBy, sortOrder] = e.target.value.split(':'); setFilters({ ...filters, sortBy, sortOrder }); }}><option value="updatedAt:desc">Recently updated</option><option value="projectName:asc">Name A–Z</option><option value="expectedCompletionDate:asc">Deadline</option><option value="status:asc">Status</option></select><button className="ems-primary">Search</button><button type="button" className="ems-secondary" onClick={() => { setProjectForm(emptyProject); setView('create-project'); if (isAdmin) loadSupportingOptions(); }}>Create project</button></form><ProjectTable items={projects.items} onSelect={openProject} /><div className="ems-pagination"><span>{projects.total || 0} projects</span><button disabled={filters.page <= 1} onClick={() => { const page = filters.page - 1; setFilters({ ...filters, page }); loadProjects({ page }).catch((e) => setError(e.message)); }}>Previous</button><span>Page {projects.page || filters.page} of {projects.pages || 1}</span><button disabled={filters.page >= (projects.pages || 1)} onClick={() => { const page = filters.page + 1; setFilters({ ...filters, page }); loadProjects({ page }).catch((e) => setError(e.message)); }}>Next</button></div></section>}

        {!loading && view === 'create-project' && <ProjectForm form={projectForm} setForm={setProjectForm} managers={managers} isAdmin={isAdmin} editing={editingProject} saving={saving} onCancel={() => { setEditingProject(false); setView(selected ? 'detail' : 'dashboard'); }} onSubmit={saveProject} />}

        {!loading && view === 'detail' && selected && <>
          <section className="ems-card"><div className="pm-project-head"><div><span className="ems-kicker">{selected.projectId} · {selected.projectCode}</span><h2>{selected.projectName}</h2><p>{selected.clientName} · {selected.status}</p></div><div className="ems-actions">{isAdmin && <button className="ems-secondary" onClick={() => { setProjectForm({ ...emptyProject, ...selected, startDate: displayDate(selected.startDate), expectedCompletionDate: displayDate(selected.expectedCompletionDate), projectManagerUserId: selected.projectManagerUserId?._id || selected.projectManagerUserId || '' }); setEditingProject(true); loadSupportingOptions(); setView('create-project'); }}>Edit details</button>}{(projectTransitions[selected.status] || []).map((status) => <button key={status} className={status === 'Cancelled' ? 'ems-danger' : 'ems-primary'} disabled={saving} onClick={() => updateProjectStatus(status)}>{status === 'On Hold' ? 'Put on hold' : status === 'Active' ? 'Activate' : status}</button>)}</div></div><p className="pm-description">{selected.projectDescription || 'No project description provided.'}</p><div className="ems-profile-grid"><ProfileField label="Start date" value={displayDate(selected.startDate)} /><ProfileField label="Expected completion" value={displayDate(selected.expectedCompletionDate)} /><ProfileField label="Actual completion" value={displayDate(selected.actualCompletionDate)} /><ProfileField label="Project Manager" value={selected.projectManagerUserId?.name || (selected.projectManagerUserId ? String(selected.projectManagerUserId) : 'Not assigned')} /></div></section>
          <section className="ems-card"><div className="ems-card-head"><div><h2>Sub-projects</h2><p>Each sub-project defines its own unit of work.</p></div><button className="ems-primary" onClick={() => { setEditingSubprojectId(null); setSubForm({ ...emptySubproject, effectiveStartDate: displayDate(selected.startDate), effectiveEndDate: displayDate(selected.expectedCompletionDate) }); setView('create-subproject'); }}>Add sub-project</button></div>{subprojects.length ? <div className="pm-item-list">{subprojects.map((item) => <article key={item._id}><div><b>{item.subProjectName}</b><small>{item.subProjectId} · {item.subProjectCode} · {item.subjectCategory || 'General'}</small><small>{item.unitCode} · {displayDate(item.effectiveStartDate)} to {displayDate(item.effectiveEndDate)}</small></div><span className="ems-status">{item.status}</span>{isAdmin && <button className="ems-link" onClick={() => { setEditingSubprojectId(item._id); setSubForm({ ...emptySubproject, ...item, effectiveStartDate: displayDate(item.effectiveStartDate), effectiveEndDate: displayDate(item.effectiveEndDate) }); setView('create-subproject'); }}>Edit</button>}<button className="ems-link" onClick={() => { setAssignmentForm({ ...emptyAssignment, subProjectId: item._id, effectiveStartDate: displayDate(item.effectiveStartDate), effectiveEndDate: displayDate(item.effectiveEndDate) }); setView('assign'); loadSupportingOptions(); }}>View targets / assign</button>{['Draft', 'Active', 'On Hold', 'Completed'].includes(item.status) && <select aria-label={`Change ${item.subProjectName} status`} value="" onChange={(e) => e.target.value && updateSubprojectStatus(item, e.target.value)}><option value="">Change status…</option>{(item.status === 'Draft' ? ['Active', 'On Hold'] : item.status === 'Active' ? ['On Hold', 'Completed'] : item.status === 'On Hold' ? ['Active', 'Completed'] : ['Archived']).map((status) => <option key={status}>{status}</option>)}</select>}</article>)}</div> : <Empty text="No sub-projects yet. Add one to define work and its unit." />}</section>
          <section className="ems-card"><div className="ems-card-head"><div><h2>Employee assignments and targets</h2><p>Targets are individual and measured in the sub-project's unit.</p></div><button className="ems-primary" onClick={() => { setAssignmentForm(emptyAssignment); setView('assign'); loadSupportingOptions(); }}>Assign employee</button></div>{assignments.length ? <AssignmentTable items={assignments} isAdmin={isAdmin} onRevise={(item) => setTargetRevision({ ...item, nextTarget: item.target, effectiveStartDate: '' })} onStatus={changeAssignmentStatus} /> : <Empty text="No employees have been assigned to this project." />}</section>
          <section className="ems-card"><div className="ems-card-head"><div><h2>Project history</h2><p>Recorded project, sub-project and assignment events</p></div></div>{history.length ? <div className="pm-history">{history.map((item, index) => <div key={`${item.action}-${item.occurredAt}-${index}`}><b>{String(item.action).replaceAll('_', ' ').toLowerCase()}</b><span>{item.previousStatus && item.nextStatus ? `${item.previousStatus} → ${item.nextStatus}` : ''}</span><time>{new Date(item.occurredAt).toLocaleString()}</time></div>)}</div> : <Empty text="No history events have been recorded." />}</section>
        </>}

        {!loading && view === 'create-subproject' && selected && <SubprojectForm form={subForm} setForm={setSubForm} editing={Boolean(editingSubprojectId)} saving={saving} onSubmit={saveSubproject} onCancel={() => { setEditingSubprojectId(null); setView('detail'); }} />}
        {!loading && view === 'assign' && selected && <AssignmentForm form={assignmentForm} setForm={setAssignmentForm} subprojects={subprojects} employees={employees} calendars={calendars} saving={saving} onSubmit={saveAssignment} onCancel={() => setView('detail')} />}
      </section>
    </main>
    {targetRevision && <div className="pm-modal-backdrop"><form className="ems-card pm-modal" onSubmit={submitTargetRevision}><div className="ems-card-head"><div><h2>Revise individual daily target</h2><p>Current target {targetRevision.target} {targetRevision.unitCode}. A new effective assignment will preserve this version.</p></div></div><label className="ems-field">New daily target<input required inputMode="decimal" pattern="(?:0|[1-9]\d*)(?:\.\d+)?" value={targetRevision.nextTarget} onChange={(e) => setTargetRevision({ ...targetRevision, nextTarget: e.target.value })} /></label><label className="ems-field">Effective from<input required type="date" value={targetRevision.effectiveStartDate} onChange={(e) => setTargetRevision({ ...targetRevision, effectiveStartDate: e.target.value })} /></label><div className="ems-actions"><button className="ems-primary">Create target version</button><button type="button" onClick={() => setTargetRevision(null)}>Cancel</button></div></form></div>}
  </div>;
}

function Empty({ text }) { return <div className="ems-empty"><b>Nothing to show yet</b><span>{text}</span></div>; }
function ProjectTable({ items = [], onSelect }) {
  if (!items.length) return <Empty text="No projects are available in the database for your account." />;
  return <div className="ems-table-wrap"><table className="ems-table"><thead><tr><th>Project</th><th>Client</th><th>Status</th><th>Start</th><th>Expected completion</th><th /></tr></thead><tbody>{items.map((item) => <tr key={item._id}><td><b>{item.projectName}</b><small>{item.projectId} · {item.projectCode}</small></td><td>{item.clientName}</td><td><span className="ems-status">{item.status}</span></td><td>{displayDate(item.startDate)}</td><td>{displayDate(item.expectedCompletionDate)}</td><td><button className="ems-link" onClick={() => onSelect(item)}>Open</button></td></tr>)}</tbody></table></div>;
}
function ProfileField({ label, value }) { return <div><small>{label}</small><b>{value || 'Not provided'}</b></div>; }
function ProjectForm({ form, setForm, managers, isAdmin, editing, saving, onSubmit, onCancel }) {
  const field = (key, label, type = 'text', required = true) => <label className="ems-field" key={key}>{label}<input required={required} type={type} value={form[key] || ''} onChange={(e) => setForm({ ...form, [key]: e.target.value })} /></label>;
  return <form className="ems-card ems-form" onSubmit={onSubmit}><div className="ems-card-head"><div><h2>Project details</h2><p>New projects start as Draft. Project codes are unique.</p></div></div><div className="ems-form-grid">{field('projectCode', 'Project code')}{field('projectName', 'Project name')}{field('clientName', 'Client name')}{field('startDate', 'Start date', 'date')}{field('expectedCompletionDate', 'Expected completion date', 'date')}<label className="ems-field">Description<textarea value={form.projectDescription} onChange={(e) => setForm({ ...form, projectDescription: e.target.value })} maxLength={4000} /></label>{isAdmin && <label className="ems-field">Project Manager<select value={form.projectManagerUserId} onChange={(e) => setForm({ ...form, projectManagerUserId: e.target.value })}><option value="">Unassigned</option>{managers.map((item) => <option key={item._id} value={item._id}>{item.name || `Project Manager ${String(item._id).slice(-6)}`}</option>)}</select></label>}</div><div className="ems-actions"><button className="ems-primary" disabled={saving}>{saving ? 'Saving…' : editing ? 'Save project' : 'Create project'}</button><button type="button" onClick={onCancel}>Cancel</button></div></form>;
}
function SubprojectForm({ form, setForm, editing, saving, onSubmit, onCancel }) {
  const field = (key, label, type = 'text', required = true) => <label className="ems-field" key={key}>{label}<input required={required} type={type} value={form[key] || ''} onChange={(e) => setForm({ ...form, [key]: e.target.value })} /></label>;
  return <form className="ems-card ems-form" onSubmit={onSubmit}><div className="ems-card-head"><div><h2>Sub-project details</h2><p>Sub-project unit is canonical for all employee targets.</p></div></div><div className="ems-form-grid">{field('subProjectCode', 'Sub-project code', 'text', false)}{field('subProjectName', 'Sub-project name')}<label className="ems-field">Subject / work category<input value={form.subjectCategory} onChange={(e) => setForm({ ...form, subjectCategory: e.target.value })} /></label><label className="ems-field">Unit of measurement<select value={form.unitCode} onChange={(e) => setForm({ ...form, unitCode: e.target.value })}>{UNITS.map((unit) => <option key={unit}>{unit}</option>)}</select></label>{field('effectiveStartDate', 'Start date', 'date')}{field('effectiveEndDate', 'End date', 'date', false)}<label className="ems-field">Description<textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} maxLength={4000} /></label></div><div className="ems-actions"><button className="ems-primary" disabled={saving}>{saving ? 'Saving…' : editing ? 'Save sub-project' : 'Create sub-project'}</button><button type="button" onClick={onCancel}>Cancel</button></div></form>;
}
function AssignmentForm({ form, setForm, subprojects, employees, calendars, saving, onSubmit, onCancel }) {
  const currentSub = subprojects.find((item) => String(item._id) === String(form.subProjectId));
  return <form className="ems-card ems-form" onSubmit={onSubmit}><div className="ems-card-head"><div><h2>Assign an employee</h2><p>Each employee receives their own target. Unit: {currentSub?.unitCode || 'choose a sub-project'}.</p></div></div><div className="ems-form-grid"><label className="ems-field">Employee<select required value={form.employeeRecordId} onChange={(e) => setForm({ ...form, employeeRecordId: e.target.value })}><option value="">Choose active employee</option>{employees.map((item) => <option key={item._id} value={item._id}>{item.employeeId} · {displayPerson(item)}</option>)}</select></label><label className="ems-field">Sub-project<select required value={form.subProjectId} onChange={(e) => setForm({ ...form, subProjectId: e.target.value })}><option value="">Choose sub-project</option>{subprojects.filter((item) => ['Active', 'Draft'].includes(item.status)).map((item) => <option key={item._id} value={item._id}>{item.subProjectName} · {item.unitCode}</option>)}</select></label><label className="ems-field">Working calendar<select required value={form.workingCalendarId} onChange={(e) => setForm({ ...form, workingCalendarId: e.target.value })}><option value="">Choose active calendar</option>{calendars.map((item) => <option key={item._id} value={item._id}>{item.calendarName} ({item.calendarCode})</option>)}</select></label><label className="ems-field">Individual daily target<input required inputMode="decimal" pattern="(?:0|[1-9]\d*)(?:\.\d+)?" value={form.target} onChange={(e) => setForm({ ...form, target: e.target.value })} /></label><label className="ems-field">Effective start<input required type="date" value={form.effectiveStartDate} onChange={(e) => setForm({ ...form, effectiveStartDate: e.target.value })} /></label><label className="ems-field">Effective end<input type="date" value={form.effectiveEndDate} onChange={(e) => setForm({ ...form, effectiveEndDate: e.target.value })} /></label></div>{!employees.length && <div className="ems-alert error">No active employees are available for assignment.</div>}{!calendars.length && <div className="ems-alert error">No active working calendars are available. Configure a calendar before assigning work.</div>}<div className="ems-actions"><button className="ems-primary" disabled={saving || !employees.length || !calendars.length}>{saving ? 'Saving…' : 'Save assignment'}</button><button type="button" onClick={onCancel}>Cancel</button></div></form>;
}
function AssignmentTable({ items = [], onRevise, onStatus }) {
  return <div className="ems-table-wrap"><table className="ems-table"><thead><tr><th>Employee</th><th>Sub-project</th><th>Daily target</th><th>Effective period</th><th>Status</th><th>History / actions</th></tr></thead><tbody>{items.map((item) => <tr key={item._id}><td><b>{displayPerson(item.employeeRecordId)}</b><small>{item.employeeRecordId?.employeeId || item.assignmentId}</small></td><td><b>{item.subProjectId?.subProjectName || 'Sub-project'}</b><small>{item.projectId?.projectCode} · {item.subProjectId?.subProjectCode}</small></td><td><b>{item.target} {item.unitCode}</b><small>{item.assignmentId}{item.supersedesAssignmentId ? ' · revised target version' : ''}</small></td><td>{displayDate(item.effectiveStartDate)} → {displayDate(item.effectiveEndDate)}</td><td><span className="ems-status">{item.status}</span></td><td><div className="pm-actions">{!['Completed', 'Cancelled', 'Inactive'].includes(item.status) && <><button className="ems-link" onClick={() => onRevise(item)}>Revise target</button>{item.status === 'Scheduled' && <button className="ems-link" onClick={() => onStatus(item, 'Active')}>Activate</button>}{item.status === 'Active' && <button className="ems-link" onClick={() => onStatus(item, 'Paused')}>Pause</button>}{item.status === 'Paused' && <button className="ems-link" onClick={() => onStatus(item, 'Active')}>Resume</button>}<button className="ems-link" onClick={() => onStatus(item, 'Completed')}>End</button><button className="ems-link pm-danger-link" onClick={() => onStatus(item, 'Cancelled')}>Cancel</button></>}</div></td></tr>)}</tbody></table></div>;
}
