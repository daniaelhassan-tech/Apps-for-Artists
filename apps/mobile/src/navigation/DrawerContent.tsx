/*
 * Custom drawer content — the hamburger menu. Entries are spelled out
 * here, not pulled from React Navigation defaults, so we can: tint Studio
 * Pass accent, dim flag-gated entries, and hide internal routes (DevPanel)
 * from the visible list.
 */

import type { DrawerContentComponentProps } from '@react-navigation/drawer';
import { DrawerContentScrollView } from '@react-navigation/drawer';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { getFlags } from '@afa/game-shell';

import { colors, radius, space, type } from '../theme';

interface MenuItem {
  route: string;
  label: string;
  accent?: boolean;
  flagKey?:
    | 'valueTuner'
    | 'personalizedStudio'
    | 'photoMatch'
    | 'hueLesson'
    | 'temperatureLesson'
    | 'noBlackMode';
  hideIfFlagOff?: boolean;
}

const ITEMS: MenuItem[] = [
  { route: 'Home', label: "Today's Mix" },
  { route: 'Practice', label: 'Practice' },
  { route: 'PhotoMatch', label: 'Photo Match', flagKey: 'photoMatch', hideIfFlagOff: true },
  { route: 'MyStudio', label: 'My Studio' },
  { route: 'StudioPass', label: 'Studio Pass', accent: true },
  { route: 'Settings', label: 'Settings' },
];

export function DrawerContent(props: DrawerContentComponentProps) {
  const flags = getFlags();

  return (
    <DrawerContentScrollView {...props} contentContainerStyle={styles.container}>
      <Text style={styles.brand}>Ultramarine</Text>
      <View style={styles.list}>
        {ITEMS.map((item) => {
          if (item.flagKey && item.hideIfFlagOff && !flags[item.flagKey]) {
            return null;
          }
          const isAccent = item.accent === true;
          return (
            <Pressable
              key={item.route}
              accessibilityRole="button"
              accessibilityLabel={item.label}
              onPress={() => {
                props.navigation.closeDrawer();
                props.navigation.navigate(item.route as never);
              }}
              style={({ pressed }) => [
                styles.item,
                isAccent && styles.itemAccent,
                pressed && styles.pressed,
              ]}
            >
              <Text style={[styles.itemLabel, isAccent && styles.itemLabelAccent]}>
                {item.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </DrawerContentScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingTop: space.s6,
    paddingHorizontal: space.s4,
    paddingBottom: space.s4,
    backgroundColor: colors.paper,
    flexGrow: 1,
  },
  brand: {
    fontSize: type.displayS,
    fontWeight: '700',
    color: colors.ink,
    letterSpacing: -0.2,
    marginBottom: space.s5,
  },
  list: { gap: space.s2 },
  item: {
    paddingVertical: space.s3,
    paddingHorizontal: space.s3,
    borderRadius: radius.card,
  },
  itemAccent: {
    backgroundColor: colors.accent,
  },
  pressed: { opacity: 0.6 },
  itemLabel: {
    fontSize: type.bodyL,
    color: colors.ink,
    fontWeight: '600',
  },
  itemLabelAccent: {
    color: colors.paper,
  },
});
