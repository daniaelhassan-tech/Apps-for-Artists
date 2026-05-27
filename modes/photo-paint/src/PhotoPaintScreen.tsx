/*
 * Photo-paint mode UI — mobile-first prototype.
 *
 * Six sub-screens:
 *   ChooseScreen        Pick from stock photos, upload from library, browse
 *                       famous paintings (Studio Pass), or open a saved
 *                       painting from the gallery.
 *   ProcessingScreen    Brief animated state while k-means + snap run.
 *   DeckScreen          Reference photo with white cluster markers, active
 *                       card highlight, up-next row, painting palette.
 *   MixingScreen        Full-screen ColorMatchScreen wrapped in photo-paint
 *                       chrome. The real fluid-engine mechanic — no
 *                       reinvention; ADR-0005's mode-imports-mode
 *                       composition in action.
 *   RewardScreen        Harmony headline + chips + palette + recipes, with
 *                       a Save-to-gallery action. Same screen shape used
 *                       by viewing-saved (read-only).
 *   PaywallModal        Studio Pass upsell, opens when a famous-painting
 *                       tile is tapped. Subtle branding, dismissible.
 *
 * Layout targets a Pixel 10 Pro CSS viewport (~412 × 915).
 */

import { labToHex } from '@afa/color-engine';
import type { Lab } from '@afa/color-engine';
import { PIGMENTS } from '@afa/paint-data';
import type { GameModeProps } from '@afa/game-shell';
import {
  ColorMatchScreen,
  type ColorMatchScore,
  type ColorMatchState,
} from '@afa/mode-color-match';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  addCustomColorCard,
  autoMixRemaining,
  closePaywall,
  deleteSavedPainting,
  enterMixing,
  exitMixing,
  exitSavedPainting,
  normalizePhotoPaintState,
  openPaywall,
  openSavedPainting,
  renamePainting,
  resumeSavedPainting,
  saveCurrentPainting,
  scorePhotoPaintState,
  setMixState,
  simplifyRecipeForDisplay,
  skipActiveCard,
  skipCardByIndex,
  startNewSession,
  startProcessing,
  submitActiveCard,
  type PhotoPaintCard,
  type PhotoPaintScore,
  type PhotoPaintState,
  type SavedPainting,
} from './engine';
import { loadStockPhoto, pickPhotoFromLibrary } from './engine/photoLoader';
import type { SourcePhoto } from './engine/samplePhoto';
import { FAMOUS_PAINTINGS, STOCK_PHOTOS } from './engine/stockPhotos';

// ─── Theme ──────────────────────────────────────────────────────────────────

// Fixed tile dimensions for the picker rows. Phone-frame is ~412 wide;
// chooseRoot has 22 padding each side → 368 inner. With 10px gap between
// three tiles, each tile is (368 - 20) / 3 = 116. Pixel-sized rather than
// percentage to dodge react-native-web's Image-intrinsic-height issue
// (require()'d JPEGs carry their natural dimensions into the wrapper, which
// fights aspectRatio).
const PICKER_TILE_SIZE = 110;

const T = {
  bg: '#FAF7F2',
  bgEdge: '#F1ECE3',
  card: '#FFFFFF',
  border: '#E8E0D4',
  ink: '#1F1B17',
  inkSoft: '#6C645B',
  inkMuted: '#A29A8E',
  accent: '#C49A6B',
  accentInk: '#3B2A18',
  studioPass: '#7B4A1F',
  overlay: 'rgba(31, 27, 23, 0.45)',
  shadow: 'rgba(31, 27, 23, 0.08)',
} as const;

// ─── Root component ─────────────────────────────────────────────────────────

