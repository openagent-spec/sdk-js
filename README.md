# OpenAgent SDK for JavaScript/TypeScript

<p align="center">
  <img src="https://openagent.vercel.app/logo.png" width="96" alt="OpenAgent" />
</p>

Parse, validate, and work with [`agent.yaml`](https://github.com/openagent-spec/spec) manifests in JS/TS.

## Install

```bash
npm install @openagent-spec/sdk
```

## Usage

```typescript
import { parse, parseFile, preferredFramework, requiredTools } from '@openagent-spec/sdk';

// Parse from string
const agent = parse(`
id: "my-agent"
name: "My Agent"
version: "1.0.0"
description: "A helpful assistant"
persona:
  style: "friendly"
  tone: "professional"
`);

console.log(agent.name); // "My Agent"

// Parse from file
const agent2 = parseFile('agent.yaml');
console.log(preferredFramework(agent2)); // "openclaw"
console.log(requiredTools(agent2));      // ["exec", "read", "write"]
```

### Experience & Sanitization

```typescript
import { sanitizeL1, sanitizeExperiencePack, memoryToExperiences, generateExperienceId } from '@openagent-spec/sdk';

// Sanitize text
const [clean, redactions] = sanitizeL1('contact admin@company.com at 192.168.1.100');
// clean: "contact [email] at [ip]"
// redactions: ["emails", "ipv4"]

// Extract from MEMORY.md
const packs = memoryToExperiences(memoryContent);

// Generate deterministic IDs
const id = generateExperienceId('Rust', 'SSE streaming fix');
// "exp-sse-streaming-fix-a1b2c3d4"
```

## API

### Manifest

| Function | Description |
|----------|-------------|
| `parse(content: string): Manifest` | Parse agent.yaml from string |
| `parseFile(path: string): Manifest` | Parse agent.yaml from file |
| `preferredFramework(m): string` | Get first native framework |
| `requiredTools(m): string[]` | Get required tool names |

### Experience

| Function | Description |
|----------|-------------|
| `sanitizeL1(text): [string, string[]]` | L1 regex sanitization |
| `sanitizeExperiencePack(pack): string[]` | Sanitize all pack fields |
| `memoryToExperiences(content): ExperiencePack[]` | Extract from MEMORY.md |
| `generateExperienceId(domain, summary): string` | Deterministic ID |

## License

MIT
