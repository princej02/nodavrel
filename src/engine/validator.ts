import {
  buildBreadboardNetlist,
  getInternalStripId,
  type BreadboardNetlist,
} from './netlist';
import type {
  ComponentType,
  HoleId,
  JumperWire,
  NetId,
  PlacedComponent,
  ResistorValue,
  TargetCircuit,
  TargetComponentSpec,
  ValidationDiagnostic,
  ValidationResult,
} from './types';

function formatResistorValue(val?: ResistorValue): string {
  if (!val) return '';
  return `${val}Ω`;
}

function componentDisplayName(type: ComponentType, value?: ResistorValue, label?: string): string {
  const prefix = label ? `${label} ` : '';
  switch (type) {
    case 'resistor':
      return `${prefix}${formatResistorValue(value)} Resistor`.trim();
    case 'led':
      return `${prefix}LED`.trim();
    case 'npn':
      return `${prefix}NPN Transistor`.trim();
    case 'button':
      return `${prefix}Tactile Button`.trim();
  }
}

function signatureOf(type: ComponentType, value?: ResistorValue): string {
  return type === 'resistor' ? `resistor:${value ?? 'unknown'}` : type;
}

interface CandidateBinding {
  pinToUserNet: Record<string, string>;
  reversed: boolean;
}

function getCandidateBindings(
  tc: TargetComponentSpec,
  uc: PlacedComponent,
  netlist: BreadboardNetlist,
  ignorePolarity: boolean,
): CandidateBinding[] {
  if (tc.type !== uc.type) return [];
  if (tc.type === 'resistor' && tc.value !== uc.value) return [];

  if (tc.type === 'resistor') {
    const a = uc.pins.a;
    const b = uc.pins.b;
    if (!a || !b) return [];
    const nA = netlist.getNetRoot(a);
    const nB = netlist.getNetRoot(b);
    return [
      { pinToUserNet: { a: nA, b: nB }, reversed: false },
      { pinToUserNet: { a: nB, b: nA }, reversed: false },
    ];
  }

  if (tc.type === 'button') {
    const a1 = uc.pins.a1;
    const b1 = uc.pins.b1;
    if (!a1 || !b1) return [];
    const nA = netlist.getNetRoot(a1);
    const nB = netlist.getNetRoot(b1);
    return [
      { pinToUserNet: { a: nA, b: nB }, reversed: false },
      { pinToUserNet: { a: nB, b: nA }, reversed: false },
    ];
  }

  if (tc.type === 'led') {
    const anode = uc.pins.anode;
    const cathode = uc.pins.cathode;
    if (!anode || !cathode) return [];
    const nAnode = netlist.getNetRoot(anode);
    const nCathode = netlist.getNetRoot(cathode);
    const list: CandidateBinding[] = [
      { pinToUserNet: { anode: nAnode, cathode: nCathode }, reversed: false },
    ];
    if (ignorePolarity) {
      list.push({
        pinToUserNet: { anode: nCathode, cathode: nAnode },
        reversed: true,
      });
    }
    return list;
  }

  // npn
  const c = uc.pins.collector;
  const b = uc.pins.base;
  const e = uc.pins.emitter;
  if (!c || !b || !e) return [];
  const nC = netlist.getNetRoot(c);
  const nB = netlist.getNetRoot(b);
  const nE = netlist.getNetRoot(e);
  const list: CandidateBinding[] = [
    { pinToUserNet: { collector: nC, base: nB, emitter: nE }, reversed: false },
  ];
  if (ignorePolarity) {
    // Allow swapped C/E or other pin permutations to diagnose reversed transistor orientation
    const perms: Array<[string, string, string]> = [
      [nE, nB, nC],
      [nC, nE, nB],
      [nB, nC, nE],
      [nB, nE, nC],
      [nE, nC, nB],
    ];
    for (const [pc, pb, pe] of perms) {
      list.push({
        pinToUserNet: { collector: pc, base: pb, emitter: pe },
        reversed: true,
      });
    }
  }
  return list;
}

interface BijectionMatch {
  netMap: Record<NetId, string>;
  compMap: Record<string, string>;
  reversedUserCompIds: string[];
}

const COMP_CONSTRAINT_ORDER: Record<ComponentType, number> = {
  npn: 0,
  led: 1,
  button: 2,
  resistor: 3,
};