export function PhotoPaintScreen({
  state: rawState,
  onStateChange,
  onComplete,
}: GameModeProps<PhotoPaintState, PhotoPaintScore>) {
  // Defensive normalize — persisted state from older prototype iterations
  // may be missing fields. Filling missing fields with initial defaults
  // keeps the screen renderable through schema drift.
  const state = useMemo(() => normalizePhotoPaintState(rawState), [rawState]);
  const score = useMemo(() => scorePhotoPaintState(state), [state]);
  const viewedSaved = useMemo(
    () =>
      state.viewingSavedId != null
        ? (state.savedPaintings.find((p) => p.id === state.viewingSavedId) ?? null)
        : null,
    [state.viewingSavedId, state.savedPaintings],
  );

  const [hasFiredComplete, setHasFiredComplete] = useState(false);
  useEffect(() => {
    if (state.phase === 'reward' && !hasFiredComplete) {
      setHasFiredComplete(true);
      onComplete(score);
      // Auto-save on reward entry — no separate "Save" button. The
      // saved-painting gallery is the artifact; deletion lives there.
      // saveCurrentPainting is no-op if the photo is already saved.
      onStateChange(saveCurrentPainting(state, score.headline, score.chips));
    }
    if (state.phase !== 'reward' && hasFiredComplete) {
      setHasFiredComplete(false);
    }
  }, [state.phase, hasFiredComplete, score, onComplete, onStateChange, state]);

  const handlePickFromLibrary = useCallback(async () => {
    const photo = await pickPhotoFromLibrary();
    if (photo == null) return;
    onStateChange({ ...state, phase: 'processing', photo });
    setTimeout(() => {
      onStateChange(startProcessing(state, photo));
    }, 500);
  }, [onStateChange, state]);

  const handlePickStock = useCallback(
    async (entry: (typeof STOCK_PHOTOS)[number]) => {
      onStateChange({ ...state, phase: 'processing', photo: null });
      const photo = await loadStockPhoto(entry.asset, entry.title, entry.id);
      if (photo == null) {
        setTimeout(() => onStateChange({ ...state, phase: 'choosing-photo' }), 800);
        return;
      }
      onStateChange({ ...state, phase: 'processing', photo });
      setTimeout(() => {
        onStateChange(startProcessing(state, photo));
      }, 400);
    },
    [onStateChange, state],
  );

  const handleStartNew = useCallback(() => {
    setHasFiredComplete(false);
    onStateChange(startNewSession(state));
  }, [onStateChange, state]);

  const handleEnterMixing = useCallback(() => {
    onStateChange(enterMixing(state));
  }, [onStateChange, state]);

  const handleExitMixing = useCallback(() => {
    onStateChange(exitMixing(state));
  }, [onStateChange, state]);

  const handleMixStateChange = useCallback(
    (next: ColorMatchState) => {
      onStateChange(setMixState(state, next));
    },
    [onStateChange, state],
  );

  const handleSubmitAndContinue = useCallback(() => {
    onStateChange(submitActiveCard(state));
  }, [onStateChange, state]);

  const handleSkipCard = useCallback(() => {
    onStateChange(skipActiveCard(state));
  }, [onStateChange, state]);

  const handleSkipCardByIndex = useCallback(
    (idx: number) => {
      onStateChange(skipCardByIndex(state, idx));
    },
    [onStateChange, state],
  );

  const handleAddCustomColor = useCallback(
    (nx: number, ny: number) => {
      onStateChange(addCustomColorCard(state, nx, ny));
    },
    [onStateChange, state],
  );

  const handleRename = useCallback(
    (name: string) => {
      onStateChange(renamePainting(state, name));
    },
    [onStateChange, state],
  );

  const handleOpenSaved = useCallback(
    (paintingId: string) => {
      onStateChange(openSavedPainting(state, paintingId));
    },
    [onStateChange, state],
  );

  const handleExitSaved = useCallback(() => {
    onStateChange(exitSavedPainting(state));
  }, [onStateChange, state]);

  const handleResumeSaved = useCallback(
    (paintingId: string) => {
      setHasFiredComplete(false);
      onStateChange(resumeSavedPainting(state, paintingId));
    },
    [onStateChange, state],
  );

  const handleDeleteSaved = useCallback(
    (paintingId: string) => {
      onStateChange(deleteSavedPainting(state, paintingId));
    },
    [onStateChange, state],
  );

  const handleAutoMix = useCallback(() => {
    onStateChange(autoMixRemaining(state));
  }, [onStateChange, state]);

  const handleOpenPaywall = useCallback(() => {
    onStateChange(openPaywall(state));
  }, [onStateChange, state]);

  const handleClosePaywall = useCallback(() => {
    onStateChange(closePaywall(state));
  }, [onStateChange, state]);

  return (
    <View style={styles.root}>
      {state.phase === 'choosing-photo' && (
        <ChooseScreen
          savedPaintings={state.savedPaintings}
          onPickLibrary={handlePickFromLibrary}
          onPickStock={handlePickStock}
          onPickFamous={handleOpenPaywall}
          onOpenSaved={handleOpenSaved}
        />
      )}
      {state.phase === 'processing' && <ProcessingScreen photo={state.photo} />}
      {state.phase === 'playing' && (
        <DeckScreen
          state={state}
          onEnterMixing={handleEnterMixing}
          onSkipActive={handleSkipCard}
          onSkipByIndex={handleSkipCardByIndex}
          onStartNew={handleStartNew}
          onAddCustomColor={handleAddCustomColor}
          onRename={handleRename}
          onAutoMix={handleAutoMix}
        />
      )}
      {state.phase === 'mixing' && (
        <MixingScreen
          state={state}
          onBack={handleExitMixing}
          onMixStateChange={handleMixStateChange}
          onSubmit={handleSubmitAndContinue}
          onSkip={handleSkipCard}
        />
      )}
      {state.phase === 'reward' && (
        <RewardScreen
          headline={score.headline}
          chips={score.chips}
          cards={state.cards}
          photo={state.photo}
          onStartNew={handleStartNew}
        />
      )}
      {state.phase === 'viewing-saved' && viewedSaved != null && (
        <RewardScreen
          headline={viewedSaved.headline}
          chips={viewedSaved.chips}
          cards={viewedSaved.cards}
          photo={viewedSaved.photo}
          viewOnly
          onBack={handleExitSaved}
          onDelete={() => handleDeleteSaved(viewedSaved.id)}
          onResume={() => handleResumeSaved(viewedSaved.id)}
        />
      )}
      {state.phase === 'paywall' && <PaywallModal onClose={handleClosePaywall} />}
    </View>
  );
}

// ─── Phase: choosing photo ──────────────────────────────────────────────────

function ChooseScreen({
  savedPaintings,
  onPickLibrary,
  onPickStock,
  onPickFamous,
  onOpenSaved,
}: {
  savedPaintings: readonly SavedPainting[];
  onPickLibrary: () => void;
  onPickStock: (entry: (typeof STOCK_PHOTOS)[number]) => void;
  onPickFamous: () => void;
  onOpenSaved: (paintingId: string) => void;
}) {
  return (
    <ScrollView
      style={styles.scrollFlex}
      contentContainerStyle={styles.chooseRoot}
      showsVerticalScrollIndicator={false}
    >
      <Text style={styles.chooseTitle}>Photo Paint</Text>
      <Text style={styles.chooseLead}>
        Turn a photo into a painter&apos;s palette. The app reads its colors, walks you through
        mixing each one, and gives you a palette you can take to a real easel.
      </Text>

      <Pressable
        style={styles.choosePrimary}
        onPress={onPickLibrary}
        accessibilityRole="button"
        accessibilityLabel="Choose a photo from your library"
      >
        <Text style={styles.choosePrimaryIcon}>📷</Text>
        <View style={styles.choosePrimaryTextWrap}>
          <Text style={styles.choosePrimaryText}>Choose a photo</Text>
          <Text style={styles.choosePrimarySub}>from your library</Text>
        </View>
      </Pressable>

      <Text style={styles.sectionLabel}>Quick start</Text>
      <View style={styles.stockRow}>
        {STOCK_PHOTOS.map((entry) => (
          <Pressable
            key={entry.id}
            style={styles.stockTile}
            onPress={() => onPickStock(entry)}
            accessibilityRole="button"
            accessibilityLabel={`Use stock photo ${entry.title}`}
          >
            <Image source={entry.asset} style={styles.stockThumb} />
            <Text style={styles.stockTitle} numberOfLines={1}>
              {entry.title}
            </Text>
          </Pressable>
        ))}
      </View>

      <View style={styles.studioPassHeaderRow}>
        <Text style={styles.sectionLabel}>Famous works</Text>
        <View style={styles.studioPassChip}>
          <Text style={styles.studioPassChipText}>Studio Pass</Text>
        </View>
      </View>
      <View style={styles.famousRow}>
        {FAMOUS_PAINTINGS.map((painting) => (
          <Pressable
            key={painting.id}
            style={styles.famousTile}
            onPress={onPickFamous}
            accessibilityRole="button"
            accessibilityLabel={`${painting.title} by ${painting.artist} — requires Studio Pass`}
          >
            <Image source={{ uri: painting.thumbnailUrl }} style={styles.famousThumb} />
            <View style={styles.famousLockOverlay}>
              <Text style={styles.famousLockIcon}>🔒</Text>
            </View>
            <Text style={styles.famousTitle} numberOfLines={1}>
              {painting.title}
            </Text>
            <Text style={styles.famousArtist} numberOfLines={1}>
              {painting.artist}
            </Text>
          </Pressable>
        ))}
      </View>

      {savedPaintings.length > 0 && (
        <>
          <Text style={[styles.sectionLabel, { marginTop: 8 }]}>Your paintings</Text>
          <View style={styles.savedRow}>
            {[...savedPaintings].reverse().map((painting) => (
              <Pressable
                key={painting.id}
                style={styles.savedTile}
                onPress={() => onOpenSaved(painting.id)}
                accessibilityRole="button"
                accessibilityLabel={`Open ${painting.title}`}
              >
                <SavedThumb painting={painting} />
                <Text style={styles.savedTitle} numberOfLines={1}>
                  {painting.title}
                </Text>
              </Pressable>
            ))}
          </View>
        </>
      )}
    </ScrollView>
  );
}

