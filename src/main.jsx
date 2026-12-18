import LoginPage from "./components/LoginPage";
import { api, ApiError, IS_DEV_MOCK_MODE } from "./lib/apiClient";
import React, { useMemo, useState, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import {
  LayoutDashboard, FolderKanban, Users, BarChart3, CalendarDays, WalletCards,
  FileBarChart, Settings, Search, Bell, Plus, ArrowUpRight, ArrowDownRight,
  MoreHorizontal, Clock3, CircleAlert, CheckCircle2, Download, ChevronDown,
  UserPlus, Menu, X, TrendingUp, Target, IndianRupee, ChevronRight, Eye, EyeOff,
  LockKeyhole, Mail, UploadCloud, FileText, Trash2, LogOut, BriefcaseBusiness,
  Cake, MapPin, Phone, UserRound, ShieldCheck, ArrowLeft, CalendarCheck,
  MessageSquareWarning, Paperclip, Send, Home, Palmtree, Banknote, ReceiptText,
  BadgeIndianRupee, Building2, CalendarClock, EyeIcon, Minus
} from 'lucide-react';
import './styles.css';

const nav = [
  ['Overview', LayoutDashboard], ['Projects', FolderKanban], ['Employees', Users],
  ['Production', BarChart3], ['Attendance', CalendarDays], ['Payroll', WalletCards],
  ['Reports', FileBarChart]
];

const projects = [
  { name: 'Atlas Data Labelling', code: 'ATL-024', team: 18, progress: 78, target: 8400, output: 7650, color: '#7c5cff', status: 'On track' },
  { name: 'Orion Catalog Audit', code: 'ORN-112', team: 12, progress: 62, target: 5400, output: 4820, color: '#f6a723', status: 'At risk' },
  { name: 'Nimbus Validation', code: 'NMB-041', team: 15, progress: 91, target: 6750, output: 6860, color: '#22a877', status: 'Ahead' },
  { name: 'Quartz Transcription', code: 'QTZ-207', team: 9, progress: 47, target: 3600, output: 3195, color: '#e55c6c', status: 'Behind' }
];

export function getEmployees() {
  const data = localStorage.getItem('vidyaatech-employees');
  const seed = [
    { id: 'EMP-0142', role: 'Senior Associate', project: 'Atlas Data Labelling', department: 'Data Operations', joinedDate: '2025-03-15', status: 'Verified', documents: { 'Resume / CV': 'Approved', 'Educational certificates': 'Approved', 'Degree certificates': 'Approved', 'Identity proof': 'Approved' }, avatar: 'AM', tint: '#e9e5ff', output: 432, target: 450, score: 96, lag: 18 },
    { id: 'EMP-0143', role: 'Quality Analyst', project: 'Nimbus Validation', department: 'Quality Assurance', joinedDate: '2025-04-10', status: 'Verified', documents: { 'Resume / CV': 'Approved', 'Educational certificates': 'Approved', 'Degree certificates': 'Approved', 'Identity proof': 'Approved' }, avatar: 'PN', tint: '#dff7ee', output: 476, target: 450, score: 106, lag: 0 },
    { id: 'EMP-0144', role: 'Associate', project: 'Orion Catalog Audit', department: 'Data Operations', joinedDate: '2025-05-18', status: 'Verified', documents: { 'Resume / CV': 'Approved', 'Educational certificates': 'Approved', 'Degree certificates': 'Approved', 'Identity proof': 'Approved' }, avatar: 'RD', tint: '#fff0d5', output: 382, target: 450, score: 85, lag: 96 },
    { id: 'EMP-0145', role: 'Team Lead', project: 'Atlas Data Labelling', department: 'Data Operations', joinedDate: '2024-10-01', status: 'Verified', documents: { 'Resume / CV': 'Approved', 'Educational certificates': 'Approved', 'Degree certificates': 'Approved', 'Identity proof': 'Approved' }, avatar: 'KI', tint: '#e4efff', output: 458, target: 450, score: 102, lag: 0 },
    { id: 'EMP-0146', role: 'Associate', project: 'Quartz Transcription', department: 'Data Operations', joinedDate: '2025-06-01', status: 'Verified', documents: { 'Resume / CV': 'Approved', 'Educational certificates': 'Approved', 'Degree certificates': 'Approved', 'Identity proof': 'Approved' }, avatar: 'DM', tint: '#ffe4e8', output: 354, target: 400, score: 89, lag: 142 },
    { id: 'EMP-0140', role: 'Quality Analyst', project: 'Nimbus Validation', department: 'Quality Control', joinedDate: '2024-06-15', status: 'Verified', documents: { 'Resume / CV': 'Approved', 'Educational certificates': 'Approved', 'Degree certificates': 'Approved', 'Identity proof': 'Approved' }, avatar: 'NK', tint: '#e8efff', output: 0, target: 450, score: 0, lag: 0 },
    { id: 'EMP-0101', role: 'HR Manager', project: 'None', department: 'Human Resources', joinedDate: '2023-01-10', status: 'Verified', documents: { 'Resume / CV': 'Approved', 'Educational certificates': 'Approved', 'Degree certificates': 'Approved', 'Identity proof': 'Approved' }, avatar: 'AR', tint: '#ffe4f0', output: 0, target: 450, score: 0, lag: 0 },
    { id: 'EMP-0102', role: 'Project Manager', project: 'None', department: 'Data Operations', joinedDate: '2023-05-15', status: 'Verified', documents: { 'Resume / CV': 'Approved', 'Educational certificates': 'Approved', 'Degree certificates': 'Approved', 'Identity proof': 'Approved' }, avatar: 'KS', tint: '#e4efff', output: 0, target: 450, score: 0, lag: 0 }
  ];
  if (data) {
    const list = JSON.parse(data);
    let modified = false;
    seed.forEach(s => {
      if (!list.some(emp => emp.email === s.email)) {
        list.push(s);
        modified = true;
      }
    });
    if (modified && IS_DEV_MOCK_MODE) {
      localStorage.setItem('vidyaatech-employees', JSON.stringify(list));
    }
    return list;
  }
  if (IS_DEV_MOCK_MODE) {
    localStorage.setItem('vidyaatech-employees', JSON.stringify(seed));
  }
  return seed;
}

export function getOnboardingLinks() {
  const data = localStorage.getItem('vidyaatech-onboarding-links');
  if (data) return JSON.parse(data);
  return [];
}

export function saveOnboardingLinks(links) {
  if (!IS_DEV_MOCK_MODE) return;
  localStorage.setItem('vidyaatech-onboarding-links', JSON.stringify(links));
}

export function getProjects() {
  const data = localStorage.getItem('vidyaatech-projects');
  const seed = [
    {
      id: 'PROJ-ATL024',
      name: 'Atlas Data Labelling',
      client: 'Atlas Corp',
      code: 'ATL-024',
      type: 'Data Annotation',
      startDate: '2025-03-15',
      endDate: '2026-12-31',
      status: 'Active',
      description: 'Annotation of attributes for e-commerce products.',
      color: '#7c5cff',
      department: 'Data Operations',
      subProjects: [
        {
          id: 'SUB-ATL-01',
          name: 'Product Attribute Annotation',
          description: 'Reviewing labels and tagging items',
          employees: ['employee@vidyaatech.com', 'kavya@vidyaatech.com'],
          qcs: ['qc@vidyaatech.com'],
          priority: 'High',
          status: 'Active',
          dailyTarget: 450,
          weeklyTarget: 2250,
          monthlyTarget: 9000,
          unit: 'items',
          startDate: '2026-06-01',
          endDate: '',
          unitCost: 1.25,
          effectiveFrom: '2026-06-01',
          effectiveTo: '',
          costStatus: 'Active'
        }
      ]
    },
    {
      id: 'PROJ-ORN112',
      name: 'Orion Catalog Audit',
      client: 'Orion Inc',
      code: 'ORN-112',
      type: 'Catalog Audit',
      startDate: '2025-05-18',
      endDate: '2026-10-31',
      status: 'Active',
      description: 'Audit of retail catalog descriptions.',
      color: '#f6a723',
      department: 'Data Operations',
      subProjects: [
        {
          id: 'SUB-ORN-01',
          name: 'Catalog Completeness',
          description: 'Verifying image links and tags',
          employees: ['rohan@vidyaatech.com'],
          qcs: ['qc@vidyaatech.com'],
          priority: 'Medium',
          status: 'Active',
          dailyTarget: 450,
          weeklyTarget: 2250,
          monthlyTarget: 9000,
          unit: 'records',
          startDate: '2026-06-01',
          endDate: '',
          unitCost: 1.50,
          effectiveFrom: '2026-06-01',
          effectiveTo: '',
          costStatus: 'Active'
        }
      ]
    },
    {
      id: 'PROJ-NMB041',
      name: 'Nimbus Validation',
      client: 'Nimbus Ltd',
      code: 'NMB-041',
      type: 'Validation',
      startDate: '2025-04-10',
      endDate: '2026-11-30',
      status: 'Active',
      description: 'Validating LLM training outputs.',
      color: '#22a877',
      department: 'Quality Control',
      subProjects: [
        {
          id: 'SUB-NMB-01',
          name: 'Quality Review – Batch B',
          description: 'Analyzing accuracy of validation answers',
          employees: ['employee@vidyaatech.com', 'priya@vidyaatech.com'],
          qcs: ['qc@vidyaatech.com'],
          priority: 'High',
          status: 'Active',
          dailyTarget: 400,
          weeklyTarget: 2000,
          monthlyTarget: 8000,
          unit: 'records',
          startDate: '2026-06-01',
          endDate: '',
          unitCost: 1.75,
          effectiveFrom: '2026-06-01',
          effectiveTo: '',
          costStatus: 'Active'
        }
      ]
    },
    {
      id: 'PROJ-QTZ207',
      name: 'Quartz Transcription',
      client: 'Quartz LLC',
      code: 'QTZ-207',
      type: 'Transcription',
      startDate: '2025-06-01',
      endDate: '2026-08-31',
      status: 'Active',
      description: 'Audio recording transcription.',
      color: '#e55c6c',
      department: 'Data Operations',
      subProjects: [
        {
          id: 'SUB-QTZ-01',
          name: 'Audio Batch Q7',
          description: 'Transcription of client support calls',
          employees: ['dev@vidyaatech.com'],
          qcs: ['qc@vidyaatech.com'],
          priority: 'Low',
          status: 'Active',
          dailyTarget: 400,
          weeklyTarget: 2000,
          monthlyTarget: 8000,
          unit: 'records',
          startDate: '2026-06-01',
          endDate: '',
          unitCost: 2.00,
          effectiveFrom: '2026-06-01',
          effectiveTo: '',
          costStatus: 'Active'
        }
      ]
    }
  ];
  if (data) {
    const list = JSON.parse(data);
    let modified = false;
    seed.forEach(s => {
      if (!list.some(p => p.id === s.id)) {
        list.push(s);
        modified = true;
      }
    });
    // Ensure all sub-projects in local storage have default cost settings if missing
    list.forEach(p => {
      const seedProj = seed.find(sp => sp.id === p.id);
      if (p.subProjects) {
        p.subProjects.forEach(sub => {
          if (sub.unitCost === undefined) {
            const seedSub = seedProj?.subProjects?.find(ss => ss.id === sub.id);
            sub.unitCost = seedSub?.unitCost || 1.0;
            sub.effectiveFrom = seedSub?.effectiveFrom || '2026-06-01';
            sub.effectiveTo = seedSub?.effectiveTo || '';
            sub.costStatus = seedSub?.costStatus || 'Active';
            modified = true;
          }
        });
      }
    });
    if (modified && IS_DEV_MOCK_MODE) {
      localStorage.setItem('vidyaatech-projects', JSON.stringify(list));
    }
    return list;
  }
  if (IS_DEV_MOCK_MODE) {
    localStorage.setItem('vidyaatech-projects', JSON.stringify(seed));
  }
  return seed;
}

export function saveProjects(list) {
  if (!IS_DEV_MOCK_MODE) return;
  localStorage.setItem('vidyaatech-projects', JSON.stringify(list));
}

export function getSubprojectUnitCost(projectName, subprojectName, dateString) {
  const projects = getProjects();
  const proj = projects.find(p => p.name === projectName);
  if (!proj) return 1.0;
  const sub = proj.subProjects?.find(s => s.name === subprojectName);
  if (!sub) return 1.0;
  return sub.unitCost || 1.0;
}

export function getAdminAuditLogs() {
  const data = localStorage.getItem('vidyaatech-admin-audit-logs');
  if (data) return JSON.parse(data);
  return [];
}

export function saveAdminAuditLogs(logs) {
  if (!IS_DEV_MOCK_MODE) return;
  localStorage.setItem('vidyaatech-admin-audit-logs', JSON.stringify(logs));
}

export function logAdminAction(user, action, prev, next) {
  const list = getAdminAuditLogs();
  const log = {
    id: Date.now() + Math.random(),
    timestamp: new Date().toLocaleString('en-IN'),
    user,
    action,
    prev: prev || '—',
    next: next || '—'
  };
  saveAdminAuditLogs([log, ...list]);
}

export function getSystemSettings() {
  const data = localStorage.getItem('vidyaatech-system-settings');
  if (data) return JSON.parse(data);
  const seed = {
    payrollCycle: 'Monthly',
    baseIncentiveRate: 10,
    lagDeductionRate: 50,
    qcAutoApproval: false,
    weekendPolicy: 'Saturday & Sunday Off',
    maxLeavesPerMonth: 2.5,
    companyName: 'Westbridge Operations Hub',
    companyEmail: 'ops@westbridge.com'
  };
  if (IS_DEV_MOCK_MODE) {
    localStorage.setItem('vidyaatech-system-settings', JSON.stringify(seed));
  }
  return seed;
}

export function saveSystemSettings(settings) {
  if (!IS_DEV_MOCK_MODE) return;
  localStorage.setItem('vidyaatech-system-settings', JSON.stringify(settings));
}

export function getPMAuditLogs() {
  const data = localStorage.getItem('vidyaatech-pm-audit-logs');
  if (data) return JSON.parse(data);
  return [];
}

export function savePMAuditLogs(logs) {
  if (!IS_DEV_MOCK_MODE) return;
  localStorage.setItem('vidyaatech-pm-audit-logs', JSON.stringify(logs));
}

export function logPMAction(user, action, details) {
  const list = getPMAuditLogs();
  const log = {
    id: Date.now() + Math.random(),
    timestamp: new Date().toLocaleString('en-IN'),
    user,
    action,
    details
  };
  savePMAuditLogs([log, ...list]);
}

export function getLeaves() {
  const data = localStorage.getItem('vidyaatech-leaves');
  if (data) return JSON.parse(data);
  const seed = [
    { id: 'LV-101', employeeEmail: 'employee@vidyaatech.com', employeeName: 'EMP-001', startDate: '2026-06-22', endDate: '2026-06-24', type: 'Casual', reason: 'Family function', status: 'Pending', remarks: '' },
    { id: 'LV-102', employeeEmail: 'employee@vidyaatech.com', employeeName: 'EMP-002', startDate: '2026-06-12', endDate: '2026-06-12', type: 'Medical', reason: 'Dental checkup', status: 'Approved', remarks: 'Approved automatically by system.' },
  ];
  if (IS_DEV_MOCK_MODE) {
    localStorage.setItem('vidyaatech-leaves', JSON.stringify(seed));
  }
  return seed;
}

export function saveLeaves(leaves) {
  if (!IS_DEV_MOCK_MODE) return;
  localStorage.setItem('vidyaatech-leaves', JSON.stringify(leaves));
}

export function getNotifications() {
  const data = localStorage.getItem('vidyaatech-notifications');
  if (data) return JSON.parse(data);
  return [];
}

export function saveNotifications(list) {
  if (!IS_DEV_MOCK_MODE) return;
  localStorage.setItem('vidyaatech-notifications', JSON.stringify(list));
}

export function addNotification(employeeName, type, title, message) {
  const list = getNotifications();
  const item = {
    id: Date.now() + Math.random(),
    employee: employeeName,
    type,
    title,
    message,
    time: 'Just now',
    read: false
  };
  saveNotifications([item, ...list]);
}

const employees = getEmployees();

const trend = [72, 78, 75, 84, 81, 88, 91, 86, 94, 92, 96, 93, 97, 95];

function SparkChart() {
  const points = trend.map((v, i) => `${(i/(trend.length-1))*620},${170-(v-65)*4}`).join(' ');
  return <div className="chart-wrap">
    <div className="y-axis"><span>100%</span><span>75%</span><span>50%</span><span>25%</span></div>
    <svg viewBox="0 0 620 180" preserveAspectRatio="none" className="chart">
      <defs><linearGradient id="fill" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#8065ff" stopOpacity=".28"/><stop offset="1" stopColor="#8065ff" stopOpacity="0"/></linearGradient></defs>
      {[20,65,110,155].map(y => <line key={y} x1="0" y1={y} x2="620" y2={y} stroke="#ecebf1" strokeWidth="1" />)}
      <polygon points={`0,180 ${points} 620,180`} fill="url(#fill)" />
      <polyline points={points} fill="none" stroke="#7557f6" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx="620" cy={170-(95-65)*4} r="6" fill="#fff" stroke="#7557f6" strokeWidth="4" />
    </svg>
    <div className="x-axis"><span>01 Jun</span><span>04 Jun</span><span>07 Jun</span><span>10 Jun</span><span>13 Jun</span><span>16 Jun</span></div>
  </div>
}

function Donut({ present = 44, total = 52 }) {
  const pct = present / total * 100;
  return <div className="donut" style={{'--pct': `${pct * 3.6}deg`}}><div><strong>{present}</strong><span>Present</span></div></div>;
}

function ConfirmDialog({ open, title, message, confirmLabel, cancelLabel, onConfirm, onCancel }) {
  if (!open) return null;
  return (
    <div className="ems-modal-backdrop" role="dialog" aria-modal="true" aria-label={title}>
      <div className="ems-modal">
        <div className="ems-modal-header">
          <h2 className="ems-modal-title">{title}</h2>
          <button className="ems-modal-close" onClick={onCancel} aria-label="Close dialog">×</button>
        </div>
        <p>{message}</p>
        <div style={{ display: 'flex', gap: 'var(--space-2)', justifyContent: 'flex-end', marginTop: 'var(--space-6)' }}>
          <button className="ems-btn ems-btn--outline" onClick={onCancel}>{cancelLabel || 'Cancel'}</button>
          <button className="ems-btn ems-btn--danger" onClick={onConfirm}>{confirmLabel || 'Delete'}</button>
        </div>
      </div>
    </div>
  );
}

function Metric({ icon: Icon, label, value, sub, trend: delta, tone }) {
  return <div className="metric card">
    <div className={`metric-icon ${tone}`}><Icon size={20}/></div>
    <div className="metric-label">{label}</div>
    <div className="metric-row"><strong>{value}</strong>{delta && <span className={delta.startsWith('+') ? 'up' : 'down'}>{delta.startsWith('+') ? <ArrowUpRight size={14}/> : <ArrowDownRight size={14}/>} {delta}</span>}</div>
    <p>{sub}</p>
  </div>
}

function Sidebar({ active, setActive, open, setOpen }) {
  return <aside className={open ? 'sidebar open' : 'sidebar'}>
    <div className="brand"><div className="brand-mark"><TrendingUp/></div><div><b>Vidyaatech</b><span>Operations Hub</span></div><button className="mobile-close" onClick={()=>setOpen(false)}><X/></button></div>
    <div className="workspace"><span>WS</span><div><small>Workspace</small><b>Westbridge Ops</b></div><ChevronDown size={16}/></div>
    <nav>{nav.map(([name, Icon]) => <button key={name} className={active === name ? 'active' : ''} onClick={()=>{setActive(name); setOpen(false)}}><Icon size={19}/><span>{name}</span>{name === 'Production' && <em>7</em>}</button>)}</nav>
    <div className="sidebar-bottom"><button><Settings size={19}/>Settings</button><div className="help"><CircleAlert size={18}/><div><b>Need help?</b><span>View dashboard guide</span></div></div></div>
  </aside>
}

function ProjectsView({ addProject }) {
  return <div className="page-section"><div className="section-title"><div><h1>Projects</h1><p>Manage assignments, output targets and delivery health.</p></div><button className="primary" onClick={addProject}><Plus size={18}/> New project</button></div>
    <div className="project-grid large">{projects.map(p=><div className="project-card card" key={p.code}><div className="project-top"><span className="project-logo" style={{background:p.color}}>{p.name[0]}</span><button><MoreHorizontal/></button></div><small>{p.code}</small><h3>{p.name}</h3><div className="project-stats"><span><Users size={15}/>{p.team} members</span><span><Target size={15}/>{p.target.toLocaleString()}/day</span></div><div className="progress-label"><b>{p.progress}% complete</b><span>{p.status}</span></div><div className="progress"><i style={{width:p.progress+'%', background:p.color}}/></div></div>)}</div>
  </div>
}

function EmployeesView() {
  return <div className="page-section"><div className="section-title"><div><h1>Employees</h1><p>52 active employees across four production teams.</p></div><button className="primary"><UserPlus size={18}/> Add employee</button></div><div className="card table-card full"><div className="table-toolbar"><div className="search compact"><Search size={17}/><input placeholder="Search employees..."/></div><button className="outline"><Download size={17}/> Export</button></div><EmployeeTable all /></div></div>
}

function EmployeeTable({all=false}) {
  const rows = all ? [...employees, ...employees.map(e=>({...e}))] : employees;
  return <div className="table-scroll"><table><thead><tr><th scope="col">Employee</th><th scope="col">Project</th><th scope="col">Today</th><th scope="col">Achievement</th><th scope="col">Pending lag</th><th scope="col"></th></tr></thead><tbody>{rows.map((e,i)=><tr key={e.name+i}><td><div className="person"><span style={{background:e.tint}}>{e.avatar}</span><div><b>{e.name}</b><small>{e.role}</small></div></div></td><td><span className="project-pill">{e.project}</span></td><td><b>{e.output}</b><small className="muted"> / {e.target}</small></td><td><div className="score"><span>{e.score}%</span><i><em style={{width:Math.min(e.score,100)+'%', background:e.score>=100?'#21a677':e.score>=90?'#7557f6':'#ee9d2b'}}/></i></div></td><td>{e.lag ? <span className="lag">{e.lag} units</span> : <span className="cleared"><CheckCircle2 size={15}/> Cleared</span>}</td><td><button className="icon-btn"><MoreHorizontal size={18}/></button></td></tr>)}</tbody></table></div>
}

function Overview({ addProject }) {
  return <>
    <section className="metrics">
      <Metric icon={FolderKanban} label="Active projects" value="12" sub="4 due this month" trend="+2" tone="purple"/>
      <Metric icon={Target} label="Target achievement" value="93.4%" sub="Across all projects" trend="+4.8%" tone="green"/>
      <Metric icon={CircleAlert} label="Pending lag" value="1,284" sub="Units across 7 employees" trend="-12.5%" tone="orange"/>
      <Metric icon={IndianRupee} label="Est. payroll" value="₹18.6L" sub="June 2026 projection" trend="+2.1%" tone="blue"/>
    </section>
    <section className="grid-main">
      <div className="card trend-card"><div className="card-head"><div><h2>Production performance</h2><p>Daily target achievement across all projects</p></div><select><option>Last 14 days</option><option>Last 30 days</option></select></div><div className="chart-summary"><strong>93.4%</strong><span className="up"><ArrowUpRight size={15}/> 4.8% vs previous period</span></div><SparkChart/></div>
      <div className="card attendance-card"><div className="card-head"><div><h2>Today’s attendance</h2><p>Friday, 19 June</p></div><button className="icon-btn"><MoreHorizontal/></button></div><div className="attendance-body"><Donut/><div className="attendance-legend"><div><i className="green-dot"/><span>Present</span><b>44</b></div><div><i className="orange-dot"/><span>On leave</span><b>5</b></div><div><i className="red-dot"/><span>Absent</span><b>3</b></div></div></div><button className="view-link">View attendance <ChevronRight size={16}/></button></div>
    </section>
    <section className="card projects-panel"><div className="card-head"><div><h2>Project performance</h2><p>Output against today’s targets</p></div><button className="outline" onClick={addProject}><Plus size={16}/> Add project</button></div><div className="project-list">{projects.map(p=><div className="project-row" key={p.code}><span className="project-logo" style={{background:p.color}}>{p.name[0]}</span><div className="project-name"><b>{p.name}</b><small>{p.team} team members</small></div><div className="output"><small>Today's output</small><b>{p.output.toLocaleString()} <em>/ {p.target.toLocaleString()}</em></b></div><div className="progress-wrap"><div><span>{Math.round(p.output/p.target*100)}%</span><small>{p.status}</small></div><div className="progress"><i style={{width:Math.min(p.output/p.target*100,100)+'%',background:p.color}}/></div></div><button className="icon-btn"><ChevronRight size={18}/></button></div>)}</div></section>
    <section className="card table-card"><div className="card-head"><div><h2>Employee productivity</h2><p>Today’s performance and accumulated lag</p></div><button className="view-all">View all employees <ArrowUpRight size={16}/></button></div><EmployeeTable/></section>
  </>
}




function getProjectManagerName(proj) {
  if (proj?.department === 'Data Operations') return 'PM-USER';
  return 'Not Assigned';
}

function AdminOverview() {
  const [metrics, setMetrics] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const emps = getEmployees().filter(e => e.status === 'Verified');
  const projectsList = getProjects().filter(p => p.status === 'Active');

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError('');
    Promise.all([
      api.get('/api/v1/reports/qc'),
      api.get('/api/v1/reports/payroll')
    ]).then(([qcRes, payrollRes]) => {
      if (!active) return;
      const qcData = qcRes?.data || {};
      const payrollData = payrollRes?.data || {};
      setMetrics({
        revToday: qcData.revenue?.today || 0,
        revMonth: qcData.revenue?.month || 0,
        revYear: qcData.revenue?.year || 0,
        prodToday: qcData.production?.today || 0,
        payrollCost: payrollData.payroll || 0,
        projectRevenue: qcData.projectRevenue || {}
      });
      setLoading(false);
    }).catch((err) => {
      if (!active) return;
      setError(err.message || 'Failed to load overview metrics.');
      setLoading(false);
    });
    return () => { active = false; };
  }, []);

  if (loading) return <div className="ems-loading" role="status">Loading overview&hellip;</div>;
  if (error) return <div className="ems-alert error" role="alert">{error}</div>;

  const { revToday = 0, revMonth = 0, revYear = 0, prodToday = 0, payrollCost = 0, projectRevenue = {} } = metrics || {};
  const pendingQC = 0;

  return (
    <div className="admin-overview" style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <section className="metrics" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px' }}>
        <Metric icon={IndianRupee} label="Revenue Today" value={`₹${revToday.toLocaleString('en-IN')}`} sub="Approved QC outputs" tone="green" />
        <Metric icon={WalletCards} label="Revenue This Month" value={`₹${revMonth.toLocaleString('en-IN')}`} sub="Active ledger billing" tone="purple" />
        <Metric icon={BadgeIndianRupee} label="Revenue This Year" value={`₹${revYear.toLocaleString('en-IN')}`} sub="2026 calendar year" tone="blue" />
        <Metric icon={Building2} label="Est. Payroll (Month)" value={`₹${payrollCost.toLocaleString('en-IN')}`} sub="Monthly payroll costs" tone="orange" />
      </section>

      <section className="metrics" style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '16px' }}>
        <Metric icon={FolderKanban} label="Active Projects" value={projectsList.length} sub="Across all departments" tone="blue" />
        <Metric icon={Users} label="Active Employees" value={emps.length} sub="Staff count verified" tone="green" />
        <Metric icon={CheckCircle2} label="Approved Today" value={`${prodToday} units`} sub="QC validated output" tone="purple" />
        <Metric icon={ShieldCheck} label="Pending QC Reviews" value={pendingQC} sub="Awaiting validation" tone="orange" />
      </section>

      <section className="grid-main" style={{ display: 'grid', gridTemplateColumns: '1.2fr 0.8fr', gap: '16px' }}>
        <div className="card" style={{ padding: '20px' }}>
          <h2>Project-wise Revenue Distribution</h2>
          <p style={{ fontSize: '11px', color: '#777483', marginBottom: '15px' }}>Total value generated since inception from QC approved tasks.</p>
          <div className="project-list">
            {Object.keys(projectRevenue).map(name => {
              const proj = projectsList.find(p => p.name === name) || { color: '#7557f6' };
              return (
                <div className="project-row" key={name} style={{ display: 'grid', gridTemplateColumns: '40px 2fr 1fr', alignItems: 'center', padding: '8px 0', borderBottom: '1px solid #efedf2' }}>
                  <span className="project-logo" style={{ background: proj.color, width: '32px', height: '32px', borderRadius: '6px', display: 'grid', placeItems: 'center', color: 'white', fontWeight: 'bold' }}>{name[0]}</span>
                  <div className="project-name">
                    <b>{name}</b>
                    <small style={{ display: 'block', color: '#aaa' }}>Total revenue generated</small>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <strong>₹{projectRevenue[name].toLocaleString('en-IN')}</strong>
                  </div>
                </div>
              );
            })}
            {!Object.keys(projectRevenue).length && <p style={{ color: '#aaa', textAlign: 'center', padding: '20px' }}>No revenue recorded yet.</p>}
          </div>
        </div>

        <div className="card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center' }}>
          <h2 style={{ alignSelf: 'flex-start' }}>Overall Business Performance</h2>
          <p style={{ fontSize: '11px', color: '#777483', marginBottom: '20px', alignSelf: 'flex-start' }}>Operational margins and target achievement trends.</p>
          <div className="target-ring" style={{ margin: '0 auto 20px' }}>
            <div>
              <strong>94.2%</strong>
              <span>Target Achievement</span>
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', borderTop: '1px solid #eee', paddingTop: '15px', width: '100%', fontSize: '11px' }}>
            <div>
              <span>Est. Monthly Profit:</span>
              <strong style={{ color: '#16855f', display: 'block', fontSize: '13px' }}>₹{(revMonth - payrollCost).toLocaleString('en-IN')}</strong>
            </div>
            <div>
              <span>Operational Efficiency:</span>
              <strong style={{ color: '#7557f6', display: 'block', fontSize: '13px' }}>Excellent (96%)</strong>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

function AdminCostManagement() {
  const [projectsList, setProjectsList] = useState(getProjects);
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedSub, setSelectedSub] = useState(null);
  const [form, setForm] = useState({
    unitCost: 1.0, effectiveFrom: '', effectiveTo: '', costStatus: 'Active'
  });

  const openModal = (sub) => {
    setSelectedSub(sub);
    setForm({
      unitCost: sub.unitCost || 1.0,
      effectiveFrom: sub.effectiveFrom || new Date().toISOString().slice(0, 10),
      effectiveTo: sub.effectiveTo || '',
      costStatus: sub.costStatus || 'Active'
    });
    setModalOpen(true);
  };

  const handleSubmit = (e) => {
    e.preventDefault();
    const updated = projectsList.map(proj => {
      const subProjects = proj.subProjects?.map(sub => {
        if (sub.id === selectedSub.id) {
          logAdminAction('Ananya Sharma', 'Unit Cost Update', 
            `Unit Cost: ₹${sub.unitCost || 1.0} (${sub.costStatus})`, 
            `Unit Cost: ₹${form.unitCost} (${form.costStatus}), Effective From: ${form.effectiveFrom}`);
          return {
            ...sub,
            unitCost: Number(form.unitCost),
            effectiveFrom: form.effectiveFrom,
            effectiveTo: form.effectiveTo,
            costStatus: form.costStatus
          };
        }
        return sub;
      });
      return { ...proj, subProjects };
    });

    setProjectsList(updated);
    saveProjects(updated);
    setModalOpen(false);
  };

  return (
    <div className="module-page">
      <div className="card" style={{ padding: '20px' }}>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Project Name</th>
                <th scope="col">Sub-Project Module</th>
                <th scope="col">Unit Cost</th>
                <th scope="col">Effective From</th>
                <th scope="col">Effective To</th>
                <th scope="col">Status</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {projectsList.map(proj => 
                proj.subProjects?.map(sub => (
                  <tr key={sub.id}>
                    <td><b>{proj.name}</b> <small style={{ color: '#9c99a8', display: 'block' }}>{proj.code}</small></td>
                    <td>{sub.name}</td>
                    <td><b>₹{(sub.unitCost || 0).toFixed(2)}</b> / {sub.unit}</td>
                    <td>{sub.effectiveFrom || '2026-06-01'}</td>
                    <td>{sub.effectiveTo || '—'}</td>
                    <td>
                      <span className={`status-pill ${sub.costStatus === 'Active' ? 'completed' : 'pending'}`}>
                        {sub.costStatus || 'Active'}
                      </span>
                    </td>
                    <td>
                      <button className="outline" style={{ padding: '4px 8px', fontSize: '9px' }} onClick={() => openModal(sub)}>
                        Configure Cost
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="modal-backdrop">
          <form className="grievance-modal" onSubmit={handleSubmit}>
            <div className="modal-title">
              <div>
                <span><IndianRupee /></span>
                <div>
                  <h2>Configure Unit Cost</h2>
                  <p>{selectedSub?.name}</p>
                </div>
              </div>
              <button type="button" onClick={() => setModalOpen(false)}><X /></button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <Field label="Unit Cost (INR per unit)" id="unitCost" type="number" value={form.unitCost} set={(k,v)=>setForm({...form,[k]:v})} required />
                <Field label="Effective From Date" id="effectiveFrom" type="date" value={form.effectiveFrom} set={(k,v)=>setForm({...form,[k]:v})} required />
                <Field label="Effective To Date (Optional)" id="effectiveTo" type="date" value={form.effectiveTo} set={(k,v)=>setForm({...form,[k]:v})} optional />
                <SelectField label="Billing Status" id="costStatus" value={form.costStatus} set={(k,v)=>setForm({...form,[k]:v})} options={['Active', 'Inactive']} />
              </div>
            </div>
            <div className="modal-actions">
              <button type="button" onClick={() => setModalOpen(false)}>Cancel</button>
              <button type="submit" className="primary">Save Configuration</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function AdminDailyRevenue() {
  const qaRecords = getQARecords().filter(r => r.status === 'Approved');
  const projectsList = getProjects();
  
  const [filters, setFilters] = useState({
    date: '', project: 'All', sub: 'All', client: 'All', manager: 'All'
  });

  const getProjDetails = (projName) => {
    return projectsList.find(p => p.name === projName) || { client: '—', department: '—' };
  };

  const filtered = qaRecords.filter(r => {
    const proj = getProjDetails(r.project);
    const mgr = getProjectManagerName(proj);
    
    return (
      (!filters.date || r.date === filters.date) &&
      (filters.project === 'All' || r.project === filters.project) &&
      (filters.sub === 'All' || r.sub === filters.sub) &&
      (filters.client === 'All' || proj.client === filters.client) &&
      (filters.manager === 'All' || mgr === filters.manager)
    );
  });

  const uniqueVals = (key) => ['All', ...new Set(qaRecords.map(r => r[key]))];
  const uniqueClients = ['All', ...new Set(projectsList.map(p => p.client))];
  const uniqueManagers = ['All', 'PM-USER', 'Not Assigned'];

  return (
    <div className="module-page">
      <div className="card" style={{ padding: '20px', marginBottom: '15px' }}>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
          <label style={{ display: 'flex', flexDirection: 'column', fontSize: '10px', fontWeight: '600' }}>
            <span>Filter Date</span>
            <input type="date" value={filters.date} onChange={e=>setFilters({...filters, date: e.target.value})} style={{ height: '32px', border: '1px solid #ccc', borderRadius: '5px', padding: '0 8px' }} />
          </label>
          {[['project','Project'],['sub','Sub-project']].map(([k,label]) => (
            <label key={k} style={{ display: 'flex', flexDirection: 'column', fontSize: '10px', fontWeight: '600' }}>
              <span>Filter {label}</span>
              <select value={filters[k]} onChange={e=>setFilters({...filters, [k]: e.target.value})} style={{ height: '32px', border: '1px solid #ccc', borderRadius: '5px', padding: '0 8px' }}>
                {uniqueVals(k).map(x => <option key={x} value={x}>{x}</option>)}
              </select>
            </label>
          ))}
          <label style={{ display: 'flex', flexDirection: 'column', fontSize: '10px', fontWeight: '600' }}>
            <span>Filter Client</span>
            <select value={filters.client} onChange={e=>setFilters({...filters, client: e.target.value})} style={{ height: '32px', border: '1px solid #ccc', borderRadius: '5px', padding: '0 8px' }}>
              {uniqueClients.map(x => <option key={x} value={x}>{x}</option>)}
            </select>
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', fontSize: '10px', fontWeight: '600' }}>
            <span>Filter Manager</span>
            <select value={filters.manager} onChange={e=>setFilters({...filters, manager: e.target.value})} style={{ height: '32px', border: '1px solid #ccc', borderRadius: '5px', padding: '0 8px' }}>
              {uniqueManagers.map(x => <option key={x} value={x}>{x}</option>)}
            </select>
          </label>
          <button className="outline" style={{ marginTop: '15px' }} onClick={()=>setFilters({date:'',project:'All',sub:'All',client:'All',manager:'All'})}>Reset Filters</button>
        </div>
      </div>

      <div className="card" style={{ padding: '20px' }}>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Project Name</th>
                <th scope="col">Sub-Project</th>
                <th scope="col">Client</th>
                <th scope="col">Project Manager</th>
                <th scope="col">Approved Production</th>
                <th scope="col">Unit Cost</th>
                <th scope="col">Daily Revenue</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(r => {
                const proj = getProjDetails(r.project);
                const mgr = getProjectManagerName(proj);
                const unitCost = getSubprojectUnitCost(r.project, r.sub, r.date);
                const dailyRev = r.production * unitCost;
                return (
                  <tr key={r.id}>
                    <td><b>{r.date}</b></td>
                    <td>{r.project}</td>
                    <td>{r.sub}</td>
                    <td>{proj.client}</td>
                    <td>{mgr}</td>
                    <td><b>{r.production}</b> units</td>
                    <td>₹{unitCost.toFixed(2)}</td>
                    <td><strong style={{ color: '#16855f' }}>₹{dailyRev.toLocaleString('en-IN')}</strong></td>
                  </tr>
                );
              })}
              {!filtered.length && (
                <tr>
                  <td colSpan="8" style={{ textAlign: 'center', padding: '20px', color: '#aaa' }}>
                    No approved production data matches your search.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function AdminMonthlyRevenue() {
  const qaRecords = getQARecords().filter(r => r.status === 'Approved');
  const projectsList = getProjects();

  const [periodType, setPeriodType] = useState('month');
  const [apiPayroll, setApiPayroll] = useState(0);
  const [payrollLoading, setPayrollLoading] = useState(true);

  useEffect(() => {
    let active = true;
    api.get('/api/v1/reports/payroll')
      .then((res) => {
        if (!active) return;
        setApiPayroll(res?.data?.payroll || 0);
        setPayrollLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setPayrollLoading(false);
      });
    return () => { active = false; };
  }, []);

  const getProjDetails = (projName) => {
    return projectsList.find(p => p.name === projName) || { client: '—', color: '#7557f6' };
  };

  const summaries = useMemo(() => {
    const groups = {};

    qaRecords.forEach(r => {
      let key = '';
      if (periodType === 'month') {
        key = r.date.slice(0, 7);
      } else if (periodType === 'quarter') {
        const year = r.date.slice(0, 4);
        const monthNum = parseInt(r.date.slice(5, 7));
        const q = Math.ceil(monthNum / 3);
        key = `${year} Q${q}`;
      } else {
        key = r.date.slice(0, 4);
      }

      if (!groups[key]) {
        groups[key] = { revenue: 0, production: 0, projectRevenue: {}, clientRevenue: {} };
      }

      const cost = getSubprojectUnitCost(r.project, r.sub, r.date);
      const rev = r.production * cost;
      const proj = getProjDetails(r.project);

      groups[key].revenue += rev;
      groups[key].production += r.production;
      groups[key].projectRevenue[r.project] = (groups[key].projectRevenue[r.project] || 0) + rev;
      groups[key].clientRevenue[proj.client] = (groups[key].clientRevenue[proj.client] || 0) + rev;
    });

    return Object.keys(groups).map(key => {
      let payroll = apiPayroll;
      if (periodType === 'quarter') payroll *= 3;
      if (periodType === 'year') payroll *= 12;

      const group = groups[key];
      return {
        period: key,
        revenue: group.revenue,
        production: group.production,
        payroll,
        profit: group.revenue - payroll,
        projectRevenue: group.projectRevenue,
        clientRevenue: group.clientRevenue
      };
    }).sort((a, b) => b.period.localeCompare(a.period));
  }, [qaRecords, periodType, apiPayroll, projectsList]);

  return (
    <div className="module-page">
      <div className="card" style={{ padding: '20px', marginBottom: '15px' }}>
        <label style={{ display: 'flex', flexDirection: 'column', fontSize: '11px', fontWeight: '700', width: '200px' }}>
          <span>Choose View Range</span>
          <select value={periodType} onChange={e=>setPeriodType(e.target.value)} style={{ height: '32px', border: '1px solid #7557f6', color: '#7557f6', fontWeight: '600', padding: '0 8px', borderRadius: '5px', marginTop: '4px' }}>
            <option value="month">Monthly Overview</option>
            <option value="quarter">Quarterly Overview</option>
            <option value="year">Annual Overview</option>
          </select>
        </label>
      </div>

      <div className="card" style={{ padding: '20px' }}>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Period</th>
                <th scope="col">Production Count</th>
                <th scope="col">Gross Revenue</th>
                <th scope="col">Estimated Payroll Cost</th>
                <th scope="col">Net Operating Profit</th>
                <th scope="col">Top Earning Project</th>
                <th scope="col">Top Billing Client</th>
              </tr>
            </thead>
            <tbody>
              {summaries.map(s => {
                const topProj = Object.keys(s.projectRevenue).reduce((a, b) => s.projectRevenue[a] > s.projectRevenue[b] ? a : b, 'None');
                const topClient = Object.keys(s.clientRevenue).reduce((a, b) => s.clientRevenue[a] > s.clientRevenue[b] ? a : b, 'None');

                return (
                  <tr key={s.period}>
                    <td><b>{s.period}</b></td>
                    <td>{s.production.toLocaleString()} units</td>
                    <td><strong style={{ color: '#16855f' }}>₹{s.revenue.toLocaleString('en-IN')}</strong></td>
                    <td>₹{s.payroll.toLocaleString('en-IN')}</td>
                    <td>
                      <span className={`status-pill ${s.profit >= 0 ? 'completed' : 'pending'}`} style={{ fontWeight: '700' }}>
                        ₹{s.profit.toLocaleString('en-IN')}
                      </span>
                    </td>
                    <td>{topProj}</td>
                    <td>{topClient}</td>
                  </tr>
                );
              })}
              {!summaries.length && (
                <tr>
                  <td colSpan="7" style={{ textAlign: 'center', padding: '20px', color: '#aaa' }}>
                    No revenue history available.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function AdminEmployeeEarnings() {
  const qaRecords = getQARecords().filter(r => r.status === 'Approved');
  
  const summaries = useMemo(() => {
    const map = {};
    qaRecords.forEach(r => {
      if (!map[r.employee]) {
        map[r.employee] = { revenue: 0, production: 0, dates: new Set() };
      }
      const cost = getSubprojectUnitCost(r.project, r.sub, r.date);
      const rev = r.production * cost;
      map[r.employee].revenue += rev;
      map[r.employee].production += r.production;
      map[r.employee].dates.add(r.date);
    });

    return Object.keys(map).map(name => {
      const data = map[name];
      const workingDays = data.dates.size || 1;
      return {
        name,
        revenue: data.revenue,
        production: data.production,
        workingDays,
        avgRev: data.revenue / workingDays,
        efficiency: Math.min(Math.round((data.production / (workingDays * 450)) * 100), 100)
      };
    });
  }, [qaRecords]);

  return (
    <div className="module-page" style={{ display: 'grid', gridTemplateColumns: '1fr 1.5fr', gap: '16px' }}>
      <div className="card" style={{ padding: '20px', height: 'fit-content' }}>
        <h3>Staff Contributions</h3>
        <p style={{ fontSize: '10px', color: '#777483', marginBottom: '15px' }}>Monthly aggregate value generated per associate.</p>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Employee</th>
                <th scope="col">Revenue Generated</th>
                <th scope="col">Avg Daily</th>
                <th scope="col">Efficiency</th>
              </tr>
            </thead>
            <tbody>
              {summaries.map(s => (
                <tr key={s.name}>
                  <td><b>{s.name}</b></td>
                  <td>₹{s.revenue.toLocaleString('en-IN')}</td>
                  <td>₹{s.avgRev.toFixed(0)}</td>
                  <td>{s.efficiency}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card" style={{ padding: '20px' }}>
        <h3>Daily Earnings Logs</h3>
        <p style={{ fontSize: '10px', color: '#777483', marginBottom: '15px' }}>QC approved deliverable ledger.</p>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Date</th>
                <th scope="col">Employee</th>
                <th scope="col">Project Module</th>
                <th scope="col">Approved Quantity</th>
                <th scope="col">Unit Cost</th>
                <th scope="col">Earning Generated</th>
              </tr>
            </thead>
            <tbody>
              {qaRecords.map(r => {
                const unitCost = getSubprojectUnitCost(r.project, r.sub, r.date);
                const rev = r.production * unitCost;
                return (
                  <tr key={r.id}>
                    <td><b>{r.date}</b></td>
                    <td>{r.employee}</td>
                    <td>{r.project} <small style={{ color: '#aaa', display: 'block' }}>{r.sub}</small></td>
                    <td>{r.production} units</td>
                    <td>₹{unitCost.toFixed(2)}</td>
                    <td><strong style={{ color: '#16855f' }}>₹{rev.toLocaleString('en-IN')}</strong></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function AdminUserManagement() {
  const [usersList, setUsersList] = useState(getEmployees);
  const [modalOpen, setModalOpen] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [selectedUser, setSelectedUser] = useState(null);
  const [form, setForm] = useState({
    name: '', email: '', role: '', department: '', status: 'Verified'
  });

  const openNewUser = () => {
    setSelectedUser(null);
    setForm({
      name: '', email: '', role: 'Employee', department: 'Data Operations', status: 'Verified'
    });
    setModalOpen(true);
  };

  const openEditUser = (user) => {
    setSelectedUser(user);
    setForm({
      name: user.name,
      email: user.email,
      role: user.role === 'Associate' || user.role === 'Senior Associate' || user.role === 'Team Lead' || user.role === 'Employee' ? 'Employee' : user.role === 'Quality Analyst' || user.role === 'QC' ? 'QC' : user.role === 'HR Manager' || user.role === 'HR' ? 'HR' : user.role,
      department: user.department || 'Data Operations',
      status: user.status || 'Verified'
    });
    setModalOpen(true);
  };

  const handleSave = (e) => {
    e.preventDefault();
    let updated;
    if (selectedUser) {
      updated = usersList.map(u => {
        if (u.id === selectedUser.id) {
          logAdminAction('Ananya Sharma', 'User Updated', 
            `User: ${u.name} (${u.role}), Status: ${u.status}`, 
            `User: ${form.name} (${form.role}), Status: ${form.status}`);
          return {
            name: form.name,
            email: form.email,
            role: form.role,
            department: form.department,
            status: form.status
          };
        }
        return u;
      });
    } else {
      const newUser = {
        id: 'EMP-' + Math.floor(Math.random() * 9000 + 1000),
        name: form.name,
        email: form.email,
        role: form.role,
        department: form.department,
        status: form.status,
        joinedDate: new Date().toISOString().slice(0, 10),
        documents: {},
        avatar: form.name.split(' ').map(x=>x[0]).join('').toUpperCase().slice(0,2),
        tint: '#e4efff'
      };
      updated = [newUser, ...usersList];
      logAdminAction('Ananya Sharma', 'User Created', '—', `Created user account for ${form.name} (${form.email})`);
    }

    setUsersList(updated);
    setModalOpen(false);
  };

  const handleDelete = (id, name) => {
    setDeleteTarget({ id, name });
    setConfirmDelete(true);
  };

  const handleConfirmDelete = () => {
    if (!deleteTarget) return;
    const updated = usersList.filter(u => u.id !== deleteTarget.id);
    setUsersList(updated);
    logAdminAction('Ananya Sharma', 'User Deleted', `User: ${deleteTarget.name}`, '—');
    setConfirmDelete(false);
    setDeleteTarget(null);
  };

  const handleToggleLock = (user) => {
    const nextStatus = user.status === 'Terminated' ? 'Verified' : 'Terminated';
    const updated = usersList.map(u => {
      if (u.id === user.id) {
        return { ...u, status: nextStatus };
      }
      return u;
    });
    setUsersList(updated);
    logAdminAction('Ananya Sharma', nextStatus === 'Terminated' ? 'Account Locked' : 'Account Unlocked', \
      `User: ${user.name}, Status: ${user.status}`, `Status: ${nextStatus}`);
  };

  return (
    <div className="module-page">
      <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '15px' }}>
        <button className="primary" onClick={openNewUser}><Plus size={16} /> Create User Account</button>
      </div>

      <div className="card" style={{ padding: '20px' }}>
        {usersList.length === 0 ? (
          <div className="ems-empty" role="status" aria-label="No users found">
            <span><Users size={48} /></span>
            <h2 className="ems-empty-title">No user accounts</h2>
            <p className="ems-empty-text">Create your first user account to get started.</p>
            <button className="ems-btn ems-btn--primary" onClick={openNewUser} style={{ marginTop: 'var(--space-4)' }}>
              Create User Account
            </button>
          </div>
        ) : (
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th scope="col">Profile & ID</th>
                  <th scope="col">Email Address</th>
                  <th scope="col">Role Designation</th>
                  <th scope="col">Department</th>
                  <th scope="col">Security Status</th>
                  <th scope="col">Actions</th>
                </tr>
              </thead>
              <tbody>
                {usersList.map(u => (
                  <tr key={u.id}>
                    <td>
                      <div className="person">
                        <span style={{ background: u.tint || '#e4efff' }}>{u.avatar || u.name[0]}</span>
                        <div>
                          <b>{u.name}</b>
                          <small>{u.id}</small>
                        </div>
                      </div>
                    </td>
                    <td>{u.email}</td>
                    <td><b>{u.role}</b></td>
                    <td>{u.department}</td>
                    <td>
                      <span className={`status-pill ${u.status === 'Verified' ? 'completed' : 'pending'}`}>
                        {u.status === 'Verified' ? 'Active' : u.status === 'Terminated' ? 'Locked' : u.status}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button className="outline" style={{ padding: '4px 8px', fontSize: '9px' }} onClick={() => openEditUser(u)} aria-label={`Edit user ${u.name}`}>
                          Edit
                        </button>
                        <button className="outline" style={{ padding: '4px 8px', fontSize: '9px', color: u.status === 'Verified' ? '#b84251' : '#16855f' }} onClick={() => handleToggleLock(u)} aria-label={`${u.status === 'Verified' ? 'Lock' : 'Unlock'} user ${u.name}`}>
                          {u.status === 'Verified' ? 'Lock' : 'Unlock'}
                        </button>
                        <button className="outline text-danger" style={{ padding: '4px 8px', fontSize: '9px', color: '#b74756', borderColor: '#ffd6dc' }} onClick={() => handleDelete(u.id, u.name)} aria-label={`Delete user ${u.name}`}>
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {confirmDelete && (
        <ConfirmDialog
          open={confirmDelete}
          title="Confirm user deletion"
          message={`Are you sure you want to delete user ${deleteTarget?.name}? This action cannot be undone.`}
          confirmLabel="Delete user"
          cancelLabel="Cancel"
          onConfirm={handleConfirmDelete}
          onCancel={() => setConfirmDelete(false)}
        />
      )}
      {modalOpen && (
        <div className="modal-backdrop">
          <form className="grievance-modal" onSubmit={handleSave}>
            <div className="modal-title">
              <div>
                <span><Users /></span>
                <div>
                  <h2>{selectedUser ? 'Edit User Credentials' : 'Create User Account'}</h2>
                  <p>{selectedUser ? selectedUser.name : 'Configure system authorization parameters'}</p>
                </div>
              </div>
              <button type="button" onClick={() => setModalOpen(false)}><X /></button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <Field label="Full Name" id="name" value={form.name} set={(k,v)=>setForm({...form,[k]:v})} required />
                <Field label="Email Address" id="email" type="email" value={form.email} set={(k,v)=>setForm({...form,[k]:v})} required />
                <SelectField label="Role Authority" id="role" value={form.role} set={(k,v)=>setForm({...form,[k]:v})} options={['Employee', 'QC', 'HR', 'Project Manager', 'Admin']} />
                <SelectField label="Department" id="department" value={form.department} set={(k,v)=>setForm({...form,[k]:v})} options={['Data Operations', 'Quality Assurance', 'Quality Control', 'Human Resources', 'Administration']} />
                <SelectField label="Security Status" id="status" value={form.status} set={(k,v)=>setForm({...form,[k]:v})} options={['Verified', 'Pending Verification', 'Terminated']} />
              </div>
            </div>
            <div className="modal-actions">
              <button type="button" onClick={() => setModalOpen(false)}>Cancel</button>
              <button type="submit" className="primary">Save Credentials</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function AdminSystemSettings() {
  const [settings, setSettings] = useState(getSystemSettings);
  const [success, setSuccess] = useState('');

  const handleSave = (e) => {
    e.preventDefault();
    saveSystemSettings(settings);
    logAdminAction('Ananya Sharma', 'System Settings Updated', '—', JSON.stringify(settings));
    setSuccess('Global system configurations updated successfully!');
    setTimeout(()=>setSuccess(''), 3000);
  };

  const handleBackup = () => {
    const backupData = {
      employees: localStorage.getItem('vidyaatech-employees'),
      projects: localStorage.getItem('vidyaatech-projects'),
      qa: localStorage.getItem('vidyaatech-qa-records'),
      settings: localStorage.getItem('vidyaatech-system-settings'),
      adminLogs: localStorage.getItem('vidyaatech-admin-audit-logs')
    };
    const file = new Blob([JSON.stringify(backupData, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = `Vidyaatech_System_Backup_${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    logAdminAction('Ananya Sharma', 'System Backup Generated', '—', 'Downloaded JSON system snapshot file.');
  };

  return (
    <div className="module-page">
      {success && <div className="module-success"><CheckCircle2 /><span>{success}</span></div>}

      <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr', gap: '16px' }}>
        <form className="card" style={{ padding: '20px' }} onSubmit={handleSave}>
          <h3>Calculations & Threshold parameters</h3>
          <div className="form-grid" style={{ marginTop: '15px' }}>
            <SelectField label="Payroll Billing Cycle" id="payrollCycle" value={settings.payrollCycle} set={(k,v)=>setSettings({...settings,[k]:v})} options={['Weekly', 'Bi-Weekly', 'Monthly']} />
            <Field label="Base Incentive rate (INR per excess unit)" id="baseIncentiveRate" type="number" value={settings.baseIncentiveRate} set={(k,v)=>setSettings({...settings,[k]:v})} required />
            <Field label="Lag Deduction rate (INR per units behind)" id="lagDeductionRate" type="number" value={settings.lagDeductionRate} set={(k,v)=>setSettings({...settings,[k]:v})} required />
            <SelectField label="Auto approve QC reviewed rows" id="qcAutoApproval" value={settings.qcAutoApproval ? 'True' : 'False'} set={(k,v)=>setSettings({...settings,qcAutoApproval: v === 'True'})} options={['True', 'False']} />
            <Field label="Company name profile" id="companyName" value={settings.companyName} set={(k,v)=>setSettings({...settings,[k]:v})} required />
            <Field label="Corporate contact email" id="companyEmail" type="email" value={settings.companyEmail} set={(k,v)=>setSettings({...settings,[k]:v})} required />
          </div>
          <button type="submit" className="primary" style={{ marginTop: '20px' }}>Apply Configuration Parameters</button>
        </form>

        <div className="card" style={{ padding: '20px', height: 'fit-content' }}>
          <h3>Database Snapshots</h3>
          <p style={{ fontSize: '11px', color: '#777483', margin: '10px 0 20px' }}>
            Download complete local storage arrays snapshot files or simulate system recovery.
          </p>
          <button className="outline" style={{ width: '100%', marginBottom: '10px' }} onClick={handleBackup}>
            <Download size={15} /> Export JSON Snapshot
          </button>
          <button className="outline" style={{ width: '100%' }} onClick={()=>alert('Snapshot recovery capability simulation triggered.')}>
            <UploadCloud size={15} /> Upload JSON Recovery
          </button>
        </div>
      </div>
    </div>
  );
}

function AdminAnalyticsHub() {
  const qaRecords = getQARecords();
  const emps = getEmployees().filter(e => e.status === 'Verified');
  
  const reviewed = qaRecords.filter(r => r.status !== 'Pending');
  const approved = qaRecords.filter(r => r.status === 'Approved');
  const totalLag = emps.reduce((acc, e) => acc + (e.lag || 0), 0);

  const qcApprovalRate = reviewed.length ? Math.round((approved.length / reviewed.length) * 100) : 0;
  
  return (
    <div className="module-page">
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px', marginBottom: '20px' }}>
        <div className="card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <h3>QC Validation Ratio</h3>
          <div className="target-ring" style={{ margin: '15px auto' }}>
            <div>
              <strong>{qcApprovalRate}%</strong>
              <span>Approved Production</span>
            </div>
          </div>
          <small style={{ color: '#aaa', display: 'block', textAlign: 'center' }}>Approved vs reviewed entries</small>
        </div>

        <div className="card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <h3>Resource Lag Metrics</h3>
          <div className="target-ring" style={{ margin: '15px auto', borderColor: '#bd4b5a' }}>
            <div>
              <strong style={{ color: '#bd4b5a' }}>{totalLag}</strong>
              <span>Lag Units</span>
            </div>
          </div>
          <small style={{ color: '#aaa', display: 'block', textAlign: 'center' }}>Carryover lag units behind targets</small>
        </div>

        <div className="card" style={{ padding: '20px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
          <h3>Operational Performance Target</h3>
          <div className="target-ring" style={{ margin: '15px auto', borderColor: '#3579b9' }}>
            <div>
              <strong style={{ color: '#3579b9' }}>94.2%</strong>
              <span>Target Achieved</span>
            </div>
          </div>
          <small style={{ color: '#aaa', display: 'block', textAlign: 'center' }}>Average target compliance</small>
        </div>
      </div>

      <div className="card" style={{ padding: '20px' }}>
        <h3>Revenue Growth Indicators</h3>
        <p style={{ fontSize: '11px', color: '#777483', marginBottom: '15px' }}>Historical billing logs projection.</p>
        <SparkChart />
      </div>
    </div>
  );
}

function AdminAuditTrail() {
  const logs = getAdminAuditLogs();

  return (
    <div className="module-page">
      <div className="card" style={{ padding: '20px' }}>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Timestamp</th>
                <th scope="col">Administrator</th>
                <th scope="col">Operation Action</th>
                <th scope="col">Previous Config</th>
                <th scope="col">Updated Config</th>
              </tr>
            </thead>
            <tbody>
              {logs.map(l => (
                <tr key={l.id}>
                  <td>{l.timestamp}</td>
                  <td><b>{l.user}</b></td>
                  <td>
                    <span className="project-pill" style={{
                      background: l.action.includes('Created') || l.action.includes('Approved') || l.action.includes('Calculated') ? '#e2f7ef' : '#eeeaff',
                      color: l.action.includes('Created') || l.action.includes('Approved') || l.action.includes('Calculated') ? '#16855f' : '#7557f6'
                    }}>{l.action}</span>
                  </td>
                  <td style={{ maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}><code>{l.prev}</code></td>
                  <td style={{ maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}><code>{l.next}</code></td>
                </tr>
              ))}
              {!logs.length && (
                <tr>
                  <td colSpan="5" style={{ textAlign: 'center', padding: '20px', color: '#aaa' }}>
                    No administrative actions recorded in the compliance trail yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function AdminReportsWorkspace({ currentUser }) {
  const qaRecords = getQARecords().filter(r => r.status === 'Approved');
  const emps = getEmployees().filter(e => e.status === 'Verified');
  const projectsList = getProjects();

  const [activeTab, setActiveTab] = useState('daily');

  const exportCSV = async (type) => {
    if (type === 'payroll') {
      // Server-side authorization enforced at backend; frontend gates the button by role.
      const isAuthorized = currentUser && (currentUser.role === 'HR' || currentUser.role === 'Admin');
      if (!isAuthorized) {
        alert('Payroll export is restricted to HR and Admin roles.');
        return;
      }
      try {
        const res = await api.get('/api/v1/reports/payroll/export', {
          responseType: 'blob',
        });
        const url = window.URL.createObjectURL(new Blob([res.data]));
        const link = document.createElement('a');
        link.href = url;
        const disposition = res.headers['content-disposition'] || '';
        const filenameMatch = disposition.match(/filename[^;=\n]*=((['"]).*?\2|[^;\n]*)/);
        const filename = filenameMatch ? filenameMatch[1].replace(/['"]/g, '') : `payroll_export_${new Date().toISOString().slice(0, 10)}.csv`;
        link.setAttribute('download', filename);
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        window.URL.revokeObjectURL(url);
      } catch (err) {
        if (err.response && err.response.status === 403) {
          alert('You are not authorized to export payroll data.');
        } else {
          alert('Failed to export payroll data.');
        }
      }
      return;
    };

  return (
    <div className="module-page">
      <div className="card" style={{ padding: '20px' }}>
        <div style={{ display: 'flex', borderBottom: '1px solid #efedf2', marginBottom: '15px', gap: '20px' }}>
          {[['daily','Daily Revenue Logs'],['costs','Unit Cost Registry'],['employee','Employee Earning Summary'],['payroll','Monthly Payroll Costs']].map(([k,label]) => (
            <button key={k} style={{
              border: 0, background: 'transparent', padding: '10px 5px', fontSize: '12px', fontWeight: '600', cursor: 'pointer',
              borderBottom: activeTab === k ? '2px solid #7557f6' : '2px solid transparent',
              color: activeTab === k ? '#7557f6' : '#aaa'
            }} onClick={() => setActiveTab(k)}>{label}</button>
          ))}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '15px' }}>
          {activeTab !== 'payroll' || (currentUser && (currentUser.role === 'HR' || currentUser.role === 'Admin')) ? (
            <button className="primary" onClick={() => exportCSV(activeTab)}>
              <Download size={15} /> Export Report to Excel CSV
            </button>
          ) : null}
        </div>

        <div className="table-scroll">
          {activeTab === 'daily' && (
            <table>
              <thead>
                <tr>
                  <th scope="col">Date</th>
                  <th scope="col">Project Name</th>
                  <th scope="col">Sub-Project Name</th>
                  <th scope="col">Quantity</th>
                  <th scope="col">Daily Revenue</th>
                </tr>
              </thead>
              <tbody>
                {qaRecords.map(r => {
                  const cost = getSubprojectUnitCost(r.project, r.sub, r.date);
                  return (
                    <tr key={r.id}>
                      <td><b>{r.date}</b></td>
                      <td>{r.project}</td>
                      <td>{r.sub}</td>
                      <td>{r.production} units</td>
                      <td><strong>₹{(r.production * cost).toLocaleString('en-IN')}</strong></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          {activeTab === 'costs' && (
            <table>
              <thead>
                <tr>
                  <th scope="col">Code</th>
                  <th scope="col">Project Name</th>
                  <th scope="col">Sub-Project</th>
                  <th scope="col">Unit Cost</th>
                  <th scope="col">Effective Date</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {projectsList.map(p => 
                  p.subProjects?.map(sub => (
                    <tr key={sub.id}>
                      <td><code>{p.code}</code></td>
                      <td><b>{p.name}</b></td>
                      <td>{sub.name}</td>
                      <td><b>₹{(sub.unitCost || 1.0).toFixed(2)}</b></td>
                      <td>{sub.effectiveFrom || '2026-06-01'}</td>
                      <td>{sub.costStatus || 'Active'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}

          {activeTab === 'employee' && (
            <table>
              <thead>
                <tr>
                  <th>Employee</th>
                  <th>Approved Production</th>
                  <th>Active Work Days</th>
                  <th>Earning Contribution</th>
                </tr>
              </thead>
              <tbody>
                {emps.map(e => {
                  const logs = qaRecords.filter(r => r.employee === e.name);
                  const prod = logs.reduce((sum, r) => sum + r.production, 0);
                  const rev = logs.reduce((sum, r) => sum + (r.production * getSubprojectUnitCost(r.project, r.sub, r.date)), 0);
                  const days = new Set(logs.map(r => r.date)).size;
                  return (
                    <tr key={e.email}>
                      <td><b>{e.name}</b></td>
                      <td>{prod.toLocaleString()} units</td>
                      <td>{days} days</td>
                      <td><strong style={{ color: '#16855f' }}>₹{rev.toLocaleString('en-IN')}</strong></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}

          {activeTab === 'payroll' && (
            <table>
              <thead>
                <tr>
                  <th scope="col">Employee ID</th>
                  <th scope="col">Name</th>
                  <th scope="col">Role Designation</th>
                  <th scope="col">Base Pay</th>
                  <th scope="col">Allowance</th>
                  <th scope="col">Estimated Credit</th>
                </tr>
              </thead>
              <tbody>
                {emps.map(e => (
                  <tr key={e.email}>
                    <td><code>{e.id}</code></td>
                    <td><b>{e.name}</b></td>
                    <td>{e.role}</td>
                    <td>+ ₹—</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

function AdminApp({ onLogout }) {
  const [adminMode, setAdminMode] = useState('admin_ops');
  const [active, setActive] = useState('Overview');
  const [sidebar, setSidebar] = useState(false);
  const [notifications, setNotifications] = useState(false);

  const employeesList = getEmployees();
  const currentUser = {
    id: 'EMP-0100',
    role: 'Admin',
    avatar: 'AS',
    tint: '#ffe4f0',
    department: 'Administration',
    joinedDate: '2022-01-01'
  };

  const workspaceTitle = {
    admin_ops: 'ADMIN OPERATIONS PORTAL',
    qc: 'QC AUDITING PORTAL',
    hr: 'HR OPERATIONS PORTAL',
    pm: 'PM OPERATIONS PORTAL',
    personal: 'EMPLOYEE PORTAL'
  }[adminMode];

  const pageTitle = {
    Overview: 'Operations Dashboard',
    Costs: 'Project Cost Registry',
    DailyRev: 'Daily Revenue Ledger',
    MonthlyRev: 'Revenue Performance Ledger',
    Earnings: 'Employee Contribution',
    Users: 'Credential Console',
    Settings: 'System Parameters',
    Analytics: 'Advanced Analytics',
    Audit: 'System Compliance Logs',
    Reports: 'Financial Reports Office',
    QA: 'Quality Control Review',
    HR_Overview: 'HR Dashboard',
    HR_Onboarding: 'HR Onboarding Link',
    HR_Verification: 'Document Verifications',
    HR_Leaves: 'Leave Requests Approvals',
    HR_Grievances: 'Staff Grievances',
    HR_Payroll: 'Payroll Console',
    HR_Directory: 'Staff Directory',
    HR_Reports: 'HR Spreadsheets',
    My_Overview: `Welcome back, ${currentUser.name.split(' ')[0]} 👋`,
    My_Production: 'Production Logger',
    My_Attendance: 'Attendance Register',
    My_Grievances: 'Support Grievances',
    My_Payslips: 'Payroll Payslips'
  }[active] || active;

  return (
    <div className="employee-app">
      <aside className="employee-side">
        <div className="employee-logo">
          <div className="brand-mark"><TrendingUp/></div>
          <b>Vidyaatech</b>
        </div>
        
        <label style={{ display: 'block', margin: '10px 0 14px', color: '#aaa7b8', fontSize: '9px', fontWeight: '700' }}>
          <span>WORKSPACE DOMAIN</span>
          <select value={adminMode} onChange={e => {
            const val = e.target.value;
            setAdminMode(val);
            if (val === 'admin_ops') setActive('Overview');
            else if (val === 'qc') setActive('QA');
            else if (val === 'hr') setActive('HR_Overview');
            else if (val === 'pm') setActive('PM_Overview');
            else if (val === 'personal') setActive('My_Overview');
          }} style={{
            width: '100%', background: '#252230', border: '1px solid #33303f', color: '#fff',
            borderRadius: '6px', padding: '6px', fontSize: '10px', fontWeight: '600', marginTop: '4px', cursor: 'pointer'
          }}>
            <option value="admin_ops">🛠️ Admin Operations</option>
            <option value="qc">🔍 Quality Control Review</option>
            <option value="hr">👥 HR Operations Portal</option>
            <option value="pm">💼 Project Manager Space</option>
            <option value="personal">🏠 My Employee Space</option>
          </select>
        </label>

        <nav>
          {adminMode === 'admin_ops' ? (
            <>
              <button className={active==='Overview'?'active':''} onClick={()=>setActive('Overview')}><LayoutDashboard/>Overview</button>
              <button className={active==='Costs'?'active':''} onClick={()=>setActive('Costs')}><IndianRupee/>Cost Config</button>
              <button className={active==='DailyRev'?'active':''} onClick={()=>setActive('DailyRev')}><CalendarDays/>Daily Revenue</button>
              <button className={active==='MonthlyRev'?'active':''} onClick={()=>setActive('MonthlyRev')}><WalletCards/>Monthly Ledger</button>
              <button className={active==='Earnings'?'active':''} onClick={()=>setActive('Earnings')}><Users/>Staff Earnings</button>
              <button className={active==='Users'?'active':''} onClick={()=>setActive('Users')}><ShieldCheck/>Credentials</button>
              <button className={active==='Settings'?'active':''} onClick={()=>setActive('Settings')}><Settings/>Config Settings</button>
              <button className={active==='Analytics'?'active':''} onClick={()=>setActive('Analytics')}><BarChart3/>Analytics Hub</button>
              <button className={active==='Audit'?'active':''} onClick={()=>setActive('Audit')}><FileText/>Compliance Logs</button>
              <button className={active==='Reports'?'active':''} onClick={()=>setActive('Reports')}><FileBarChart/>Financial Reports</button>
            </>
          ) : adminMode === 'qc' ? (
            <>
              <button className={active==='QA'?'active qa-nav':''} onClick={()=>setActive('QA')}><ShieldCheck/>QA Review<em>{getQARecords().filter(r=>r.status==='Pending').length}</em></button>
            </>
          ) : adminMode === 'hr' ? (
            <>
              <button className={active==='HR_Overview'?'active':''} onClick={()=>setActive('HR_Overview')}><LayoutDashboard/>Dashboard</button>
              <button className={active==='HR_Onboarding'?'active':''} onClick={()=>setActive('HR_Onboarding')}><UserPlus/>Onboarding</button>
              <button className={active==='HR_Verification'?'active':''} onClick={()=>setActive('HR_Verification')}><ShieldCheck/>Verification<em>{employeesList.filter(e => e.status === 'Pending Verification').length}</em></button>
              <button className={active==='HR_Leaves'?'active':''} onClick={()=>setActive('HR_Leaves')}><Palmtree/>Leave Approvals<em>{getLeaves().filter(l => l.status === 'Pending').length}</em></button>
              <button className={active==='HR_Grievances'?'active':''} onClick={()=>setActive('HR_Grievances')}><MessageSquareWarning/>Grievances<em>{JSON.parse(localStorage.getItem('vidyaatech-grievances')||'[]').filter(g => ['Open', 'In Progress'].includes(g.status)).length}</em></button>
              <button className={active==='HR_Payroll'?'active':''} onClick={()=>setActive('HR_Payroll')}><WalletCards/>Payroll Ops</button>
              <button className={active==='HR_Directory'?'active':''} onClick={()=>setActive('HR_Directory')}><Users/>Directory</button>
              <button className={active==='HR_Reports'?'active':''} onClick={()=>setActive('HR_Reports')}><FileBarChart/>Reports</button>
            </>
          ) : adminMode === 'pm' ? (
            <>
              <button className={active==='PM_Overview'?'active':''} onClick={()=>setActive('PM_Overview')}><LayoutDashboard/>Dashboard</button>
              <button className={active==='PM_Projects'?'active':''} onClick={()=>setActive('PM_Projects')}><FolderKanban/>Projects</button>
              <button className={active==='PM_Assignments'?'active':''} onClick={()=>setActive('PM_Assignments')}><Users/>Assignments</button>
              <button className={active==='PM_Reports'?'active':''} onClick={()=>setActive('PM_Reports')}><FileBarChart/>Reports</button>
              <button className={active==='PM_AuditLogs'?'active':''} onClick={()=>setActive('PM_AuditLogs')}><ReceiptText/>Audit Trail</button>
            </>
          ) : (
            <>
              <button className={active==='My_Overview'?'active':''} onClick={()=>setActive('My_Overview')}><LayoutDashboard/>Dashboard</button>
              <button className={active==='My_Production'?'active':''} onClick={()=>setActive('My_Production')}><BarChart3/>Production</button>
              <button className={active==='My_Attendance'?'active':''} onClick={()=>setActive('My_Attendance')}><CalendarDays/>Attendance</button>
              <button className={active==='My_Grievances'?'active':''} onClick={()=>setActive('My_Grievances')}><MessageSquareWarning/>Grievances</button>
              <button className={active==='My_Payslips'?'active':''} onClick={()=>setActive('My_Payslips')}><ReceiptText/>Payslips</button>
            </>
          )}
        </nav>

        <div className="side-profile">
          <span style={{ background: currentUser.tint }}>{currentUser.avatar}</span>
          <div>
            <b>{currentUser.name}</b>
            <small>{currentUser.role}</small>
          </div>
          <button onClick={onLogout}><LogOut size={17}/></button>
        </div>
      </aside>

      <main className="employee-main">
        <header className="employee-header">
          <div>
            <span>{workspaceTitle}</span>
            <h1>{pageTitle}</h1>
          </div>
          <div>
            <button className="bell" onClick={()=>setNotifications(true)}><Bell/><i/></button>
            <button className="employee-avatar" style={{ background: currentUser.tint }}>{currentUser.avatar}</button>
          </div>
        </header>

        <div className="employee-content">
          {adminMode === 'admin_ops' ? (
            <>
              {active === 'Overview' && <AdminOverview />}
              {active === 'Costs' && <AdminCostManagement />}
              {active === 'DailyRev' && <AdminDailyRevenue />}
              {active === 'MonthlyRev' && <AdminMonthlyRevenue />}
              {active === 'Earnings' && <AdminEmployeeEarnings />}
              {active === 'Users' && <AdminUserManagement />}
              {active === 'Settings' && <AdminSystemSettings />}
              {active === 'Analytics' && <AdminAnalyticsHub />}
              {active === 'Audit' && <AdminAuditTrail />}
              {active === 'Reports' && <AdminReportsWorkspace currentUser={currentUser} />}
            </>
          ) : adminMode === 'qc' ? (
            <QAModule currentUser={currentUser} />
          ) : adminMode === 'hr' ? (
            <>
              {active === 'HR_Overview' && <HRDashboardModule />}
              {active === 'HR_Onboarding' && <HROnboardingModule />}
              {active === 'HR_Verification' && <HRVerificationModule />}
              {active === 'HR_Leaves' && <HRLeavesModule />}
              {active === 'HR_Grievances' && <HRGrievancesModule />}
              {active === 'HR_Payroll' && <HRPayrollModule />}
              {active === 'HR_Directory' && <HRDirectoryModule />}
              {active === 'HR_Reports' && <HRReportsModule />}
            </>
          ) : adminMode === 'pm' ? (
            <>
              {active === 'PM_Overview' && <PMDashboardModule currentUser={currentUser} />}
              {active === 'PM_Projects' && <PMProjectsModule currentUser={currentUser} />}
              {active === 'PM_Assignments' && <PMAssignmentsModule currentUser={currentUser} />}
              {active === 'PM_Reports' && <PMReportsModule currentUser={currentUser} />}
              {active === 'PM_AuditLogs' && <PMAuditLogsModule />}
            </>
          ) : (
            <>
              {active === 'My_Overview' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                  <section className="employee-hero">
                    <div><span>FRIDAY, 19 JUNE</span><h2>Here’s your month at a glance.</h2><p>Admin Operations are executing efficiently.</p></div>
                    <div className="hero-score"><span>Efficiency score</span><strong>98<small>%</small></strong><em><ArrowUpRight/> Top Level</em></div>
                  </section>
                  <section className="employee-metrics">
                    <div className="employee-metric card"><span className="violet"><BriefcaseBusiness/></span><div><small>Tasks Reviewed</small><strong>12</strong><p>This month</p></div></div>
                    <div className="employee-metric card"><span className="amber"><Clock3/></span><div><small>Operational Status</small><strong>Healthy</strong><p>Targets met</p></div></div>
                    <div className="employee-metric card"><span className="emerald"><TrendingUp/></span><div><small>Work Output</small><strong>{currentUser.output || 0} units</strong><p>Units completed this month</p></div></div>
                  </section>
                  <section className="employee-grid">
                    <div className="card calendar-card">
                      <div className="employee-card-head"><div><h3>June 2026</h3><p>Your calendar</p></div></div>
                      <DynamicEmployeeCalendar currentUser={currentUser}/>
                    </div>
                  </section>
                </div>
              )}
              {active === 'My_Production' && <ProductionModule currentUser={currentUser} />}
              {active === 'My_Attendance' && <AttendanceModule currentUser={currentUser} />}
              {active === 'My_Grievances' && <GrievancesModule currentUser={currentUser} />}
              {active === 'My_Payslips' && <PayslipsModule currentUser={currentUser} />}
            </>
          )}
        </div>
      </main>
      <NotificationPanel open={notifications} onClose={()=>setNotifications(false)} employee={currentUser.name}/>
    </div>
  );
}

const demoAttendance = {
  1:'present',2:'present',3:'present',4:'present',5:'leave',6:'off',7:'off',8:'present',9:'present',10:'present',11:'half',12:'present',13:'off',14:'off',15:'present',16:'present',17:'present',18:'present',19:'present',22:'event',24:'work'
};


function Registration({ onComplete, onLogout }) {
  const [form,setForm]=useState({name:'',father:'',mother:'',address:'',dob:'',phone:'',email:'',role:'',subject:'',qualification:'',add1:'',add2:'',add3:''});
  const [files,setFiles]=useState({}); const [errors,setErrors]=useState({});
  const set=(key,value)=>setForm({...form,[key]:value});
  const validate=()=>{const req=['name','father','mother','address','dob','phone','email','role','subject','qualification'];const next={};req.forEach(k=>{if(!form[k].trim())next[k]='Required'});if(form.phone&&!/^\d{10}$/.test(form.phone))next.phone='Enter a 10-digit number';requiredDocs.forEach(d=>{if(!files[d])next[d]='Required'});setErrors(next);return !Object.keys(next).length};
  const submit=e=>{e.preventDefault();if(validate()&&IS_DEV_MOCK_MODE){setProfileComplete(true);onComplete()}}
  const upload=(label,file)=>{if(file&&file.size>5*1024*1024){setErrors({...errors,[label]:'Maximum file size is 5 MB'});return}setFiles({...files,[label]:file});setErrors({...errors,[label]:''})};
  return <div className="onboard-shell"><header className="onboard-header"><div className="onboard-brand"><div className="brand-mark"><TrendingUp/></div><b>Vidyaatech</b></div><div className="setup-progress"><i className="done"><CheckCircle2/></i><span/><i className="active">2</i><span/><i>3</i><div><small>Account</small><small>Profile details</small><small>Verification</small></div></div><button className="signout" onClick={onLogout}><LogOut size={16}/> Sign out</button></header><main className="onboard-main"><div className="onboard-intro"><span>FIRST-TIME SETUP</span><h1>Complete your employee profile</h1><p>This information helps us personalize your workspace and maintain accurate employee records. All required fields are marked with an asterisk.</p></div><form className="registration-form" onSubmit={submit}>
    <FormSection icon={UserRound} title="Personal information" text="Your basic identity and contact details"><div className="form-grid"><Field label="Full name" id="name" value={form.name} set={set} error={errors.name}/><Field label="Father's name" id="father" value={form.father} set={set} error={errors.father}/><Field label="Mother's name" id="mother" value={form.mother} set={set} error={errors.mother}/><Field label="Date of birth" id="dob" type="date" value={form.dob} set={set} error={errors.dob}/><Field label="Contact number" id="phone" value={form.phone} set={set} error={errors.phone} placeholder="10-digit mobile number"/><Field label="Email address" id="email" type="email" value={form.email} set={set} error={errors.email}/><Field label="Complete address" id="address" value={form.address} set={set} error={errors.address} area full/></div></FormSection>
    <FormSection icon={BriefcaseBusiness} title="Professional information" text="Your role, subject expertise and qualifications"><div className="form-grid"><SelectField label="Employee role" id="role" value={form.role} set={set} error={errors.role} options={['Associate','Senior Associate','Quality Analyst','Team Lead','Project Manager']}/><Field label="Subject / specialization" id="subject" value={form.subject} set={set} error={errors.subject}/><Field label="Highest qualification" id="qualification" value={form.qualification} set={set} error={errors.qualification}/><Field label="Additional qualification 1" id="add1" value={form.add1} set={set} optional/><Field label="Additional qualification 2" id="add2" value={form.add2} set={set} optional/><Field label="Additional qualification 3" id="add3" value={form.add3} set={set} optional/></div></FormSection>
    <FormSection icon={UploadCloud} title="Supporting documents" text="Upload clear PDF, DOC, JPG or PNG files up to 5 MB each"><div className="uploads">{[...requiredDocs,'Experience certificates','Other supporting documents'].map(label=><UploadBox key={label} label={label} required={requiredDocs.includes(label)} file={files[label]} error={errors[label]} onFile={f=>upload(label,f)} onRemove={()=>setFiles({...files,[label]:null})}/>)}</div></FormSection>
    {Object.keys(errors).some(k=>errors[k])&&<div className="form-alert"><CircleAlert size={18}/><div><b>Your profile isn’t ready to submit yet.</b><span>Please complete the highlighted fields and required documents.</span></div></div>}<div className="form-submit"><p>By submitting, you confirm that the information provided is accurate.</p><button className="primary submit-profile"><ShieldCheck size={18}/> Submit profile for verification</button></div></form></main></div>
}

function FormSection({icon:Icon,title,text,children}){return <section className="form-section card"><div className="form-section-head"><span><Icon size={20}/></span><div><h2>{title}</h2><p>{text}</p></div></div>{children}</section>}
function Field({label,id,value,set,error,type='text',placeholder='',area,full,optional}){const Tag=area?'textarea':'input';return <label className={`field ${full?'full':''} ${error?'invalid':''}`}><span>{label} {!optional&&<em>*</em>}{optional&&<small>Optional</small>}</span><Tag type={type} value={value} placeholder={placeholder} onChange={e=>set(id,e.target.value)}/>{error&&<b>{error}</b>}</label>}
function SelectField({label,id,value,set,error,options}){return <label className={`field ${error?'invalid':''}`}><span>{label} <em>*</em></span><select value={value} onChange={e=>set(id,e.target.value)}><option value="">Select a role</option>{options.map(o=><option key={o}>{o}</option>)}</select>{error&&<b>{error}</b>}</label>}
function UploadBox({label,required,file,error,onFile,onRemove}){return <div className={`upload-box ${file?'has-file':''} ${error?'invalid':''}`}>{file?<><div className="file-icon"><FileText size={20}/></div><div><b>{file.name}</b><span>{(file.size/1024).toFixed(0)} KB · Ready</span></div><button type="button" onClick={onRemove}><Trash2 size={17}/></button></>:<><UploadCloud size={22}/><div><b>{label} {required&&<em>*</em>}</b><span>Click to browse or drop a file</span></div><input type="file" accept=".pdf,.doc,.docx,.jpg,.jpeg,.png" onChange={e=>onFile(e.target.files[0])}/></>}{error&&<small className="upload-error">{error}</small>}</div>}

function EmployeeCalendar(){const blanks=1;return <div className="employee-calendar"><div className="weekdays">{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=><span key={d}>{d}</span>)}</div><div className="days">{Array.from({length:blanks}).map((_,i)=><i key={'b'+i}/>)}{Array.from({length:30},(_,i)=>i+1).map(day=><div key={day} className={`${day===19?'today':''} ${demoAttendance[day]||''}`}><b>{day}</b>{demoAttendance[day]&&<span>{demoAttendance[day]==='present'?'P':demoAttendance[day]==='leave'?'L':demoAttendance[day]==='half'?'½':demoAttendance[day]==='event'?'Event':demoAttendance[day]==='work'?'Work':'Off'}</span>}</div>)}</div></div>}

const assignedProjects = [
  {id:'atlas',name:'Atlas Data Labelling',sub:'Product Attribute Annotation',target:450,unit:'items'},
  {id:'nimbus',name:'Nimbus Validation',sub:'Quality Review – Batch B',target:400,unit:'records'}
];
const initialProduction = [
  {date:'2026-06-19',project:'Atlas Data Labelling',sub:'Product Attribute Annotation',production:432,target:450},
  {date:'2026-06-18',project:'Atlas Data Labelling',sub:'Product Attribute Annotation',production:468,target:450},
  {date:'2026-06-17',project:'Nimbus Validation',sub:'Quality Review – Batch B',production:405,target:400},
  {date:'2026-06-16',project:'Atlas Data Labelling',sub:'Product Attribute Annotation',production:420,target:450},
  {date:'2026-06-15',project:'Atlas Data Labelling',sub:'Product Attribute Annotation',production:0,target:450,noEntry:true},
  {date:'2026-06-12',project:'Nimbus Validation',sub:'Quality Review – Batch B',production:392,target:400},
  {date:'2026-06-11',project:'Atlas Data Labelling',sub:'Product Attribute Annotation',production:451,target:450},
  {date:'2026-06-10',project:'Atlas Data Labelling',sub:'Product Attribute Annotation',production:438,target:450}
];

function ProductionModule({ currentUser }) {
  const now = new Date(); const today = `${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;

  const [assignments, setAssignments] = useState([]);
  const [records, setRecords] = useState([]);
  const [review, setReview] = useState(null);
  const [projectId, setProjectId] = useState('');
  const [quantity, setQuantity] = useState('');
  const [month, setMonth] = useState(today.slice(0, 7));
  const [filterProject, setFilterProject] = useState('all');
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true); setError('');
    Promise.all([
      api.get('/api/v1/production/my-assignments'),
      api.get('/api/v1/production/my-records')
    ]).then(([assRes, recRes]) => {
      if (!active) return;
      const as = (assRes && assRes.data) || [];
      const rs = (recRes && recRes.data) || [];
      setAssignments(as);
      setRecords(rs);
      const todayRec = rs.find(r => r.productionDate === today);
      setReview(todayRec || null);
      if (as.length) setProjectId(String(as[0].assignmentId || as[0].id || ''));
      setLoading(false);
    }).catch((err) => {
      if (!active) return;
      setError(err.message || 'Failed to load production data.');
      setLoading(false);
    });
    return () => { active = false; };
  }, [today]);

  const selected = assignments.find(a => String(a.assignmentId || a.id) === String(projectId)) || assignments[0] || {};
  const unit = selected.unitCode || selected.unit || '';
  const target = selected.target ? String(selected.target) : '';

  useEffect(() => {
    if (assignments.length && !projectId) {
      setProjectId(String(assignments[0].assignmentId || assignments[0].id || ''));
    }
  }, [assignments, projectId]);

  const save = async (e) => {
    e.preventDefault();
    if (review && review.status === 'Approved') return;
    const qty = Number(quantity);
    if (!Number.isFinite(qty) || qty < 0) { setMessage('Enter a valid production quantity.'); return; }
    if (!selected.assignmentId && !selected.id) { setMessage('No active assignment available.'); return; }

    try {
      setLoading(true);
      const assignmentId = selected.assignmentId || selected.id;
      await api.post('/api/v1/production/', {
        productionDate: today,
        assignmentId,
        quantity: String(qty),
        unitCode: unit,
        employeeRemarks: ''
      });
      const recRes = await api.get('/api/v1/production/my-records');
      const rs = (recRes && recRes.data) || [];
      setRecords(rs);
      const todayRec = rs.find(r => r.productionDate === today);
      setReview(todayRec || null);
      setMessage(review ? 'Corrected production resubmitted for QC review.' : 'Today’s production has been saved successfully.');
      setTimeout(() => setMessage(''), 3000);
    } catch (err) {
      setError(err.message || 'Failed to save production record.');
    } finally {
      setLoading(false);
    }
  };

  const filtered = records.filter(r => r.productionDate.startsWith(month) && (filterProject === 'all' || r.project === filterProject)).sort((a, b) => b.productionDate.localeCompare(a.productionDate));
  const totals = filtered.reduce((a, r) => ({
    production: a.production + Number(r.productionQuantity || 0),
    target: a.target + Number(r.targetQuantity || 0),
    lag: a.lag + Math.max(0, Number(r.targetQuantity || 0) - Number(r.productionQuantity || 0))
  }), { production: 0, target: 0, lag: 0 });
  const achievement = totals.target ? Math.round(totals.production / totals.target * 1000) / 10 : 0;
  const todayReview = review;
  return <div className="production-page"><div className="employee-page-title"><div><span>DAILY WORK LOG</span><h1>Production</h1><p>Record today's output and review your monthly performance.</p></div><div className="policy-chip"><LockKeyhole size={15}/><div><b>Today-only entries</b><small>Historical records are read-only</small></div></div></div>
    {loading && <div className="ems-loading" role="status">Loading production data&hellip;</div>}
    {error && <div className="ems-alert error" role="alert">{error}</div>}
    {!loading && (
    <section className="production-layout"><form className="card production-form" onSubmit={save}><div className="employee-card-head"><div><h3>{todayReview?.status === 'Approved' ? 'Production approved' : todayReview?.status === 'Rejected' ? 'Correct and resubmit production' : todayReview ? 'Update today&rsquo;s production' : 'Add today&rsquo;s production'}</h3><p>{todayReview?.status === 'Approved' ? 'This record is locked and included in payroll.' : 'All fields are required'}</p></div><span className="form-date-badge"><CalendarCheck size={15}/> {now.toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'})}</span></div>{todayReview?.status === 'Rejected' && <div className="review-feedback rejected"><CircleAlert/><div><b>QC rejected this entry</b><span>{todayReview.comments}</span></div></div>}{todayReview?.status === 'Approved' && <div className="review-feedback approved"><ShieldCheck/><div><b>Approved by {todayReview.reviewer || 'Quality Control'}</b><span>No further changes can be made to this record.</span></div></div>}
      <div className="production-fields"><label className="field"><span>Production date <em>*</em></span><input type="date" value={today} min={today} max={today} readOnly/><small className="locked-help"><LockKeyhole size={11}/> Entries are accepted only for today</small></label><label className="field"><span>Assigned project <em>*</em></span><select value={projectId} onChange={e => setProjectId(e.target.value)} disabled={todayReview?.status === 'Approved'}>{assignments.map(a => <option value={String(a.assignmentId || a.id)} key={String(a.assignmentId || a.id)}>{a.projectName || a.project || a.name || 'Assignment'}</option>)}</select></label><label className="field"><span>Sub-project</span><input value={selected.subProjectName || selected.sub || ''} readOnly/><small className="locked-help">Set automatically from your assignment</small></label><label className="field"><span>Production quantity <em>*</em></span><div className="quantity-field"><input type="number" min="0" step="1" placeholder="Enter completed quantity" value={quantity} onChange={e => setQuantity(e.target.value)} disabled={todayReview?.status === 'Approved'}/><b>{unit}</b></div></label>
      <div className="target-hint"><Target size={17}/><div><span>Your daily target</span><b>{target} {unit}</b></div><em>{quantity !== '' ? `${Math.min(Math.round(Number(quantity) / (Number(target) || 1) * 100), 999)}% achieved` : 'Target assigned'}</em></div>{message && <div className={message.startsWith('Enter') ? 'production-message error' : 'production-message'}>{message.startsWith('Enter') ? <CircleAlert size={16}/> : <CheckCircle2 size={16}/>} {message}</div>}{todayReview?.status !== 'Approved' && <button className="primary production-submit"><CheckCircle2 size={17}/>{todayReview?.status === 'Rejected' ? 'Resubmit for review' : todayReview ? 'Update today&rsquo;s entry' : 'Submit production'}</button>}</form>
      <aside className="card lag-explainer"><span className="lag-icon"><Clock3/></span><h3>How lag is calculated</h3><p>If your production is below the assigned target, the difference becomes pending lag.</p><div><span>Daily target</span><b>{target}</b></div><div><span>Today&rsquo;s output</span><b>{Number(quantity) || 0}</b></div><div className="lag-result"><span>Estimated lag</span><b>{Math.max(0, Number(target) - (Number(quantity) || 0))} units</b></div><small>Lag is carried forward into monthly reporting and may affect payroll according to company policy.</small></aside></section>
    )}
    {!loading && (
    <>
    <section className="production-totals"><div className="card"><span className="purple"><BarChart3/></span><div><small>Total production</small><b>{totals.production.toLocaleString()}</b><em>units this month</em></div></div><div className="card"><span className="blue"><Target/></span><div><small>Total target</small><b>{totals.target.toLocaleString()}</b><em>assigned units</em></div></div><div className="card"><span className="orange"><Clock3/></span><div><small>Total lag</small><b>{totals.lag.toLocaleString()}</b><em>pending units</em></div></div><div className="card"><span className="green"><TrendingUp/></span><div><small>Achievement</small><b>{achievement}%</b><em>of monthly target</em></div></div></section>
    <section className="card production-history"><div className="history-head"><div><h3>Monthly production history</h3><p>Your submitted records and daily target status</p></div><div className="history-filters"><label><CalendarDays size={15}/><input type="month" value={month} onChange={e => setMonth(e.target.value)}/></label><label><FolderKanban size={15}/><select value={filterProject} onChange={e => setFilterProject(e.target.value)}><option value="all">All projects</option>{assignments.map(a => <option key={String(a.assignmentId || a.id)}>{a.projectName || a.project || a.name || 'Assignment'}</option>)}</select></label><button><Download size={15}/> Export</button></div></div><div className="table-scroll"><table className="production-table"><thead><tr><th>Date</th><th>Project</th><th>Sub-project</th><th>Production</th><th>Daily target</th><th>Status</th><th>Lag</th><th></th></tr></thead><tbody>{filtered.map(r => { const lag = Math.max(0, Number(r.targetQuantity || 0) - Number(r.productionQuantity || 0)); const status = r.status === 'Approved' ? 'Completed' : r.status === 'Rejected' ? 'Rejected' : r.status === 'Pending' ? 'Pending' : 'Draft'; return <tr key={r.productionDate + r.assignmentId}><td><b>{new Date(r.productionDate + 'T12:00:00').toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'})}</b></td><td><div className="history-project"><span style={{background: (r.projectName || r.project || '').startsWith('Atlas') ? '#7557f6' : '#22a877'}}>{(r.projectName || r.project || '')[0]}</span><b>{r.projectName || r.project || '—'}</b></div></td><td>{r.subProjectName || r.sub || '—'}</td><td className="number-cell"><b>{r.productionQuantity || '—'}</b></td><td className="number-cell">{r.targetQuantity}</td><td><span className={`status-pill ${status.toLowerCase().replace(' ','-')}`}>{status === 'Completed' ? <CheckCircle2/> : status === 'Pending' ? <Clock3/> : <CircleAlert/>}{status}</span></td><td className="number-cell"><b className={lag ? 'lag-number' : 'zero-lag'}>{lag}</b></td><td>{r.productionDate === today && todayReview?.status !== 'Approved' ? <button className="edit-today" title="Today&rsquo;s entry can be edited">Edit</button> : <LockKeyhole size={13} className="row-lock"/>}</td></tr>})}{!filtered.length && <tr><td colSpan="8"><div className="no-records"><FileBarChart/><b>No production records found</b><span>Try another month or project filter.</span></div></td></tr>}</tbody></table></div></section>
    </>
    )}
    </div>;
    }

function AttendanceModule({ currentUser }) {
  const now=new Date();const today=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;
  const [marked,setMarked]=useState(null);const [markedAt,setMarkedAt]=useState(null);const [choice,setChoice]=useState('Present');const [notice,setNotice]=useState('');const [error,setError]=useState('');const [loading,setLoading]=useState(false);
  const [checkInLoading,setCheckInLoading]=useState(false);const [checkOutLoading,setCheckOutLoading]=useState(false);
  const [monthlyRecords,setMonthlyRecords]=useState([]);const [monthlyLoading,setMonthlyLoading]=useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [leaveStart, setLeaveStart] = useState('2026-06-22');
  const [leaveEnd, setLeaveEnd] = useState('2026-06-24');
  const [leaveType, setLeaveType] = useState('Casual');
  const [leaveReason, setLeaveReason] = useState('');
  const [leaveDayFraction, setLeaveDayFraction] = useState('Full');
  const [halfDaySlot, setHalfDaySlot] = useState('First');
  const [leaveMsg, setLeaveMsg] = useState('');

  useEffect(() => {
    let active = true;
    async function loadMonthly() {
      setMonthlyLoading(true);
      try {
        const month = today.slice(0, 7);
        const res = await api.get(`/api/v1/attendance/monthly`, {
          params: { employeeRecordId: currentUser.id, month }
        });
        if (!active) return;
        const records = (res && res.data && res.data.items) || [];
        const todayRec = records.find(r => r.date === today);
        if (todayRec) {
          setMarked(todayRec.status);
          setMarkedAt(todayRec.checkIn);
        }
        setMonthlyRecords(records);
      } catch (e) {
        // Backend may not be running in dev preview; fall back to localStorage (dev mock mode only)
        if (IS_DEV_MOCK_MODE) {
          const storageKey=`vidyaatech-attendance-${currentUser.email}-${today}`;
          setMarked(localStorage.getItem(storageKey));
        }
      } finally {
        if (active) setMonthlyLoading(false);
      }
    }
    loadMonthly();
    return () => { active = false; };
  }, [currentUser.id, today]);

  const checkIn = async () => {
    if (marked) return;
    setCheckInLoading(true);
    try {
      const res = await api.post('/api/v1/attendance/check-in');
      if (res && res.data) {
        setMarked(res.data.status || 'Present');
        setMarkedAt(res.data.checkIn || new Date().toISOString());
        setNotice('Attendance marked successfully.');
      }
    } catch (e) {
      // Fall back to localStorage if backend unavailable (dev mock mode only)
      if (IS_DEV_MOCK_MODE) {
        const storageKey=`vidyaatech-attendance-${currentUser.email}-${today}`;
        localStorage.setItem(storageKey, choice);
        setMarked(choice);
        setMarkedAt(new Date().toISOString());
        setNotice('Attendance marked locally (backend unavailable).');
      }
      setCheckInLoading(false);
    }
  };

  const checkOut = async () => {
    if (!marked) return;
    setCheckOutLoading(true);
    try {
      const res = await api.post('/api/v1/attendance/check-out');
      if (res && res.data) {
        setNotice('Checked out successfully.');
      }
    } catch (e) {
      if (IS_DEV_MOCK_MODE) {
        setNotice('Checked out locally (backend unavailable).');
      }
    } finally {
      setCheckOutLoading(false);
    }
  };

  const base=[['01','Present'],['02','Present'],['03','WFH'],['04','Present'],['05','Leave'],['08','Present'],['09','Present'],['10','Half Day'],['11','Present'],['12','Present'],['15','Present'],['16','WFH'],['17','Present'],['18','Present']];

  const entries = [];
  for (let day = 1; day <= 30; day++) {
    const dStr = `2026-06-${String(day).padStart(2, '0')}`;
    const rec = monthlyRecords.find(r => r.date === dStr);
    if (rec) {
      entries.push([String(day).padStart(2, '0'), rec.status]);
    } else {
      if (IS_DEV_MOCK_MODE) {
        const status = localStorage.getItem(`vidyaatech-attendance-${currentUser.email}-${dStr}`);
        if (status) {
          entries.push([String(day).padStart(2, '0'), status]);
        } else {
          const seedVal = base.find(x => x[0] === String(day).padStart(2, '0'));
          if (seedVal) {
            entries.push(seedVal);
          }
        }
      }
    }
  }

  const counts={Present:0,WFH:0,'Half Day':0,Leave:0,'On Approved Leave':0};
  entries.forEach(x=>counts[x[1]] = (counts[x[1]] || 0) + 1);
  const present=(counts.Present||0)+(counts.WFH||0)+(counts['Half Day']||0)*.5 + (counts['On Approved Leave']||0) + (counts['Leave']||0);
  const working=19;const absent=Math.max(0,working-entries.length);const pct=Math.round(present/working*1000)/10;
  const options=[['Present',CheckCircle2,'I am working from the office'],['Work From Home',Home,'I am working remotely today'],['Half Day',Clock3,'I am working a partial day'],['Leave',Palmtree,'Available only with approved leave']];

  const requestLeaveSubmit = async (e) => {
    e.preventDefault();
    if (!leaveReason.trim()) { setError('Please provide a reason for your leave.'); return; }
    setLoading(true); setError('');
    try {
      const res = await api.post('/api/v1/leave/apply', {
        startDate: leaveStart,
        endDate: leaveEnd,
        type: leaveType,
        reason: leaveReason.trim(),
        dayFraction: leaveDayFraction,
        halfDaySlot: leaveDayFraction === 'Half' ? halfDaySlot : 'Full'
      });
      if (!active) return;
      const created = res && res.data ? res.data : res;
      setLeaveMsg('Leave request submitted to HR for approval.');
      setLeaveOpen(false);
      setLeaveReason('');
      setTimeout(() => setLeaveMsg(''), 4000);
      await loadMonthly();
    } catch (err) {
      if (!active) return;
      setError(err.message || 'Failed to submit leave request.');
      setLoading(false);
    } finally {
      setLoading(false);
    }
  };

  const [leaveLoading, setLeaveLoading] = useState(false);

  return <div className="module-page"><div className="employee-page-title"><div><span>DAILY ATTENDANCE</span><h1>Attendance</h1><p>Mark today’s status and review your monthly attendance.</p></div><div className="policy-chip"><CalendarCheck/><div><b>{now.toLocaleDateString('en-IN',{weekday:'long',day:'2-digit',month:'short'})}</b><small>Current date only</small></div></div></div>
    {leaveMsg && <div className="module-success"><CheckCircle2/><span>{leaveMsg}</span></div>}
    {marked ? <div className="attendance-confirm"><span><CheckCircle2/></span><div><small>TODAY'S STATUS</small><h2>{marked}</h2><p>Recorded on {markedAt ? new Date(markedAt).toLocaleDateString('en-IN',{day:'2-digit',month:'long',year:'numeric'}) : now.toLocaleDateString('en-IN',{day:'2-digit',month:'long',year:'numeric'})} at {markedAt ? new Date(markedAt).toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'}) : new Date().toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'})}</p></div><LockKeyhole/></div> : <><div className="attendance-options">{options.map(([name,Icon,text])=><button key={name} className={choice===name?'selected':''} onClick={()=>setChoice(name)} disabled={name==='Leave' || marked}><span><Icon/></span><div><b>{name}</b><small>{text}</small></div>{name==='Leave'?<em>Approval required</em>:<i/>}</button>)}</div><div className="today-lock"><LockKeyhole/><span>Attendance date</span><b>{now.toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'})}</b></div><div style={{ display: 'flex', gap: '8px' }}>{marked ? <button className="primary mark-attendance" onClick={checkOut} disabled={checkOutLoading}><Clock3/> Check Out{checkOutLoading && '…'}</button> : <button className="primary mark-attendance" onClick={checkIn} disabled={checkInLoading}><CalendarCheck/> Check In{checkInLoading && '…'}</button>}</div></>}{notice&&<div className="production-message"><CheckCircle2/>{notice}</div>}</div>
      <aside className="card attendance-rules"><span><ShieldCheck/></span><h3>Attendance policy</h3><ul><li>Mark attendance once each working day.</li><li>Past and future dates cannot be selected.</li><li>Approved leave appears automatically.</li><li>Contact HR if a correction is needed.</li></ul><button onClick={() => setLeaveOpen(true)}><CalendarClock size={13}/> Request leave from HR</button></aside></section>
    <section className="attendance-summary"><SummaryTile icon={CheckCircle2} tone="green" label="Present days" value={(counts.Present||0)+(counts.WFH||0)} note={`${counts.WFH||0} work from home`}/><SummaryTile icon={CircleAlert} tone="red" label="Absent days" value={absent} note="Unmarked working days"/><SummaryTile icon={Palmtree} tone="orange" label="Leave days" value={(counts.Leave||0)+(counts['On Approved Leave']||0)} note="Approved leave"/><SummaryTile icon={CalendarDays} tone="blue" label="Working days" value={working} note="June 2026"/><SummaryTile icon={TrendingUp} tone="purple" label="Attendance" value={`${pct}%`} note="Monthly percentage"/></section>
    <section className="card attendance-log"><div className="history-head"><div><h3>June attendance log</h3><p>Your daily status for the current month</p></div><label className="month-filter"><CalendarDays/><input type="month" value="2026-06" readOnly/></label></div><div className="attendance-log-grid">{entries.slice().reverse().map(([day,status])=><div key={day+status}><span>{day}<small>Jun</small></span><div><b>{status}</b><small>{status==='WFH'?'Remote attendance':status==='Half Day'?'Partial working day':status==='Leave'||status==='On Approved Leave'?'Approved leave':'Office attendance'}</small></div><em className={status.toLowerCase().replaceAll(' ','-')}>{status}</em></div>)}</div></section>
    
    {leaveOpen && (
      <div className="modal-backdrop">
        <form className="grievance-modal" onSubmit={requestLeaveSubmit}>
          <div className="modal-title">
            <div>
              <span><CalendarClock/></span>
              <div>
                <h2>Apply for Leave</h2>
                <p>Submit a request to HR Manager</p>
              </div>
            </div>
            <button type="button" onClick={() => setLeaveOpen(false)}><X/></button>
          </div>
          <div className="modal-body">
            <div className="form-grid">
              <label className="field">
                <span>Start Date *</span>
                <input type="date" value={leaveStart} onChange={e => setLeaveStart(e.target.value)} required />
              </label>
              <label className="field">
                <span>End Date *</span>
                <input type="date" value={leaveEnd} onChange={e => setLeaveEnd(e.target.value)} required />
              </label>
              <label className="field full">
                <span>Leave Type *</span>
                <select value={leaveType} onChange={e => setLeaveType(e.target.value)}>
                  {['Casual', 'Medical', 'Privilege', 'Unpaid'].map(t => (
                    <option key={t} value={t}>{t} Leave</option>
                  ))}
                </select>
              </label>
              <label className="field full">
                <span>Reason for Leave *</span>
                <textarea value={leaveReason} onChange={e => setLeaveReason(e.target.value)} required placeholder="Provide detail reason for the leave..." style={{ height: '70px' }} />
              </label>
              <label className="field full">
                <span>Day Fraction *</span>
                <select value={leaveDayFraction} onChange={e => setLeaveDayFraction(e.target.value)} required>
                  <option value="Full">Full day</option>
                  <option value="Half">Half day</option>
                </select>
              </label>
              {leaveDayFraction === 'Half' && (
                <label className="field full">
                  <span>Half-day Slot *</span>
                  <select value={halfDaySlot} onChange={e => setHalfDaySlot(e.target.value)} required>
                    <option value="First">First half (morning)</option>
                    <option value="Second">Second half (afternoon)</option>
                  </select>
                </label>
              )}
            </div>
          </div>
          <div className="modal-actions">
            <button type="button" onClick={() => setLeaveOpen(false)}>Cancel</button>
            <button type="submit" className="primary"><Send size={15}/> Submit Request</button>
          </div>
        </form>
      </div>
    )}
  </div>
function HRAttendanceAdminModule() {
  // Role guard: only HR can view cross-employee attendance
  const emps = getEmployees();
  const todayStr = new Date().toISOString().slice(0, 10);

  const attendanceSummary = emps.map(e => {
    let present = 0, wfh = 0, half = 0, leave = 0, absent = 0, markedDays = 0;
    for (let day = 1; day <= 30; day++) {
      const dStr = `2026-06-${String(day).padStart(2, '0')}`;
      let status = null;
      if (IS_DEV_MOCK_MODE) {
        status = localStorage.getItem(`vidyaatech-attendance-${e.email}-${dStr}`);
      }
      if (status) {
        markedDays++;
        if (status === 'Present') present++;
        else if (status === 'WFH') wfh++;
        else if (status === 'Half Day') half++;
        else if (status === 'Leave' || status === 'On Approved Leave') leave++;
      } else {
        absent++;
      }
    }
    const pct = markedDays > 0 ? Math.round(((present + wfh + half * 0.5 + leave) / markedDays) * 1000) / 10 : 0;
    return { ...e, present, wfh, half, leave, absent, markedDays, pct };
  });

  return (
    <div className="module-page">
      <div className="employee-page-title">
        <div>
          <span>HR ATTENDANCE ADMINISTRATION</span>
          <h1>Workforce Attendance</h1>
          <p>Review and administer attendance records for all employees across Vidyaatech.</p>
        </div>
      </div>

      <section className="metrics" style={{ gridTemplateColumns: 'repeat(4, 1fr)', marginBottom: '20px' }}>
        <SummaryTile icon={Users} tone="purple" label="Total Employees" value={emps.length} note="Across all departments"/>
        <SummaryTile icon={CheckCircle2} tone="green" label="Marked Today" value={attendanceSummary.filter(a => a.markedDays > 0).length} note="Employees with June records"/>
        <SummaryTile icon={CalendarDays} tone="blue" label="Avg Attendance" value={`${Math.round(attendanceSummary.reduce((s, a) => s + a.pct, 0) / Math.max(emps.length, 1))}%`} note="Monthly average"/>
        <SummaryTile icon={CircleAlert} tone="red" label="Absent Today" value={attendanceSummary.reduce((s, a) => s + a.absent, 0)} note="Unmarked working days"/>
      </section>

      <div className="card" style={{ padding: '20px' }}>
        <div className="history-head">
          <div>
            <h3>Employee Attendance Register — June 2026</h3>
            <p>Cross-employee attendance records for HR administration.</p>
          </div>
        </div>
        <div className="table-scroll" style={{ marginTop: '15px' }}>
          <table className="production-table">
            <thead>
              <tr>
                <th scope="col">Employee</th>
                <th scope="col">Role</th>
                <th scope="col" className="number-cell">Department</th>
                <th scope="col" className="number-cell">Present</th>
                <th scope="col" className="number-cell">WFH</th>
                <th scope="col" className="number-cell">Half Day</th>
                <th scope="col" className="number-cell">Leave</th>
                <th scope="col" className="number-cell">Absent</th>
                <th scope="col" className="number-cell">Attendance %</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {attendanceSummary.map(a => (
                <tr key={a.email}>
                  <td>
                    <div className="person">
                      <span style={{ background: a.tint }}>{a.avatar}</span>
                      <div><b>{a.name}</b><small>{a.email}</small></div>
                    </div>
                  </td>
                  <td>{a.role}</td>
                  <td className="number-cell">{a.department}</td>
                  <td className="number-cell">{a.present}</td>
                  <td className="number-cell">{a.wfh}</td>
                  <td className="number-cell">{a.half}</td>
                  <td className="number-cell">{a.leave}</td>
                  <td className="number-cell">{a.absent}</td>
                  <td className="number-cell"><b>{a.pct}%</b></td>
                  <td>
                    <span className={`status-pill ${a.pct >= 80 ? 'green' : a.pct >= 50 ? 'amber' : 'red'}`} role="status" aria-label={a.pct >= 80 ? 'Good attendance' : a.pct >= 50 ? 'Needs attention' : 'Poor attendance'}>
                      {a.pct >= 80 ? <CheckCircle2 size={11} /> : a.pct >= 50 ? <Clock3 size={11} /> : <CircleAlert size={11} />}
                      {a.pct >= 80 ? 'Good' : a.pct >= 50 ? 'Needs Attention' : 'Poor'}
                    </span>
                  </td>
                </tr>
              ))}
              {!attendanceSummary.length && (
                <tr>
                  <td colSpan="10" style={{ textAlign: 'center', padding: '20px', color: '#aaa' }}>
                    No employee attendance records found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
function SummaryTile({icon:Icon,tone,label,value,note}){return <div className="card"><span className={tone}><Icon/></span><div><small>{label}</small><b>{value}</b><em>{note}</em></div></div>}

const seedGrievances=[{id:'GRV-1042',subject:'May payslip deduction clarification',category:'Payroll',description:'Requesting clarification on the professional tax deduction.',date:'12 Jun 2026',status:'In Progress',reply:'HR Payroll is reviewing the salary statement.',employee:'EMP-001'},{id:'GRV-0984',subject:'VPN access during WFH',category:'IT Support',description:'Unable to connect to the project VPN from home.',date:'27 May 2026',status:'Resolved',reply:'VPN profile was reset and access restored.',employee:'EMP-001'}];

function GrievancesModule({ currentUser }) {
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ subject: '', category: '', description: '', file: null });
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  const [filter, setFilter] = useState('All');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    api.get('/api/v1/grievances', { params: { employeeRecordId: currentUser.id } })
      .then((res) => {
        if (!active) return;
        const items = (res && res.data && res.data.items) || [];
        setItems(Array.isArray(items) ? items : (items.items || items.records || []));
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        if (IS_DEV_MOCK_MODE) {
          try {
            const stored = JSON.parse(localStorage.getItem('vidyaatech-grievances')) || seedGrievances;
            setItems(stored.filter(i => i.employee === currentUser.name || !i.employee));
          } catch { setItems(seedGrievances.filter(i => i.employee === currentUser.name || !i.employee)); }
        }
        setLoading(false);
      });
    return () => { active = false; };
  }, [currentUser.id]);

  const shown = items.filter(i => (filter === 'All' || i.status === filter) && (i.employee === currentUser.name || !i.employee));
  const submit = async (e) => {
    e.preventDefault();
    if (!form.subject.trim() || !form.category || form.description.trim().length < 10) {
      setError('Complete the subject, category and a description of at least 10 characters.');
      return;
    }
    setLoading(true);
    try {
      await api.post('/api/v1/grievances', {
        subject: form.subject.trim(),
        description: form.description.trim(),
      });
      if (!active) return;
      setForm({ subject: '', category: '', description: '', file: null });
      setOpen(false);
      setSent(true);
      setTimeout(() => setSent(false), 3500);
    } catch (err) {
      if (IS_DEV_MOCK_MODE) {
        // Fall back to localStorage (dev mock mode only)
        const next = {
          id: 'GRV-' + String(1050 + items.length).padStart(4, '0'),
          employee: currentUser.name,
          subject: form.subject,
          category: form.category,
          description: form.description,
          date: new Date().toISOString().slice(0, 10),
          status: 'Pending',
          attachment: form.file?.name,
          reply: 'Awaiting review by the HR team.',
          history: [{ sender: currentUser.name, message: form.description, timestamp: new Date().toLocaleDateString('en-IN') }],
        };
        const updated = [next, ...items];
        setItems(updated);
        localStorage.setItem('vidyaatech-grievances', JSON.stringify(updated));
      }
      setForm({ subject: '', category: '', description: '', file: null });
      setOpen(false);
      setSent(true);
      setTimeout(() => setSent(false), 3500);
    } finally {
      setLoading(false);
    }
  };
  return <div className="module-page"><div className="employee-page-title"><div><span>EMPLOYEE SUPPORT</span><h1>Grievances</h1><p>Raise workplace concerns securely and track HR responses.</p></div><button className="primary" onClick={()=>setOpen(true)}><Plus/> New grievance</button></div>{sent&&<div className="module-success"><CheckCircle2/><div><b>Grievance submitted to HR</b><span>You’ll receive a notification when its status changes.</span></div></div>}
    <section className="grievance-stats"><SummaryTile icon={MessageSquareWarning} tone="purple" label="Total raised" value={shown.length} note="Your submissions"/><SummaryTile icon={Clock3} tone="orange" label="Open / in progress" value={shown.filter(i=>['Open','In Progress'].includes(i.status)).length} note="Awaiting HR action"/><SummaryTile icon={CheckCircle2} tone="green" label="Resolved" value={shown.filter(i=>['Resolved','Closed'].includes(i.status)).length} note="Completed cases"/></section>
    <section className="card grievance-list"><div className="history-head"><div><h3>My grievances</h3><p>Only you and authorized HR staff can view these records.</p></div><div className="status-filters">{['All','Open','In Progress','Resolved','Closed'].map(x=><button className={filter===x?'active':''} onClick={()=>setFilter(x)} key={x}>{x}</button>)}</div></div><div className="grievance-items">{shown.map(item=><article key={item.id}><div className="grievance-main"><div className="ticket-icon"><MessageSquareWarning/></div><div><div className="ticket-meta"><span>{item.id}</span><em>{item.category}</em><small>{item.date}</small></div><h3>{item.subject}</h3><p>{item.description}</p>{item.attachment&&<span className="attachment-chip"><Paperclip/>{item.attachment}</span>}</div></div><div className="ticket-side"><span className={`ticket-status ${item.status.toLowerCase().replace(' ','-')}`}>{item.status}</span><div><small>Latest HR update</small><p>{item.reply}</p></div><button>View conversation <ChevronRight/></button></div></article>)}{!shown.length&&<div className="no-records"><MessageSquareWarning/><b>No matching grievances</b><span>Your submitted concerns will appear here.</span></div>}</div></section>
    {open&&<div className="modal-backdrop"><form className="grievance-modal" onSubmit={submit}><div className="modal-title"><div><span><MessageSquareWarning/></span><div><h2>Raise a grievance</h2><p>Your submission goes directly to the HR team.</p></div></div><button type="button" onClick={()=>setOpen(false)}><X/></button></div><div className="modal-body"><label className="field"><span>Subject <em>*</em></span><input value={form.subject} onChange={e=>setForm({...form,subject:e.target.value})} placeholder="Briefly summarize your concern"/></label><label className="field"><span>Category <em>*</em></span><select value={form.category} onChange={e=>setForm({...form,category:e.target.value})}><option value="">Select a category</option>{['Payroll','Attendance','Leave','IT Support','Workplace Issue','Management','Others'].map(x=><option key={x}>{x}</option>)}</select></label><label className="field"><span>Description <em>*</em></span><textarea value={form.description} onChange={e=>setForm({...form,description:e.target.value})} placeholder="Describe the issue and any relevant dates or context"/></label><label className="grievance-upload"><Paperclip/><div><b>{form.file?.name||'Add an optional attachment'}</b><span>PDF, DOC, JPG or PNG · Up to 5 MB</span></div><input type="file" accept=".pdf,.doc,.docx,.jpg,.jpeg,.png" onChange={e=>setForm({...form,file:e.target.files[0]})}/></label>{error&&<div className="production-message error"><CircleAlert/>{error}</div>}</div><div className="modal-actions"><button type="button" onClick={()=>setOpen(false)}>Cancel</button><button className="primary"><Send/> Submit to HR</button></div></form></div>}</div>
}

const payslips=[];

function makePayslipPdf(p){const rows=['VIDYAATECH OPERATIONS HUB','MONTHLY SALARY SLIP',`Employee: ${p.employeeName || 'EMP-XXXX'}`,`Employee ID: ${p.employeeId || 'WB-EMP-0142'}`,`Designation: ${p.role || 'Senior Associate'}`,`Department: ${p.department || 'Data Operations'}`,`Pay Period: ${p.period}`,'',`Basic Salary: INR ${p.basic.toLocaleString('en-IN')}`,`Allowances: INR ${p.allowances.toLocaleString('en-IN')}`,`Deductions: INR ${p.deductions.toLocaleString('en-IN')}`,`Target Achievement: ${p.target}`,`Production Lag: ${p.lag} units`,`Net Salary: INR ${p.net.toLocaleString('en-IN')}`,`Salary Credit Date: ${p.credit}`];const esc=s=>s.replace(/[()\\]/g,'\\$&');let content='BT\n/F1 12 Tf\n50 790 Td\n';rows.forEach((r,i)=>{content+=i?'0 -32 Td\n':'';content+=`(${esc(r)}) Tj\n`});content+='ET';const objs=[null,'<< /Type /Catalog /Pages 2 0 R >>','<< /Type /Pages /Kids [3 0 R] /Count 1 >>','<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>',`<< /Length ${content.length} >>\nstream\n${content}\nendstream`,'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>'];let pdf='%PDF-1.4\n',offsets=[0];for(let i=1;i<objs.length;i++){offsets[i]=pdf.length;pdf+=`${i} 0 obj\n${objs[i]}\nendobj\n`}const xref=pdf.length;pdf+=`xref\n0 ${objs.length}\n0000000000 65535 f \n`;for(let i=1;i<objs.length;i++)pdf+=`${String(offsets[i]).padStart(10,'0')} 00000 n \n`;pdf+=`trailer\n<< /Size ${objs.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;const url=URL.createObjectURL(new Blob([pdf],{type:'application/pdf'}));const a=document.createElement('a');a.href=url;a.download=`${(p.employeeName || 'EMP_XXXX').replace(' ','_')}_Payslip_${p.month.replace(' ','_')}.pdf`;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}

function PayslipsModule({ currentUser }) {
  const [query, setQuery] = useState('');
  const [fy, setFy] = useState('All');
  const [payroll, setPayroll] = useState(null);
  const [payrollLoading, setPayrollLoading] = useState(false);
  const [payrollError, setPayrollError] = useState('');
  const [payslips, setPayslips] = useState([]);
  const [payslipsLoading, setPayslipsLoading] = useState(false);
  const [payslipsError, setPayslipsError] = useState('');
  const [downloading, setDownloading] = useState(null);

  // Working days calculation for the current month
  const now = new Date();
  const firstOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const lastOfMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  let scheduledWorkingDays = 0;
  for (let d = new Date(firstOfMonth); d <= lastOfMonth; d.setDate(d.getDate() + 1)) {
    const dayOfWeek = d.getDay();
    if (dayOfWeek !== 0 && dayOfWeek !== 6) scheduledWorkingDays++;
  }

  useEffect(() => {
    let active = true;
    const from = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-01`;
    const to = now.toISOString().slice(0, 10);

    setPayrollLoading(true);
    api.get(`/api/v1/production/payroll`, {
      params: { employeeRecordId: currentUser.id, from, to }
    })
      .then((res) => {
        if (!active) return;
        setPayroll(res);
        setPayrollLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setPayrollError(err.message || 'Unable to load your payroll.');
        setPayrollLoading(false);
      });
    return () => { active = false; };
  }, [currentUser.id]);

  useEffect(() => {
    let active = true;
    setPayslipsLoading(true);
    api.get(`/api/v1/payslips`, {
      params: { employeeRecordId: currentUser.id }
    })
      .then((res) => {
        if (!active) return;
        const items = (res && res.data) || [];
        setPayslips(Array.isArray(items) ? items : (items.items || items.records || []));
        setPayslipsLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setPayslipsError(err.message || 'Unable to load your payslips.');
        setPayslipsLoading(false);
      });
    return () => { active = false; };
  }, [currentUser.id]);

  const handleDownload = async (payslip) => {
    if (!payslip || !payslip._id) return;
    setDownloading(payslip._id);
    try {
      const blob = await api.download(`/api/v1/payslips/${payslip._id}/download`);
      const url = URL.createObjectURL(blob);
      const anchor = window.document.createElement('a');
      anchor.href = url;
      anchor.download = `payslip-${payslip.periodStart || payslip.month}-to-${payslip.periodEnd || ''}.pdf`;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setPayslipsError(err.message || 'Payslip download failed.');
    } finally {
      setDownloading(null);
    }
  };

  const userPayslips = payslips.length > 0 ? payslips : [];
  const [selected, setSelected] = useState(userPayslips[0]);
  const shown = userPayslips.filter(p => (fy === 'All' || p.fy === fy) && p.month.toLowerCase().includes(query.toLowerCase()));

  const handlePrint = (p) => {
    const dailyRate = p.workingDays > 0 ? Math.round((p.basic || 0) / p.workingDays) : 0;
    const unpaidDeduction = dailyRate * (p.unpaidLeave || 0);
    const details = {
      ...p,
      employeeName: currentUser.name,
      employeeId: currentUser.id,
      role: currentUser.role,
      department: currentUser.department || 'Data Operations',
      workingDays: p.workingDays || scheduledWorkingDays,
      paidLeave: p.paidLeave || 0,
      unpaidLeave: p.unpaidLeave || 0,
      dailyRate,
      unpaidDeduction,
      grossEarning: p.basic || 0,
      netBaseEarning: (p.basic || 0) - unpaidDeduction
    };
    makePayslipPdf(details);
  };

  const computeSelectedMetrics = () => {
    const p = selected;
    const workingDays = p.workingDays || scheduledWorkingDays;
    const paidLeave = p.paidLeave || 0;
    const unpaidLeave = p.unpaidLeave || 0;
    const dailyRate = workingDays > 0 ? Math.round((p.basic || 0) / workingDays) : 0;
    const unpaidDeduction = dailyRate * unpaidLeave;
    const grossEarning = p.basic || 0;
    const netBaseEarning = grossEarning - unpaidDeduction;
    return { workingDays, paidLeave, unpaidLeave, dailyRate, unpaidDeduction, grossEarning, netBaseEarning };
  };

  const m = computeSelectedMetrics();

  return (
    <div className="module-page">
      <div className="employee-page-title">
        <div>
          <span>COMPENSATION</span>
          <h1>Payslips</h1>
          <p>Securely view and download your monthly salary statements.</p>
        </div>
        <div className="secure-doc">
          <ShieldCheck/>
          <div><b>Private documents</b><small>Visible only to you and authorized HR</small></div>
        </div>
      </div>

      {payroll && (
        <section className="card payroll-current">
          <div className="history-head">
            <div>
              <h3>Current Payroll</h3>
              <p>{payroll.periodStart} to {payroll.periodEnd}</p>
            </div>
          </div>
          <div className="payroll-metrics">
            <div className="metric">
              <span><Target/></span>
              <div><small>Target Achievement</small><b>{payroll.achievementPercent}%</b></div>
            </div>
            <div className="metric">
              <span><IndianRupee/></span>
              <div><small>Base Earning</small><b>₹{payroll.baseEarning.toLocaleString('en-IN')}</b></div>
            </div>
            <div className="metric">
              <span><CalendarDays size={14}/></span>
              <div><small>Scheduled Working Days</small><b>{payroll.workingDays || m.workingDays}</b></div>
            </div>
            <div className="metric">
              <span><Palmtree size={14}/></span>
              <div><small>Paid Leave Days</small><b>{payroll.paidLeave || m.paidLeave}</b></div>
            </div>
            <div className="metric">
              <span><CircleAlert size={14}/></span>
              <div><small>Unpaid Leave Days</small><b>{payroll.unpaidLeave || m.unpaidLeave}</b></div>
            </div>
            <div className="metric deduction">
              <span><Minus size={14}/></span>
              <div><small>Unpaid Leave Deduction</small><b>₹{m.unpaidDeduction.toLocaleString('en-IN')}</b></div>
            </div>
            <div className="metric net">
              <span><BadgeIndianRupee size={14}/></span>
              <div><small>Net Base Earning</small><b>₹{m.netBaseEarning.toLocaleString('en-IN')}</b></div>
            </div>
            <div className={`metric flag ${payroll.flagForReview ? 'flagged' : 'clear'}`} role="status" aria-label={payroll.flagForReview ? 'Payroll flagged for review' : 'Payroll clear'}>
              <span>{payroll.flagForReview ? <CircleAlert size={16}/> : <CheckCircle2 size={16}/>}</span>
              <div><small>Review Status</small><b>{payroll.flagForReview ? 'Flagged for Review' : 'Clear'}</b></div>
            </div>
            <div className="metric">
              <span><Clock3/></span>
              <div><small>Approved Quantity</small><b>{payroll.approvedQuantityTotal} units</b></div>
            </div>
          </div>
        </section>
      )}

      {payrollLoading && <div className="production-message"><span>Loading your payroll...</span></div>}
      {payrollError && <div className="production-message error"><CircleAlert/>{payrollError}</div>}

      <div className="new-payslip-banner">
        <span><Bell/></span>
        <div><b>Your May 2026 payslip is ready</b><p>Uploaded by HR Payroll · 31 May 2026</p></div>
        <button onClick={()=>setSelected(userPayslips[0])}>View payslip <ChevronRight/></button>
      </div>

      <section className="payslip-layout">
        <div className="card payslip-history">
          <div className="history-head">
            <div><h3>Payslip history</h3><p>{userPayslips.length} salary slips issued</p></div>
            <div className="payslip-search">
              <label><Search/><input placeholder="Search month..." value={query} onChange={e=>setQuery(e.target.value)}/></label>
              <select value={fy} onChange={e=>setFy(e.target.value)}><option>All</option><option>2026–27</option><option>2025–26</option></select>
            </div>
          </div>
          <div className="payslip-items">{shown.map(p=><button className={selected.month===p.month?'selected':''} key={p.month} onClick={()=>setSelected(p)}><span className="pdf-icon"><FileText/></span><div><b>{p.month} payslip {p.new&&<em>NEW</em>}</b><small>Financial year {p.fy} · Credited {p.credit}</small></div><strong>₹{p.net.toLocaleString('en-IN')}</strong><ChevronRight/></button>)}</div></div>
        <aside className="card payslip-preview"><div className="slip-heading"><div><span className="slip-logo"><TrendingUp/></span><div><b>Vidyaatech Operations</b><small>SALARY SLIP</small></div></div><em>{selected.month}</em></div><div className="employee-slip-info"><div><small>Employee name</small><b>{currentUser.name}</b></div><div><small>Employee ID</small><b>{currentUser.id}</b></div><div><small>Designation</small><b>{currentUser.role}</b></div><div><small>Department</small><b>{currentUser.department || 'Data Operations'}</b></div><div><small>Pay period</small><b>{selected.period}</b></div><div><small>Credit date</small><b>{selected.credit}</b></div></div><div className="salary-lines"><div><span>Scheduled working days</span><b>{m.workingDays}</b></div><div><span>Daily salary rate</span><b>₹{m.dailyRate.toLocaleString('en-IN')}</b></div><div><span>Paid leave days</span><b className="positive">{m.paidLeave}</b></div><div><span>Unpaid leave days</span><b className="negative">{m.unpaidLeave}</b></div><div><span>Basic salary</span><b>₹{selected.basic.toLocaleString('en-IN')}</b></div><div><span>Allowances</span><b className="positive">+ ₹{selected.allowances.toLocaleString('en-IN')}</b></div><div><span>Unpaid leave deduction</span><b className="negative deduction">− ₹{m.unpaidDeduction.toLocaleString('en-IN')}</b></div><div><span>Deductions</span><b className="negative">− ₹{selected.deductions.toLocaleString('en-IN')}</b></div></div><div className="performance-pay"><div><Target/><span>Target achievement</span><b>{selected.target}</b></div><div><Clock3/><span>Production lag</span><b>{selected.lag} units</b></div></div><div className="net-pay"><span>Net base earning</span><strong>₹{m.netBaseEarning.toLocaleString('en-IN')}</strong><small>{m.unpaidDeduction > 0 ? 'After unpaid leave deduction' : 'No unpaid leave deduction'}</small></div><button className="primary download-slip" onClick={()=>handleDownload(selected)}><Download/> Download PDF</button><small className="slip-security"><LockKeyhole/> Digitally issued by Vidyaatech HR Payroll</small></aside></section></div>
  );
}

const qaSeed=()=>{const d=new Date(),today=`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;return [{id:'QA-2108',date:today,employee:'EMP-001',project:'Atlas Data Labelling',sub:'Product Attribute Annotation',production:432,target:450,status:'Pending'},{id:'QA-2107',date:today,employee:'EMP-002',project:'Nimbus Validation',sub:'Quality Review – Batch B',production:476,target:450,status:'Pending'},{id:'QA-2106',date:today,employee:'EMP-003',project:'Orion Catalog Audit',sub:'Catalog Completeness',production:382,target:450,status:'Pending'},{id:'QA-2105',date:today,employee:'EMP-004',project:'Atlas Data Labelling',sub:'Product Attribute Annotation',production:458,target:450,status:'Approved',comments:'Output verified against the submitted batch.',reviewer:'HR-001',reviewedAt:today},{id:'QA-2104',date:today,employee:'EMP-005',project:'Quartz Transcription',sub:'Audio Batch Q7',production:354,target:400,status:'Rejected',comments:'Batch contains 14 incomplete transcripts. Please correct and resubmit.',reviewer:'HR-001',reviewedAt:today},{id:'QA-2098',date:'2026-06-18',employee:'EMP-006',project:'Nimbus Validation',sub:'Quality Review – Batch A',production:421,target:400,status:'Approved',comments:'Verified.',reviewer:'HR-001',reviewedAt:'2026-06-18'}]};
function getQARecords(){try{const saved=JSON.parse(localStorage.getItem('vidyaatech-qa-records'));if(saved)return saved}catch{}const seed=qaSeed();if(IS_DEV_MOCK_MODE){localStorage.setItem('vidyaatech-qa-records',JSON.stringify(seed))}return seed}
function addEmployeeNotification(record,status,comments){const list=JSON.parse(localStorage.getItem('vidyaatech-notifications')||'[]');const notification={id:Date.now(),employee:record.employee,type:status.toLowerCase(),title:`Production ${status.toLowerCase()}`,message:status==='Approved'?`Your ${record.project} production for ${record.date} was approved and included in performance calculations.`:`Your ${record.project} production was rejected. QC note: ${comments}`,time:'Just now',read:false};if(IS_DEV_MOCK_MODE){localStorage.setItem('vidyaatech-notifications',JSON.stringify([notification,...list]))}}
function QASummary({records}){const now=new Date(),today=`${now.getFullYear()}-${String(now.getMonth()+1).padStart(2,'0')}-${String(now.getDate()).padStart(2,'0')}`;const reviewed=records.filter(r=>r.status!=='Pending'),approved=reviewed.filter(r=>r.status==='Approved'),rejected=reviewed.filter(r=>r.status==='Rejected');return <section className="qa-summary"><SummaryTile icon={Clock3} tone="orange" label="Pending entries" value={records.filter(r=>r.status==='Pending').length} note="Awaiting your review"/><SummaryTile icon={CheckCircle2} tone="green" label="Approved today" value={approved.filter(r=>r.reviewedAt===today).length} note="Payroll eligible"/><SummaryTile icon={X} tone="red" label="Rejected today" value={rejected.filter(r=>r.reviewedAt===today).length} note="Returned to employees"/><SummaryTile icon={TrendingUp} tone="purple" label="Approval rate" value={`${reviewed.length?Math.round(approved.length/reviewed.length*100):0}%`} note="Reviewed records"/><SummaryTile icon={CircleAlert} tone="blue" label="Rejection rate" value={`${reviewed.length?Math.round(rejected.length/reviewed.length*100):0}%`} note="Reviewed records"/></section>}
function QAModule({ currentUser }) {
  const [records, setRecords] = useState([]);
  const [query, setQuery] = useState('');
  const [filters, setFilters] = useState({ date: '', employee: 'All', project: 'All', sub: 'All', status: 'Under Review' });
  const [review, setReview] = useState(null);
  const [comments, setComments] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true); setError('');
    api.get('/api/v1/production/queue', { params: { status: filters.status, page: 1, limit: 50 } })
      .then((res) => {
        if (!active) return;
        const rs = (res && res.data) || [];
        setRecords(Array.isArray(rs) ? rs : (rs.items || rs.records || []));
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || 'Failed to load QC queue.');
        setLoading(false);
      });
    return () => { active = false; };
  }, [filters.status]);

  const apply = async (status) => {
    if (status === 'Rejected' && !comments.trim()) { setError('A rejection comment is required so the employee knows what to correct.'); return; }
    if (!review) return;
    try {
      setLoading(true); setError('');
      if (status === 'Approved') {
        await api.post(`/api/v1/production/${review.id}/approve`, { approvedQuantity: String(review.productionQuantity || review.production || 0) });
      } else if (status === 'Rejected') {
        await api.post(`/api/v1/production/${review.id}/reject`, { reason: comments.trim() });
      } else if (status === 'Partially Approved') {
        await api.post(`/api/v1/production/${review.id}/partial-approve`, { approvedQuantity: String(review.approvedQuantity || review.productionQuantity || review.production || 0), reason: comments.trim() });
      }
      setReview(null); setComments(''); setError('');
      api.get('/api/v1/production/queue', { params: { status: filters.status, page: 1, limit: 50 } })
        .then((res) => {
          if (!active) return;
          const rs = (res && res.data) || [];
          setRecords(Array.isArray(rs) ? rs : (rs.items || rs.records || []));
          setLoading(false);
        });
    } catch (err) {
      setError(err.message || `Failed to ${status.toLowerCase()} production record.`);
      setLoading(false);
    }
  };

  const [history, setHistory] = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [viewMode, setViewMode] = useState('queue');

  useEffect(() => {
    let active = true;
    setHistoryLoading(true);
    api.get('/api/v1/production/history', { params: { page: 1, limit: 100 } })
      .then((res) => {
        if (!active) return;
        const rs = (res && res.data) || [];
        setHistory(Array.isArray(rs) ? rs : (rs.items || rs.records || []));
        setHistoryLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setHistoryLoading(false);
      });
    return () => { active = false; };
  }, []);

  const vals = (k) => ['All', ...new Set(records.map(r => r[k]))];
  const shown = records.filter(r => (!filters.date || r.productionDate === filters.date) && (filters.employee === 'All' || r.employee === filters.employee) && (filters.project === 'All' || r.project === filters.project) && (filters.sub === 'All' || r.sub === filters.sub) && (filters.status === 'All' || r.status === filters.status) && (`${r.employee} ${r.project} ${r.sub}`.toLowerCase().includes(query.toLowerCase())));
  return <div className="module-page qa-page"><div className="employee-page-title"><div><span>QUALITY ASSURANCE</span><h1>Production review</h1><p>Validate employee output before it reaches performance and payroll.</p></div><div className="qc-identity"><ShieldCheck/><div><b>QC review mode</b><small>Actions are logged to your account</small></div></div></div>
    <div style={{ display: 'flex', gap: '12px', marginBottom: '12px' }}>
      <button className={viewMode === 'queue' ? 'primary' : 'outline'} onClick={() => setViewMode('queue')}>Review Queue</button>
      <button className={viewMode === 'history' ? 'primary' : 'outline'} onClick={() => setViewMode('history')}>Production History</button>
    </div>
    {viewMode === 'queue' ? (
    <QASummary records={records}/>
    <section className="card qa-table-card"><div className="qa-toolbar"><label className="qa-search"><Search/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Search employee or project..."/></label><div className="qa-filters"><label><CalendarDays/><input type="date" value={filters.date} onChange={e=>setFilters({...filters,date:e.target.value})}/></label>{[['employee','Employee'],['project','Project'],['sub','Sub-project'],['status','Status']].map(([key,label])=><select key={key} value={filters[key]} onChange={e=>setFilters({...filters,[key]:e.target.value})}><option value="All">{label}: All</option>{vals(key).slice(1).map(x=><option key={x}>{x}</option>)}</select>)}<button onClick={()=>setFilters({date:'',employee:'All',project:'All',sub:'All',status:'All'})}>Clear</button></div></div><div className="qa-result-count"><b>{shown.length} production entries</b><span>{filters.status==='Pending'?'Waiting for quality review':'Matching your filters'}</span></div><div className="table-scroll"><table className="qa-table"><thead><tr><th scope="col">Date</th><th scope="col">Employee name</th><th scope="col">Project</th><th scope="col">Sub-project</th><th scope="col">Production</th><th scope="col">Daily target</th><th scope="col">Status</th><th scope="col">Action</th></tr></thead><tbody>{shown.map(r=><tr key={r.id}><td><b>{new Date(r.date+'T12:00').toLocaleDateString('en-IN',{day:'2-digit',month:'short',year:'numeric'})}</b><small>{r.id}</small></td><td><div className="qa-person"><span>{r.employee.split(' ').map(x=>x[0]).join('')}</span><b>{r.employee}</b></div></td><td><b>{r.project}</b></td><td>{r.sub}</td><td className="number-cell"><b>{r.production}</b></td><td className="number-cell">{r.target}</td><td><span className={`ticket-status ${r.status.toLowerCase()}`}>{r.status}</span></td><td>{r.status==='Pending'?<button className="review-btn" onClick={()=>{setReview(r);setComments('')}}>Review <ChevronRight/></button>:<button className="view-review" onClick={()=>{setReview(r);setComments(r.comments)}}><EyeIcon/> View</button>}</td></tr>)}{!shown.length&&<tr><td colSpan="8"><div className="no-records"><ShieldCheck/><b>No production entries found</b><span>Adjust your filters to see other records.</span></div></td></tr>}</tbody></table></div></section>
  {review&&<div className="modal-backdrop"><div className="qa-review-modal"><div className="modal-title"><div><span><ShieldCheck/></span><div><h2>Review production</h2><p>{review.id} · {review.employee}</p></div></div><button onClick={()=>setReview(null)}><X/></button></div><div className="qa-review-body"><div className="review-record"><div><small>Project</small><b>{review.project}</b></div><div><small>Sub-project</small><b>{review.sub}</b></div><div><small>Production</small><b>{review.production}</b></div><div><small>Daily target</small><b>{review.target}</b></div><div><small>Achievement</small><b>{Math.round(review.production/review.target*100)}%</b></div><div><small>Submitted date</small><b>{review.date}</b></div></div><label className="field"><span>Review comments {review.status==='Pending'&&<small>Required for rejection</small>}</span><textarea value={comments} onChange={e=>setComments(e.target.value)} readOnly={review.status!=='Pending'} placeholder="Add a helpful note for the employee..."/></label>{error&&<div className="production-message error"><CircleAlert/>{error}</div>}<div className="workflow-note"><Bell/><span>The employee will receive an immediate notification containing your decision and comments.</span></div></div>{review.status==='Pending'?<div className="qa-modal-actions"><button className="reject-action" onClick={()=>apply('Rejected')}><X/> Reject & return</button><button className="approve-action" onClick={()=>apply('Approved')}><CheckCircle2/> Approve production</button></div>:<div className="reviewed-footer"><ShieldCheck/> Reviewed by {review.reviewer} · {review.reviewedAt}</div>}</div></div>}</div>}

function NotificationPanel({open,onClose,employee}){const [items,setItems]=useState(()=>{const stored=JSON.parse(localStorage.getItem('vidyaatech-notifications')||'[]').filter(n=>n.employee===employee);return stored.length?stored:[{id:1,type:'approved',title:'Production approved',message:'Your Atlas production for 18 June was approved.',time:'Yesterday',read:false},{id:2,type:'info',title:'New payslip available',message:'Your May 2026 salary slip is ready to download.',time:'31 May',read:true}]});if(!open)return null;const markAll=()=>{setItems(items.map(x=>({...x,read:true})));const all=JSON.parse(localStorage.getItem('vidyaatech-notifications')||'[]');if(IS_DEV_MOCK_MODE){localStorage.setItem('vidyaatech-notifications',JSON.stringify(all.map(x=>x.employee===employee?{...x,read:true}:x)))};return <><div className="notification-scrim" onClick={onClose}/><aside className="notification-panel"><div className="notification-title"><div><h3>Notifications</h3><p>{items.filter(x=>!x.read).length} unread updates</p></div><button onClick={onClose}><X/></button></div><button className="mark-read" onClick={markAll}>Mark all as read</button><div className="notification-list">{items.map(n=><article className={n.read?'':'unread'} key={n.id}><span className={n.type}>{n.type==='approved'?<CheckCircle2/>:n.type==='rejected'?<X/>:<Bell/>}</span><div><b>{n.title}</b><p>{n.message}</p><small>{n.time}</small></div></article>)}{!items.length&&<div className="no-records"><Bell/><b>You’re all caught up</b><span>New updates will appear here.</span></div>}</div></aside></>}


function DynamicEmployeeCalendar({ currentUser }) {
  const now = new Date();
  const blanks = 0;
  const leaves = getLeaves().filter(l => l.employeeEmail === currentUser.email && l.status === 'Approved');
  const daysInMonth = 30;
  const days = [];
  
  for (let day = 1; day <= daysInMonth; day++) {
    const dStr = `2026-06-${String(day).padStart(2, '0')}`;
    let status = '';
    
    const attendanceStatus = localStorage.getItem(`vidyaatech-attendance-${currentUser.email}-${dStr}`);
    if (attendanceStatus) {
      if (attendanceStatus === 'Present') status = 'present';
      else if (attendanceStatus === 'Work From Home') status = 'wfh';
      else if (attendanceStatus === 'Half Day') status = 'half-day';
      else if (attendanceStatus === 'Leave') status = 'leave';
    } else {
      const onLeave = leaves.some(l => dStr >= l.startDate && dStr <= l.endDate);
      if (onLeave) {
        status = 'leave';
      } else {
        const seedVal = demoAttendance[day];
        if (seedVal) {
          if (seedVal === 'present') status = 'present';
          else if (seedVal === 'leave') status = 'leave';
          else if (seedVal === 'half') status = 'half-day';
          else if (seedVal === 'event') status = 'event';
          else if (seedVal === 'work') status = 'work';
          else if (seedVal === 'off') status = 'off';
        } else if (day === 6 || day === 7 || day === 13 || day === 14 || day === 20 || day === 21 || day === 27 || day === 28) {
          status = 'off';
        }
      }
    }
    days.push({ day, status });
  }

  return (
    <div className="employee-calendar">
      <div className="weekdays">
        {['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d => <span key={d}>{d}</span>)}
      </div>
      <div className="days">
        {Array.from({ length: blanks }).map((_, i) => <i key={'b' + i} />)}
        {days.map(({ day, status }) => (
          <div key={day} className={`${day === now.getDate() ? 'today' : ''} ${status}`}>
            <b>{day}</b>
            {status && (
              <span>
                {status === 'present' ? 'P' :
                 status === 'leave' ? 'L' :
                 status === 'half-day' ? '½' :
                 status === 'wfh' ? 'WFH' :
                 status === 'event' ? 'Event' :
                 status === 'work' ? 'Work' : 'Off'}
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function OnboardingSelfRegistration() {
  const [token, setToken] = useState(() => {
    const urlParams = new URLSearchParams(window.location.search);
    return urlParams.get('register') || '';
  });
  
  const links = getOnboardingLinks();
  const activeLink = links.find(l => l.token === token && l.status === 'Active');
  
  const [form, setForm] = useState({
    name: '', email: '', father: '', mother: '', address: '', dob: '', phone: '',
    role: activeLink?.role || '', subject: '', qualification: '', add1: '', add2: '', add3: ''
  });
  
  const [files, setFiles] = useState({});
  const [errors, setErrors] = useState({});
  const [success, setSuccess] = useState(false);

  if (!activeLink) {
    return (
      <div className="auth-shell" style={{ display: 'grid', placeItems: 'center', height: '100vh', background: '#f7f7fa' }}>
        <div className="card text-center" style={{ padding: '40px', maxWidth: '480px', width: '90%' }}>
          <div className="empty-icon" style={{ background: '#ffe4e8', color: '#e85868', margin: '0 auto 20px' }}>
            <CircleAlert size={28} />
          </div>
          <h2 style={{ font: '700 22px Manrope', marginBottom: '10px' }}>Link Expired or Invalid</h2>
          <p style={{ fontSize: '13px', color: '#777483', lineHeight: '1.6' }}>
            This registration link is invalid, has expired, or has already been used. Please contact your HR department to get a new registration link.
          </p>
          <button className="primary" style={{ marginTop: '20px', width: '100%', justifyContent: 'center' }} onClick={() => window.location.href = '/'}>
            Return to Login
          </button>
        </div>
      </div>
    );
  }

  const set = (key, value) => setForm({ ...form, [key]: value });
  
  const validate = () => {
    const req = ['name', 'email', 'password', 'father', 'mother', 'address', 'dob', 'phone', 'role', 'subject', 'qualification'];
    const next = {};
    req.forEach(k => {
      if (!form[k] || !form[k].trim()) next[k] = 'Required';
    });
    if (form.phone && !/^\d{10}$/.test(form.phone)) {
      next.phone = 'Enter a 10-digit number';
    }
    if (form.email && !/\S+@\S+\.\S+/.test(form.email)) {
      next.email = 'Enter a valid email address';
    }
    if (form.password && form.password.length < 6) {
      next.password = 'Password must be at least 6 characters';
    }
    
    const emps = getEmployees();
    if (emps.some(e => e.email.toLowerCase() === form.email.toLowerCase())) {
      next.email = 'This email is already registered';
    }
    
    requiredDocs.forEach(d => {
      if (!files[d]) next[d] = 'Required';
    });
    setErrors(next);
    return !Object.keys(next).length;
  };

  const upload = (label, file) => {
    if (file && file.size > 5 * 1024 * 1024) {
      setErrors({ ...errors, [label]: 'Maximum file size is 5 MB' });
      return;
    }
    setFiles({ ...files, [label]: file });
    setErrors({ ...errors, [label]: '' });
  };

  const submit = e => {
    e.preventDefault();
    if (validate()) {
      const newEmp = {
        id: 'EMP-' + Math.floor(Math.random() * 9000 + 1000),
        name: form.name,
        email: form.email.toLowerCase(),
        role: form.role,
        project: 'None',
        department: 'Data Operations',
        joinedDate: new Date().toISOString().slice(0, 10),
        dob: form.dob,
        phone: form.phone,
        status: 'Pending Verification',
        documents: {},
        avatar: form.name.split(' ').map(x => x[0]).join('').toUpperCase().slice(0, 2),
        tint: ['#e9e5ff', '#dff7ee', '#fff0d5', '#e4efff', '#ffe4e8'][Math.floor(Math.random() * 5)],
        output: 0,
        target: 400,
        score: 0,
        lag: 0,
        personalDetails: {
          father: form.father,
          mother: form.mother,
          address: form.address,
          subject: form.subject,
          qualification: form.qualification,
          add1: form.add1,
          add2: form.add2,
          add3: form.add3
        }
      };
      
      requiredDocs.forEach(d => {
        newEmp.documents[d] = 'Submitted';
      });
      if (files['Experience certificates']) newEmp.documents['Experience certificates'] = 'Submitted';
      if (files['Other supporting documents']) newEmp.documents['Other supporting documents'] = 'Submitted';

      const emps = getEmployees();

      const updatedLinks = links.map(l => l.token === token ? { ...l, status: 'Used', usedBy: form.email.toLowerCase() } : l);
      saveOnboardingLinks(updatedLinks);

      addNotification('HR-USER', 'info', 'New Employee Registered', `${form.name} self-registered using onboarding link.`);

      setSuccess(true);
    }
  };

  if (success) {
    return (
      <div className="auth-shell" style={{ display: 'grid', placeItems: 'center', height: '100vh', background: '#f7f7fa' }}>
        <div className="card text-center" style={{ padding: '40px', maxWidth: '520px', width: '90%' }}>
          <div className="empty-icon" style={{ background: '#e1f7ef', color: '#17936a', margin: '0 auto 20px' }}>
            <CheckCircle2 size={28} />
          </div>
          <h2 style={{ font: '700 22px Manrope', marginBottom: '10px' }}>Registration Submitted!</h2>
          <p style={{ fontSize: '13px', color: '#777483', lineHeight: '1.6' }}>
            Thank you, <strong>{form.name}</strong>. Your profile has been created and is pending document verification by HR.
          </p>
          <div style={{ background: '#f5f4f8', border: '1px solid #e1e0e7', borderRadius: '8px', padding: '12px', marginTop: '16px', fontSize: '11px', textAlign: 'left', color: '#5b5764' }}>
            <span style={{ display: 'block', fontWeight: '600', marginBottom: '4px' }}>What happens next?</span>
            1. HR will review your uploaded certificates and proof.<br/>
            2. Once approved, your account will be activated.<br/>
            3. You can then log in using your email <strong>{form.email}</strong> and chosen password.
          </div>
          <button className="primary" style={{ marginTop: '20px', width: '100%', justifyContent: 'center' }} onClick={() => {
            window.history.replaceState({}, '', '/');
            window.location.reload();
          }}>
            Go to Login Page
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="onboard-shell">
      <header className="onboard-header">
        <div className="onboard-brand">
          <div className="brand-mark"><TrendingUp /></div>
          <b>Vidyaatech Onboarding</b>
        </div>
        <div style={{ font: '600 12px DM Sans', color: '#7557f6' }}>
          Self-Registration Link
        </div>
        <button className="signout" onClick={() => { window.history.replaceState({}, '', '/'); window.location.reload(); }}>
          <X size={16} /> Close
        </button>
      </header>
      <main className="onboard-main">
        <div className="onboard-intro">
          <span>NEW EMPLOYEE REGISTRATION</span>
          <h1>Create your work account</h1>
          <p>Please enter your information carefully. HR will verify your uploaded documents before activation.</p>
        </div>
        <form className="registration-form" onSubmit={submit}>
          <FormSection icon={UserRound} title="Account & Personal details" text="Credentials and basic contact details">
            <div className="form-grid">
              <Field label="Full name" id="name" value={form.name} set={set} error={errors.name} />
              <Field label="Email address (Login Username)" id="email" type="email" value={form.email} set={set} error={errors.email} />
              <Field label="Choose password (at least 6 chars)" id="password" type="password" value={form.password} set={set} error={errors.password} />
              <Field label="Date of birth" id="dob" type="date" value={form.dob} set={set} error={errors.dob} />
              <Field label="Father's name" id="father" value={form.father} set={set} error={errors.father} />
              <Field label="Mother's name" id="mother" value={form.mother} set={set} error={errors.mother} />
              <Field label="Contact number (10-digit)" id="phone" value={form.phone} set={set} error={errors.phone} placeholder="e.g. 9876543210" />
              <Field label="Complete residential address" id="address" value={form.address} set={set} error={errors.address} area full />
            </div>
          </FormSection>
          
          <FormSection icon={BriefcaseBusiness} title="Professional details" text="Role alignment and academic qualifications">
            <div className="form-grid">
              <SelectField label="Role" id="role" value={form.role} set={set} error={errors.role} options={['Associate', 'Senior Associate', 'Quality Analyst', 'Team Lead', 'Project Manager']} />
              <Field label="Subject / Specialization" id="subject" value={form.subject} set={set} error={errors.subject} placeholder="e.g. Computer Science, English Literature" />
              <Field label="Highest qualification" id="qualification" value={form.qualification} set={set} error={errors.qualification} placeholder="e.g. B.Tech, MCA, MBA" />
              <Field label="Additional qualification 1" id="add1" value={form.add1} set={set} optional />
              <Field label="Additional qualification 2" id="add2" value={form.add2} set={set} optional />
              <Field label="Additional qualification 3" id="add3" value={form.add3} set={set} optional />
            </div>
          </FormSection>

          <FormSection icon={UploadCloud} title="Supporting Documents" text="Upload clear JPG, PNG or PDF files (max 5MB each)">
            <div className="uploads">
              {[...requiredDocs, 'Experience certificates', 'Other supporting documents'].map(label => (
                <UploadBox key={label} label={label} required={requiredDocs.includes(label)} file={files[label]} error={errors[label]} onFile={f => upload(label, f)} onRemove={() => setFiles({ ...files, [label]: null })} />
              ))}
            </div>
          </FormSection>

          {Object.keys(errors).some(k => errors[k]) && (
            <div className="form-alert">
              <CircleAlert size={18} />
              <div>
                <b>Please review the errors in the form.</b>
                <span>Complete all required fields and upload the mandatory documents.</span>
              </div>
            </div>
          )}
          
          <div className="form-submit">
            <p>By submitting, you agree to Vidyaatech data policies and verify all credentials are true.</p>
            <button className="primary submit-profile"><ShieldCheck size={18} /> Submit Registration Profile</button>
          </div>
        </form>
      </main>
    </div>
  );
}

function HRDashboardModule() {
  const emps = getEmployees();
  const leaves = getLeaves();
  const grievances = JSON.parse(localStorage.getItem('vidyaatech-grievances') || '[]');
  
  const now = new Date();
  const todayStr = now.toISOString().slice(0, 10);
  
  const total = emps.length;
  const active = emps.filter(e => e.status === 'Verified').length;
  const pending = emps.filter(e => e.status === 'Pending Verification').length;
  const leavesToday = leaves.filter(l => l.status === 'Approved' && todayStr >= l.startDate && todayStr <= l.endDate).length;
  const openGrievances = grievances.filter(g => ['Open', 'In Progress'].includes(g.status)).length;
  const terminated = emps.filter(e => e.status === 'Terminated').length;

  const birthMonth = String(now.getMonth() + 1).padStart(2, '0');
  const birthdays = emps.filter(e => e.dob && e.dob.split('-')[1] === birthMonth);

  return (
    <div className="module-page">
      <div className="employee-page-title">
        <div>
          <span>HR OPERATIONS</span>
          <h1>HR Operations Dashboard</h1>
          <p>Operational summary, metrics, and pending actions across Vidyaatech.</p>
        </div>
      </div>
      
      <section className="metrics" style={{ gridTemplateColumns: 'repeat(5, 1fr)', marginBottom: '20px' }}>
        <Metric icon={Users} label="Total Employees" value={total} sub={`${active} Active / ${terminated} Terminated`} tone="purple" />
        <Metric icon={ShieldCheck} label="Pending Review" value={pending} sub="New registrations" tone="orange" />
        <Metric icon={Palmtree} label="On Leave Today" value={leavesToday} sub="Approved leaves" tone="green" />
        <Metric icon={MessageSquareWarning} label="Open Grievances" value={openGrievances} sub="Awaiting HR reply" tone="red" />
        <Metric icon={IndianRupee} label="Total Base Payroll" value="₹—L" sub="Active employees base" tone="blue" />
      </section>

      <section className="grid-main" style={{ gridTemplateColumns: '1.2fr 0.8fr', gap: '16px' }}>
        <div className="card" style={{ padding: '20px' }}>
          <div className="card-head">
            <div>
              <h2>Recent Registrations</h2>
              <p>Self-registered employees awaiting document verification</p>
            </div>
          </div>
          <div className="table-scroll" style={{ marginTop: '15px' }}>
            <table>
              <thead>
                <tr>
                  <th scope="col">Employee</th>
                  <th scope="col">Preferred Role</th>
                  <th scope="col">Submitted Date</th>
                  <th scope="col">Status</th>
                </tr>
              </thead>
              <tbody>
                {emps.filter(e => e.status === 'Pending Verification').map(e => (
                  <tr key={e.email}>
                    <td>
                      <div className="person">
                        <span style={{ background: e.tint }}>{e.avatar}</span>
                        <div>
                          <b>{e.name}</b>
                          <small>{e.email}</small>
                        </div>
                      </div>
                    </td>
                    <td>{e.role}</td>
                    <td>{e.joinedDate}</td>
                    <td>
                      <span className="status-pill pending" style={{ background: '#fff0dc', color: '#a86b13' }}>
                        <Clock3 size={11} /> {e.status}
                      </span>
                    </td>
                  </tr>
                ))}
                {!emps.some(e => e.status === 'Pending Verification') && (
                  <tr>
                    <td colSpan="4" style={{ textAlign: 'center', padding: '20px', color: '#aaa' }}>
                      All registered employees are verified! No pending items.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card" style={{ padding: '20px' }}>
          <div className="card-head">
            <div>
              <h2>Teammate Birthdays</h2>
              <p>Celebrate birthdays this month ({now.toLocaleString('default', { month: 'long' })})</p>
            </div>
            <Cake size={18} style={{ color: '#e7a127' }} />
          </div>
          <div style={{ marginTop: '15px' }}>
            {birthdays.map(e => (
              <div className="birthday-person" key={e.email} style={{ borderBottom: '1px solid #efedf2', paddingBottom: '10px', marginBottom: '10px' }}>
                <span style={{ background: e.tint }}>{e.avatar}</span>
                <div>
                  <b>{e.name}</b>
                  <small>{e.role} ({e.dob ? e.dob.split('-')[2] + ' ' + now.toLocaleString('default', { month: 'short' }) : '—'})</small>
                </div>
              </div>
            ))}
            {!birthdays.length && (
              <div style={{ textAlign: 'center', padding: '20px', color: '#aaa', fontSize: '11px' }}>
                No birthdays found for this month.
              </div>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}

function HROnboardingModule() {
  const [links, setLinks] = useState(getOnboardingLinks);
  const [role, setRole] = useState('Associate');
  const [copied, setCopied] = useState('');

  const generateLink = () => {
    const hash = 'REG-' + Math.random().toString(36).substring(2, 9).toUpperCase();
    const newLink = {
      token: hash,
      createdAt: new Date().toISOString().slice(0, 10),
      role,
      status: 'Active',
      usedBy: ''
    };
    const updated = [newLink, ...links];
    setLinks(updated);
    saveOnboardingLinks(updated);
    addNotification('HR-USER', 'info', 'Registration Link Generated', `Link for ${role} created.`);
  };

  const copyToClipboard = (token) => {
    const fullUrl = `${window.location.origin}/?register=${token}`;
    navigator.clipboard.writeText(fullUrl);
    setCopied(token);
    setTimeout(() => setCopied(''), 2000);
  };

  const deleteLink = (token) => {
    const updated = links.filter(l => l.token !== token);
    setLinks(updated);
    saveOnboardingLinks(updated);
  };

  return (
    <div className="module-page">
      <div className="employee-page-title">
        <div>
          <span>ONBOARDING MANAGER</span>
          <h1>Employee Onboarding Links</h1>
          <p>Generate secure, single-use self-registration links for new hires.</p>
        </div>
      </div>

      <section className="grid-main" style={{ gridTemplateColumns: '0.8fr 1.2fr', gap: '16px' }}>
        <div className="card" style={{ padding: '20px' }}>
          <h3>Generate Registration Link</h3>
          <p style={{ fontSize: '11px', color: '#777483', marginBottom: '15px' }}>
            Select the designated role and generate a unique secure link. Send this link to the new employee.
          </p>
          
          <label className="field" style={{ marginBottom: '15px' }}>
            <span>Target Employee Role *</span>
            <select value={role} onChange={e => setRole(e.target.value)}>
              {['Associate', 'Senior Associate', 'Quality Analyst', 'Team Lead', 'Project Manager'].map(r => (
                <option key={r} value={r}>{r}</option>
              ))}
            </select>
          </label>
          
          <button className="primary" style={{ width: '100%', justifyContent: 'center' }} onClick={generateLink}>
            <Plus size={16} /> Generate Link
          </button>
        </div>

        <div className="card" style={{ padding: '20px' }}>
          <h3>Onboarding Links Registry</h3>
          <div className="table-scroll" style={{ marginTop: '15px' }}>
            <table>
              <thead>
                <tr>
                  <th>Created Date</th>
                  <th>Pre-assigned Role</th>
                  <th>Link Details / Token</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {links.map(l => {
                  return (
                    <tr key={l.token}>
                      <td>{l.createdAt}</td>
                      <td>{l.role}</td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <code style={{ background: '#f5f4f8', padding: '2px 6px', borderRadius: '4px', fontSize: '10px' }}>{l.token}</code>
                          <button className="outline" style={{ padding: '4px 6px', fontSize: '9px', gap: '3px' }} onClick={() => copyToClipboard(l.token)}>
                            {copied === l.token ? 'Copied!' : 'Copy Link'}
                          </button>
                        </div>
                      </td>
                      <td>
                        <span className={`status-pill ${l.status.toLowerCase()}`} style={{
                          background: l.status === 'Active' ? '#e2f7ef' : '#f0eff3',
                          color: l.status === 'Active' ? '#16855f' : '#7d7885'
                        }}>
                          {l.status} {l.usedBy && `(${l.usedBy})`}
                        </span>
                      </td>
                      <td>
                        <button className="icon-btn" onClick={() => deleteLink(l.token)} style={{ color: '#e85d6d' }}>
                          <Trash2 size={15} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
                {!links.length && (
                  <tr>
                    <td colSpan="5" style={{ textAlign: 'center', padding: '20px', color: '#aaa' }}>
                      No registration links generated yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}

function HRVerificationModule() {
  const [employeesList, setEmployeesList] = useState(getEmployees);
  const [selectedEmp, setSelectedEmp] = useState(null);
  const [remarks, setRemarks] = useState('');
  const [error, setError] = useState('');
  const [docStatuses, setDocStatuses] = useState({});

  const pendingList = employeesList.filter(e => e.status === 'Pending Verification');

  const openReview = (emp) => {
    setSelectedEmp(emp);
    setRemarks('');
    setError('');
    const initialDocStatus = {};
    requiredDocs.forEach(d => {
      initialDocStatus[d] = emp.documents?.[d] || 'Submitted';
    });
    setDocStatuses(initialDocStatus);
  };

  const handleDocStatusChange = (doc, status) => {
    setDocStatuses({
      ...docStatuses,
      [doc]: status
    });
  };

  const handleVerify = (approved) => {
    if (!approved && !remarks.trim()) {
      setError('Remarks are required for rejection.');
      return;
    }

    const updatedStatus = approved ? 'Verified' : 'Pending Verification';
    
    const updatedEmployees = employeesList.map(emp => {
      if (emp.email === selectedEmp.email) {
        const updatedDocs = { ...emp.documents };
        Object.keys(docStatuses).forEach(d => {
          updatedDocs[d] = docStatuses[d];
        });
        return {
          ...emp,
          status: updatedStatus,
          documents: updatedDocs,
          verificationRemarks: remarks
        };
      }
      return emp;
    });

    setEmployeesList(updatedEmployees);

    addNotification(selectedEmp.name, approved ? 'approved' : 'rejected',
      approved ? 'Profile Verified!' : 'Profile Action Required',
      approved ? 'HR has verified and approved your onboarding documents. You are active.' 
               : `Documents rejected by HR. Reason: ${remarks}`
    );

    setSelectedEmp(null);
    setRemarks('');
    setError('');
  };

  return (
    <div className="module-page">
      <div className="employee-page-title">
        <div>
          <span>PROFILE VERIFICATION</span>
          <h1>Document Verification Queue</h1>
          <p>Review self-registered user details and approve/reject supporting documents.</p>
        </div>
      </div>

      <div className="card" style={{ padding: '20px' }}>
        <h3>Pending Verifications ({pendingList.length})</h3>
        <div className="table-scroll" style={{ marginTop: '15px' }}>
          <table>
            <thead>
              <tr>
                <th>Candidate Name</th>
                <th>Email Address</th>
                <th>Role Selection</th>
                <th>Highest Qualification</th>
                <th>Submitted Date</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {pendingList.map(e => (
                <tr key={e.email}>
                  <td>
                    <div className="person">
                      <span style={{ background: e.tint }}>{e.avatar}</span>
                      <b>{e.name}</b>
                    </div>
                  </td>
                  <td>{e.email}</td>
                  <td>{e.role}</td>
                  <td>{e.personalDetails?.qualification || '—'}</td>
                  <td>{e.joinedDate}</td>
                  <td>
                    <button className="primary" style={{ padding: '6px 12px', fontSize: '10px' }} onClick={() => openReview(e)}>
                      Review Profile & Docs
                    </button>
                  </td>
                </tr>
              ))}
              {!pendingList.length && (
                <tr>
                  <td colSpan="6" style={{ textAlign: 'center', padding: '20px', color: '#aaa' }}>
                    No pending profile verifications in queue.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {selectedEmp && (
        <div className="modal-backdrop">
          <div className="grievance-modal" style={{ width: 'min(700px, 100%)' }}>
            <div className="modal-title">
              <div>
                <span><ShieldCheck /></span>
                <div>
                  <h2>Review Profile: {selectedEmp.name}</h2>
                  <p>{selectedEmp.role} Onboarding Verification</p>
                </div>
              </div>
              <button type="button" onClick={() => setSelectedEmp(null)}><X /></button>
            </div>
            
            <div className="modal-body" style={{ maxHeight: '70vh', overflowY: 'auto' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', paddingBottom: '15px', borderBottom: '1px solid #efedf2', fontSize: '11px' }}>
                <div><strong>Email:</strong> {selectedEmp.email}</div>
                <div><strong>DOB:</strong> {selectedEmp.dob}</div>
                <div><strong>Father\'s Name:</strong> {selectedEmp.personalDetails?.father || '—'}</div>
                <div><strong>Mother\'s Name:</strong> {selectedEmp.personalDetails?.mother || '—'}</div>
                <div><strong>Phone Number:</strong> {selectedEmp.phone}</div>
                <div><strong>Qualification:</strong> {selectedEmp.personalDetails?.qualification} ({selectedEmp.personalDetails?.subject})</div>
                <div style={{ gridColumn: '1 / -1' }}><strong>Address:</strong> {selectedEmp.personalDetails?.address}</div>
              </div>
              
              <h4 style={{ margin: '15px 0 8px', font: '700 13px Manrope' }}>Verification Documents</h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {requiredDocs.map(doc => (
                  <div key={doc} style={{ display: 'flex', alignItems: 'center', justifycontent: 'space-between', padding: '10px', background: '#f8f7fb', border: '1px solid #e9e7ee', borderRadius: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <FileText size={16} style={{ color: '#7557f6' }} />
                      <div style={{ fontSize: '11px' }}>
                        <b>{doc}</b>
                        <span style={{ display: 'block', fontSize: '9px', color: '#9b97a2' }}>mock_uploaded_file_{doc.toLowerCase().replace(/[^a-z]/g, '')}.pdf</span>
                      </div>
                    </div>
                    
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginLeft: 'auto' }}>
                      <select style={{ fontSize: '10px', padding: '4px', borderRadius: '5px' }} value={docStatuses[doc] || 'Submitted'} onChange={e => handleDocStatusChange(doc, e.target.value)}>
                        <option value="Submitted">Submitted (Pending)</option>
                        <option value="Approved">Approved</option>
                        <option value="Rejected">Rejected</option>
                      </select>
                    </div>
                  </div>
                ))}
              </div>

              <label className="field" style={{ marginTop: '15px' }}>
                <span>HR Verification Remarks (Required for rejection)</span>
                <textarea value={remarks} onChange={e => setRemarks(e.target.value)} placeholder="Provide onboarding approval remarks or reasons for rejecting certificates..." style={{ height: '70px' }} />
              </label>

              {error && <div className="production-message error" style={{ fontSize: '9px' }}><CircleAlert size={14} /> {error}</div>}
            </div>

            <div className="modal-actions">
              <button type="button" onClick={() => setSelectedEmp(null)}>Cancel</button>
              <button type="button" className="outline" style={{ background: '#ffeef0', color: '#d05766', borderColor: '#ffd6dc' }} onClick={() => handleVerify(false)}>
                <X size={14} /> Reject Profile
              </button>
              <button type="button" className="primary" onClick={() => handleVerify(true)}>
                <ShieldCheck size={14} /> Verify & Activate Account
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function HRLeavesModule() {
  const [leavesList, setLeavesList] = useState([]);
  const [selectedLeave, setSelectedLeave] = useState(null);
  const [remarks, setRemarks] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  let active = true;

  useEffect(() => {
    loadPending();
    return () => { active = false; };
  }, []);

  const loadPending = async () => {
    setLoading(true); setError('');
    try {
      const res = await api.get('/api/v1/leave/pending');
      if (!active) return;
      const items = (res && res.data && res.data.items) || [];
      setLeavesList(Array.isArray(items) ? items : (items.items || items.records || []));
    } catch (err) {
      if (!active) return;
      setError(err.message || 'Failed to load pending leave requests.');
      setLeavesList(getLeaves());
    } finally {
      if (active) setLoading(false);
    }
  };
  const handleLeaveAction = (status) => {
    if (status === 'Rejected' && !remarks.trim()) {
      setError('Remarks are required for rejection.');
      return;
    }

    const updatedLeaves = leavesList.map(l => {
      if (l.id === selectedLeave.id) {
        return { ...l, status, remarks };
      }
      return l;
    });
    setLeavesList(updatedLeaves);
    await api.patch('/api/v1/leave/' + selectedLeave.id + '/review', {
      status: status === 'Approved' ? 'Approved' : 'Rejected',
      remarks: remarks.trim()
    });
    setLoading(true); setError('');
    try {
      setLeavesList(prev => prev.map(l => l.id === selectedLeave.id ? { ...l, status: status === 'Approved' ? 'Approved' : 'Rejected', remarks: remarks.trim() } : l));
      addNotification(selectedLeave.employeeName, status.toLowerCase(),
        'Leave request ' + status.toLowerCase(),
        'Your leave from ' + selectedLeave.startDate + ' to ' + selectedLeave.endDate + ' has been ' + status.toLowerCase() + ' by HR. Remarks: ' + remarks);
      setSelectedLeave(null);
      setRemarks('');
      setError('');
      await loadPending();
    } catch (err) {
      setError(err.message || 'Failed to review leave request.');
    } finally {
      setLoading(false);
    }


  return (
    <div className="module-page">
      <div className="employee-page-title">
        <div>
          <span>LEAVE MANAGEMENT</span>
          <h1>Leave Approvals</h1>
          <p>Audit and authorize leave requests submitted by staff members.</p>
        </div>
      </div>

      <div className="card" style={{ padding: '20px' }}>
        <h3>Leave Requests Register</h3>
        <div className="table-scroll" style={{ marginTop: '15px' }}>
          <table>
            <thead>
              <tr>
                <th scope="col">Employee Name</th>
                <th scope="col">Leave Type</th>
                <th scope="col">Start Date</th>
                <th scope="col">End Date</th>
                <th scope="col">Reason</th>
                <th scope="col">Status</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {leavesList.map(l => (
                <tr key={l.id}>
                  <td><b>{l.employeeName}</b><small style={{ display: 'block', color: '#9b97a2', fontSize: '9px' }}>{l.employeeEmail}</small></td>
                  <td><span className="project-pill" style={{ background: '#f5f4f8', color: '#5b5764' }}>{l.type} Leave</span></td>
                  <td>{l.startDate}</td>
                  <td>{l.endDate}</td>
                  <td>{l.reason}</td>
                  <td>
                    <span className={`status-pill ${l.status.toLowerCase().replace(' ', '-')}`} style={{
                      background: l.status === 'Approved' ? '#e2f7ef' : l.status === 'Pending' ? '#fff0dc' : '#ffe8ec',
                      color: l.status === 'Approved' ? '#16855f' : l.status === 'Pending' ? '#a86b13' : '#bd4e5d'
                    }}>
                      {l.status}
                    </span>
                  </td>
                  <td>
                    {l.status === 'Pending' ? (
                      <button className="primary" style={{ padding: '5px 10px', fontSize: '9px' }} onClick={() => { setSelectedLeave(l); setRemarks(''); setError(''); }}>
                        Review Request
                      </button>
                    ) : (
                      <small style={{ color: '#9b97a2', fontSize: '9px' }}>Reviewed</small>
                    )}
                  </td>
                </tr>
              ))}
              {!leavesList.length && (
                <tr>
                  <td colSpan="7" style={{ textAlign: 'center', padding: '20px', color: '#aaa' }}>
                    No leave requests found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {selectedLeave && (
        <div className="modal-backdrop">
          <div className="grievance-modal">
            <div className="modal-title">
              <div>
                <span><Palmtree /></span>
                <div>
                  <h2>Review Leave Request</h2>
                  <p>From: {selectedLeave.employeeName}</p>
                </div>
              </div>
              <button type="button" onClick={() => setSelectedLeave(null)}><X /></button>
            </div>
            
            <div className="modal-body">
              <div style={{ background: '#f8f7fb', padding: '12px', border: '1px solid #e9e7ee', borderRadius: '8px', fontSize: '11px', lineHeight: '1.6' }}>
                <div><strong>Leave Type:</strong> {selectedLeave.type} Leave</div>
                <div><strong>Duration:</strong> {selectedLeave.startDate} to {selectedLeave.endDate}</div>
                <div><strong>Reason:</strong> {selectedLeave.reason}</div>
              </div>

              <label className="field" style={{ marginTop: '15px' }}>
                <span>Leave Approval/Rejection remarks</span>
                <textarea value={remarks} onChange={e => setRemarks(e.target.value)} placeholder="Provide review notes or rejection reasons..." style={{ height: '70px' }} />
              </label>

              {error && <div className="production-message error" style={{ fontSize: '9px' }}><CircleAlert size={14} /> {error}</div>}
            </div>

            <div className="modal-actions">
              <button type="button" onClick={() => setSelectedLeave(null)}>Cancel</button>
              <button type="button" className="outline" style={{ background: '#ffeef0', color: '#d05766', borderColor: '#ffd6dc' }} onClick={() => handleLeaveAction('Rejected')}>Reject</button>
              <button type="button" className="primary" onClick={() => handleLeaveAction('Approved')}>Approve Leave</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function HRGrievancesModule() {
  const [grievancesList, setGrievancesList] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('vidyaatech-grievances')) || seedGrievances;
    } catch {
      return seedGrievances;
    }
  });
  const [selectedGrievance, setSelectedGrievance] = useState(null);
  const [replyText, setReplyText] = useState('');
  const [statusVal, setStatusVal] = useState('Open');
  const [priorityVal, setPriorityVal] = useState('Medium');
  const [filterCategory, setFilterCategory] = useState('All');

  const categories = ['Payroll', 'Attendance', 'Leave', 'IT Support', 'Workplace Issue', 'Management', 'Others'];

  const filtered = grievancesList.filter(g => filterCategory === 'All' || g.category === filterCategory);

  const openReview = (g) => {
    setSelectedGrievance(g);
    setReplyText('');
    setStatusVal(g.status || 'Open');
    setPriorityVal(g.priority || 'Medium');
  };

  const handleUpdate = () => {
    const updated = grievancesList.map(g => {
      if (g.id === selectedGrievance.id) {
        const history = g.history || [{ sender: g.employee, message: g.description, timestamp: g.date }];
        if (replyText.trim()) {
          history.push({
            sender: 'HR Manager',
            message: replyText,
            timestamp: new Date().toLocaleDateString('en-IN')
          });
        }
        return {
          ...g,
          status: statusVal,
          priority: priorityVal,
          reply: replyText.trim() || g.reply,
          history
        };
      }
      return g;
    });

    setGrievancesList(updated);
    if (IS_DEV_MOCK_MODE) {
      localStorage.setItem('vidyaatech-grievances', JSON.stringify(updated));
    }

    addNotification(selectedGrievance.employee, 'info', `Grievance update: ${selectedGrievance.id}`,
      `Your grievance "${selectedGrievance.subject}" was updated to ${statusVal} by HR.`
    );

    setSelectedGrievance(null);
    setReplyText('');
  };

  return (
    <div className="module-page">
      <div className="employee-page-title">
        <div>
          <span>HR HELP DESK</span>
          <h1>Employee Grievances</h1>
          <p>Audit raised employee issues, prioritize tickets, and provide feedback threads.</p>
        </div>
      </div>

      <div className="card" style={{ padding: '20px' }}>
        <div className="history-head">
          <h3>Grievance Inbox</h3>
          <div className="history-filters">
            <select value={filterCategory} onChange={e => setFilterCategory(e.target.value)}>
              <option value="All">Category: All</option>
              {categories.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </div>
        </div>

        <div className="table-scroll" style={{ marginTop: '15px' }}>
          <table>
            <thead>
              <tr>
                <th scope="col">Ticket ID</th>
                <th scope="col">Employee</th>
                <th scope="col">Category</th>
                <th scope="col">Subject</th>
                <th scope="col">Priority</th>
                <th scope="col">Status</th>
                <th scope="col">Action</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(g => (
                <tr key={g.id}>
                  <td><b>{g.id}</b></td>
                  <td>{g.employee}</td>
                  <td><span className="project-pill">{g.category}</span></td>
                  <td>{g.subject}</td>
                  <td>
                    <span style={{
                      padding: '3px 6px', borderRadius: '5px', fontSize: '9px', fontWeight: '600',
                      background: g.priority === 'High' ? '#ffe8ec' : g.priority === 'Medium' ? '#fff0dc' : '#e6f2ff',
                      color: g.priority === 'High' ? '#bd4e5d' : g.priority === 'Medium' ? '#a86b13' : '#377dc0'
                    }}>{g.priority || 'Medium'}</span>
                  </td>
                  <td>
                    <span className={`status-pill ${g.status.toLowerCase().replace(' ', '-')}`} style={{
                      background: g.status === 'Resolved' || g.status === 'Closed' ? '#e2f7ef' : g.status === 'In Progress' ? '#e7f2ff' : '#fff0dc',
                      color: g.status === 'Resolved' || g.status === 'Closed' ? '#16855f' : g.status === 'In Progress' ? '#377dc0' : '#a86b13'
                    }}>
                      {g.status}
                    </span>
                  </td>
                  <td>
                    <button className="primary" style={{ padding: '5px 10px', fontSize: '9px' }} onClick={() => openReview(g)}>
                      Manage
                    </button>
                  </td>
                </tr>
              ))}
              {!filtered.length && (
                <tr>
                  <td colSpan="7" style={{ textAlign: 'center', padding: '20px', color: '#aaa' }}>
                    No tickets found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {selectedGrievance && (
        <div className="modal-backdrop">
          <div className="grievance-modal" style={{ width: 'min(600px, 100%)' }}>
            <div className="modal-title">
              <div>
                <span><MessageSquareWarning /></span>
                <div>
                  <h2>Manage Ticket: {selectedGrievance.id}</h2>
                  <p>Category: {selectedGrievance.category} · Employee: {selectedGrievance.employee}</p>
                </div>
              </div>
              <button type="button" onClick={() => setSelectedGrievance(null)}><X /></button>
            </div>
            
            <div className="modal-body" style={{ maxHeight: '60vh', overflowY: 'auto' }}>
              <div style={{ background: '#f8f7fb', padding: '12px', border: '1px solid #e9e7ee', borderRadius: '8px', fontSize: '11px', marginBottom: '15px' }}>
                <span style={{ display: 'block', color: '#888', marginBottom: '4px' }}>Original Issue:</span>
                <strong style={{ display: 'block', fontSize: '12px', marginBottom: '5px' }}>{selectedGrievance.subject}</strong>
                <p style={{ margin: 0, whiteSpace: 'pre-wrap' }}>{selectedGrievance.description}</p>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '15px' }}>
                <label className="field">
                  <span>Ticket Status</span>
                  <select value={statusVal} onChange={e => setStatusVal(e.target.value)}>
                    <option value="Open">Open (Awaiting Review)</option>
                    <option value="In Progress">In Progress (HR Investigation)</option>
                    <option value="Resolved">Resolved</option>
                    <option value="Closed">Closed</option>
                  </select>
                </label>
                <label className="field">
                  <span>Priority Tier</span>
                  <select value={priorityVal} onChange={e => setPriorityVal(e.target.value)}>
                    <option value="Low">Low</option>
                    <option value="Medium">Medium</option>
                    <option value="High">High</option>
                  </select>
                </label>
              </div>

              {selectedGrievance.history && (
                <div style={{ marginTop: '15px', borderTop: '1px solid #efedf2', paddingTop: '15px' }}>
                  <h4 style={{ margin: '0 0 8px', fontSize: '11px', color: '#888' }}>Conversation History</h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {selectedGrievance.history.map((h, i) => (
                      <div key={i} style={{ padding: '8px', borderRadius: '6px', background: h.sender === 'HR Manager' ? '#eeeaff' : '#f5f4f8', fontSize: '10px' }}>
                        <b>{h.sender}: </b>{h.message} <small style={{ float: 'right', color: '#888' }}>{h.timestamp}</small>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <label className="field" style={{ marginTop: '15px' }}>
                <span>Send reply to employee</span>
                <textarea value={replyText} onChange={e => setReplyText(e.target.value)} placeholder="Type your response to update the employee..." style={{ height: '70px' }} />
              </label>
            </div>

            <div className="modal-actions">
              <button type="button" onClick={() => setSelectedGrievance(null)}>Close</button>
              <button type="button" className="primary" onClick={handleUpdate}>Update Ticket Details</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function HRPayrollModule() {
  const [employeesList, setEmployeesList] = useState(getEmployees);
  const [month, setMonth] = useState('2026-06');
  const [toast, setToast] = useState('');
  const [payrollData, setPayrollData] = useState([]);
  const [payrollLoading, setPayrollLoading] = useState(false);
  const [payrollError, setPayrollError] = useState('');

  useEffect(() => {
    let active = true;
    const [from, to] = month.split('-').map(Number);
    const fromDate = `${from}-${String(to).padStart(2, '0')}-01`;
    const lastDay = new Date(from, to, 0).getDate();
    const toDate = `${from}-${String(to).padStart(2, '0')}-${lastDay}`;

    const verified = employeesList.filter(e => e.status === 'Verified');
    setPayrollLoading(true);

    Promise.all(verified.map(emp =>
      api.get('/api/v1/production/payroll', {
        params: { employeeRecordId: emp.id, from: fromDate, to: toDate }
      }).then(res => ({ ...res, employee: emp }))
        .catch(err => ({ error: err.message || 'Failed to load payroll', employee: emp }))
    ))
      .then(results => {
        if (!active) return;
        setPayrollData(results);
        setPayrollLoading(false);
      })
      .catch(err => {
        if (!active) return;
        setPayrollError(err.message || 'Unable to load payroll data.');
        setPayrollLoading(false);
      });
    return () => { active = false; };
  }, [month, employeesList]);

  const handleSendPayslip = (p) => {
    addNotification(p.employee.name, 'info', 'Payslip Issued', `Your payslip for ${p.periodStart || 'this month'} has been published by HR Payroll.`);
    setToast(`Payslip for ${p.employee.name} issued and dispatched successfully!`);
    setTimeout(() => setToast(''), 3000);
  };

  const handleDownloadPdf = (p) => {
    const details = {
      employeeName: p.employee.name,
      employeeId: p.employeeRecordId || p.employee.id,
      role: p.employee.role,
      department: p.employee.department || 'Data Operations',
      basic: p.baseEarning || 0,
      allowances: Math.round((p.baseEarning || 0) * 0.15),
      deductions: p.lagDeduction || 0,
      net: p.baseEarning || 0,
      period: `${p.periodStart} to ${p.periodEnd}`,
      credit: p.periodEnd,
      target: `${p.achievementPercent || 0}%`,
      lag: p.approvedQuantityTotal || 0,
      month: p.periodStart
    };
    makePayslipPdf(details);
  };

  const exportCSV = () => {
    let csvContent = "data:text/csv;charset=utf-8,";
    csvContent += "Employee ID,Name,Role,Employee Record ID,Base Earning,Approved Quantity,Achievement %,Flagged for Review,Period\n";
    payrollData.forEach(p => {
      csvContent += `${p.employee.id},${p.employee.name},${p.employee.role},${p.employeeRecordId || p.employee.id},${p.baseEarning || 0},${p.approvedQuantityTotal || 0},${p.achievementPercent || 0}%,${p.flagForReview ? 'Yes' : 'No'},${p.periodStart || ''} to ${p.periodEnd || ''}\n`;
    });
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Vidyaatech_Payroll_${month}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="module-page">
      <div className="employee-page-title">
        <div>
          <span>PAYROLL OPERATIONS</span>
          <h1>Salary & Payslip Workspace</h1>
          <p>Audit and execute monthly salary disbursements, generate PDFs, and dispatch statements.</p>
        </div>
        <div style={{ display: 'flex', gap: '8px' }}>
          <button className="outline" onClick={exportCSV}>
            <Download size={15} /> Export Payroll CSV
          </button>
        </div>
      </div>

      {payrollLoading && (
        <div className="production-message"><span>Loading payroll data for all employees...</span></div>
      )}
      {payrollError && (
        <div className="production-message error"><CircleAlert/>{payrollError}</div>
      )}

      <div className="card" style={{ padding: '20px' }}>
        <div className="history-head">
          <h3>Payroll Run Summary</h3>
          <div className="history-filters">
            <label>
              <CalendarDays size={14} />
              <input type="month" value={month} onChange={e => setMonth(e.target.value)} />
            </label>
          </div>
        </div>

        <div className="table-scroll" style={{ marginTop: '15px' }}>
          <table className="production-table">
            <thead>
              <tr>
                <th scope="col">Employee Name</th>
                <th scope="col">Role</th>
                <th scope="col" className="number-cell">Working Days</th>
                <th scope="col" className="number-cell">Paid Leave</th>
                <th scope="col" className="number-cell">Unpaid Leave</th>
                <th scope="col" className="number-cell">Base Earning</th>
                <th scope="col" className="number-cell">Unpaid Deduction</th>
                <th scope="col" className="number-cell">Achievement %</th>
                <th scope="col">Flagged for Review</th>
                <th scope="col">Actions</th>
              </tr>
            </thead>
            <tbody>
              {payrollData.length === 0 && !payrollLoading ? (
                <tr>
                  <td colSpan="10" style={{ textAlign: 'center', padding: '20px', color: '#aaa' }}>
                    No payroll records found for this period.
                  </td>
                </tr>
              ) : payrollData.map(p => {
                const emp = p.employee;
                return (
                  <tr key={emp.id}>
                    <td>
                      <div className="person">
                        <span style={{ background: emp.tint }}>{emp.avatar}</span>
                        <b>{emp.name}</b>
                      </div>
                    </td>
                    <td>{emp.role}</td>
                    <td className="number-cell">{p.workingDays || '—'}</td>
                    <td className="number-cell">{p.paidLeave || '—'}</td>
                    <td className="number-cell">{p.unpaidLeave || '—'}</td>
                    <td className="number-cell">₹{(p.baseEarning || 0).toLocaleString('en-IN')}</td>
                    <td className="number-cell">₹{(p.unpaidDeduction || 0).toLocaleString('en-IN')}</td>
                    <td className="number-cell"><b>{p.achievementPercent || 0}%</b></td>
                    <td>
                      <span className={`flag-chip ${p.flagForReview ? 'flagged' : 'clear'}`} role="status" aria-label={p.flagForReview ? 'Flagged for HR review' : 'Clear for payroll'}>
                        {p.flagForReview ? <CircleAlert size={13}/> : <CheckCircle2 size={13}/>}
                        {p.flagForReview ? 'Flagged' : 'Clear'}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button className="outline" style={{ padding: '5px 8px', fontSize: '9px' }} onClick={() => handleDownloadPdf(p)}>
                          <Download size={12} /> PDF
                        </button>
                        <button className="primary" style={{ padding: '5px 8px', fontSize: '9px' }} onClick={() => handleSendPayslip(p)}>
                          Publish
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
      {toast && <div className="toast"><CheckCircle2 size={18}/>{toast}</div>}
    </div>
  );
}

function HRDirectoryModule() {
  const [employeesList, setEmployeesList] = useState(getEmployees);
  const [editingEmp, setEditingEmp] = useState(null);
  const [editForm, setEditForm] = useState({
    role: '', project: '', department: '', phone: '', status: ''
  });

  const handleEditOpen = (emp) => {
    setEditingEmp(emp);
    setEditForm({
      role: emp.role,
      project: emp.project,
      department: emp.department || 'Data Operations',
      phone: emp.phone || '',
      status: emp.status || 'Verified'
    });
  };

  const handleEditSave = (e) => {
    e.preventDefault();
    const updated = employeesList.map(emp => {
      if (emp.email === editingEmp.email) {
        return {
          ...emp,
          role: editForm.role,
          project: editForm.project,
          department: editForm.department,
          phone: editForm.phone,
          status: editForm.status
        };
      }
      return emp;
    });

    setEmployeesList(updated);

    if (editingEmp.role !== editForm.role) {
      addNotification(editingEmp.name, 'info', 'Role Transfer Executed', `Your role has been updated to ${editForm.role} by HR.`);
    }

    setEditingEmp(null);
  };

  const handleToggleStatus = (emp) => {
    const newStatus = emp.status === 'Terminated' ? 'Verified' : 'Terminated';
    const updated = employeesList.map(e => {
      if (e.email === emp.email) {
        return { ...e, status: newStatus };
      }
      return e;
    });
    setEmployeesList(updated);
    addNotification(emp.name, 'info', newStatus === 'Terminated' ? 'Account Deactivated' : 'Account Re-activated',
      `Your account status has been changed to ${newStatus} by HR.`
    );
  };

  return (
    <div className="module-page">
      <div className="employee-page-title">
        <div>
          <span>EMPLOYEE DIRECTORY</span>
          <h1>Vidyaatech Staff Registry</h1>
          <p>Manage employee records, update job assignments, base pay rates, and manage exits.</p>
        </div>
      </div>

      <div className="card" style={{ padding: '20px' }}>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Employee Details</th>
                <th>Department</th>
                <th>Role & Project</th>
                <th>Joined Date</th>
                <th>Base Pay</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {employeesList.map(emp => (
                <tr key={emp.email}>
                  <td>
                    <div className="person">
                      <span style={{ background: emp.tint }}>{emp.avatar}</span>
                      <div>
                        <b>{emp.name}</b>
                        <small>{emp.email}</small>
                      </div>
                    </div>
                  </td>
                  <td>{emp.department}</td>
                  <td>
                    <div><b>{emp.role}</b></div>
                    <span className="project-pill" style={{ marginTop: '3px', display: 'inline-block' }}>{emp.project}</span>
                  </td>
                  <td>{emp.joinedDate}</td>
                  <td>₹—</td>
                  <td>
                    <span className={`status-pill ${emp.status.toLowerCase().replace(' ', '-')}`} style={{
                      background: emp.status === 'Verified' ? '#e2f7ef' : emp.status === 'Terminated' ? '#ffe8ec' : '#fff0dc',
                      color: emp.status === 'Verified' ? '#16855f' : emp.status === 'Terminated' ? '#bd4e5d' : '#a86b13'
                    }}>
                      {emp.status}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <button className="outline" style={{ padding: '5px 8px', fontSize: '9px' }} onClick={() => handleEditOpen(emp)}>
                        Edit Job
                      </button>
                      <button className="outline" style={{
                        padding: '5px 8px', fontSize: '9px',
                        background: emp.status === 'Terminated' ? '#e1f7ef' : '#ffeef0',
                        color: emp.status === 'Terminated' ? '#16855f' : '#d05766',
                        borderColor: emp.status === 'Terminated' ? '#c1e9db' : '#ffd6dc'
                      }} onClick={() => handleToggleStatus(emp)}>
                        {emp.status === 'Terminated' ? 'Re-activate' : 'Terminate'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {editingEmp && (
        <div className="modal-backdrop">
          <form className="grievance-modal" onSubmit={handleEditSave}>
            <div className="modal-title">
              <div>
                <span><Users /></span>
                <div>
                  <h2>Edit Employee Job details</h2>
                  <p>{editingEmp.name}</p>
                </div>
              </div>
              <button type="button" onClick={() => setEditingEmp(null)}><X /></button>
            </div>
            
            <div className="modal-body">
              <div className="form-grid">
                <label className="field">
                  <span>Assigned Role</span>
                  <select value={editForm.role} onChange={e => setEditForm({ ...editForm, role: e.target.value })}>
                    {['Associate', 'Senior Associate', 'Quality Analyst', 'Team Lead', 'Project Manager'].map(r => (
                      <option key={r} value={r}>{r}</option>
                    ))}
                  </select>
                </label>
                
                <label className="field">
                  <span>Assigned Project</span>
                  <select value={editForm.project} onChange={e => setEditForm({ ...editForm, project: e.target.value })}>
                    {['None', 'Atlas Data Labelling', 'Orion Catalog Audit', 'Nimbus Validation', 'Quartz Transcription'].map(p => (
                      <option key={p} value={p}>{p}</option>
                    ))}
                  </select>
                </label>

                <label className="field">
                  <span>Department</span>
                  <select value={editForm.department} onChange={e => setEditForm({ ...editForm, department: e.target.value })}>
                    {['Data Operations', 'Quality Assurance', 'Quality Control', 'Human Resources'].map(d => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </label>

                <label className="field">
                  <span>Contact Number</span>
                  <input type="text" value={editForm.phone} onChange={e => setEditForm({ ...editForm, phone: e.target.value })} />
                </label>

                <label className="field">
                  <span>Employment Status</span>
                  <select value={editForm.status} onChange={e => setEditForm({ ...editForm, status: e.target.value })}>
                    <option value="Verified">Active / Verified</option>
                    <option value="Pending Verification">Pending Verification</option>
                    <option value="Terminated">Terminated / Exited</option>
                  </select>
                </label>
              </div>
            </div>

            <div className="modal-actions">
              <button type="button" onClick={() => setEditingEmp(null)}>Cancel</button>
              <button type="submit" className="primary">Save Changes</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function HRReportsModule() {
  const [emps, setEmps] = useState([]);
  const [leaves, setLeaves] = useState([]);
  const [grievances, setGrievances] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [activeTab, setActiveTab] = useState('master');

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      api.get('/api/v1/reports/payroll').catch(() => ({ data: { items: [] } })),
      api.get('/api/v1/reports/leave').catch(() => ({ data: { items: [] } })),
    ])
      .then(([payrollRes, leaveRes]) => {
        if (!active) return;
        setEmps((payrollRes && payrollRes.data && payrollRes.data.items) || []);
        setLeaves((leaveRes && leaveRes.data && leaveRes.data.items) || []);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setEmps([]);
        setLeaves([]);
        setError(err.message || 'Failed to load HR reports.');
        setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const exportCSV = (type) => {
    let csvContent = "data:text/csv;charset=utf-8,";

    if (type === 'master') {
      csvContent += "Employee ID,Name,Role,Email,Department,Status,Joined Date\n";
      emps.forEach(e => {
        csvContent += `${e.id || e.employeeRecordId},${e.name || e.employeeName},${e.role || e.designation},${e.email},${e.department},${e.status},${e.joinedDate || e.createdAt}\n`;
      });
    } else if (type === 'leaves') {
      csvContent += "Leave ID,Employee Name,Leave Type,Start Date,End Date,Reason,Status\n";
      leaves.forEach(l => {
        csvContent += `${l.id},${l.employeeName},${l.type},${l.startDate},${l.endDate},${l.reason},${l.status}\n`;
      });
    } else {
      csvContent += "Grievance ID,Employee,Category,Subject,Status,Date\n";
      grievances.forEach(g => {
        csvContent += `${g.id},${g.employee},${g.category},${g.subject},${g.status},${g.date}\n`;
      });
    }

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `Vidyaatech_${type}_Report.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="module-page">
      <div className="employee-page-title">
        <div>
          <span>REPORTS GENERATOR</span>
          <h1>HR Auditing & Analytics Reports</h1>
          <p>Extract master spreadsheets of personnel, attendance records, leave logs, and grievance actions.</p>
        </div>
      </div>

      <div className="card" style={{ padding: '20px' }}>
        <div style={{ display: 'flex', borderBottom: '1px solid #efedf2', marginBottom: '15px', gap: '20px' }}>
          <button style={{
            border: 0, background: 'transparent', padding: '10px 5px', fontSize: '12px', fontWeight: '600', cursor: 'pointer',
            borderBottom: activeTab === 'master' ? '2px solid #7557f6' : '2px solid transparent',
            color: activeTab === 'master' ? '#7557f6' : '#aaa'
          }} onClick={() => setActiveTab('master')}>Master Employee Directory</button>
          
          <button style={{
            border: 0, background: 'transparent', padding: '10px 5px', fontSize: '12px', fontWeight: '600', cursor: 'pointer',
            borderBottom: activeTab === 'leaves' ? '2px solid #7557f6' : '2px solid transparent',
            color: activeTab === 'leaves' ? '#7557f6' : '#aaa'
          }} onClick={() => setActiveTab('leaves')}>Leave Logs</button>
          
          <button style={{
            border: 0, background: 'transparent', padding: '10px 5px', fontSize: '12px', fontWeight: '600', cursor: 'pointer',
            borderBottom: activeTab === 'grievances' ? '2px solid #7557f6' : '2px solid transparent',
            color: activeTab === 'grievances' ? '#7557f6' : '#aaa'
          }} onClick={() => setActiveTab('grievances')}>Grievances Audit Trail</button>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '15px' }}>
          <button className="primary" onClick={() => exportCSV(activeTab)}>
            <Download size={15} /> Export Selected Sheet to CSV
          </button>
        </div>

        <div className="table-scroll">
          {activeTab === 'master' && (
            <table>
              <thead>
                <tr>
                  <th>Employee ID</th>
                  <th>Name</th>
                  <th>Role</th>
                  <th>Email</th>
                  <th>Department</th>
                  <th>Base Pay</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {emps.map(e => (
                  <tr key={e.email}>
                    <td><b>{e.id}</b></td>
                    <td>{e.name}</td>
                    <td>{e.role}</td>
                    <td>{e.email}</td>
                    <td>{e.department}</td>
                    <td>₹—</td>
                    <td>{e.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeTab === 'leaves' && (
            <table>
              <thead>
                <tr>
                  <th>Leave ID</th>
                  <th>Employee Name</th>
                  <th>Leave Type</th>
                  <th>Dates</th>
                  <th>Reason</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {leaves.map(l => (
                  <tr key={l.id}>
                    <td><b>{l.id}</b></td>
                    <td>{l.employeeName}</td>
                    <td>{l.type} Leave</td>
                    <td>{l.startDate} to {l.endDate}</td>
                    <td>{l.reason}</td>
                    <td>{l.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeTab === 'grievances' && (
            <table>
              <thead>
                <tr>
                  <th>Grievance ID</th>
                  <th>Employee</th>
                  <th>Category</th>
                  <th>Subject</th>
                  <th>Status</th>
                  <th>Raised Date</th>
                </tr>
              </thead>
              <tbody>
                {grievances.map(g => (
                  <tr key={g.id}>
                    <td><b>{g.id}</b></td>
                    <td>{g.employee}</td>
                    <td>{g.category}</td>
                    <td>{g.subject}</td>
                    <td>{g.status}</td>
                    <td>{g.date}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}


function PMDashboardModule({ currentUser }) {
  const projectsList = getProjects().filter(p => p.department === currentUser.department);
  const emps = getEmployees().filter(e => e.status === 'Verified' && e.department === currentUser.department);
  const qaRecords = getQARecords();
  
  const activeProjectsCount = projectsList.filter(p => p.status === 'Active').length;
  const completedProjectsCount = projectsList.filter(p => p.status === 'Completed').length;
  
  const assignedEmpEmails = new Set();
  projectsList.forEach(p => {
    if (p.status === 'Active') {
      p.subProjects.forEach(sub => {
        if (sub.status === 'Active' && sub.employees) {
          sub.employees.forEach(email => assignedEmpEmails.add(email));
        }
      });
    }
  });
  
  const pendingQC = qaRecords.filter(r => r.status === 'Pending').length;
  const totalLag = emps.reduce((acc, e) => acc + (e.lag || 0), 0);

  return (
    <div className="module-page">
      <div className="employee-page-title">
        <div>
          <span>PM PORTAL</span>
          <h1>Project Operations Dashboard</h1>
          <p>Department: <strong>{currentUser.department}</strong> · Target metrics and resource optimization.</p>
        </div>
      </div>

      <section className="metrics" style={{ gridTemplateColumns: 'repeat(5, 1fr)', marginBottom: '20px' }}>
        <Metric icon={FolderKanban} label="Active Projects" value={activeProjectsCount} sub={`${completedProjectsCount} Completed`} tone="purple" />
        <Metric icon={Users} label="Resources Assigned" value={assignedEmpEmails.size} sub="Active personnel" tone="green" />
        <Metric icon={ShieldCheck} label="Pending QC Reviews" value={pendingQC} sub="Awaiting validation" tone="orange" />
        <Metric icon={Clock3} label="Total Lag Accumulated" value={totalLag} sub="Units behind target" tone="red" />
        <Metric icon={Target} label="Target Achievement" value="92.6%" sub="Current monthly avg" tone="blue" />
      </section>

      <section className="grid-main" style={{ gridTemplateColumns: '1.2fr 0.8fr', gap: '16px' }}>
        <div className="card" style={{ padding: '20px' }}>
          <div className="card-head">
            <div>
              <h2>Project Progress Summary</h2>
              <p>Output logs against active daily targets</p>
            </div>
          </div>
          <div style={{ marginTop: '20px' }} className="project-list">
            {projectsList.filter(p => p.status === 'Active').map(p => {
              let dailyTargetTotal = 0;
              p.subProjects.forEach(sub => {
                if (sub.status === 'Active') dailyTargetTotal += sub.dailyTarget;
              });
              return (
                <div className="project-row" key={p.id} style={{ gridTemplateColumns: '38px 1.5fr 1fr 1.2fr 25px' }}>
                  <span className="project-logo" style={{ background: p.color || '#7c5cff' }}>{p.name[0]}</span>
                  <div className="project-name">
                    <b>{p.name}</b>
                    <small>{p.code}</small>
                  </div>
                  <div>
                    <small>Daily Target</small>
                    <b>{dailyTargetTotal} units</b>
                  </div>
                  <div className="progress-wrap">
                    <div>
                      <span>{p.type}</span>
                    </div>
                    <div className="progress">
                      <i style={{ width: '85%', background: p.color || '#7c5cff' }} />
                    </div>
                  </div>
                  <button className="icon-btn"><ChevronRight /></button>
                </div>
              );
            })}
          </div>
        </div>

        <div className="card" style={{ padding: '20px' }}>
          <div className="card-head">
            <div>
              <h2>Productivity Trend</h2>
              <p>Daily operational health chart</p>
            </div>
          </div>
          <div style={{ marginTop: '20px' }}>
            <SparkChart />
          </div>
        </div>
      </section>
    </div>
  );
}

function PMProjectsModule({ currentUser }) {
  const [projectsList, setProjectsList] = useState(getProjects);
  const [activeTab, setActiveTab] = useState('projects');
  
  const [selectedProj, setSelectedProj] = useState(null);
  const [selectedSub, setSelectedSub] = useState(null);

  const [projModalOpen, setProjModalOpen] = useState(false);
  const [subModalOpen, setSubModalOpen] = useState(false);

  const [projForm, setProjForm] = useState({
    name: '', client: '', code: '', type: '', startDate: '', endDate: '', status: 'Active', description: '', color: '#7c5cff'
  });
  
  const [subForm, setSubForm] = useState({
    name: '', description: '', dailyTarget: 100, weeklyTarget: 500, monthlyTarget: 2000, unit: 'items', priority: 'Medium', status: 'Active'
  });

  const departmentProjects = projectsList.filter(p => p.department === currentUser.department);

  const openNewProjModal = () => {
    setProjForm({
      name: '', client: '', code: '', type: '', startDate: new Date().toISOString().slice(0,10), endDate: '', status: 'Active', description: '', color: '#7c5cff'
    });
    setSelectedProj(null);
    setProjModalOpen(true);
  };

  const openEditProjModal = (p) => {
    setSelectedProj(p);
    setProjForm({
      name: p.name, client: p.client || '', code: p.code, type: p.type || '', startDate: p.startDate || '', endDate: p.endDate || '', status: p.status, description: p.description || '', color: p.color || '#7c5cff'
    });
    setProjModalOpen(true);
  };

  const handleProjSubmit = (e) => {
    e.preventDefault();
    let updated;
    if (selectedProj) {
      updated = projectsList.map(p => {
        if (p.id === selectedProj.id) {
          return {
            ...p,
            name: projForm.name,
            client: projForm.client,
            code: projForm.code,
            type: projForm.type,
            startDate: projForm.startDate,
            endDate: projForm.endDate,
            status: projForm.status,
            description: projForm.description,
            color: projForm.color
          };
        }
        return p;
      });
      logPMAction(currentUser.name, 'Project Updated', `Modified details of project ${projForm.name} (${projForm.code})`);
    } else {
      const newProj = {
        id: 'PROJ-' + Math.random().toString(36).substring(2, 9).toUpperCase(),
        name: projForm.name,
        client: projForm.client,
        code: projForm.code,
        type: projForm.type,
        startDate: projForm.startDate,
        endDate: projForm.endDate,
        status: projForm.status,
        description: projForm.description,
        color: projForm.color,
        department: currentUser.department,
        subProjects: []
      };
      updated = [newProj, ...projectsList];
      logPMAction(currentUser.name, 'Project Created', `Created new project ${projForm.name} (${projForm.code})`);
      addNotification(currentUser.name, 'info', 'New Project Launched', `Project ${projForm.name} has been created in your department.`);
    }

    setProjectsList(updated);
    saveProjects(updated);
    setProjModalOpen(false);
  };

  const handleArchiveProj = (proj) => {
    const updated = projectsList.map(p => {
      if (p.id === proj.id) {
        return { ...p, status: 'Archived' };
      }
      return p;
    });
    setProjectsList(updated);
    saveProjects(updated);
    logPMAction(currentUser.name, 'Project Archived', `Archived project ${proj.name}`);
  };

  const manageSubprojects = (p) => {
    setSelectedProj(p);
    setActiveTab('subprojects');
  };

  const openNewSubModal = () => {
    setSubForm({
      name: '', description: '', dailyTarget: 100, weeklyTarget: 500, monthlyTarget: 2000, unit: 'items', priority: 'Medium', status: 'Active'
    });
    setSelectedSub(null);
    setSubModalOpen(true);
  };

  const openEditSubModal = (sub) => {
    setSelectedSub(sub);
    setSubForm({
      name: sub.name, description: sub.description || '', dailyTarget: sub.dailyTarget, weeklyTarget: sub.weeklyTarget || 500, monthlyTarget: sub.monthlyTarget || 2000, unit: sub.unit || 'items', priority: sub.priority || 'Medium', status: sub.status || 'Active'
    });
    setSubModalOpen(true);
  };

  const handleSubSubmit = (e) => {
    e.preventDefault();
    let updated;
    const projectSubProjects = [...selectedProj.subProjects];

    if (selectedSub) {
      const idx = projectSubProjects.findIndex(s => s.id === selectedSub.id);
      projectSubProjects[idx] = {
        ...projectSubProjects[idx],
        name: subForm.name,
        description: subForm.description,
        dailyTarget: Number(subForm.dailyTarget),
        weeklyTarget: Number(subForm.weeklyTarget),
        monthlyTarget: Number(subForm.monthlyTarget),
        unit: subForm.unit,
        priority: subForm.priority,
        status: subForm.status
      };
      
      updated = projectsList.map(p => {
        if (p.id === selectedProj.id) {
          return { ...p, subProjects: projectSubProjects };
        }
        return p;
      });
      logPMAction(currentUser.name, 'Sub-Project Updated', `Modified sub-project ${subForm.name} in project ${selectedProj.name}`);
    } else {
      const newSub = {
        id: 'SUB-' + Math.random().toString(36).substring(2, 9).toUpperCase(),
        name: subForm.name,
        description: subForm.description,
        employees: [],
        qcs: [],
        priority: subForm.priority,
        status: subForm.status,
        dailyTarget: Number(subForm.dailyTarget),
        weeklyTarget: Number(subForm.weeklyTarget),
        monthlyTarget: Number(subForm.monthlyTarget),
        unit: subForm.unit,
        startDate: new Date().toISOString().slice(0,10),
        endDate: ''
      };
      projectSubProjects.push(newSub);
      updated = projectsList.map(p => {
        if (p.id === selectedProj.id) {
          return { ...p, subProjects: projectSubProjects };
        }
        return p;
      });
      logPMAction(currentUser.name, 'Sub-Project Created', `Added sub-project ${subForm.name} to project ${selectedProj.name}`);
    }

    setProjectsList(updated);
    saveProjects(updated);
    
    const updatedProj = updated.find(p => p.id === selectedProj.id);
    setSelectedProj(updatedProj);
    
    setSubModalOpen(false);
  };

  const handleArchiveSub = (sub) => {
    const projectSubProjects = selectedProj.subProjects.map(s => {
      if (s.id === sub.id) {
        return { ...s, status: 'Archived' };
      }
      return s;
    });

    const updated = projectsList.map(p => {
      if (p.id === selectedProj.id) {
        return { ...p, subProjects: projectSubProjects };
      }
      return p;
    });

    setProjectsList(updated);
    saveProjects(updated);
    
    const updatedProj = updated.find(p => p.id === selectedProj.id);
    setSelectedProj(updatedProj);
    logPMAction(currentUser.name, 'Sub-Project Archived', `Archived sub-project ${sub.name}`);
  };

  return (
    <div className="module-page">
      <div className="employee-page-title">
        <div>
          <span>PM PORTAL</span>
          <h1>{activeTab === 'projects' ? 'Project Management Registry' : `Manage Project: ${selectedProj?.name}`}</h1>
          <p>
            {activeTab === 'projects' 
              ? 'Configure project codes, client lists, department roles and priorities.' 
              : 'Add sub-task modules, assign targets, and define KPIs.'}
          </p>
        </div>
        <div>
          {activeTab === 'projects' ? (
            <button className="primary" onClick={openNewProjModal}>
              <Plus size={16} /> Launch New Project
            </button>
          ) : (
            <div style={{ display: 'flex', gap: '8px' }}>
              <button className="outline" onClick={() => setActiveTab('projects')}>
                <ArrowLeft size={16} /> Back to Projects
              </button>
              <button className="primary" onClick={openNewSubModal}>
                <Plus size={16} /> Add Sub-Project
              </button>
            </div>
          )}
        </div>
      </div>

      {activeTab === 'projects' ? (
        <div className="card" style={{ padding: '20px' }}>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Project Code</th>
                  <th>Project Details</th>
                  <th>Client</th>
                  <th>Type</th>
                  <th>Launch Date</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {departmentProjects.map(p => (
                  <tr key={p.id}>
                    <td><code style={{ background: '#f5f4f8', padding: '3px 6px', borderRadius: '4px' }}>{p.code}</code></td>
                    <td>
                      <div className="person">
                        <span style={{ background: p.color || '#7c5cff', color: 'white' }}>{p.name[0]}</span>
                        <div>
                          <b>{p.name}</b>
                          <small>{p.subProjects?.length || 0} sub-projects</small>
                        </div>
                      </div>
                    </td>
                    <td>{p.client}</td>
                    <td>{p.type}</td>
                    <td>{p.startDate}</td>
                    <td>
                      <span className={`status-pill ${p.status.toLowerCase().replace(' ', '-')}`} style={{
                        background: p.status === 'Active' ? '#e2f7ef' : p.status === 'On Hold' ? '#fff0dc' : '#ffe8ec',
                        color: p.status === 'Active' ? '#16855f' : p.status === 'On Hold' ? '#a86b13' : '#bd4e5d'
                      }}>
                        {p.status}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button className="outline" style={{ padding: '5px 8px', fontSize: '9px' }} onClick={() => manageSubprojects(p)}>
                          Sub-Tasks
                        </button>
                        <button className="outline" style={{ padding: '5px 8px', fontSize: '9px' }} onClick={() => openEditProjModal(p)}>
                          Edit
                        </button>
                        <button className="outline text-danger" style={{ padding: '5px 8px', fontSize: '9px', color: '#bd4e5d', borderColor: '#ffd6dc' }} onClick={() => handleArchiveProj(p)}>
                          Archive
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!departmentProjects.length && (
                  <tr>
                    <td colSpan="7" style={{ textAlign: 'center', padding: '20px', color: '#aaa' }}>
                      No projects registered for your department.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="card" style={{ padding: '20px' }}>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Sub-Project Name</th>
                  <th>Description</th>
                  <th>Daily Target</th>
                  <th>Unit</th>
                  <th>Priority</th>
                  <th>Assigned Resources</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {selectedProj.subProjects?.map(sub => (
                  <tr key={sub.id}>
                    <td><b>{sub.name}</b></td>
                    <td>{sub.description || '—'}</td>
                    <td><b>{sub.dailyTarget}</b></td>
                    <td>{sub.unit}</td>
                    <td>
                      <span style={{
                        padding: '3px 6px', borderRadius: '5px', fontSize: '9px', fontWeight: '600',
                        background: sub.priority === 'High' ? '#ffe8ec' : sub.priority === 'Medium' ? '#fff0dc' : '#e6f2ff',
                        color: sub.priority === 'High' ? '#bd4e5d' : sub.priority === 'Medium' ? '#a86b13' : '#377dc0'
                      }}>{sub.priority}</span>
                    </td>
                    <td>
                      <small style={{ display: 'block' }}>Employees: {(sub.employees || []).length}</small>
                      <small style={{ display: 'block', color: '#aaa' }}>QCs: {(sub.qcs || []).length}</small>
                    </td>
                    <td>
                      <span className={`status-pill ${sub.status.toLowerCase()}`} style={{
                        background: sub.status === 'Active' ? '#e2f7ef' : '#f0eff3',
                        color: sub.status === 'Active' ? '#16855f' : '#7d7885'
                      }}>
                        {sub.status}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: '6px' }}>
                        <button className="outline" style={{ padding: '5px 8px', fontSize: '9px' }} onClick={() => openEditSubModal(sub)}>
                          Edit
                        </button>
                        <button className="outline" style={{ padding: '5px 8px', fontSize: '9px', color: '#bd4e5d', borderColor: '#ffd6dc' }} onClick={() => handleArchiveSub(sub)}>
                          Archive
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!selectedProj.subProjects?.length && (
                  <tr>
                    <td colSpan="8" style={{ textAlign: 'center', padding: '20px', color: '#aaa' }}>
                      No sub-projects added yet. Click Add Sub-Project.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {projModalOpen && (
        <div className="modal-backdrop">
          <form className="grievance-modal" onSubmit={handleProjSubmit}>
            <div className="modal-title">
              <div>
                <span><FolderKanban /></span>
                <div>
                  <h2>{selectedProj ? 'Edit Project' : 'Launch New Project'}</h2>
                  <p>Configure client profile and dates</p>
                </div>
              </div>
              <button type="button" onClick={() => setProjModalOpen(false)}><X /></button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <Field label="Project Name" id="name" value={projForm.name} set={(k,v) => setProjForm({...projForm,[k]:v})} required />
                <Field label="Client Name" id="client" value={projForm.client} set={(k,v) => setProjForm({...projForm,[k]:v})} required />
                <Field label="Project Code / ID" id="code" value={projForm.code} set={(k,v) => setProjForm({...projForm,[k]:v})} required />
                <Field label="Project Type" id="type" value={projForm.type} set={(k,v) => setProjForm({...projForm,[k]:v})} required />
                <Field label="Start Date" id="startDate" type="date" value={projForm.startDate} set={(k,v) => setProjForm({...projForm,[k]:v})} required />
                <Field label="End Date (Optional)" id="endDate" type="date" value={projForm.endDate} set={(k,v) => setProjForm({...projForm,[k]:v})} optional />
                <SelectField label="Status" id="status" value={projForm.status} set={(k,v) => setProjForm({...projForm,[k]:v})} options={['Active', 'On Hold', 'Completed', 'Archived']} />
                <label className="field">
                  <span>Theme Color</span>
                  <input type="color" value={projForm.color} onChange={e => setProjForm({...projForm, color: e.target.value})} style={{ height: '38px', padding: '2px' }} />
                </label>
                <label className="field full">
                  <span>Project Description</span>
                  <textarea value={projForm.description} onChange={e => setProjForm({...projForm, description: e.target.value})} placeholder="Project scope, objectives..." style={{ height: '60px' }} />
                </label>
              </div>
            </div>
            <div className="modal-actions">
              <button type="button" onClick={() => setProjModalOpen(false)}>Cancel</button>
              <button type="submit" className="primary">{selectedProj ? 'Save Project' : 'Launch Project'}</button>
            </div>
          </form>
        </div>
      )}

      {subModalOpen && (
        <div className="modal-backdrop">
          <form className="grievance-modal" onSubmit={handleSubSubmit}>
            <div className="modal-title">
              <div>
                <span><Plus /></span>
                <div>
                  <h2>{selectedSub ? 'Edit Sub-Project & Targets' : 'Add Sub-Project'}</h2>
                  <p>Configure daily deliverables and target unit metrics</p>
                </div>
              </div>
              <button type="button" onClick={() => setSubModalOpen(false)}><X /></button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <Field label="Sub-Project Name" id="name" value={subForm.name} set={(k,v) => setSubForm({...subForm,[k]:v})} required />
                <Field label="Daily Production Target" id="dailyTarget" type="number" value={subForm.dailyTarget} set={(k,v) => setSubForm({...subForm,[k]:v})} required />
                <Field label="Weekly Target" id="weeklyTarget" type="number" value={subForm.weeklyTarget} set={(k,v) => setSubForm({...subForm,[k]:v})} required />
                <Field label="Monthly Target" id="monthlyTarget" type="number" value={subForm.monthlyTarget} set={(k,v) => setSubForm({...subForm,[k]:v})} required />
                <Field label="Measurement Unit (e.g. items, records, words)" id="unit" value={subForm.unit} set={(k,v) => setSubForm({...subForm,[k]:v})} required />
                <SelectField label="Priority Tier" id="priority" value={subForm.priority} set={(k,v) => setSubForm({...subForm,[k]:v})} options={['Low', 'Medium', 'High']} />
                <SelectField label="Status" id="status" value={subForm.status} set={(k,v) => setSubForm({...subForm,[k]:v})} options={['Active', 'On Hold', 'Completed', 'Archived']} />
                <label className="field full">
                  <span>Sub-Project Scope & Description</span>
                  <textarea value={subForm.description} onChange={e => setSubForm({...subForm, description: e.target.value})} placeholder="Deliverable details..." style={{ height: '60px' }} />
                </label>
              </div>
            </div>
            <div className="modal-actions">
              <button type="button" onClick={() => setSubModalOpen(false)}>Cancel</button>
              <button type="submit" className="primary">Save Configuration</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}

function PMAssignmentsModule({ currentUser }) {
  const [projectsList, setProjectsList] = useState(getProjects);
  const emps = getEmployees().filter(e => e.status === 'Verified' && e.department === currentUser.department);

  const [selectedProjId, setSelectedProjId] = useState('');
  const [selectedSubId, setSelectedSubId] = useState('');

  const departmentProjects = projectsList.filter(p => p.department === currentUser.department && p.status === 'Active');

  const selectedProj = useMemo(() => {
    return departmentProjects.find(p => p.id === selectedProjId) || null;
  }, [departmentProjects, selectedProjId]);

  const subProjects = useMemo(() => {
    return selectedProj ? selectedProj.subProjects.filter(s => s.status === 'Active') : [];
  }, [selectedProj]);

  const selectedSub = useMemo(() => {
    return subProjects.find(s => s.id === selectedSubId) || null;
  }, [subProjects, selectedSubId]);

  useEffect(() => {
    if (departmentProjects.length && !selectedProjId) {
      setSelectedProjId(departmentProjects[0].id);
    }
  }, [departmentProjects, selectedProjId]);

  useEffect(() => {
    if (subProjects.length) {
      setSelectedSubId(subProjects[0].id);
    } else {
      setSelectedSubId('');
    }
  }, [subProjects]);

  const handleToggleEmployee = (email, assign) => {
    const updatedSubProjects = selectedProj.subProjects.map(sub => {
      if (sub.id === selectedSubId) {
        const currentEmployees = sub.employees || [];
        const nextEmployees = assign 
          ? [...currentEmployees, email] 
          : currentEmployees.filter(e => e !== email);
        return { ...sub, employees: nextEmployees };
      }
      return sub;
    });

    const updatedProjects = projectsList.map(p => {
      if (p.id === selectedProjId) {
        return { ...p, subProjects: updatedSubProjects };
      }
      return p;
    });

    setProjectsList(updatedProjects);
    saveProjects(updatedProjects);

    const empObj = emps.find(e => e.email === email);
    if (empObj) {
      logPMAction(currentUser.name, assign ? 'Resource Assigned' : 'Resource Removed', 
        `${assign ? 'Assigned' : 'Removed'} ${empObj.name} to sub-project ${selectedSub.name}`);
      
      addNotification(empObj.name, 'info', assign ? 'New Project Assignment' : 'Assignment Revoked', 
        `You have been ${assign ? 'assigned to' : 'removed from'} sub-project "${selectedSub.name}" under ${selectedProj.name}.`);
    }
  };

  const handleToggleQC = (email, assign) => {
    const updatedSubProjects = selectedProj.subProjects.map(sub => {
      if (sub.id === selectedSubId) {
        const currentQCs = sub.qcs || [];
        const nextQCs = assign 
          ? [...currentQCs, email] 
          : currentQCs.filter(e => e !== email);
        return { ...sub, qcs: nextQCs };
      }
      return sub;
    });

    const updatedProjects = projectsList.map(p => {
      if (p.id === selectedProjId) {
        return { ...p, subProjects: updatedSubProjects };
      }
      return p;
    });

    setProjectsList(updatedProjects);
    saveProjects(updatedProjects);

    const empObj = emps.find(e => e.email === email);
    if (empObj) {
      logPMAction(currentUser.name, assign ? 'QC Assigned' : 'QC Removed', 
        `${assign ? 'Assigned' : 'Removed'} QC ${empObj.name} to sub-project ${selectedSub.name}`);
      
      addNotification(empObj.name, 'info', assign ? 'New QC Assignment' : 'QC Assignment Revoked', 
        `You have been ${assign ? 'assigned as QC reviewer for' : 'removed as QC reviewer for'} sub-project "${selectedSub.name}".`);
    }
  };

  return (
    <div className="module-page">
      <div className="employee-page-title">
        <div>
          <span>RESOURCE OPERATIONS</span>
          <h1>Staff & Quality Assignments</h1>
          <p>Allocate production associates and quality auditors to active sub-projects.</p>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: '16px' }}>
        <div className="card" style={{ padding: '20px', height: 'fit-content' }}>
          <h3>Select Task Alignment</h3>
          <p style={{ fontSize: '11px', color: '#777483', marginBottom: '15px' }}>
            Choose a target project and its sub-task to view active workforce allocations.
          </p>
          
          <label className="field" style={{ marginBottom: '15px' }}>
            <span>Active Project</span>
            <select value={selectedProjId} onChange={e => setSelectedProjId(e.target.value)}>
              <option value="">Select a project</option>
              {departmentProjects.map(p => (
                <option key={p.id} value={p.id}>{p.name} ({p.code})</option>
              ))}
            </select>
          </label>

          <label className="field">
            <span>Sub-project Module</span>
            <select value={selectedSubId} onChange={e => setSelectedSubId(e.target.value)} disabled={!selectedProjId}>
              <option value="">Select a sub-project</option>
              {subProjects.map(sub => (
                <option key={sub.id} value={sub.id}>{sub.name}</option>
              ))}
            </select>
          </label>
        </div>

        {selectedSub ? (
          <div className="card" style={{ padding: '20px' }}>
            <div className="history-head">
              <div>
                <h3>Personnel Allocations</h3>
                <p>Configured Target: <strong>{selectedSub.dailyTarget} {selectedSub.unit}/day</strong></p>
              </div>
            </div>

            <div className="table-scroll" style={{ marginTop: '15px' }}>
              <table>
                <thead>
                  <tr>
                    <th>Staff Name & Role</th>
                    <th>Sub-Project Assignment</th>
                    <th>QC Auditor Role</th>
                  </tr>
                </thead>
                <tbody>
                  {emps.map(emp => {
                    const isAssignedEmp = selectedSub.employees?.includes(emp.email);
                    const isAssignedQC = selectedSub.qcs?.includes(emp.email);
                    return (
                      <tr key={emp.email}>
                        <td>
                          <div className="person">
                            <span style={{ background: emp.tint }}>{emp.avatar}</span>
                            <div>
                              <b>{emp.name}</b>
                              <small>{emp.role}</small>
                            </div>
                          </div>
                        </td>
                        <td>
                          <button style={{
                            fontSize: '9px', padding: '5px 10px', borderRadius: '6px', border: '1px solid',
                            background: isAssignedEmp ? '#ffeef0' : '#e2f7ef',
                            color: isAssignedEmp ? '#d05766' : '#16855f',
                            borderColor: isAssignedEmp ? '#ffd6dc' : '#c1e9db'
                          }} onClick={() => handleToggleEmployee(emp.email, !isAssignedEmp)}>
                            {isAssignedEmp ? 'Remove Assign' : 'Assign Employee'}
                          </button>
                        </td>
                        <td>
                          <button style={{
                            fontSize: '9px', padding: '5px 10px', borderRadius: '6px', border: '1px solid',
                            background: isAssignedQC ? '#ffeef0' : '#e6f2ff',
                            color: isAssignedQC ? '#d05766' : '#377dc0',
                            borderColor: isAssignedQC ? '#ffd6dc' : '#b2d4ff'
                          }} onClick={() => handleToggleQC(emp.email, !isAssignedQC)}>
                            {isAssignedQC ? 'Revoke QC' : 'Assign QC'}
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        ) : (
          <div className="card empty">
            <div className="empty-icon"><Users /></div>
            <h2>Resource Registry</h2>
            <p>Select a project and sub-project from the left options panel to manage staff assignments.</p>
          </div>
        )}
      </div>
    </div>
  );
}

function PMReportsModule({ currentUser }) {
  const [emps, setEmps] = useState([]);
  const [projectsList, setProjectsList] = useState([]);

  const [activeTab, setActiveTab] = useState('productivity');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      api.get('/api/v1/reports/projects', { params: { department: currentUser.department } }).catch(() => ({ data: { items: [] } })),
    ])
      .then(([projectsRes]) => {
        if (!active) return;
        setProjectsList((projectsRes && projectsRes.data && projectsRes.data.items) || []);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || 'Failed to load PM reports.');
        setLoading(false);
      });
    return () => { active = false; };
  }, [currentUser.department]);

  const exportCSV = (type) => {
    let csvContent = "data:text/csv;charset=utf-8,";
    
    if (type === 'productivity') {
      csvContent += "Employee ID,Name,Role,Today Output,Achievement,Lag Accumulated\n";
      emps.forEach(e => {
        csvContent += `${e.id},${e.name},${e.role},${e.output || 0},${e.score || 0}%,${e.lag || 0}\n`;
      });
    } else if (type === 'lag') {
      csvContent += "Employee ID,Name,Assigned Role,Accumulated Lag,Status\n";
      emps.forEach(e => {
        csvContent += `${e.id},${e.name},${e.role},${e.lag || 0},${e.status}\n`;
      });
    } else {
      csvContent += "Project Code,Project Name,Client,Type,Sub-Projects Count,Status\n";
      projectsList.forEach(p => {
        csvContent += `${p.code},${p.name},${p.client},${p.type},${p.subProjects?.length || 0},${p.status}\n`;
      });
    }

    const encodedUri = encodeURI(csvContent);
    const link = document.createElement("a");
    link.setAttribute("href", encodedUri);
    link.setAttribute("download", `PM_${type}_Report.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  return (
    <div className="module-page">
      <div className="employee-page-title">
        <div>
          <span>REPORTS CENTER</span>
          <h1>Operational Auditing Reports</h1>
          <p>Generate productivity metrics, target variations, lag analysis, and project completion parameters.</p>
        </div>
      </div>

      <div className="card" style={{ padding: '20px' }}>
        <div style={{ display: 'flex', borderBottom: '1px solid #efedf2', marginBottom: '15px', gap: '20px' }}>
          <button style={{
            border: 0, background: 'transparent', padding: '10px 5px', fontSize: '12px', fontWeight: '600', cursor: 'pointer',
            borderBottom: activeTab === 'productivity' ? '2px solid #7557f6' : '2px solid transparent',
            color: activeTab === 'productivity' ? '#7557f6' : '#aaa'
          }} onClick={() => setActiveTab('productivity')}>Employee Productivity</button>
          
          <button style={{
            border: 0, background: 'transparent', padding: '10px 5px', fontSize: '12px', fontWeight: '600', cursor: 'pointer',
            borderBottom: activeTab === 'lag' ? '2px solid #7557f6' : '2px solid transparent',
            color: activeTab === 'lag' ? '#7557f6' : '#aaa'
          }} onClick={() => setActiveTab('lag')}>Workforce Lag Audit</button>
          
          <button style={{
            border: 0, background: 'transparent', padding: '10px 5px', fontSize: '12px', fontWeight: '600', cursor: 'pointer',
            borderBottom: activeTab === 'projects' ? '2px solid #7557f6' : '2px solid transparent',
            color: activeTab === 'projects' ? '#7557f6' : '#aaa'
          }} onClick={() => setActiveTab('projects')}>Project Progress Sheet</button>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', marginBottom: '15px' }}>
          <button className="primary" onClick={() => exportCSV(activeTab)}>
            <Download size={15} /> Export Selected Spreadsheet
          </button>
        </div>

        <div className="table-scroll">
          {activeTab === 'productivity' && (
            <table>
              <thead>
                <tr>
                  <th>Employee ID</th>
                  <th>Name</th>
                  <th>Role</th>
                  <th>Today Output</th>
                  <th>Achievement</th>
                  <th>Accumulated Lag</th>
                </tr>
              </thead>
              <tbody>
                {emps.map(e => (
                  <tr key={e.email}>
                    <td><b>{e.id}</b></td>
                    <td>{e.name}</td>
                    <td>{e.role}</td>
                    <td>{e.output || 0} units</td>
                    <td>
                      <div className="score">
                        <span>{e.score || 0}%</span>
                        <i><em style={{ width: Math.min(e.score || 0, 100) + '%', background: '#7557f6' }} /></i>
                      </div>
                    </td>
                    <td>{e.lag || 0} units</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeTab === 'lag' && (
            <table>
              <thead>
                <tr>
                  <th>Employee ID</th>
                  <th>Name</th>
                  <th>Designation</th>
                  <th>Pending Lag</th>
                  <th>Employment Status</th>
                </tr>
              </thead>
              <tbody>
                {emps.map(e => (
                  <tr key={e.email}>
                    <td><b>{e.id}</b></td>
                    <td>{e.name}</td>
                    <td>{e.role}</td>
                    <td><b style={{ color: e.lag ? '#ca612f' : '#188b65' }}>{e.lag || 0} units</b></td>
                    <td>{e.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {activeTab === 'projects' && (
            <table>
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Project Name</th>
                  <th>Client</th>
                  <th>Type</th>
                  <th>Sub-task Modules</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {projectsList.map(p => (
                  <tr key={p.id}>
                    <td><code style={{ background: '#f5f4f8', padding: '3px 6px', borderRadius: '4px' }}>{p.code}</code></td>
                    <td><b>{p.name}</b></td>
                    <td>{p.client}</td>
                    <td>{p.type}</td>
                    <td>{p.subProjects?.length || 0} modules</td>
                    <td>{p.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}

function PMAuditLogsModule() {
  const logs = getPMAuditLogs();

  return (
    <div className="module-page">
      <div className="employee-page-title">
        <div>
          <span>COMPLIANCE SHEETS</span>
          <h1>PM Operations Audit Trail</h1>
          <p>Historical log of all project adjustments, daily target modifications, and assignment operations.</p>
        </div>
      </div>

      <div className="card" style={{ padding: '20px' }}>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>Timestamp</th>
                <th>Project Manager</th>
                <th>Action Type</th>
                <th>Operation Details</th>
              </tr>
            </thead>
            <tbody>
              {logs.map(l => (
                <tr key={l.id}>
                  <td>{l.timestamp}</td>
                  <td><b>{l.user}</b></td>
                  <td>
                    <span className="project-pill" style={{
                      background: l.action.includes('Created') ? '#e2f7ef' : '#eeeaff',
                      color: l.action.includes('Created') ? '#16855f' : '#7557f6'
                    }}>{l.action}</span>
                  </td>
                  <td>{l.details}</td>
                </tr>
              ))}
              {!logs.length && (
                <tr>
                  <td colSpan="4" style={{ textAlign: 'center', padding: '20px', color: '#aaa' }}>
                    No project manager actions logged yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function EmployeeDashboard({onLogout,role='employee', email}){
  const [page,setPage]=useState(role === 'hr' ? 'HR_Overview' : role === 'pm' ? 'PM_Overview' : 'Overview');
  const [hrMode,setHrMode]=useState(role === 'hr' ? 'ops' : 'personal');
  const [pmMode,setPmMode]=useState(role === 'pm' ? 'ops' : 'personal');
  const [notifications,setNotifications]=useState(false);
  
  const employeesList = getEmployees();
  const currentUser = useMemo(() => {
    return employeesList.find(e => e.email === email) || {
      name: role === 'hr' ? 'HR-USER' : role === 'qc' ? 'QC-USER' : role === 'pm' ? 'PM-USER' : 'EMP-USER',
      email: email || (role === 'hr' ? 'hr@vidyaatech.com' : role === 'qc' ? 'qc@vidyaatech.com' : role === 'pm' ? 'pm@vidyaatech.com' : 'employee@vidyaatech.com'),
      role: role === 'hr' ? 'HR Manager' : role === 'qc' ? 'Quality Analyst' : role === 'pm' ? 'Project Manager' : 'Senior Associate',
      avatar: role === 'hr' ? 'AR' : role === 'qc' ? 'NK' : role === 'pm' ? 'KS' : 'AM',
      tint: '#e4efff',
      id: role === 'hr' ? 'EMP-0101' : role === 'qc' ? 'EMP-0140' : role === 'pm' ? 'EMP-0102' : 'EMP-0142'
    };
  }, [employeesList, email, role]);

  const isQC = role === 'qc';
  const isHR = role === 'hr';
  const isPM = role === 'pm';
  
  const person = {
    name: currentUser.name,
    initials: currentUser.avatar || currentUser.name.split(' ').map(x => x[0]).join('').toUpperCase().slice(0, 2),
    title: currentUser.role,
    tint: currentUser.tint
  };

  const workspaceNames={
    Production:'Production workspace',
    Attendance:'Attendance workspace',
    Grievances:'Employee support',
    Payslips:'Salary documents',
    QA:'Quality assurance',
    HR_Overview: 'HR Dashboard',
    HR_Onboarding: 'HR Onboarding',
    HR_Verification: 'HR Onboarding Verification',
    HR_Leaves: 'HR Leaves Approval',
    HR_Grievances: 'HR Grievances Ops',
    HR_Payroll: 'HR Payroll Operations',
    HR_Attendance: 'HR Attendance Administration',
    HR_Directory: 'HR Staff Directory',
    HR_Reports: 'HR Audits & Reports',
    PM_Overview: 'PM Dashboard',
    PM_Projects: 'Project Registry',
    PM_Assignments: 'Resource Allocation',
    PM_Reports: 'Operations Reports',
    PM_AuditLogs: 'System Audit Trail'
  };

  return (
    <div className="employee-app">
      <aside className="employee-side">
        <div className="employee-logo">
          <div className="brand-mark"><TrendingUp/></div>
          <b>Vidyaatech</b>
        </div>
        
        {isHR && (
          <div className="workspace-toggle" style={{
            display: 'flex', background: '#252230', border: '1px solid #33303f', borderRadius: '8px', padding: '2px', margin: '10px 0'
          }}>
            <button className={hrMode === 'ops' ? 'active' : ''} style={{
              flex: 1, border: 0, background: hrMode === 'ops' ? '#7557f6' : 'transparent', color: hrMode === 'ops' ? 'white' : '#aaa7b8',
              fontSize: '9px', fontWeight: '600', padding: '6px 4px', borderRadius: '6px', cursor: 'pointer'
            }} onClick={() => { setHrMode('ops'); setPage('HR_Overview'); }}>HR Ops</button>
            <button className={hrMode === 'personal' ? 'active' : ''} style={{
              flex: 1, border: 0, background: hrMode === 'personal' ? '#7557f6' : 'transparent', color: hrMode === 'personal' ? 'white' : '#aaa7b8',
              fontSize: '9px', fontWeight: '600', padding: '6px 4px', borderRadius: '6px', cursor: 'pointer'
            }} onClick={() => { setHrMode('personal'); setPage('Overview'); }}>My Space</button>
          </div>
        )}

        {isPM && (
          <div className="workspace-toggle" style={{
            display: 'flex', background: '#252230', border: '1px solid #33303f', borderRadius: '8px', padding: '2px', margin: '10px 0'
          }}>
            <button className={pmMode === 'ops' ? 'active' : ''} style={{
              flex: 1, border: 0, background: pmMode === 'ops' ? '#7557f6' : 'transparent', color: pmMode === 'ops' ? 'white' : '#aaa7b8',
              fontSize: '9px', fontWeight: '600', padding: '6px 4px', borderRadius: '6px', cursor: 'pointer'
            }} onClick={() => { setPmMode('ops'); setPage('PM_Overview'); }}>PM Ops</button>
            <button className={pmMode === 'qc' ? 'active' : ''} style={{
              flex: 1, border: 0, background: pmMode === 'qc' ? '#7557f6' : 'transparent', color: pmMode === 'qc' ? 'white' : '#aaa7b8',
              fontSize: '9px', fontWeight: '600', padding: '6px 4px', borderRadius: '6px', cursor: 'pointer'
            }} onClick={() => { setPmMode('qc'); setPage('QA'); }}>QC Review</button>
            <button className={pmMode === 'personal' ? 'active' : ''} style={{
              flex: 1, border: 0, background: pmMode === 'personal' ? '#7557f6' : 'transparent', color: pmMode === 'personal' ? 'white' : '#aaa7b8',
              fontSize: '9px', fontWeight: '600', padding: '6px 4px', borderRadius: '6px', cursor: 'pointer'
            }} onClick={() => { setPmMode('personal'); setPage('Overview'); }}>My Space</button>
          </div>
        )}

        <nav>
          {hrMode === 'ops' ? (
            <>
              <button className={page==='HR_Overview'?'active':''} onClick={()=>setPage('HR_Overview')}><LayoutDashboard/>Dashboard</button>
              <button className={page==='HR_Onboarding'?'active':''} onClick={()=>setPage('HR_Onboarding')}><UserPlus/>Onboarding</button>
              <button className={page==='HR_Verification'?'active':''} onClick={()=>setPage('HR_Verification')}><ShieldCheck/>Verification<em>{employeesList.filter(e => e.status === 'Pending Verification').length}</em></button>
              <button className={page==='HR_Leaves'?'active':''} onClick={()=>setPage('HR_Leaves')}><Palmtree/>Leave Approvals<em>{getLeaves().filter(l => l.status === 'Pending').length}</em></button>
              <button className={page==='HR_Grievances'?'active':''} onClick={()=>setPage('HR_Grievances')}><MessageSquareWarning/>Grievances<em>{JSON.parse(localStorage.getItem('vidyaatech-grievances')||'[]').filter(g => ['Open', 'In Progress'].includes(g.status)).length}</em></button>
              <button className={page==='HR_Payroll'?'active':''} onClick={()=>setPage('HR_Payroll')}><WalletCards/>Payroll Ops</button>
              <button className={page==='HR_Attendance'?'active':''} onClick={()=>setPage('HR_Attendance')}><CalendarDays/>Attendance Admin</button>
              <button className={page==='HR_Directory'?'active':''} onClick={()=>setPage('HR_Directory')}><Users/>Directory</button>
              <button className={page==='HR_Reports'?'active':''} onClick={()=>setPage('HR_Reports')}><FileBarChart/>Reports</button>
            </>
          ) : isPM && pmMode === 'ops' ? (
            <>
              <button className={page==='PM_Overview'?'active':''} onClick={()=>setPage('PM_Overview')}><LayoutDashboard/>Dashboard</button>
              <button className={page==='PM_Projects'?'active':''} onClick={()=>setPage('PM_Projects')}><FolderKanban/>Projects</button>
              <button className={page==='PM_Assignments'?'active':''} onClick={()=>setPage('PM_Assignments')}><Users/>Assignments</button>
              <button className={page==='PM_Reports'?'active':''} onClick={()=>setPage('PM_Reports')}><FileBarChart/>Reports</button>
              <button className={page==='PM_AuditLogs'?'active':''} onClick={()=>setPage('PM_AuditLogs')}><ReceiptText/>Audit Trail</button>
            </>
          ) : isPM && pmMode === 'qc' ? (
            <>
              <button className={page==='QA'?'active qa-nav':''} onClick={()=>setPage('QA')}><ShieldCheck/>QA Review<em>{getQARecords().filter(r=>r.status==='Pending').length}</em></button>
            </>
          ) : (
            <>
              <button className={page==='Overview'?'active':''} onClick={()=>setPage('Overview')}><LayoutDashboard/>Dashboard</button>
              <button className={page==='Production'?'active':''} onClick={()=>setPage('Production')}><BarChart3/>Production</button>
              {(isQC || isPM)&&<button className={page==='QA'?'active qa-nav':''} onClick={()=>setPage('QA')}><ShieldCheck/>QA Review<em>{getQARecords().filter(r=>r.status==='Pending').length}</em></button>}
              <button className={page==='Attendance'?'active':''} onClick={()=>setPage('Attendance')}><CalendarDays/>Attendance</button>
              <button className={page==='Grievances'?'active':''} onClick={()=>setPage('Grievances')}>Grievances</button>
              {!isQC && !isPM && <button className={page==='Payslips'?'active':''} onClick={()=>setPage('Payslips')}>Payslips<em className="nav-new">1</em></button>}
              <button><FolderKanban/>My projects</button>
            </>
          )}
        </nav>

        <div className="side-profile">
          <span style={{ background: person.tint }}>{person.initials}</span>
          <div>
            <b>{person.name}</b>
            <small>{person.title}</small>
          </div>
          <button onClick={onLogout}><LogOut size={17}/></button>
        </div>
      </aside>

      <main className="employee-main">
        <header className="employee-header">
          <div>
            <span>{hrMode === 'ops' ? 'HR OPERATIONS PORTAL' : (isPM && pmMode === 'ops') ? 'PM OPERATIONS PORTAL' : (isPM && pmMode === 'qc') ? 'QC PORTAL' : isQC ? 'QC PORTAL' : 'EMPLOYEE PORTAL'}</span>
            <h1>{page==='Overview'?`Good morning, ${person.name.split(' ')[0]} 👋` : workspaceNames[page]}</h1>
          </div>
          <div>
            <button className="bell" onClick={()=>setNotifications(true)}><Bell/><i/></button>
            <button className="employee-avatar" style={{ background: person.tint }}>{person.initials}</button>
          </div>
        </header>

        {hrMode === 'ops' ? (
          <div className="employee-content">
            {page === 'HR_Overview' && <HRDashboardModule />}
            {page === 'HR_Onboarding' && <HROnboardingModule />}
            {page === 'HR_Verification' && <HRVerificationModule />}
            {page === 'HR_Leaves' && <HRLeavesModule />}
            {page === 'HR_Grievances' && <HRGrievancesModule />}
            {page === 'HR_Payroll' && <HRPayrollModule />}
            {page === 'HR_Attendance' && <HRAttendanceAdminModule />}
            {page === 'HR_Directory' && <HRDirectoryModule />}
            {page === 'HR_Reports' && <HRReportsModule />}
          </div>
        ) : (isPM && pmMode === 'ops') ? (
          <div className="employee-content">
            {page === 'PM_Overview' && <PMDashboardModule currentUser={currentUser} />}
            {page === 'PM_Projects' && <PMProjectsModule currentUser={currentUser} />}
            {page === 'PM_Assignments' && <PMAssignmentsModule currentUser={currentUser} />}
            {page === 'PM_Reports' && <PMReportsModule currentUser={currentUser} />}
            {page === 'PM_AuditLogs' && <PMAuditLogsModule />}
          </div>
        ) : page==='QA' ? <QAModule currentUser={currentUser}/> : page==='Production' ? <ProductionModule currentUser={currentUser}/> : page==='Attendance' ? <AttendanceModule currentUser={currentUser}/> : page==='Grievances' ? <GrievancesModule currentUser={currentUser}/> : page==='Payslips' ? <PayslipsModule currentUser={currentUser}/> : (
          <div className="employee-content">
            {(isQC || isPM)&&<><div className="qc-dashboard-title"><div><span>QUALITY CONTROL OVERVIEW</span><h2>Today’s review queue</h2></div><button onClick={()=>setPage('QA')}>Open QA workspace <ArrowUpRight/></button></div><QASummary records={getQARecords()}/></>}
            <section className="employee-hero">
              <div><span>FRIDAY, 19 JUNE</span><h2>Here’s your month at a glance.</h2><p>You’re performing well—keep the momentum going.</p></div>
              <div className="hero-score"><span>Monthly score</span><strong>94<small>%</small></strong><em><ArrowUpRight/> 3.2% this month</em></div>
            </section>
            <section className="employee-metrics">
              <div className="employee-metric card"><span className="violet"><BriefcaseBusiness/></span><div><small>Projects this month</small><strong>3</strong><p><em>2 active</em> · 1 completed</p></div></div>
              <div className="employee-metric card"><span className="amber"><Clock3/></span><div><small>Accumulated lag</small><strong>{currentUser.lag || 0} <i>units</i></strong><p className="improving"><ArrowDownRight/> 42 units recovered</p></div></div>
              <div className="employee-metric card"><span className="emerald"><TrendingUp/></span><div><small>Performance Score</small><strong>{currentUser.score || 0}</strong><p>Quality score this month</p></div></div>
            </section>
            <section className="employee-grid">
              <div className="card calendar-card">
                <div className="employee-card-head"><div><h3>June 2026</h3><p>Your attendance, work and important dates</p></div><div className="calendar-arrows"><button>‹</button><button>›</button></div></div>
                <DynamicEmployeeCalendar currentUser={currentUser}/>
                <div className="calendar-key"><span className="p">Present</span><span className="l">Leave</span><span className="h">Half day</span><span className="e">Event / work</span></div>
              </div>
              <div className="employee-rail">
                <div className="card today-card">
                  <div className="employee-card-head"><div><h3>Today’s work</h3><p>Atlas Data Labelling</p></div><span className="on-track">On track</span></div>
                  <div className="target-ring"><div><strong>432</strong><span>of 450 units</span></div></div>
                  <div className="target-copy"><b>96% of daily target</b><span>18 units remaining</span></div>
                  <div className="progress"><i style={{width:'96%'}}/></div>
                  <button onClick={()=>setPage('Production')}>Update production <ChevronRight/></button>
                </div>
                <div className="card birthday-card">
                  <div className="employee-card-head"><div><h3>June birthdays</h3><p>Celebrate your teammates</p></div><Cake size={20}/></div>
                  {employeesList.filter(e => e.dob && e.dob.split('-')[1] === '06').slice(0, 3).map(x => (
                    <div className="birthday-person" key={x.email}>
                      <span style={{background: x.tint}}>{x.avatar}</span>
                      <div><b>{x.name}</b><small>{x.dob ? x.dob.split('-')[2] + ' Jun' : ''}</small></div>
                      <em>{x.dob ? x.dob.split('-')[2] - 19 : 0}d</em>
                    </div>
                  ))}
                </div>
              </div>
            </section>
            <section className="card current-project">
              <div className="employee-card-head"><div><h3>Current project</h3><p>Your primary assignment this month</p></div><button>View details <ArrowUpRight/></button></div>
              <div className="current-project-row">
                <span className="project-logo" style={{background:'#7557f6'}}>A</span>
                <div><b>{currentUser.project || 'Atlas Data Labelling'}</b><small>{currentUser.project === 'Nimbus Validation' ? 'NMB-041' : 'ATL-024'} · {currentUser.department}</small></div>
                <div><small>Monthly output</small><b>{currentUser.output || 7842} <em>/ 8,550</em></b></div>
                <div><small>Achievement</small><b className="green-text">{currentUser.score || 91.7}%</b></div>
                <div><small>Due date</small><b>30 Jun 2026</b></div>
              </div>
            </section>
          </div>
        )}
      </main>
      <NotificationPanel open={notifications} onClose={()=>setNotifications(false)} employee={person.name}/>
    </div>
  );
}

function normalizeRole(role) {
  const normalized = String(role || '').trim().toLowerCase();
  if (normalized === 'project manager') return 'pm';
  if (normalized === 'quality control') return 'qc';
  return normalized;
}

function Root() {
  const authEnabled = import.meta.env.VITE_AUTH_ENABLED !== 'false';
  const [authStatus, setAuthStatus] = useState('checking');
  const [currentUser, setCurrentUser] = useState(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState('');
  const [profileComplete, setProfileComplete] = useState(false);
  const registerToken = new URLSearchParams(window.location.search).get('register');

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const requestedRole = normalizeRole(params.get('devRole'));
    const allowedRoles = ['admin', 'hr', 'pm', 'qc', 'employee'];
    const devPreviewEnabled = import.meta.env.DEV && import.meta.env.VITE_ENABLE_DEV_ROLE_PREVIEW === 'true';

    if (devPreviewEnabled && allowedRoles.includes(requestedRole)) {
      setCurrentUser({ role: requestedRole, email: '', profileComplete: true, developmentPreview: true });
      setAuthStatus('authenticated');
      console.info('[DEV PREVIEW] Dashboard role preview is enabled; this is not authentication.');
      return undefined;
    }

    if (!authEnabled) {
      setCurrentUser(null);
      setAuthStatus('unauthenticated');
      return undefined;
    }

    let active = true;
    api.get('/api/auth/me')
      .then((result) => {
        if (!active) return;
        const user = result?.user || result;
        const role = normalizeRole(user?.role);
        if (!user || !allowedRoles.includes(role)) {
          setCurrentUser(null);
          setAuthStatus('unauthenticated');
          return;
        }
        setCurrentUser({ ...user, role });
        setAuthStatus('authenticated');
      })
      .catch((error) => {
        if (!active) return;
        setCurrentUser(null);
        setAuthStatus('unauthenticated');
        if (!(error instanceof ApiError && error.status === 401)) {
          setAuthError('We could not check your session. Please sign in or try again.');
        }
      });

    const handleUnauthorized = () => {
      setCurrentUser(null);
      setAuthStatus('unauthenticated');
      setPassword('');
      setAuthError('Your session has expired. Please sign in again.');
    };
    window.addEventListener('auth:unauthorized', handleUnauthorized);
    return () => {
      active = false;
      window.removeEventListener('auth:unauthorized', handleUnauthorized);
    };
  }, []);

  const handleLogin = async () => {
    if (!authEnabled) return;
    setAuthError('');
    if (!email.trim() || !password) {
      setAuthError('Enter your work email and password to continue.');
      return;
    }
    setAuthStatus('submitting');
    try {
      const result = await api.post('/api/auth/login', { email: email.trim(), password });
      const user = result?.user || result;
      const role = normalizeRole(user?.role);
      if (!user || !['admin', 'hr', 'pm', 'qc', 'employee'].includes(role)) {
        throw new ApiError('The server returned an invalid account response.', { code: 'INVALID_USER' });
      }
      setCurrentUser({ ...user, role });
      setPassword('');
      setAuthStatus('authenticated');
    } catch (error) {
      setAuthStatus('unauthenticated');
      setPassword('');
      setAuthError(error instanceof ApiError && error.status === 401
        ? 'The email or password was not accepted.'
        : error instanceof ApiError && (error.status === 404 || error.status === 405)
          ? 'Server authentication is not available yet.'
          : error?.message || 'Sign in failed. Please try again.');
    }
  };

  const logout = async () => {
    const isDevPreview = currentUser?.developmentPreview;
    setCurrentUser(null);
    setPassword('');
    setEmail('');
    setAuthError('');
    setAuthStatus('unauthenticated');
    if (isDevPreview) {
      const params = new URLSearchParams(window.location.search);
      params.delete('devRole');
      const query = params.toString();
      window.history.replaceState({}, '', `${window.location.pathname}${query ? `?${query}` : ''}${window.location.hash}`);
      return;
    }
    try {
      await api.post('/api/auth/logout');
    } catch {
      // Clear the local view even when the server is unavailable; the server session expires independently.
    }
  };

  if (registerToken && authEnabled) return <OnboardingSelfRegistration />;

  if (authStatus !== 'authenticated' || !currentUser) {
    return (
      <LoginPage
        email={email}
        password={password}
        setEmail={setEmail}
        setPassword={setPassword}
        showPassword={showPassword}
        setShowPassword={setShowPassword}
        checkingSession={authStatus === 'checking'}
        loading={authStatus === 'checking' || authStatus === 'submitting'}
        authEnabled={authEnabled}
        error={authError}
        onLogin={handleLogin}
      />
    );
  }

  if (currentUser.role === 'admin') return <AdminApp onLogout={logout} />;
  if (currentUser.role === 'employee' && (currentUser.profileComplete ?? profileComplete) === false) {
    return <Registration onComplete={() => { setProfileComplete(true); setCurrentUser({ ...currentUser, profileComplete: true }); }} onLogout={logout} />;
  }
  return <EmployeeDashboard role={currentUser.role} email={currentUser.email || ''} onLogout={logout} />;
}
createRoot(document.getElementById('root')).render(<Root/>);
