import { describe, expect, it } from 'vitest';
import {
  CIRCUIT_TEMPLATES,
  generateCircuit,
} from './generator';
import {
  buildBreadboardNetlist,
  getButtonFootprint,
  getStripHoles,
} from './netlist';
import {
  applyAttemptOutcome,
  createInitialSkillProfile,
  getWeakestDimension,
} from './progression';
import type { JumperWire, PlacedComponent, TargetCircuit } from './types';
import { validateCircuit } from './validator';

describe('Breadboard Netlist & Internal Strip Continuity', () => {
  it('connects 12a-12e as one strip and isolates 12f-12j across the center ravine', () => {
    const netlist = buildBreadboardNetlist([], []);

    expect(netlist.dsu.connected('12a', '12e')).toBe(true);
    expect(netlist.dsu.connected('12b', '12d')).toBe(true);
    expect(netlist.dsu.connected('12f', '12j')).toBe(true);
    expect(netlist.dsu.connected('12a', '12f')).toBe(false);
    expect(netlist.dsu.connected('12e', '12f')).toBe(false);
    expect(netlist.dsu.connected('12a', '13a')).toBe(false);

    const leftStrip = getStripHoles('12a');
    expect(leftStrip).toEqual(['12a', '12b', '12c', '12d', '12e']);
    expect(leftStrip).not.toContain('12f');

    const connectedTo12a = netlist.getConnectedHoles('12a');
    expect(connectedTo12a).toEqual(['12a', '12b', '12c', '12d', '12e']);
  });

  it('pre-links top and bottom VCC (+) rails and top and bottom GND (-) rails', () => {
    const netlist = buildBreadboardNetlist([], []);
    expect(netlist.dsu.connected('t+1', 'b+25')).toBe(true);
    expect(netlist.dsu.connected('t-1', 'b-25')).toBe(true);
    expect(netlist.dsu.connected('t+1', 't-1')).toBe(false);
    expect(netlist.isPowerShorted).toBe(false);
  });

  it('unions strips across the center ravine when bridged by a jumper wire or 4-pin tactile button', () => {
    const btnPins = getButtonFootprint(10)!;
    const components: PlacedComponent[] = [
      { id: 'sw1', type: 'button', pins: btnPins },
    ];
    const wires: JumperWire[] = [
      { id: 'w1', from: '15e', to: '15f', color: 'amber' },
    ];
    const netlist = buildBreadboardNetlist(components, wires);

    // Jumper wire connects 15a..15e with 15f..15j
    expect(netlist.dsu.connected('15a', '15j')).toBe(true);
    expect(netlist.getConnectedWireIds('15a')).toContain('w1');

    // Tactile button bridges row 10 (a..e <-> f..j) and row 12 (a..e <-> f..j), keeping row 10 & 12 isolated
    expect(netlist.dsu.connected('10a', '10j')).toBe(true);
    expect(netlist.dsu.connected('12a', '12j')).toBe(true);
    expect(netlist.dsu.connected('10a', '12a')).toBe(false);
  });
});