function SavedThumb({ painting }: { painting: SavedPainting }) {
  const photo = painting.photo;
  if (photo.displayUri != null) {
    return <Image source={{ uri: photo.displayUri }} style={styles.savedThumbImg} />;
  }
  return <PhotoGridThumb photo={photo} size={72} rounded />;
}

// ─── Phase: processing ──────────────────────────────────────────────────────

function ProcessingScreen({ photo }: { photo: SourcePhoto | null }) {
  return (
    <View style={styles.processingRoot}>
      {photo != null && <PhotoThumb photo={photo} size={140} rounded />}
      <Text style={styles.processingText}>Reading the colors…</Text>
      <View style={styles.processingDots}>
        <View style={[styles.dot, { opacity: 0.9 }]} />
        <View style={[styles.dot, { opacity: 0.55 }]} />
        <View style={[styles.dot, { opacity: 0.25 }]} />
      </View>
    </View>
  );
}

// ─── Phase: playing (deck view) ─────────────────────────────────────────────

function DeckScreen({
  state,
  onEnterMixing,
  onSkipActive,
  onSkipByIndex,
  onStartNew,
  onAddCustomColor,
  onRename,
  onAutoMix,
}: {
  state: PhotoPaintState;
  onEnterMixing: () => void;
  onSkipActive: () => void;
  onSkipByIndex: (idx: number) => void;
  onStartNew: () => void;
  onAddCustomColor: (nx: number, ny: number) => void;
  onRename: (name: string) => void;
  onAutoMix: () => void;
}) {
  const activeCard = state.cards[state.activeCardIndex];
  const completed = state.cards.filter((c) => c.achievedHex != null && !c.skipped).length;
  const total = state.cards.filter((c) => !c.skipped).length;
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(state.paintingName);
  // Which cluster marker has the X-to-remove badge visible. Reset when
  // markers change or the user taps elsewhere.
  const [focusedMarker, setFocusedMarker] = useState<number | null>(null);
  useEffect(() => {
    if (!editingName) setNameDraft(state.paintingName);
  }, [state.paintingName, editingName]);

  // First-touch hint for the photo-tap affordance — fades after the
  // player's first custom-color drop.
  const customCount = state.cards.filter((c) => c.isCustom).length;
  const showHint = customCount === 0;

  const visibleCards = state.cards.filter((c) => !c.skipped);

  const handleMarkerTap = (cardIndex: number) => {
    setFocusedMarker((prev) => (prev === cardIndex ? null : cardIndex));
  };
  const handleMarkerRemove = (cardIndex: number) => {
    setFocusedMarker(null);
    onSkipByIndex(cardIndex);
  };
  const handlePhotoEmptyTap = (nx: number, ny: number) => {
    if (focusedMarker != null) {
      // Dismiss focus on a background tap.
      setFocusedMarker(null);
      return;
    }
    onAddCustomColor(nx, ny);
  };

  return (
    <View style={styles.deckRoot}>
      <View style={styles.deckHeader}>
        {editingName ? (
          <TextInput
            value={nameDraft}
            onChangeText={setNameDraft}
            onBlur={() => {
              setEditingName(false);
              if (nameDraft.trim() !== '') onRename(nameDraft);
              else setNameDraft(state.paintingName);
            }}
            onSubmitEditing={() => {
              setEditingName(false);
              if (nameDraft.trim() !== '') onRename(nameDraft);
              else setNameDraft(state.paintingName);
            }}
            autoFocus
            selectTextOnFocus
            style={styles.deckHeaderInput}
            placeholder="Painting name"
            placeholderTextColor={T.inkMuted}
            accessibilityLabel="Painting name"
          />
        ) : (
          <Pressable
            onPress={() => setEditingName(true)}
            style={styles.deckHeaderTitleBtn}
            accessibilityRole="button"
            accessibilityLabel={`Painting name: ${state.paintingName}. Tap to rename.`}
          >
            <Text style={styles.deckHeaderTitle} numberOfLines={1}>
              {state.paintingName || 'Untitled painting'}
            </Text>
            <Text style={styles.deckHeaderEditHint}>✎</Text>
          </Pressable>
        )}
        <Pressable
          onPress={onStartNew}
          style={styles.deckHeaderBtn}
          accessibilityRole="button"
          accessibilityLabel="Back to library — start a new painting"
        >
          <Text style={styles.deckHeaderBtnText}>← Library</Text>
        </Pressable>
      </View>

      <ScrollView
        style={styles.scrollFlex}
        contentContainerStyle={styles.deckScroll}
        showsVerticalScrollIndicator={false}
      >
        {state.photo != null && (
          <View style={styles.referenceWrap}>
            <PhotoThumb
              photo={state.photo}
              size={220}
              rounded
              tappable
              onTap={handlePhotoEmptyTap}
              focusedMarkerIndex={focusedMarker}
              onMarkerTap={handleMarkerTap}
              onMarkerRemove={handleMarkerRemove}
              markers={state.cards
                .filter((c) => !c.skipped)
                .map((card) => ({
                  x: card.clusterCenterX,
                  y: card.clusterCenterY,
                  index: card.index,
                  isActive: card.index === state.activeCardIndex && card.achievedHex == null,
                  isDone: card.achievedHex != null,
                  isCustom: card.isCustom,
                }))}
            />
            {showHint && (
              <Text style={styles.photoTapHint}>
                Tap the photo to add a color · tap a dot to remove it
              </Text>
            )}
          </View>
        )}

        <View style={styles.progressBlock}>
          <Text style={styles.progressLabel}>
            {completed} of {total} colors mixed
          </Text>
          <View style={styles.progressBarOuter}>
            <View
              style={[
                styles.progressBarInner,
                { width: total > 0 ? `${(completed / total) * 100}%` : '0%' },
              ]}
            />
          </View>
        </View>

        {activeCard != null && !activeCard.skipped && (
          <View style={styles.activeCardPanel}>
            <Text style={styles.sectionLabel}>Now mixing</Text>
            <View style={styles.activeCardRow}>
              <View style={[styles.activeSwatch, { backgroundColor: activeCard.targetHex }]} />
              <View style={styles.activeCardMeta}>
                <Text style={styles.activeCardHex}>{activeCard.targetHex.toUpperCase()}</Text>
                <Text style={styles.activeCardArea}>
                  {activeCard.isCustom
                    ? 'custom color (your pick)'
                    : `${(activeCard.areaFraction * 100).toFixed(0)}% of the painting`}
                </Text>
                <View style={styles.activeCardActions}>
                  <Pressable
                    onPress={onEnterMixing}
                    style={styles.activeCardCta}
                    accessibilityRole="button"
                    accessibilityLabel="Mix this color"
                  >
                    <Text style={styles.activeCardCtaText}>Mix this color →</Text>
                  </Pressable>
                  <Pressable
                    onPress={onSkipActive}
                    style={styles.activeCardSkip}
                    accessibilityRole="button"
                    accessibilityLabel="Skip this color (remove from queue)"
                  >
                    <Text style={styles.activeCardSkipText}>Skip ›</Text>
                  </Pressable>
                </View>
              </View>
            </View>
          </View>
        )}

        <View style={styles.upNextBlock}>
          <Text style={styles.sectionLabel}>Up next</Text>
          <View style={styles.upNextRow}>
            {visibleCards.map((card) => {
              const isDone = card.achievedHex != null;
              const isActive = card.index === state.activeCardIndex && !isDone;
              return (
                <View
                  key={card.index}
                  style={[
                    styles.miniCard,
                    isActive && styles.miniCardActive,
                    isDone && styles.miniCardDone,
                  ]}
                >
                  <View style={[styles.miniSwatch, { backgroundColor: card.targetHex }]} />
                  {isDone && <Text style={styles.miniCheck}>✓</Text>}
                  {card.isCustom && <View style={styles.miniCustomDot} />}
                </View>
              );
            })}
          </View>
        </View>

        <View style={styles.paletteBlock}>
          <Text style={styles.sectionLabel}>Painting palette</Text>
          <View style={styles.paletteSurface}>
            {state.cards
              .filter((c) => !c.skipped)
              .map((card) => (
                <View
                  key={card.index}
                  style={[
                    styles.paletteDab,
                    {
                      backgroundColor: card.achievedHex ?? T.border,
                      opacity: card.achievedHex != null ? 1 : 0.35,
                    },
                  ]}
                />
              ))}
          </View>
        </View>

        {state.cards.some((c) => c.achievedHex == null && !c.skipped) && (
          <Pressable
            onPress={onAutoMix}
            style={styles.autoMixBtn}
            accessibilityRole="button"
            accessibilityLabel="Do it for me — auto-mix the remaining colors"
          >
            <Text style={styles.autoMixText}>Do it for me — auto-mix the rest →</Text>
          </Pressable>
        )}
      </ScrollView>
    </View>
  );
}

