import { getPool } from './db';

// Starter is metered (10 campaigns/month); Business and Agency are unlimited
// campaign generation. Agency is additionally capped at 10 client brands —
// checked separately by requireBrandCapacity(), called wherever brands are created.
const MONTHLY_CAMPAIGN_LIMIT = { starter: 10, business: Infinity, agency: Infinity };
const BRAND_LIMIT = { starter: 1, business: 1, agency: 10 };

// Looks up the user's most relevant subscription and, for metered plans,
// how many campaigns they've generated in the current billing period.
export async function getEntitlement(userId){
  const pool = getPool();
  const { rows } = await pool.query(
    `select plan, status, current_period_end
     from subscriptions
     where user_id = $1 and status in ('active','trialing')
     order by current_period_end desc nulls last
     limit 1`,
    [userId]
  );

  if(!rows.length){
    return { active: false, plan: null, remaining: 0, reason: 'No active subscription.' };
  }

  const sub = rows[0];
  const limit = MONTHLY_CAMPAIGN_LIMIT[sub.plan] ?? 0;

  if(limit === Infinity){
    return { active: true, plan: sub.plan, remaining: Infinity };
  }

  // Count usage since the start of the current billing period. Fall back to
  // 30 days back if current_period_end hasn't been set yet (e.g. race with webhook).
  const periodStart = sub.current_period_end
    ? new Date(new Date(sub.current_period_end).setMonth(new Date(sub.current_period_end).getMonth() - 1))
    : new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

  const usage = await pool.query(
    `select count(*)::int as count from usage_events
     where user_id = $1 and event_type = 'campaign_generated' and created_at >= $2`,
    [userId, periodStart.toISOString()]
  );

  const remaining = Math.max(limit - usage.rows[0].count, 0);
  return {
    active: true,
    plan: sub.plan,
    remaining,
    reason: remaining === 0 ? `Monthly limit of ${limit} campaigns reached for the Starter plan.` : null
  };
}

export async function recordCampaignUsage(userId){
  const pool = getPool();
  await pool.query(
    `insert into usage_events(user_id, event_type, units) values ($1, 'campaign_generated', 1)`,
    [userId]
  );
}

// Call before inserting a new row into `brands`. Throws-free: returns
// { allowed, plan, limit, used } so the caller decides how to respond.
export async function checkBrandCapacity(userId){
  const pool = getPool();
  const { rows } = await pool.query(
    `select plan from subscriptions
     where user_id = $1 and status in ('active','trialing')
     order by current_period_end desc nulls last
     limit 1`,
    [userId]
  );

  if(!rows.length){
    return { allowed: false, plan: null, limit: 0, used: 0, reason: 'No active subscription.' };
  }

  const plan = rows[0].plan;
  const limit = BRAND_LIMIT[plan] ?? 1;
  const { rows: countRows } = await pool.query(
    `select count(*)::int as count from brands where user_id = $1`,
    [userId]
  );
  const used = countRows[0].count;

  return {
    allowed: used < limit,
    plan,
    limit,
    used,
    reason: used >= limit
      ? `${plan === 'agency' ? 'Agency' : plan[0].toUpperCase()+plan.slice(1)} plan is limited to ${limit} client brand${limit===1?'':'s'}. Upgrade to add more.`
      : null
  };
}
