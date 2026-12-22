"use client";

import { useCallback, useEffect, useState } from "react";
import { AlertCircle, Building2, CheckCircle2, Plus, RefreshCw, Users } from "lucide-react";
import AppShell from "@/components/app/AppShell";
import RequireAuth from "@/components/app/RequireAuth";
import { api, type EmployerRead, type EmployeeRead, type EwaPolicyRead, type WageAccessRequestRead } from "@/lib/api";
import { formatMinorAsTenge, majorToMinor } from "@/lib/money";
import { useLocale } from "@/lib/language-context";

const panel = "rounded-[18px] border border-ink/[0.08] bg-white/80 p-5";
const field = "w-full rounded-xl border border-ink/[0.12] bg-cream px-3 py-2.5 text-[13px] outline-none focus:border-orange-deep";

export function BusinessSetupPage() {
  const [company,setCompany]=useState<EmployerRead|null>(null);
  const [policy,setPolicy]=useState<EwaPolicyRead|null>(null);
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const [legalName,setLegalName]=useState("");
  const [displayName,setDisplayName]=useState("");
  const [registrationNumber,setRegistrationNumber]=useState("");
  const [country,setCountry]=useState("KZ");
  const [enabled,setEnabled]=useState(false);
  const [maxPct,setMaxPct]=useState("50");
  const [maxRequests,setMaxRequests]=useState("2");
  const [tenure,setTenure]=useState("7");
  const [minimumBalance,setMinimumBalance]=useState("0");
  const [minimumRequest,setMinimumRequest]=useState("5000");
  const [maximumRequest,setMaximumRequest]=useState("100000");

  const load=useCallback(async()=>{
    setLoading(true);setError("");
    try{
      const current=await api.employers.mine();
      setCompany(current);
      setLegalName(current.legal_name);setDisplayName(current.display_name??"");
      setRegistrationNumber(current.registration_number??"");setCountry(current.country??"KZ");
      try{
        const saved=await api.employers.getPolicy(current.id);setPolicy(saved);
        setEnabled(saved.enabled);setMaxPct(String(saved.max_access_percentage));
        setMaxRequests(String(saved.max_withdrawals_per_period??2));setTenure(String(saved.minimum_tenure_days??0));
        setMinimumBalance(String((saved.minimum_remaining_salary_minor??0)/100));
        setMinimumRequest(String((saved.minimum_withdrawal_minor??0)/100));
        setMaximumRequest(String((saved.maximum_withdrawal_minor??0)/100));
      }catch{/* A new employer has no policy yet. */}
    }catch(e){
      const msg=e instanceof Error?e.message:"Could not load employer account.";
      if(!/404|no employer|not found/i.test(msg))setError(msg);
    }finally{setLoading(false);}
  },[]);
  useEffect(() => { let active = true; void Promise.resolve().then(() => { if (active) void load(); }); return () => { active = false; }; }, [load]);

  async function createCompany(e:React.FormEvent){
    e.preventDefault();if(!legalName.trim()){setError("Enter the registered business name.");return;}
    setSaving(true);setError("");setMessage("");
    try{
      const saved=await api.employers.create({legal_name:legalName.trim(),display_name:displayName.trim()||undefined,registration_number:registrationNumber.trim()||undefined,country:country.trim()||undefined});
      setCompany(saved);setMessage("Company workspace created. Configure its EWA policy below before enabling access.");
    }catch(err){setError(err instanceof Error?err.message:"Could not create employer account.");}
    finally{setSaving(false);}
  }
  async function savePolicy(e:React.FormEvent){
    e.preventDefault();if(!company)return;
    const pct=Number(maxPct),count=Number(maxRequests),days=Number(tenure),minBalance=Number(minimumBalance),min=Number(minimumRequest),max=Number(maximumRequest);
    if(!Number.isInteger(pct)||pct<0||pct>100||!Number.isInteger(count)||count<0||!Number.isInteger(days)||days<0||[minBalance,min,max].some(n=>!Number.isFinite(n)||n<0)||max<min){setError("Check policy values. Access percentage must be 0–100 and max request must be at least min request.");return;}
    setSaving(true);setError("");setMessage("");
    try{
      const saved=await api.employers.savePolicy(company.id,{enabled,max_access_percentage:pct,max_withdrawals_per_period:count,minimum_tenure_days:days,minimum_remaining_salary_minor:majorToMinor(minBalance),minimum_withdrawal_minor:majorToMinor(min),maximum_withdrawal_minor:majorToMinor(max)});
      setPolicy(saved);setMessage("Employer EWA policy saved.");
    }catch(err){setError(err instanceof Error?err.message:"Could not save EWA policy.");}
    finally{setSaving(false);}
  }
  if(loading)return <div className="h-48 animate-pulse rounded-2xl bg-white/70"/>;
  return <RequireAuth><AppShell><div className="mx-auto max-w-4xl space-y-5">
    <div><p className="eyebrow mb-3">EMPLOYER SETUP</p><h1 className="text-[42px] font-extrabold tracking-[-0.04em]">{company?"Business settings":"Create a business workspace"}</h1><p className="mt-2 text-[14px] text-ink-soft">Create your organization, then explicitly configure the policy that controls employee eligibility.</p></div>
    {error&&<p role="alert" className="flex gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-[13px] text-red-700"><AlertCircle size={16}/>{error}</p>}
    {message&&<p role="status" className="flex gap-2 rounded-xl border border-green-200 bg-green-50 p-3 text-[13px] text-green-800"><CheckCircle2 size={16}/>{message}</p>}
    <section className={panel}><h2 className="flex items-center gap-2 font-extrabold"><Building2 size={18} className="text-orange"/>Organization</h2>
      {company?<div className="mt-3 grid gap-3 sm:grid-cols-2 text-[13px]"><div><p className="text-ink-soft">Legal name</p><p className="mt-1 font-bold">{company.legal_name}</p></div><div><p className="text-ink-soft">Display name</p><p className="mt-1 font-bold">{company.display_name||"—"}</p></div><div><p className="text-ink-soft">Registration number</p><p className="mt-1 font-bold">{company.registration_number||"—"}</p></div><div><p className="text-ink-soft">Country</p><p className="mt-1 font-bold">{company.country||"—"}</p></div></div>
      :<form onSubmit={createCompany} className="mt-4 grid gap-3 sm:grid-cols-2"><label className="text-[12px] font-semibold">Legal business name<input className={field+" mt-2"} value={legalName} onChange={e=>setLegalName(e.target.value)} required/></label><label className="text-[12px] font-semibold">Display name<input className={field+" mt-2"} value={displayName} onChange={e=>setDisplayName(e.target.value)}/></label><label className="text-[12px] font-semibold">Registration number<input className={field+" mt-2"} value={registrationNumber} onChange={e=>setRegistrationNumber(e.target.value)}/></label><label className="text-[12px] font-semibold">Country code<input className={field+" mt-2"} value={country} onChange={e=>setCountry(e.target.value)}/></label><button className="btn-primary justify-center sm:col-span-2" disabled={saving}><Plus size={15}/>{saving?"Creating…":"Create business"}</button></form>}
    </section>
    {company&&<section className={panel}><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-extrabold">Earned Wage Access policy</h2><p className="mt-1 text-[12px] text-ink-soft">The policy is disabled by default and must be deliberately enabled.</p></div><span className={`rounded-full px-3 py-1 text-[11px] font-bold ${policy?.enabled?"bg-green-100 text-green-800":"bg-ink/5 text-ink-soft"}`}>{policy?.enabled?"Enabled":"Disabled"}</span></div>
      <form onSubmit={savePolicy} className="mt-4 space-y-4"><label className="flex items-center gap-3 rounded-xl bg-cream p-3 text-[13px] font-semibold"><input type="checkbox" checked={enabled} onChange={e=>setEnabled(e.target.checked)}/> Enable employee EWA requests</label>
      <div className="grid gap-3 sm:grid-cols-2"><label className="text-[12px] font-semibold">Maximum earned-wage access (%)<input className={field+" mt-2"} type="number" min="0" max="100" step="1" value={maxPct} onChange={e=>setMaxPct(e.target.value)}/></label><label className="text-[12px] font-semibold">Requests per pay period<input className={field+" mt-2"} type="number" min="0" step="1" value={maxRequests} onChange={e=>setMaxRequests(e.target.value)}/></label><label className="text-[12px] font-semibold">Minimum tenure (days)<input className={field+" mt-2"} type="number" min="0" step="1" value={tenure} onChange={e=>setTenure(e.target.value)}/></label><label className="text-[12px] font-semibold">Minimum salary remaining (KZT)<input className={field+" mt-2"} type="number" min="0" step="0.01" value={minimumBalance} onChange={e=>setMinimumBalance(e.target.value)}/></label><label className="text-[12px] font-semibold">Minimum request (KZT)<input className={field+" mt-2"} type="number" min="0" step="0.01" value={minimumRequest} onChange={e=>setMinimumRequest(e.target.value)}/></label><label className="text-[12px] font-semibold">Maximum request (KZT)<input className={field+" mt-2"} type="number" min="0" step="0.01" value={maximumRequest} onChange={e=>setMaximumRequest(e.target.value)}/></label></div>
      <button className="btn-primary" disabled={saving}>{saving?"Saving…":"Save EWA policy"}</button></form>
      <p className="mt-4 text-[11px] leading-relaxed text-ink-soft">Policy configuration enables eligibility calculations and requests only. It does not connect a bank, initiate salary advances or transfer money. A separate verified payout process is required.</p>
    </section>}
    <button onClick={()=>void load()} type="button" className="btn-secondary"><RefreshCw size={15}/> Refresh organization</button>
  </div></AppShell></RequireAuth>;
}

