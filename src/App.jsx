import React, { useEffect, useMemo, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import {
  Activity, Users, CalendarDays, MapPin, Clock3, LogOut, ShieldCheck,
  LayoutDashboard, FileDown, Settings, Search, Menu, X, CheckCircle2,
  AlertCircle, LocateFixed, Droplets, UserRound, BriefcaseBusiness
} from 'lucide-react';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL;
const supabaseKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;

const fmtTime = (v) => v ? new Date(v).toLocaleTimeString([], {hour:'2-digit', minute:'2-digit'}) : '—';
const fmtDate = (v) => new Date(v).toLocaleDateString([], {day:'2-digit', month:'short', year:'numeric'});
const duration = (a,b) => {
  if (!a) return '—';
  const mins = Math.max(0, Math.floor(((b ? new Date(b) : new Date()) - new Date(a))/60000));
  return `${Math.floor(mins/60)}h ${mins%60}m`;
};
const today = () => new Date().toISOString().slice(0,10);

function App() {
  const [session,setSession] = useState(null);
  const [profile,setProfile] = useState(null);
  const [loading,setLoading] = useState(true);
  const [tab,setTab] = useState('overview');
  const [records,setRecords] = useState([]);
  const [team,setTeam] = useState([]);
  const [busy,setBusy] = useState(false);
  const [notice,setNotice] = useState('');
  const [error,setError] = useState('');
  const [email,setEmail] = useState('');
  const [password,setPassword] = useState('');
  const [search,setSearch] = useState('');
  const [from,setFrom] = useState(today().slice(0,7)+'-01');
  const [to,setTo] = useState(today());

  useEffect(() => {
    if (!supabase) { setLoading(false); return; }
    supabase.auth.getSession().then(({data}) => setSession(data.session));
    const {data:{subscription}} = supabase.auth.onAuthStateChange((_event,s) => setSession(s));
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    let active = true;
    async function load() {
      if (!session?.user) { setProfile(null); setRecords([]); setTeam([]); setLoading(false); return; }
      setLoading(true); setError('');
      const {data:p,error:pe} = await supabase.from('profiles').select('*').eq('id',session.user.id).single();
      if (pe) { setError(pe.message); setLoading(false); return; }
      if (!active) return;
      setProfile(p);
      await refreshData(p);
      if (active) setLoading(false);
    }
    load();
    return () => {active=false;};
  }, [session]);

  async function refreshData(p=profile) {
    if (!p) return;
    let query = supabase.from('attendance').select('*, profiles!attendance_user_id_fkey(full_name, employee_code, department)').gte('work_date',from).lte('work_date',to).order('work_date',{ascending:false}).order('check_in',{ascending:false});
    const {data,error:e} = await query;
    if (e) setError(e.message); else setRecords(data || []);
    if (p.role !== 'employee') {
      let q = supabase.from('profiles').select('id,full_name,email,employee_code,department,designation,role,is_active,manager_id').order('full_name');
      if (p.role === 'manager') q = q.eq('manager_id',p.id);
      const {data:d,error:te} = await q;
      if (te) setError(te.message); else setTeam(d || []);
    }
  }

  useEffect(() => { if(profile) refreshData(profile); }, [from,to]);

  async function login(e) {
    e.preventDefault(); setBusy(true); setError('');
    const {error:e1} = await supabase.auth.signInWithPassword({email,password});
    if (e1) setError(e1.message);
    setBusy(false);
  }
  async function logout() { await supabase.auth.signOut(); setProfile(null); }
  function getPosition() {
    return new Promise((resolve,reject) => {
      if (!navigator.geolocation) return reject(new Error('This browser does not support GPS location.'));
      navigator.geolocation.getCurrentPosition(
        p => resolve({latitude:p.coords.latitude,longitude:p.coords.longitude,accuracy:Math.round(p.coords.accuracy)}),
        e => reject(new Error(e.code===1?'Location permission denied. Allow location access and try again.':e.message)),
        {enableHighAccuracy:true,timeout:20000,maximumAge:0}
      );
    });
  }
  async function punch(kind) {
    setBusy(true); setError(''); setNotice('');
    try {
      const pos = await getPosition();
      const stamp = new Date().toISOString();
      if (kind === 'in') {
        const {error:e} = await supabase.from('attendance').insert({
          user_id:profile.id, work_date:today(), check_in:stamp,
          check_in_lat:pos.latitude, check_in_lng:pos.longitude, check_in_accuracy:pos.accuracy
        });
        if (e) throw e;
        setNotice('Check-in saved with GPS location.');
      } else {
        const open = records.find(r => r.user_id===profile.id && r.work_date===today() && !r.check_out);
        if (!open) throw new Error('No open check-in found for today.');
        const {error:e} = await supabase.from('attendance').update({
          check_out:stamp, check_out_lat:pos.latitude, check_out_lng:pos.longitude, check_out_accuracy:pos.accuracy
        }).eq('id',open.id);
        if (e) throw e;
        setNotice('Check-out saved with GPS location.');
      }
      await refreshData(profile);
    } catch(e) { setError(e.message || 'Unable to save attendance.'); }
    finally { setBusy(false); }
  }

  const myToday = records.find(r => r.user_id===profile?.id && r.work_date===today());
  const isOpen = myToday && !myToday.check_out;
  const presentToday = records.filter(r=>r.work_date===today() && r.check_in).length;
  const lateToday = records.filter(r=>r.work_date===today() && new Date(r.check_in).getHours()>=10).length;
  const filteredTeam = team.filter(p => `${p.full_name} ${p.employee_code||''} ${p.department||''}`.toLowerCase().includes(search.toLowerCase()));
  const totalHours = records.reduce((n,r)=>n+(r.check_in&&r.check_out?(new Date(r.check_out)-new Date(r.check_in))/3600000:0),0);
  function exportCsv() {
    const rows = [['Employee','Employee ID','Department','Date','Check in','Check out','Hours','Check-in latitude','Check-in longitude','Check-out latitude','Check-out longitude']];
    records.forEach(r=>rows.push([r.profiles?.full_name||'',r.profiles?.employee_code||'',r.profiles?.department||'',r.work_date,r.check_in||'',r.check_out||'',duration(r.check_in,r.check_out),r.check_in_lat??'',r.check_in_lng??'',r.check_out_lat??'',r.check_out_lng??'']));
    const csv=rows.map(row=>row.map(v=>`"${String(v).replaceAll('"','""')}"`).join(',')).join('\n');
    const a=document.createElement('a'); a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv'})); a.download=`zeroh-attendance-${from}-to-${to}.csv`; a.click(); URL.revokeObjectURL(a.href);
  }

  if (!supabase) return <SetupScreen />;
  if (loading) return <div className="loading"><div className="spinner"/><span>Loading ZeroH Attendance…</span></div>;
  if (!session) return <Login email={email} setEmail={setEmail} password={password} setPassword={setPassword} login={login} busy={busy} error={error}/>;
  if (!profile) return <div className="loading"><AlertCircle/> Your account profile is not configured. Ask the ZeroH administrator to check Supabase setup.</div>;

  const admin = profile.role==='admin', manager = profile.role==='manager';
  const nav = [{id:'overview',label:'Overview',icon:LayoutDashboard},{id:'attendance',label:'Attendance',icon:CalendarDays},...(admin||manager?[{id:'employees',label:'Employees',icon:Users}]:[]),{id:'reports',label:'Reports',icon:FileDown}];

  return <div className="app-shell">
    <aside className="sidebar">
      <div className="brand"><div className="brand-mark"><Droplets size={23}/></div><div><b>ZeroH</b><small>PURE WATER SOLUTIONS</small></div></div>
      <div className="workspace-label">WORKSPACE</div>
      <nav>{nav.map(n=><button key={n.id} className={`nav-item ${tab===n.id?'active':''}`} onClick={()=>setTab(n.id)}><n.icon size={18}/>{n.label}</button>)}</nav>
      <div className="sidebar-bottom"><div className="secure"><ShieldCheck size={17}/><span>Secure attendance<br/><small>GPS-enabled records</small></span></div><button className="nav-item" onClick={logout}><LogOut size={18}/>Sign out</button></div>
    </aside>
    <main className="main">
      <header className="topbar"><div><div className="eyebrow">ZEROH / PEOPLE</div><h1>{tab==='overview'?'Dashboard':tab==='attendance'?'Attendance':tab==='employees'?'Employees':'Reports'}</h1></div><div className="user-chip"><div className="avatar">{(profile.full_name||'Z').slice(0,1).toUpperCase()}</div><div><b>{profile.full_name}</b><small>{profile.role}</small></div></div></header>
      <div className="content">
        {(notice||error)&&<div className={`notice ${error?'bad':'good'}`}><span>{error||notice}</span><button onClick={()=>{setError('');setNotice('')}}><X size={16}/></button></div>}
        {tab==='overview'&&<Overview profile={profile} records={records} myToday={myToday} isOpen={isOpen} punch={punch} busy={busy} presentToday={presentToday} lateToday={lateToday} totalHours={totalHours} admin={admin} manager={manager} team={team}/>}
        {tab==='attendance'&&<Attendance records={records} profile={profile} myToday={myToday} isOpen={isOpen} punch={punch} busy={busy} from={from} setFrom={setFrom} to={to} setTo={setTo}/>}
        {tab==='employees'&&(admin||manager)&&<Employees team={filteredTeam} search={search} setSearch={setSearch} admin={admin} refresh={()=>refreshData(profile)}/>}
        {tab==='reports'&&<Reports records={records} from={from} setFrom={setFrom} to={to} setTo={setTo} exportCsv={exportCsv} totalHours={totalHours}/>}
        <footer>© {new Date().getFullYear()} ZeroH Pure Water Solutions <span>•</span> Attendance Management</footer>
      </div>
    </main>
  </div>;
}

function SetupScreen(){return <div className="login-wrap"><div className="login-card"><div className="brand centered"><div className="brand-mark"><Droplets/></div><div><b>ZeroH</b><small>PURE WATER SOLUTIONS</small></div></div><h1>Connect your workspace</h1><p className="muted">Add your Supabase project settings to start the attendance portal.</p><ol className="setup-list"><li>Copy <code>.env.example</code> to <code>.env</code>.</li><li>Enter your Supabase Project URL and anon/publishable key.</li><li>Run <code>supabase/schema.sql</code> in Supabase SQL Editor.</li><li>Restart the development server.</li></ol></div></div>}
function Login({email,setEmail,password,setPassword,login,busy,error}){return <div className="login-wrap"><div className="login-card"><div className="brand centered"><div className="brand-mark"><Droplets/></div><div><b>ZeroH</b><small>PURE WATER SOLUTIONS</small></div></div><div className="login-heading"><div className="eyebrow">EMPLOYEE PORTAL</div><h1>Welcome back</h1><p>Sign in to manage your workday.</p></div><form onSubmit={login} className="login-form"><label>Email address</label><input type="email" required placeholder="you@zeroh.in" value={email} onChange={e=>setEmail(e.target.value)}/><label>Password</label><input type="password" required placeholder="Enter your password" value={password} onChange={e=>setPassword(e.target.value)}/>{error&&<div className="form-error">{error}</div>}<button className="primary full" disabled={busy}>{busy?'Signing in…':'Sign in'} <span>→</span></button></form><p className="login-foot">Access is provided by your ZeroH administrator.</p></div></div>}
function Overview({profile,records,myToday,isOpen,punch,busy,presentToday,lateToday,totalHours,admin,manager,team}) {
  const mine=profile.role==='employee';
  return <><div className="welcome-row"><div><div className="eyebrow">{fmtDate(new Date())}</div><h2>Hello, {profile.full_name?.split(' ')[0]} <span>👋</span></h2><p className="muted">{mine?'Here is your attendance for today.':'Here is your team attendance snapshot.'}</p></div><div className="status-pill"><span className="pulse"/> System active</div></div>
    {mine?<div className="punch-card"><div className="punch-copy"><div className="eyebrow light">TODAY'S ATTENDANCE</div><h2>{isOpen?'You are checked in':'Ready to start your day?'}</h2><p>{isOpen?`Checked in at ${fmtTime(myToday.check_in)}. Remember to check out before leaving.`:'Your location is requested only when you tap Check in or Check out.'}</p><div className="punch-actions"><button className="primary punch-btn" disabled={busy||!!isOpen} onClick={()=>punch('in')}><MapPin size={18}/>{busy?'Please wait…':'Check in'}</button><button className="outline-light punch-btn" disabled={busy||!isOpen} onClick={()=>punch('out')}><LogOut size={18}/>Check out</button></div></div><div className="punch-time"><Clock3 size={25}/><strong>{fmtTime(isOpen?myToday.check_in:myToday?.check_out)}</strong><small>{isOpen?'CHECK-IN TIME':'LAST ATTENDANCE'}</small></div></div>:<div className="metric-grid"><Metric icon={Users} label="Team members" value={team.length} tone="blue"/><Metric icon={CheckCircle2} label="Present today" value={presentToday} tone="green"/><Metric icon={AlertCircle} label="Late arrivals" value={lateToday} tone="orange"/><Metric icon={Clock3} label="Hours recorded" value={`${totalHours.toFixed(1)}h`} tone="purple"/></div>}
    <div className="section-head"><div><h3>{mine?'Your recent attendance':'Recent attendance'}</h3><p className="muted">Latest recorded check-ins and check-outs</p></div></div>
    <AttendanceTable records={records.slice(0,8)} mine={mine}/>
    {mine&&<div className="privacy-note"><ShieldCheck size={18}/><span><b>Location privacy</b><br/>GPS is captured only when you actively check in or check out. Background tracking is not used.</span></div>}
  </>;
}
function Metric({icon:Icon,label,value,tone}){return <div className="metric-card"><div className={`metric-icon ${tone}`}><Icon size={19}/></div><div><span>{label}</span><strong>{value}</strong></div></div>}
function Attendance({records,profile,myToday,isOpen,punch,busy,from,setFrom,to,setTo}){return <><div className="page-intro"><div><h2>Attendance records</h2><p className="muted">{profile.role==='employee'?'Your check-in history and daily hours.':'Review attendance records and GPS details.'}</p></div>{profile.role==='employee'&&<div className="inline-actions"><button className="primary" disabled={busy||!!isOpen} onClick={()=>punch('in')}><MapPin size={16}/>Check in</button><button className="secondary" disabled={busy||!isOpen} onClick={()=>punch('out')}><LogOut size={16}/>Check out</button></div>}</div><DateFilters from={from} setFrom={setFrom} to={to} setTo={setTo}/><AttendanceTable records={records} mine={profile.role==='employee'} showLocation/></>}
function DateFilters({from,setFrom,to,setTo}){return <div className="filters"><label>From <input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label>To <input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label></div>}
function AttendanceTable({records,mine,showLocation=false}){return <div className="table-wrap"><table><thead><tr><th>Employee</th><th>Date</th><th>Check in</th><th>Check out</th><th>Working hours</th><th>Status</th>{showLocation&&<th>GPS</th>}</tr></thead><tbody>{records.length?records.map(r=><tr key={r.id}><td><div className="person-cell"><div className="mini-avatar">{(r.profiles?.full_name||'Y').slice(0,1)}</div><div><b>{mine?'You':r.profiles?.full_name||'Employee'}</b><small>{r.profiles?.employee_code||''}</small></div></div></td><td>{fmtDate(r.work_date)}</td><td>{fmtTime(r.check_in)}</td><td>{fmtTime(r.check_out)}</td><td>{duration(r.check_in,r.check_out)}</td><td><span className={`tag ${r.check_out?'complete':'active-tag'}`}>{r.check_out?'Completed':'In progress'}</span></td>{showLocation&&<td><a className="map-link" target="_blank" rel="noreferrer" href={`https://www.google.com/maps?q=${r.check_in_lat},${r.check_in_lng}`}><MapPin size={14}/> View</a></td>}</tr>):<tr><td colSpan={showLocation?7:6} className="empty">No attendance records found for this period.</td></tr>}</tbody></table></div>}
function Employees({team,search,setSearch,admin,refresh}){return <><div className="page-intro"><div><h2>{admin?'Employee directory':'My team'}</h2><p className="muted">{admin?'View staff accounts and their assigned roles.':'Employees assigned to your team.'}</p></div></div><div className="searchbar"><Search size={17}/><input placeholder="Search name, employee ID or department…" value={search} onChange={e=>setSearch(e.target.value)}/></div><div className="employee-grid">{team.map(p=><div className="employee-card" key={p.id}><div className="employee-top"><div className="large-avatar">{(p.full_name||'Z').slice(0,1)}</div><span className={`tag ${p.is_active?'complete':'inactive'}`}>{p.is_active?'Active':'Inactive'}</span></div><h3>{p.full_name}</h3><p>{p.designation||p.role}</p><div className="employee-meta"><span><BriefcaseBusiness size={14}/>{p.department||'Unassigned'}</span><span><UserRound size={14}/>{p.employee_code||'No employee ID'}</span></div><div className="role-label">{p.role}</div></div>)}{!team.length&&<div className="empty-card">No employees found. New staff accounts can be created in Supabase Auth and assigned a role in the profiles table.</div>}</div><p className="hint">For account security, employee invitations and role changes are managed by the authorized administrator in Supabase. Never give employees the service-role key.</p></>}
function Reports({records,from,setFrom,to,setTo,exportCsv,totalHours}){const completed=records.filter(r=>r.check_out).length;return <><div className="page-intro"><div><h2>Attendance reports</h2><p className="muted">Review work hours and export attendance data.</p></div><button className="primary" onClick={exportCsv}><FileDown size={16}/>Export CSV</button></div><DateFilters from={from} setFrom={setFrom} to={to} setTo={setTo}/><div className="metric-grid report-metrics"><Metric icon={CalendarDays} label="Attendance entries" value={records.length} tone="blue"/><Metric icon={CheckCircle2} label="Completed days" value={completed} tone="green"/><Metric icon={Clock3} label="Total completed hours" value={`${totalHours.toFixed(1)}h`} tone="purple"/><Metric icon={Activity} label="Open sessions" value={records.length-completed} tone="orange"/></div><AttendanceTable records={records} mine={false} showLocation/></>}
export default App;