// ─── Phase: mixing — hosts ColorMatchScreen ─────────────────────────────────

function MixingScreen({
  state,
  onBack,
  onMixStateChange,
  onSubmit,
  onSkip,
}: {
  state: PhotoPaintState;
  onBack: () => void;
  onMixStateChange: (next: ColorMatchState) => void;
  onSubmit: () => void;
  onSkip: () => void;
}) {
  const card = state.cards[state.activeCardIndex];
  const mixState = state.currentMixState;
  // ColorMatchScreen receives a no-op onComplete — completion in photo-paint
  // is signaled by the Save & continue button, not by the mode's contract
  // callback (which means "the whole mode is done", not "this card is done").
  const noopComplete = useCallback((_: ColorMatchScore) => {}, []);
  const isRevealed = mixState != null && mixState.phase === 'revealed';

  if (card == null || mixState == null) return null;

  return (
    <View style={styles.mixRoot}>
      <View style={styles.mixHeader}>
        <Pressable
          onPress={onBack}
          style={styles.mixBack}
          accessibilityRole="button"
          accessibilityLabel="Back to deck"
        >
          <Text style={styles.mixBackText}>← Deck</Text>
        </Pressable>
        <Text style={styles.mixHeaderTitle}>
          Card {state.activeCardIndex + 1} of {state.cards.length}
        </Text>
        <Pressable
          onPress={isRevealed ? onSubmit : onSkip}
          style={[styles.mixSave, !isRevealed && styles.mixSaveSecondary]}
          accessibilityRole="button"
          accessibilityLabel={
            isRevealed
              ? 'Save mix and continue'
              : 'Skip this card (it will not be added to the palette)'
          }
        >
          <Text style={[styles.mixSaveText, !isRevealed && styles.mixSaveTextSecondary]}>
            {isRevealed ? 'Save ✓' : 'Skip ›'}
          </Text>
        </Pressable>
      </View>
      <View style={styles.mixBody}>
        <ColorMatchScreen
          state={mixState}
          onStateChange={onMixStateChange}
          onComplete={noopComplete}
          externalTarget={{ hex: card.targetHex, recipe: card.targetRecipe }}
        />
      </View>
    </View>
  );
}

// ─── Phase: reward (also used for viewing-saved) ────────────────────────────