export function BusinessOverviewPage(){
  const locale=useLocale();
  const [company,setCompany]=useState<EmployerRead|null>(null);
  const [employees,setEmployees]=useState<EmployeeRead[]>([]);
  const [requests,setRequests]=useState<WageAccessRequestRead[]>([]);
  const [error,setError]=useState("");
  const [loading,setLoading]=useState(true);
  const load=useCallback(async()=>{setLoading(true);setError("");try{const c=await api.employers.mine();setCompany(c);const [e,r]=await Promise.all([api.employees.list(c.id),api.employers.listRequests(c.id)]);setEmployees(e);setRequests(r);}catch(err){setError(err instanceof Error?err.message:"Could not load business workspace.");}finally{setLoading(false);}},[]);
  useEffect(() => { let active = true; void Promise.resolve().then(() => { if (active) void load(); }); return () => { active = false; }; }, [load]);
  const fmt=(n:number)=>formatMinorAsTenge(n,locale);
  const pending=requests.filter(r=>r.status==="pending").length;
  const requested=requests.reduce((sum,r)=>sum+r.amount_minor,0);
  if(loading)return <div className="h-48 animate-pulse rounded-2xl bg-white/70"/>;
  return <AppShell><div className="space-y-6"><div className="flex flex-wrap items-end justify-between gap-3"><div><p className="eyebrow mb-3">BUSINESS WORKSPACE</p><h1 className="text-[42px] font-extrabold tracking-[-0.04em]">{company?.display_name||company?.legal_name||"Your business"}</h1><p className="mt-2 text-[13px] text-ink-soft">Employer data from your organization account.</p></div><button type="button" onClick={()=>void load()} className="btn-secondary"><RefreshCw size={15}/>Refresh</button></div>
    {error&&<p role="alert" className="text-[13px] text-red-700">{error} <a href="/business/register" className="underline">Open business setup</a></p>}
    <div className="grid gap-3 sm:grid-cols-3"><div className={panel}><p className="text-[12px] text-ink-soft">Employees</p><p className="mt-2 text-[32px] font-extrabold">{employees.length}</p></div><div className={panel}><p className="text-[12px] text-ink-soft">Pending EWA requests</p><p className="mt-2 text-[32px] font-extrabold">{pending}</p></div><div className={panel}><p className="text-[12px] text-ink-soft">Total requested</p><p className="mt-2 text-[24px] font-extrabold numbers">{fmt(requested)}</p></div></div>
    <div className={panel}><h2 className="font-extrabold">Recent requests</h2><div className="mt-3 space-y-2">{requests.length===0?<p className="text-[13px] text-ink-soft">No employee requests yet.</p>:requests.slice(0,6).map(r=><div key={r.id} className="flex justify-between gap-3 border-b border-ink/[0.06] py-2"><span className="text-[12px] font-semibold">{r.status} · {r.user_id.slice(0,8)}</span><span className="text-[12px] font-bold">{fmt(r.amount_minor)}</span></div>)}</div></div>
  </div></AppShell>;
}