describe('Canonical Netlist Validator & Structured Diagnostics', () => {
  const profile = createInitialSkillProfile();
  const baseCircuit: TargetCircuit = generateCircuit(profile, {
    seed: 101,
    forceTemplateId: 't1_series_led_high',
  });
  const rVal = baseCircuit.components.find((c) => c.type === 'resistor')!.value!;

  it('accepts alternative physical wire routings and swapped resistor leads matching the same netlist', () => {
    // Route across the ravine using completely different rows and bottom rails, with resistor pins reversed (b->a)
    const components: PlacedComponent[] = [
      {
        id: 'u_r1',
        type: 'resistor',
        value: rVal,
        pins: { a: '22g', b: '18g' }, // Reversed a/b order, right side of ravine
      },
      {
        id: 'u_d1',
        type: 'led',
        color: 'green',
        pins: { anode: '25b', cathode: '28b' }, // Left side of ravine
      },
    ];
    const wires: JumperWire[] = [
      { id: 'w_vcc', from: 'b+18', to: '18j', color: 'red' },
      { id: 'w_mid', from: '22f', to: '25e', color: 'amber' }, // Jump across ravine
      { id: 'w_gnd', from: '28a', to: 'b-24', color: 'black' },
    ];

    const result = validateCircuit(components, wires, baseCircuit);
    expect(result.valid).toBe(true);
    expect(result.diagnostics).toHaveLength(0);
    expect(result.matchedNets.N1).toBeDefined();
  });

  it('detects SHORT_SAME_ROW when a resistor spans 12a and 12d on the same strip', () => {
    const components: PlacedComponent[] = [
      { id: 'u_r1', type: 'resistor', value: rVal, pins: { a: '12a', b: '12d' } },
    ];
    const result = validateCircuit(components, [], baseCircuit);

    expect(result.valid).toBe(false);
    expect(result.diagnostics.some((d) => d.code === 'SHORT_SAME_ROW')).toBe(true);
    expect(result.shortedHoles).toContain('12a');
    expect(result.shortedHoles).toContain('12d');
  });

  it('detects POLARITY_REVERSED when an LED anode and cathode are swapped', () => {
    const components: PlacedComponent[] = [
      { id: 'u_r1', type: 'resistor', value: rVal, pins: { a: '5c', b: '10c' } },
      { id: 'u_d1', type: 'led', color: 'red', pins: { anode: '14d', cathode: '10d' } }, // Reversed!
    ];
    const wires: JumperWire[] = [
      { id: 'w1', from: 't+4', to: '5a', color: 'red' },
      { id: 'w2', from: '14a', to: 't-12', color: 'black' },
    ];

    const result = validateCircuit(components, wires, baseCircuit);
    expect(result.valid).toBe(false);
    expect(result.diagnostics.some((d) => d.code === 'POLARITY_REVERSED')).toBe(true);
  });

  it('detects RAIL_SWAPPED when VCC and GND connections are swapped', () => {
    const components: PlacedComponent[] = [
      { id: 'u_r1', type: 'resistor', value: rVal, pins: { a: '5c', b: '10c' } },
      { id: 'u_d1', type: 'led', color: 'red', pins: { anode: '10d', cathode: '14d' } },
    ];
    const wires: JumperWire[] = [
      // Swapped rails: R1 goes to GND, LED cathode goes to VCC
      { id: 'w1', from: 't-4', to: '5a', color: 'black' },
      { id: 'w2', from: '14a', to: 't+12', color: 'red' },
    ];

    const result = validateCircuit(components, wires, baseCircuit);
    expect(result.valid).toBe(false);
    expect(result.diagnostics.some((d) => d.code === 'RAIL_SWAPPED')).toBe(true);
  });

  it('enforces discrete resistor values via MISSING_COMPONENT when wrong ohm value is used', () => {
    const wrongVal = rVal === '220' ? '10k' : '220';
    const components: PlacedComponent[] = [
      { id: 'u_r1', type: 'resistor', value: wrongVal, pins: { a: '5c', b: '10c' } },
      { id: 'u_d1', type: 'led', color: 'red', pins: { anode: '10d', cathode: '14d' } },
    ];
    const wires: JumperWire[] = [
      { id: 'w1', from: 't+4', to: '5a', color: 'red' },
      { id: 'w2', from: '14a', to: 't-12', color: 'black' },
    ];

    const result = validateCircuit(components, wires, baseCircuit);
    expect(result.valid).toBe(false);
    expect(result.diagnostics.some((d) => d.code === 'MISSING_COMPONENT')).toBe(true);
  });

  it('detects NET_MISMATCH when a node is left disconnected / floating', () => {
    const components: PlacedComponent[] = [
      { id: 'u_r1', type: 'resistor', value: rVal, pins: { a: '5c', b: '10c' } },
      { id: 'u_d1', type: 'led', color: 'red', pins: { anode: '11d', cathode: '14d' } }, // Row 11 != Row 10!
    ];
    const wires: JumperWire[] = [
      { id: 'w1', from: 't+4', to: '5a', color: 'red' },
      { id: 'w2', from: '14a', to: 't-12', color: 'black' },
    ];

    const result = validateCircuit(components, wires, baseCircuit);
    expect(result.valid).toBe(false);
    expect(result.diagnostics.some((d) => d.code === 'NET_MISMATCH')).toBe(true);
  });
});