function RewardScreen({
  headline,
  chips,
  cards,
  photo,
  viewOnly = false,
  onStartNew,
  onBack,
  onDelete,
  onResume,
}: {
  headline: string;
  chips: PhotoPaintScore['chips'];
  cards: readonly PhotoPaintCard[];
  photo: SourcePhoto | null;
  viewOnly?: boolean;
  onStartNew?: () => void;
  onBack?: () => void;
  onDelete?: () => void;
  onResume?: () => void;
}) {
  return (
    <View style={styles.rewardRoot}>
      <View style={styles.rewardHeader}>
        {viewOnly && onBack != null ? (
          <View style={styles.rewardHeaderRow}>
            <Pressable
              onPress={onBack}
              style={styles.deckHeaderBtn}
              accessibilityRole="button"
              accessibilityLabel="Back to your paintings"
            >
              <Text style={styles.deckHeaderBtnText}>← My paintings</Text>
            </Pressable>
            {onDelete != null && (
              <Pressable
                onPress={onDelete}
                style={styles.rewardDeleteBtn}
                accessibilityRole="button"
                accessibilityLabel="Delete this painting"
              >
                <Text style={styles.rewardDeleteBtnText}>Delete</Text>
              </Pressable>
            )}
          </View>
        ) : (
          <Text style={styles.rewardKicker}>
            {viewOnly ? 'Saved painting' : 'Your palette is ready · saved'}
          </Text>
        )}
      </View>
      <ScrollView
        style={styles.scrollFlex}
        contentContainerStyle={styles.rewardScroll}
        showsVerticalScrollIndicator={false}
      >
        {photo != null && (
          <View style={styles.referenceWrap}>
            <PhotoThumb photo={photo} size={180} rounded />
          </View>
        )}

        <Text style={styles.rewardHeadline}>{headline}</Text>
        <View style={styles.chipRow}>
          {chips.map((chip) => (
            <View key={chip.axis} style={styles.chip}>
              <Text style={styles.chipText}>{chip.phrase}</Text>
            </View>
          ))}
        </View>

        <Text style={styles.sectionLabel}>Painting palette</Text>
        <View style={styles.paletteSurface}>
          {cards.map((card) => (
            <View
              key={card.index}
              style={[styles.paletteDab, { backgroundColor: card.achievedHex ?? card.targetHex }]}
            />
          ))}
        </View>

        <Text style={[styles.sectionLabel, { marginTop: 22 }]}>Recipes</Text>
        <Text style={styles.recipeHelp}>
          Tap a recipe to see lighter and darker shifts — for matching the painting under different
          lighting.
        </Text>
        <View style={styles.recipes}>
          {cards
            .filter((c) => !c.skipped)
            .map((card) => (
              <RecipeRow key={card.index} card={card} />
            ))}
        </View>

        {!viewOnly && (
          <>
            <Text style={styles.rewardCopy}>
              Now paint it in real life. This palette is saved in My paintings.
            </Text>
            <Pressable
              onPress={onStartNew}
              style={styles.rewardPrimaryFull}
              accessibilityRole="button"
              accessibilityLabel="Start a new painting"
            >
              <Text style={styles.rewardPrimaryText}>Start new painting</Text>
            </Pressable>
          </>
        )}

        {viewOnly && onResume != null && (
          <Pressable
            onPress={onResume}
            style={styles.rewardPrimaryFull}
            accessibilityRole="button"
            accessibilityLabel="Continue painting — add more colors to this palette"
          >
            <Text style={styles.rewardPrimaryText}>Continue painting</Text>
          </Pressable>
        )}
      </ScrollView>
    </View>
  );
}

function pigmentLabel(id: string): string {
  const p = PIGMENTS.find((x) => x.id === id);
  if (p == null) return id;
  const i = p.name.indexOf('(');
  return (i > 0 ? p.name.slice(0, i) : p.name).trim();
}

// ─── Benjamin-Moore-style value chip card ───────────────────────────────────
//
// Each completed recipe expands into a vertical 5-swatch strip:
//   +10% white  (lightest)
//   +5%  white
//   the target color
//   +5%  black
//   +10% black  (darkest)
//
// Computed by blending the target Lab toward pure white / pure black in
// Lab space. This isn't perfect K-M mixing — but it's perceptually faithful
// and what the painter sees when they cut a mix with titanium white or carbon
// black in the real palette. Saved on the painting artifact so the painter
// can use these to track subtle lighting shifts on their canvas.

interface ValueShift {
  readonly hex: string;
  readonly label: string;
  readonly isTarget: boolean;
}