export function BusinessEmployeesPage(){
  const [company,setCompany]=useState<EmployerRead|null>(null);
  const [employees,setEmployees]=useState<EmployeeRead[]>([]);
  const [email,setEmail]=useState("");
  const [name,setName]=useState("");
  const [externalId,setExternalId]=useState("");
  const [salary,setSalary]=useState("");
  const [loading,setLoading]=useState(true);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const load=useCallback(async()=>{setLoading(true);setError("");try{const c=await api.employers.mine();setCompany(c);setEmployees(await api.employees.list(c.id));}catch(e){setError(e instanceof Error?e.message:"Could not load employees.");}finally{setLoading(false);}},[]);
  useEffect(() => { let active = true; void Promise.resolve().then(() => { if (active) void load(); }); return () => { active = false; }; }, [load]);
  async function add(e:React.FormEvent){e.preventDefault();if(!company)return;const monthly=Number(salary);if(!Number.isFinite(monthly)||monthly<=0){setError("Enter a positive monthly salary in KZT.");return;}setSaving(true);setError("");setMessage("");
    try{
      const employee=await api.employees.create({email:email.trim(),display_name:name.trim()||undefined,external_employee_id:externalId.trim()||undefined,status:"active"});
      const date=new Date().toISOString();
      const employment=await api.employments.create({employee_id:employee.id,employer_id:company.id,employment_type:"full_time",status:"active",start_date:date,eligible_from:date});
      await api.salary.create({employment_id:employment.id,currency:"KZT",monthly_salary_amount_minor:majorToMinor(monthly),pay_schedule:"monthly",effective_from:date});
      setMessage("Employee account linked. Employment and salary profile saved; eligibility is still subject to the policy and server-side rules.");
      setEmail("");setName("");setExternalId("");setSalary("");await load();
    }catch(err){setError((err instanceof Error?err.message:"Could not finish employee setup.")+" If the first step succeeded, check the employee list before retrying to avoid a duplicate profile.");}
    finally{setSaving(false);}
  }
  if(loading)return <div className="h-48 animate-pulse rounded-2xl bg-white/70"/>;
  return <AppShell><div className="mx-auto max-w-5xl space-y-5"><div><p className="eyebrow mb-3">TEAM MANAGEMENT</p><h1 className="text-[42px] font-extrabold tracking-[-0.04em]">Employees</h1><p className="mt-2 text-[13px] text-ink-soft">Link an existing ARQAU account by email, then set its employment and salary profile.</p></div>
    {error&&<p role="alert" className="rounded-xl bg-red-50 p-3 text-[13px] text-red-700">{error}</p>}{message&&<p role="status" className="rounded-xl bg-green-50 p-3 text-[13px] text-green-800">{message}</p>}
    <section className={panel}><h2 className="font-extrabold">Add employee</h2><form onSubmit={add} className="mt-4 grid gap-3 sm:grid-cols-2"><label className="text-[12px] font-semibold">Registered ARQAU email<input className={field+" mt-2"} type="email" value={email} onChange={e=>setEmail(e.target.value)} required/></label><label className="text-[12px] font-semibold">Display name<input className={field+" mt-2"} value={name} onChange={e=>setName(e.target.value)}/></label><label className="text-[12px] font-semibold">Employee ID<input className={field+" mt-2"} value={externalId} onChange={e=>setExternalId(e.target.value)}/></label><label className="text-[12px] font-semibold">Monthly salary (KZT)<input className={field+" mt-2"} type="number" min="0.01" step="0.01" value={salary} onChange={e=>setSalary(e.target.value)} required/></label><button className="btn-primary justify-center sm:col-span-2" disabled={saving}><Plus size={15}/>{saving?"Saving employee…":"Link employee and save salary"}</button></form></section>
    <section className={panel}><div className="flex items-center justify-between"><h2 className="flex items-center gap-2 font-extrabold"><Users size={18} className="text-orange"/>Employees ({employees.length})</h2><button onClick={()=>void load()} className="btn-secondary text-[12px]"><RefreshCw size={14}/>Refresh</button></div><div className="mt-3 space-y-2">{employees.length===0?<p className="text-[13px] text-ink-soft">No employees linked yet. The employee must first create an ARQAU account using their email.</p>:employees.map(employee=><div key={employee.id} className="flex justify-between gap-3 rounded-xl border border-ink/[0.07] p-3"><div><p className="text-[13px] font-bold">{employee.display_name||"Employee"}</p><p className="mt-1 text-[11px] text-ink-soft">User ID: {employee.user_id} · Employee ID: {employee.external_employee_id||"—"}</p></div><span className="text-[11px] font-semibold">{employee.status}</span></div>)}</div></section>
  </div></AppShell>;
}

