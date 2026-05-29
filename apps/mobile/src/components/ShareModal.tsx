/*
 * ShareModal — preview the cleared-day artifact, then share it.
 *
 * Flow:
 *   1. ShareArtifact renders inside a Modal as the preview.
 *   2. Tapping Share calls captureRef → PNG file in the cache directory.
 *   3. Sharing.shareAsync raises the native share sheet.
 *
 * The user can also Cancel without sharing.
 */

import * as Sharing from 'expo-sharing';
import { useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { captureRef } from 'react-native-view-shot';

import { ShareArtifact } from './ShareArtifact';
import type { ClearedDay } from '../lib/journeyState';
import { colors, radius, space, type } from '../theme';

interface ShareModalProps {
  visible: boolean;
  onClose: () => void;
  dateLabel: string;
  streak: number;
  target: {
    name: string;
    hex: string;
    recipe: ReadonlyArray<{ pigmentId: string; grams: number }>;
  };
  cleared: ClearedDay;
}

export function ShareModal({
  visible,
  onClose,
  dateLabel,
  streak,
  target,
  cleared,
}: ShareModalProps) {
  const artifactRef = useRef<View>(null);
  const [busy, setBusy] = useState(false);

  const handleShare = async () => {
    if (artifactRef.current == null) return;
    try {
      setBusy(true);
      const uri = await captureRef(artifactRef.current, {
        format: 'png',
        quality: 1,
        result: 'tmpfile',
      });
      const available = await Sharing.isAvailableAsync();
      if (available) {
        await Sharing.shareAsync(uri, { mimeType: 'image/png', dialogTitle: 'Share your streak' });
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <ScrollView contentContainerStyle={styles.scroll}>
            <View style={styles.preview}>
              <ShareArtifact
                ref={artifactRef}
                dateLabel={dateLabel}
                streak={streak}
                target={target}
                attempts={cleared.attempts}
                bestHex={cleared.bestHex}
              />
            </View>
          </ScrollView>
          <View style={styles.actions}>
            <Pressable
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Cancel sharing"
              disabled={busy}
              style={({ pressed }) => [styles.btn, pressed && { opacity: 0.6 }]}
            >
              <Text style={styles.btnTextSecondary}>Cancel</Text>
            </Pressable>
            <Pressable
              onPress={handleShare}
              accessibilityRole="button"
              accessibilityLabel="Share"
              disabled={busy}
              style={({ pressed }) => [styles.btnPrimary, pressed && { opacity: 0.6 }]}
            >
              <Text style={styles.btnTextPrimary}>{busy ? 'Sharing…' : 'Share'}</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(26, 26, 24, 0.4)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: colors.paper,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    maxHeight: '90%',
  },
  scroll: {
    padding: space.s4,
    alignItems: 'center',
  },
  preview: {
    alignItems: 'center',
  },
  actions: {
    flexDirection: 'row',
    gap: space.s3,
    padding: space.s4,
    borderTopWidth: 1,
    borderTopColor: colors.lineSoft,
  },
  btn: {
    flex: 1,
    paddingVertical: space.s3,
    borderRadius: 999,
    alignItems: 'center',
    backgroundColor: colors.paperWarm,
  },
  btnPrimary: {
    flex: 1,
    paddingVertical: space.s3,
    borderRadius: 999,
    alignItems: 'center',
    backgroundColor: colors.accent,
  },
  btnTextSecondary: {
    color: colors.inkSoft,
    fontWeight: '700',
    fontSize: type.bodyM,
  },
  btnTextPrimary: {
    color: colors.paper,
    fontWeight: '700',
    fontSize: type.bodyM,
  },
});
