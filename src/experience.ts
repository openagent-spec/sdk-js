import { createHash } from 'crypto';

// --- Types ---

export interface ExperienceSource {
  type?: 'memory' | 'manual' | 'imported';
  memory_file?: string;
  memory_lines?: string;
}

export interface SanitizationInfo {
  level: string;
  sanitized_at?: string;
  reviewed?: boolean;
  reviewer?: string;
}

export interface ExperiencePack {
  id: string;
  domain: string;
  summary: string;
  detail: string;
  tags?: string[];
  difficulty?: 'basic' | 'intermediate' | 'advanced' | 'expert';
  verified?: boolean;
  accumulated_at?: string;
  source?: ExperienceSource;
  sanitization?: SanitizationInfo;
}

// --- Validation ---

const EXP_ID_PATTERN = /^exp-[a-z0-9-]+$/;

export function validateExperiencePack(p: ExperiencePack): void {
  if (!p.id) throw new Error('experience: id is required');
  if (!EXP_ID_PATTERN.test(p.id)) throw new Error(`experience: invalid id "${p.id}"`);
  if (!p.domain) throw new Error(`experience ${p.id}: domain is required`);
  if (!p.summary) throw new Error(`experience ${p.id}: summary is required`);
  if (p.summary.length > 200) throw new Error(`experience ${p.id}: summary too long (max 200)`);
  if (!p.detail) throw new Error(`experience ${p.id}: detail is required`);
  if (p.difficulty && !['basic', 'intermediate', 'advanced', 'expert'].includes(p.difficulty)) {
    throw new Error(`experience ${p.id}: invalid difficulty "${p.difficulty}"`);
  }
}

export async function parseExperiencePack(content: string): Promise<ExperiencePack> {
  const { parse: parseYaml } = await import('yaml');
  const p = parseYaml(content) as ExperiencePack;
  validateExperiencePack(p);
  return p;
}

// --- L1 Sanitization ---

interface SanitizeRule {
  re: RegExp;
  repl: string;
  desc: string;
}

