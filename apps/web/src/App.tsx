import { useCallback, useMemo, useState } from 'react';
import { hexToLab, labToHex, SubtractiveMixer, type MixInput } from '@afa/color-engine';
import { requirePigment } from '@afa/paint-data';
import { BrushStrokePair, BrushTool, KnifeTool, PaintBlob, TexturedSurface } from './canvas';
import { makeTargetHex } from './colors';

// Each row is yellow → green → blue → red. The COOL row uses each color
// family's cooler (further from yellow) pigment; the WARM row uses each
// family's warmer (closer to yellow) pigment. Mirrors apps/mobile.
const COOL_IDS: ReadonlyArray<string> = ['PY175', 'PG7', 'PB15:3', 'PR122'];
const WARM_IDS: ReadonlyArray<string> = ['PY154', 'PG36', 'PB15:0', 'PR112'];
const NEUTRAL_IDS: ReadonlyArray<string> = ['PBr7', 'PW6:1', 'PBk7', 'PW6'];

const DOLLOP_RADIUS = 18;
const MIX_BLOB_RADIUS = 60;
const MIX_SQUARE = 200;

const PALETTE_WOOD = '#D8B98C';
const BG_CREAM = '#F4EFE3';

interface DollopProps {
  pigmentId: string;
  onTap: (id: string) => void;
}

function Dollop({ pigmentId, onTap }: DollopProps) {
  const pigment = requirePigment(pigmentId);
  return (
    <button
      type="button"
      onPointerDown={() => onTap(pigment.id)}
      style={{
        appearance: 'none',
        background: 'transparent',
        border: 'none',
        padding: 0,
        margin: 0,
        cursor: 'pointer',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        width: 76,
        userSelect: 'none',
        WebkitTapHighlightColor: 'transparent',
      }}
    >
      <PaintBlob hex={pigment.masstoneHex} radius={DOLLOP_RADIUS} />
      <span
        style={{
          fontSize: 10.5,
          color: '#3D2B11',
          fontWeight: 600,
          marginTop: 2,
          textAlign: 'center',
          width: 76,
          height: 39,
          lineHeight: '13px',
          overflow: 'hidden',
          display: '-webkit-box',
          WebkitLineClamp: 3,
          WebkitBoxOrient: 'vertical',
        }}
      >
        {pigment.name}
      </span>
    </button>
  );
}

interface PigmentRowProps {
  ids: ReadonlyArray<string>;
  label: string;
  onTap: (id: string) => void;
}

function PigmentRow({ ids, label, onTap }: PigmentRowProps) {
  return (
    <div style={{ margin: '4px 0' }}>
      <div
        style={{
          fontSize: 9.5,
          fontWeight: 700,
          color: '#5C3F1E',
          letterSpacing: 1.6,
          textTransform: 'uppercase',
          marginLeft: 6,
          marginBottom: 2,
        }}
      >
        {label}
      </div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-around',
          alignItems: 'flex-start',
        }}
      >
        {ids.map((id) => (
          <Dollop key={id} pigmentId={id} onTap={onTap} />
        ))}
      </div>
    </div>
  );
}

interface MixingAreaProps {
  mixedHex: string | null;
}

function MixingArea({ mixedHex }: MixingAreaProps) {
  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        margin: '6px 0',
      }}
    >
      <div
        style={{
          fontSize: 9.5,
          fontWeight: 700,
          color: '#5C3F1E',
          letterSpacing: 1.6,
          textTransform: 'uppercase',
          marginBottom: 4,
          alignSelf: 'flex-start',
          marginLeft: 6,
        }}
      >
        Mix
      </div>
      <div
        style={{
          position: 'relative',
          width: MIX_SQUARE,
          height: MIX_SQUARE,
          borderRadius: 16,
          overflow: 'hidden',
          boxShadow: '0 2px 5px rgba(0,0,0,0.08)',
          background: '#FCFBF7',
        }}
      >
        <div style={{ position: 'absolute', inset: 0 }}>
          <TexturedSurface width={MIX_SQUARE} height={MIX_SQUARE} seed={71} />
        </div>
        <div
          style={{
            position: 'absolute',
            inset: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {mixedHex ? (
            <PaintBlob hex={mixedHex} radius={MIX_BLOB_RADIUS} />
          ) : (
            <span
              style={{
                fontSize: 12,
                color: '#A8A395',
                fontStyle: 'italic',
                textAlign: 'center',
                padding: '0 20px',
              }}
            >
              tap a color to start mixing
            </span>
          )}
        </div>
      </div>
    </div>
  );
}

interface ActionsRowProps {
  hasMix: boolean;
  onClear: () => void;
  onNewTarget: () => void;
}

function ActionsRow({ hasMix, onClear, onNewTarget }: ActionsRowProps) {
  const buttonStyle: React.CSSProperties = {
    appearance: 'none',
    padding: '4px 10px',
    background: 'rgba(255,255,255,0.45)',
    border: 'none',
    borderRadius: 12,
    fontSize: 11,
    fontWeight: 600,
    color: '#3D2B11',
    letterSpacing: 0.5,
    cursor: 'pointer',
    WebkitTapHighlightColor: 'transparent',
  };
  return (
    <div
      style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        padding: '6px 6px 2px',
      }}
    >
      {hasMix ? (
        <button type="button" onClick={onClear} style={buttonStyle}>
          clear
        </button>
      ) : (
        <span style={{ width: 0 }} />
      )}
      <button type="button" onClick={onNewTarget} style={buttonStyle}>
        ↻ new color
      </button>
    </div>
  );
}