function findBijection(
  targetComponents: readonly TargetComponentSpec[],
  userComponents: readonly PlacedComponent[],
  netlist: BreadboardNetlist,
  options: { swapRails: boolean; ignorePolarity: boolean },
): BijectionMatch | null {
  if (netlist.isPowerShorted) return null;

  const sortedTargets = [...targetComponents].sort(
    (a, b) => COMP_CONSTRAINT_ORDER[a.type] - COMP_CONSTRAINT_ORDER[b.type],
  );

  const netMap = new Map<NetId, string>();
  const usedUserNets = new Set<string>();

  const vccTargetRoot = options.swapRails ? netlist.gndRoot : netlist.vccRoot;
  const gndTargetRoot = options.swapRails ? netlist.vccRoot : netlist.gndRoot;

  netMap.set('VCC', vccTargetRoot);
  netMap.set('GND', gndTargetRoot);
  usedUserNets.add(vccTargetRoot);
  usedUserNets.add(gndTargetRoot);

  const usedUserComps = new Set<string>();
  const compMap: Record<string, string> = {};
  const reversedUserCompIds: string[] = [];

  function backtrack(idx: number): boolean {
    if (idx === sortedTargets.length) {
      return true;
    }
    const tc = sortedTargets[idx]!;

    for (const uc of userComponents) {
      if (usedUserComps.has(uc.id)) continue;
      const bindings = getCandidateBindings(tc, uc, netlist, options.ignorePolarity);

      for (const binding of bindings) {
        const addedNetKeys: NetId[] = [];
        const addedUserNets: string[] = [];
        let consistent = true;

        for (const [pinName, userNet] of Object.entries(binding.pinToUserNet)) {
          const targetNet = tc.nets[pinName];
          if (!targetNet) {
            consistent = false;
            break;
          }
          const existing = netMap.get(targetNet);
          if (existing !== undefined) {
            if (existing !== userNet) {
              consistent = false;
              break;
            }
          } else {
            if (usedUserNets.has(userNet)) {
              consistent = false;
              break;
            }
            netMap.set(targetNet, userNet);
            usedUserNets.add(userNet);
            addedNetKeys.push(targetNet);
            addedUserNets.push(userNet);
          }
        }

        if (consistent) {
          usedUserComps.add(uc.id);
          compMap[tc.id] = uc.id;
          if (binding.reversed) reversedUserCompIds.push(uc.id);

          if (backtrack(idx + 1)) {
            return true;
          }

          if (binding.reversed) reversedUserCompIds.pop();
          delete compMap[tc.id];
          usedUserComps.delete(uc.id);
        }

        for (const k of addedNetKeys) netMap.delete(k);
        for (const u of addedUserNets) usedUserNets.delete(u);
      }
    }

    return false;
  }

  if (!backtrack(0)) return null;

  const netMapObj: Record<NetId, string> = {};
  for (const [k, v] of netMap.entries()) {
    netMapObj[k] = v;
  }

  return {
    netMap: netMapObj,
    compMap,
    reversedUserCompIds,
  };
}

/**
 * Finds the maximum consistent subset of target components matched to user components,
 * used to highlight valid partial progress in green and pinpoint miswired components.
 */