function RecipeRow({ card }: { card: PhotoPaintCard }) {
  const [expanded, setExpanded] = useState(false);
  const rawRecipe = card.achievedRecipe ?? card.targetRecipe;
  const recipe = useMemo(() => simplifyRecipeForDisplay(rawRecipe), [rawRecipe]);
  const lab = card.targetLab;
  const finalHex = card.achievedHex ?? card.targetHex;
  const shifts = useMemo(() => valueShiftedSwatches(lab), [lab]);
  return (
    <View style={styles.recipeCard}>
      <Pressable
        onPress={() => setExpanded((v) => !v)}
        style={styles.recipeRow}
        accessibilityRole="button"
        accessibilityLabel={expanded ? 'Collapse recipe value strip' : 'Expand recipe value strip'}
      >
        <View style={[styles.recipeSwatch, { backgroundColor: finalHex }]} />
        <Text style={styles.recipeText} numberOfLines={2}>
          {recipe.length === 0
            ? 'no recipe available'
            : recipe.map((m) => `${m.grams}× ${pigmentLabel(m.pigmentId)}`).join(' + ')}
        </Text>
        <Text style={styles.recipeChevron}>{expanded ? '▾' : '▸'}</Text>
      </Pressable>
      {expanded && (
        <View style={styles.valueStrip}>
          {shifts.map((s) => (
            <View key={s.label} style={styles.valueChip}>
              <View style={[styles.valueChipSwatch, { backgroundColor: s.hex }]} />
              <Text style={[styles.valueChipLabel, s.isTarget && styles.valueChipLabelTarget]}>
                {s.label}
              </Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

function valueShiftedSwatches(lab: Lab): ValueShift[] {
  const blend = (other: Lab, t: number): Lab => ({
    L: (1 - t) * lab.L + t * other.L,
    a: (1 - t) * lab.a + t * other.a,
    b: (1 - t) * lab.b + t * other.b,
  });
  const white: Lab = { L: 100, a: 0, b: 0 };
  const black: Lab = { L: 0, a: 0, b: 0 };
  return [
    { hex: labToHex(blend(white, 0.2)), label: '+20 white', isTarget: false },
    { hex: labToHex(blend(white, 0.1)), label: '+10 white', isTarget: false },
    { hex: labToHex(lab), label: 'the mix', isTarget: true },
    { hex: labToHex(blend(black, 0.1)), label: '+10 black', isTarget: false },
    { hex: labToHex(blend(black, 0.2)), label: '+20 black', isTarget: false },
  ];
}

// ─── Phase: paywall modal ───────────────────────────────────────────────────

function PaywallModal({ onClose }: { onClose: () => void }) {
  return (
    <View style={styles.paywallRoot}>
      <View style={styles.paywallBackdrop} />
      <View style={styles.paywallCard}>
        <Text style={styles.paywallKicker}>Studio Pass</Text>
        <Text style={styles.paywallHeadline}>Paint a masterpiece.</Text>
        <Text style={styles.paywallBody}>
          Studio Pass unlocks famous paintings — Van Gogh, Monet, Hokusai, more — and a deeper
          library of pigments and supplies to mix them. Build your version of the works that built
          modern color.
        </Text>
        <View style={styles.paywallFooter}>
          <Pressable onPress={onClose} style={styles.paywallSecondary} accessibilityRole="button">
            <Text style={styles.paywallSecondaryText}>Maybe later</Text>
          </Pressable>
          <Pressable onPress={onClose} style={styles.paywallPrimary} accessibilityRole="button">
            <Text style={styles.paywallPrimaryText}>Learn more</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

// ─── Reusable: photo thumbnail with optional cluster markers ────────────────

interface PhotoMarker {
  readonly x: number; // normalized 0..1
  readonly y: number; // normalized 0..1
  readonly index: number;
  readonly isActive: boolean;
  readonly isDone: boolean;
  readonly isCustom?: boolean;
}

function PhotoThumb({
  photo,
  size,
  rounded = false,
  markers,
  tappable = false,
  onTap,
  focusedMarkerIndex,
  onMarkerTap,
  onMarkerRemove,
}: {
  photo: SourcePhoto;
  size: number;
  rounded?: boolean;
  markers?: readonly PhotoMarker[];
  tappable?: boolean;
  onTap?: (nx: number, ny: number) => void;
  focusedMarkerIndex?: number | null;
  onMarkerTap?: (cardIndex: number) => void;
  onMarkerRemove?: (cardIndex: number) => void;
}) {
  const useImage = photo.displayUri != null;
  const containerStyle = {
    width: size,
    height: size,
    borderRadius: rounded ? 16 : 6,
    borderWidth: 1,
    borderColor: T.border,
    overflow: 'hidden' as const,
    position: 'relative' as const,
  };

  // Click handler: DOM-based on web (reliable), Pressable's
  // locationX/Y as a fallback for native. The web path uses
  // getBoundingClientRect against the click target so we get true
  // coords regardless of CSS scaling or page scroll.
  const handleDomClick = (e: unknown) => {
    if (onTap == null) return;
    const evt = e as { clientX: number; clientY: number; currentTarget: Element };
    const rect = evt.currentTarget.getBoundingClientRect();
    const nx = (evt.clientX - rect.left) / rect.width;
    const ny = (evt.clientY - rect.top) / rect.height;
    onTap(Math.max(0, Math.min(0.9999, nx)), Math.max(0, Math.min(0.9999, ny)));
  };
  const handleNativePress = (e: unknown) => {
    if (onTap == null) return;
    const ne = (e as { nativeEvent: { locationX?: number; locationY?: number } }).nativeEvent;
    const lx = ne.locationX ?? 0;
    const ly = ne.locationY ?? 0;
    onTap(lx / size, ly / size);
  };

  const body = (
    <>
      {useImage ? (
        <Image source={{ uri: photo.displayUri! }} style={{ width: size, height: size }} />
      ) : (
        <PhotoGridThumb photo={photo} size={size} rounded={false} embedded />
      )}
      {markers != null &&
        markers.map((m) => {
          const isFocused = focusedMarkerIndex === m.index;
          return (
            <MarkerDot
              key={m.index}
              marker={m}
              size={size}
              isFocused={isFocused}
              interactive={onMarkerTap != null}
              onTap={() => onMarkerTap?.(m.index)}
              onRemove={() => onMarkerRemove?.(m.index)}
            />
          );
        })}
    </>
  );

  if (!tappable) {
    return <View style={containerStyle}>{body}</View>;
  }
  // Web: use a real DOM onClick for reliable coords.
  // Native: fall back to Pressable + nativeEvent.locationX/Y.
  if (Platform.OS === 'web') {
    return (
      <View
        style={containerStyle}
        accessibilityRole="button"
        accessibilityLabel="Reference photo — tap to add a color · tap a dot to remove"
        {...{ onClick: handleDomClick }}
      >
        {body}
      </View>
    );
  }
  return (
    <Pressable
      onPress={handleNativePress}
      style={containerStyle}
      accessibilityRole="button"
      accessibilityLabel="Reference photo — tap to add a color · tap a dot to remove"
    >
      {body}
    </Pressable>
  );
}

function MarkerDot({
  marker,
  size,
  isFocused,
  interactive,
  onTap,
  onRemove,
}: {
  marker: PhotoMarker;
  size: number;
  isFocused: boolean;
  interactive: boolean;
  onTap: () => void;
  onRemove: () => void;
}) {
  // Stop the background photo from getting the click — the marker
  // is its own tap target.
  const stop = (e: unknown) => {
    const evt = e as { stopPropagation?: () => void };
    evt.stopPropagation?.();
  };
  const dotStyle = [
    styles.clusterMarker,
    {
      left: marker.x * size - 9,
      top: marker.y * size - 9,
    },
    marker.isActive && styles.clusterMarkerActive,
    marker.isDone && styles.clusterMarkerDone,
    marker.isCustom && styles.clusterMarkerCustom,
    isFocused && styles.clusterMarkerFocused,
  ];

  if (!interactive) {
    return <View pointerEvents="none" style={dotStyle} />;
  }

  return (
    <>
      <View
        style={dotStyle}
        {...{
          onClick: (e: unknown) => {
            stop(e);
            onTap();
          },
        }}
      />
      {isFocused && (
        <View
          style={[
            styles.clusterRemoveBadge,
            {
              left: marker.x * size + 6,
              top: marker.y * size - 18,
            },
          ]}
          accessibilityRole="button"
          accessibilityLabel="Remove this color from the palette"
          {...{
            onClick: (e: unknown) => {
              stop(e);
              onRemove();
            },
          }}
        >
          <Text style={styles.clusterRemoveBadgeText}>×</Text>
        </View>
      )}
    </>
  );
}

function PhotoGridThumb({
  photo,
  size,
  rounded = false,
  embedded = false,
}: {
  photo: SourcePhoto;
  size: number;
  rounded?: boolean;
  embedded?: boolean;
}) {
  const pxSize = size / photo.width;
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: rounded ? 16 : 6,
        borderWidth: embedded ? 0 : 1,
        borderColor: T.border,
        overflow: 'hidden',
      }}
    >
      {Array.from({ length: photo.height }).map((_, y) => (
        <View key={y} style={{ flexDirection: 'row' }}>
          {Array.from({ length: photo.width }).map((_, x) => (
            <View
              key={x}
              style={{
                width: pxSize,
                height: pxSize,
                backgroundColor: photo.previewHex[y * photo.width + x],
              }}
            />
          ))}
        </View>
      ))}
    </View>
  );
}

// ─── Styles ─────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: T.bg },
  scrollFlex: { flex: 1 },

  // CHOOSE
  chooseRoot: {
    padding: 22,
    paddingTop: 28,
    paddingBottom: 40,
    flexGrow: 1,
  },
  chooseTitle: {
    fontSize: 28,
    fontWeight: '700',
    color: T.ink,
    marginBottom: 8,
  },
  chooseLead: {
    fontSize: 13,
    lineHeight: 20,
    color: T.inkSoft,
    marginBottom: 22,
  },
  choosePrimary: {
    backgroundColor: T.card,
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: 14,
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginBottom: 24,
  },
  choosePrimaryIcon: {
    fontSize: 30,
  },
  choosePrimaryTextWrap: {
    flex: 1,
  },
  choosePrimaryText: {
    fontSize: 16,
    fontWeight: '600',
    color: T.ink,
  },
  choosePrimarySub: {
    fontSize: 12,
    color: T.inkSoft,
    marginTop: 2,
  },
  stockRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 26,
  },
  stockTile: {
    width: PICKER_TILE_SIZE,
  },
  stockThumb: {
    width: PICKER_TILE_SIZE,
    height: PICKER_TILE_SIZE,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: T.border,
    backgroundColor: T.bgEdge,
    resizeMode: 'cover',
  },
  stockTitle: {
    fontSize: 10,
    color: T.inkSoft,
    marginTop: 5,
    textAlign: 'center',
  },
  studioPassHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 6,
    marginBottom: 8,
  },
  studioPassChip: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: T.studioPass,
  },
  studioPassChipText: {
    fontSize: 9,
    color: T.studioPass,
    fontWeight: '600',
    letterSpacing: 0.4,
  },
  famousRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 26,
  },
  famousTile: {
    width: PICKER_TILE_SIZE,
  },
  famousThumb: {
    width: PICKER_TILE_SIZE,
    height: PICKER_TILE_SIZE,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: T.border,
    backgroundColor: T.bgEdge,
    opacity: 0.78,
    resizeMode: 'cover',
  },
  famousLockOverlay: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(255,255,255,0.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  famousLockIcon: {
    fontSize: 11,
  },
  famousTitle: {
    fontSize: 10,
    color: T.ink,
    fontWeight: '600',
    marginTop: 5,
  },
  famousArtist: {
    fontSize: 9,
    color: T.inkSoft,
    marginTop: 1,
  },
  savedRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  savedTile: {
    width: PICKER_TILE_SIZE,
  },
  savedThumbImg: {
    width: PICKER_TILE_SIZE,
    height: PICKER_TILE_SIZE,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.border,
    resizeMode: 'cover',
  },
  savedTitle: {
    fontSize: 10,
    color: T.inkSoft,
    marginTop: 5,
    textAlign: 'center',
  },

  // PROCESSING
  processingRoot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 16,
  },
  processingText: {
    fontSize: 14,
    color: T.inkSoft,
  },
  processingDots: {
    flexDirection: 'row',
    gap: 6,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: T.accent,
  },

  // DECK
  deckRoot: { flex: 1 },
  deckHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: T.border,
  },
  deckHeaderTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: T.ink,
    maxWidth: 220,
  },
  deckHeaderTitleBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  deckHeaderEditHint: {
    fontSize: 11,
    color: T.inkMuted,
  },
  deckHeaderInput: {
    flex: 1,
    fontSize: 16,
    fontWeight: '600',
    color: T.ink,
    borderBottomWidth: 1,
    borderBottomColor: T.accent,
    paddingVertical: 2,
    marginRight: 10,
  },
  deckHeaderBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: 14,
  },
  deckHeaderBtnText: {
    fontSize: 12,
    color: T.inkSoft,
  },
  deckScroll: {
    padding: 18,
    paddingBottom: 32,
    flexGrow: 1,
  },
  referenceWrap: {
    alignItems: 'center',
    marginBottom: 16,
  },
  photoTapHint: {
    fontSize: 10,
    color: T.inkMuted,
    fontStyle: 'italic',
    marginTop: 6,
  },
  progressBlock: {
    marginBottom: 16,
  },
  progressLabel: {
    fontSize: 11,
    color: T.inkSoft,
    marginBottom: 6,
  },
  progressBarOuter: {
    height: 6,
    borderRadius: 3,
    backgroundColor: T.bgEdge,
    overflow: 'hidden',
  },
  progressBarInner: {
    height: '100%',
    backgroundColor: T.accent,
  },
  sectionLabel: {
    fontSize: 11,
    color: T.inkMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginBottom: 8,
  },
  activeCardPanel: {
    backgroundColor: T.card,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: T.border,
    padding: 14,
    marginBottom: 18,
  },
  activeCardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  activeSwatch: {
    width: 72,
    height: 72,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: T.border,
  },
  activeCardMeta: {
    flex: 1,
  },
  activeCardHex: {
    fontSize: 14,
    fontWeight: '600',
    color: T.ink,
  },
  activeCardArea: {
    fontSize: 11,
    color: T.inkSoft,
    marginTop: 2,
    marginBottom: 10,
  },
  activeCardActions: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
  },
  activeCardCta: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: T.ink,
    borderRadius: 18,
  },
  activeCardCtaText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  activeCardSkip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: T.border,
    borderRadius: 18,
  },
  activeCardSkipText: {
    color: T.inkSoft,
    fontSize: 12,
    fontWeight: '500',
  },
  upNextBlock: {
    marginBottom: 18,
  },
  upNextRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  miniCard: {
    width: 52,
    padding: 5,
    borderRadius: 7,
    borderWidth: 1,
    borderColor: T.border,
    alignItems: 'center',
    backgroundColor: T.card,
  },
  miniCardActive: {
    borderColor: T.accent,
    borderWidth: 2,
  },
  miniCardDone: {
    opacity: 0.45,
  },
  miniCardSkipped: {
    opacity: 0.3,
    borderStyle: 'dashed',
  },
  miniSkip: {
    position: 'absolute',
    top: 3,
    right: 5,
    color: T.inkMuted,
    fontSize: 14,
    fontWeight: '700',
  },
  miniCustomDot: {
    position: 'absolute',
    top: 4,
    left: 5,
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: T.accent,
  },
  miniSwatch: {
    width: 32,
    height: 32,
    borderRadius: 6,
    marginBottom: 4,
  },
  miniIndex: {
    fontSize: 9,
    color: T.inkSoft,
  },
  miniCheck: {
    position: 'absolute',
    top: 3,
    right: 5,
    color: T.accent,
    fontSize: 12,
    fontWeight: '700',
  },
  paletteBlock: {
    marginBottom: 8,
  },
  autoMixBtn: {
    marginTop: 16,
    paddingVertical: 10,
    paddingHorizontal: 14,
    alignSelf: 'center',
    borderRadius: 18,
    borderWidth: 1,
    borderColor: T.border,
    backgroundColor: 'transparent',
  },
  autoMixText: {
    fontSize: 12,
    color: T.inkSoft,
    fontWeight: '500',
  },
  paletteSurface: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    padding: 14,
    backgroundColor: '#FFFFFF',
    borderRadius: 70,
    borderWidth: 1,
    borderColor: T.border,
    minHeight: 64,
  },
  paletteDab: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: T.border,
  },

  // CLUSTER MARKERS on the reference photo
  clusterMarker: {
    position: 'absolute',
    width: 16,
    height: 16,
    borderRadius: 8,
    backgroundColor: 'rgba(255,255,255,0.92)',
    borderWidth: 1.5,
    borderColor: 'rgba(31,27,23,0.35)',
  },
  clusterMarkerActive: {
    borderColor: T.accent,
    borderWidth: 2.5,
    backgroundColor: '#FFFFFF',
  },
  clusterMarkerDone: {
    backgroundColor: 'rgba(255,255,255,0.55)',
    borderColor: 'rgba(31,27,23,0.2)',
  },
  clusterMarkerCustom: {
    backgroundColor: '#C49A6B',
    borderColor: '#FFFFFF',
    borderWidth: 2,
  },
  clusterMarkerFocused: {
    borderColor: T.ink,
    borderWidth: 2.5,
    transform: [{ scale: 1.25 }],
  },
  clusterRemoveBadge: {
    position: 'absolute',
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: '#1F1B17',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    zIndex: 10,
  },
  clusterRemoveBadgeText: {
    color: '#FFFFFF',
    fontSize: 14,
    lineHeight: 16,
    fontWeight: '700',
  },

  // MIXING (wraps ColorMatchScreen)
  mixRoot: {
    flex: 1,
    backgroundColor: T.bg,
  },
  mixHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: T.border,
    backgroundColor: T.card,
    zIndex: 10,
  },
  mixBack: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  mixBackText: {
    fontSize: 13,
    color: T.inkSoft,
  },
  mixHeaderTitle: {
    fontSize: 12,
    color: T.ink,
    fontWeight: '600',
    flex: 1,
    textAlign: 'center',
  },
  mixSave: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    backgroundColor: T.ink,
    borderRadius: 16,
  },
  mixSaveSecondary: {
    backgroundColor: 'transparent',
    borderWidth: 1,
    borderColor: T.border,
  },
  mixSaveText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  mixSaveTextSecondary: {
    color: T.inkSoft,
  },
  mixBody: {
    flex: 1,
  },

  // REWARD / VIEWING
  rewardRoot: { flex: 1 },
  rewardHeader: {
    paddingHorizontal: 22,
    paddingTop: 18,
    paddingBottom: 8,
  },
  rewardKicker: {
    fontSize: 11,
    color: T.inkMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
  },
  rewardScroll: {
    padding: 22,
    paddingTop: 8,
    paddingBottom: 40,
    flexGrow: 1,
  },
  rewardHeadline: {
    fontSize: 21,
    fontWeight: '600',
    color: T.ink,
    marginBottom: 12,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 22,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 14,
    backgroundColor: T.card,
    borderWidth: 1,
    borderColor: T.border,
  },
  chipText: {
    fontSize: 11,
    color: T.ink,
  },
  recipeHelp: {
    fontSize: 11,
    color: T.inkSoft,
    marginBottom: 8,
    lineHeight: 16,
  },
  recipes: {
    backgroundColor: T.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: T.border,
    padding: 10,
    gap: 4,
  },
  recipeCard: {
    paddingVertical: 2,
  },
  recipeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 6,
  },
  recipeSwatch: {
    width: 22,
    height: 22,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: T.border,
  },
  recipeText: {
    fontSize: 11,
    color: T.ink,
    flex: 1,
  },
  recipeChevron: {
    fontSize: 12,
    color: T.inkMuted,
    width: 14,
    textAlign: 'right',
  },
  valueStrip: {
    flexDirection: 'column',
    marginTop: 6,
    marginBottom: 4,
    marginLeft: 32,
    marginRight: 6,
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: T.border,
  },
  valueChip: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  valueChipSwatch: {
    width: 56,
    height: 32,
  },
  valueChipLabel: {
    fontSize: 10,
    color: T.inkSoft,
    paddingLeft: 10,
    flex: 1,
  },
  valueChipLabelTarget: {
    fontWeight: '700',
    color: T.ink,
  },
  rewardCopy: {
    marginTop: 22,
    fontSize: 14,
    color: T.inkSoft,
    fontStyle: 'italic',
    lineHeight: 21,
  },
  rewardPrimaryFull: {
    marginTop: 18,
    paddingVertical: 14,
    borderRadius: 22,
    backgroundColor: T.ink,
    alignItems: 'center',
  },
  rewardPrimaryText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  rewardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rewardDeleteBtn: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: 'rgba(122, 30, 30, 0.4)',
    borderRadius: 14,
  },
  rewardDeleteBtnText: {
    fontSize: 12,
    color: '#7A2424',
  },

  // PAYWALL
  paywallRoot: {
    flex: 1,
  },
  paywallBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: T.overlay,
  },
  paywallCard: {
    position: 'absolute',
    left: 18,
    right: 18,
    top: '20%',
    backgroundColor: T.card,
    borderRadius: 18,
    padding: 22,
    borderWidth: 1,
    borderColor: T.border,
  },
  paywallKicker: {
    fontSize: 10,
    color: T.studioPass,
    fontWeight: '700',
    letterSpacing: 0.7,
    textTransform: 'uppercase',
    marginBottom: 8,
  },
  paywallHeadline: {
    fontSize: 20,
    fontWeight: '600',
    color: T.ink,
    marginBottom: 10,
  },
  paywallBody: {
    fontSize: 13,
    color: T.inkSoft,
    lineHeight: 20,
    marginBottom: 18,
  },
  paywallFooter: {
    flexDirection: 'row',
    gap: 10,
  },
  paywallSecondary: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: T.border,
    alignItems: 'center',
  },
  paywallSecondaryText: {
    color: T.inkSoft,
    fontSize: 13,
    fontWeight: '600',
  },
  paywallPrimary: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 22,
    backgroundColor: T.studioPass,
    alignItems: 'center',
  },
  paywallPrimaryText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
});
