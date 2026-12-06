import { Directory, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { ArrowLeft, Share2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { Duelist, Season } from '../types';

interface HeadToHeadScreenProps {
  player: Duelist;
  season: Season;
  duelists: Duelist[];
  onBack: () => void;
}

interface H2HMatch {
  eventName: string;
  roundNum: number;
  opponentId: string;
  result: 'W' | 'L' | 'D';
}

export function HeadToHeadScreen({
  player,
  season,
  duelists,
  onBack,
}: HeadToHeadScreenProps) {
  const myId = player.id;

  const { byOpponent, opponents } = useMemo(() => {
    const map = new Map<string, H2HMatch[]>();
    const rounds = [...season.rounds].reverse();
    for (const r of rounds) {
      const matches = r.importedMatches ?? [];
      for (const m of matches) {
        const isP1 = m.p1 === myId;
        const isP2 = m.p2 === myId;
        if (!isP1 && !isP2) continue;
        const oppId = isP1 ? m.p2 : m.p1;
        if (!oppId) continue;
        const result: 'W' | 'L' | 'D' =
          m.winner === myId ? 'W' : m.winner === oppId ? 'L' : 'D';
        const list = map.get(oppId) ?? [];
        list.push({
          eventName: r.name,
          roundNum: m.round,
          opponentId: oppId,
          result,
        });
        map.set(oppId, list);
      }
    }
    const sorted = Array.from(map.entries())
      .map(([oppId, list]) => {
        const d = duelists.find((x) => x.id === oppId);
        return { oppId, name: d?.name ?? 'Unknown', matches: list };
      })
      .sort((a, b) => b.matches.length - a.matches.length);
    return { byOpponent: map, opponents: sorted };
  }, [season.rounds, myId, duelists]);

  const [selectedOppId, setSelectedOppId] = useState<string | null>(
    () => opponents[0]?.oppId ?? null,
  );
  const activeOppId =
    selectedOppId && byOpponent.has(selectedOppId)
      ? selectedOppId
      : opponents[0]?.oppId ?? null;

  const activeOpp = opponents.find((o) => o.oppId === activeOppId) ?? null;
  const activeMatches = activeOpp?.matches ?? [];
  const wins = activeMatches.filter((m) => m.result === 'W').length;
  const losses = activeMatches.filter((m) => m.result === 'L').length;
  const draws = activeMatches.filter((m) => m.result === 'D').length;
  const recordText = draws > 0 ? `${wins} - ${losses} - ${draws}` : `${wins} - ${losses}`;

  const handleShare = async () => {
    if (!activeOpp) return;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1350;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#080B11';
        ctx.fillRect(0, 0, 1080, 1350);
        ctx.strokeStyle = '#E0B84C';
        ctx.lineWidth = 6;
        ctx.strokeRect(40, 40, 1000, 1270);

        ctx.fillStyle = '#E0B84C';
        ctx.font = 'bold 42px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('CORNISH STORE', 540, 150);

        ctx.fillStyle = '#A7ADBA';
        ctx.font = '600 28px sans-serif';
        ctx.fillText(`HEAD TO HEAD · ${season.name}`, 540, 210);

        ctx.fillStyle = '#ECE8DC';
        ctx.font = 'bold 52px sans-serif';
        ctx.fillText(`${player.name} vs ${activeOpp.name}`, 540, 400);

        ctx.fillStyle = '#E0B84C';
        ctx.font = 'bold 120px sans-serif';
        ctx.fillText(recordText, 540, 580);

        ctx.fillStyle = '#A7ADBA';
        ctx.font = '600 30px sans-serif';
        ctx.fillText('LAST MATCHES', 540, 730);

        activeMatches.slice(0, 3).forEach((m, idx) => {
          const y = 820 + idx * 110;
          ctx.fillStyle = '#0F1624';
          ctx.fillRect(120, y - 55, 840, 82);
          ctx.fillStyle = '#ECE8DC';
          ctx.font = '600 28px sans-serif';
          ctx.textAlign = 'left';
          ctx.fillText(`${m.eventName} · Round ${m.roundNum}`, 150, y);
          ctx.fillStyle =
            m.result === 'W' ? '#34D399' : m.result === 'L' ? '#F87171' : '#A7ADBA';
          ctx.textAlign = 'right';
          ctx.fillText(m.result === 'W' ? 'WIN' : m.result === 'L' ? 'LOSS' : 'DRAW', 930, y);
        });

        const dataUrl = canvas.toDataURL('image/png');
        const base64 = dataUrl.split(',')[1];
        const fileName = `rivalry-${Date.now()}.png`;
        const written = await Filesystem.writeFile({
          path: fileName,
          data: base64,
          directory: Directory.Cache,
        });
        await Share.share({
          title: `${player.name} vs ${activeOpp.name}`,
          files: [written.uri],
        });
        return;
      }
    } catch {
      // Fallback to text share
    }
    await Share.share({
      title: 'Head to Head',
      text: `${player.name} vs ${activeOpp.name}: ${recordText} at Cornish Store`,
    }).catch(() => {});
  };

  return (
    <div
      style={{
        minHeight: '100dvh',
        background: '#080B11',
        color: '#ECE8DC',
        padding: 'calc(14px + env(safe-area-inset-top, 0px)) 16px calc(24px + env(safe-area-inset-bottom, 0px))',
        maxWidth: 480,
        margin: '0 auto',
        display: 'flex',
        flexDirection: 'column',
        gap: 14,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <button
          type="button"
          aria-label="Back"
          onClick={onBack}
          style={{
            minWidth: 44,
            minHeight: 44,
            borderRadius: 12,
            background: '#0F1624',
            border: '1px solid #1D3347',
            color: '#ECE8DC',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            cursor: 'pointer',
          }}
        >
          <ArrowLeft size={18} />
        </button>
        <div>
          <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.12em', color: '#5BB5EF' }}>
            HEAD TO HEAD
          </div>
          <div style={{ fontSize: 16, fontWeight: 700 }}>Season {season.name}</div>
        </div>
      </div>

      {opponents.length === 0 ? (
        <div
          style={{
            background: '#0F1624',
            border: '1px solid #1D3347',
            borderRadius: 16,
            padding: 20,
            color: '#A7ADBA',
            fontSize: 14,
            textAlign: 'center',
          }}
        >
          No match history yet. It appears for events imported from KCGN.
        </div>
      ) : (
        <>
          {activeOpp && (
            <div
              style={{
                background: '#0F1624',
                border: '1px solid #1D3347',
                borderRadius: 16,
                padding: 16,
                textAlign: 'center',
              }}
            >
              <div style={{ fontSize: 14, color: '#A7ADBA' }}>
                You vs <b style={{ color: '#ECE8DC' }}>{activeOpp.name}</b>
              </div>
              <div style={{ fontSize: 34, fontWeight: 800, color: '#E0B84C', margin: '6px 0' }}>
                {recordText}
              </div>
              <button
                type="button"
                className="btn btn-gold"
                style={{ width: '100%', minHeight: 44, marginTop: 6 }}
                onClick={() => void handleShare()}
              >
                <Share2 size={16} /> Share rivalry card
              </button>
            </div>
          )}

          <div
            style={{
              background: '#0F1624',
              border: '1px solid #1D3347',
              borderRadius: 16,
              padding: 14,
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.12em', color: '#A7ADBA' }}>
              LAST MATCHES
            </div>
            {activeMatches.slice(0, 5).map((m, idx) => (
              <div
                key={idx}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: 13,
                  padding: '6px 0',
                  borderTop: idx > 0 ? '1px solid rgba(29,51,71,0.5)' : 'none',
                }}
              >
                <span>
                  {m.eventName} · Round {m.roundNum}
                </span>
                <span
                  style={{
                    fontWeight: 700,
                    color: m.result === 'W' ? '#34D399' : m.result === 'L' ? '#F87171' : '#A7ADBA',
                  }}
                >
                  {m.result === 'W' ? 'Win' : m.result === 'L' ? 'Loss' : 'Draw'}
                </span>
              </div>
            ))}
          </div>

          <div
            style={{
              background: '#0F1624',
              border: '1px solid #1D3347',
              borderRadius: 16,
              padding: 14,
              display: 'flex',
              flexDirection: 'column',
              gap: 6,
            }}
          >
            <div style={{ fontSize: 11, fontWeight: 700, letterSpacing: '0.12em', color: '#A7ADBA' }}>
              MOST PLAYED OPPONENTS
            </div>
            {opponents.slice(0, 5).map((opp) => (
              <button
                key={opp.oppId}
                type="button"
                onClick={() => setSelectedOppId(opp.oppId)}
                style={{
                  minHeight: 44,
                  background: opp.oppId === activeOppId ? 'rgba(224,184,76,0.12)' : 'transparent',
                  border: 'none',
                  borderRadius: 10,
                  padding: '8px 10px',
                  color: '#ECE8DC',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: 14,
                  cursor: 'pointer',
                }}
              >
                <span>{opp.name}</span>
                <span style={{ fontSize: 12, color: '#A7ADBA' }}>
                  {opp.matches.length} matches
                </span>
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
