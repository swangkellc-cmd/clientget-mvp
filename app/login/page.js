'use client';
import {Suspense, useState} from 'react';
import {useRouter, useSearchParams} from 'next/navigation';

export default function Login(){
  return <Suspense fallback={null}><LoginForm/></Suspense>;
}

function LoginForm(){
  const [email,setEmail]=useState(''); const [password,setPassword]=useState('');
  const [error,setError]=useState(''); const [loading,setLoading]=useState(false);
  const router = useRouter();
  const searchParams = useSearchParams();
  const plan = searchParams.get('plan');
  const next = searchParams.get('next');

  async function submit(e){
    e.preventDefault(); setLoading(true); setError('');
    try{
      const r = await fetch('/api/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email,password})});
      const j = await r.json();
      if(!r.ok){ setError(j.error || 'Login failed.'); setLoading(false); return; }
      if(plan){
        const form = document.createElement('form');
        form.method = 'POST'; form.action = '/api/checkout';
        const input = document.createElement('input');
        input.type='hidden'; input.name='plan'; input.value=plan;
        form.appendChild(input); document.body.appendChild(form); form.submit();
        return;
      }
      router.push(next || '/dashboard');
    }catch{
      setError('Network error — please try again.'); setLoading(false);
    }
  }

  return <main className="dashboard"><div className="toprow"><a className="brand" href="/">CLIENTGET</a></div>
    <div className="card" style={{marginTop:22,maxWidth:420}}>
      <h1>Log in</h1>
      <form onSubmit={submit} className="formgrid" style={{gridTemplateColumns:'1fr'}}>
        <div className="field"><label>Email</label><input required type="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@business.com"/></div>
        <div className="field"><label>Password</label><input required type="password" value={password} onChange={e=>setPassword(e.target.value)} placeholder="Your password"/></div>
        <div className="field"><button className="btn primary" disabled={loading}>{loading?'Logging in…':'Log in'}</button></div>
      </form>
      {error && <div className="output error">{error}</div>}
      <p className="muted" style={{marginTop:14}}>No account yet? <a href={`/signup${plan?`?plan=${plan}`:''}`}>Sign up</a></p>
    </div>
  </main>;
}
