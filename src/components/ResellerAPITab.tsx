import React, { useState, useEffect } from 'react';
import {
  Code,
  Key,
  Copy,
  Check,
  Terminal,
  Play,
  RotateCw,
  Server,
  Layers,
  CheckCircle2,
  ExternalLink,
  ShieldCheck,
  Zap,
  Eye,
  EyeOff,
  AlertTriangle,
  Lock,
  Sparkles,
  BookOpen,
} from 'lucide-react';
import confetti from 'canvas-confetti';
import { SMMService, ProviderAPIStatus, UserAccount } from '../types';
import { getShareableAppOrigin } from '../lib/seo';
import { authFetch } from '../lib/authSession';
import { isSuperAdminAccount } from '../lib/subAdminUtils';

interface ResellerAPITabProps {
  services: SMMService[];
  providerStatus?: ProviderAPIStatus | null;
  currentUser?: UserAccount | null;
  onOpenAuth?: () => void;
  onGenerateApiKey?: () => Promise<{ success: boolean; apiKey?: string; error?: string }>;
}

export const ResellerAPITab: React.FC<ResellerAPITabProps> = ({
  services,
  providerStatus,
  currentUser,
  onOpenAuth,
  onGenerateApiKey,
}) => {
  const [apiKey, setApiKey] = useState<string>(currentUser?.apiKey || '');
  const [showKey, setShowKey] = useState(false);
  const [copiedKey, setCopiedKey] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedResponse, setCopiedResponse] = useState(false);
  const [copiedCode, setCopiedCode] = useState(false);
  const [activeLang, setActiveLang] = useState<'curl' | 'php' | 'python' | 'node'>('curl');
  const [isGenerating, setIsGenerating] = useState(false);
  const [showRegenConfirm, setShowRegenConfirm] = useState(false);
  const [statusNotification, setStatusNotification] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  // Reseller API strictly serves SMM catalog services (never Virtual Numbers, eSIMs, or Emails)
  const smmServices = React.useMemo(
    () =>
      services.filter((s) => {
        const plat = String(s.platform || '').toLowerCase();
        if (['telecom', 'esim', 'virtual_number', 'email'].includes(plat)) return false;
        const text = `${s.category || ''} ${s.name || ''}`.toLowerCase();
        return !/\b(e-?sim|num[eé]ro\s*virtuel|virtual\s*number|temp(?:orary)?\s*(?:e-?mail|number))\b/i.test(text);
      }),
    [services]
  );

  // Interactive Tester State
  const [testAction, setTestAction] = useState<'services' | 'add' | 'status' | 'balance'>('balance');
  const [testServiceId, setTestServiceId] = useState<number>(smmServices[0]?.id || 6635);
  const [testLink, setTestLink] = useState('https://tiktok.com/@creator_boost/video/123456');
  const [testQuantity, setTestQuantity] = useState(1000);
  const [testOrderId, setTestOrderId] = useState('ORD-78104');
  const [testingAPI, setTestingAPI] = useState(false);
  const [apiResponseJSON, setApiResponseJSON] = useState<string | null>(null);

  // Base API URL — dynamically uses the active domain
  const [apiUrl, setApiUrl] = useState(() => `${getShareableAppOrigin()}/api/v2`);

  useEffect(() => {
    setApiUrl(`${getShareableAppOrigin()}/api/v2`);
  }, []);

  useEffect(() => {
    if (currentUser?.apiKey) {
      setApiKey(currentUser.apiKey);
    }
  }, [currentUser?.apiKey]);

  useEffect(() => {
    if (smmServices.length > 0 && !smmServices.some((s) => s.id === testServiceId)) {
      setTestServiceId(smmServices[0].id);
    }
  }, [smmServices, testServiceId]);

  const copyApiKey = () => {
    navigator.clipboard.writeText(apiKey);
    setCopiedKey(true);
    setTimeout(() => setCopiedKey(false), 2200);
  };

  const copyApiUrl = () => {
    navigator.clipboard.writeText(apiUrl);
    setCopiedUrl(true);
    setTimeout(() => setCopiedUrl(false), 2200);
  };

  const handleGenerateKey = async () => {
    if (!currentUser) {
      if (onOpenAuth) onOpenAuth();
      return;
    }

    setIsGenerating(true);
    setStatusNotification(null);
    setShowRegenConfirm(false);

    try {
      if (onGenerateApiKey) {
        const res = await onGenerateApiKey();
        if (res.success && res.apiKey) {
          setApiKey(res.apiKey);
          confetti({
            particleCount: 90,
            spread: 75,
            origin: { y: 0.6 },
          });
          setStatusNotification({
            type: 'success',
            text: 'Votre nouvelle clé API Revendeur a été générée et activée avec succès !',
          });
        } else {
          setStatusNotification({
            type: 'error',
            text: res.error || 'Impossible de générer la clé API.',
          });
        }
      } else {
        // Direct server fallback
        const res = await authFetch('/api/user/generate-api-key', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ userId: currentUser.uid }),
        });
        const data = await res.json().catch(() => ({}));
        if (res.ok && data.success && data.apiKey) {
          setApiKey(data.apiKey);
          confetti({
            particleCount: 90,
            spread: 75,
            origin: { y: 0.6 },
          });
          setStatusNotification({
            type: 'success',
            text: 'Votre nouvelle clé API Revendeur a été générée et activée avec succès !',
          });
        } else {
          setStatusNotification({
            type: 'error',
            text: data.error || 'Impossible de générer la clé API.',
          });
        }
      }
    } catch (err: any) {
      setStatusNotification({
        type: 'error',
        text: err.message || 'Erreur réseau lors de la génération.',
      });
    } finally {
      setIsGenerating(false);
    }
  };

  const handleTestAPI = async () => {
    setTestingAPI(true);
    setApiResponseJSON(null);

    try {
      let body: any = {
        key: apiKey,
        action: testAction,
      };

      if (testAction === 'add') {
        body.service = testServiceId;
        body.link = testLink;
        body.quantity = testQuantity;
      } else if (testAction === 'status') {
        body.order = testOrderId;
      }

      const res = await authFetch('/api/v2', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      const data = await res.json().catch(() => ({ error: `Réponse invalide (HTTP ${res.status})` }));
      setApiResponseJSON(JSON.stringify(data, null, 2));
    } catch (err: any) {
      setApiResponseJSON(JSON.stringify({ error: err.message || 'Échec de connexion API' }, null, 2));
    } finally {
      setTestingAPI(false);
    }
  };

  const codeSnippets = {
    curl: `curl -X POST ${apiUrl} \\
  -d "key=${apiKey}" \\
  -d "action=add" \\
  -d "service=${testServiceId || 6635}" \\
  -d "link=https://tiktok.com/@target" \\
  -d "quantity=1000"`,
    php: `<?php
class ThiBoostAPI
{
    public $api_url = '${apiUrl}';
    public $api_key = '${apiKey}';

    public function order($data)
    {
        $post = array_merge(['key' => $this->api_key, 'action' => 'add'], $data);
        return json_decode($this->connect($post));
    }

    public function status($order_id)
    {
        return json_decode($this->connect([
            'key' => $this->api_key,
            'action' => 'status',
            'order' => $order_id
        ]));
    }

    public function balance()
    {
        return json_decode($this->connect([
            'key' => $this->api_key,
            'action' => 'balance'
        ]));
    }

    public function services()
    {
        return json_decode($this->connect([
            'key' => $this->api_key,
            'action' => 'services'
        ]));
    }

    private function connect($post)
    {
        $_post = [];
        if (is_array($post)) {
            foreach ($post as $name => $value) {
                $_post[] = $name . '=' . urlencode($value);
            }
        }
        $ch = curl_init($this->api_url);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, 1);
        curl_setopt($ch, CURLOPT_POST, 1);
        curl_setopt($ch, CURLOPT_HEADER, 0);
        curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, 0);
        curl_setopt($ch, CURLOPT_SSL_VERIFYHOST, 0);
        curl_setopt($ch, CURLOPT_FOLLOWLOCATION, true);
        if (is_array($post)) {
            curl_setopt($ch, CURLOPT_POSTFIELDS, join('&', $_post));
        }
        $response = curl_exec($ch);
        curl_close($ch);
        return $response;
    }
}`,
    python: `import requests

API_URL = '${apiUrl}'
API_KEY = '${apiKey}'

# Créer une commande
payload = {
    'key': API_KEY,
    'action': 'add',
    'service': ${testServiceId || 6635},
    'link': 'https://tiktok.com/@target',
    'quantity': 1000
}

response = requests.post(API_URL, data=payload)
print("Commande créée :", response.json())

# Vérifier le solde
balance_res = requests.post(API_URL, data={'key': API_KEY, 'action': 'balance'})
print("Solde :", balance_res.json())`,
    node: `const axios = require('axios');

const API_URL = '${apiUrl}';
const API_KEY = '${apiKey}';

// Placer une commande
axios.post(API_URL, {
  key: API_KEY,
  action: 'add',
  service: ${testServiceId || 6635},
  link: 'https://tiktok.com/@target',
  quantity: 1000
}).then(res => {
  console.log('Résultat commande :', res.data);
}).catch(err => {
  console.error('Erreur API :', err);
});`,
  };

  const hasPersonalKey = Boolean(currentUser?.apiKey || (apiKey && apiKey.startsWith('tb_')));

  const isAdmin = Boolean(
    currentUser &&
      (isSuperAdminAccount(currentUser) || currentUser.role === 'sub_admin')
  );

  return (
    <div id="reseller-api-container" className="space-y-6">
      {/* Official Cluster Status Banner */}
      <div className="bg-slate-900 dark:bg-slate-900/95 text-white p-6 rounded-3xl border border-slate-800 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="space-y-2">
          <div className="text-xs font-semibold text-emerald-400">
            Cluster SMM Haute Performance Connecté
          </div>
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white flex items-center gap-2.5">
            <Server className="w-6 h-6 text-indigo-400 shrink-0" />
            <span>API Revendeurs & Développeurs v2</span>
          </h1>
          <p className="text-xs sm:text-sm text-slate-300 max-w-2xl leading-relaxed">
            Connectez directement votre panel SMM, boutique WooCommerce, Shopify, bot Telegram ou plateforme personnalisée à notre catalogue{isAdmin ? ` de ${smmServices.length}` : ''} de services SMM automatisés.
          </p>
          <p className="text-[11px] text-amber-300/90 font-medium">
            Note : Les services Numéros Virtuels, eSIM et Emails sont exclus de l&apos;API Revendeur et disponibles uniquement dans l&apos;onglet dédié de l&apos;application.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-3 shrink-0 w-full md:w-auto">
          <div className="bg-white/10 backdrop-blur-xs border border-white/10 px-4 py-3 rounded-2xl text-center">
            <div className="text-[11px] text-slate-300 font-medium">Services SMM</div>
            <div className="text-xl font-bold text-white tabular-nums-data">
              {isAdmin ? smmServices.length : 'Actifs'}
            </div>
          </div>
          <div className="bg-white/10 backdrop-blur-xs border border-white/10 px-4 py-3 rounded-2xl text-center">
            <div className="text-[11px] text-slate-300 font-medium">Protocole</div>
            <div className="text-xs font-mono font-bold text-indigo-300 mt-1">REST v2 POST</div>
          </div>
        </div>
      </div>

      {/* Notification Toast */}
      {statusNotification && (
        <div
          className={`p-4 rounded-2xl text-xs flex items-center justify-between gap-3 border ${
            statusNotification.type === 'success'
              ? 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 font-semibold'
              : 'bg-rose-50 dark:bg-rose-950/50 border-rose-200 dark:border-rose-800 text-rose-900 dark:text-rose-200 font-semibold'
          }`}
        >
          <div className="flex items-center gap-2">
            {statusNotification.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-rose-600 dark:text-rose-400 shrink-0" />
            )}
            <span>{statusNotification.text}</span>
          </div>
          <button
            onClick={() => setStatusNotification(null)}
            className="text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white font-bold px-2 py-1 rounded-lg cursor-pointer"
          >
            Fermer
          </button>
        </div>
      )}

      {/* API Key Management Box */}
      <div className="bg-white dark:bg-slate-900 rounded-3xl p-5 sm:p-6 border border-slate-200/80 dark:border-slate-800 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <Key className="w-5 h-5 text-amber-500 shrink-0" />
              <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Ma Clé API Revendeur</h2>
              <span className={`text-xs font-semibold ${hasPersonalKey ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'}`}>
                · {hasPersonalKey ? 'Active' : 'Démo / Non Générée'}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Cette clé secrète authentifie toutes vos requêtes automatisées sur notre passerelle API.
            </p>
          </div>

          <div className="flex items-center gap-2">
            {!currentUser ? (
              <button
                type="button"
                onClick={onOpenAuth}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition flex items-center gap-2 cursor-pointer"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>Connexion pour générer ma clé</span>
              </button>
            ) : !currentUser.apiKey ? (
              <button
                type="button"
                onClick={handleGenerateKey}
                disabled={isGenerating}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold transition flex items-center gap-2 cursor-pointer disabled:opacity-50"
              >
                {isGenerating ? (
                  <RotateCw className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4 text-amber-300" />
                )}
                <span>{isGenerating ? 'Génération...' : 'Générer ma Clé API Revendeur'}</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowRegenConfirm(true)}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-xs font-bold transition flex items-center gap-1.5 border border-slate-200 dark:border-slate-700 cursor-pointer"
              >
                <RotateCw className="w-3.5 h-3.5" />
                <span>Régénérer ma clé</span>
              </button>
            )}
          </div>
        </div>

        {showRegenConfirm && (
          <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-900 dark:text-amber-200 space-y-3">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
              <div>
                <h3 className="text-xs font-bold">Voulez-vous vraiment générer une nouvelle clé API ?</h3>
                <p className="text-[11px] text-amber-800 dark:text-amber-300 mt-0.5">
                  Attention : votre ancienne clé API cessera immédiatement de fonctionner. Vous devrez mettre à jour vos scripts et intégrations externes.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 justify-end">
              <button
                type="button"
                onClick={() => setShowRegenConfirm(false)}
                className="px-3 py-1.5 rounded-lg bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-semibold border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-700 cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="button"
                onClick={handleGenerateKey}
                disabled={isGenerating}
                className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
              >
                {isGenerating && <RotateCw className="w-3.5 h-3.5 animate-spin" />}
                <span>Confirmer la régénération</span>
              </button>
            </div>
          </div>
        )}

        <div className="space-y-2">
          <label className="text-xs font-semibold text-slate-600 dark:text-slate-400 block">
            Votre Token Privé :
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <input
                id="reseller-api-key-input"
                type={showKey ? 'text' : 'password'}
                readOnly
                value={apiKey}
                className="w-full min-h-[44px] bg-slate-50 dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 font-mono text-sm px-4 py-2.5 rounded-2xl pr-12 focus:outline-none tabular-nums-data"
              />
              <button
                type="button"
                onClick={() => setShowKey(!showKey)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 p-1.5 cursor-pointer"
                title={showKey ? 'Masquer' : 'Afficher'}
              >
                {showKey ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>

            <button
              type="button"
              onClick={copyApiKey}
              className="min-h-[44px] px-4 py-2.5 rounded-2xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold flex items-center justify-center gap-1.5 transition cursor-pointer shrink-0"
            >
              {copiedKey ? <Check className="w-4 h-4 text-emerald-300" /> : <Copy className="w-4 h-4" />}
              <span>{copiedKey ? 'Copiée !' : 'Copier Clé'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 pt-1 gap-2">
            <div className="flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Standard SMM v2 (compatible SmartPanel, PerfectPanel, custom API)</span>
            </div>
            {currentUser?.apiKeyCreatedAt && (
              <span className="font-mono text-slate-400 dark:text-slate-500 tabular-nums-data">
                Générée le : {new Date(currentUser.apiKeyCreatedAt).toLocaleDateString('fr-FR')}
              </span>
            )}
          </div>
        </div>

        <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">URL Endpoint :</span>
            <code className="text-xs font-mono font-semibold bg-slate-100 dark:bg-slate-800 text-indigo-700 dark:text-indigo-300 px-3 py-1 rounded-xl border border-slate-200 dark:border-slate-700 break-all">
              POST {apiUrl}
            </code>
          </div>
          <button
            type="button"
            onClick={copyApiUrl}
            className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1 cursor-pointer self-start sm:self-auto"
          >
            {copiedUrl ? <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedUrl ? 'URL copiée !' : 'Copier URL'}</span>
          </button>
        </div>
      </div>

      {/* Interactive API Sandbox / Tester */}
      <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-3xl border border-slate-200/80 dark:border-slate-800 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Play className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>Console de Test & Sandbox API</span>
          </h2>
          <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">Exécution directe de requêtes</span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-3 bg-slate-50 dark:bg-slate-800/50 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
            <div>
              <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Action API (action)
              </label>
              <select
                id="api-tester-action-select"
                value={testAction}
                onChange={(e) => setTestAction(e.target.value as any)}
                aria-label="Sélectionner l'action API"
                className="w-full min-h-[42px] bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs rounded-xl px-3 py-2 focus:outline-none font-semibold"
              >
                <option value="balance">balance — Consulter le solde disponible</option>
                <option value="services">services — Récupérer le catalogue des services</option>
                <option value="add">add — Créer une commande de boost</option>
                <option value="status">status — Vérifier l'état d'avancement</option>
              </select>
            </div>

            {testAction === 'add' && (
              <>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Service ID (service)
                  </label>
                  <select
                    id="api-tester-service-select"
                    value={testServiceId}
                    onChange={(e) => setTestServiceId(Number(e.target.value))}
                    aria-label="Sélectionner le service"
                    className="w-full min-h-[42px] bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs rounded-xl px-3 py-2"
                  >
                    {smmServices.slice(0, 40).map((s) => (
                      <option key={s.id} value={s.id}>
                        #{s.id} — [{s.platform}] {s.name.slice(0, 45)}...
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Lien Cible (link)
                  </label>
                  <input
                    id="api-tester-link-input"
                    type="text"
                    value={testLink}
                    onChange={(e) => setTestLink(e.target.value)}
                    className="w-full min-h-[42px] bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs rounded-xl px-3 py-2 font-mono"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Quantité (quantity)
                  </label>
                  <input
                    id="api-tester-quantity-input"
                    type="number"
                    value={testQuantity}
                    onChange={(e) => setTestQuantity(parseInt(e.target.value, 10) || 100)}
                    className="w-full min-h-[42px] bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs rounded-xl px-3 py-2 font-mono tabular-nums-data"
                  />
                </div>
              </>
            )}

            {testAction === 'status' && (
              <div>
                <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  ID Commande (order)
                </label>
                <input
                  id="api-tester-order-input"
                  type="text"
                  value={testOrderId}
                  onChange={(e) => setTestOrderId(e.target.value)}
                  className="w-full min-h-[42px] bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 text-xs rounded-xl px-3 py-2 font-mono"
                  placeholder="ORD-78104"
                />
              </div>
            )}

            <button
              id="api-tester-submit-button"
              type="button"
              onClick={handleTestAPI}
              disabled={testingAPI}
              className="w-full min-h-[44px] py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs flex items-center justify-center gap-2 transition active:scale-[0.98] disabled:opacity-50 cursor-pointer"
            >
              {testingAPI ? (
                <RotateCw className="w-4 h-4 animate-spin" />
              ) : (
                <Play className="w-4 h-4 fill-current" />
              )}
              <span>{testingAPI ? 'Exécution de la requête...' : 'Envoyer la requête API'}</span>
            </button>
          </div>

          <div className="bg-slate-950 rounded-2xl p-4 font-mono text-xs text-slate-100 flex flex-col justify-between overflow-hidden border border-slate-800">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2 mb-2">
              <span className="text-slate-400 text-[11px] flex items-center gap-1.5">
                <Terminal className="w-3.5 h-3.5 text-emerald-400" />
                <span>Réponse JSON Serveur</span>
              </span>
              <span className="text-[10px] text-emerald-400 font-bold">200 OK</span>
            </div>

            <div className="flex-1 overflow-y-auto max-h-56 pr-1 font-mono text-[11px] text-emerald-300 whitespace-pre-wrap">
              {apiResponseJSON ||
                `Cliquez sur "Envoyer la requête API" pour exécuter l'action (${testAction}) en direct avec votre clé API.`}
            </div>

            {apiResponseJSON && (
              <div className="mt-2 pt-2 border-t border-slate-800 flex justify-end">
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(apiResponseJSON);
                    setCopiedResponse(true);
                    setTimeout(() => setCopiedResponse(false), 2000);
                  }}
                  className="text-[11px] text-slate-300 hover:text-white flex items-center gap-1 cursor-pointer"
                >
                  {copiedResponse ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedResponse ? 'Réponse copiée !' : 'Copier réponse'}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Code Integration Examples */}
      <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-3xl border border-slate-200/80 dark:border-slate-800 space-y-4">
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
              <Code className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
              <span>Exemples de Code Prêts à l'Emploi</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Copiez-collez ces scripts intégrant automatiquement votre clé API dans votre code.
            </p>
          </div>

          <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl border border-slate-200 dark:border-slate-700">
            {(['curl', 'php', 'python', 'node'] as const).map((l) => (
              <button
                key={l}
                type="button"
                onClick={() => setActiveLang(l)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold uppercase transition cursor-pointer ${
                  activeLang === l
                    ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {l}
              </button>
            ))}
          </div>
        </div>

        <div className="relative bg-slate-950 rounded-2xl p-4 text-xs font-mono text-slate-200 overflow-x-auto border border-slate-800">
          <button
            type="button"
            onClick={() => {
              navigator.clipboard.writeText(codeSnippets[activeLang]);
              setCopiedCode(true);
              setTimeout(() => setCopiedCode(false), 2000);
            }}
            className="absolute top-3 right-3 px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-sans flex items-center gap-1.5 transition cursor-pointer border border-slate-700"
          >
            {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copiedCode ? 'Copié !' : 'Copier le code'}</span>
          </button>
          <pre className="text-indigo-300 pr-24 whitespace-pre-wrap leading-relaxed">{codeSnippets[activeLang]}</pre>
        </div>
      </div>

      {/* API Reference Guide */}
      <div className="bg-white dark:bg-slate-900 p-5 sm:p-6 rounded-3xl border border-slate-200/80 dark:border-slate-800 space-y-4">
        <div className="flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />
          <h2 className="text-base font-bold text-slate-900 dark:text-slate-100">Référence des Paramètres & Actions API</h2>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden">
            <thead className="bg-slate-50 dark:bg-slate-800/70 border-b border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200 font-semibold text-[11px]">
              <tr>
                <th className="p-3">Action</th>
                <th className="p-3">Paramètres Requis</th>
                <th className="p-3">Paramètres Optionnels</th>
                <th className="p-3">Description</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-slate-600 dark:text-slate-300">
              <tr>
                <td className="p-3 font-mono font-bold text-indigo-600 dark:text-indigo-400">services</td>
                <td className="p-3 font-mono">key</td>
                <td className="p-3 font-mono">-</td>
                <td className="p-3">Retourne la liste complète des services avec tarifs, min, max et refill.</td>
              </tr>
              <tr>
                <td className="p-3 font-mono font-bold text-indigo-600 dark:text-indigo-400">add</td>
                <td className="p-3 font-mono">key, service, link, quantity</td>
                <td className="p-3 font-mono">runs, interval</td>
                <td className="p-3">Crée une nouvelle commande et débite votre solde portefeuille en temps réel.</td>
              </tr>
              <tr>
                <td className="p-3 font-mono font-bold text-indigo-600 dark:text-indigo-400">status</td>
                <td className="p-3 font-mono">key, order (ou orders)</td>
                <td className="p-3 font-mono">-</td>
                <td className="p-3">Récupère l'avancement, charge, start_count et statut d'une ou plusieurs commandes.</td>
              </tr>
              <tr>
                <td className="p-3 font-mono font-bold text-indigo-600 dark:text-indigo-400">balance</td>
                <td className="p-3 font-mono">key</td>
                <td className="p-3 font-mono">-</td>
                <td className="p-3">Renvoie le solde actuel de votre compte revendeur en USD.</td>
              </tr>
              <tr>
                <td className="p-3 font-mono font-bold text-indigo-600 dark:text-indigo-400">refill</td>
                <td className="p-3 font-mono">key, order (ou orders)</td>
                <td className="p-3 font-mono">-</td>
                <td className="p-3">Déclenche un réapprovisionnement automatique pour les commandes avec garantie.</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
