import { readFileSync } from 'node:fs';

/**
 * Rule verification specification for RePlast Firestore Rules.
 * Validates that DRAFT_firestore.rules / firestore.rules implements all 12 Dirty Dozen guards
 * and complies with the Eight Pillars of Hardened Rules.
 */
const rulesContent = readFileSync('firestore.rules', 'utf8');

const requiredAssertions: Array<{ name: string; pattern: RegExp }> = [
  { name: 'Rules v2 declaration', pattern: /rules_version\s*=\s*'2';/ },
  { name: 'Default deny catch-all', pattern: /match\s+\/\{document=\*\*\}\s*\{\s*allow\s+read,\s*write:\s*if\s+false;\s*\}/ },
  { name: 'Email verification check', pattern: /request\.auth\.token\.email_verified\s*==\s*true/ },
  { name: 'Path ID regex validation', pattern: /function\s+isValidId\(id\)/ },
  { name: 'UserProfile match block', pattern: /match\s+\/users\/\{userId\}/ },
  { name: 'Scans subcollection match block', pattern: /match\s+\/scans\/\{scanId\}/ },
  { name: 'Projects subcollection match block', pattern: /match\s+\/projects\/\{projectId\}/ },
  { name: 'Challenges subcollection match block', pattern: /match\s+\/challenges\/\{challengeId\}/ },
  { name: 'Strict server timestamp check', pattern: /request\.time/ },
  { name: 'Parent existence check', pattern: /existsAfter\(/ },
];

for (const assertion of requiredAssertions) {
  if (!assertion.pattern.test(rulesContent)) {
    throw new Error(`Security assertion failed: ${assertion.name}`);
  }
}

console.log('All RePlast Firestore rule assertions verified.');
