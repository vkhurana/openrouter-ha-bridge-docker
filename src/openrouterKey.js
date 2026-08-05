const KEY_URL = "https://openrouter.ai/api/v1/key";

function percentageOfLimit(usage, limit) {
  if (!Number.isFinite(usage) || !Number.isFinite(limit) || limit <= 0) {
    return null;
  }

  return Number(((usage / limit) * 100).toFixed(2));
}

function resetTimeDetails(limitReset, capturedAt) {
  const capturedAtMs = Date.parse(capturedAt);
  if (!Number.isFinite(capturedAtMs)) {
    return { secondsRemaining: null, resetsAt: null };
  }

  const resetAt = nextResetAt(limitReset, capturedAtMs);
  if (!Number.isFinite(resetAt)) {
    return { secondsRemaining: null, resetsAt: null };
  }

  const resetsAt = new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "UTC",
    timeZoneName: "short",
  }).format(new Date(resetAt));

  return {
    secondsRemaining: Math.max(0, Math.ceil((resetAt - capturedAtMs) / 1000)),
    resetsAt,
  };
}

function nextResetAt(limitReset, capturedAtMs) {
  const capturedAt = new Date(capturedAtMs);
  const year = capturedAt.getUTCFullYear();
  const month = capturedAt.getUTCMonth();
  const day = capturedAt.getUTCDate();

  switch (limitReset) {
    case "daily":
      return Date.UTC(year, month, day + 1);
    case "weekly": {
      const daysUntilMonday = ((8 - capturedAt.getUTCDay()) % 7) || 7;
      return Date.UTC(year, month, day + daysUntilMonday);
    }
    case "monthly":
      return Date.UTC(year, month + 1, 1);
    default:
      return Date.parse(limitReset);
  }
}

function normalizeKeyInfo(raw) {
  const data = raw?.data ?? raw;
  if (!data) return null;

  return {
    label: data.label ?? null,
    limit: data.limit !== null && data.limit !== undefined ? Number(data.limit) : null,
    limit_reset: data.limit_reset ?? null,
    limit_remaining:
      data.limit_remaining !== null && data.limit_remaining !== undefined
        ? Number(data.limit_remaining)
        : null,
    usage: data.usage !== null && data.usage !== undefined ? Number(data.usage) : 0,
    usage_daily:
      data.usage_daily !== null && data.usage_daily !== undefined
        ? Number(data.usage_daily)
        : 0,
    usage_weekly:
      data.usage_weekly !== null && data.usage_weekly !== undefined
        ? Number(data.usage_weekly)
        : 0,
    usage_monthly:
      data.usage_monthly !== null && data.usage_monthly !== undefined
        ? Number(data.usage_monthly)
        : 0,
    is_free_tier: Boolean(data.is_free_tier),
  };
}

export async function fetchOpenrouterKey(config) {
  const res = await fetch(config.keyUrl, {
    headers: { Authorization: `Bearer ${config.apiKey}` },
  });

  if (!res.ok) {
    const body = await res.text().catch(() => "");
    throw new Error(
      `OpenRouter key request failed: HTTP ${res.status} ${body}`
    );
  }

  const snapshot = await res.json();
  const keyInfo = normalizeKeyInfo(snapshot);

  if (!keyInfo) {
    throw new Error("OpenRouter key response missing 'data' field.");
  }

  return {
    source: "openrouter_api",
    captured_at: new Date().toISOString(),
    key: keyInfo,
  };
}

export function flattenForMqtt(snapshot) {
  const k = snapshot.key;
  const monthlyLimitPercentUsed = percentageOfLimit(k.usage_monthly, k.limit);
  const monthlyLimitReset = resetTimeDetails(
    k.limit_reset,
    snapshot.captured_at
  );

  return {
    source: snapshot.source,
    captured_at: snapshot.captured_at,
    key_label: k.label,
    key_is_free_tier: k.is_free_tier,
    usage_all_time: k.usage,
    usage_daily: k.usage_daily,
    usage_weekly: k.usage_weekly,
    usage_monthly: k.usage_monthly,
    key_limit: k.limit,
    key_limit_remaining: k.limit_remaining,
    key_limit_reset: k.limit_reset,
    monthly_limit_percent_used: monthlyLimitPercentUsed,
    monthly_limit_percent_remaining:
      monthlyLimitPercentUsed == null
        ? null
        : Number((100 - monthlyLimitPercentUsed).toFixed(2)),
    monthly_limit_reset_in: monthlyLimitReset.secondsRemaining,
    monthly_limit_resets_at: monthlyLimitReset.resetsAt,
  };
}