export function BusinessRequestsPage(){
  const locale=useLocale();
  const [company,setCompany]=useState<EmployerRead|null>(null);
  const [requests,setRequests]=useState<WageAccessRequestRead[]>([]);
  const [loading,setLoading]=useState(true);
  const [busy,setBusy]=useState("");
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const load=useCallback(async()=>{setLoading(true);setError("");try{const c=await api.employers.mine();setCompany(c);setRequests(await api.employers.listRequests(c.id));}catch(e){setError(e instanceof Error?e.message:"Could not load requests.");}finally{setLoading(false);}},[]);
  useEffect(() => { let active = true; void Promise.resolve().then(() => { if (active) void load(); }); return () => { active = false; }; }, [load]);
  const fmt=(n:number)=>formatMinorAsTenge(n,locale);
  async function act(id:string,kind:"approve"|"reject"|"paid"){if(!company)return;const action=kind==="approve"?"approve this request":kind==="reject"?"reject this request":"record an external payout for this request";if(!window.confirm(`Are you sure you want to ${action}?${kind==="paid"?" This only updates ARQAU status and does not transfer funds.":""}`))return;setBusy(id);setError("");setMessage("");try{if(kind==="approve")await api.employers.approveRequest(company.id,id);else if(kind==="reject")await api.employers.rejectRequest(company.id,id,"Rejected by employer administrator");else await api.employers.recordExternalPayout(company.id,id);setMessage(kind==="paid"?"Payout status recorded. No money was transferred by ARQAU.":"Request status updated.");await load();}catch(e){setError(e instanceof Error?e.message:"Could not update request.");}finally{setBusy("");}}
  if(loading)return <div className="h-48 animate-pulse rounded-2xl bg-white/70"/>;
  return <AppShell><div className="mx-auto max-w-5xl space-y-5"><div><p className="eyebrow mb-3">EMPLOYER REVIEW</p><h1 className="text-[42px] font-extrabold tracking-[-0.04em]">EWA requests</h1><p className="mt-2 text-[13px] text-ink-soft">Review, approve or reject employee requests. Payout remains an external employer process.</p></div>{error&&<p role="alert" className="rounded-xl bg-red-50 p-3 text-[13px] text-red-700">{error}</p>}{message&&<p role="status" className="rounded-xl bg-green-50 p-3 text-[13px] text-green-800">{message}</p>}
    <section className={panel}><div className="space-y-3">{requests.length===0?<p className="text-[13px] text-ink-soft">No requests yet.</p>:requests.map(r=><div key={r.id} className="rounded-xl border border-ink/[0.08] p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-[13px] font-bold">{r.status.toUpperCase()} · {r.user_id.slice(0,8)}</p><p className="mt-1 text-[11px] text-ink-soft">{new Date(r.created_at).toLocaleString(locale==="ru"?"ru-RU":"en-US")}</p></div><p className="text-[18px] font-extrabold numbers">{fmt(r.amount_minor)}</p></div>
      {r.status==="pending"&&<div className="mt-3 flex flex-wrap gap-2"><button disabled={busy===r.id} onClick={()=>void act(r.id,"approve")} className="btn-primary text-[12px]">Approve</button><button disabled={busy===r.id} onClick={()=>void act(r.id,"reject")} className="btn-secondary text-[12px]">Reject</button></div>}
      {r.status==="approved"&&<button disabled={busy===r.id} onClick={()=>void act(r.id,"paid")} className="btn-secondary mt-3 text-[12px]">Record external payout</button>}</div>)}</div></section>
    <p className="text-[11px] leading-relaxed text-ink-soft">“Record external payout” only changes the request status after the employer has independently sent the funds. This application has no bank transfer or payroll disbursement integration.</p>
  </div></AppShell>;
}
