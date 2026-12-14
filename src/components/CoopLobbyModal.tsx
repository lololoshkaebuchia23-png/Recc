import React, { useEffect, useState } from 'react';
import { CoopLobbyState, MAX_COOP_PLAYERS } from '../game/coopTypes';
import { Difficulty, PLAYER_SKINS, PlayerSkinId } from '../game/types';

interface CoopLobbyModalProps {
  lobby: CoopLobbyState | null;
  localPlayerId: string | null;
  connectionStatus: 'disconnected' | 'connecting' | 'connected';
  errorMessage: string | null;
  initialRoomCode: string;
  initialName: string;
  selectedSkin: PlayerSkinId;
  defaultDifficulty: Difficulty;
  onSelectSkin: (skin: PlayerSkinId) => void;
  onCreateRoom: (name: string, difficulty: Difficulty) => void;
  onJoinRoom: (roomCode: string, name: string) => void;
  onSetDifficulty: (difficulty: Difficulty) => void;
  onStartMatch: () => void;
  onLeaveRoom: () => void;
  onClose: () => void;
}

export const CoopLobbyModal: React.FC<CoopLobbyModalProps> = ({
  lobby,
  localPlayerId,
  connectionStatus,
  errorMessage,
  initialRoomCode,
  initialName,
  selectedSkin,
  defaultDifficulty,
  onSelectSkin,
  onCreateRoom,
  onJoinRoom,
  onSetDifficulty,
  onStartMatch,
  onLeaveRoom,
  onClose,
}) => {
  const [name, setName] = useState(initialName);
  const [joinCode, setJoinCode] = useState(initialRoomCode);
  const [createDiff, setCreateDiff] = useState<Difficulty>(defaultDifficulty);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (initialRoomCode && !joinCode) {
      setJoinCode(initialRoomCode);
    }
  }, [initialRoomCode, joinCode]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  const isHost = Boolean(lobby && localPlayerId && lobby.hostId === localPlayerId);

  const handleCopyInvite = async () => {
    if (!lobby) return;
    const url = `${window.location.origin}${window.location.pathname}?room=${lobby.roomCode}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#050709]/62 p-5"
      role="dialog"
      aria-modal="true"
      aria-label="Онлайн-кооператив Корпус-4"
    >
      <div className="k4-frame-amber w-full max-w-2xl p-6 md:p-7">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#E5E2DC]/15 pb-4">
          <div>
            <div className="font-mono-tabular text-[11px] tracking-widest text-[#D4A43E]">
              РАДИОСВЯЗЬ · ОТРЯД ДО {MAX_COOP_PLAYERS} ИГРОКОВ
            </div>
            <h2 className="mt-1 font-display text-2xl tracking-wider text-[#F4F1EA]">
              ОНЛАЙН-КООПЕРАТИВ
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Закрыть кооператив"
            className="k4-btn-secondary flex h-9 w-9 items-center justify-center text-[#CFCBC2] cursor-pointer shrink-0"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4 fill-none stroke-current" strokeWidth="2" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" />
            </svg>
          </button>
        </div>

        {/* Error banner */}
        {errorMessage && (
          <div className="mt-4 border border-[#DC2626]/60 bg-[#3B1010]/70 px-3.5 py-2.5 text-xs text-[#FCA5A5]">
            {errorMessage}
          </div>
        )}

        {!lobby ? (
          <div className="mt-5 space-y-5">
            {/* Callsign input */}
            <div>
              <label htmlFor="coop-name" className="block text-xs font-medium tracking-wider text-[#D2CEC6]">
                Позывной инженера
              </label>
              <input
                id="coop-name"
                type="text"
                maxLength={18}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Например: Морозов"
                className="mt-1.5 w-full border border-[#E5E2DC]/20 bg-black/38 px-3.5 py-2.5 text-sm text-[#F5F2EB] placeholder-[#6F6C65] focus:border-[#D4A43E] focus:outline-none"
              />
            </div>

            {/* 4-Skin Operative Selector */}
            <div data-testid="coop-skin-selector">
              <div className="mb-1.5 flex items-center justify-between text-xs font-medium tracking-wider text-[#D2CEC6]">
                <span>Экипировка и модель персонажа</span>
                <span className="font-mono-tabular text-[10px] text-[#D4A43E]">4 СКИНА</span>
              </div>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {PLAYER_SKINS.map((sk) => {
                  const active = selectedSkin === sk.id;
                  return (
                    <button
                      key={sk.id}
                      type="button"
                      data-testid={`skin-opt-${sk.id}`}
                      onClick={() => onSelectSkin(sk.id)}
                      className={`border p-2.5 text-left transition-colors cursor-pointer ${
                        active
                          ? 'border-[#D4A43E] bg-[#1E231D]/55'
                          : 'border-[#E5E2DC]/15 bg-black/32 hover:border-[#E5E2DC]/40'
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="h-3.5 w-3.5 border border-white/20" style={{ backgroundColor: sk.suitColor }} />
                        <span className="h-3.5 w-3.5 border border-white/20" style={{ backgroundColor: sk.accentColor }} />
                        <span className="h-3.5 w-3.5 border border-white/20" style={{ backgroundColor: sk.helmetColor }} />
                      </div>
                      <div className="mt-1.5 truncate text-xs font-semibold text-[#F4F1EA]">
                        {sk.name}
                      </div>
                      <div className="truncate font-mono-tabular text-[10px] text-[#9A968E]">
                        {sk.role}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Two-column Create vs Join */}
            <div className="grid gap-4 md:grid-cols-2">
              {/* Create Room Card */}
              <div className="flex flex-col justify-between border border-[#E5E2DC]/15 bg-black/32 p-4">
                <div>
                  <div className="font-display text-sm font-semibold tracking-wider text-[#F4F1EA]">
                    СОЗДАТЬ КОМНАТУ
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#9A968E]">
                    Вы станете хостом, получите 4-значный код и ссылку для друзей.
                  </p>
                  <div className="mt-3 flex gap-1.5">
                    <button
                      type="button"
                      onClick={() => setCreateDiff('normal')}
                      className={`flex-1 border py-1.5 text-xs font-medium cursor-pointer ${
                        createDiff === 'normal'
                          ? 'border-[#D4A43E] bg-[#22282E]/60 text-[#F5F2EB]'
                          : 'border-[#E5E2DC]/15 bg-black/30 text-[#96928A]'
                      }`}
                    >
                      Обычный
                    </button>
                    <button
                      type="button"
                      onClick={() => setCreateDiff('nightmare')}
                      className={`flex-1 border py-1.5 text-xs font-medium cursor-pointer ${
                        createDiff === 'nightmare'
                          ? 'border-[#DC2626] bg-[#7F1D1D]/55 text-[#F5F2EB]'
                          : 'border-[#E5E2DC]/15 bg-black/30 text-[#96928A]'
                      }`}
                    >
                      Сложный
                    </button>
                  </div>
                  <div className="mt-2 font-mono-tabular text-[11px] text-[#9A968E]">
                    {createDiff === 'nightmare'
                      ? '8 предохр. · установка 10 с'
                      : '4 предохр. · установка 5 с'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onCreateRoom(name.trim() || 'Инженер', createDiff)}
                  className="k4-btn-primary mt-4 w-full px-4 py-2.5 font-display text-sm tracking-wider text-[#F7F4ED] cursor-pointer"
                >
                  СОЗДАТЬ КОМНАТУ
                </button>
              </div>

              {/* Join Room Card */}
              <div className="flex flex-col justify-between border border-[#E5E2DC]/15 bg-black/32 p-4">
                <div>
                  <div className="font-display text-sm tracking-wider text-[#F4F1EA]">
                    ВОЙТИ ПО КОДУ
                  </div>
                  <p className="mt-1 text-xs leading-relaxed text-[#9A968E]">
                    Введите 4-значный код комнаты от друга (до {MAX_COOP_PLAYERS} человек).
                  </p>
                  <label htmlFor="coop-code" className="sr-only">
                    Код комнаты
                  </label>
                  <input
                    id="coop-code"
                    type="text"
                    maxLength={6}
                    value={joinCode}
                    onChange={(e) => setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
                    placeholder="КОД · K4X9"
                    className="mt-3 w-full border border-[#E5E2DC]/25 bg-black/40 px-3 py-2 text-center font-mono-tabular text-base font-bold tracking-[0.18em] text-[#F5C451] placeholder-[#6B6860] focus:border-[#D4A43E] focus:outline-none"
                  />
                </div>
                <button
                  type="button"
                  disabled={joinCode.trim().length < 4}
                  onClick={() => onJoinRoom(joinCode.trim(), name.trim() || 'Инженер')}
                  className="k4-btn-secondary mt-4 w-full border-[#D4A43E]/60 px-4 py-2.5 font-display text-sm tracking-wider text-[#F4F1EA] disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                >
                  ПОДКЛЮЧИТЬСЯ
                </button>
              </div>
            </div>
          </div>
        ) : (
          <div className="mt-5">
            {/* Room Code + Copy Invite Link Bar */}
            <div className="flex flex-wrap items-center justify-between gap-3 border border-[#D4A43E]/40 bg-black/38 px-4 py-3.5">
              <div>
                <div className="font-mono-tabular text-[11px] tracking-widest text-[#9A968E]">
                  КОД КОМНАТЫ · ПЕРЕДАЙТЕ ДРУЗЬЯМ
                </div>
                <div
                  data-testid="coop-room-code"
                  className="mt-0.5 font-mono-tabular text-2xl font-bold tracking-[0.28em] text-[#F5C451]"
                >
                  {lobby.roomCode}
                </div>
              </div>
              <button
                type="button"
                onClick={handleCopyInvite}
                className="border border-[#E5E2DC]/25 bg-black/40 px-3.5 py-2 text-xs font-medium text-[#E5E2DC] transition-colors hover:border-[#D4A43E] hover:text-[#F5F2EB] cursor-pointer whitespace-nowrap"
              >
                {copied ? 'Ссылка скопирована' : 'Скопировать ссылку'}
              </button>
            </div>

            {/* Squad Roster (4 Slots) */}
            <div className="mt-4">
              <div className="mb-2 flex items-center justify-between font-mono-tabular text-xs text-[#9E9A92]">
                <span>СОСТАВ ОТРЯДА</span>
                <span>
                  {lobby.members.length} / {MAX_COOP_PLAYERS} ИГРОКОВ
                </span>
              </div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {Array.from({ length: MAX_COOP_PLAYERS }).map((_, idx) => {
                  const member = lobby.members.find((m) => m.slot === idx);
                  if (!member) {
                    return (
                      <div
                        key={idx}
                        className="flex items-center justify-between border border-dashed border-[#E5E2DC]/15 bg-black/28 px-3.5 py-3 text-xs text-[#6B6860]"
                      >
                        <span>Слот #{idx + 1} · Ожидание игрока...</span>
                      </div>
                    );
                  }
                  const isMe = member.id === localPlayerId;
                  const skDef = PLAYER_SKINS.find((s) => s.id === member.skin) ?? PLAYER_SKINS[0];
                  return (
                    <div
                      key={member.id}
                      className="flex items-center justify-between border border-[#E5E2DC]/20 bg-black/35 px-3.5 py-2.5"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="h-3 w-3 shrink-0"
                          style={{ backgroundColor: member.color }}
                          aria-hidden="true"
                        />
                        <div className="min-w-0">
                          <div className="truncate text-sm font-medium text-[#F5F2EB]">
                            {member.name}
                            {isMe ? ' (Вы)' : ''}
                          </div>
                          <div className="truncate font-mono-tabular text-[10px] text-[#8FA998]">
                            {skDef.name}
                          </div>
                        </div>
                      </div>
                      {member.isHost && (
                        <span className="border border-[#D4A43E]/60 px-1.5 py-0.5 font-mono-tabular text-[10px] font-semibold text-[#F5C451] shrink-0">
                          ХОСТ
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>

              {/* Live In-Lobby Skin Switcher */}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#E5E2DC]/10 pt-3">
                <span className="font-mono-tabular text-[11px] text-[#9E9A92]">ВАШ СКИН:</span>
                <div className="flex flex-wrap gap-1.5">
                  {PLAYER_SKINS.map((sk) => (
                    <button
                      key={sk.id}
                      type="button"
                      onClick={() => onSelectSkin(sk.id)}
                      className={`border px-2.5 py-1 text-[11px] font-medium cursor-pointer ${
                        selectedSkin === sk.id
                          ? 'border-[#D4A43E] bg-[#242820]/60 text-[#F5C451]'
                          : 'border-[#E5E2DC]/15 bg-black/32 text-[#9A968E] hover:text-[#E5E2DC]'
                      }`}
                    >
                      {sk.name}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Difficulty selector (Host editable, Guests read-only) */}
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-y border-[#E5E2DC]/12 py-3">
              <div>
                <div className="text-xs font-medium tracking-wider text-[#B8B4AC]">
                  Режим сложности
                </div>
                <div className="mt-0.5 font-mono-tabular text-[11px] text-[#8E8A82]">
                  {lobby.difficulty === 'nightmare'
                    ? '8 предохранителей · установка 10 сек'
                    : '4 предохранителя · установка 5 сек'}
                </div>
              </div>
              {isHost ? (
                <div className="inline-flex border border-[#E5E2DC]/20 bg-black/32 p-0.5">
                  <button
                    type="button"
                    onClick={() => onSetDifficulty('normal')}
                    className={`px-3 py-1 text-xs font-medium cursor-pointer ${
                      lobby.difficulty === 'normal'
                        ? 'bg-[#262D33]/75 text-[#F5F2EB]'
                        : 'text-[#8E8A82]'
                    }`}
                  >
                    Обычный
                  </button>
                  <button
                    type="button"
                    onClick={() => onSetDifficulty('nightmare')}
                    className={`px-3 py-1 text-xs font-medium cursor-pointer ${
                      lobby.difficulty === 'nightmare'
                        ? 'bg-[#7F1D1D]/70 text-[#F5F2EB]'
                        : 'text-[#8E8A82]'
                    }`}
                  >
                    Сложный (Кошмар)
                  </button>
                </div>
              ) : (
                <span className="font-mono-tabular text-xs font-semibold text-[#D4A43E]">
                  {lobby.difficulty === 'nightmare' ? 'СЛОЖНЫЙ (КОШМАР)' : 'ОБЫЧНЫЙ'}
                </span>
              )}
            </div>

            {/* Lobby Actions */}
            <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={onLeaveRoom}
                className="border border-[#E5E2DC]/20 bg-black/32 px-4 py-2.5 text-xs font-medium text-[#B8B4AC] transition-colors hover:border-[#DC2626]/70 hover:text-[#FCA5A5] cursor-pointer whitespace-nowrap"
              >
                Покинуть комнату
              </button>

              {isHost ? (
                <button
                  type="button"
                  data-coop-start="true"
                  disabled={connectionStatus !== 'connected'}
                  onClick={onStartMatch}
                  className="k4-btn-primary flex-1 px-6 py-2.5 font-display text-base tracking-wider text-[#F7F4ED] disabled:opacity-50 cursor-pointer whitespace-nowrap"
                >
                  НАЧАТЬ СМЕНУ ({lobby.members.length}/{MAX_COOP_PLAYERS})
                </button>
              ) : (
                <div className="flex-1 border border-[#E5E2DC]/15 bg-black/32 px-4 py-2.5 text-center font-mono-tabular text-xs text-[#9E9A92]">
                  Ожидание запуска смены хостом...
                </div>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
