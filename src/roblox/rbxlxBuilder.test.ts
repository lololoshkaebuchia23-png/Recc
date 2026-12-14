import test from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeRobloxAssetId } from './luauScripts';
import { generateKorpus4Rbxlx } from './rbxlxBuilder';

/**
 * Lightweight strict XML tag balance & referent uniqueness validator (strips CDATA blocks first).
 */
function assertValidXmlStructure(xml: string): void {
  const withoutCdata = xml.replace(/<!\[CDATA\[[\s\S]*?\]\]>/g, '');
  const tagRegex = /<\/?([A-Za-z0-9_:-]+)(?:\s[^>]*)?(\/?)>/g;
  const stack: string[] = [];
  let match: RegExpExecArray | null;

  while ((match = tagRegex.exec(withoutCdata)) !== null) {
    const full = match[0];
    const tag = match[1];
    const selfClosing = match[2] === '/';
    if (full.startsWith('</')) {
      const top = stack.pop();
      assert.equal(top, tag, `Mismatched XML closing tag: expected </${top}>, got </${tag}>`);
    } else if (!selfClosing) {
      stack.push(tag);
    }
  }
  assert.equal(stack.length, 0, `Unclosed XML tags remaining: ${stack.join(', ')}`);

  // Every referent must be unique
  const refRegex = /referent="(RBX\d+)"/g;
  const seen = new Set<string>();
  let refMatch: RegExpExecArray | null;
  while ((refMatch = refRegex.exec(withoutCdata)) !== null) {
    const ref = refMatch[1];
    assert.equal(seen.has(ref), false, `Duplicate Roblox referent: ${ref}`);
    seen.add(ref);
  }
  assert.ok(seen.size > 150, `Expected rich Roblox place referents, got ${seen.size}`);
}

test('sanitizeRobloxAssetId normalizes valid Roblox numeric IDs and rejects junk', () => {
  assert.equal(sanitizeRobloxAssetId('123456789'), 'rbxassetid://123456789');
  assert.equal(sanitizeRobloxAssetId('rbxassetid://987654321'), 'rbxassetid://987654321');
  assert.equal(sanitizeRobloxAssetId('  https://create.roblox.com/store/asset/555444333  '), 'rbxassetid://555444333');
  assert.equal(sanitizeRobloxAssetId('abc'), '');
  assert.equal(sanitizeRobloxAssetId(''), '');
});

test('generateKorpus4Rbxlx outputs well-formed Roblox Studio v4 XML with all services, 3D architecture, and Luau scripts', () => {
  const place = generateKorpus4Rbxlx({
    defaultDifficulty: 'nightmare',
    audio: {
      proximitySoundId: '111222333',
      screamerSoundId: '444555666',
      ambientSoundId: '777888999',
    },
  });

  assert.equal(place.fileName, 'Korpus4_RobloxPlace.rbxlx');
  assert.ok(place.byteSize > 30_000, 'Generated .rbxlx should contain complete 3D bunker + Luau scripts');
  assert.ok(place.partCount >= 220, `Expected 220+ baked 3D Parts, got ${place.partCount}`);
  assert.equal(place.scripts.length, 3);

  // Strict XML tag balance + unique referents + zero NaN coordinates
  assert.equal(place.xml.includes('NaN'), false, 'Generated .rbxlx XML must never contain NaN');
  assertValidXmlStructure(place.xml);

  // Core Roblox Studio root services
  for (const cls of [
    'Workspace',
    'Lighting',
    'Atmosphere',
    'ColorCorrectionEffect',
    'SoundService',
    'ReplicatedStorage',
    'ServerScriptService',
    'StarterGui',
    'StarterPlayer',
    'StarterPlayerScripts',
    'SpawnLocation',
  ]) {
    assert.ok(place.xml.includes(`class="${cls}"`), `Missing Roblox service/class: ${cls}`);
  }

  // Baked 10 hollow steel lockers with 4 real 3D horizontal louver slats ("прорези") each = 40 slats
  const slatMatches = place.xml.match(/<string name="Name">LouverSlat_[1-4]<\/string>/g) ?? [];
  assert.equal(slatMatches.length, 40, '10 lockers x 4 angled 3D slats = 40 LouverSlat parts');

  // Baked 16 grounded supply crates with lids and grounded battery packs
  const crateMatches = place.xml.match(/<string name="Name">CrateLid<\/string>/g) ?? [];
  assert.equal(crateMatches.length, 16, 'All 16 grounded supply crates must be baked into .rbxlx');

  // Baked 8-slot Main Breaker Panel with 10s HoldDuration when defaultDifficulty is nightmare
  assert.ok(place.xml.includes('<string name="Name">MainBreakerPanel</string>'));
  assert.ok(place.xml.includes('<string name="Name">FuseSlot_8</string>'));
  assert.ok(place.xml.includes('<float name="HoldDuration">10</float>'));

  // Baked 6 Field Notes with IntValue NoteIndex children
  const noteIdxMatches = place.xml.match(/<string name="Name">NoteIndex<\/string>/g) ?? [];
  assert.equal(noteIdxMatches.length, 6);

  // Custom sanitized audio IDs injected into BunkerConfig Luau
  const configScript = place.scripts.find((s) => s.id === 'config')!;
  assert.ok(configScript.code.includes('proximityId = "rbxassetid://111222333"'));
  assert.ok(configScript.code.includes('screamerId = "rbxassetid://444555666"'));
  assert.ok(configScript.code.includes('ambientId = "rbxassetid://777888999"'));
  assert.ok(configScript.code.includes('requiredFuses = 8'));
  assert.ok(configScript.code.includes('installDuration = 10'));
  assert.ok(configScript.code.includes('screamerPlaybackSpeed = 0.62'));

  // Server script uses valid KeyboardKeyCode (not KeyboardCode) and reads IntValue NoteIndex
  const serverScript = place.scripts.find((s) => s.id === 'server')!;
  assert.ok(serverScript.code.includes('prompt.KeyboardKeyCode = Enum.KeyCode.E'));
  assert.equal(serverScript.code.includes('prompt.KeyboardCode'), false);
  assert.ok(serverScript.code.includes('FindFirstChild("NoteIndex")'));
});

test('generateKorpus4Rbxlx configures 5s hold duration on normal difficulty', () => {
  const place = generateKorpus4Rbxlx({ defaultDifficulty: 'normal' });
  assertValidXmlStructure(place.xml);
  assert.ok(place.xml.includes('<float name="HoldDuration">5</float>'));
});
