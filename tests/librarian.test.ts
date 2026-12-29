import { describe, expect, it } from 'vitest';
import { DOCS_INDEX } from '../src/data/docsIndex';
import { HARNESS_SCENARIOS } from '../src/data/harnessScenarios';
import {
  BOARD_MAP,
  BOARDS,
  DEPENDENCY_EDGES,
  DEPENDENCY_NODES,
  EXHIBIT_MAP,
  EXHIBITS,
  LEARNING_TRACKS,
} from '../src/data/knowledgeGraph';
import { LibrarianEngine } from '../src/sim/librarian';
import type { BoardId, RepoId } from '../src/types';

describe('Knowledge Graph integrity', () => {
  it('defines all 6 first-class boards in BOARDS and BOARD_MAP', () => {
    const expectedBoardIds: BoardId[] = [
      'stm32f411ce_blackpill',
      'stm32g474ce_weact',
      'rp2350_pico2_arm',
      'rp2350_pico2_riscv',
      'esp32p4_pico',
      'esp32s3_feather',
    ];

    expect(BOARDS).toHaveLength(6);
    for (const id of expectedBoardIds) {
      expect(BOARD_MAP[id]).toBeDefined();
      expect(BOARD_MAP[id].id).toBe(id);
    }

    expect(BOARD_MAP.stm32f411ce_blackpill.physicalVerified).toBe(true);
    expect(BOARD_MAP.stm32f411ce_blackpill.boardHexId).toBe('0x0F411B01');
    expect(BOARD_MAP.rp2350_pico2_riscv.boardHexId).toBe('0x23500501');
    expect(BOARD_MAP.esp32p4_pico.clockMHz).toBe(360);
  });

  it('defines all 10 exhibits with zero broken relatedExhibitIds or relatedDocIds', () => {
    const expectedExhibitIds = [
      'macbook-host',
      'audio-apps-stage',
      'usb-wire-bridge',
      'hardware-deck',
      'bootloader-vault',
      'web-mixer-island',
      'vmx-pavilion',
      'embr-pavilion',
      'grand-library',
      'harness-citadel',
    ];

    expect(EXHIBITS).toHaveLength(10);
    const docIdSet = new Set(DOCS_INDEX.map((doc) => doc.id));

    for (const id of expectedExhibitIds) {
      const exhibit = EXHIBIT_MAP[id];
      expect(exhibit).toBeDefined();
      expect(exhibit.sections.length).toBeGreaterThanOrEqual(3);

      for (const relExhibitId of exhibit.relatedExhibitIds) {
        expect(EXHIBIT_MAP[relExhibitId]).toBeDefined();
      }
      for (const relDocId of exhibit.relatedDocIds) {
        expect(docIdSet.has(relDocId)).toBe(true);
      }
    }
  });

  it('validates learning tracks, dependency graph, and harness scenarios', () => {
    expect(LEARNING_TRACKS).toHaveLength(4);
    for (const track of LEARNING_TRACKS) {
      expect(track.stops.length).toBeGreaterThanOrEqual(4);
      for (const stop of track.stops) {
        expect(EXHIBIT_MAP[stop.exhibitId]).toBeDefined();
      }
    }

    expect(DEPENDENCY_NODES.length).toBeGreaterThanOrEqual(16);
    const nodeIds = new Set(DEPENDENCY_NODES.map((node) => node.id));
    for (const edge of DEPENDENCY_EDGES) {
      expect(nodeIds.has(edge.from)).toBe(true);
      expect(nodeIds.has(edge.to)).toBe(true);
    }

    expect(HARNESS_SCENARIOS).toHaveLength(6);
    for (const scenario of HARNESS_SCENARIOS) {
      expect(scenario.steps.length).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('Docs Index coverage & integrity', () => {
  it('covers all 4 repos with 48+ docs and valid relatedExhibitId links', () => {
    expect(DOCS_INDEX.length).toBeGreaterThanOrEqual(48);

    const expectedRepos: RepoId[] = ['vmx-deck', 'vmx', 'embr', 'third-party'];
    const repoCounts = new Map<RepoId, number>();

    const seenIds = new Set<string>();
    for (const doc of DOCS_INDEX) {
      expect(seenIds.has(doc.id)).toBe(false);
      seenIds.add(doc.id);

      repoCounts.set(doc.repo, (repoCounts.get(doc.repo) ?? 0) + 1);
      expect(doc.relatedExhibitId).toBeDefined();
      if (doc.relatedExhibitId) {
        expect(EXHIBIT_MAP[doc.relatedExhibitId]).toBeDefined();
      }
    }

    for (const repo of expectedRepos) {
      expect(repoCounts.get(repo) ?? 0).toBeGreaterThanOrEqual(4);
    }
  });
});

describe('LibrarianEngine', () => {
  const librarian = new LibrarianEngine();

  it('answers CoreAudio Process Taps queries accurately', () => {
    const res = librarian.ask('CoreAudio Process Taps');
    expect(res.answer).toMatch(/AudioHardwareCreateProcessTap|CATapUnmuted/i);
    expect(res.matchedDocs.some((d) => d.id === 'vmx-macos-arch')).toBe(true);
    expect(res.matchedExhibits.some((e) => e.id === 'audio-apps-stage')).toBe(true);
    expect(res.suggestedQuestions.length).toBeGreaterThan(0);
  });

  it('answers Ed25519 bootloader rollback queries accurately', () => {
    const res = librarian.ask('Ed25519 bootloader rollback');
    expect(res.answer).toMatch(/Ed25519/i);
    expect(res.answer).toMatch(/rollback/i);
    expect(res.matchedDocs.some((d) => d.id === 'deck-bootloader' || d.id === 'embr-boot-design')).toBe(true);
    expect(res.matchedExhibits.some((e) => e.id === 'bootloader-vault')).toBe(true);
  });

  it('answers Renode digital twins queries accurately', () => {
    const res = librarian.ask('Renode digital twins');
    expect(res.answer).toMatch(/Renode/i);
    expect(res.answer).toMatch(/60\+/i);
    expect(res.matchedDocs.some((d) => d.id === 'deck-emulation' || d.id === 'embr-digital-twins')).toBe(true);
    expect(res.matchedExhibits.some((e) => e.id === 'harness-citadel')).toBe(true);
  });

  it('answers COBS UQ1.15 wire protocol queries accurately', () => {
    const res = librarian.ask('COBS UQ1.15');
    expect(res.answer).toMatch(/UQ1\.15/i);
    expect(res.answer).toMatch(/0x8000/i);
    expect(res.matchedDocs.some((d) => d.id === 'deck-wire-protocol')).toBe(true);
    expect(res.matchedExhibits.some((e) => e.id === 'usb-wire-bridge')).toBe(true);
  });

  it('answers Embr 51 modules queries accurately', () => {
    const res = librarian.ask('51 modules');
    expect(res.answer).toMatch(/Embr v4\.1\.1/i);
    expect(res.answer).toMatch(/51/i);
    expect(res.matchedDocs.some((d) => d.id === 'embr-readme')).toBe(true);
    expect(res.matchedExhibits.some((e) => e.id === 'embr-pavilion')).toBe(true);
  });

  it('answers WebAssembly pairing queries accurately', () => {
    const res = librarian.ask('WebAssembly pairing');
    expect(res.answer).toMatch(/X25519|XChaCha20-Poly1305/i);
    expect(res.answer).toMatch(/60 KB/i);
    expect(res.matchedDocs.some((d) => d.id === 'deck-web-client' || d.id === 'deck-security')).toBe(true);
    expect(res.matchedExhibits.some((e) => e.id === 'web-mixer-island')).toBe(true);
  });

  it('filters searchDocs accurately by repo and category', () => {
    const embrBootDocs = librarian.searchDocs('', {
      repo: 'embr',
      category: 'Bootloader',
    });
    expect(embrBootDocs.length).toBeGreaterThanOrEqual(2);
    expect(embrBootDocs.every((d) => d.repo === 'embr' && d.category === 'Bootloader')).toBe(true);

    const vmxPlatformDocs = librarian.searchDocs('WASAPI', {
      repo: 'vmx',
      category: 'Platform Backends',
    });
    expect(vmxPlatformDocs.length).toBeGreaterThanOrEqual(1);
    expect(vmxPlatformDocs[0].id).toBe('vmx-windows-arch');

    const emptyMatch = librarian.searchDocs('WASAPI', {
      repo: 'embr',
      category: 'Bootloader',
    });
    expect(emptyMatch).toHaveLength(0);

    // Also verify positional (query, repo, category) overload and getCategories()
    expect(librarian.getCategories().length).toBeGreaterThanOrEqual(8);
    const positionalResults = librarian.searchDocs('WASAPI', 'vmx', 'Platform Backends');
    expect(positionalResults.length).toBeGreaterThanOrEqual(1);
    expect(positionalResults[0].id).toBe('vmx-windows-arch');
  });
});
