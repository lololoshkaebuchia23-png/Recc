import React from 'react';
import { FieldNoteContent } from '../game/types';
import photoDispatch from '../assets/images/note_photo_dispatch_1796814226149.jpg';
import photoEcho42 from '../assets/images/note_photo_echo42_1796814224419.jpg';
import photoReactorSafe from '../assets/images/note_photo_reactor_safe_1796814226560.jpg';
import photoMedbay from '../assets/images/note_photo_medbay_1796814225905.jpg';
import photoCollector from '../assets/images/note_photo_collector_1796814226387.jpg';

interface NoteModalProps {
  note: FieldNoteContent;
  onClose: () => void;
}

interface NoteVisualTheme {
  id: string;
  docClass: string;
  headerBanner: string;
  classification: string;
  stampText: string;
  stampClass: string;
  articleBorder: string;
  articleBg: string;
  overlayBg: string;
  headerBg: string;
  textColor: string;
  subTextColor: string;
  accentColor: string;
  bodyFontClass: string;
  perforated?: boolean;
  medCross?: boolean;
  photoSrc: string;
  photoCaption: string;
}

function getNoteVisualTheme(note: FieldNoteContent): NoteVisualTheme {
  switch (note.id) {
    case 'note_2':
      // Project «ЭХО-42» scientific report excerpt — cold pale blue-grey archival millimetre dossier
      return {
        id: note.id,
        docClass: 'НАУЧНО-ИССЛЕДОВАТЕЛЬСКИЙ ОТЧЁТ · ЛАБ. БЛОК',
        headerBanner: `ПРОЕКТ «ЭХО-42» · ЛИСТ ДАННЫХ №${note.number}`,
        classification: 'ДЛЯ СЛУЖЕБНОГО ПОЛЬЗОВАНИЯ',
        stampText: 'ПРОЕКТ ЭХО-42',
        stampClass: 'border-[#1E3A5F] text-[#1E3A5F] rotate-1',
        articleBorder: 'border-2 border-[#3C5066]/85',
        articleBg: 'linear-gradient(160deg, #DDE6EC 0%, #CBD7E0 62%, #B5C4D0 100%)',
        overlayBg:
          'linear-gradient(0deg, rgba(46, 82, 112, 0.11) 1px, transparent 1px), linear-gradient(90deg, rgba(46, 82, 112, 0.11) 1px, transparent 1px)',
        headerBg: 'border-b-2 border-[#3A4D61]/40 bg-[#B9C9D6]/80',
        textColor: 'text-[#121D29]',
        subTextColor: 'text-[#314559]',
        accentColor: 'text-[#1E3A5F]',
        bodyFontClass: 'font-sans',
        photoSrc: photoEcho42,
        photoCaption: 'ФОТО №02 · ИЗМЕРИТЕЛЬНЫЙ БЛОК «ЭХО-42» · АРХИВ 1989',
      };
    case 'note_3':
      // Technician access note — ochre technical grid field pad with grease smudge
      return {
        id: note.id,
        docClass: 'ТЕХНИЧЕСКИЙ ЗАПИСНОЙ ЛИСТ · БРИГАДА ЭЛЕКТРОСЕТИ',
        headerBanner: `СМЕНА ЭЛЕКТРОТЕХНИКА · ЗАПИСЬ №${note.number}`,
        classification: 'СРОЧНО · ИНЖЕНЕРНЫЙ УЧАСТОК',
        stampText: 'ДОСТУП',
        stampClass: 'border-[#8C3B14] text-[#8C3B14] -rotate-3',
        articleBorder: 'border-2 border-[#7C6334]/85',
        articleBg: 'radial-gradient(ellipse at 25% 20%, #EFE2B8 0%, #DFCA8F 58%, #C7AE6E 100%)',
        overlayBg:
          'radial-gradient(circle at 88% 18%, rgba(56, 38, 18, 0.28) 0%, rgba(56, 38, 18, 0) 28%), linear-gradient(0deg, rgba(78, 62, 24, 0.12) 1px, transparent 1px), linear-gradient(90deg, rgba(78, 62, 24, 0.12) 1px, transparent 1px)',
        headerBg: 'border-b-2 border-[#685024]/40 bg-[#D1B979]/80',
        textColor: 'text-[#211A0E]',
        subTextColor: 'text-[#4F3F20]',
        accentColor: 'text-[#7C2D12]',
        bodyFontClass: 'font-mono-tabular text-[15.5px] md:text-[16.5px]',
        photoSrc: photoReactorSafe,
        photoCaption: 'ФОТО №03 · ЩИТ УПРАВЛЕНИЯ И РЕЗЕРВНЫЙ СЕЙФ · ЭТАЖ 2',
      };
    case 'note_4':
      // Medbay clinical patient/staff chart — pale clinical ivory card with red cross emblem & iodine stain
      return {
        id: note.id,
        docClass: 'МЕДИЦИНСКАЯ КАРТА НАБЛЮДЕНИЯ · МЕДОТСЕК',
        headerBanner: `МЕДПУНКТ «КОРПУС-4» · ЖУРНАЛ №${note.number}`,
        classification: 'КАРАНТИННЫЙ РЕЖИМ',
        stampText: 'ИЗОЛЯЦИЯ',
        stampClass: 'border-[#991B1B] text-[#991B1B] -rotate-2',
        articleBorder: 'border-2 border-[#7A5E58]/80',
        articleBg: 'radial-gradient(ellipse at 30% 15%, #F2ECE6 0%, #E6DDD4 60%, #D1C4B8 100%)',
        overlayBg:
          'radial-gradient(circle at 82% 85%, rgba(118, 22, 18, 0.25) 0%, rgba(118, 22, 18, 0) 34%), repeating-linear-gradient(0deg, rgba(130, 56, 56, 0.09) 0px, rgba(130, 56, 56, 0.09) 1px, transparent 1px, transparent 30px)',
        headerBg: 'border-b-2 border-[#7F1D1D]/35 bg-[#DDD1C6]/85',
        textColor: 'text-[#1F1716]',
        subTextColor: 'text-[#523F3C]',
        accentColor: 'text-[#991B1B]',
        bodyFontClass: 'font-sans',
        medCross: true,
        photoSrc: photoMedbay,
        photoCaption: 'ФОТО №04 · МЕДИЦИНСКИЙ ИЗОЛЯТОР М-2 · КАРАНТИН',
      };
    case 'note_5':
      // Collector damp singed scrap — dark-edged weathered slate-ochre industrial paper
      return {
        id: note.id,
        docClass: 'ОБРЫВОК РАБОЧЕГО РАПОРТА · КОЛЛЕКТОР',
        headerBanner: `СЕКТОР СБРОСА · ФРАГМЕНТ №${note.number}`,
        classification: 'ПОВРЕЖДЕНО ВЛАГОЙ',
        stampText: 'ТРЕВОГА 42ГЦ',
        stampClass: 'border-[#7C2D12] text-[#7C2D12] rotate-2',
        articleBorder: 'border-2 border-[#594E41]/90',
        articleBg: 'radial-gradient(ellipse at 48% 45%, #CFC6B4 0%, #B4A893 64%, #8E816D 100%)',
        overlayBg:
          'radial-gradient(circle at 16% 24%, rgba(28, 24, 18, 0.34) 0%, rgba(28, 24, 18, 0) 34%), radial-gradient(circle at 84% 78%, rgba(24, 34, 32, 0.30) 0%, rgba(24, 34, 32, 0) 36%)',
        headerBg: 'border-b-2 border-[#3C352B]/45 bg-[#A89C86]/85',
        textColor: 'text-[#171410]',
        subTextColor: 'text-[#3D362B]',
        accentColor: 'text-[#6B1D1D]',
        bodyFontClass: 'font-sans',
        photoSrc: photoCollector,
        photoCaption: 'ФОТО №05 · ДРЕНАЖНЫЙ КОЛЛЕКТОР К-4 · АВАРИЙНЫЙ ЛЮК',
      };
    case 'note_6':
      // Telemetry log torn perforated sheet — pale phosphor-mint/striped teleprinter fanfold paper
      return {
        id: note.id,
        docClass: 'АЦПУ ТЕЛЕМЕТРИИ · ЛЕНТА РЕГИСТРАЦИИ',
        headerBanner: `ТЕЛЕМЕТРИЯ РЕАКТОРА · РАСПЕЧАТКА №${note.number}`,
        classification: 'АВТОЗАПИСЬ · ЛЕНТА',
        stampText: 'СИГНАЛ 42 ГЦ',
        stampClass: 'border-[#165B38] text-[#165B38] -rotate-1',
        articleBorder: 'border-2 border-[#4B6B58]/85',
        articleBg: 'linear-gradient(180deg, #E2EDE3 0%, #D2E1D4 100%)',
        overlayBg:
          'repeating-linear-gradient(180deg, rgba(38, 92, 58, 0.08) 0px, rgba(38, 92, 58, 0.08) 26px, transparent 26px, transparent 52px)',
        headerBg: 'border-b-2 border-[#2E523C]/40 bg-[#C2D6C5]/85',
        textColor: 'text-[#102016]',
        subTextColor: 'text-[#2C4A38]',
        accentColor: 'text-[#165B38]',
        bodyFontClass: 'font-mono-tabular text-[15.5px] md:text-[16.5px]',
        perforated: true,
        photoSrc: photoReactorSafe,
        photoCaption: 'ФОТО №06 · ТЕЛЕМЕТРИЧЕСКИЙ ПОСТ РЕАКТОРНОЙ · АЦПУ',
      };
    case 'note_1':
    default:
      // Dispatch shift memo — official aged cream shift logbook page with red secrecy stamp
      return {
        id: note.id,
        docClass: 'ОПЕРАТИВНЫЙ ЖУРНАЛ СМЕНЫ',
        headerBanner: `ОБЪЕКТ «КОРПУС-4» · АРХИВ СМЕНЫ №${note.number}`,
        classification: 'ВРЕМЯ ОСТАНОВЛЕНО',
        stampText: 'СОВ. СЕКРЕТНО',
        stampClass: 'border-[#8B1A1A] text-[#8B1A1A] -rotate-2',
        articleBorder: 'border-2 border-[#6B5F4B]/80',
        articleBg: 'radial-gradient(ellipse at 22% 18%, #E4D8BE 0%, #D4C5A6 56%, #BFA984 100%)',
        overlayBg:
          'radial-gradient(circle at 86% 84%, rgba(92, 24, 18, 0.34) 0%, rgba(92, 24, 18, 0) 36%), radial-gradient(circle at 12% 74%, rgba(68, 52, 30, 0.28) 0%, rgba(68, 52, 30, 0) 32%), repeating-linear-gradient(0deg, rgba(44, 38, 30, 0.08) 0px, rgba(44, 38, 30, 0.08) 1px, transparent 1px, transparent 32px)',
        headerBg: 'border-b-2 border-[#3E3529]/35 bg-[#C8B797]/75',
        textColor: 'text-[#1A1815]',
        subTextColor: 'text-[#4A4136]',
        accentColor: 'text-[#7F1D1D]',
        bodyFontClass: 'font-sans',
        photoSrc: photoDispatch,
        photoCaption: 'ФОТО №01 · ЦЕНТРАЛЬНАЯ ДИСПЕТЧЕРСКАЯ СМЕНЫ · ЭЛТ-ПОСТ',
      };
  }
}

