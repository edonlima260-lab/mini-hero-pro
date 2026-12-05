import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Crosshair,
  Crown,
  Flame,
  KeyRound,
  Lock,
  Play,
  Plus,
  RefreshCw,
  Shield,
  Swords,
  Users,
  X,
} from 'lucide-react';
import { CustomRoomRules, GameFormat, MapId } from '../game/types';

interface CustomRoomPublic {
  code: string;
  name: string;
  hostNick: string;
  hasPassword: boolean;
  mapId: MapId;
  gameFormat: GameFormat;
  maxHp: 100 | 200 | 500;
  infiniteAmmo: boolean;
  infiniteGloo: boolean;
  headshotOnly: boolean;
  dynamicDayNight: boolean;
  players: { id: string; nick: string; isHost: boolean }[];
  maxPlayers: number;
  createdAt: number;
}

interface CustomRoomModalProps {
  open: boolean;
  onClose: () => void;
  playerId: string;
  playerNick: string;
  onLaunchCustomRoom: (rules: CustomRoomRules, mapId: MapId, format: GameFormat) => void;
  onUiClick: () => void;
}

const FORMAT_OPTIONS: { id: GameFormat; label: string; desc: string }[] = [
  { id: 'clash1v1', label: 'X1 Duelo', desc: '1v1 Arena rápida' },
  { id: 'clash2v2', label: '2v2 Duplas', desc: '2v2 Tático' },
  { id: 'clash4v4', label: '4v4 Squad', desc: 'Contra Squad' },
  { id: 'br', label: 'Battle Royale', desc: 'Ilha 50 jogadores' },
];

const MAP_OPTIONS: { id: MapId; label: string; forClash: boolean }[] = [
  { id: 'cs_arena', label: 'Arena X1 Pro', forClash: true },
  { id: 'cs_favela', label: 'Favela CS', forClash: true },
  { id: 'cs_cidade', label: 'Cidade CS', forClash: true },
  { id: 'a_ilha', label: 'A Ilha BR', forClash: false },
  { id: 'bermuda', label: 'Bermuda BR', forClash: false },
  { id: 'ilha_tropical', label: 'Ilha Tropical BR', forClash: false },
  { id: 'novo_recomeco', label: 'Novo Recomeço BR', forClash: false },
];

