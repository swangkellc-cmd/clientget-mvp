import {buildPrompt} from '../../../lib/prompt';
import {getEntitlement, recordCampaignUsage} from '../../../lib/entitlements';

// Simple in-memory sliding-window rate limiter (per IP).
// NOTE: resets on server restart / doesn't work across multiple instances.
// Replace with a durable store (Redis, Upstash, etc.) before real production traffic.
const RATE_LIMIT = 10; // requests
const RATE_WINDOW_MS = 60_000; // per 60s
const hits = new Map();

function isRateLimited(ip){
  const now = Date.now();
  const windowStart = now - RATE_WINDOW_MS;
  const timestamps = (hits.get(ip) || []).filter(t => t > windowStart);
  timestamps.push(now);
  hits.set(ip, timestamps);
  return timestamps.length > RATE_LIMIT;
}

const REQUIRED_FIELDS = ['business','city','services','price','customer','tone','goal'];

export async function POST(req){
  try{
    const ip = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
    if(isRateLimited(ip)){
      return Response.json({error:'Too many requests. Please wait a minute and try again.'},{status:429});
    }

    let body;
    try{
      body = await req.json();
    }catch{
      return Response.json({error:'Invalid request body.'},{status:400});
    }

    const missing = REQUIRED_FIELDS.filter(f => !body[f] || String(body[f]).trim()==='');
    if(missing.length){
      return Response.json({error:`Missing required fields: ${missing.join(', ')}`},{status:400});
    }

    // Entitlement check. Only enforced once DATABASE_URL is configured, so the
    // no-database demo mode described in the README keeps working out of the box.
    const userId = req.headers.get('x-user-id'); // set by middleware.js after verifying the session
    let entitlementChecked = false;
    if(process.env.DATABASE_URL){
      if(!userId){
        return Response.json({error:'Not authenticated. Please log in.'},{status:401});
      }
      const entitlement = await getEntitlement(userId);
      if(!entitlement.active){
        return Response.json({error:'No active subscription. Choose a plan to continue.'},{status:402});
      }
      if(entitlement.remaining <= 0){
        return Response.json({error: entitlement.reason || 'Monthly campaign limit reached.'},{status:402});
      }
      entitlementChecked = true;
    }

    const prompt=buildPrompt(body);
    let output;
    if(!process.env.OPENAI_API_KEY){
      output = demo(body);
    }else{
      const r=await fetch('https://api.openai.com/v1/responses',{
        method:'POST',
        headers:{'content-type':'application/json','authorization':`Bearer ${process.env.OPENAI_API_KEY}`},
        body:JSON.stringify({model:process.env.OPENAI_MODEL||'gpt-5-mini',input:prompt})
      });
      if(!r.ok){const text=await r.text();throw new Error(text)}
      const data=await r.json();
      output=data.output_text || (data.output||[]).flatMap(i=>i.content||[]).filter(c=>c.type==='output_text').map(c=>c.text).join('\n');
      output = output || 'Generation completed but no text was returned.';
    }

    if(entitlementChecked){
      // Record usage after a successful generation so failed calls don't count against the quota.
      await recordCampaignUsage(userId);
    }

    return Response.json({output});
  }catch(e){return Response.json({error:'Campaign generation failed. '+e.message},{status:500})}
}

function demo(x){return `1. THIS WEEK'S OFFER\nBook ${x.services||'your service'} in ${x.city||'your area'} this week. Clear pricing, fast response, easy scheduling. CTA: Message “BOOK” for the next available opening.\n\n2. 7-DAY ACTION PLAN\nDay 1 — Publish your strongest offer everywhere customers already look.\nDay 2 — Message 10 warm contacts and ask for one referral each.\nDay 3 — Post a before/after, process, or proof-of-work example.\nDay 4 — Contact 5 complementary local businesses for referrals.\nDay 5 — Repost the offer with a tighter availability CTA.\nDay 6 — Follow up with every lead who engaged but did not book.\nDay 7 — Ask completed customers for a review and referral.\n\n3. GOOGLE BUSINESS POST\nNeed ${x.services||'reliable local service'} in ${x.city||'your area'}? We make booking simple. ${x.edge||'Professional, responsive service.'} Message today for pricing and availability.\n\n4. FACEBOOK / NEXTDOOR POST\nLocal availability this week for ${x.services||'our service'}. Ideal for ${x.customer||'local customers who want dependable help'}. Typical pricing: ${x.price||'contact for quote'}. Message me with what you need and your preferred day.\n\n5. INSTAGRAM POST\nMore time. Less hassle. ${x.services||'Local service'} in ${x.city||'your area'} with straightforward booking. DM “BOOK” for this week’s openings.\n#localbusiness #${slug(x.city)} #servicebusiness #booklocal #smallbusiness\n\n6. CRAIGSLIST / LOCAL CLASSIFIED AD\nHEADLINE: Dependable ${x.services||'Local Service'} — ${x.city||'Local'} — Booking This Week\nBODY: Looking for ${x.services||'reliable help'}? I work with ${x.customer||'local customers'} and focus on ${x.edge||'dependable, responsive service'}. Typical pricing: ${x.price||'quote available'}. Send what you need, your neighborhood, and preferred day for availability.\n\n7. 3 DIRECT OUTREACH MESSAGES\nWarm lead: Hey — I have a few openings this week for ${x.services||'my service'}. Want me to send availability?\nPast customer: I’m opening this week’s schedule. If you need another visit—or know somebody who does—I’d appreciate the referral.\nReferral partner: I serve ${x.customer||'local customers'} in ${x.city||'the area'}. I’d love to trade referrals when our customers need each other’s services.\n\n8. 3 FOLLOW-UPS\n1) Still looking for help with this? I can send the next openings.\n2) I have an opening this week if timing is the issue. Want the details?\n3) Closing the loop—happy to help whenever you’re ready.\n\n9. BOOKING SCRIPT\nAbsolutely. For ${x.services||'this service'}, typical pricing is ${x.price||'based on the job'}. Send me your location, what you need done, and your preferred day/time and I’ll confirm the best option.\n\n10. TRACK THIS WEEK\n• Qualified inquiries\n• Quotes sent\n• Bookings\n• Revenue booked`}
function slug(s='local'){return s.toLowerCase().replace(/[^a-z0-9]+/g,'').slice(0,20)||'local'}
