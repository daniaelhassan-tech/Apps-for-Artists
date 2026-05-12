import { test } from 'vitest';
import { SubtractiveMixer } from '../SubtractiveMixer';
import { MixboxMixer } from '../MixboxMixer';
import { labToHex } from '../conversions';
import { PIGMENTS } from '@afa/paint-data';

const subtractive = new SubtractiveMixer();
const mixbox = new MixboxMixer();

test('sanity — predicted mix outputs for plan test pairs', () => {
  const cases: {
    name: string;
    expectation: string;
    mix: { pigmentId: string; grams: number }[];
  }[] = [
    {
      name: 'Same-bias warm (PY154 + PR112)',
      expectation: 'saturated orange',
      mix: [
        { pigmentId: 'PY154', grams: 1 },
        { pigmentId: 'PR112', grams: 1 },
      ],
    },
    {
      name: 'Same-bias cool (PY175 + PB15:3)',
      expectation: 'bright green',
      mix: [
        { pigmentId: 'PY175', grams: 1 },
        { pigmentId: 'PB15:3', grams: 1 },
      ],
    },
    {
      name: 'Complementary mute (PR122 + PG7)',
      expectation: 'muted neutral, not bright muddy',
      mix: [
        { pigmentId: 'PR122', grams: 1 },
        { pigmentId: 'PG7', grams: 1 },
      ],
    },
    {
      name: 'White tinting (PW6 3 + PB15:3 1)',
      expectation: 'lighter blue, not desat gray',
      mix: [
        { pigmentId: 'PW6', grams: 3 },
        { pigmentId: 'PB15:3', grams: 1 },
      ],
    },
    {
      name: 'Earth-tone (PR112 2 + PBr7 1 + PW6:1 1)',
      expectation: 'terracotta/clay',
      mix: [
        { pigmentId: 'PR112', grams: 2 },
        { pigmentId: 'PBr7', grams: 1 },
        { pigmentId: 'PW6:1', grams: 1 },
      ],
    },
    {
      name: 'Neutral gray (PBk7 1 + PW6 4)',
      expectation: 'neutral gray',
      mix: [
        { pigmentId: 'PBk7', grams: 1 },
        { pigmentId: 'PW6', grams: 4 },
      ],
    },
  ];

  console.log('\n=== Pigment masstones (truth) ===');
  for (const p of PIGMENTS) {
    console.log(`  ${p.id.padEnd(8)} ${p.masstoneHex}  ${p.name}`);
  }

  console.log('\n=== Predicted mix outputs — SubtractiveMixer ===');
  for (const c of cases) {
    const lab = subtractive.mix(c.mix);
    const hex = labToHex(lab);
    const recipe = c.mix.map((m) => `${m.grams}g ${m.pigmentId}`).join(' + ');
    console.log(`\n  ${c.name}`);
    console.log(`    recipe : ${recipe}`);
    console.log(`    expect : ${c.expectation}`);
    console.log(`    Lab    : L=${lab.L.toFixed(1)} a=${lab.a.toFixed(1)} b=${lab.b.toFixed(1)}`);
    console.log(`    hex    : ${hex}`);
  }

  console.log('\n=== Predicted mix outputs — MixboxMixer ===');
  for (const c of cases) {
    const lab = mixbox.mix(c.mix);
    const hex = labToHex(lab);
    const recipe = c.mix.map((m) => `${m.grams}g ${m.pigmentId}`).join(' + ');
    console.log(`\n  ${c.name}`);
    console.log(`    recipe : ${recipe}`);
    console.log(`    expect : ${c.expectation}`);
    console.log(`    Lab    : L=${lab.L.toFixed(1)} a=${lab.a.toFixed(1)} b=${lab.b.toFixed(1)}`);
    console.log(`    hex    : ${hex}`);
  }

  console.log('\n=== Side-by-side comparison (hex) ===');
  console.log('  case                                          subtractive   mixbox');
  for (const c of cases) {
    const subHex = labToHex(subtractive.mix(c.mix));
    const mbHex = labToHex(mixbox.mix(c.mix));
    console.log(`  ${c.name.padEnd(45)} ${subHex}      ${mbHex}`);
  }
  console.log('');
});
