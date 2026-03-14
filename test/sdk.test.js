import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'fs';
import { parse, parseFile, preferredFramework, requiredTools } from '../dist/manifest.js';
import { sanitizeL1, sanitizeExperiencePack, generateExperienceId, memoryToExperiences } from '../dist/experience.js';

describe('parse', () => {
  it('parses a minimal manifest', () => {
    const m = parse(`
id: "test-agent"
name: "Test"
version: "1.0.0"
description: "A test agent"
persona:
  style: "friendly"
  tone: "casual"
`);
    assert.equal(m.id, 'test-agent');
    assert.equal(m.name, 'Test');
    assert.equal(m.persona.style, 'friendly');
  });

  it('parses the full example', () => {
    const m = parseFile('schema/examples/rust-proxy-expert.yaml');
    assert.equal(m.id, 'rust-proxy-expert');
    assert.equal(m.name, '锈刃');
    assert.equal(m.experience?.level, 'senior');
    assert.equal(m.marketplace?.pricing?.trial, 10);
  });

  it('rejects missing id', () => {
    assert.throws(() => parse(`
name: "Test"
version: "1.0.0"
description: "test"
persona:
  style: "x"
  tone: "y"
`), /id is required/);
  });

  it('rejects bad version', () => {
    assert.throws(() => parse(`
id: "test-agent"
name: "Test"
version: "bad"
description: "test"
persona:
  style: "x"
  tone: "y"
`), /invalid version/);
  });
});

describe('helpers', () => {
  it('preferredFramework returns native', () => {
    const m = parse(`
id: "test-agent"
name: "Test"
version: "1.0.0"
description: "test"
persona:
  style: "x"
  tone: "y"
adapters:
  frameworks:
    - name: "langchain"
    - name: "openclaw"
      native: true
`);
    assert.equal(preferredFramework(m), 'openclaw');
  });

  it('requiredTools returns tool names', () => {
    const m = parse(`
id: "test-agent"
name: "Test"
version: "1.0.0"
description: "test"
persona:
  style: "x"
  tone: "y"
adapters:
  tools:
    required:
      - name: "exec"
      - name: "read"
`);
    assert.deepEqual(requiredTools(m), ['exec', 'read']);
  });
});

describe('sanitizeL1', () => {
  it('redacts emails', () => {
    const [result] = sanitizeL1('contact admin@company.com');
    assert.ok(!result.includes('admin@company.com'));
  });

  it('redacts IPs', () => {
    const [result] = sanitizeL1('connect to 192.168.1.100');
    assert.ok(!result.includes('192.168.1.100'));
  });

  it('redacts user paths', () => {
    const [result] = sanitizeL1('file at /Users/zoe/Projects');
    assert.ok(!result.includes('zoe'));
  });

  it('redacts github URLs', () => {
    const [result] = sanitizeL1('see github.com/jiusanzhou/prism');
    assert.ok(!result.includes('jiusanzhou'));
  });

  it('preserves normal text', () => {
    const text = 'Pingora SSE streaming blocked due to response_body_filter';
    const [result, applied] = sanitizeL1(text);
    assert.equal(result, text);
    assert.equal(applied.length, 0);
  });
});

describe('generateExperienceId', () => {
  it('generates deterministic ID', () => {
    const id1 = generateExperienceId('Rust', 'SSE fix');
    const id2 = generateExperienceId('Rust', 'SSE fix');
    assert.equal(id1, id2);
    assert.ok(id1.startsWith('exp-'));
  });

  it('different inputs give different IDs', () => {
    const id1 = generateExperienceId('Rust', 'SSE fix');
    const id2 = generateExperienceId('Go', 'Different');
    assert.notEqual(id1, id2);
  });
});

describe('sanitizeExperiencePack', () => {
  it('sanitizes all fields', () => {
    const pack = {
      id: 'exp-test-001',
      domain: 'Rust',
      summary: 'Fixed issue in github.com/jiusanzhou/prism',
      detail: 'Connected to 192.168.1.100 and found /Users/zoe/Projects had the fix',
    };
    const applied = sanitizeExperiencePack(pack);
    assert.ok(!pack.summary.includes('jiusanzhou'));
    assert.ok(!pack.detail.includes('192.168.1.100'));
    assert.ok(!pack.detail.includes('zoe'));
    assert.ok(applied.length > 0);
    assert.equal(pack.sanitization?.level, 'L1');
  });
});

describe('memoryToExperiences', () => {
  it('extracts from MEMORY.md format', () => {
    const memory = `# MEMORY.md

## Prism 项目

### SSE Streaming 不工作
- 现象: upstream SSE chunks 正常接收但 downstream 0 bytes
- 排查: response_filter 正常
- 解决: SSE 流不设 idle timeout

### Body Forwarding 踩坑
- 问题：request_filter 读 body 后 upstream 收不到
- 根因：删 Content-Length 不加 chunked
- 解决：enable_retry_buffering + chunked

## TODO: 未完成
- [ ] 迁移
`;
    const packs = memoryToExperiences(memory);
    assert.ok(packs.length >= 2, `expected >=2 packs, got ${packs.length}`);
    for (const p of packs) {
      assert.ok(p.sanitization);
      assert.ok(p.source?.type === 'memory');
    }
  });
});
