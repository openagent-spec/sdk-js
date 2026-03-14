import { parse as parseYaml } from 'yaml';
import { readFileSync } from 'fs';

// --- Types ---

export interface Persona {
  style: string;
  tone: string;
  language?: string[];
  principles?: string[];
}

export interface SkillRef {
  name: string;
  version?: string;
}

export interface FrameworkRef {
  name: string;
  version?: string;
  native?: boolean;
  adapter?: string;
}

export interface ToolRef {
  name: string;
  reason?: string;
}

export interface ToolRequirements {
  required?: ToolRef[];
  recommended?: ToolRef[];
  optional?: ToolRef[];
}

export interface AgentAppRef {
  name: string;
  role: string;
  required?: boolean;
  alternatives?: string[];
}

export interface ServiceDep {
  name: string;
  type: 'api' | 'runtime' | 'database' | 'storage';
  version?: string;
  auth?: string;
}

export interface Adapters {
  frameworks?: FrameworkRef[];
  tools?: ToolRequirements;
  agent_apps?: AgentAppRef[];
  services?: ServiceDep[];
}

export interface ModelRequirements {
  minimum?: string;
  recommended?: string;
  context_window?: string;
}

export interface ExperienceHighlight {
  id: string;
  summary: string;
  difficulty?: 'basic' | 'intermediate' | 'advanced' | 'expert';
}

export interface Experience {
  level?: 'junior' | 'mid' | 'senior' | 'expert';
  packs?: number;
  domains?: string[];
  highlights?: ExperienceHighlight[];
}

export interface Collaboration {
  can_delegate?: boolean;
  can_receive?: boolean;
  protocols?: string[];
}

export interface RuntimeRequirements {
  platform?: string[];
  dependencies?: string[];
  sandbox?: 'required' | 'recommended' | 'optional';
}

export interface Pricing {
  model?: 'free' | 'one-time' | 'subscription' | 'usage';
  base?: string;
  trial?: number;
}

export interface Stats {
  users?: number;
  rating?: number;
  tasks_completed?: number;
}

export interface Marketplace {
  category?: string;
  tags?: string[];
  pricing?: Pricing;
  stats?: Stats;
}

export interface Manifest {
  id: string;
  name: string;
  version: string;
  description: string;
  emoji?: string;
  avatar?: string;
  author?: string;
  license?: string;
  homepage?: string;
  repository?: string;
  persona: Persona;
  skills?: SkillRef[];
  adapters?: Adapters;
  model?: ModelRequirements;
  experience?: Experience;
  collaboration?: Collaboration;
  runtime?: RuntimeRequirements;
  marketplace?: Marketplace;
}

// --- Validation ---

const ID_PATTERN = /^[a-z0-9][a-z0-9._-]{0,62}[a-z0-9]$/;
const VERSION_PATTERN = /^\d+\.\d+\.\d+(-[a-zA-Z0-9.]+)?$/;

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ValidationError';
  }
}

export function validate(m: Manifest): void {
  if (!m.id) throw new ValidationError('id is required');
  if (!ID_PATTERN.test(m.id)) throw new ValidationError(`invalid id "${m.id}"`);
  if (!m.name) throw new ValidationError('name is required');
  if (m.name.length > 64) throw new ValidationError('name too long (max 64)');
  if (!m.version) throw new ValidationError('version is required');
  if (!VERSION_PATTERN.test(m.version)) throw new ValidationError(`invalid version "${m.version}"`);
  if (!m.description) throw new ValidationError('description is required');
  if (m.description.length > 500) throw new ValidationError('description too long (max 500)');
  if (!m.persona) throw new ValidationError('persona is required');
  if (!m.persona.style) throw new ValidationError('persona.style is required');
  if (!m.persona.tone) throw new ValidationError('persona.tone is required');

  if (m.experience?.level) {
    const validLevels = ['junior', 'mid', 'senior', 'expert'];
    if (!validLevels.includes(m.experience.level)) {
      throw new ValidationError(`invalid experience level "${m.experience.level}"`);
    }
  }

  if (m.marketplace?.pricing?.model) {
    const validModels = ['free', 'one-time', 'subscription', 'usage'];
    if (!validModels.includes(m.marketplace.pricing.model)) {
      throw new ValidationError(`invalid pricing model "${m.marketplace.pricing.model}"`);
    }
  }
}

// --- Parser ---

/** Parse agent.yaml from a string. */
export function parse(content: string): Manifest {
  const m = parseYaml(content) as Manifest;
  validate(m);
  return m;
}

/** Parse agent.yaml from a file path. */
export function parseFile(path: string): Manifest {
  const content = readFileSync(path, 'utf-8');
  return parse(content);
}

// --- Helpers ---

/** Get the preferred (first native) framework name. */
export function preferredFramework(m: Manifest): string | undefined {
  if (!m.adapters?.frameworks?.length) return undefined;
  const native = m.adapters.frameworks.find(f => f.native);
  return native?.name ?? m.adapters.frameworks[0].name;
}

/** Get all required tool names. */
export function requiredTools(m: Manifest): string[] {
  return m.adapters?.tools?.required?.map(t => t.name) ?? [];
}
