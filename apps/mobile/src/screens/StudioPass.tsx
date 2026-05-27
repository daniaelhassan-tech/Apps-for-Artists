/*
 * Studio Pass — paywall screen. 30-day trial CTA at top + three tier
 * cards ($39/yr highlighted, $4.99/mo, $99 lifetime). Tapping the trial
 * CTA flips journeyState.hasPass = true.
 *
 * Real purchase wiring (RevenueCat / Play Billing) is a follow-up. This
 * screen is the mocked entitlement gate so the rest of the UI can act
 * as-if the player has Pass.
 */

import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { loadJourneyState, patchJourneyState } from '../lib/journeyState';
import { colors, radius, space, type } from '../theme';

interface StudioPassProps {
  onOpenDrawer: () => void;
  onPurchased: () => void;
}

interface Tier {
  id: 'annual' | 'monthly' | 'lifetime';
  price: string;
  cadence: string;
  blurb: string;
  highlighted?: boolean;
}

const TIERS: Tier[] = [
  {
    id: 'annual',
    price: '$39',
    cadence: 'per year',
    blurb: 'Best value. Three months free vs. monthly.',
    highlighted: true,
  },
  {
    id: 'monthly',
    price: '$4.99',
    cadence: 'per month',
    blurb: 'Cancel anytime.',
  },
  {
    id: 'lifetime',
    price: '$99',
    cadence: 'one time',
    blurb: 'Pay once. Yours forever.',
  },
];

export function StudioPass({ onOpenDrawer, onPurchased }: StudioPassProps) {
  const [state, setState] = useState(() => loadJourneyState());

  const startTrial = () => {
    const next = patchJourneyState({ hasPass: true });
    setState(next);
    onPurchased();
  };

  if (state.hasPass) {
    return (
      <View style={styles.root}>
        <View style={styles.topChrome}>
          <Pressable
            onPress={onOpenDrawer}
            accessibilityRole="button"
            accessibilityLabel="Open menu"
            style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.6 }]}
          >
            <Text style={styles.iconGlyph}>☰</Text>
          </Pressable>
        </View>
        <ScrollView contentContainerStyle={styles.scroll}>
          <Text style={styles.title}>Studio Pass</Text>
          <View style={styles.activeCard}>
            <Text style={styles.activeTitle}>Pass active.</Text>
            <Text style={styles.activeBody}>
              Every pigment set is unlocked. Every preset is available. Thanks for supporting the
              work.
            </Text>
          </View>
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <View style={styles.topChrome}>
        <Pressable
          onPress={onOpenDrawer}
          accessibilityRole="button"
          accessibilityLabel="Open menu"
          style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.6 }]}
        >
          <Text style={styles.iconGlyph}>☰</Text>
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.scroll}>
        <Text style={styles.title}>Studio Pass</Text>
        <Text style={styles.subtitle}>
          Unlock every pigment set, every preset, and the cozy studio space.
        </Text>

        <Pressable
          onPress={startTrial}
          accessibilityRole="button"
          accessibilityLabel="Start 30-day free trial"
          style={({ pressed }) => [styles.trialCard, pressed && { opacity: 0.7 }]}
        >
          <Text style={styles.trialHeadline}>Try 30 days free.</Text>
          <Text style={styles.trialBody}>No charge until {trialEnd()}. Cancel anytime.</Text>
          <View style={styles.trialCta}>
            <Text style={styles.trialCtaText}>Start trial</Text>
          </View>
        </Pressable>

        <Text style={styles.tiersLabel}>Or pick a plan</Text>
        {TIERS.map((tier) => (
          <Pressable
            key={tier.id}
            onPress={startTrial}
            accessibilityRole="button"
            accessibilityLabel={`${tier.price} ${tier.cadence}`}
            style={({ pressed }) => [
              styles.tierCard,
              tier.highlighted && styles.tierCardHighlighted,
              pressed && { opacity: 0.7 },
            ]}
          >
            <View style={styles.tierHeaderRow}>
              <Text style={styles.tierPrice}>{tier.price}</Text>
              <Text style={styles.tierCadence}>{tier.cadence}</Text>
              {tier.highlighted && <Text style={styles.tierBadge}>best value</Text>}
            </View>
            <Text style={styles.tierBlurb}>{tier.blurb}</Text>
          </Pressable>
        ))}

        <Text style={styles.fineprint}>
          Purchase wiring is mocked in this build. The "Start trial" button flips your local
          entitlement so you can preview the unlocked experience. Real RevenueCat purchases land in
          a follow-up.
        </Text>
      </ScrollView>
    </View>
  );
}

function trialEnd(): string {
  const d = new Date();
  d.setDate(d.getDate() + 30);
  return `${d.toLocaleString('default', { month: 'short' })} ${d.getDate()}`;
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.paper },
  topChrome: {
    flexDirection: 'row',
    paddingHorizontal: space.s4,
    paddingTop: space.s3,
  },
  iconBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 999,
  },
  iconGlyph: { fontSize: 22, color: colors.ink, fontWeight: '600' },
  scroll: { padding: space.s4, paddingBottom: space.s6, gap: space.s3 },
  title: {
    fontSize: type.displayL,
    fontWeight: '700',
    color: colors.ink,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: type.bodyM,
    color: colors.inkSoft,
    lineHeight: type.bodyM * 1.5,
    marginBottom: space.s3,
  },
  trialCard: {
    padding: space.s4,
    borderRadius: radius.card,
    backgroundColor: colors.accent,
  },
  trialHeadline: {
    fontSize: type.displayM,
    fontWeight: '700',
    color: colors.paper,
    letterSpacing: -0.3,
    marginBottom: space.s1,
  },
  trialBody: {
    fontSize: type.bodyS,
    color: '#D8DCEC',
    marginBottom: space.s3,
  },
  trialCta: {
    backgroundColor: colors.paper,
    paddingHorizontal: space.s4,
    paddingVertical: space.s2,
    borderRadius: 999,
    alignSelf: 'flex-start',
  },
  trialCtaText: {
    color: colors.accent,
    fontSize: type.bodyM,
    fontWeight: '700',
  },
  tiersLabel: {
    fontSize: type.caption,
    fontWeight: '700',
    color: colors.inkQuiet,
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginTop: space.s3,
    marginBottom: space.s2,
  },
  tierCard: {
    padding: space.s4,
    borderRadius: radius.card,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: colors.line,
  },
  tierCardHighlighted: {
    borderColor: colors.accent,
    borderWidth: 2,
  },
  tierHeaderRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: space.s2,
  },
  tierPrice: {
    fontSize: type.displayM,
    fontWeight: '700',
    color: colors.ink,
    letterSpacing: -0.3,
  },
  tierCadence: {
    fontSize: type.bodyS,
    color: colors.inkQuiet,
    flex: 1,
  },
  tierBadge: {
    fontSize: type.caption,
    color: colors.accent,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  tierBlurb: {
    fontSize: type.bodyS,
    color: colors.inkSoft,
    marginTop: space.s1,
  },
  fineprint: {
    fontSize: type.caption,
    color: colors.inkQuiet,
    marginTop: space.s4,
    lineHeight: type.caption * 1.5,
  },
  activeCard: {
    padding: space.s4,
    borderRadius: radius.card,
    backgroundColor: colors.accent,
    marginTop: space.s3,
  },
  activeTitle: {
    fontSize: type.displayS,
    fontWeight: '700',
    color: colors.paper,
    marginBottom: space.s1,
  },
  activeBody: {
    fontSize: type.bodyM,
    color: '#D8DCEC',
    lineHeight: type.bodyM * 1.5,
  },
});