export const CustomRoomModal: React.FC<CustomRoomModalProps> = ({
  open,
  onClose,
  playerId,
  playerNick,
  onLaunchCustomRoom,
  onUiClick,
}) => {
  const [tab, setTab] = useState<'create' | 'browse'>('create');
  const [roomName, setRoomName] = useState(`X1 de ${playerNick || 'Campeão'}`);
  const [password, setPassword] = useState('');
  const [format, setFormat] = useState<GameFormat>('clash1v1');
  const [mapId, setMapId] = useState<MapId>('cs_arena');
  const [maxHp, setMaxHp] = useState<100 | 200 | 500>(200);
  const [infiniteAmmo, setInfiniteAmmo] = useState(true);
  const [infiniteGloo, setInfiniteGloo] = useState(true);
  const [headshotOnly, setHeadshotOnly] = useState(false);
  const [dynamicDayNight, setDynamicDayNight] = useState(true);

  const [joinCode, setJoinCode] = useState('');
  const [joinPassword, setJoinPassword] = useState('');
  const [rooms, setRooms] = useState<CustomRoomPublic[]>([]);
  const [activeRoom, setActiveRoom] = useState<CustomRoomPublic | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const fetchRooms = useCallback(async () => {
    try {
      setLoading(true);
      const res = await fetch('/api/custom-rooms');
      const data = (await res.json()) as { ok: boolean; rooms?: CustomRoomPublic[] };
      if (data.ok && Array.isArray(data.rooms)) {
        setRooms(data.rooms);
      }
    } catch {
      // ignore transient network errors
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!open) return;
    void fetchRooms();
  }, [open, fetchRooms]);

  if (!open) return null;

  const handleFormatChange = (nextFmt: GameFormat) => {
    onUiClick();
    setFormat(nextFmt);
    if (nextFmt === 'br' && mapId.startsWith('cs_')) {
      setMapId('bermuda');
    } else if (nextFmt !== 'br' && !mapId.startsWith('cs_')) {
      setMapId('cs_arena');
    }
  };

  const handleCreateRoom = async () => {
    onUiClick();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/custom-rooms/create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          hostNick: playerNick || 'Jogador',
          playerId,
          name: roomName.trim() || `Sala de ${playerNick || 'Jogador'}`,
          password: password.trim(),
          mapId,
          gameFormat: format,
          maxHp,
          infiniteAmmo,
          infiniteGloo,
          headshotOnly,
          dynamicDayNight,
        }),
      });
      const data = (await res.json()) as { ok: boolean; room?: CustomRoomPublic; error?: string };
      if (!data.ok || !data.room) {
        setError(data.error || 'Não foi possível criar a sala.');
        return;
      }
      setActiveRoom(data.room);
      void fetchRooms();
    } catch {
      setError('Falha ao conectar com o servidor de salas.');
    } finally {
      setLoading(false);
    }
  };

  const handleJoinRoom = async (codeOverride?: string) => {
    onUiClick();
    const targetCode = (codeOverride ?? joinCode).trim().toUpperCase();
    if (!targetCode) {
      setError('Digite o código de 6 caracteres da sala.');
      return;
    }
    setError(null);
    setLoading(true);
    try {
      const res = await fetch('/api/custom-rooms/join', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          code: targetCode,
          password: joinPassword.trim(),
          nick: playerNick || 'Jogador',
          playerId,
        }),
      });
      const data = (await res.json()) as { ok: boolean; room?: CustomRoomPublic; error?: string };
      if (!data.ok || !data.room) {
        setError(data.error || 'Não foi possível entrar na sala.');
        return;
      }
      setActiveRoom(data.room);
    } catch {
      setError('Erro de conexão ao tentar entrar na sala.');
    } finally {
      setLoading(false);
    }
  };

  const handleLeaveRoom = async () => {
    onUiClick();
    if (activeRoom) {
      try {
        await fetch('/api/custom-rooms/leave', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ code: activeRoom.code, playerId }),
        });
      } catch {
        // ignore
      }
    }
    setActiveRoom(null);
    void fetchRooms();
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleStart = () => {
    if (!activeRoom) return;
    onUiClick();
    const rules: CustomRoomRules = {
      roomCode: activeRoom.code,
      roomName: activeRoom.name,
      hostNick: activeRoom.hostNick,
      mapId: activeRoom.mapId,
      gameFormat: activeRoom.gameFormat,
      maxHp: activeRoom.maxHp,
      infiniteAmmo: activeRoom.infiniteAmmo,
      infiniteGloo: activeRoom.infiniteGloo,
      headshotOnly: activeRoom.headshotOnly,
      dynamicDayNight: activeRoom.dynamicDayNight,
    };
    onLaunchCustomRoom(rules, activeRoom.mapId, activeRoom.gameFormat);
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 backdrop-blur-md p-3"
      data-hud-interactive="true"
    >
      <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl border border-amber-400/35 bg-slate-900/95 shadow-2xl">
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-5 py-3.5 bg-slate-900/95 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-400/40 flex items-center justify-center">
              <Swords className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h2 className="text-sm sm:text-base font-black text-white tracking-tight">
                SALAS PERSONALIZADAS (X1 / SQUAD / BR)
              </h2>
              <p className="text-[11px] text-slate-400">
                Crie salas com código, senha, Gel Infinito, Munição Infinita e Só Capa
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              onUiClick();
              onClose();
            }}
            className="w-8 h-8 rounded-lg border border-white/10 bg-slate-800 hover:bg-slate-700 text-slate-300 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {error && (
            <div className="px-3.5 py-2.5 rounded-lg bg-rose-500/15 border border-rose-400/35 text-xs text-rose-200 font-semibold">
              {error}
            </div>
          )}

          {activeRoom ? (
            /* Active Room Lobby */
            <div className="space-y-4">
              <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
                    Sala Ativa · Código de Convite
                  </div>
                  <div className="text-xl font-black text-white flex items-center gap-2 mt-0.5">
                    <span>{activeRoom.name}</span>
                    <span className="font-mono-num text-amber-300 bg-slate-950/80 border border-amber-400/40 px-2.5 py-0.5 rounded-md text-base">
                      {activeRoom.code}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyCode(activeRoom.code)}
                  className="px-3 py-2 rounded-lg bg-slate-900 border border-amber-400/40 text-xs font-bold text-amber-200 hover:bg-slate-800 flex items-center gap-1.5 cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copied ? 'Copiado!' : 'Copiar Código'}</span>
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                <div className="rounded-lg bg-slate-950/70 border border-white/10 p-2.5">
                  <div className="text-[10px] text-slate-400 uppercase">Vida Máxima</div>
                  <div className="font-black text-emerald-300 font-mono-num">{activeRoom.maxHp} HP</div>
                </div>
                <div className="rounded-lg bg-slate-950/70 border border-white/10 p-2.5">
                  <div className="text-[10px] text-slate-400 uppercase">Munição</div>
                  <div className="font-black text-sky-300">{activeRoom.infiniteAmmo ? 'INFINITA' : 'Normal'}</div>
                </div>
                <div className="rounded-lg bg-slate-950/70 border border-white/10 p-2.5">
                  <div className="text-[10px] text-slate-400 uppercase">Parede de Gelo</div>
                  <div className="font-black text-cyan-300">{activeRoom.infiniteGloo ? 'INFINITA' : 'Normal'}</div>
                </div>
                <div className="rounded-lg bg-slate-950/70 border border-white/10 p-2.5">
                  <div className="text-[10px] text-slate-400 uppercase">Regra de Tiro</div>
                  <div className="font-black text-amber-300">{activeRoom.headshotOnly ? 'SÓ CAPA' : 'Livre'}</div>
                </div>
              </div>

              <div className="rounded-xl bg-slate-950/70 border border-white/10 p-3.5">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-slate-200 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-amber-400" />
                    Jogadores na Sala ({activeRoom.players.length}/{activeRoom.maxPlayers})
                  </span>
                  <span className="text-[11px] text-slate-400 uppercase font-mono-num">
                    {activeRoom.gameFormat} · {activeRoom.mapId}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {activeRoom.players.map((pl) => (
                    <div
                      key={pl.id}
                      className="flex items-center justify-between px-3 py-2 rounded-lg bg-slate-900 border border-white/10 text-xs"
                    >
                      <span className="font-bold text-white flex items-center gap-1.5">
                        {pl.isHost && <Crown className="w-3.5 h-3.5 text-amber-400" />}
                        {pl.nick}
                      </span>
                      <span className="text-[10px] font-semibold text-emerald-400">PRONTO</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => void handleLeaveRoom()}
                  className="px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs font-bold text-slate-200 cursor-pointer"
                >
                  Sair da Sala
                </button>
                <button
                  type="button"
                  onClick={handleStart}
                  className="flex-1 px-5 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-sm flex items-center justify-center gap-2 shadow-lg shadow-amber-500/25 cursor-pointer"
                >
                  <Play className="w-4 h-4 fill-current" />
                  <span>INICIAR PARTIDA PERSONALIZADA</span>
                </button>
              </div>
            </div>
          ) : (
            <>
              {/* Tabs */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    onUiClick();
                    setTab('create');
                  }}
                  className={`py-2.5 rounded-xl border text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer ${
                    tab === 'create'
                      ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                      : 'bg-slate-950/70 border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  <Plus className="w-4 h-4" />
                  <span>CRIAR SALA CUSTOM</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onUiClick();
                    setTab('browse');
                    void fetchRooms();
                  }}
                  className={`py-2.5 rounded-xl border text-xs font-black flex items-center justify-center gap-1.5 cursor-pointer ${
                    tab === 'browse'
                      ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                      : 'bg-slate-950/70 border-white/10 text-slate-400 hover:text-white'
                  }`}
                >
                  <KeyRound className="w-4 h-4" />
                  <span>ENTRAR POR CÓDIGO ({rooms.length})</span>
                </button>
              </div>

              {tab === 'create' ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-300 mb-1">Nome da Sala</label>
                      <input
                        type="text"
                        value={roomName}
                        maxLength={32}
                        onChange={(e) => setRoomName(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-white/15 text-xs text-white focus:outline-none focus:border-amber-400"
                        placeholder="Ex: X1 dos Crias — Gel Infinito"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-bold text-slate-300 mb-1">
                        Senha (Opcional)
                      </label>
                      <input
                        type="text"
                        value={password}
                        maxLength={16}
                        onChange={(e) => setPassword(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg bg-slate-950 border border-white/15 text-xs text-white focus:outline-none focus:border-amber-400"
                        placeholder="Deixe vazio para sala pública"
                      />
                    </div>
                  </div>

                  {/* Format selector */}
                  <div>
                    <label className="block text-[11px] font-bold text-slate-300 mb-1.5">Formato da Partida</label>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {FORMAT_OPTIONS.map((opt) => (
                        <button
                          key={opt.id}
                          type="button"
                          onClick={() => handleFormatChange(opt.id)}
                          className={`p-2.5 rounded-lg border text-left cursor-pointer ${
                            format === opt.id
                              ? 'bg-amber-500/20 border-amber-400 text-white'
                              : 'bg-slate-950/70 border-white/10 text-slate-300 hover:border-white/25'
                          }`}
                        >
                          <div className="text-xs font-black">{opt.label}</div>
                          <div className="text-[10px] text-slate-400">{opt.desc}</div>
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Map & Max HP */}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-300 mb-1.5">Mapa</label>
                      <div className="grid grid-cols-2 gap-1.5">
                        {MAP_OPTIONS.filter((m) => (format === 'br' ? !m.forClash : m.forClash)).map((m) => (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => {
                              onUiClick();
                              setMapId(m.id);
                            }}
                            className={`px-2.5 py-2 rounded-lg border text-[11px] font-bold cursor-pointer ${
                              mapId === m.id
                                ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                                : 'bg-slate-950/70 border-white/10 text-slate-300'
                            }`}
                          >
                            {m.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-bold text-slate-300 mb-1.5">Vida Máxima (HP)</label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {([100, 200, 500] as const).map((hp) => (
                          <button
                            key={hp}
                            type="button"
                            onClick={() => {
                              onUiClick();
                              setMaxHp(hp);
                            }}
                            className={`py-2 rounded-lg border text-xs font-black font-mono-num cursor-pointer ${
                              maxHp === hp
                                ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                                : 'bg-slate-950/70 border-white/10 text-slate-300'
                            }`}
                          >
                            {hp} HP
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Custom toggles */}
                  <div className="grid grid-cols-2 gap-2">
                    {([
                      ['Munição Infinita', infiniteAmmo, setInfiniteAmmo, Flame],
                      ['Parede de Gelo Infinita', infiniteGloo, setInfiniteGloo, Shield],
                      ['Modo Só Capa (Headshot)', headshotOnly, setHeadshotOnly, Crosshair],
                      ['Ciclo Dinâmico Dia→Noite', dynamicDayNight, setDynamicDayNight, RefreshCw],
                    ] as const).map(([label, val, setter, Icon]) => (
                      <button
                        key={label}
                        type="button"
                        onClick={() => {
                          onUiClick();
                          setter(!val);
                        }}
                        className={`px-3 py-2.5 rounded-lg border flex items-center justify-between gap-2 text-xs font-bold cursor-pointer ${
                          val
                            ? 'bg-emerald-500/15 border-emerald-400/50 text-emerald-200'
                            : 'bg-slate-950/70 border-white/10 text-slate-400'
                        }`}
                      >
                        <span className="flex items-center gap-1.5">
                          <Icon className="w-3.5 h-3.5" />
                          <span>{label}</span>
                        </span>
                        <span className="text-[10px] font-black">{val ? 'ON' : 'OFF'}</span>
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void handleCreateRoom()}
                    className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 text-slate-950 font-black text-sm shadow-lg shadow-amber-500/20 cursor-pointer disabled:opacity-60"
                  >
                    {loading ? 'CRIANDO SALA...' : 'CRIAR SALA E GERAR CÓDIGO'}
                  </button>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      type="text"
                      value={joinCode}
                      maxLength={8}
                      onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                      placeholder="Código (ex: A4F92B)"
                      className="px-3 py-2.5 rounded-lg bg-slate-950 border border-white/15 text-xs font-mono-num uppercase text-white focus:outline-none focus:border-sky-400"
                    />
                    <input
                      type="text"
                      value={joinPassword}
                      maxLength={16}
                      onChange={(e) => setJoinPassword(e.target.value)}
                      placeholder="Senha (se houver)"
                      className="px-3 py-2.5 rounded-lg bg-slate-950 border border-white/15 text-xs text-white focus:outline-none focus:border-sky-400"
                    />
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => void handleJoinRoom()}
                      className="px-4 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-black text-xs cursor-pointer"
                    >
                      ENTRAR NA SALA
                    </button>
                  </div>

                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold text-slate-300">Salas Abertas Agora</span>
                      <button
                        type="button"
                        onClick={() => void fetchRooms()}
                        className="text-[11px] text-sky-300 hover:text-sky-200 flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        Atualizar
                      </button>
                    </div>
                    {rooms.length === 0 ? (
                      <div className="rounded-xl border border-white/10 bg-slate-950/60 p-6 text-center text-xs text-slate-400">
                        Nenhuma sala personalizada ativa no momento. Crie a primeira na aba ao lado!
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {rooms.map((r) => (
                          <div
                            key={r.code}
                            className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-xl bg-slate-950/80 border border-white/10"
                          >
                            <div className="min-w-0">
                              <div className="text-xs font-black text-white flex items-center gap-1.5">
                                {r.hasPassword && <Lock className="w-3 h-3 text-amber-400" />}
                                <span>{r.name}</span>
                                <span className="font-mono-num text-[10px] text-amber-300 bg-amber-500/15 px-1.5 py-0.5 rounded">
                                  #{r.code}
                                </span>
                              </div>
                              <div className="text-[10px] text-slate-400 mt-0.5">
                                Host: {r.hostNick} · {r.gameFormat.toUpperCase()} · {r.maxHp}HP
                                {r.infiniteGloo ? ' · Gel ∞' : ''}
                                {r.headshotOnly ? ' · Só Capa' : ''}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => void handleJoinRoom(r.code)}
                              className="px-3 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/40 text-sky-200 text-xs font-bold cursor-pointer"
                            >
                              Entrar ({r.players.length}/{r.maxPlayers})
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
