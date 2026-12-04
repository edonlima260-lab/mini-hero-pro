import React, { useCallback, useEffect, useState } from 'react';
import {
  Check,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  Gamepad2,
  Link2,
  RefreshCw,
  Send,
  Share,
  Shield,
  Smartphone,
  Sparkles,
  X,
} from 'lucide-react';
import squadSplashImg from '../assets/images/loadscreen_island_drop_1794673141719.jpg';
import cinematicJetImg from '../assets/images/cinematic_jet_strike_1794674811008.jpg';
import cinematicFirefightImg from '../assets/images/cinematic_firefight_action_1794674811540.jpg';
import loadscreenArsenalImg from '../assets/images/loadscreen_realistic_arsenal_1794673575133.jpg';
import loadscreenIslandImg from '../assets/images/loadscreen_island_drop_1794673141719.jpg';
import loadscreenAirdropImg from '../assets/images/loadscreen_airdrop_supply_1794673143054.jpg';
import gameLogoImg from '../assets/images/game_logo_emblem_1794673572645.jpg';
import { APP_VERSION, getPublicSiteUrl } from '../game/constants';
import { usePWAInstall } from '../hooks/usePWAInstall';
import { AnimatedGameLogo } from './AnimatedGameLogo';
import { isClientVersionOutdated } from './UpdateBanner';
import { triggerArchiveDownload } from '../utils/downloadArchive';

interface BetaInfoResponse {
  ok: boolean;
  version: string;
  buildCode: number;
  buildId?: string;
  releaseDate: string;
  onlinePlayers: number;
  registeredTesters: number;
  feedbackCount: number;
  android: {
    packageId: string;
    minOs: string;
    sizeMb: number;
    sha256: string;
    targetFps: number;
  };
  ios: {
    bundleId: string;
    minOs: string;
    sizeMb: number;
    targetFps: number;
  };
  recentFeedback?: {
    id: string;
    nick: string;
    platform: 'android' | 'ios' | 'web';
    category: string;
    message: string;
    createdAt: string;
  }[];
}

interface BetaSitePageProps {
  playerName: string;
  onlinePlayersCount: number;
  engineReady: boolean;
  initialGuide?: 'android' | 'ios' | null;
  serverAppVersion?: string | null;
  autoUpdatingLabel?: string | null;
  onPlayWeb: () => void;
  onForceUpdate?: () => void;
}

const FEATURES_LIST = [
  {
    num: '01',
    title: 'Postura Militar EUA com Duas Mãos na Arma & Animações de Guerra',
    detail:
      'IK analítico 3D trava as duas mãos no fuzil (mão direita no punho e mão esquerda no guarda-mão) com postura Low-Ready, High-Ready, varredura tática, corrida militar e inspeção de câmara no Lobby e em combate.',
    span: 'lg:col-span-2',
    img: loadscreenArsenalImg,
    alt: 'Arsenal tático com postura militar EUA e duas mãos na arma no Mini Hero Pro',
  },
  {
    num: '02',
    title: 'Skins do Exército Americano & Trajes Ghillie Completos 3D',
    detail:
      'Novas skins US Army Ranger (Multicam OCP + NVG 4 lentes + Bandeira EUA), US Delta Force SOCOM, US Marine Desert e Snipers Ghillie Completos (Floresta e Deserto) da cabeça às botas.',
    span: 'lg:col-span-1',
    img: loadscreenIslandImg,
    alt: 'Soldados do Exército EUA e Snipers Ghillie no mapa Bermuda',
  },
  {
    num: '03',
    title: 'IA Tática de Bots com Loot Total & Balística Anti-Parede',
    detail:
      'Bots exploram casas, coletam armas, coletes, kits médicos e caixas de drop pelo mapa inteiro, flanqueiam oponentes com linha de visão real e tiros 100% bloqueados por paredes e tetos.',
    span: 'lg:col-span-1',
    img: cinematicFirefightImg,
    alt: 'Combate tático com bots inteligentes e balística precisa',
  },
  {
    num: '04',
    title: 'Miras Térmicas IR 4x/8x, Zumbis 3D & Atualização Automática',
    detail:
      'Miras térmicas infravermelho 4x e 8x, montanhas, cachoeiras, zumbis 3D, skins animadas Fogo/Gelo/Diamante/Dragão e sincronização automática em tempo real no site e no jogo em 120 FPS.',
    span: 'lg:col-span-2',
    img: cinematicJetImg,
    alt: 'Sobrevoo cinematográfico em 60 FPS no Mini Hero Pro',
  },
];

const HERO_SHOWCASE = [
  { name: 'US Army Ranger', role: 'Exército EUA · Multicam OCP, NVG 4 Lentes & Bandeira EUA', region: 'Base Aérea' },
  { name: 'Sniper Ghillie Floresta', role: 'Ghillie Completo 3D EUA · Camuflagem Total da Cabeça às Botas', region: 'Floresta' },
  { name: 'US Delta Force', role: 'Forças Especiais SOCOM · +55 Blindagem & Óculos Panorâmicos', region: 'Factory' },
  { name: 'US Marine Desert', role: 'Fuzileiros Navais EUA · Camuflagem Marpat & Colete Coyote', region: 'Shipyard' },
  { name: 'Sniper Ghillie Deserto', role: 'Ghillie Árido Completo 3D · +12% Vel & Regeneração', region: 'Peak' },
  { name: 'Coelha Cyber', role: 'Mobilidade +6% · Visor Neon & Escudo Inicial', region: 'Peak' },
  { name: 'Titã Mech', role: 'Blindagem Pesada · Armadura de Combate 3D', region: 'Factory' },
  { name: 'Jenny Comandante', role: 'Comando Tático · Duas Mãos na Arma IK', region: 'Observatory' },
  { name: 'Jenny Corsária', role: 'Ataque Duplo · Postura Militar EUA', region: 'Mill' },
  { name: 'Agente Terno Branco', role: 'Operações Especiais · Precisão Cirúrgica', region: 'Katulistiwa' },
];

