import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const rulesText = fs.readFileSync(path.resolve(process.cwd(), 'firestore.rules'), 'utf8');

test('Dirty Dozen #1: Global default-deny safety net is present', () => {
  assert.match(rulesText, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
});

test('Dirty Dozen #2 & #3: Strict tenant Master Gate & author identity integrity enforced on meetings', () => {
  assert.ok(rulesText.includes('function isTenantMember(tenantId)'));
  assert.ok(rulesText.includes('incoming().authorId == request.auth.uid'));
  assert.ok(rulesText.includes('isValidMeeting(incoming(), tenantId, meetingId)'));
});

test('Dirty Dozen #4 & #5: Verified email gate blocks unverified writes and spoofed admin emails', () => {
  assert.ok(rulesText.includes('request.auth.token.email_verified == true'));
  assert.ok(rulesText.includes('function isAdmin() {\n      return isVerified()'));
});

test('Dirty Dozen #6: PII isolation blocks blanket reads and list on /users', () => {
  assert.match(rulesText, /match \/users\/\{userId\}[\s\S]*allow list: if false;/);
  assert.match(rulesText, /match \/users\/\{userId\}[\s\S]*request\.auth\.uid == userId \|\| isAdmin\(\)/);
});

test('Dirty Dozen #7: Atomic tenant creation requires !exists + getAfter owner verification', () => {
  assert.ok(rulesText.includes('!exists(/databases/$(database)/documents/tenants/$(tenantId))'));
  assert.ok(rulesText.includes('getAfter(/databases/$(database)/documents/tenants/$(tenantId)).data.ownerId == request.auth.uid'));
  assert.ok(rulesText.includes('existsAfter(/databases/$(database)/documents/tenants/$(tenantId)/members/$(request.auth.uid))'));
});

test('Dirty Dozen #8-#12: Shadow field prevention, ID regex, timestamps, and terminal state lock', () => {
  assert.ok(rulesText.includes('data.keys().hasOnly('));
  assert.ok(rulesText.includes('affectedKeys().hasOnly('));
  assert.ok(rulesText.includes("id.matches('^[a-zA-Z0-9_\\\\-]+$')"));
  assert.ok(rulesText.includes('incoming().createdAt == request.time'));
  assert.ok(rulesText.includes('incoming().updatedAt == request.time'));
  assert.ok(rulesText.includes("existing().status != 'archived'"));
});