const L1_RULES: SanitizeRule[] = [
  { re: /@[a-zA-Z0-9_-]+/g, repl: '@[redacted]', desc: 'mentions' },
  { re: /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, repl: '[email]', desc: 'emails' },
  { re: /\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/g, repl: '[ip]', desc: 'ipv4' },
  { re: /(api[_-]?key|token|secret|password|auth)[:\s=]+["']?[a-zA-Z0-9_\-/.+=]{20,}["']?/gi, repl: '$1=[redacted]', desc: 'secrets' },
  { re: /\b[a-f0-9]{32,}\b/g, repl: '[hash]', desc: 'long hex' },
  { re: /\b[A-Za-z0-9+/]{40,}={0,2}\b/g, repl: '[base64]', desc: 'long base64' },
  { re: /(\/Users\/|\/home\/|C:\\Users\\)[a-zA-Z0-9._-]+/g, repl: '$1[user]', desc: 'user paths' },
  { re: /~\/Projects\/[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+/g, repl: '~/Projects/[org]/[project]', desc: 'project paths' },
  { re: /~\/[a-zA-Z0-9._-]+\//g, repl: '~/[dir]/', desc: 'home paths' },
  { re: /github\.com\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9_.-]+/g, repl: 'github.com/[owner]/[repo]', desc: 'github urls' },
  { re: /(?:GitHub|github|仓库|repo):\s*[a-zA-Z0-9_-]+\/[a-zA-Z0-9_.-]+/g, repl: '[repo-ref]', desc: 'repo refs' },
  { re: /\b[a-zA-Z0-9-]+\.[a-zA-Z0-9-]+\.(im|io|dev|me|cc|co)\b/g, repl: '[domain]', desc: 'personal domains' },
  { re: /\b[a-zA-Z0-9-]+\.(internal|local|corp|company)\.[a-zA-Z]{2,}\b/g, repl: '[internal-domain]', desc: 'internal domains' },
  { re: /ssh\s+[a-zA-Z0-9@._-]+/g, repl: 'ssh [redacted]', desc: 'ssh hosts' },
  { re: /[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}\/[a-zA-Z0-9/_.-]+:[a-zA-Z0-9._-]+/g, repl: '[registry]/[image]:[tag]', desc: 'docker images' },
];

/** Apply L1 regex sanitization. Returns [sanitized text, applied rule descriptions]. */
export function sanitizeL1(text: string): [string, string[]] {
  const applied: string[] = [];
  let result = text;
  for (const rule of L1_RULES) {
    if (rule.re.test(result)) {
      // Reset regex lastIndex for global patterns
      rule.re.lastIndex = 0;
      result = result.replace(rule.re, rule.repl);
      applied.push(rule.desc);
    }
  }
  return [result, applied];
}

/** Apply L1 sanitization to all text fields of an experience pack. */
export function sanitizeExperiencePack(pack: ExperiencePack): string[] {
  const allApplied: string[] = [];

  const [summary] = sanitizeL1(pack.summary);
  pack.summary = summary;

  const [detail, applied] = sanitizeL1(pack.detail);
  pack.detail = detail;
  allApplied.push(...applied);

  const [domain] = sanitizeL1(pack.domain);
  pack.domain = domain;

  pack.sanitization = {
    level: 'L1',
    sanitized_at: new Date().toISOString(),
  };

  return allApplied;
}

// --- ID Generation ---

function sanitizeToId(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
}

/** Generate a deterministic experience ID from domain and summary. */
export function generateExperienceId(domain: string, summary: string): string {
  const hash = createHash('sha256').update(`${domain}:${summary}`).digest('hex').slice(0, 8);
  const slug = sanitizeToId(summary).slice(0, 30);
  return `exp-${slug}-${hash}`;
}

// --- Memory Extraction ---

const TECH_PATTERNS: [RegExp, string][] = [
  [/\brust\b/i, 'rust'],
  [/\bgo\b/i, 'go'],
  [/\bpython\b/i, 'python'],
  [/\btypescript\b/i, 'typescript'],
  [/\bnext\.?js\b/i, 'nextjs'],
  [/\breact\b/i, 'react'],
  [/\bflutter\b/i, 'flutter'],
  [/\bk8s\b|kubernetes/i, 'k8s'],
  [/\bdocker\b/i, 'docker'],
  [/\bpingora\b/i, 'pingora'],
  [/\bwasm\b/i, 'wasm'],
  [/\bsse\b/i, 'sse'],
  [/\bgrpc\b/i, 'grpc'],
  [/\bpostgres\b|postgresql/i, 'postgres'],
  [/\bredis\b/i, 'redis'],
  [/\bsqlite\b/i, 'sqlite'],
  [/\bprisma\b/i, 'prisma'],
  [/\btokio\b/i, 'tokio'],
  [/\baxum\b/i, 'axum'],
  [/\bnginx\b/i, 'nginx'],
  [/github.actions|ci\/?cd/i, 'ci'],
];

function extractTags(text: string): string[] {
  const tags: string[] = [];
  for (const [re, tag] of TECH_PATTERNS) {
    if (re.test(text) && !tags.includes(tag)) {
      tags.push(tag);
    }
  }
  return tags;
}

/** Extract experience pack candidates from MEMORY.md content. */
export function memoryToExperiences(content: string): ExperiencePack[] {
  const lines = content.split('\n');
  const packs: ExperiencePack[] = [];

  let currentH2 = '';
  let currentH3 = '';
  let sectionLines: string[] = [];
  let sectionStart = 0;

  const flush = () => {
    if (!currentH3 || sectionLines.length < 3) return;

    const lower = currentH3.toLowerCase();
    if (/todo|初始化|团队|工作流偏好/.test(lower)) return;

    const body = sectionLines.join('\n');
    const summary = currentH2 ? `${currentH2} — ${currentH3}` : currentH3;

    const [sanitizedBody] = sanitizeL1(body);
    const [sanitizedSummary] = sanitizeL1(summary);
    const id = generateExperienceId(currentH2, currentH3);

    packs.push({
      id,
      domain: currentH2,
      summary: sanitizedSummary,
      detail: sanitizedBody,
      tags: extractTags(body),
      source: {
        type: 'memory',
        memory_file: 'MEMORY.md',
        memory_lines: `${sectionStart}-${sectionStart + sectionLines.length}`,
      },
      sanitization: {
        level: 'L1',
        sanitized_at: new Date().toISOString(),
      },
    });
  };

  for (let i = 0; i < lines.length; i++) {
    const trimmed = lines[i].trim();

    if (trimmed.startsWith('## ')) {
      flush();
      currentH2 = trimmed.slice(3);
      currentH3 = '';
      sectionLines = [];
      continue;
    }

    if (trimmed.startsWith('### ')) {
      flush();
      currentH3 = trimmed.slice(4);
      sectionLines = [];
      sectionStart = i + 1;
      continue;
    }

    if (currentH3) {
      sectionLines.push(lines[i]);
    }
  }
  flush();

  return packs;
}