export const NoteModal: React.FC<NoteModalProps> = ({ note, onClose }) => {
  const theme = getNoteVisualTheme(note);
  const bgSize = note.id === 'note_2' || note.id === 'note_3' ? '24px 24px' : undefined;

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#040608]/72 p-4 md:p-8"
      role="dialog"
      aria-modal="true"
      aria-label={`Журнал смены №${note.number}`}
      data-testid="note-modal"
      data-note-id={note.id}
    >
      <article
        className={`relative flex max-h-[90vh] w-full max-w-3xl flex-col overflow-hidden ${theme.articleBorder} ${theme.textColor} shadow-[0_30px_90px_rgba(0,0,0,0.92)]`}
        style={{ background: theme.articleBg }}
      >
        {/* Document-specific texture, grid, water/iodine stains */}
        <div
          className="pointer-events-none absolute inset-0 opacity-60"
          style={{
            backgroundImage: theme.overlayBg,
            backgroundSize: bgSize,
          }}
          aria-hidden="true"
        />

        {/* Fanfold perforated sprocket tracks on left/right edges for telemetry printout */}
        {theme.perforated && (
          <>
            <div
              className="pointer-events-none absolute inset-y-0 left-1.5 z-10 w-3 border-r border-dashed border-[#2E523C]/35"
              style={{
                backgroundImage:
                  'radial-gradient(circle, rgba(22,36,28,0.45) 2.5px, transparent 3px)',
                backgroundSize: '12px 22px',
                backgroundRepeat: 'repeat-y',
              }}
              aria-hidden="true"
            />
            <div
              className="pointer-events-none absolute inset-y-0 right-1.5 z-10 w-3 border-l border-dashed border-[#2E523C]/35"
              style={{
                backgroundImage:
                  'radial-gradient(circle, rgba(22,36,28,0.45) 2.5px, transparent 3px)',
                backgroundSize: '12px 22px',
                backgroundRepeat: 'repeat-y',
              }}
              aria-hidden="true"
            />
          </>
        )}

        {/* Top steel/archival binder strip */}
        <div
          className={`relative z-10 flex flex-wrap items-center justify-between gap-3 px-7 py-3.5 md:px-10 ${theme.headerBg}`}
        >
          <div className="flex items-center gap-2.5">
            {theme.medCross && (
              <svg viewBox="0 0 20 20" className="h-5 w-5 shrink-0 fill-[#991B1B]" aria-hidden="true">
                <rect x="7.5" y="2" width="5" height="16" rx="0.6" />
                <rect x="2" y="7.5" width="16" height="5" rx="0.6" />
              </svg>
            )}
            <div className={`font-mono-tabular text-xs font-semibold tracking-widest ${theme.subTextColor}`}>
              {theme.headerBanner}
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span className="border border-current/35 bg-black/5 px-2.5 py-0.5 font-mono-tabular text-[11px] font-semibold tracking-wider opacity-85">
              {theme.classification}
            </span>
            <span
              className={`border-2 px-2.5 py-0.5 font-mono-tabular text-xs font-bold tracking-widest ${theme.stampClass}`}
            >
              {theme.stampText}
            </span>
          </div>
        </div>

        {/* Scrollable paper document body */}
        <div className="relative z-10 overflow-y-auto px-8 py-6 md:px-12 md:py-8">
          <div className="border-b-2 border-current/20 pb-4">
            <div className="flex flex-wrap items-center justify-between gap-2 font-mono-tabular text-xs font-semibold tracking-widest uppercase">
              <span className={theme.accentColor}>СЕКТОР: {note.sectorName}</span>
              <span className={`text-[11px] opacity-80 ${theme.subTextColor}`}>{theme.docClass}</span>
            </div>
            <h2 className="mt-1.5 font-display text-3xl font-bold tracking-wide md:text-4xl">
              {note.title}
            </h2>
            <div className={`mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 font-mono-tabular text-xs font-medium md:text-sm ${theme.subTextColor}`}>
              <span>{note.date}</span>
              <span aria-hidden="true">·</span>
              <span>{note.author}</span>
            </div>
          </div>

          <div className="mt-5 border border-current/25 bg-black/15 p-2.5">
            <div className="overflow-hidden border border-current/20 bg-[#0A0C0E]">
              <img
                src={theme.photoSrc}
                alt={theme.photoCaption}
                className="h-44 w-full object-cover md:h-52"
              />
            </div>
            <div className={`mt-1.5 flex items-center justify-between font-mono-tabular text-[10px] tracking-wider ${theme.subTextColor}`}>
              <span>{theme.photoCaption}</span>
              <span>35ММ · КОПИЯ В ДЕЛЕ</span>
            </div>
          </div>

          <div className={`mt-6 space-y-5 text-[17px] leading-[1.72] md:text-[18px] ${theme.bodyFontClass}`}>
            {note.body.map((p, idx) => (
              <p key={idx} className="indent-6 first:indent-0">
                {p}
              </p>
            ))}
          </div>

          {/* Faint archival footer stamp */}
          <div className="mt-8 flex items-center justify-between border-t border-current/20 pt-5">
            <div className={`font-mono-tabular text-xs ${theme.subTextColor}`}>
              ЭКЗ. №1 · ВЫНОС ЗА ПРЕДЕЛЫ ШЛЮЗА ЗАПРЕЩЁН
            </div>
            <button
              type="button"
              onClick={onClose}
              className="border-2 border-[#1A1815] bg-[#1A1815] px-6 py-2.5 font-display text-sm font-semibold tracking-wider text-[#EFE7D6] transition-colors hover:bg-[#352F28] cursor-pointer whitespace-nowrap"
            >
              УБРАТЬ ДОКУМЕНТ [E / ESC]
            </button>
          </div>
        </div>
      </article>
    </div>
  );
};