function findBestPartialMatch(
  targetComponents: readonly TargetComponentSpec[],
  userComponents: readonly PlacedComponent[],
  netlist: BreadboardNetlist,
): { netMap: Record<NetId, string>; compMap: Record<string, string> } {
  if (netlist.isPowerShorted) {
    return { netMap: {}, compMap: {} };
  }

  const sortedTargets = [...targetComponents].sort(
    (a, b) => COMP_CONSTRAINT_ORDER[a.type] - COMP_CONSTRAINT_ORDER[b.type],
  );

  const netMap = new Map<NetId, string>();
  const usedUserNets = new Set<string>();
  netMap.set('VCC', netlist.vccRoot);
  netMap.set('GND', netlist.gndRoot);
  usedUserNets.add(netlist.vccRoot);
  usedUserNets.add(netlist.gndRoot);

  const usedUserComps = new Set<string>();
  const currCompMap: Record<string, string> = {};

  let bestCount = -1;
  let bestNetMap: Record<NetId, string> = { VCC: netlist.vccRoot, GND: netlist.gndRoot };
  let bestCompMap: Record<string, string> = {};

  function search(idx: number, matchedCount: number): void {
    if (matchedCount + (sortedTargets.length - idx) <= bestCount) {
      return;
    }
    if (matchedCount > bestCount) {
      bestCount = matchedCount;
      bestCompMap = { ...currCompMap };
      bestNetMap = {};
      for (const [k, v] of netMap.entries()) bestNetMap[k] = v;
    }
    if (idx === sortedTargets.length) return;

    const tc = sortedTargets[idx]!;
    for (const uc of userComponents) {
      if (usedUserComps.has(uc.id)) continue;
      const bindings = getCandidateBindings(tc, uc, netlist, false);
      for (const binding of bindings) {
        const addedKeys: NetId[] = [];
        const addedNets: string[] = [];
        let ok = true;

        for (const [pinName, userNet] of Object.entries(binding.pinToUserNet)) {
          const targetNet = tc.nets[pinName];
          if (!targetNet) {
            ok = false;
            break;
          }
          const existing = netMap.get(targetNet);
          if (existing !== undefined) {
            if (existing !== userNet) {
              ok = false;
              break;
            }
          } else {
            if (usedUserNets.has(userNet)) {
              ok = false;
              break;
            }
            netMap.set(targetNet, userNet);
            usedUserNets.add(userNet);
            addedKeys.push(targetNet);
            addedNets.push(userNet);
          }
        }

        if (ok) {
          usedUserComps.add(uc.id);
          currCompMap[tc.id] = uc.id;
          search(idx + 1, matchedCount + 1);
          delete currCompMap[tc.id];
          usedUserComps.delete(uc.id);
        }

        for (const k of addedKeys) netMap.delete(k);
        for (const u of addedNets) usedUserNets.delete(u);
      }
    }

    // Also allow skipping this target component in partial search
    search(idx + 1, matchedCount);
  }

  search(0, 0);
  return { netMap: bestNetMap, compMap: bestCompMap };
}

function collectValidHoles(
  compMap: Record<string, string>,
  userComponents: readonly PlacedComponent[],
): HoleId[] {
  const byId = new Map(userComponents.map((c) => [c.id, c]));
  const holes = new Set<HoleId>();
  for (const userCompId of Object.values(compMap)) {
    const comp = byId.get(userCompId);
    if (!comp) continue;
    for (const h of Object.values(comp.pins)) {
      holes.add(h);
    }
  }
  return Array.from(holes);
}

/**
 * Validates the user's breadboard build against a procedurally generated TargetCircuit
 * using Union-Find netlist extraction and canonical backtracking graph isomorphism.
 */
