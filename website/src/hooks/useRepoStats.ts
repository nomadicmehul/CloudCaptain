import {useEffect, useState} from 'react';

/**
 * GitHub stats for the CloudCaptain repo, shared by the navbar star button
 * and the homepage. The repo is fetched at most once per 6 hours per browser:
 * the result is cached in localStorage, and components that mount at the same
 * time share one in-flight request. Only successful responses are cached, so
 * a rate-limited (403) or failed request is retried on the next page load.
 */
export interface RepoStats {
  stars: number;
  forks: number;
}

const REPO_API_URL = 'https://api.github.com/repos/nomadicmehul/CloudCaptain';
const CACHE_KEY = 'cc_repo_stats';
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

let inflight: Promise<RepoStats | null> | null = null;

function readCache(): RepoStats | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    if (!raw) return null;
    const {data, timestamp} = JSON.parse(raw);
    if (Date.now() - timestamp < CACHE_TTL_MS) return data as RepoStats;
  } catch {
    /* missing, corrupt or blocked storage: fetch instead */
  }
  return null;
}

function writeCache(data: RepoStats): void {
  try {
    localStorage.setItem(CACHE_KEY, JSON.stringify({data, timestamp: Date.now()}));
  } catch {
    /* storage full or blocked: ignore */
  }
}

async function fetchRepoStats(): Promise<RepoStats | null> {
  try {
    const res = await fetch(REPO_API_URL);
    if (!res.ok) return null;
    const repo = await res.json();
    const data: RepoStats = {
      stars: repo.stargazers_count ?? 0,
      forks: repo.forks_count ?? 0,
    };
    writeCache(data);
    return data;
  } catch {
    return null;
  }
}

/** Returns the repo stats, or `null` until they are known (or if GitHub is unreachable). */
export default function useRepoStats(): RepoStats | null {
  const [stats, setStats] = useState<RepoStats | null>(null);

  useEffect(() => {
    const cached = readCache();
    if (cached) {
      setStats(cached);
      return;
    }
    let cancelled = false;
    if (!inflight) {
      inflight = fetchRepoStats().finally(() => {
        inflight = null;
      });
    }
    inflight.then((data) => {
      if (!cancelled && data) setStats(data);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  return stats;
}

/** Formats a count the same way everywhere: 950 → "950", 1000 → "1k", 1234 → "1.2k". */
export function formatCount(n: number): string {
  if (n >= 1000) return `${(n / 1000).toFixed(1).replace(/\.0$/, '')}k`;
  return String(n);
}
