'use client';
import {useState} from 'react';

export default function Dashboard(){
 const [loading,setLoading]=useState(false); const [result,setResult]=useState(''); const [error,setError]=useState('');
 async function submit(e){
   e.preventDefault();setLoading(true);setResult('');setError('');
   const data=Object.fromEntries(new FormData(e.currentTarget));
   try{
     const r=await fetch('/api/generate',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)});
     const j=await r.json();
     if(!r.ok || j.error){ setError(j.error || `Request failed (${r.status}).`); }
     else{ setResult(j.output || 'No output'); }
   }catch(err){
     setError('Network error — please check your connection and try again.');
   }finally{
     setLoading(false);
   }
 }
 async function logout(){
   await fetch('/api/auth/logout',{method:'POST'});
   window.location.href='/';
 }
 return <main className="dashboard"><div className="toprow"><a className="brand" href="/">CLIENTGET</a><span className="status">MVP CAMPAIGN BUILDER</span><button className="btn" onClick={logout} style={{marginLeft:'auto'}}>Log out</button></div><div className="card" style={{marginTop:22}}><h1>Build my 7-day client campaign</h1><p className="muted">Give us the facts. CLIENTGET turns them into a focused weekly acquisition plan.</p><form onSubmit={submit} className="formgrid"><Field name="business" label="Business / service" placeholder="Barely Dirty Cleaning"/><Field name="city" label="City / service area" placeholder="San Francisco, CA"/><Field name="services" label="Main services" placeholder="Apartment cleaning, deep cleaning, move-out cleaning"/><Field name="price" label="Typical price" placeholder="$120–$250"/><Field name="customer" label="Ideal customer" placeholder="Busy professionals, Airbnb hosts, move-outs"/><Field name="tone" label="Brand tone" placeholder="Upscale, direct, friendly"/><div className="field full"><label>What makes you different?</label><textarea name="edge" placeholder="Fast booking, discreet service, supplies available, weekend appointments..."/></div><div className="field full"><label>Goal this week</label><select name="goal" defaultValue="bookings"><option value="bookings">Get bookings now</option><option value="leads">Generate leads</option><option value="reviews">Get reviews and referrals</option><option value="launch">Launch a new service</option></select></div><div className="field full"><button className="btn primary" disabled={loading}>{loading?'Building campaign…':'Generate campaign'}</button></div></form>{error&&<div className="output error">{error}</div>}{result&&<div className="output">{result}</div>}</div></main>
}
function Field({name,label,placeholder}){return <div className="field"><label>{label}</label><input required name={name} placeholder={placeholder}/></div>}