export const BetaSitePage: React.FC<BetaSitePageProps> = ({
  playerName,
  onlinePlayersCount,
  engineReady,
  initialGuide = null,
  serverAppVersion = null,
  autoUpdatingLabel = null,
  onPlayWeb,
  onForceUpdate,
}) => {
  const { isInstallable, isInstalled, isIOS, isAndroid, install } = usePWAInstall();

  const [betaInfo, setBetaInfo] = useState<BetaInfoResponse | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [logoFailed, setLogoFailed] = useState(false);
  const [failedFeatureNums, setFailedFeatureNums] = useState<Record<string, boolean>>({});
  const [activeGuide, setActiveGuide] = useState<'android' | 'ios' | null>(initialGuide);
  const [installFeedback, setInstallFeedback] = useState<string | null>(null);
  const [copiedSiteLink, setCopiedSiteLink] = useState<'site' | 'play' | null>(null);
  const [downloadingArchive, setDownloadingArchive] = useState<'unity' | 'completo' | null>(null);

  // Beta registration form state
  const [regEmail, setRegEmail] = useState('');
  const [regNick, setRegNick] = useState(playerName || '');
  const [regPlatform, setRegPlatform] = useState<'android' | 'ios'>(isIOS ? 'ios' : 'android');
  const [regDevice, setRegDevice] = useState('');
  const [regBusy, setRegBusy] = useState(false);
  const [regError, setRegError] = useState<string | null>(null);
  const [regSuccess, setRegSuccess] = useState<{ code: string; message: string; platform: string } | null>(null);

  // Beta feedback form state
  const [fbCategory, setFbCategory] = useState<'fps' | 'controles' | 'mapa' | 'rede'>('fps');
  const [fbPlatform, setFbPlatform] = useState<'android' | 'ios' | 'web'>(
    isIOS ? 'ios' : isAndroid ? 'android' : 'web',
  );
  const [fbMessage, setFbMessage] = useState('');
  const [fbBusy, setFbBusy] = useState(false);
  const [fbStatus, setFbStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const loadBetaInfo = useCallback(async () => {
    try {
      const res = await fetch(`/api/beta/info?_t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as BetaInfoResponse;
      if (data?.ok) setBetaInfo(data);
    } catch {
      // ignore offline transient
    }
  }, []);

  useEffect(() => {
    void loadBetaInfo();
    const poll = window.setInterval(() => {
      if (document.visibilityState !== 'hidden') {
        void loadBetaInfo();
      }
    }, 12_000);
    const onVisible = () => {
      if (document.visibilityState !== 'hidden') {
        void loadBetaInfo();
      }
    };
    window.addEventListener('focus', onVisible);
    window.addEventListener('pageshow', onVisible);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(poll);
      window.removeEventListener('focus', onVisible);
      window.removeEventListener('pageshow', onVisible);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [loadBetaInfo]);

  const handleAndroidDownload = async () => {
    setInstallFeedback(null);
    if (isInstallable) {
      const accepted = await install();
      if (accepted) {
        setInstallFeedback('Mini Hero Pro Beta instalado na tela inicial do Android.');
        return;
      }
    }
    setActiveGuide('android');
  };

  const handleIosDownload = () => {
    setInstallFeedback(null);
    setActiveGuide('ios');
  };

  const liveVersionTag = betaInfo?.buildId
    ? `${serverAppVersion || betaInfo.version || APP_VERSION}-${betaInfo.buildId.slice(0, 6)}`
    : serverAppVersion || betaInfo?.version || APP_VERSION;
  const officialSiteUrl = `${getPublicSiteUrl()}?_v=${encodeURIComponent(liveVersionTag)}`;
  const directPlayUrl = `${getPublicSiteUrl('jogar')}?_v=${encodeURIComponent(liveVersionTag)}`;

  const handleCopyOfficialLink = async (kind: 'site' | 'play') => {
    const url = kind === 'play' ? directPlayUrl : officialSiteUrl;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const input = document.createElement('input');
      input.value = url;
      document.body.appendChild(input);
      input.select();
      document.execCommand('copy');
      document.body.removeChild(input);
    }
    setCopiedSiteLink(kind);
    window.setTimeout(() => setCopiedSiteLink((cur) => (cur === kind ? null : cur)), 2400);
  };

  const handleShareOfficialSite = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: `Mini Hero Pro ${APP_VERSION} — Battle Royale 3D HDRP`,
          text: 'Jogue agora no iPhone, Android ou PC! Heróis 3D nível 2026, Armas Evolutivas Nv.7 e novo mapa Bermuda sem piscadas.',
          url: directPlayUrl,
        });
        return;
      } catch {
        // user cancelled or unsupported — fall back to copy
      }
    }
    await handleCopyOfficialLink('play');
  };

  const handleSiteForceRefresh = () => {
    if (onForceUpdate) {
      onForceUpdate();
      return;
    }
    try {
      const url = new URL(window.location.href);
      url.pathname = '/';
      url.searchParams.set('_v', String(Date.now()));
      window.location.replace(url.toString());
    } catch {
      window.location.replace('/');
    }
  };

  const triggerDownloadFile = (url: string, filename: string) => {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRegError(null);
    setRegSuccess(null);
    const email = regEmail.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setRegError('Digite um e-mail válido para gerar sua credencial Beta.');
      return;
    }
    setRegBusy(true);
    try {
      const res = await fetch('/api/beta/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email,
          nick: regNick.trim() || playerName || 'Operador',
          platform: regPlatform,
          deviceModel: regDevice.trim(),
        }),
      });
      const data = (await res.json()) as { ok?: boolean; code?: string; message?: string; platform?: string };
      if (!res.ok || !data.ok || !data.code) {
        setRegError(data.message || 'Não foi possível concluir a inscrição.');
      } else {
        setRegSuccess({
          code: data.code,
          message: data.message || 'Inscrição concluída!',
          platform: data.platform || regPlatform,
        });
        void loadBetaInfo();
      }
    } catch {
      setRegError('Erro de conexão com o servidor Beta. Tente novamente.');
    } finally {
      setRegBusy(false);
    }
  };

  const handleFeedbackSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFbStatus(null);
    if (fbMessage.trim().length < 6) {
      setFbStatus({ ok: false, text: 'Escreva ao menos 6 caracteres descrevendo sua experiência.' });
      return;
    }
    setFbBusy(true);
    try {
      const res = await fetch('/api/beta/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          nick: regNick.trim() || playerName || 'Testador',
          platform: fbPlatform,
          category: fbCategory,
          message: fbMessage.trim(),
        }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string };
      if (!res.ok || !data.ok) {
        setFbStatus({ ok: false, text: data.message || 'Falha ao enviar relato.' });
      } else {
        setFbMessage('');
        setFbStatus({ ok: true, text: 'Relato registrado para a próxima atualização Beta.' });
        void loadBetaInfo();
      }
    } catch {
      setFbStatus({ ok: false, text: 'Sem conexão com o servidor no momento.' });
    } finally {
      setFbBusy(false);
    }
  };

  const versionLabel = serverAppVersion || betaInfo?.version || APP_VERSION;
  const siteOutdated = isClientVersionOutdated(APP_VERSION, serverAppVersion || betaInfo?.version || null);
  const liveOnline = Math.max(onlinePlayersCount, betaInfo?.onlinePlayers ?? 1);

  return (
    <div className="fixed inset-0 z-40 overflow-y-auto overflow-x-hidden touch-pan-y select-text bg-[#070b12] text-slate-100">
      {/* Top Bar Contract: 3 Zones separated by gap-8 */}
      <header className="sticky top-0 z-30 bg-[#070b12]/95 border-b border-white/10" style={{ paddingTop: 'env(safe-area-inset-top, 0px)' }}>
        {(siteOutdated || autoUpdatingLabel) && (
          <div className="bg-amber-400 text-slate-950 px-4 py-2 text-xs font-bold flex items-center justify-center gap-3">
            <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
            <span className="truncate">
              {autoUpdatingLabel
                ? `Atualizando automaticamente para ${autoUpdatingLabel}…`
                : `Nova atualização ${versionLabel} disponível no servidor!`}
            </span>
            <button
              type="button"
              onClick={handleSiteForceRefresh}
              className="px-2.5 py-1 rounded bg-slate-950 text-amber-300 text-[11px] font-bold whitespace-nowrap cursor-pointer"
            >
              Atualizar Agora
            </button>
          </div>
        )}
        <div className="max-w-6xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-3 sm:gap-8">
          {/* Zone 1: Custom Animated Game Logo */}
          <a href="#topo" className="shrink-0">
            <AnimatedGameLogo variant="header" />
          </a>

          {/* Zone 2: Clean single-line text nav links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
            <a href="#recursos" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Recursos
            </a>
            <a href="#download" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Download
            </a>
            <a href="#herois" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Heróis
            </a>
            <a href="#feedback" className="hover:text-white transition-colors whitespace-nowrap shrink-0">
              Feedback
            </a>
          </nav>

          {/* Zone 3: Force Refresh + Primary Play CTA */}
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleSiteForceRefresh}
              title="Limpar cache e atualizar para a última versão"
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/15 text-slate-200 text-[11px] sm:text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 text-sky-400" />
              <span>{versionLabel}</span>
            </button>
            <button
              type="button"
              onClick={onPlayWeb}
              className="px-3.5 sm:px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-xs sm:text-sm font-bold tracking-wide whitespace-nowrap shrink-0 transition-colors cursor-pointer"
            >
              Jogar Agora
            </button>
          </div>
        </div>
      </header>

      <main id="topo">
        {/* Hero Split */}
        <section className="max-w-6xl mx-auto px-5 sm:px-8 pt-10 sm:pt-14 pb-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 font-mono-num">
                <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
                  <Sparkles className="w-3.5 h-3.5" />
                  Versão {versionLabel}
                </span>
                <span aria-hidden="true">·</span>
                <span>Unity HDRP</span>
                <span aria-hidden="true">·</span>
                <span>Android &amp; iOS</span>
                <span aria-hidden="true">·</span>
                <span className="text-emerald-300">{liveOnline} online agora</span>
              </div>

              <h1
                className="mt-4 font-display font-bold tracking-tight text-white leading-[1.04]"
                style={{ fontSize: 'clamp(2.2rem, 4vw, 3.55rem)', textWrap: 'balance' }}
              >
                Battle Royale 3D HDRP com Heróis 2026 em 120 FPS
              </h1>

              <p className="mt-4 text-base text-slate-300 leading-relaxed max-w-xl">
                Jogue direto no iPhone, Android ou PC com atualização automática ao vivo. Mapa Bermuda completo com Battle Royale 50P e modos 2v2 / 4v4, heróis humanos realistas, skins do Exército Americano &amp; Ghillie, banners animados de Fogo, Raio, Dragão e Batman, Armas Evolutivas Nv.7 e servidor que reinicia sozinho a cada update.
              </p>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onPlayWeb}
                  className="min-h-[46px] px-6 py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-sm font-bold tracking-wide inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer shadow-lg shadow-amber-500/20"
                >
                  <Gamepad2 className="w-4 h-4" />
                  <span>{engineReady ? 'Jogar Agora (iOS · Android · PC)' : 'Entrar no Jogo 3D'}</span>
                  <ChevronRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={handleAndroidDownload}
                  className="min-h-[46px] px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/15 text-white font-display text-xs sm:text-sm font-bold tracking-wide inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4 text-emerald-400" />
                  <span>{isInstalled && isAndroid ? 'App Android Instalado' : 'Instalar Android'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleIosDownload}
                  className="min-h-[46px] px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 border border-white/15 text-white font-display text-xs sm:text-sm font-bold tracking-wide inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                >
                  <Smartphone className="w-4 h-4 text-sky-400" />
                  <span>Instalar iOS</span>
                </button>
              </div>

              {installFeedback && (
                <div className="mt-4 text-xs text-emerald-300 font-medium flex items-center gap-1.5">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>{installFeedback}</span>
                </div>
              )}

              {/* Official Shareable Game Links Bar */}
              <div className="mt-6 rounded-xl border border-white/10 bg-[#0d1422] p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                  <span className="inline-flex items-center gap-1.5 text-amber-300">
                    <Link2 className="w-3.5 h-3.5" />
                    Link Atualizado para Todos Jogarem ({versionLabel})
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleCopyOfficialLink('site')}
                    className="text-sky-300 hover:text-sky-200 font-medium normal-case tracking-normal cursor-pointer"
                  >
                    {copiedSiteLink === 'site' ? 'Link do site copiado!' : 'Copiar link do site (/mini-hero-pro)'}
                  </button>
                </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <div className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-[#070b12] border border-white/10 font-mono-num text-xs text-slate-200 truncate">
                    {directPlayUrl}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleCopyOfficialLink('play')}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-xs font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      {copiedSiteLink === 'play' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Copiado</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5" />
                          <span>Copiar Link</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleShareOfficialSite()}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/40 text-xs font-semibold text-amber-300 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Share className="w-3.5 h-3.5" />
                      <span>Enviar</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleSiteForceRefresh}
                      title="Forçar atualização e limpar cache"
                      className="min-h-[38px] px-3 py-1.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/35 text-xs font-semibold text-sky-300 inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span className="hidden sm:inline">Atualizar</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="relative h-full min-h-[260px] sm:min-h-[360px] rounded-xl overflow-hidden border border-amber-400/25 bg-[#0d1422]">
                {!heroImgFailed ? (
                  <img
                    src={squadSplashImg}
                    alt="Esquadrão Mini Hero Pro HDRP em ação em Bermuda"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover mhp-ken-burns"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-8 bg-gradient-to-br from-slate-900 to-slate-950">
                    <Shield className="w-12 h-12 text-amber-400 mb-3" />
                    <span className="font-display text-xl font-bold text-white">Mini Hero Pro {versionLabel}</span>
                  </div>
                )}
                <div
                  className="absolute inset-0 pointer-events-none"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(7,11,18,0.28) 0%, rgba(7,11,18,0.22) 48%, rgba(7,11,18,0.94) 100%)',
                  }}
                />
                <div className="absolute top-4 left-4 right-4 flex items-center justify-between gap-2">
                  <div className="px-2.5 py-1 rounded-md bg-slate-950/75 border border-amber-400/35 text-[11px] font-mono-num font-bold text-amber-300">
                    UNITY HDRP · {versionLabel}
                  </div>
                  <div className="px-2.5 py-1 rounded-md bg-emerald-500/20 border border-emerald-400/40 text-[11px] font-mono-num font-bold text-emerald-200">
                    60–120 FPS · iOS &amp; ANDROID
                  </div>
                </div>
                <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between gap-4">
                  <div className="flex items-center gap-3">
                    {!logoFailed ? (
                      <img
                        src={gameLogoImg}
                        alt="Emblema Mini Hero Pro"
                        referrerPolicy="no-referrer"
                        onError={() => setLogoFailed(true)}
                        className="w-11 h-11 rounded-lg object-cover border border-amber-400/60 shrink-0"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-lg bg-amber-400/20 border border-amber-400/60 flex items-center justify-center shrink-0">
                        <Shield className="w-5 h-5 text-amber-400" />
                      </div>
                    )}
                    <div>
                      <div className="font-display text-sm sm:text-base font-bold text-white">
                        Edição {versionLabel} · Temporada HDRP 2026
                      </div>
                      <div className="text-xs text-slate-300">
                        Bermuda 2v2 &amp; 4v4 · Banners Animados (Fogo, Raio, Dragão, Batman) · Auto-Restart Live
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 4-column spec strip below Hero split */}
          <div className="mt-10 grid grid-cols-2 lg:grid-cols-4 gap-4 border-t border-b border-white/10 py-6">
            <div>
              <div className="font-mono-num text-2xl sm:text-3xl font-bold text-white">Unity HDRP</div>
              <div className="mt-1 text-xs text-slate-400">60–120 FPS com Asset Manager culling</div>
            </div>
            <div>
              <div className="font-mono-num text-2xl sm:text-3xl font-bold text-white">10 Heróis 3D</div>
              <div className="mt-1 text-xs text-slate-400">Modelos GLB 2026 + texturas avançadas</div>
            </div>
            <div>
              <div className="font-mono-num text-2xl sm:text-3xl font-bold text-white">Armas Evo Nv.7</div>
              <div className="mt-1 text-xs text-slate-400">Passe Elite, loja e auras evolutivas</div>
            </div>
            <div>
              <div className="font-mono-num text-2xl sm:text-3xl font-bold text-white">Bermuda 2v2/4v4</div>
              <div className="mt-1 text-xs text-slate-400">7 arenas no mapa real + servidor auto-restart</div>
            </div>
          </div>
        </section>

        {/* Section 01: Asymmetric Bento Capabilities */}
        <section id="recursos" className="max-w-6xl mx-auto px-5 sm:px-8 py-12">
          <div className="max-w-2xl mb-8">
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
              Construído para resposta rápida em telas sensíveis ao toque
            </h2>
            <p className="mt-2 text-sm sm:text-base text-slate-400">
              Cada atualização desta versão Beta prioriza estabilidade de quadros, combate legível e controles configuráveis para partidas móveis.
            </p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            {FEATURES_LIST.map((feat) => (
              <article
                key={feat.num}
                className={`${feat.span} rounded-xl border border-white/10 bg-[#0d1422] overflow-hidden flex flex-col justify-between`}
              >
                <div className="relative h-48 sm:h-52 w-full bg-[#080d14]">
                  {!failedFeatureNums[feat.num] ? (
                    <img
                      src={feat.img}
                      alt={feat.alt}
                      referrerPolicy="no-referrer"
                      onError={() => setFailedFeatureNums((prev) => ({ ...prev, [feat.num]: true }))}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-slate-900">
                      <Shield className="w-8 h-8 text-amber-400" />
                    </div>
                  )}
                  <div
                    className="absolute inset-0 pointer-events-none"
                    style={{
                      background:
                        'linear-gradient(180deg, rgba(13,20,34,0) 35%, rgba(13,20,34,0.95) 100%)',
                    }}
                  />
                </div>
                <div className="p-5 sm:p-6">
                  <div className="font-mono-num text-xs text-amber-400 font-semibold">{feat.num}.</div>
                  <h3 className="mt-1 font-display text-lg sm:text-xl font-bold text-white">{feat.title}</h3>
                  <p className="mt-2 text-sm text-slate-300 leading-relaxed">{feat.detail}</p>
                </div>
              </article>
            ))}
          </div>
        </section>

        {/* Section 02: Android & iOS Beta Download Hub */}
        <section id="download" className="max-w-6xl mx-auto px-5 sm:px-8 py-12 border-t border-white/10">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
                Central de Download Beta Mobile
              </h2>
              <p className="mt-2 text-sm sm:text-base text-slate-400">
                Escolha sua plataforma para instalar o cliente Beta em tela cheia sem barra de navegador.
              </p>
            </div>
            <div className="text-xs font-mono-num text-slate-400">
              Build {betaInfo?.buildCode ?? 3510} · {betaInfo?.registeredTesters ?? 0} testadores registrados
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
            {/* Android Beta Card */}
            <div className="rounded-xl border border-white/10 bg-[#0d1422] p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src="/pwa-192x192.png"
                      alt="Logo oficial do Mini Hero Pro"
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 rounded-xl border border-amber-400/50 bg-[#080d14] object-cover shrink-0 shadow-[0_0_18px_rgba(251,191,36,0.25)]"
                    />
                    <div className="min-w-0">
                      <div className="font-display text-sm font-black tracking-wide text-amber-300 uppercase truncate">
                        Mini Hero Pro
                      </div>
                      <h3 className="font-display text-lg sm:text-xl font-bold text-white leading-tight truncate">
                        Android (WebAPK HDRP)
                      </h3>
                    </div>
                  </div>
                  <span className="font-mono-num text-xs text-emerald-300 shrink-0">
                    {betaInfo?.android.sizeMb ?? 52.4} MB · {versionLabel}
                  </span>
                </div>
                <div className="mt-2 text-xs text-slate-400">
                  {betaInfo?.android.minOs || 'Android 9.0+ (ARM64 / Chrome WebAPK HDRP)'}
                </div>
                <p className="mt-4 text-sm text-slate-300 leading-relaxed">
                  Instala diretamente na tela inicial do Android com a logo e nome <strong>Mini Hero Pro</strong> em modo tela cheia permanente, com vídeo de Natal, controles touch multi-dedo e atualização automática.
                </p>
                <div className="mt-4 pt-4 border-t border-white/10 space-y-1.5 text-xs text-slate-400 font-mono-num">
                  <div>Pacote: {betaInfo?.android.packageId || 'com.miniheropro.battleroyale.beta'}</div>
                  <div className="truncate">
                    SHA-256: {betaInfo?.android.sha256 || 'Verificado pelo servidor'}
                  </div>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={handleAndroidDownload}
                  className="min-h-[44px] flex-1 px-4 py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-display text-sm font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap cursor-pointer transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>{isInstallable ? 'Instalar no Android' : 'Baixar / Guia Android'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => triggerDownloadFile('/api/beta/android-package', `MiniHeroPro-Android-${versionLabel}.json`)}
                  className="min-h-[44px] px-4 py-2.5 rounded-lg bg-slate-950 hover:bg-slate-900 border border-white/15 text-xs font-semibold text-slate-200 whitespace-nowrap cursor-pointer transition-colors"
                >
                  Baixar Manifesto {versionLabel}
                </button>
              </div>
            </div>

            {/* iOS Beta Card */}
            <div className="rounded-xl border border-white/10 bg-[#0d1422] p-6 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <img
                      src="/apple-touch-icon.png"
                      alt="Logo oficial do Mini Hero Pro para iOS"
                      referrerPolicy="no-referrer"
                      className="w-12 h-12 rounded-xl border border-sky-400/50 bg-[#080d14] object-cover shrink-0 shadow-[0_0_18px_rgba(56,189,248,0.22)]"
                    />
                    <div className="min-w-0">
                      <div className="font-display text-sm font-black tracking-wide text-amber-300 uppercase truncate">
                        Mini Hero Pro
                      </div>
                      <h3 className="font-display text-lg sm:text-xl font-bold text-white leading-tight truncate">
                        iOS (iPhone &amp; iPad)
                      </h3>
                    </div>
                  </div>
                  <span className="font-mono-num text-xs text-sky-300 shrink-0">
                    {betaInfo?.ios.sizeMb ?? 54.8} MB · {versionLabel}
                  </span>
                </div>
                <div className="mt-2 text-xs text-slate-400">
                  {betaInfo?.ios.minOs || 'iOS 15.0+ (Metal / Safari Tela Cheia)'}
                </div>
                <p className="mt-4 text-sm text-slate-300 leading-relaxed">
                  Instale via Perfil Apple oficial ou adicione pelo Safari para jogar em tela cheia com todas as animações CoreAnimation, vídeos 60 FPS, logos HDR e ProMotion até 120 FPS.
                </p>
                <div className="mt-4 pt-4 border-t border-white/10 space-y-1.5 text-xs text-slate-400 font-mono-num">
                  <div>Bundle ID: {betaInfo?.ios.bundleId || 'com.miniheropro.battleroyale.beta'}</div>
                  <div>Formato: Perfil Apple .mobileconfig + Tela de Início</div>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap gap-3">
                <a
                  href="/api/beta/ios-profile.mobileconfig"
                  download={`MiniHeroPro-iOS-${versionLabel}.mobileconfig`}
                  className="min-h-[44px] flex-1 px-4 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-slate-950 font-display text-sm font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors"
                >
                  <Download className="w-4 h-4" />
                  <span>Baixar Perfil iOS</span>
                </a>
                <button
                  type="button"
                  onClick={handleIosDownload}
                  className="min-h-[44px] px-4 py-2.5 rounded-lg bg-slate-950 hover:bg-slate-900 border border-white/15 text-xs font-semibold text-slate-200 whitespace-nowrap cursor-pointer transition-colors"
                >
                  Passo a Passo Safari
                </button>
              </div>
            </div>
          </div>

          {/* Unity Hub & Original Project Export Card */}
          <div className="mt-6 rounded-xl border border-indigo-400/30 bg-[#0d1422] p-6">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5">
              <div className="max-w-2xl">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-lg sm:text-xl font-bold text-white">
                    Projeto Completo para Unity 6 Hub (.zip)
                  </h3>
                  <span className="font-mono-num text-[11px] font-semibold text-indigo-300 bg-indigo-500/15 border border-indigo-400/35 px-2 py-0.5 rounded">
                    Unity 6 LTS (6000.0) · URP 17 · Play Imediato
                  </span>
                </div>
                <p className="mt-2 text-sm text-slate-300 leading-relaxed">
                  Extraia o ZIP e importe direto no <strong>Unity Hub</strong> (<span className="font-mono-num text-xs text-amber-300">Projects → Add → Add project from disk</span>). Já vem 100% pronto para apertar <strong>Play</strong> em <span className="font-mono-num text-xs">BermudaMain.unity</span>: inclui <span className="font-mono-num text-xs">ProjectSettings</span> (6000.0.32f1 + Input Híbrido), <span className="font-mono-num text-xs">Packages/manifest.json</span> (URP 17 + glTFast 6.9), <strong>14 scripts C# completos</strong> (Auto-Bootstrap, Ilha Bermuda 3D com 7 POIs, jogador FPS/TPS, 5 armas com mira térmica, bots de equipe, zumbis, veículos 4x4, loot/supply drops, HUD tático e menu Editor), os <strong>10 heróis 3D .glb</strong>, todas as texturas e o projeto web completo em <span className="font-mono-num text-xs">OriginalWebProject/</span>.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 shrink-0">
                <button
                  type="button"
                  disabled={downloadingArchive !== null}
                  onClick={() => {
                    void triggerArchiveDownload(
                      '/api/export/unity.zip',
                      `MiniHeroPro-Unity6-${versionLabel}.zip`,
                      (busy) => setDownloadingArchive(busy ? 'unity' : null),
                    );
                  }}
                  className="min-h-[44px] px-5 py-2.5 rounded-lg bg-indigo-500 hover:bg-indigo-400 disabled:opacity-60 text-white font-display text-sm font-bold inline-flex items-center justify-center gap-2 whitespace-nowrap transition-colors cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>
                    {downloadingArchive === 'unity'
                      ? 'Gerando & Baixando Unity 6 (.zip)...'
                      : 'Baixar Projeto Completo Unity 6 (.zip)'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={downloadingArchive !== null}
                  onClick={() => {
                    void triggerArchiveDownload(
                      '/api/export/completo.zip',
                      `mini-hero-pro-completo-${versionLabel}.zip`,
                      (busy) => setDownloadingArchive(busy ? 'completo' : null),
                    );
                  }}
                  className="min-h-[44px] px-4 py-2.5 rounded-lg bg-slate-950 hover:bg-slate-900 disabled:opacity-60 border border-white/15 text-xs font-semibold text-slate-200 inline-flex items-center justify-center gap-1.5 whitespace-nowrap transition-colors cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5 text-slate-400" />
                  <span>
                    {downloadingArchive === 'completo' ? 'Baixando...' : 'Projeto Web (.zip)'}
                  </span>
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Section 03: Heroes & Map Showcase */}
        <section id="herois" className="max-w-6xl mx-auto px-5 sm:px-8 py-12 border-t border-white/10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            <div className="lg:col-span-5">
              <h2 className="font-display text-2xl sm:text-3xl font-bold text-white tracking-tight">
                Heróis e Zonas de Salto em Bermuda
              </h2>
              <p className="mt-3 text-sm sm:text-base text-slate-400 leading-relaxed">
                Cada herói traz modelo 3D em GLB com animações completas de corrida, salto, loot, kit médico e tiro. Escolha sua rota de salto assim que a Aeronave Tática cruzar a ilha.
              </p>

              <div className="mt-6 rounded-xl overflow-hidden border border-white/10 bg-[#0d1422]">
                <img
                  src={loadscreenAirdropImg}
                  alt="Drop aéreo de suprimentos em Bermuda"
                  referrerPolicy="no-referrer"
                  className="w-full h-48 object-cover"
                />
                <div className="p-4 flex items-center justify-between gap-4">
                  <div>
                    <div className="text-sm font-semibold text-white">Drop Aéreo e Baús de Eliminação</div>
                    <div className="text-xs text-slate-400">Colete armas raras, silenciadores e drones</div>
                  </div>
                  <button
                    type="button"
                    onClick={onPlayWeb}
                    className="px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white whitespace-nowrap shrink-0 cursor-pointer transition-colors"
                  >
                    Abrir Lobby
                  </button>
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 divide-y divide-white/10 border-t border-b border-white/10">
              {HERO_SHOWCASE.map((hero) => (
                <div
                  key={hero.name}
                  className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <div className="font-display text-base font-bold text-white">{hero.name}</div>
                    <div className="text-xs sm:text-sm text-slate-400">{hero.role}</div>
                  </div>
                  <div className="text-xs font-mono-num text-amber-300 shrink-0">{hero.region}</div>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Section 04: Beta Registration & Live Tester Feedback */}
        <section id="feedback" className="max-w-6xl mx-auto px-5 sm:px-8 py-12 border-t border-white/10">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Registration Form */}
            <form
              onSubmit={handleRegisterSubmit}
              className="rounded-xl border border-white/10 bg-[#0d1422] p-6 space-y-4"
            >
              <div>
                <h2 className="font-display text-xl font-bold text-white">
                  Garantir Chave de Testador Beta
                </h2>
                <p className="mt-1 text-xs sm:text-sm text-slate-400">
                  Cadastre seu dispositivo Android ou iOS para receber seu código de acesso prioritário e notas da build.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">E-mail do testador</label>
                  <input
                    type="email"
                    required
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="voce@exemplo.com"
                    className="w-full h-11 px-3 rounded-lg bg-[#070b12] border border-white/15 focus:border-amber-400 outline-none text-sm text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">Nick no jogo</label>
                  <input
                    type="text"
                    maxLength={18}
                    value={regNick}
                    onChange={(e) => setRegNick(e.target.value)}
                    placeholder="SeuNickPro"
                    className="w-full h-11 px-3 rounded-lg bg-[#070b12] border border-white/15 focus:border-amber-400 outline-none text-sm text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">Plataforma</label>
                  <div className="flex gap-2">
                    {(['android', 'ios'] as const).map((plat) => (
                      <button
                        key={plat}
                        type="button"
                        onClick={() => setRegPlatform(plat)}
                        className={`flex-1 h-11 rounded-lg border text-xs font-semibold uppercase tracking-wide cursor-pointer transition-colors ${
                          regPlatform === plat
                            ? 'bg-amber-400 border-amber-300 text-slate-950'
                            : 'bg-[#070b12] border-white/15 text-slate-300 hover:text-white'
                        }`}
                      >
                        {plat === 'android' ? 'Android' : 'iOS'}
                      </button>
                    ))}
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-300 mb-1.5">Modelo do aparelho</label>
                  <input
                    type="text"
                    maxLength={48}
                    value={regDevice}
                    onChange={(e) => setRegDevice(e.target.value)}
                    placeholder={regPlatform === 'ios' ? 'Ex: iPhone 13' : 'Ex: Galaxy A54'}
                    className="w-full h-11 px-3 rounded-lg bg-[#070b12] border border-white/15 focus:border-amber-400 outline-none text-sm text-white"
                  />
                </div>
              </div>

              {regError && <p className="text-xs text-rose-400 font-medium">{regError}</p>}

              {regSuccess && (
                <div className="rounded-lg bg-emerald-500/15 border border-emerald-400/40 p-3 text-xs text-emerald-200 space-y-1">
                  <div className="font-semibold">{regSuccess.message}</div>
                  <div className="font-mono-num text-sm font-bold text-white">Chave: {regSuccess.code}</div>
                </div>
              )}

              <button
                type="submit"
                disabled={regBusy}
                className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-slate-950 font-display text-sm font-bold tracking-wide cursor-pointer transition-colors"
              >
                {regBusy ? 'Registrando…' : 'Gerar Código de Testador Beta'}
              </button>
            </form>

            {/* Feedback & Recent Reports */}
            <form
              onSubmit={handleFeedbackSubmit}
              className="rounded-xl border border-white/10 bg-[#0d1422] p-6 flex flex-col justify-between space-y-4"
            >
              <div className="space-y-4">
                <div>
                  <h2 className="font-display text-xl font-bold text-white">
                    Enviar Relato de Desempenho e Bugs
                  </h2>
                  <p className="mt-1 text-xs sm:text-sm text-slate-400">
                    Relate seu FPS ao caminhar, resposta do salto de avião ou ajustes de controle direto à equipe.
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      { id: 'fps', label: 'FPS & Gráficos' },
                      { id: 'controles', label: 'Controles Touch' },
                      { id: 'mapa', label: 'Mapa & Bots' },
                      { id: 'rede', label: 'Servidor Online' },
                    ] as const
                  ).map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setFbCategory(cat.id)}
                      className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition-colors ${
                        fbCategory === cat.id
                          ? 'bg-white text-slate-950'
                          : 'bg-[#070b12] border border-white/15 text-slate-300 hover:text-white'
                      }`}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

                <div className="flex gap-2">
                  {(['android', 'ios', 'web'] as const).map((plat) => (
                    <button
                      key={plat}
                      type="button"
                      onClick={() => setFbPlatform(plat)}
                      className={`px-3 py-1.5 rounded-md text-xs font-medium uppercase cursor-pointer transition-colors ${
                        fbPlatform === plat
                          ? 'bg-sky-500 text-slate-950 font-bold'
                          : 'bg-[#070b12] border border-white/15 text-slate-400 hover:text-white'
                      }`}
                    >
                      {plat}
                    </button>
                  ))}
                </div>

                <textarea
                  rows={3}
                  maxLength={320}
                  value={fbMessage}
                  onChange={(e) => setFbMessage(e.target.value)}
                  placeholder="Ex: Testei no Android 13, salto da Aeronave Tática e queda de peito para baixo rodaram liso..."
                  className="w-full p-3 rounded-lg bg-[#070b12] border border-white/15 focus:border-amber-400 outline-none text-sm text-white resize-none"
                />

                {fbStatus && (
                  <p className={`text-xs font-medium ${fbStatus.ok ? 'text-emerald-300' : 'text-rose-400'}`}>
                    {fbStatus.text}
                  </p>
                )}
              </div>

              <div className="space-y-3">
                <button
                  type="submit"
                  disabled={fbBusy}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/15 text-white font-display text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Send className="w-4 h-4" />
                  <span>{fbBusy ? 'Enviando…' : 'Enviar Feedback Beta'}</span>
                </button>

                {betaInfo?.recentFeedback && betaInfo.recentFeedback.length > 0 && (
                  <div className="pt-3 border-t border-white/10 space-y-1.5">
                    <div className="text-xs font-semibold text-slate-400">Últimos relatos recebidos</div>
                    {betaInfo.recentFeedback.slice(0, 2).map((item) => (
                      <div key={item.id} className="text-xs text-slate-300 truncate">
                        <span className="font-semibold text-white">{item.nick}</span> · {item.platform.toUpperCase()} ·{' '}
                        {item.message}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </form>
          </div>
        </section>
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-white/10 py-8 px-5 sm:px-8 mt-6">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 text-xs text-slate-400">
          <div>
            <span className="font-display font-bold text-white">Mini Hero Pro</span> · Versão {versionLabel} para Android, iOS e Web
          </div>
          <div className="flex items-center gap-6">
            <a href="#download" className="hover:text-white transition-colors">
              Download Mobile
            </a>
            <button type="button" onClick={onPlayWeb} className="hover:text-white transition-colors cursor-pointer">
              Entrar no Jogo 3D
            </button>
          </div>
        </div>
      </footer>

      {/* Guided Android / iOS Install Modal */}
      {activeGuide && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          onClick={() => setActiveGuide(null)}
        >
          <div
            className="w-full max-w-md rounded-xl bg-[#0d1422] border border-white/15 p-6 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src="/pwa-192x192.png"
                  alt="Logo oficial do Mini Hero Pro"
                  referrerPolicy="no-referrer"
                  className="w-12 h-12 rounded-xl border border-amber-400/55 bg-[#080d14] object-cover shrink-0 shadow-[0_0_16px_rgba(251,191,36,0.3)]"
                />
                <div className="min-w-0">
                  <div className="font-display text-sm font-black tracking-wide text-amber-300 uppercase truncate">
                    Mini Hero Pro
                  </div>
                  <h3 className="font-display text-base sm:text-lg font-bold text-white truncate">
                    {activeGuide === 'android' ? 'Instalar no Android' : 'Instalar no iPhone / iPad'}
                  </h3>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setActiveGuide(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 cursor-pointer shrink-0"
                aria-label="Fechar guia"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {activeGuide === 'android' ? (
              <div className="space-y-3 text-sm text-slate-300 leading-relaxed">
                <p>
                  1. Abra este site no <strong>Google Chrome</strong> do seu Android.
                </p>
                <p>
                  2. Toque no menu <strong>⋮</strong> (canto superior direito) e escolha{' '}
                  <strong>Instalar aplicativo</strong> ou <strong>Adicionar à tela inicial</strong> para instalar o pacote WebAPK em 120 FPS.
                </p>
                <p>
                  3. Se preferir, baixe também o manifesto de verificação Beta ou entre diretamente pela versão Web em tela cheia.
                </p>
                <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
                  <button
                    type="button"
                    onClick={() => {
                      triggerDownloadFile('/api/beta/android-package', `MiniHeroPro-Android-${versionLabel}.json`);
                    }}
                    className="flex-1 min-h-[44px] px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-4 h-4" />
                    <span>Baixar Pacote {versionLabel}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveGuide(null);
                      onPlayWeb();
                    }}
                    className="flex-1 min-h-[44px] px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-xs font-bold text-slate-950 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ExternalLink className="w-4 h-4" />
                    <span>Jogar Agora</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="space-y-3 text-sm text-slate-300 leading-relaxed">
                <p>
                  1. Toque em <strong>Baixar Perfil iOS (.mobileconfig)</strong> ou abra esta página no{' '}
                  <strong>Safari</strong> do iPhone/iPad.
                </p>
                <p className="flex items-start gap-2">
                  <Share className="w-4 h-4 text-sky-400 shrink-0 mt-1" />
                  <span>
                    2. No Safari, toque no botão <strong>Compartilhar</strong> na barra inferior e escolha{' '}
                    <strong>Adicionar à Tela de Início</strong>.
                  </span>
                </p>
                <p>
                  3. Se baixou o perfil de configuração, vá em <strong>Ajustes → Perfil Baixado</strong> e confirme a instalação em modo tela cheia.
                </p>
                <div className="pt-2 flex flex-col sm:flex-row gap-2.5">
                  <a
                    href="/api/beta/ios-profile.mobileconfig"
                    download={`MiniHeroPro-iOS-${versionLabel}.mobileconfig`}
                    className="flex-1 min-h-[44px] px-4 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-xs font-bold text-slate-950 inline-flex items-center justify-center gap-1.5"
                  >
                    <Download className="w-4 h-4" />
                    <span>Baixar Perfil iOS</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveGuide(null);
                      onPlayWeb();
                    }}
                    className="flex-1 min-h-[44px] px-4 py-2 rounded-lg bg-amber-400 hover:bg-amber-300 text-xs font-bold text-slate-950 inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ExternalLink className="w-4 h-4" />
                    <span>Jogar Agora</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