interface ToolsStackProps {
  knifeEnabled: boolean;
  onKnifeTap: () => void;
}

function ToolsStack({ knifeEnabled, onKnifeTap }: ToolsStackProps) {
  return (
    <div
      style={{
        marginTop: 8,
        marginBottom: 2,
        paddingLeft: 4,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'flex-start',
        gap: 4,
      }}
    >
      <BrushTool />
      <button
        type="button"
        onClick={() => knifeEnabled && onKnifeTap()}
        disabled={!knifeEnabled}
        aria-label="Commit mix with palette knife"
        style={{
          appearance: 'none',
          background: 'transparent',
          border: 'none',
          padding: 0,
          margin: 0,
          cursor: knifeEnabled ? 'pointer' : 'default',
          WebkitTapHighlightColor: 'transparent',
        }}
      >
        <KnifeTool enabled={knifeEnabled} />
      </button>
    </div>
  );
}

export function App() {
  const [target, setTarget] = useState<string>(makeTargetHex);
  const [mixInputs, setMixInputs] = useState<ReadonlyArray<MixInput>>([]);
  const [swatchedHex, setSwatchedHex] = useState<string | null>(null);
  const [swatchedScore, setSwatchedScore] = useState<number | null>(null);

  const mixer = useMemo(() => new SubtractiveMixer(), []);
  const targetLab = useMemo(() => hexToLab(target), [target]);

  const mixedHex = useMemo(() => {
    if (mixInputs.length === 0) return null;
    return labToHex(mixer.mix(mixInputs));
  }, [mixInputs, mixer]);

  const onPigmentTap = useCallback((pigmentId: string) => {
    setMixInputs((prev) => {
      const existing = prev.find((p) => p.pigmentId === pigmentId);
      if (existing) {
        return prev.map((p) => (p.pigmentId === pigmentId ? { ...p, grams: p.grams + 1 } : p));
      }
      return [...prev, { pigmentId, grams: 1 }];
    });
  }, []);

  const onKnifeTap = useCallback(() => {
    if (mixInputs.length === 0) return;
    const lab = mixer.mix(mixInputs);
    setSwatchedHex(labToHex(lab));
    setSwatchedScore(mixer.score(targetLab, lab));
  }, [mixInputs, mixer, targetLab]);

  const onNewTarget = useCallback(() => {
    setTarget(makeTargetHex());
    setMixInputs([]);
    setSwatchedHex(null);
    setSwatchedScore(null);
  }, []);

  const onClearMix = useCallback(() => {
    setMixInputs([]);
  }, []);

  const cardWidth = 480;
  const strokeHeight = 116;

  return (
    <div
      style={{
        minHeight: '100%',
        background: BG_CREAM,
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'flex-start',
        padding: '12px 16px',
        boxSizing: 'border-box',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: cardWidth,
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <header style={{ padding: '4px 4px 2px' }}>
          <div
            style={{
              fontSize: 18,
              fontWeight: 700,
              color: '#1C1C1A',
              letterSpacing: -0.3,
            }}
          >
            Pigment color-match
          </div>
          <div
            style={{
              fontSize: 12,
              color: '#6E6A5E',
              marginTop: 2,
              lineHeight: 1.4,
            }}
          >
            Tap pigments to mix the target color. Tap the palette knife to commit.
          </div>
        </header>

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            padding: '8px 4px 0',
            fontSize: 10,
            fontWeight: 700,
            color: '#8A8579',
            letterSpacing: 1.4,
            textTransform: 'uppercase',
          }}
        >
          <span>Target</span>
          <span>{swatchedHex ? 'Your mix' : ''}</span>
        </div>

        <div
          style={{
            position: 'relative',
            margin: '2px 0 10px',
            width: '100%',
          }}
        >
          <BrushStrokePair
            width={cardWidth}
            height={strokeHeight}
            targetHex={target}
            swatchHex={swatchedHex}
          />
          {swatchedScore !== null ? (
            <span
              style={{
                position: 'absolute',
                right: 16,
                bottom: 6,
                fontSize: 18,
                fontWeight: 700,
                color: '#3D2B11',
                fontVariantNumeric: 'tabular-nums',
                letterSpacing: 0.5,
                background: 'rgba(244,239,227,0.85)',
                padding: '2px 8px',
                borderRadius: 8,
              }}
            >
              {Math.round(swatchedScore)} / 100
            </span>
          ) : null}
        </div>

        <div
          style={{
            background: PALETTE_WOOD,
            borderRadius: 24,
            padding: '10px 12px',
            boxShadow: '0 6px 14px rgba(122,91,51,0.18)',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <PigmentRow ids={COOL_IDS} label="Cool" onTap={onPigmentTap} />
          <MixingArea mixedHex={mixedHex} />
          <ActionsRow
            hasMix={mixInputs.length > 0}
            onClear={onClearMix}
            onNewTarget={onNewTarget}
          />
          <PigmentRow ids={WARM_IDS} label="Warm" onTap={onPigmentTap} />
          <PigmentRow ids={NEUTRAL_IDS} label="Neutral" onTap={onPigmentTap} />
          <ToolsStack knifeEnabled={mixInputs.length > 0} onKnifeTap={onKnifeTap} />
        </div>

        <footer
          style={{
            marginTop: 10,
            fontSize: 11,
            color: '#8A8579',
            textAlign: 'center',
            lineHeight: 1.4,
          }}
        >
          Web preview of the Apps for Artists color-match game. Same engine as the mobile app.
        </footer>
      </div>
    </div>
  );
}