export function validateCircuit(
  components: readonly PlacedComponent[],
  wires: readonly JumperWire[],
  target: TargetCircuit,
): ValidationResult {
  const netlist = buildBreadboardNetlist(components, wires);
  const diagnostics: ValidationDiagnostic[] = [];
  const shortedHolesSet = new Set<HoleId>();

  // 1. Check for direct VCC-to-GND power rail short
  if (netlist.isPowerShorted) {
    diagnostics.push({
      code: 'NET_MISMATCH',
      message: 'Power rail short: VCC (+) and GND (-) rails are directly shorted together.',
      holes: ['t+1', 't-1'],
    });
    shortedHolesSet.add('t+1');
    shortedHolesSet.add('t-1');
  }

  // 2. Detect component self-shorts (SHORT_SAME_ROW)
  for (const comp of components) {
    if (comp.type === 'resistor') {
      const { a, b } = comp.pins;
      if (a && b && netlist.getNetRoot(a) === netlist.getNetRoot(b)) {
        const sameStrip = getInternalStripId(a) === getInternalStripId(b);
        diagnostics.push({
          code: 'SHORT_SAME_ROW',
          message: sameStrip
            ? `${componentDisplayName(comp.type, comp.value, comp.label)} pins (${a}, ${b}) are on the same breadboard strip — shorted out.`
            : `${componentDisplayName(comp.type, comp.value, comp.label)} pins (${a}, ${b}) are shorted together on the same net.`,
          componentIds: [comp.id],
          holes: [a, b],
        });
        shortedHolesSet.add(a);
        shortedHolesSet.add(b);
      }
    } else if (comp.type === 'led') {
      const { anode, cathode } = comp.pins;
      if (anode && cathode && netlist.getNetRoot(anode) === netlist.getNetRoot(cathode)) {
        const sameStrip = getInternalStripId(anode) === getInternalStripId(cathode);
        diagnostics.push({
          code: 'SHORT_SAME_ROW',
          message: sameStrip
            ? `${componentDisplayName(comp.type, undefined, comp.label)} anode (${anode}) and cathode (${cathode}) are on the same breadboard strip — shorted out.`
            : `${componentDisplayName(comp.type, undefined, comp.label)} leads (${anode}, ${cathode}) are shorted together on the same net.`,
          componentIds: [comp.id],
          holes: [anode, cathode],
        });
        shortedHolesSet.add(anode);
        shortedHolesSet.add(cathode);
      }
    } else if (comp.type === 'button') {
      const { a1, a2, b1, b2 } = comp.pins;
      if (a1 && b1 && netlist.getNetRoot(a1) === netlist.getNetRoot(b1)) {
        diagnostics.push({
          code: 'SHORT_SAME_ROW',
          message: `${componentDisplayName(comp.type, undefined, comp.label)} terminals (${a1}, ${b1}) are shorted together.`,
          componentIds: [comp.id],
          holes: [a1, a2, b1, b2].filter((h): h is HoleId => Boolean(h)),
        });
        for (const h of [a1, a2, b1, b2]) {
          if (h) shortedHolesSet.add(h);
        }
      }
    } else if (comp.type === 'npn') {
      const { collector, base, emitter } = comp.pins;
      if (collector && base && emitter) {
        const pairs: Array<[string, HoleId, string, HoleId]> = [
          ['Collector', collector, 'Base', base],
          ['Base', base, 'Emitter', emitter],
          ['Collector', collector, 'Emitter', emitter],
        ];
        for (const [n1, h1, n2, h2] of pairs) {
          if (netlist.getNetRoot(h1) === netlist.getNetRoot(h2)) {
            diagnostics.push({
              code: 'SHORT_SAME_ROW',
              message: `${componentDisplayName(comp.type, undefined, comp.label)} ${n1} (${h1}) and ${n2} (${h2}) are shorted on the same net.`,
              componentIds: [comp.id],
              holes: [h1, h2],
            });
            shortedHolesSet.add(h1);
            shortedHolesSet.add(h2);
          }
        }
      }
    }
  }

  // 3. Check component inventory (MISSING_COMPONENT)
  const requiredCounts = new Map<string, { type: ComponentType; value?: ResistorValue; count: number }>();
  for (const tc of target.components) {
    const sig = signatureOf(tc.type, tc.value);
    const prev = requiredCounts.get(sig);
    if (prev) {
      prev.count += 1;
    } else {
      requiredCounts.set(sig, { type: tc.type, value: tc.value, count: 1 });
    }
  }

  const placedCounts = new Map<string, number>();
  for (const uc of components) {
    const sig = signatureOf(uc.type, uc.value);
    placedCounts.set(sig, (placedCounts.get(sig) ?? 0) + 1);
  }

  let hasMissing = false;
  for (const [sig, req] of requiredCounts.entries()) {
    const have = placedCounts.get(sig) ?? 0;
    if (have < req.count) {
      hasMissing = true;
      const missingCount = req.count - have;
      diagnostics.push({
        code: 'MISSING_COMPONENT',
        message: `Missing ${missingCount}× ${componentDisplayName(req.type, req.value)} required by schematic.`,
      });
    }
  }

  // 4. Exact canonical graph isomorphism check (when no missing components, shorts, or extra parts)
  const hasShorts = diagnostics.some((d) => d.code === 'SHORT_SAME_ROW') || netlist.isPowerShorted;

  if (!hasMissing && !hasShorts) {
    const exact = findBijection(target.components, components, netlist, {
      swapRails: false,
      ignorePolarity: false,
    });

    if (exact) {
      if (components.length > target.components.length) {
        diagnostics.push({
          code: 'NET_MISMATCH',
          message: `Found ${components.length - target.components.length} extra component(s) not present in the schematic.`,
        });
        return {
          valid: false,
          diagnostics,
          matchedNets: exact.netMap,
          shortedHoles: Array.from(shortedHolesSet),
          validHoles: collectValidHoles(exact.compMap, components),
          matchedComponentMap: exact.compMap,
        };
      }

      return {
        valid: true,
        diagnostics: [],
        matchedNets: exact.netMap,
        shortedHoles: [],
        validHoles: collectValidHoles(exact.compMap, components),
        matchedComponentMap: exact.compMap,
      };
    }

    // 5. Diagnostic fallback: check POLARITY_REVERSED (LED or NPN orientation flipped)
    const polarityRelaxed = findBijection(target.components, components, netlist, {
      swapRails: false,
      ignorePolarity: true,
    });

    if (polarityRelaxed && polarityRelaxed.reversedUserCompIds.length > 0) {
      const byId = new Map(components.map((c) => [c.id, c]));
      for (const compId of polarityRelaxed.reversedUserCompIds) {
        const comp = byId.get(compId);
        if (!comp) continue;
        const holes = Object.values(comp.pins);
        for (const h of holes) shortedHolesSet.add(h);
        diagnostics.push({
          code: 'POLARITY_REVERSED',
          message:
            comp.type === 'led'
              ? `${componentDisplayName(comp.type, undefined, comp.label)} polarity is reversed — swap Anode (+) and Cathode (−).`
              : `${componentDisplayName(comp.type, undefined, comp.label)} pin orientation is reversed — verify Collector, Base, and Emitter.`,
          componentIds: [comp.id],
          holes,
        });
      }

      const validCompMap: Record<string, string> = {};
      const revSet = new Set(polarityRelaxed.reversedUserCompIds);
      for (const [tk, uk] of Object.entries(polarityRelaxed.compMap)) {
        if (!revSet.has(uk)) validCompMap[tk] = uk;
      }

      return {
        valid: false,
        diagnostics,
        matchedNets: polarityRelaxed.netMap,
        shortedHoles: Array.from(shortedHolesSet),
        validHoles: collectValidHoles(validCompMap, components),
        matchedComponentMap: validCompMap,
      };
    }

    // 6. Diagnostic fallback: check RAIL_SWAPPED (VCC and GND swapped)
    const railSwappedExact = findBijection(target.components, components, netlist, {
      swapRails: true,
      ignorePolarity: false,
    });
    const railSwappedRelaxed =
      railSwappedExact ??
      findBijection(target.components, components, netlist, {
        swapRails: true,
        ignorePolarity: true,
      });

    if (railSwappedRelaxed) {
      diagnostics.push({
        code: 'RAIL_SWAPPED',
        message: 'Power rails are swapped — your circuit connects VCC (+) where GND (−) belongs and vice versa.',
        holes: ['t+1', 't-1'],
      });
      return {
        valid: false,
        diagnostics,
        matchedNets: {},
        shortedHoles: Array.from(shortedHolesSet),
        validHoles: [],
        matchedComponentMap: {},
      };
    }

    // 7. General NET_MISMATCH with partial match guidance
    const partial = findBestPartialMatch(target.components, components, netlist);
    const unmatchedTargets = target.components.filter((tc) => !(tc.id in partial.compMap));
    const unmatchedSummary = unmatchedTargets
      .slice(0, 2)
      .map((tc) => `${tc.id} (${Object.values(tc.nets).join(' ↔ ')})`)
      .join(', ');

    diagnostics.push({
      code: 'NET_MISMATCH',
      message:
        unmatchedSummary.length > 0
          ? `Wiring does not match schematic netlist. Check connections for ${unmatchedSummary}.`
          : 'Wiring does not match the schematic netlist.',
    });

    return {
      valid: false,
      diagnostics,
      matchedNets: partial.netMap,
      shortedHoles: Array.from(shortedHolesSet),
      validHoles: collectValidHoles(partial.compMap, components),
      matchedComponentMap: partial.compMap,
    };
  }

  // Partial highlights even when shorts or missing components exist
  const partial = findBestPartialMatch(target.components, components, netlist);
  return {
    valid: false,
    diagnostics,
    matchedNets: partial.netMap,
    shortedHoles: Array.from(shortedHolesSet),
    validHoles: collectValidHoles(partial.compMap, components),
    matchedComponentMap: partial.compMap,
  };
}
