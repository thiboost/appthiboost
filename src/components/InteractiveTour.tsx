import React from 'react';
import { Joyride, STATUS, type EventData, type Step } from 'react-joyride';

interface InteractiveTourProps {
  run: boolean;
  onFinishTour: () => void;
  isDark?: boolean;
}

export const InteractiveTour: React.FC<InteractiveTourProps> = ({
  run,
  onFinishTour,
  isDark = true,
}) => {
  const steps: Step[] = [
    {
      target: '#thiboost-brand-logo',
      title: '👋 Bienvenue sur Thiboost NP',
      content:
        'Thiboost NP est le panneau SMM #1 au Cameroun et en Afrique pour booster vos abonnés, vues, likes et notoriété sur tous les réseaux sociaux.',
      placement: 'bottom',
    },
    {
      target: '#wallet-balance-pill',
      title: '💰 Votre Solde Multi-Devises',
      content:
        'Consultez votre solde en temps réel avec conversion instantanée en Francs CFA (XAF / XOF), USD, EUR et d’autres devises.',
      placement: 'bottom',
    },
    {
      target: '#header-deposit-btn',
      title: '⚡ Dépôts & Recharges Mobile Money',
      content:
        'Effectuez un dépôt du montant saisi sur nos comptes marchands officiels Orange Money ou MTN MoMo, entrez votre ID de transaction, puis validez pour créditer votre solde immédiatement !',
      placement: 'bottom',
    },
    {
      target: '#nav-tab-new-order',
      title: '🚀 Passer une Commande Express',
      content:
        'Sélectionnez votre réseau social (TikTok, Instagram, Facebook, YouTube, Telegram...) et commandez vos boosts avec validation instantanée.',
      placement: 'bottom',
    },
    {
      target: '#nav-tab-orders',
      title: '📦 Suivi en Direct de vos Commandes',
      content:
        'Suivez l’avancement et l’état de livraison de chaque commande en temps réel avec synchronisation directe de la passerelle.',
      placement: 'bottom',
    },
    {
      target: '#nav-tab-services',
      title: '📋 Catalogue Complet des Services',
      content:
        'Explorez plus de 150 services professionnels au meilleur tarif du marché, avec délais moyens et options de recharge anti-perte (Refill).',
      placement: 'bottom',
    },
    {
      target: '#nav-tab-loyalty',
      title: '👑 Programme VIP & ThiboosT Points',
      content:
        'Cumulez des points à chaque commande et profitez automatiquement d’une réduction VIP permanente de -15% dès 10 recharges effectuées sur 1 mois !',
      placement: 'bottom',
    },
    {
      target: '#nav-tab-ai-optimizer',
      title: '✨ Assistant Stratégique Thiboost IA',
      content:
        'Générez des accroches virales, des légendes et des hashtags optimisés commençant automatiquement par #thiboost pour maximiser vos vues organiques.',
      placement: 'bottom',
    },
    {
      target: '#header-apk-btn',
      title: '📱 Applications Android (APK) & iPhone (iOS)',
      content:
        'Téléchargez le fichier APK officiel pour Android ou installez la Web App sur votre iPhone pour gérer tous vos réseaux d’un simple toucher.',
      placement: 'bottom',
    },
    {
      target: '#nav-tab-referral',
      title: '🎁 Parrainage (+10% de Commission)',
      content:
        'Partagez votre lien de parrainage exclusif et touchez 10% de bonus cash à vie sur tous les dépôts de vos filleuls.',
      placement: 'bottom',
    },
    {
      target: '#nav-tab-support',
      title: '🎧 Support Client & WhatsApp 24/7',
      content:
        'Notre équipe d’assistance technique vous répond rapidement via tickets et support direct WhatsApp 24/7.',
      placement: 'bottom',
    },
  ];

  const handleJoyrideCallback = (data: EventData) => {
    const { status } = data;
    if (status === STATUS.FINISHED || status === STATUS.SKIPPED) {
      onFinishTour();
    }
  };

  return (
    <Joyride
      steps={steps}
      run={run}
      continuous={true}
      options={{
        showProgress: true,
        skipBeacon: true,
        buttons: ['back', 'close', 'primary', 'skip'],
        zIndex: 10000,
      }}
      onEvent={handleJoyrideCallback}
      locale={{
        back: 'Précédent',
        close: 'Fermer',
        last: 'Terminer la visite 🚀',
        next: 'Suivant 👉',
        skip: 'Passer la visite',
      }}
      styles={{
        overlay: {
          backgroundColor: 'rgba(2, 6, 23, 0.75)',
        },
        tooltip: {
          backgroundColor: isDark ? '#0F172A' : '#FFFFFF',
          borderRadius: '16px',
          padding: '18px',
          color: isDark ? '#F8FAFC' : '#0F172A',
          boxShadow: isDark
            ? '0 25px 50px -12px rgba(0, 0, 0, 0.8), 0 0 0 1px rgba(255, 255, 255, 0.1)'
            : '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 8px 10px -6px rgba(0, 0, 0, 0.1), 0 0 0 1px rgba(0, 0, 0, 0.05)',
        },
        tooltipTitle: {
          fontSize: '15px',
          fontWeight: 800,
          marginBottom: '8px',
          color: isDark ? '#FFFFFF' : '#0F172A',
        },
        tooltipContent: {
          fontSize: '13px',
          lineHeight: '1.6',
          color: isDark ? '#CBD5E1' : '#475569',
        },
        buttonPrimary: {
          backgroundColor: '#4F46E5',
          color: '#FFFFFF',
          fontSize: '12px',
          fontWeight: 700,
          borderRadius: '10px',
          padding: '8px 16px',
          outline: 'none',
          boxShadow: '0 2px 4px rgba(79, 70, 229, 0.3)',
        },
        buttonBack: {
          color: isDark ? '#94A3B8' : '#64748B',
          fontSize: '12px',
          fontWeight: 600,
          marginRight: '8px',
        },
        buttonSkip: {
          color: isDark ? '#94A3B8' : '#64748B',
          fontSize: '11px',
          fontWeight: 600,
        },
        buttonClose: {
          color: isDark ? '#94A3B8' : '#64748B',
        },
      }}
    />
  );
};