describe('Procedural Circuit Generator & Adaptive Progression', () => {
  it('guarantees every template across tiers 1-4 has a valid, solvable physical breadboard solution', () => {
    const profile = createInitialSkillProfile();

    for (const tpl of CIRCUIT_TEMPLATES) {
      for (const seed of [1, 42, 999]) {
        const circuit = generateCircuit(profile, {
          seed,
          forceTemplateId: tpl.id,
        });

        // Verify no two component pins share the exact same physical hole
        const occupiedHoles = new Set<string>();
        for (const comp of circuit.referenceSolution.components) {
          for (const hole of Object.values(comp.pins)) {
            expect(occupiedHoles.has(hole)).toBe(false);
            occupiedHoles.add(hole);
          }
        }

        // Verify reference solution passes canonical netlist validation
        const res = validateCircuit(
          circuit.referenceSolution.components,
          circuit.referenceSolution.wires,
          circuit,
        );
        expect(res.valid, `Template ${tpl.id} (seed ${seed}) failed: ${JSON.stringify(res.diagnostics)}`).toBe(true);
      }
    }
  });

  it('generates valid, solvable circuits dynamically for tiers 1 through 4', () => {
    for (const tier of [1, 2, 3, 4] as const) {
      const profile = { ...createInitialSkillProfile(), tier };
      for (let i = 0; i < 6; i++) {
        const circuit = generateCircuit(profile, {
          seed: tier * 1000 + i * 37,
          mode: 'adaptive',
          forceTier: tier,
        });
        expect(circuit.tier).toBeLessThanOrEqual(tier);
        expect(circuit.components.length).toBeGreaterThanOrEqual(2);
        const res = validateCircuit(
          circuit.referenceSolution.components,
          circuit.referenceSolution.wires,
          circuit,
        );
        expect(res.valid).toBe(true);
      }
    }
  });

  it('updates mastery, streak, and mistake counters and drills weak spots', () => {
    let profile = createInitialSkillProfile();
    const circuit = generateCircuit(profile, {
      seed: 77,
      forceTemplateId: 't1_series_led_high',
    });

    // Simulate a failed attempt with SHORT_SAME_ROW
    const badRes = validateCircuit(
      [{ id: 'r1', type: 'resistor', value: '220', pins: { a: '12a', b: '12d' } }],
      [],
      circuit,
    );
    const afterFail = applyAttemptOutcome(profile, circuit, badRes, false, false);
    expect(afterFail.profile.mistakes.SHORT_SAME_ROW).toBe(1);
    expect(afterFail.profile.streak).toBe(0);
    profile = afterFail.profile;

    // Simulate a successful attempt using reference solution
    const goodRes = validateCircuit(
      circuit.referenceSolution.components,
      circuit.referenceSolution.wires,
      circuit,
    );
    const afterPass = applyAttemptOutcome(profile, circuit, goodRes, false, false);
    expect(afterPass.profile.streak).toBe(1);
    expect(afterPass.profile.totalSolved).toBe(1);
    expect(afterPass.profile.mastery.series).toBeGreaterThan(profile.mastery.series);
    expect(afterPass.profile.mastery.polarity).toBeGreaterThan(profile.mastery.polarity);

    // Weakest dimension detection should work cleanly
    const weak = getWeakestDimension(afterPass.profile);
    expect(['series', 'polarity']).toContain(weak);
  });
});
